import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { NoAccess, useCanView } from '@/components/roles/Guard';
import { useConnectionLog } from '@/components/equipment/useConnectionLog';
import { Text } from '@/components/base/Text';
import { BeforeChecklist } from '@/components/capture/BeforeChecklist';
import { MoreMenu } from '@/components/base/MoreMenu';
import { PlanAckCard, useAckPlan } from '@/components/plan/PlanAckCard';
import { OwnWoundQuestion } from '@/components/patient/PatientCheck';
import { DoseGrid } from '@/components/plan/PlanWeek';
import { EXPIRED_TEXT, hasExpiredPlan } from '@/lib/plan/planLifecycle';
import { needsPatientAck } from '@/lib/plan/planVersion';
import { LinkDiagram } from '@/components/equipment/DeviceStatus';
import {
  Button,
  Card,
  Choices,
  Header,
  Muted,
  Notice,
  Screen,
  StepRow,
  TextLink,
  type IconName,
} from '@/components/base/ui';
import { fmtDuration, localDay } from '@/lib/plan/course';
import { fmtClock, fmtDate } from '@/lib/format';
import { planToConfig, PROTOCOL } from '@/lib/device';
import type { SendResult } from '@/lib/device/sender';
import { configCommandView, sendTreatmentConfigOnce } from '@/lib/device/configCommand';
import { checkTreatmentConfig } from '@/lib/device/treatmentConfig';
import { useDeviceLink } from '@/lib/device/useDeviceLink';
import {
  PATIENT_CONFIG_ERROR,
  PATIENT_MISSING_LABEL,
  PATIENT_UNIDENTIFIED,
  patientIncompatible,
  patientSendResultLabel,
} from '@/lib/patient/patientDeviceText';
import { notify } from '@/lib/dialog';
import { useLookups, useStore } from '@/lib/store';
import { woundShortName } from '@/lib/wound/woundLocation';
import { C, semantic, space, T } from '@/theme';
import { SEND_RESULT } from '@/theme.status';

/** Chuẩn bị phiên: nạp phác đồ bác sĩ đã xác nhận xuống máy qua USB/UART (giai đoạn 1: thiết bị giả lập). Chỉ bệnh nhân vào được.
 * Cùng tiêu đề, thẻ và khoảng cách với giao diện bác sĩ; bỏ bảng trạng thái lặp lại thanh trạng thái và phần dữ liệu kỹ thuật. */
