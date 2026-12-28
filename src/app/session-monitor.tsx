import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NoAccess, useCanView } from '@/components/roles/Guard';
import { useConnectionLog } from '@/components/equipment/useConnectionLog';
import { needsPatientAck } from '@/lib/plan/planVersion';
import { Text } from '@/components/base/Text';
import { DeviceStatusBar } from '@/components/equipment/DeviceStatus';
import { LiveHeader, LiveParams, LiveStatus, SessionOrb, StopPill } from '@/components/plan/LiveSession';
import { Button, Card, Header, InfoRow, Muted, Notice, Screen, Section, StepRow } from '@/components/base/ui';
import { fmtDuration } from '@/lib/plan/course';
import { modeLabel } from '@/lib/device/capabilities';
import { fmtRemaining, SESSION_LABEL } from '@/lib/device/labels';
import { stopRequestView } from '@/lib/device/stopRequest';
import { useDeviceLink } from '@/lib/device/useDeviceLink';
import { deviceStatusView } from '@/lib/equipment/deviceStatusView';
import { fmtClock, fmtDateTime } from '@/lib/format';
import { clampOrb, liveSessionView, mmss, orbSize } from '@/lib/plan/liveSessionView';
import { sessionDisplay } from '@/lib/plan/sessionDisplay';
import { simStartGate } from '@/lib/plan/simStartGate';
import { useLookups, useStore } from '@/lib/store';
import { C, footerEdge, radius, semantic, space, T, typeScale } from '@/theme';
import { woundShortName } from '@/lib/wound/woundLocation';

/**
 * Theo dõi điều trị qua bản tin trạng thái máy phát mỗi giây.
 * Khi thấy STA chuyển từ running sang done, stopped hoặc error, ghi một phiên vào nhật ký (FR4), để tổng quan bác sĩ thấy "Đã chiếu" (FR10).
 * Phiên chỉ được ghi khi màn này đang mở; mất kết nối giữa phiên thì không ghi.
 */
const STALE_AFTER_SEC = 5;

