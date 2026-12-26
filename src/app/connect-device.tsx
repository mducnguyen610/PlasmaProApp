import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { NoAccess, useCanView } from '@/components/Guard';
import { useConnectionLog } from '@/components/useConnectionLog';
import { Text } from '@/components/Text';
import { PlanAckCard } from '@/components/PlanAckCard';
import { EXPIRED_TEXT, hasExpiredPlan } from '@/lib/planLifecycle';
import { needsPatientAck } from '@/lib/planVersion';
import { DeviceStatusBar, LinkDiagram } from '@/components/DeviceStatus';
import { Button, Card, Choices, Header, InfoRow, Muted, Notice, Screen, Section, StepRow, TextLink, type IconName } from '@/components/ui';
import { fmtDuration } from '@/lib/course';
import { fmtDate } from '@/lib/format';
import { planToConfig, PROTOCOL } from '@/lib/device';
import { SESSION_LABEL } from '@/lib/device/labels';
import type { SendResult } from '@/lib/device/sender';
import { configCommandView, sendTreatmentConfigOnce } from '@/lib/device/configCommand';
import { checkTreatmentConfig } from '@/lib/device/treatmentConfig';
import { useDeviceLink } from '@/lib/device/useDeviceLink';
import { deviceStatusView } from '@/lib/deviceStatusView';
import { sessionDisplay } from '@/lib/sessionDisplay';
import { PATIENT_CONFIG_ERROR, PATIENT_MISSING_LABEL, PATIENT_UNIDENTIFIED, patientIncompatible, patientSendResultLabel } from '@/lib/patientDeviceText';
import { notify } from '@/lib/dialog';
import { useLookups, useStore } from '@/lib/store';
import { woundShortName } from '@/lib/woundLocation';
import { C, semantic, space, T } from '@/theme';
import { SEND_RESULT } from '@/theme.status';

/** Chuẩn bị phiên: nạp phác đồ bác sĩ đã xác nhận xuống máy qua USB/UART (giai đoạn 1: thiết bị giả lập). Chỉ bệnh nhân vào được.
 *  22/12/2026: cùng tiêu đề, thẻ và khoảng cách với giao diện bác sĩ; bỏ bảng trạng thái lặp lại thanh trạng thái và phần dữ liệu kỹ thuật. */