export default function ConnectDevice() {
  // FR6, FR7: woundId, planId là vết và phiên bản bệnh nhân đã chọn ở lịch (mục lịch = mã phác đồ + ngày).
  const params = useLocalSearchParams<{ patientId?: string; woundId?: string; planId?: string; date?: string }>();
  const { data, me, recordDeviceLink, loadBlockerNow, server, refreshServer } = useStore();
  const { patient, woundsOf, coursePlan, device } = useLookups();
  const p = patient(me?.role === 'patient' ? me.patientId : params.patientId);
  const canView = useCanView(p);
  const link = useDeviceLink();
  // Giai đoạn B (CN4 D4): ghi nhật ký kết nối, ngắt kết nối; chỉ đọc trạng thái đường truyền.
  useConnectionLog(link.state, link.kind);
  const [chosen, setChosen] = useState<string>(params.woundId ?? '');
  const [sending, setSending] = useState(false);
  // T04: kết quả nạp gắn với đúng (vết, phiên bản, máy). Đổi vết, đổi phiên bản hoặc đổi máy thì kết quả cũ không hiện.
  // P0 DV-05: thời điểm nhận kết quả đi cùng kết quả, để "Máy đã nhận" luôn kèm mốc giờ.
  const [outcome, setOutcome] = useState<{ key: string; result: SendResult; at: string; linkId?: string } | null>(null);
  // Máy nhận xong thì sang màn theo dõi ngay, trừ khi bệnh nhân đã rời màn này.
  const navigation = useNavigation();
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
  const selected = params.woundId
    ? courses.find((c) => c.wound.id === params.woundId)
    : courses.length === 1
      ? courses[0]
      : courses.find((c) => c.wound.id === chosen);

  const reading = useAckPlan(selected?.plan);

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
    linkState: link.state,
    identity: link.identity,
    hasQueryInfo: !!PROTOCOL.messages.query_info,
    appProtocolVersion: PROTOCOL.protocolVersion,
    configReady: !!cfg && errors.length === 0,
    hasDevice: !noDevice,
    sending,
    result,
    resultAt,
    sessionState: link.lastStatus?.state ?? null,
    statusAt: link.lastStatusAt,
  });
  const { versionMismatch, unidentified, canSend } = command;

  const send = async () => {
    if (!cfg || !plan || !p.deviceId || !selected) return;
    // Hồ sơ máy chủ: lấy phác đồ mới nhất trước khi kiểm, bác sĩ có thể vừa đổi từ xa.
    if (server) {
      setSending(true);
      try {
        await refreshServer();
      } finally {
        setSending(false);
      }
    }
    // FR7: kiểm lại trên dữ liệu mới nhất ngay trước khi gửi (bác sĩ có thể vừa ban hành phiên bản mới, thu hồi máy).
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
      const {
        result: r,
        at,
        logError,
      } = await sendTreatmentConfigOnce(
        {
          send: link.send,
          record: async (log) => {
            linkId = (await recordDeviceLink(log)).id;
          },
        },
        cfg,
        {
          deviceId: p.deviceId!,
          patientId: p.id,
          planId: plan.id,
          planVersion: plan.version,
          woundId: selected.wound.id,
          transport: link.kind,
          protocolVersion: PROTOCOL.protocolVersion,
          capsSource: link.capsSource,
        },
      );
      setOutcome({ key, result: r, at, linkId });
      if (logError) notify('Chưa lưu được lần nạp', logError instanceof Error ? logError.message : String(logError));
      if (r.kind === 'acked' && navigation.isFocused()) openMonitor(linkId);
    } finally {
      setSending(false);
    }
  };

  // Ba bước bệnh nhân thấy: đọc phác đồ, nối máy và nạp, bắt đầu trên máy. Chỉ đổi cách hiển thị, điều kiện gửi giữ nguyên.
  const acked = result?.kind === 'acked';
  const patientStep = ackMissing ? 1 : acked ? 3 : 2;
  // NAK mà gửi lại cũng vô ích (BAD_FIELDS, mã lạ): ẩn Gửi lại, đưa người bệnh sang báo sự cố.
  const noRetry = command.noRetry;
  const deviceCode = p.deviceId ? (device(p.deviceId)?.code ?? p.deviceId) : null;
  const noCourseText = hasExpiredPlan(data.plans, p.id) ? EXPIRED_TEXT : 'Bác sĩ chưa xác nhận phác đồ nào cho bạn.';
  const reasonText = !courses.length
    ? noCourseText
    : !selected
      ? 'Chưa chọn vết thương. Hãy chọn vết thương ở trên.'
      : ackMissing
        ? 'Hãy đọc và xác nhận phác đồ trước khi nạp.'
        : link.state !== 'connected'
          ? 'Kết nối máy bằng cáp USB trước.'
          : !cfg || errors.length > 0
            ? 'Phác đồ chưa sẵn sàng để nạp. Xem thông báo ở trên.'
            : 'Máy chưa sẵn sàng nhận phác đồ. Xem thông báo ở trên.';
  const openMonitor = (linkId = sendOutcome?.linkId) =>
    router.push({
      pathname: '/session-monitor',
      params: { patientId: p.id, ...(selected ? { woundId: selected.wound.id } : {}), ...(linkId ? { linkId } : {}) },
    });

  // Thông báo trạng thái gửi đi cùng nút trong chân màn (GĐ-9): bấm nạp là thấy phản hồi ngay, không phải cuộn.
  // Máy đã nhận thì thân màn nói, chân màn không lặp lại.
  const sendNotices = (
    <>
      {/* P0 DV-04: phân biệt đang gửi với máy đã nhận; chỉ báo thành công khi có ACK. */}
      {sending && (
        <Notice tone={semantic.info.tone} icon="hourglass-outline">
          Đang nạp phác đồ. Hãy chờ máy xác nhận.
        </Notice>
      )}
      {result && !acked && !sending && (
        <Notice tone={semantic[SEND_RESULT[result.kind].role].tone} icon={SEND_RESULT[result.kind].icon as IconName}>
          {`${patientSendResultLabel(result)}${resultAt ? ` (lúc ${fmtClock(resultAt)})` : ''}`}
        </Notice>
      )}
      {acked && link.state !== 'connected' && (
        <Notice tone={semantic.warning.tone} icon="unlink-outline">
          Máy đã nhận phác đồ nhưng cáp vừa mất kết nối. Cắm lại cáp, rồi chạm “Kết nối”.
        </Notice>
      )}
    </>
  );

  // Một nút chính mỗi bước (V04), đặt ở chân màn. Điều kiện bật, tắt và hàm gọi giữ nguyên bản trước Stage 7.
  const connect = (
    <>
      {link.state === 'error' && (
        <Notice tone={semantic.danger.tone} icon="alert-circle-outline">
          Chưa kết nối được với máy. Kiểm tra máy đã bật và cáp đã cắm chặt, rồi chạm “Kết nối”.
        </Notice>
      )}
      <Button
        key="ket-noi"
        label="Kết nối"
        icon="link-outline"
        onPress={link.connect}
        loading={link.state === 'connecting'}
      />
    </>
  );
  const footer = !selected ? null : (
    <View style={{ gap: space.s }}>
      {sendNotices}
      {patientStep === 1 ? (
        <Button
          key="da-doc"
          label={reading.label}
          icon="checkmark-done-outline"
          onPress={reading.ack}
          loading={reading.busy}
          disabled={reading.locked}
          reason={reading.reason}
        />
      ) : acked ? (
        <>
          {link.state !== 'connected' && connect}
          <Button
            key="theo-doi"
            label="Theo dõi điều trị"
            icon="pulse-outline"
            variant={link.state === 'connected' ? 'primary' : 'secondary'}
            onPress={() => openMonitor()}
            armAfterMs={ARM_AFTER_MS}
          />
        </>
      ) : link.state !== 'connected' ? (
        connect
      ) : (
        <>
          {/* Stage 8 (S8-B01): nút nạp hiện đúng chỗ nút Kết nối vừa bấm; chạm lần hai vào chỗ cũ không được gửi phác đồ. */}
          <Button
            key="nap"
            label="Nạp phác đồ vào máy"
            icon="arrow-down-circle-outline"
            onPress={send}
            disabled={!canSend}
            loading={sending}
            reason={reasonText}
            armAfterMs={ARM_AFTER_MS}
          />
          {result && canSend && !noRetry && (
            <Button label="Gửi lại" variant="secondary" icon="refresh-outline" onPress={send} />
          )}
        </>
      )}
      {noRetry && (
        <Button
          label="Báo sự cố máy"
          variant="secondary"
          icon="chatbubble-ellipses-outline"
          onPress={() => router.push({ pathname: '/report', params: { kind: 'device' } })}
        />
      )}
    </View>
  );

  const simulated = link.kind === 'simulated' ? <Muted style={{ textAlign: 'center' }}>Máy giả lập</Muted> : null;
  const body =
    courses.length === 0 ? (
      <Card flat>
        <Muted>{noCourseText}</Muted>
      </Card>
    ) : (
      <>
        {courses.length > 1 && !params.woundId && (
          <Choices<string>
            value={chosen}
            onChange={setChosen}
            options={courses.map((c) => ({ value: c.wound.id, label: woundShortName(c.wound) }))}
          />
        )}
        {viewedOther && plan && (
          <Notice tone="amber" icon="document-text-outline">
            {'Bác sĩ đã đổi phác đồ. Máy sẽ nhận phác đồ mới.'}
          </Notice>
        )}
        {!selected ? (
          params.woundId ? (
            <Notice tone="amber">{`Vết thương này hiện không có phác đồ đang áp dụng nên chưa nạp được. Hãy gọi cho bác sĩ.`}</Notice>
          ) : (
            <Muted>Bạn có nhiều vết thương đang điều trị. Hãy chọn vết thương cần điều trị lần này.</Muted>
          )
        ) : ackMissing && plan ? (
          <>
            {!reading.ext && (
              <Card>
                <OwnWoundQuestion plan={plan} wound={selected.wound} value={reading.own} onChange={reading.setOwn} />
              </Card>
            )}
            <Card>
              <PlanAckCard plan={plan} wound={selected.wound} footerAction />
            </Card>
            {!reading.ext && <BeforeChecklist />}
          </>
        ) : acked && plan ? (
          <Card testID="may-da-nhan" style={{ alignItems: 'center', paddingVertical: space.xl }}>
            <Ionicons name="checkmark-circle" size={88} color={C.green} />
            <Text
              accessibilityRole="header"
              style={{ fontSize: T.titleL, fontWeight: '700', color: C.navy, textAlign: 'center' }}
            >
              Máy đã nhận phác đồ
            </Text>
            <Muted style={{ textAlign: 'center' }}>
              {[
                deviceCode,
                cfg && fmtDuration(cfg.minTreatmentTimeSec),
                plan.doseLevel != null && `Mức ${plan.doseLevel}`,
                resultAt && fmtClock(resultAt),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Muted>
            {canSend && <TextLink label="Nạp lại phác đồ" onPress={send} />}
          </Card>
        ) : prepared && 'missing' in prepared ? (
          <Notice tone="red">{`Phác đồ còn thiếu ${prepared.missing.map((m) => PATIENT_MISSING_LABEL[m]).join(', ')}. Hãy gọi bác sĩ để bổ sung.`}</Notice>
        ) : (
          <>
            <Card testID="may-va-cap">
              <LinkDiagram linkState={link.state} deviceCode={deviceCode} />
              {link.detail ? <Muted>{link.detail}</Muted> : null}
              {link.state !== 'connected' && (
                <Muted style={{ textAlign: 'center' }}>Bật máy, nối cáp USB với điện thoại rồi chạm “Kết nối”.</Muted>
              )}
              {simulated}
            </Card>
            <Card testID="phien-chuan-bi">
              {plan && <DoseGrid plan={plan} />}
              <Muted style={{ textAlign: 'center' }}>
                {[
                  params.date ? `Buổi ngày ${fmtDate(params.date)}` : null,
                  plan ? `Phác đồ cập nhật ${fmtDate(localDay(plan.editedAt))}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Muted>
              {errors.map((e) => (
                <Notice key={e} tone="red">
                  {PATIENT_CONFIG_ERROR[e]}
                </Notice>
              ))}
            </Card>
          </>
        )}
      </>
    );

  return (
    <Screen
      header={
        <Header
          back
          help="prepare"
          title={PATIENT_STEPS[patientStep - 1]}
          subtitle={selected ? woundShortName(selected.wound) : 'Chưa chọn vết thương'}
          rightInline={link.state === 'connected'}
          right={
            link.state === 'connected' ? (
              <MoreMenu
                title="Máy"
                testID="menu-nap"
                items={[
                  {
                    label: 'Ngắt kết nối',
                    icon: 'close-circle-outline',
                    onPress: link.disconnect,
                    testID: 'menu-ngat-ket-noi',
                  },
                ]}
              />
            ) : undefined
          }
        >
          <View style={{ paddingHorizontal: space.l, paddingBottom: space.s }}>
            <StepRow compact steps={PATIENT_STEPS} step={patientStep} />
          </View>
        </Header>
      }
      footer={footer}
    >
      {noDevice && <Notice tone="red">Hồ sơ của bạn chưa có máy. Hãy gọi bác sĩ phụ trách để được giao máy.</Notice>}
      {unidentified && <Notice tone="red">{PATIENT_UNIDENTIFIED}</Notice>}
      {versionMismatch && idInfo && (
        <Notice tone="red">{patientIncompatible(idInfo.protocolVersion, PROTOCOL.protocolVersion)}</Notice>
      )}
      {body}
    </Screen>
  );
}

// Stage 8 (S8-B01, S8-B02): nút ở chân màn đổi chỗ cho nhau sau Kết nối và sau ACK. Lần chạm trong 800 ms đầu bị bỏ qua để chạm đúp
// không gửi phác đồ hay mở T02 ngoài ý muốn. 800 ms: gấp hơn hai lần ngưỡng chạm đúp mặc định 300 ms của Android; đề xuất, chưa thử người dùng.
const ARM_AFTER_MS = 800;
/** Ba bước của bệnh nhân; tên bước cũng là tiêu đề màn. */
const PATIENT_STEPS = ['Đọc phác đồ', 'Nối máy và nạp', 'Bắt đầu trên máy'];