export default function SessionMonitor() {
  // linkId: lần nạp màn Chuẩn bị phiên vừa thực hiện; phiên gắn với đúng lần nạp đó nếu máy chưa nhận lần nạp nào khác.
  const params = useLocalSearchParams<{ patientId?: string; woundId?: string; linkId?: string }>();
  const { data, me, server, recordDeviceSession, setSessionLive, startBlockerNow } = useStore();
  const { patient, wound, device, coursePlan } = useLookups();
  const p = patient(me?.role === 'patient' ? me.patientId : params.patientId);
  const canView = useCanView(p);
  // kind: 'done' buổi đủ thời gian, 'interrupted' buổi dừng giữa chừng hoặc lỗi, 'fail' chưa ghi được (V03: mỗi sự kiện một thông báo).
  const [saved, setSaved] = useState<{
    kind: 'done' | 'interrupted' | 'fail';
    text: string;
    startedAt?: string;
  } | null>(null);
  // FR8: máy của phiên là máy đang giữ lúc máy báo bắt đầu; bác sĩ đổi máy giữa chừng không đổi máy của phiên.
  const liveDevice = useRef<string | undefined>(undefined);
  const link = useDeviceLink({
    onSessionEnd: async (done) => {
      if (!p) return;
      try {
        // Logic chốt 25/11 (M28, M25): ghi thêm thời điểm máy báo kết thúc và việc bệnh nhân đã bấm Dừng (nguyên nhân dừng lưu riêng).
        const ok = await recordDeviceSession({
          patientId: p.id,
          deviceId: liveDevice.current ?? p.deviceId,
          woundId: params.woundId,
          linkId: params.linkId,
          startedAt: done.startedAt.toISOString(),
          endedAt: done.endedAt.toISOString(),
          durationSec: done.durationSec,
          outcome: done.outcome,
          stopRequested: stopAtRef.current !== null,
          simulated: link.kind === 'simulated',
        });
        setSaved(
          ok
            ? done.outcome === 'done'
              ? {
                  kind: 'done',
                  text: `Đã ghi lại ${String(Math.round(done.durationSec / 6) / 10).replace('.', ',')} phút điều trị.`,
                  startedAt: done.startedAt.toISOString(),
                }
              : { kind: 'interrupted', text: 'Đã ghi lại là bị gián đoạn.' }
            : { kind: 'fail', text: 'Bạn chưa được giao máy nên lần này chưa được ghi. Hãy gọi bác sĩ phụ trách.' },
        );
        if (ok)
          setSaved((x) =>
            x && x.kind !== 'fail'
              ? {
                  ...x,
                  text: `${x.text} ${server ? 'Kết quả sẽ được gửi cho bác sĩ khi có mạng.' : 'Kết quả mới lưu trên điện thoại này, bác sĩ chưa nhận được.'}`,
                }
              : x,
          );
      } catch (e) {
        setSaved({ kind: 'fail', text: e instanceof Error ? e.message : String(e) });
      }
    },
  });

  const simulatedRef = useRef(true);
  useEffect(() => {
    simulatedRef.current = link.kind === 'simulated';
  }, [link.kind]);
  // Giai đoạn B (CN4 D4): ghi nhật ký kết nối, ngắt kết nối; chỉ đọc trạng thái đường truyền.
  useConnectionLog(link.state, link.kind);
  // Đồng hồ một giây để phát hiện bản tin STA ngừng đến (P5).
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  // Stage 7, khôi phục phiên: quay lại từ nền thì tính lại ngay độ cũ của bản tin, không chờ nhịp kế tiếp.
  // Chỉ cập nhật hiển thị; không gửi lại lệnh, không tự bắt đầu phiên.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setNow(Date.now());
    });
    return () => sub.remove();
  }, []);

  // UX-03 (Đợt 8): khi máy đang điều trị, rời màn này (nút quay lại, cử chỉ, phím quay lại) thì phiên sẽ không được ghi.
  // Chỉ hỏi lại, không đổi cách ghi phiên, không chặn nút Dừng điều trị. Hết "Đang điều trị" thì không hỏi nữa.
  const running = link.lastStatus?.state === 'running';
  // Logic chốt 25/11 (M27): máy báo STA running thì ghi mốc "Đang thực hiện" (bác sĩ thấy khi demo trên cùng máy);
  // hết running mà không có bản tin kết thúc (mất kết nối) thì bỏ mốc. Chỉ ghi dữ liệu, không gửi lệnh nào xuống máy.
  const liveStart = useRef<string | null>(null);
  // FR8, T07: máy đã báo đang chạy mà không nhận được bản tin kết thúc (mất cáp, rời màn) thì vẫn ghi một phiên
  // "Chưa đủ dữ liệu": không coi là hoàn thành, không coi là bỏ lỡ. Thời lượng là khoảng đã quan sát, không phải thời lượng máy chạy.
  const recordUnknown = useCallback(() => {
    const startedAt = liveStart.current;
    // Bản tin kết thúc đến trước thì hiệu ứng bên dưới đã bỏ mốc (running thành false), nên không ghi thêm.
    if (!p || me?.role !== 'patient' || !startedAt) return;
    liveStart.current = null;
    setSessionLive(null);
    const observedSec = Math.max(0, Math.round((Date.now() - new Date(startedAt).getTime()) / 1000));
    recordDeviceSession({
      patientId: p.id,
      deviceId: liveDevice.current ?? p.deviceId,
      woundId: params.woundId,
      linkId: params.linkId,
      startedAt,
      durationSec: observedSec,
      outcome: 'unknown',
      simulated: simulatedRef.current,
    })
      .then((ok) =>
        setSaved(
          ok
            ? { kind: 'interrupted', text: 'Đã ghi là “Chưa đủ dữ liệu” vì chưa nhận được kết quả từ máy.' }
            : { kind: 'fail', text: 'Chưa ghi lại được lần điều trị.' },
        ),
      )
      .catch((e) => setSaved({ kind: 'fail', text: e instanceof Error ? e.message : String(e) }));
  }, [p, me?.role, params.woundId, params.linkId, recordDeviceSession, setSessionLive]);
  const unknownRef = useRef(recordUnknown);
  useEffect(() => {
    unknownRef.current = recordUnknown;
  }, [recordUnknown]);
  const linkLostNow = link.state === 'disconnected' || link.state === 'error';
  // Chỉ mở mốc mới khi bản tin running còn mới (không dựa vào bản tin cũ còn giữ sau khi cắm lại cáp).
  const freshRunning =
    running && !!link.lastStatusAt && now - new Date(link.lastStatusAt).getTime() <= STALE_AFTER_SEC * 1000;
  useEffect(() => {
    if (!p || me?.role !== 'patient') return;
    if (freshRunning && !linkLostNow && !liveStart.current) {
      liveStart.current = new Date().toISOString();
      liveDevice.current = p.deviceId;
      setSessionLive({ patientId: p.id, woundId: params.woundId, startedAt: liveStart.current });
    } else if (liveStart.current && linkLostNow) {
      recordUnknown();
    } else if (!running && liveStart.current) {
      liveStart.current = null;
      setSessionLive(null);
    }
  }, [running, freshRunning, linkLostNow, p, me?.role, params.woundId, setSessionLive, recordUnknown]);
  // Rời màn khi máy còn đang chạy: lần ghi cuối là "Chưa đủ dữ liệu".
  useEffect(() => () => unknownRef.current(), []);
  // Người dùng đã chọn "Vẫn rời đi": tắt chặn để không hỏi lại lần nữa (tránh vòng lặp xác nhận).
  const [leaving, setLeaving] = useState(false);
  // Stage 7 (an toàn): hỏi lại ngay trong chân màn thay cho hộp thoại, để không có hộp thoại nào che nút Dừng điều trị.
  // Nội dung câu hỏi và hai lựa chọn giữ như Đợt 8; chọn "Vẫn rời đi" thì rời đúng một lần.
  const [leaveAsk, setLeaveAsk] = useState(false);
  const repeatRef = useRef<(() => void) | null>(null);
  usePreventRemove(running && !leaving, ({ repeat }) => {
    repeatRef.current = repeat;
    setLeaveAsk(true);
  });
  // Chọn "Vẫn rời đi": đợi lần vẽ đã tắt chặn rồi mới cho rời, để không bị hỏi lần hai.
  useEffect(() => {
    if (!leaving || !repeatRef.current) return;
    const r = repeatRef.current;
    repeatRef.current = null;
    r();
  }, [leaving]);
  // Yêu cầu dừng: ghi thời điểm bấm để phân biệt "đã gửi yêu cầu" với "máy đã xác nhận dừng". Không đổi cách dừng.
  const [stopAt, setStopAt] = useState<number | null>(null);
  const stopAtRef = useRef<number | null>(null);
  // Màn "Đang điều trị": số giây còn lại lớn nhất đã thấy, dùng làm thời lượng của cung tiến độ khi đợt chưa có thời lượng.
  const remainingNow = link.lastStatus?.state === 'running' ? (link.lastStatus.remainingSec ?? null) : null;
  const [maxRemaining, setMaxRemaining] = useState(0);
  // Cập nhật trong lúc vẽ (mẫu "trạng thái suy ra" của React), không dùng hiệu ứng.
  if (remainingNow != null && remainingNow > maxRemaining) setMaxRemaining(remainingNow);
  // Đo đầu màn, chân màn và phần dưới vòng tròn để co vòng tròn trên màn thấp: nút Dừng phiên luôn thấy mà không cần cuộn.
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [liveHeaderH, setLiveHeaderH] = useState(0);
  const [liveFooterH, setLiveFooterH] = useState(0);
  const [liveRestH, setLiveRestH] = useState(0);

  // Giai đoạn B (AU-03): chỉ bệnh nhân kết nối máy, nạp phác đồ và theo dõi phiên. Bác sĩ xem lịch sử phiên ở hồ sơ và thiết bị.
  if (!p || !canView || me?.role !== 'patient') return <NoAccess />;

  const isPatient = me?.role === 'patient';
  const justRecorded = saved?.startedAt
    ? data.sessions.find((s) => s.start === saved.startedAt && s.deviceId === p.deviceId)
    : undefined;
  const st = link.lastStatus;
  const doneForPatient = isPatient && st?.state === 'done';
  const lost = link.state === 'disconnected' || link.state === 'error';
  // Ngưỡng 5 s là đề xuất ở wireframe T02 (P5), chưa có nguồn; ICD hiện quy định máy gửi STA mỗi giây.
  // P0 DV-01: mất kết nối hoặc quá ngưỡng thì không trình bày bản tin cũ như trạng thái hiện tại.
  const shown = sessionDisplay({
    linkState: link.state,
    state: st?.state ?? null,
    statusAt: link.lastStatusAt,
    now,
    staleAfterSec: STALE_AFTER_SEC,
  });
  const staleSec = shown.ageSec ?? 0;
  const stale = shown.view === 'stale';
  const unknownNow = shown.view === 'stale' || shown.view === 'lost';
  const w = wound(params.woundId);
  const linkLost = link.state !== 'connected';
  const deviceCode = p.deviceId ? (device(p.deviceId)?.code ?? p.deviceId) : null;
  const status = deviceStatusView({
    linkState: link.state,
    sessionState: st?.state ?? null,
    sessionView: shown.view,
    readyToSend: null,
  });
  const sessionText = !st ? 'Chưa nhận trạng thái' : unknownNow ? 'Không rõ' : SESSION_LABEL[st.state];
  // Phác đồ (bác sĩ đã xác nhận), chỉ để đọc; máy không gửi lại thông số nên không ghi là "máy đang chạy".
  const plan = w && w.patientId === p.id ? coursePlan(w.id, isPatient ? { patientView: true } : undefined) : undefined;
  const canStop = !!link.startSession && !!link.stopSession && link.state === 'connected' && st?.state === 'running';
  // Stage 9B (S8-B07): máy giả lập chưa có phác đồ (ví dụ sau khi tải lại trang) thì không hiện nút Bắt đầu, nói rõ lý do.
  const startGate = simStartGate({
    simControls: !!link.startSession && !!link.stopSession,
    connected: link.state === 'connected',
    running: st?.state === 'running',
    configLoaded: link.simConfigLoaded,
  });
  // Giai đoạn B (AU-04): phiên bản mới chưa được xác nhận đọc thì không bắt đầu phiên trên máy giả lập.
  const ackMissing = needsPatientAck(plan);
  // FR7, FR8: kiểm lại ngay trước khi bắt đầu theo cấu hình máy đang giữ (kể cả cấu hình cũ còn trong máy):
  // đúng hồ sơ, đúng vết, phiên bản đang áp dụng đã đọc, gia hạn đã đọc, phiên không bị hủy hoặc hoãn hôm nay.
  const startWhy =
    startGate.show && p.deviceId
      ? startBlockerNow({ patientId: p.id, woundId: params.woundId, deviceId: p.deviceId })
      : null;
  const canStart = startGate.show && !ackMissing && !startWhy;
  // Xác nhận dừng: chỉ khi máy gửi bản tin kết thúc SAU lúc bấm (P0 DV-01: không báo đã dừng trước khi máy xác nhận).
  // Stage 9C: quyết định "máy đã xác nhận dừng" ở lớp thiết bị (src/lib/device/stopRequest.ts), logic không đổi.
  const stopView = stopRequestView({ stopAt, state: st?.state ?? null, statusAt: link.lastStatusAt, now });
  const stopConfirmed = stopView.confirmed;
  const stopWaitSec = stopView.waitSec;
  const requestStop = () => {
    const t = Date.now();
    stopAtRef.current = t;
    setStopAt(t);
    link.stopSession?.();
  };
  const requestStart = () => {
    stopAtRef.current = null;
    setStopAt(null);
    link.startSession?.();
  };
  const askOpen = leaveAsk && running && !leaving;

  const leaveAskBox = askOpen && (
    <View
      testID="leave-ask"
      accessibilityRole="alert"
      style={{
        gap: space.s,
        padding: space.m,
        borderRadius: radius.card,
        borderWidth: 1.5,
        borderColor: C.amber,
        backgroundColor: C.amberSoft,
      }}
    >
      <Text style={{ fontWeight: '700', color: C.text }}>Rời màn hình theo dõi?</Text>
      <Text style={{ color: C.text }}>
        {linkLost
          ? 'Mất kết nối nên không rõ máy còn đang chạy hay không. Lần này được ghi là “Chưa đủ dữ liệu”.'
          : isPatient
            ? 'Máy vẫn đang chạy. Nếu rời màn hình này, ứng dụng không nhận được kết quả và chỉ ghi là “Chưa đủ dữ liệu”.'
            : 'Máy đang chạy. Nếu rời màn hình này, ứng dụng chỉ ghi là “Chưa đủ dữ liệu”.'}
      </Text>
      <Muted>Rời màn hình không làm máy dừng lại.</Muted>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Button label="Ở lại" variant="secondary" onPress={() => setLeaveAsk(false)} style={{ flex: 1 }} />
        <Button
          label="Vẫn rời đi"
          variant="ghost"
          onPress={() => {
            setLeaveAsk(false);
            setLeaving(true);
          }}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
  // Phản hồi yêu cầu dừng giữ nguyên câu chữ; dùng chung cho hai bố cục.
  const stopWaitNotice =
    stopWaitSec !== null &&
    (stopWaitSec <= STALE_AFTER_SEC ? (
      <Notice tone={semantic.info.tone} icon="hourglass-outline">
        Đã gửi yêu cầu dừng. Đang chờ máy xác nhận…
      </Notice>
    ) : (
      <Notice
        tone={semantic.danger.tone}
        icon="alert-circle-outline"
      >{`Sau ${stopWaitSec} giây, máy chưa báo đã dừng. Hãy nhìn máy và bấm nút dừng trên máy nếu máy còn chạy.`}</Notice>
    ));

  // Không có lệnh dừng qua cáp trong giao thức hiện tại (chỉ giả lập có): nói rõ, không tự tạo cơ chế thay thế.
  const noStopNotice =
    running && !canStop ? (
      <Notice tone={semantic.danger.tone} icon="hand-left-outline">
        {linkLost
          ? 'Đang mất kết nối nên không dừng được từ ứng dụng. Muốn dừng ngay, hãy bấm nút dừng trên máy.'
          : 'Muốn dừng, hãy bấm nút dừng trên máy.'}
      </Notice>
    ) : null;
  const connectButton = linkLost ? (
    <Button
      label="Kết nối"
      icon="link-outline"
      onPress={link.connect}
      loading={link.state === 'connecting'}
      variant={running ? 'secondary' : 'primary'}
    />
  ) : null;

  // Ảnh mẫu Plasma Pro: bệnh nhân thấy màn "Đang điều trị" khi bản tin cuối của máy là running
  // (kể cả bản tin đã cũ hoặc mất kết nối giữa phiên: dòng trạng thái đổi theo). Máy báo kết thúc thì về bố cục kết quả bên dưới.
  // Chỉ đổi cách trình bày: cùng bản tin, cùng hàm dừng, cùng hỏi lại khi rời màn, cùng phản hồi yêu cầu dừng.
  const live = liveSessionView({
    state: st?.state ?? null,
    view: shown.view,
    remainingSec: st?.remainingSec ?? null,
    totalSec: plan?.durationSec ?? (maxRemaining || null),
    stopWaitSec,
    stopWarnAfterSec: STALE_AFTER_SEC,
    ageSec: shown.ageSec ?? null,
  });
  if (isPatient && live.show) {
    const woundOk = w && w.patientId === p.id ? w : null;
    const lastSeen =
      st?.remainingSec != null
        ? `Lần cuối còn ${mmss(st.remainingSec)}${link.lastStatusAt ? ` lúc ${fmtClock(link.lastStatusAt)}` : ''}.`
        : '';
    const hint =
      live.tone === 'lost'
        ? `Hãy cắm lại cáp. ${lastSeen}`.trim()
        : live.tone === 'stale'
          ? `Kiểm tra cáp còn cắm chặt không. ${lastSeen}`.trim()
          : null;
    // Vòng tròn lấy phần chiều cao còn lại (đo thật sau lần vẽ đầu); trước khi đo dùng ước lượng theo cửa sổ.
    const measured = liveHeaderH > 0 && liveFooterH > 0 && liveRestH > 0;
    const avail =
      win.height -
      liveHeaderH -
      (liveFooterH + space.m + 1 + footerEdge.bottom(insets.bottom, win.height)) -
      liveRestH -
      space.l * 5; // đệm trên, đệm dưới và ba khoảng cách của thân màn (hai ô đệm, vòng, phần dưới)
    const size = measured ? clampOrb(avail, win.width) : orbSize(win.height, win.width);
    // Màn cao còn thừa chỗ: chia đều khoảng trống trên vòng, giữa vòng và trạng thái (như ảnh mẫu), tối đa 40 mỗi chỗ.
    const spare = measured ? Math.max(0, Math.min(40, Math.floor((avail - size) / 2))) : 0;
    const liveFooter = (
      // key riêng: react-native-web chỉ theo dõi onLayout nếu View có onLayout ngay lúc gắn; không có key, View chân màn cũ được dùng lại và không bao giờ đo.
      <View
        key="chan-man-dang-dieu-tri"
        style={{ gap: space.s }}
        onLayout={(e) => setLiveFooterH(Math.round(e.nativeEvent.layout.height))}
      >
        {leaveAskBox}
        {/* Đã gửi yêu cầu: nút khóa, ghi "Đang yêu cầu dừng"; quá ngưỡng chưa có xác nhận thì giữ cảnh báo cũ. */}
        {canStop ? <StopPill busy={live.stopLocked} onPress={requestStop} /> : noStopNotice}
        {connectButton}
        {stopWaitSec !== null && stopWaitSec > STALE_AFTER_SEC ? stopWaitNotice : null}
      </View>
    );
    return (
      <Screen
        header={
          <View onLayout={(e) => setLiveHeaderH(Math.round(e.nativeEvent.layout.height))}>
            <LiveHeader woundText={woundOk ? woundShortName(woundOk) : null} />
          </View>
        }
        footer={liveFooter}
      >
        <View style={{ height: spare }} />
        <SessionOrb
          size={size}
          caption={live.caption}
          clock={live.clock}
          progress={live.progress}
          label={live.clock === '--:--' ? `${live.status}. Không rõ thời gian còn lại` : `Còn lại ${live.clock}`}
        />
        <View style={{ height: spare }} />
        <View style={{ gap: space.l }} onLayout={(e) => setLiveRestH(Math.round(e.nativeEvent.layout.height))}>
          <LiveStatus tone={live.tone} status={live.status} hint={hint} />
          <LiveParams
            items={[
              { label: 'Mức', value: plan?.doseLevel != null ? String(plan.doseLevel) : '–' },
              { label: 'Thời lượng', value: plan?.durationSec != null ? fmtDuration(plan.durationSec) : '–' },
            ]}
          />
          {saved?.kind === 'fail' && (
            <Notice tone={semantic.danger.tone} icon="alert-circle-outline">
              {saved.text}
            </Notice>
          )}
          {saved?.kind === 'interrupted' && (
            <Notice
              tone={semantic.warning.tone}
              icon="stop-circle-outline"
            >{`Chưa điều trị đủ thời gian. ${saved.text}`}</Notice>
          )}
        </View>
      </Screen>
    );
  }

  // Trước khi máy chạy, bệnh nhân chỉ cần biết một việc là bấm nút trên máy. Màn này đã theo dõi phiên, máy báo chạy thì
  // tự chuyển sang đồng hồ. Chỉ nói "Máy đã nhận" khi có bản ghi lần nạp được máy xác nhận, đúng bệnh nhân.
  if (isPatient && (!st || st.state === 'idle')) {
    const woundOk = w && w.patientId === p.id ? w : null;
    const sent = (data.deviceLinks ?? []).find(
      (x) => x.id === params.linkId && x.patientId === p.id && x.result === 'acked',
    );
    return (
      <Screen
        header={
          <Header
            back
            help="monitor"
            title="Bắt đầu trên máy"
            subtitle={woundOk ? woundShortName(woundOk) : 'Chưa chọn vết thương'}
          >
            {/* Chỉ khi vừa nạp xong mới hiện ba bước đã qua; mở từ tab Thiết bị thì không khẳng định đã đọc và nạp. */}
            {sent ? (
              <View style={{ paddingHorizontal: space.l, paddingBottom: space.s }}>
                <StepRow compact steps={['Đọc phác đồ', 'Nối máy và nạp', 'Bắt đầu trên máy']} step={3} />
              </View>
            ) : null}
          </Header>
        }
        footer={
          <View style={{ gap: space.s }}>
            {connectButton ?? (
              <View
                testID="cho-may"
                accessibilityLiveRegion="polite"
                style={{
                  minHeight: 48,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: space.s,
                }}
              >
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary }} />
                <Text style={{ color: C.textSoft, fontWeight: '600' }}>Đang chờ máy bắt đầu</Text>
              </View>
            )}
          </View>
        }
      >
        {lost && <Notice tone="red">Mất kết nối với máy. Hãy cắm lại cáp.</Notice>}
        {/* Màn thấp: xếp ngang cho gọn để lời dặn bấm nút trên máy không bị đẩy khỏi màn. */}
        {sent && (
          <Card
            testID="may-da-nhan"
            style={
              win.height < 700
                ? { flexDirection: 'row', alignItems: 'center' }
                : { alignItems: 'center', paddingVertical: space.xl }
            }
          >
            <Ionicons name="checkmark-circle" size={win.height < 700 ? 40 : 88} color={C.green} />
            <View style={win.height < 700 ? { flex: 1, gap: space.xxs } : { alignItems: 'center', gap: space.s }}>
              <Text
                accessibilityRole="header"
                style={{ fontSize: win.height < 700 ? T.body : T.titleL, fontWeight: '700', color: C.navy }}
              >
                Máy đã nhận phác đồ
              </Text>
              <Muted>
                {[
                  deviceCode,
                  plan?.durationSec != null && fmtDuration(plan.durationSec),
                  plan?.doseLevel != null && `Mức ${plan.doseLevel}`,
                  fmtClock(sent.at),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Muted>
            </View>
          </Card>
        )}
        {/* Phác đồ vừa đổi thì không dặn bấm máy: chỉ còn một thông báo là đọc và nạp lại. */}
        {!ackMissing && (
          <View style={{ backgroundColor: C.primarySoft, borderRadius: radius.card, padding: space.xl, gap: space.s }}>
            <Text style={{ fontSize: T.titleL, fontWeight: '700', color: C.navy, textAlign: 'center' }}>
              Bấm nút bắt đầu trên máy
            </Text>
            <Text style={{ color: C.text, textAlign: 'center' }}>
              Giữ màn hình này mở đến khi máy chạy xong để kết quả được ghi lại.
            </Text>
          </View>
        )}
        {ackMissing && (
          <Notice tone={semantic.warning.tone} icon="document-text-outline">
            Bác sĩ đã đổi phác đồ. Hãy đọc, xác nhận và nạp lại phác đồ trước khi điều trị.
          </Notice>
        )}
        {startGate.reason && (
          <Notice tone={semantic.info.tone} icon="information-circle-outline">
            {startGate.reason}
          </Notice>
        )}
        {startGate.show && (
          <View testID={canStart ? 'bat-dau-gia-lap' : 'ly-do-chua-bat-dau'} style={{ gap: space.s }}>
            <Button
              label="Bắt đầu điều trị"
              variant="secondary"
              icon="play-outline"
              disabled={!canStart}
              reason={canStart ? undefined : (startWhy ?? 'Bạn chưa xác nhận đã đọc phác đồ đang áp dụng.')}
              onPress={canStart ? requestStart : () => {}}
            />
            {canStart && <Muted style={{ textAlign: 'center' }}>Nút này chỉ có khi dùng máy giả lập.</Muted>}
          </View>
        )}
        {saved?.kind === 'fail' && (
          <Notice tone={semantic.danger.tone} icon="alert-circle-outline">
            {saved.text}
          </Notice>
        )}
        {saved?.kind === 'interrupted' && (
          <Notice
            tone={semantic.warning.tone}
            icon="stop-circle-outline"
          >{`Chưa điều trị đủ thời gian. ${saved.text}`}</Notice>
        )}
      </Screen>
    );
  }

  // Chân màn cố định: nút Dừng điều trị luôn ở đây khi máy đang điều trị, không phải cuộn, không bị hộp thoại che.
  // Nút Bắt đầu (giả lập) nằm trong thân màn, khác chỗ nút Dừng, để bấm hai lần vào Dừng không bắt đầu phiên mới.
  const footer = (
    <View style={{ gap: space.s }}>
      {leaveAskBox}
      {canStop ? (
        <Button label="Dừng điều trị" variant="dangerSolid" icon="stop-circle-outline" onPress={requestStop} />
      ) : (
        noStopNotice
      )}
      {connectButton}
      {!running && !linkLost && st?.state === 'done' && isPatient && (
        // Đợt 11 (UX-19): mở thẳng biểu mẫu ghi cảm giác của phiên vừa ghi; không tìm được phiên thì mở Lịch trình như trước.
        <Button
          label="Ghi cảm giác sau khi điều trị"
          icon="create-outline"
          onPress={() =>
            router.push(
              justRecorded
                ? { pathname: '/patient/schedule', params: { sessionId: justRecorded.sessionId } }
                : '/schedule',
            )
          }
        />
      )}
      {/* Giai đoạn B (CN2 A9): ảnh sau điều trị gắn đúng phiên vừa ghi. */}
      {!running && !linkLost && st?.state === 'done' && isPatient && justRecorded && (
        <Button
          label="Chụp ảnh sau điều trị"
          variant="secondary"
          icon="camera-outline"
          onPress={() => router.push({ pathname: '/patient-photo', params: { sessionId: justRecorded.sessionId } })}
        />
      )}
      {!running && st?.state === 'stopped' && isPatient && (
        <Button
          label="Báo bất thường"
          variant="secondary"
          icon="chatbubble-ellipses-outline"
          onPress={() =>
            router.push({
              pathname: '/report',
              params: { kind: 'symptom', ...(w && w.patientId === p.id ? { woundId: w.id } : {}) },
            })
          }
        />
      )}
      {!running && st?.state === 'error' && isPatient && (
        <Button
          label="Báo sự cố máy"
          variant="secondary"
          icon="construct-outline"
          onPress={() => router.push({ pathname: '/report', params: { kind: 'device' } })}
        />
      )}
      {/* Phản hồi yêu cầu dừng đặt cuối chân màn: nút Dừng biến mất khi máy xác nhận, chỗ đó thành dòng thông báo,
          nên bấm thêm một lần vào chỗ cũ không mở màn khác hay bắt đầu phiên mới. */}
      {stopWaitNotice}
      {stopConfirmed && st && (
        <Notice
          tone={semantic[st.state === 'error' ? 'danger' : st.state === 'done' ? 'success' : 'warning'].tone}
          icon="checkmark-done-outline"
        >{`Máy đã xác nhận: ${SESSION_LABEL[st.state]}${link.lastStatusAt ? ` (lúc ${fmtClock(link.lastStatusAt)})` : ''}.`}</Notice>
      )}
    </View>
  );

  return (
    <Screen
      header={
        <Header
          back
          help="monitor"
          title="Theo dõi điều trị"
          identity={{
            patient: p,
            ...(w && w.patientId === p.id
              ? { wound: w.code, location: woundShortName(w) }
              : { location: 'Chưa chọn vết thương' }),
          }}
        >
          <View style={{ paddingHorizontal: space.l, paddingBottom: space.s }}>
            <DeviceStatusBar
              status={status}
              deviceCode={deviceCode}
              linkState={link.state}
              simulated={link.kind === 'simulated'}
              sessionText={sessionText}
              updatedAt={link.lastStatusAt}
            />
          </View>
        </Header>
      }
      footer={footer}
    >
      {lost && shown.view === 'lost' && (
        <Notice tone="red">
          {st?.state === 'running'
            ? 'Mất kết nối khi máy đang chạy. Hãy cắm lại cáp.'
            : 'Mất kết nối với máy. Hãy cắm lại cáp.'}
        </Notice>
      )}
      {stale && <Notice>{`Đã ${staleSec} giây chưa nhận được tin từ máy. Kiểm tra cáp còn cắm chặt không.`}</Notice>}
      {/* Stage 9A: bảng điều khiển phiên riêng cho thao tác thiết bị (không phải thẻ số liệu chung): phần trên nền navy hiện
          trạng thái máy và đồng hồ đếm ngược theo bản tin máy gửi, phần dưới nền trắng là dữ liệu đối chiếu. Logic hiển thị giữ nguyên. */}
      <Card hero style={{ padding: 0, gap: 0, overflow: 'hidden' }} testID="bang-dieu-khien-phien">
        <View style={{ backgroundColor: C.navy, paddingHorizontal: space.l, paddingVertical: space.l, gap: space.xs }}>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor:
                  st?.state === 'running' && !unknownNow
                    ? C.brandMint
                    : st?.state === 'error'
                      ? C.onNavyDanger
                      : unknownNow
                        ? C.onNavyWarn
                        : C.onPrimarySoft,
              }}
            />
            <Text
              style={{ color: C.onPrimarySoft, fontSize: T.caption, fontWeight: '600' }}
            >{`Trạng thái máy${deviceCode ? ` · ${deviceCode}` : ''}`}</Text>
          </View>
          {st && unknownNow ? (
            // P0 DV-01: không đếm ngược theo bản tin cũ, không giả định máy đã dừng hay vẫn chạy.
            <View
              testID="session-unknown"
              accessible
              accessibilityLabel={`Không rõ máy đang chạy hay đã dừng. Lần cuối máy báo: ${SESSION_LABEL[st.state]}${st.remainingSec != null ? `, còn ${fmtRemaining(st.remainingSec)}` : ''}`}
              style={{ alignItems: 'center', gap: space.s, paddingVertical: space.m }}
            >
              <Ionicons name="help-circle-outline" size={36} color={C.onNavyWarn} />
              <Text
                style={{
                  fontSize: typeScale.sectionTitle.size,
                  fontWeight: '700',
                  color: C.onPrimary,
                  textAlign: 'center',
                }}
              >
                Không rõ máy đang chạy hay đã dừng
              </Text>
              <Text
                style={{ color: C.onPrimarySoft, textAlign: 'center' }}
              >{`Lần cuối máy báo: ${SESSION_LABEL[st.state]}${st.remainingSec != null ? `, còn ${fmtRemaining(st.remainingSec)}` : ''}${link.lastStatusAt ? ` lúc ${fmtClock(link.lastStatusAt)}` : ''}. Thời gian này không còn cập nhật.`}</Text>
            </View>
          ) : st && st.state !== 'done' && st.state !== 'stopped' && st.state !== 'error' && st.remainingSec != null ? (
            <View
              accessible
              accessibilityLabel={`${SESSION_LABEL[st.state]}, còn ${fmtRemaining(st.remainingSec)}`}
              style={{ alignItems: 'center', gap: space.xxs, paddingVertical: space.s }}
            >
              <Text
                style={{
                  fontSize: T.timerLarge,
                  lineHeight: 64,
                  fontWeight: typeScale.timer.weight,
                  color: C.onPrimary,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {fmtRemaining(st.remainingSec)}
              </Text>
              <Text style={{ color: C.onPrimarySoft }}>{`${SESSION_LABEL[st.state]}, còn lại`}</Text>
            </View>
          ) : (
            // Chưa nhận STA, hoặc phiên đã xong, đã dừng, lỗi: không hiện số giây cũ dễ gây hiểu nhầm.
            <View
              accessible
              accessibilityLabel={st ? SESSION_LABEL[st.state] : 'Chưa nhận trạng thái'}
              style={{ alignItems: 'center', gap: space.s, paddingVertical: space.m }}
            >
              <Ionicons
                name={
                  !st
                    ? 'radio-outline'
                    : st.state === 'error'
                      ? 'warning-outline'
                      : st.state === 'done'
                        ? 'checkmark-circle-outline'
                        : 'stop-circle-outline'
                }
                size={36}
                color={st?.state === 'error' ? C.onNavyDanger : C.onPrimarySoft}
              />
              <Text style={{ fontSize: typeScale.sectionTitle.size, fontWeight: '700', color: C.onPrimary }}>
                {st ? SESSION_LABEL[st.state] : 'Chưa nhận trạng thái'}
              </Text>
            </View>
          )}
        </View>
        <View style={{ padding: space.l, gap: space.s }}>
          {!isPatient && (
            <InfoRow label="Nhận lần cuối" value={link.lastStatusAt ? fmtDateTime(link.lastStatusAt) : '–'} />
          )}
          {/* P0 DV-06: tách điều máy báo với việc ứng dụng đã ghi phiên hay chưa; máy xong không có nghĩa là đã ghi. */}
          {/* Xong đủ thời gian thì một thông báo nói cả hai điều (máy đã xong, phiên đã ghi hay chưa), không lặp thêm dòng nào. */}
          {doneForPatient && (
            <Notice
              tone={
                semantic[
                  !saved ? 'info' : saved.kind === 'done' ? 'success' : saved.kind === 'fail' ? 'danger' : 'warning'
                ].tone
              }
              icon={
                !saved
                  ? 'information-circle-outline'
                  : saved.kind === 'done'
                    ? 'checkmark-circle-outline'
                    : 'alert-circle-outline'
              }
            >
              {!saved
                ? 'Máy đã chạy xong. Ứng dụng chưa ghi lần này.'
                : saved.kind === 'done'
                  ? `Đã điều trị xong. ${saved.text}`
                  : saved.kind === 'fail'
                    ? `Máy đã chạy xong nhưng ứng dụng chưa ghi được. ${saved.text}`
                    : `Chưa điều trị đủ thời gian. ${saved.text}`}
            </Notice>
          )}
          {!doneForPatient && st && (st.state === 'done' || st.state === 'stopped' || st.state === 'error') && (
            <>
              {/* Bệnh nhân đã thấy trạng thái ở khung trên, chỉ cần biết phiên đã được lưu hay chưa. */}
              {!isPatient && <InfoRow label="Máy báo" value={SESSION_LABEL[st.state]} />}
              <InfoRow
                label={isPatient ? 'Lưu vào hồ sơ' : 'Lưu kết quả'}
                value={
                  !saved
                    ? 'Chưa lưu'
                    : saved.kind === 'fail'
                      ? 'Chưa lưu được'
                      : saved.kind === 'done'
                        ? 'Đã lưu, đủ thời gian'
                        : 'Đã lưu, bị gián đoạn'
                }
              />
            </>
          )}
          {!st && (
            <Muted>Bấm nút bắt đầu trên máy. Giữ màn hình này mở đến khi máy chạy xong để kết quả được ghi lại.</Muted>
          )}
          {/* Chỉ thiết bị giả lập có nút bắt đầu trên ứng dụng. Nút này ở thân màn, không ở chỗ nút Dừng (chân màn). */}
          {ackMissing && (
            <Notice tone={semantic.warning.tone} icon="document-text-outline">
              Bác sĩ đã đổi phác đồ. Hãy đọc, xác nhận và nạp lại phác đồ trước khi điều trị.
            </Notice>
          )}
          {startGate.reason && (
            <Notice tone={semantic.info.tone} icon="information-circle-outline">
              {startGate.reason}
            </Notice>
          )}
          {startGate.show && (startWhy || ackMissing) && (
            <View testID="ly-do-chua-bat-dau" style={{ gap: space.s }}>
              <Button
                label="Bắt đầu điều trị"
                variant="secondary"
                icon="play-outline"
                disabled
                reason={startWhy ?? 'Bạn chưa xác nhận đã đọc phác đồ đang áp dụng.'}
                onPress={() => {}}
              />
            </View>
          )}
          {canStart && (
            <View style={{ gap: space.s }}>
              <Button label="Bắt đầu điều trị" variant="secondary" icon="play-outline" onPress={requestStart} />
              <Muted>Nút này chỉ có khi dùng máy giả lập. Với máy thật, hãy bấm nút bắt đầu trên máy.</Muted>
            </View>
          )}
        </View>
      </Card>
      {/* Buổi đủ thời gian: một thông báo success. Buổi gián đoạn: gộp vào thông báo warning của trạng thái bên dưới. */}
      {!doneForPatient && saved?.kind === 'fail' && (
        <Notice tone={semantic.danger.tone} icon="alert-circle-outline">
          {saved.text}
        </Notice>
      )}
      {!doneForPatient && saved?.kind === 'done' && (
        <Notice tone={semantic.success.tone} icon="checkmark-circle-outline">
          {saved.text}
        </Notice>
      )}
      {!doneForPatient && saved?.kind === 'interrupted' && st?.state !== 'stopped' && st?.state !== 'error' && (
        <Notice
          tone={semantic.warning.tone}
          icon="stop-circle-outline"
        >{`Chưa điều trị đủ thời gian. ${saved.text}`}</Notice>
      )}
      {/* Việc tiếp theo sau khi phiên kết thúc (wireframe T02, P1 đến P3); nút đi kèm nằm ở chân màn. */}
      {st?.state === 'stopped' && (
        <Notice
          tone={semantic.warning.tone}
          icon="stop-circle-outline"
        >{`Máy dừng trước khi đủ thời gian.${saved?.kind === 'interrupted' ? ` ${saved.text}` : ''} Nếu bạn đau hoặc khó chịu, hãy gọi bác sĩ.`}</Notice>
      )}
      {st?.state === 'error' && (
        <Notice
          tone={semantic.danger.tone}
        >{`Máy báo lỗi.${saved?.kind === 'interrupted' ? ` ${saved.text}` : ''} Tắt máy rồi bật lại. Nếu vẫn lỗi, chạm “Báo sự cố máy”.`}</Notice>
      )}
      {/* Máy và phác đồ của phiên: chỉ đọc. Thông số là của phác đồ bác sĩ đã xác nhận, không phải số máy gửi về. */}
      <Section title="Phác đồ đang dùng">
        <Card>
          <InfoRow label="Máy" value={deviceCode ?? 'Chưa giao máy'} />
          {plan ? (
            <>
              <InfoRow
                label="Thời gian mỗi lần điều trị"
                value={plan.durationSec != null ? fmtDuration(plan.durationSec) : '–'}
              />
              <InfoRow label="Mức năng lượng" value={plan.doseLevel != null ? `Mức ${plan.doseLevel}` : '–'} />
              {!isPatient && (
                <InfoRow label="Chế độ điều trị" value={plan.treatmentMode ? modeLabel(plan.treatmentMode) : '–'} />
              )}
              <Muted>{`Theo phác đồ ${isPatient ? 'bác sĩ đã kê' : `phiên bản ${plan.version}`}. Đây không phải số do máy báo.`}</Muted>
            </>
          ) : (
            <Muted>Chưa chọn vết thương nên chưa có phác đồ. Hãy bắt đầu từ “Trang chủ”.</Muted>
          )}
        </Card>
      </Section>
    </Screen>
  );
}