export default function ConnectDevice() {
  // 27/11/2026 (FR6, FR7): woundId, planId là vết và phiên bản bệnh nhân đã chọn ở lịch (mục lịch = mã phác đồ + ngày).
  const params = useLocalSearchParams<{ patientId?: string; woundId?: string; planId?: string; date?: string }>();
  const { data, me, recordDeviceLink, loadBlockerNow, server, refreshServer } = useStore();
  const { patient, woundsOf, coursePlan, device, wound } = useLookups();
  const p = patient(me?.role === 'patient' ? me.patientId : params.patientId);
  const canView = useCanView(p);
  const link = useDeviceLink();
  // Giai đoạn B (CN4 D4): ghi nhật ký kết nối, ngắt kết nối; chỉ đọc trạng thái đường truyền.
  useConnectionLog(link.state, link.kind);
  const [chosen, setChosen] = useState<string>(params.woundId ?? '');
  const [sending, setSending] = useState(false);
  // 27/11/2026 (T04): kết quả nạp gắn với đúng (vết, phiên bản, máy). Đổi vết, đổi phiên bản hoặc đổi máy thì kết quả cũ không hiện.
  // P0 DV-05: thời điểm nhận kết quả đi cùng kết quả, để "Máy đã nhận" luôn kèm mốc giờ.
  const [outcome, setOutcome] = useState<{ key: string; result: SendResult; at: string; linkId?: string } | null>(null);
  // Đồng hồ một giây chỉ để nhận ra bản tin STA đã cũ (cùng ngưỡng với T02); không gửi gì tới máy.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const courses = useMemo(
    () =>
      (p ? woundsOf(p.id) : [])
        .map((w) => ({ wound: w, plan: coursePlan(w.id, { patientView: true }) }))
        .filter((x) => x.plan && x.plan.status === 'active' && x.plan.confirmed)
        // Thứ tự hiển thị theo mã vết, không phải thứ tự ưu tiên điều trị.
        .sort((a, b) => a.wound.code.localeCompare(b.wound.code)),
    [p, woundsOf, coursePlan],
  );
  // Vào từ một mục lịch: giữ đúng vết đó, không thay bằng vết khác kể cả khi chỉ còn một vết đủ điều kiện.
  // Vào thẳng (tab Thiết bị): một vết thì chọn sẵn, nhiều vết thì bệnh nhân phải chọn rõ trước khi nạp.
  const fixedWound = params.woundId ? wound(params.woundId) : undefined;
  const selected = params.woundId ? courses.find((c) => c.wound.id === params.woundId) : courses.length === 1 ? courses[0] : courses.find((c) => c.wound.id === chosen);

  // Giai đoạn B (AU-03): chỉ bệnh nhân kết nối máy, nạp liệu trình và theo dõi phiên. Bác sĩ xem lịch sử phiên ở hồ sơ và thiết bị.
  if (!p || !canView || me?.role !== 'patient') return <NoAccess />;

  const plan = selected?.plan;
  // T02: bệnh nhân đã xem phiên bản khác phiên bản đang áp dụng (bác sĩ vừa ban hành phiên bản mới).
  const viewedOther = !!params.planId && !!plan && params.planId !== plan.id;
  const ctxKey = `${selected?.wound.id ?? ''}|${plan?.id ?? ''}|${p.deviceId ?? ''}`;
  const sendOutcome = outcome?.key === ctxKey ? outcome : null;
  const result = sendOutcome?.result ?? null;
  const resultAt = sendOutcome?.at ?? null;
  // Giai đoạn B (AU-04): phiên bản bệnh nhân chưa xác nhận đọc thì không dựng cấu hình, nút nạp bị khóa.
  const ackMissing = needsPatientAck(plan);
  const prepared = plan && !ackMissing ? planToConfig(plan, p, new Date()) : null;
  // Stage 9C: kiểm cấu hình và giá trị trên dây qua dịch vụ thiết bị, màn không gọi trực tiếp lớp giao thức.
  const { cfg, errors } = checkTreatmentConfig(prepared, link.caps, PROTOCOL);
  const idInfo = link.identity?.kind === 'known' ? link.identity.info : null;
  const noDevice = !p.deviceId;
  // Stage 9C (gói C): điều kiện gửi, bước, vòng đời lệnh (gửi, máy nhận, máy chạy) tính ở dịch vụ thiết bị (configCommand.ts).
  const command = configCommandView({
    linkState: link.state, identity: link.identity, hasQueryInfo: !!PROTOCOL.messages.query_info, appProtocolVersion: PROTOCOL.protocolVersion,
    configReady: !!cfg && errors.length === 0, hasDevice: !noDevice, sending, result, resultAt,
    sessionState: link.lastStatus?.state ?? null, statusAt: link.lastStatusAt,
  });
  const { versionMismatch, unidentified, canSend } = command;

  const send = async () => {
    if (!cfg || !plan || !p.deviceId || !selected) return;
    // Hồ sơ máy chủ: lấy phác đồ mới nhất trước khi kiểm, bác sĩ có thể vừa đổi từ xa.
    if (server) { setSending(true); try { await refreshServer(); } finally { setSending(false); } }
    // 27/11/2026 (FR7): kiểm lại trên dữ liệu mới nhất ngay trước khi gửi (bác sĩ có thể vừa ban hành phiên bản mới, thu hồi máy).
    const why = loadBlockerNow({ patientId: p.id, woundId: selected.wound.id, planId: plan.id, deviceId: p.deviceId });
    if (why) {
      notify('Chưa nạp được phác đồ', why);
      return;
    }
    const key = ctxKey;
    setSending(true);
    try {
      let linkId: string | undefined;
      // Gửi một lần rồi ghi nhật ký (dịch vụ thiết bị). Lỗi ghi nhật ký không đổi kết quả máy trả lời, chỉ được báo thêm.
      const { result: r, at, logError } = await sendTreatmentConfigOnce({ send: link.send, record: async (log) => { linkId = (await recordDeviceLink(log)).id; } }, cfg, {
        deviceId: p.deviceId!,
        patientId: p.id,
        planId: plan.id,
        planVersion: plan.version,
        woundId: selected.wound.id,
        transport: link.kind,
        protocolVersion: PROTOCOL.protocolVersion,
        capsSource: link.capsSource,
      });
      setOutcome({ key, result: r, at, linkId });
      if (logError) notify('Chưa ghi được nhật ký nạp', logError instanceof Error ? logError.message : String(logError));
    } finally {
      setSending(false);
    }
  };

  const step = command.step;
  // 30/11/2026: bệnh nhân thấy 4 trạng thái tách bạch: Đọc phác đồ (chưa xác nhận đã đọc), Nạp phác đồ (kết nối và gửi),
  // Máy đã nhận phác đồ (có ACK), Đang thực hiện (máy báo đang chạy). Chỉ đổi cách hiển thị, điều kiện gửi giữ nguyên.
  const running = link.lastStatus?.state === 'running';
  const patientStep = ackMissing ? 1 : result?.kind === 'acked' ? (running ? 4 : 3) : 2;
  // NAK mà gửi lại cũng vô ích (BAD_FIELDS, mã lạ): ẩn Gửi lại, đưa người bệnh sang báo sự cố.
  const noRetry = command.noRetry;

  // Stage 7: thanh trạng thái và bảng tổng quan chỉ đọc dữ liệu đã có (đường truyền, INF, STA, kết quả gửi); không gửi lệnh nào.
  const deviceCode = p.deviceId ? device(p.deviceId)?.code ?? p.deviceId : null;
  const st = link.lastStatus;
  const shown = sessionDisplay({ linkState: link.state, state: st?.state ?? null, statusAt: link.lastStatusAt, now, staleAfterSec: STALE_AFTER_SEC });
  // Đủ điều kiện nạp: đúng điều kiện của nút nạp, bỏ cờ đang gửi.
  const readyToSend = command.readyToSend;
  const nakBusy = command.nakBusy;
  const status = deviceStatusView({ linkState: link.state, sessionState: st?.state ?? null, sessionView: shown.view, readyToSend, nakBusy, unidentified });
  const sessionText = !st ? 'Chưa nhận trạng thái' : shown.view === 'lost' || shown.view === 'stale' ? 'Không rõ' : SESSION_LABEL[st.state];
  const updatedAt = [link.lastStatusAt, resultAt].filter((x): x is string => !!x).sort().pop() ?? null;
  const noCourseText = hasExpiredPlan(data.plans, p.id) ? EXPIRED_TEXT : 'Bác sĩ chưa xác nhận phác đồ nào cho bạn.';
  const reasonText = !courses.length ? noCourseText : !selected ? 'Chưa chọn vết thương. Hãy chọn vết thương ở trên.' : ackMissing ? 'Hãy đọc và xác nhận phác đồ trước khi nạp.' : link.state !== 'connected' ? 'Kết nối máy bằng cáp USB trước.' : !cfg || errors.length > 0 ? 'Phác đồ chưa sẵn sàng. Xem thông báo ở trên.' : 'Máy chưa sẵn sàng nhận phác đồ. Xem thông báo ở trên.';
  const openMonitor = () => router.push({ pathname: '/session-monitor', params: { patientId: p.id, ...(selected ? { woundId: selected.wound.id } : {}), ...(sendOutcome?.linkId ? { linkId: sendOutcome.linkId } : {}) } });

  // Thông báo trạng thái gửi đi cùng nút trong chân màn (GĐ-9): bấm nạp là thấy phản hồi ngay, không phải cuộn.
  const sendNotices = (
    <>
      {/* P0 DV-04: phân biệt đang gửi với máy đã nhận; chỉ báo thành công khi có ACK. */}
      {sending && <Notice tone={semantic.info.tone} icon="hourglass-outline">Đang nạp phác đồ. Hãy chờ máy xác nhận.</Notice>}
      {result && !sending && (
        <Notice tone={semantic[SEND_RESULT[result.kind].role].tone} icon={SEND_RESULT[result.kind].icon as IconName}>
          {`${patientSendResultLabel(result)}${resultAt ? ` (lúc ${new Date(resultAt).toLocaleTimeString('vi-VN')})` : ''}`}
        </Notice>
      )}
      {result?.kind === 'acked' && !sending && link.state !== 'connected' && (
        <Notice tone={semantic.warning.tone} icon="unlink-outline">Đã mất kết nối sau khi máy nhận phác đồ. Cắm lại cáp và chạm “Kết nối” trước khi theo dõi phiên.</Notice>
      )}
    </>
  );

  // Một nút chính mỗi bước (V04), đặt ở chân màn: bước 1 "Kết nối", bước 2 "Nạp phác đồ vào máy", bước 3 "Theo dõi phiên điều trị".
  // Điều kiện bật, tắt và hàm gọi giữ nguyên bản trước Stage 7. Không tự chuyển sang T02 (QĐ-6).
  const footer = (
    <View style={{ gap: 8 }}>
      {sendNotices}
      {link.state !== 'connected' ? (
        <>
          {link.state === 'error' && <Notice tone={semantic.danger.tone} icon="alert-circle-outline">Chưa kết nối được máy. Kiểm tra máy đã bật và cáp đã cắm chặt, rồi chạm “Kết nối”.</Notice>}
          <Button key="ket-noi" label="Kết nối" icon="link-outline" onPress={link.connect} loading={link.state === 'connecting'} />
          {result?.kind === 'acked' && <Button key="theo-doi-phu" label="Theo dõi phiên điều trị" variant="secondary" icon="pulse-outline" onPress={openMonitor} />}
        </>
      ) : result?.kind === 'acked' ? (
        <Button key="theo-doi" label="Theo dõi phiên điều trị" icon="pulse-outline" onPress={openMonitor} armAfterMs={ARM_AFTER_MS} />
      ) : (
        <>
          {/* Stage 8 (S8-B01): nút nạp hiện đúng chỗ nút Kết nối vừa bấm; chạm lần hai vào chỗ cũ không được gửi phác đồ. */}
          <Button key="nap" label="Nạp phác đồ vào máy" icon="arrow-down-circle-outline" onPress={send} disabled={!canSend} loading={sending} reason={reasonText} armAfterMs={ARM_AFTER_MS} />
          {result && canSend && !noRetry && <Button label="Gửi lại" variant="secondary" icon="refresh-outline" onPress={send} />}
        </>
      )}
      {noRetry && <Button label="Báo sự cố thiết bị" variant="secondary" icon="chatbubble-ellipses-outline" onPress={() => router.push({ pathname: '/report', params: { kind: 'device' } })} />}
    </View>
  );

  const courseCard = courses.length === 0 ? (
    <Card>
      <Muted>{noCourseText}</Muted>
    </Card>
  ) : (
    <>
      {courses.length > 1 && !params.woundId && (
        <Choices<string> value={chosen} onChange={setChosen} options={courses.map((c) => ({ value: c.wound.id, label: `${c.wound.code}: ${c.wound.location}` }))} />
      )}
      {viewedOther && plan && (
        <Notice tone="amber" icon="document-text-outline">{`Bác sĩ đã đổi phác đồ. Máy sẽ nhận phiên bản ${plan.version}.`}</Notice>
      )}
      {!selected ? (
        params.woundId
          ? <Notice tone="amber">{`Vết thương ${fixedWound?.code ?? ''} hiện không có phác đồ đang áp dụng nên chưa nạp được. Hãy xem Lịch điều trị hoặc báo bác sĩ.`}</Notice>
          : <Muted>Bạn có nhiều vết thương đang điều trị. Hãy chọn vết thương của phiên này.</Muted>
      ) : ackMissing && plan ? (
        <Card><PlanAckCard plan={plan} wound={selected.wound} /></Card>
      ) : prepared && 'missing' in prepared ? (
        <Notice tone="red">{`Phác đồ còn thiếu ${prepared.missing.map((m) => PATIENT_MISSING_LABEL[m]).join(', ')}. Hãy báo bác sĩ để cập nhật.`}</Notice>
      ) : (
        <Card testID="phien-chuan-bi">
          <InfoRow label="Vết thương" value={`${selected.wound.code}: ${selected.wound.location}`} />
          {params.date ? <InfoRow label="Ngày theo lịch" value={fmtDate(params.date)} /> : null}
          {/* Thông số đầy đủ nằm ở màn Phác đồ. Ở đây chỉ cần vết, thời gian và phiên bản để đối chiếu trước khi nạp. */}
          {cfg && <InfoRow label="Thời gian mỗi lần điều trị" value={fmtDuration(cfg.minTreatmentTimeSec)} />}
          {plan && <InfoRow label="Phiên bản phác đồ" value={`${plan.version}, đã đọc`} />}
          {errors.map((e) => <Notice key={e} tone="red">{PATIENT_CONFIG_ERROR[e]}</Notice>)}
        </Card>
      )}
    </>
  );

  return (
    <Screen
      header={
        <Header back help="prepare" title="Chuẩn bị phiên điều trị"
          identity={{ patient: p, wound: selected?.wound.code, location: selected ? woundShortName(selected.wound) : 'Chưa chọn vết thương' }}>
          <View style={{ paddingHorizontal: space.l, paddingBottom: space.s }}><DeviceStatusBar status={status} deviceCode={deviceCode} linkState={link.state} simulated={link.kind === 'simulated'} sessionText={sessionText} updatedAt={updatedAt} /></View>
        </Header>
      }
      footer={footer}>
      <View style={{ gap: space.s }}>
        <Text style={{ fontSize: T.body, color: C.text, fontWeight: '500' }}>{`Bước ${patientStep}/${PATIENT_STEPS.length} · ${PATIENT_STEPS[patientStep - 1]}`}</Text>
        <StepRow compact steps={PATIENT_STEPS} step={patientStep} />
      </View>
      {noDevice && <Notice tone="red">Hồ sơ của bạn chưa có máy. Hãy liên hệ bác sĩ phụ trách để được giao máy.</Notice>}
      {unidentified && <Notice tone="red">{PATIENT_UNIDENTIFIED}</Notice>}
      {versionMismatch && idInfo && <Notice tone="red">{patientIncompatible(idInfo.protocolVersion, PROTOCOL.protocolVersion)}</Notice>}

      {result?.kind === 'acked' && (
        <>
          {/* UX-03 (Đợt 8): phiên chỉ được ghi khi màn Theo dõi đang mở (session-monitor.tsx), nên nói thứ tự hai thao tác ngay tại đây. */}
          <Section title="Bước tiếp theo">
            <Card hero>
              <Text style={{ color: C.text }}>{'1. Chạm “Theo dõi phiên điều trị”.\n2. Sau đó mới bấm nút bắt đầu trên máy.'}</Text>
              <Muted>Phiên điều trị chỉ được ghi lại khi màn hình theo dõi đang mở.</Muted>
            </Card>
          </Section>
          {canSend && <View style={{ alignItems: 'center' }}><TextLink label="Nạp lại phác đồ" onPress={send} /></View>}
        </>
      )}

      {/* Phác đồ và vết của phiên hiện ở mọi bước, đặt trước phần kết nối: đọc trước, nối máy sau. */}
      <Section title="Phiên đang chuẩn bị">{courseCard}</Section>

      <Section title={step === 1 ? 'Kết nối máy' : 'Thiết bị'}>
        <Card>
          {/* Stage 9A: sơ đồ nối máy chỉ ở bước 1 (tác vụ kết nối). Trạng thái máy, cáp và giờ cập nhật nằm ở thanh trạng thái đầu màn. */}
          {step === 1 ? <LinkDiagram linkState={link.state} deviceCode={deviceCode} /> : <InfoRow label="Máy" value={deviceCode ?? 'Chưa giao máy'} />}
          {link.detail ? <Muted>{link.detail}</Muted> : null}
          {/* Ngắt kết nối là thao tác phụ, đặt trong thẻ thiết bị, tách khỏi nút chính ở chân màn để tránh bấm nhầm. */}
          {link.state === 'connected'
            ? <Button label="Ngắt kết nối" variant="secondary" icon="close-circle-outline" onPress={link.disconnect} />
            : <Muted>Bật máy, nối cáp USB với điện thoại rồi chọn “Kết nối”.</Muted>}
        </Card>
      </Section>
    </Screen>
  );
}

/** Cùng ngưỡng hiển thị với T02 (session-monitor.tsx). */
const STALE_AFTER_SEC = 5;
// Stage 8 (S8-B01, S8-B02): nút ở chân màn đổi chỗ cho nhau sau Kết nối và sau ACK. Lần chạm trong 800 ms đầu bị bỏ qua để chạm đúp
// không gửi phác đồ hay mở T02 ngoài ý muốn. 800 ms: gấp hơn hai lần ngưỡng chạm đúp mặc định 300 ms của Android; đề xuất, chưa thử người dùng.
const ARM_AFTER_MS = 800;
/** Bốn trạng thái của phiên đang chuẩn bị. */
const PATIENT_STEPS = ['Đọc phác đồ', 'Nạp phác đồ', 'Máy đã nhận phác đồ', 'Đang thực hiện'];
