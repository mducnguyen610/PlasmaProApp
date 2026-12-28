import { notify, success } from '@/lib/dialog';
/**
 * Logic chốt 25/11/2026 (TONG-HOP-LOGIC-BAC-SI.md mục 4.1, 4.3, 5; M22, M23, M29, M31, M32, M34, M35): thẻ Phác đồ ở trang vết thương
 * của bác sĩ. Từ trên xuống: phác đồ đang hoạt động (Gia hạn, Tạm dừng hoặc Tiếp tục, Kết thúc sớm, Xem chi tiết), lịch điều trị
 * (phiên dự kiến với 9 trạng thái, hoãn hoặc hủy phiên chưa diễn ra), lịch sử phác đồ (chỉ xem), nút "+ Tạo phác đồ mới".
 * Không gửi lệnh nào xuống thiết bị (kết thúc, tạm dừng, hoãn, hủy chỉ đổi dữ liệu trong ứng dụng).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { MoreMenu, type MenuItem } from '@/components/base/MoreMenu';
import { PatientRow } from '@/components/patient/PatientCheck';
import { Sheet } from '@/components/base/Sheet';
import { Text } from '@/components/base/Text';
import {
  Button,
  Card,
  Chip,
  Disclosure,
  Field,
  InfoRow,
  Muted,
  Screen,
  Notice,
  SectionTitle,
  StatusChip,
  TextLink,
} from '@/components/base/ui';
import { fmtDuration, localDay, phaseLabel, phasesOf, sessionsForWound } from '@/lib/plan/course';
import { sessionsOfPatient } from '@/lib/patient/patientSessions';
import { planDraftOf } from '@/lib/plan/planCard';
import { planPhotoCandidates } from '@/lib/plan/planVersion';
import { modeLabel } from '@/lib/device/capabilities';
import { fmtDate, fmtDateTime, maskDateInput, PLAN_STATUS } from '@/lib/format';
import {
  extendBlocker,
  isOpenStatus,
  protocolsOfWound,
  versionStatusLabel,
  type ProtocolView,
} from '@/lib/plan/planLifecycle';
import { protocolSlots, slotChangeBlocker, slotSummary, SLOT_STATUS, type Slot } from '@/lib/plan/sessionSchedule';
import { useLookups, useStore } from '@/lib/store';
import type { Device, DeviceEvent, DeviceSession, Patient, TreatmentPlan, Wound } from '@/lib/types';
import { bar, C, numeric, radius, T, space } from '@/theme';
import { PLAN } from '@/theme.status';

export const fromVnDate = (s: string) => {
  const m = s.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

/** Tóm tắt thông số và lịch của một phiên bản (một dòng mỗi ý). */
export function planSummaryLines(v: TreatmentPlan): string[] {
  const params = [
    v.treatmentMode ? `Chế độ ${modeLabel(v.treatmentMode)}` : null,
    v.doseLevel != null ? `mức ${v.doseLevel}` : null,
    v.durationSec != null ? `${fmtDuration(v.durationSec)} mỗi lần` : null,
  ]
    .filter(Boolean)
    .join(', ');
  const sched = phasesOf(v).map(phaseLabel).join(', sau đó ');
  return [
    params || 'Chưa đặt thông số',
    `${sched}${v.sessionsPerDay && v.sessionsPerDay > 1 ? `, ${v.sessionsPerDay} lần mỗi buổi` : ''}`,
    v.timeWindow ? `Khung giờ ${v.timeWindow.from} đến ${v.timeWindow.to}` : 'Chưa đặt khung giờ',
  ];
}

/**
 * Phiên của vết: chỉ phiên của đúng bệnh nhân (theo chủ phiên, không theo máy đang giữ) và ghi đúng vết này.
 * FR11: bỏ quy tắc cũ "phiên không ghi vết của máy bệnh nhân đang giữ" vì quy tắc đó tính nhầm phiên của người dùng
 * trước trên cùng máy, hoặc phiên chưa gắn vết, vào tiến độ của vết.
 */
export function woundSessions<S extends DeviceSession>(
  data: { sessions: S[]; devices: Device[]; deviceEvents?: DeviceEvent[] },
  w: Wound,
  p: Patient,
): S[] {
  return sessionsForWound(
    sessionsOfPatient(data.sessions, p.id, { devices: data.devices, deviceEvents: data.deviceEvents }),
    w.id,
  );
}

type Ask =
  | { kind: 'extend' | 'pause' | 'end' | 'endThenNew'; view: ProtocolView }
  | { kind: 'slot'; view: ProtocolView; slot: Slot; change: 'postpone' | 'cancel' };

/** Cả màn Phác đồ của một vết. `header` và phần căn cứ (`children`) do màn truyền vào; nút bắt đầu việc nằm ngay dưới tiêu đề (DESIGN_SYSTEM.md 1.14). */
export function ProtocolTab({
  patient: p,
  wound: w,
  canEdit,
  header,
  children,
}: {
  patient: Patient;
  wound: Wound;
  canEdit: boolean;
  header: ReactNode;
  children?: ReactNode;
}) {
  const { data, me, extendPlan, setPlanPaused, endPlan, changeSessionSlot } = useStore();
  const { account } = useLookups();
  const today = localDay();
  const views = protocolsOfWound(data.plans, p.id, w.id);
  const openView = views.find((v) => v.open);
  const history = views.filter((v) => v !== openView);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const busy = useRef(false);
  const [working, setWorking] = useState(false);
  const [showSlots, setShowSlots] = useState(false);
  const sessions = woundSessions(data, w, p);
  const slotsOf = (v: ProtocolView) =>
    protocolSlots({
      versions: v.versions,
      sessions,
      changes: data.sessionChanges ?? [],
      live: data.liveSessions,
      today,
      nextProtocolStart: views
        .map((x) => x.startDate)
        .filter((d) => d > v.startDate)
        .sort()[0],
    });
  const openNew = () => router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } });
  const close = () => {
    setAsk(null);
    setReason('');
    setDate('');
    setErr(null);
  };
  const run = async (op: () => Promise<void>, done: string, after?: () => void) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    try {
      await op();
      close();
      success(done, '');
      after?.();
    } catch (e) {
      notify('Chưa cập nhật được phác đồ', e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };
  const submit = () => {
    if (!ask) return;
    if (ask.kind === 'extend') {
      const toEnd = fromVnDate(date);
      const why = extendBlocker(ask.view.current, toEnd, reason);
      if (why) return setErr(why);
      return run(() => extendPlan(ask.view.protocolId, toEnd!, reason), 'Đã gia hạn', undefined);
    }
    if (ask.kind === 'pause') {
      const paused = ask.view.current.status === 'active';
      if (!reason.trim()) return setErr(paused ? 'Nhập lý do tạm dừng.' : 'Nhập lý do tiếp tục.');
      return run(
        () => setPlanPaused(ask.view.current.id, paused, reason),
        paused ? 'Đã tạm dừng phác đồ' : 'Đã tiếp tục phác đồ',
      );
    }
    if (ask.kind === 'end' || ask.kind === 'endThenNew') {
      if (!reason.trim()) return setErr('Nhập lý do kết thúc phác đồ.');
      return run(
        () => endPlan(ask.view.protocolId, reason),
        'Đã kết thúc phác đồ',
        ask.kind === 'endThenNew' ? openNew : undefined,
      );
    }
    if (ask.kind !== 'slot') return;
    const newDate = ask.change === 'postpone' ? fromVnDate(date) : null;
    const why = slotChangeBlocker(ask.slot, ask.change, reason, newDate, today);
    if (why) return setErr(why);
    return run(
      () =>
        changeSessionSlot({
          protocolId: ask.view.protocolId,
          date: ask.slot.date,
          kind: ask.change,
          newDate: newDate ?? undefined,
          reason,
        }),
      ask.change === 'postpone' ? 'Đã hoãn buổi' : 'Đã hủy buổi',
    );
  };

  // M23: vết chưa từng có phác đồ. Bỏ khối Tổng quan (lặp diện tích và số ảnh của phần đầu trang); các bước tạo phác đồ
  // là điều kiện thực hiện nên chuyển vào mục thu gọn.
  const draft = planDraftOf(data, w.id, me?.id);
  const eligible = planPhotoCandidates(data.images, w.id, today).length > 0;
  const capture = () => router.push({ pathname: '/guided-capture', params: { woundId: w.id, tu: 'ho-so' } });
  const empty = (
    <Card testID="phac-do-trong">
      <SectionTitle>{history.length ? 'Chưa có phác đồ đang áp dụng' : 'Chưa có phác đồ'}</SectionTitle>
      {canEdit && (
        <>
          <Notice tone={eligible ? 'green' : 'amber'}>
            {eligible ? 'Đã có ảnh đạt yêu cầu hôm nay.' : 'Cần ảnh đạt yêu cầu trong ngày để tạo phác đồ.'}
          </Notice>
          <Button
            label={eligible ? (draft ? 'Tiếp tục thiết lập' : 'Tạo phác đồ') : 'Chụp ảnh'}
            onPress={eligible ? openNew : capture}
          />
          <Disclosure title="Điều kiện tạo phác đồ" icon="list-outline">
            <View style={{ gap: space.s, paddingBottom: space.s }}>
              {[
                'Có ảnh vết thương chụp hôm nay, chất lượng Đạt.',
                'Đặt thông số, lịch và khung giờ.',
                'Bệnh nhân xác nhận đã đọc trước buổi đầu tiên.',
              ].map((t, i) => (
                <View key={t} style={{ flexDirection: 'row', gap: space.s }}>
                  <Text style={[{ color: C.primary, fontWeight: '700' }, numeric]}>{i + 1}.</Text>
                  <Text style={{ flex: 1, color: C.text }}>{t}</Text>
                </View>
              ))}
            </View>
          </Disclosure>
        </>
      )}
    </Card>
  );

  const cur = openView?.current;
  const slots = openView ? slotsOf(openView) : [];
  const isLive = !!cur && isOpenStatus(cur.status);
  const expired = cur?.status === 'expired';
  const manage: MenuItem[] =
    openView && cur && canEdit
      ? [
          ...(isLive
            ? [
                {
                  label: 'Gia hạn',
                  icon: 'calendar-outline' as const,
                  testID: 'menu-gia-han',
                  onPress: () => setAsk({ kind: 'extend', view: openView }),
                },
              ]
            : []),
          ...(isLive && !expired
            ? [
                {
                  label: cur.status === 'active' ? 'Tạm dừng' : 'Tiếp tục',
                  icon: (cur.status === 'active' ? 'pause-outline' : 'play-outline') as 'pause-outline',
                  testID: 'menu-tam-dung',
                  onPress: () => setAsk({ kind: 'pause', view: openView }),
                },
              ]
            : []),
          {
            label: 'Tạo phác đồ',
            icon: 'add-circle-outline',
            testID: 'menu-tao-moi',
            onPress: () => setAsk({ kind: 'endThenNew', view: openView }),
          },
          {
            label: expired ? 'Kết thúc phác đồ' : 'Kết thúc sớm',
            icon: 'stop-circle-outline',
            danger: true,
            testID: 'menu-ket-thuc',
            onPress: () => setAsk({ kind: 'end', view: openView }),
          },
        ]
      : [];
  const next = slots.find((s) => !s.extra && (s.status === 'due_today' || s.status === 'upcoming'));
  const [, sched, window] = cur ? planSummaryLines(cur) : [];
  const action =
    !openView || !cur || !canEdit ? undefined : expired ? (
      <Button label="Gia hạn" icon="calendar-outline" onPress={() => setAsk({ kind: 'extend', view: openView })} />
    ) : cur.status === 'paused' ? (
      <Button label="Tiếp tục phác đồ" icon="play-outline" onPress={() => setAsk({ kind: 'pause', view: openView })} />
    ) : cur.status === 'active' && !openView.pending ? (
      <Button label="Đổi thông số" icon="create-outline" onPress={openNew} />
    ) : undefined;
  return (
    <Screen rememberScroll={'phac-do-' + w.id} header={header} topAction={action}>
      <View testID="man-phac-do" style={{ gap: space.l }}>
        {children}
        {openView && cur ? (
          <>
            <Card testID="phac-do-dang-hoat-dong">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                <View style={{ flex: 1, gap: space.xs }}>
                  <Text accessibilityRole="header" style={{ fontWeight: '700', fontSize: T.titleM, color: C.text }}>
                    {openView.title}
                  </Text>
                  <View style={{ flexDirection: 'row' }}>
                    <StatusChip status={PLAN[cur.status]} label={PLAN_STATUS[cur.status].label} />
                  </View>
                </View>
                <MoreMenu title="Quản lý phác đồ" label="Quản lý phác đồ" testID="menu-phac-do" items={manage} />
              </View>
              <Disclosure
                title="Thông số và lịch áp dụng"
                summary={[
                  'Phiên bản ' + cur.version,
                  cur.treatmentMode && modeLabel(cur.treatmentMode),
                  cur.doseLevel != null && 'Mức ' + cur.doseLevel,
                  cur.durationSec != null && fmtDuration(cur.durationSec),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              >
                {cur.treatmentMode && <InfoRow label="Chế độ" value={modeLabel(cur.treatmentMode)} />}
                {cur.doseLevel != null && <InfoRow label="Mức" value={String(cur.doseLevel)} />}
                {cur.durationSec != null && <InfoRow label="Thời lượng mỗi lần" value={fmtDuration(cur.durationSec)} />}
                <InfoRow label="Thời gian" value={`${fmtDate(openView.startDate)} đến ${fmtDate(cur.endDate)}`} />
                <InfoRow label="Lịch áp dụng" value={sched} />
                <InfoRow label="Khung giờ" value={window.replace(/^Khung giờ /, '')} />
              </Disclosure>
              {expired && (
                <Notice
                  tone="amber"
                  icon="alarm-outline"
                >{`Đã qua ngày kết thúc dự kiến (${fmtDate(cur.endDate)}). Bệnh nhân không điều trị được. Hãy gia hạn hoặc kết thúc phác đồ.`}</Notice>
              )}
              {openView.pending && (
                <Notice
                  tone="blue"
                  icon="time-outline"
                >{`Phiên bản ${openView.pending.version} chờ áp dụng từ ${fmtDate(openView.pending.effectiveFrom)}.`}</Notice>
              )}
              <TextLink
                label="Xem chi tiết"
                onPress={() =>
                  router.push({ pathname: '/plan-detail/[protocolId]', params: { protocolId: openView.protocolId } })
                }
              />
            </Card>
            <Card>
              <SectionTitle>Lịch điều trị</SectionTitle>
              <PlanProgress slots={slots} today={today} expanded={showSlots} />
              {cur.status === 'active' && next && (
                <InfoRow label="Buổi tiếp theo" value={next.date === today ? 'Hôm nay' : fmtDate(next.date)} />
              )}
              <Button
                label={showSlots ? 'Thu gọn lịch' : 'Xem lịch điều trị'}
                icon="calendar-outline"
                variant="outline"
                onPress={() => setShowSlots(!showSlots)}
              />
            </Card>
          </>
        ) : (
          empty
        )}

        {openView && showSlots && (
          <Card flat testID="lich-dieu-tri">
            <SectionTitle>Các buổi theo lịch</SectionTitle>
            <SlotList
              limit={3}
              slots={slots}
              plan={cur}
              canChange={canEdit && isLive && !expired}
              onChange={(slot, change) => setAsk({ kind: 'slot', view: openView, slot, change })}
            />
          </Card>
        )}

        {history.length > 0 && (
          <Card flat testID="lich-su-phac-do" style={{ paddingVertical: space.xs }}>
            <Disclosure title={`Lịch sử phác đồ (${history.length})`}>
              <View style={{ gap: space.xs, paddingBottom: space.s }}>
                {history.map((v) => {
                  const lastV = v.versions[v.versions.length - 1];
                  const label = versionStatusLabel(lastV) ?? PLAN_STATUS[v.current.status].label;
                  return (
                    <Disclosure
                      key={v.protocolId}
                      title={`${v.title}`}
                      summary={`${fmtDate(v.startDate)} đến ${fmtDate(v.endDate)} · ${label} · ${account(v.createdBy)?.name ?? 'Không rõ người tạo'}`}
                    >
                      <View style={{ gap: space.s, paddingBottom: space.s }}>
                        {planSummaryLines(v.current).map((l) => (
                          <Muted key={l}>{l}</Muted>
                        ))}
                        <SlotList slots={slotsOf(v)} plan={v.current} canChange={false} onChange={() => {}} />
                        <TextLink
                          label="Xem chi tiết"
                          onPress={() =>
                            router.push({ pathname: '/plan-detail/[protocolId]', params: { protocolId: v.protocolId } })
                          }
                        />
                      </View>
                    </Disclosure>
                  );
                })}
              </View>
            </Disclosure>
          </Card>
        )}

        <Sheet centered visible={!!ask} onClose={close} testID="bang-phac-do" title={askTitle(ask)}>
          {(ask?.kind === 'extend' || (ask?.kind === 'pause' && ask.view.current.status === 'paused')) && (
            <PatientRow patient={p} wound={w} />
          )}
          {ask?.kind === 'extend' && (
            <>
              <Muted>{`Ngày kết thúc hiện tại là ${fmtDate(ask.view.current.endDate)}. Gia hạn không tạo phiên bản mới.`}</Muted>
              <Muted>Bệnh nhân cần xác nhận đã đọc để điều trị tiếp sau ngày kết thúc cũ.</Muted>
            </>
          )}
          {ask?.kind === 'pause' && (
            <Muted>
              {ask.view.current.status === 'active'
                ? 'Bệnh nhân không điều trị được các buổi sắp tới. Nếu máy đang chạy, máy không tự dừng.'
                : 'Bệnh nhân sẽ điều trị lại theo phiên bản đang áp dụng.'}
            </Muted>
          )}
          {(ask?.kind === 'end' || ask?.kind === 'endThenNew') && (
            <Muted>
              {ask.kind === 'endThenNew'
                ? `Mỗi vết chỉ có một phác đồ đang hoạt động. ${ask.view.title} sẽ kết thúc, phác đồ mới được sao chép từ phác đồ này để chỉnh sửa.`
                : `${ask.view.title} sẽ chuyển xuống Lịch sử phác đồ, các phiên đã ghi giữ nguyên. Nếu máy đang chạy, máy không tự dừng.`}
            </Muted>
          )}
          {ask?.kind === 'slot' && (
            <Muted>
              {ask.change === 'postpone'
                ? 'Chuyển buổi sang ngày khác. Bệnh nhân thấy ngày mới, không thấy lý do.'
                : 'Bệnh nhân không cần điều trị buổi này. Buổi đã hủy vẫn hiện trong lịch.'}
            </Muted>
          )}
          {(ask?.kind === 'extend' || (ask?.kind === 'slot' && ask.change === 'postpone')) && (
            <Field
              label={ask.kind === 'extend' ? 'Ngày kết thúc mới' : 'Ngày mới'}
              value={date}
              onChangeText={(v) => setDate(maskDateInput(v))}
              keyboardType="number-pad"
              maxLength={10}
              placeholder="dd/mm/yyyy"
            />
          )}
          <Field label="Lý do" value={reason} onChangeText={setReason} placeholder="Bắt buộc" multiline />
          {err ? (
            <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>
              {err}
            </Text>
          ) : null}
          <Button
            label={askButton(ask)}
            variant={
              ask &&
              (ask.kind === 'end' || ask.kind === 'endThenNew' || (ask.kind === 'slot' && ask.change === 'cancel'))
                ? 'danger'
                : 'primary'
            }
            loading={working}
            onPress={submit}
          />
        </Sheet>
      </View>
    </Screen>
  );
}

function askTitle(ask: Ask | null): string {
  if (!ask) return '';
  if (ask.kind === 'slot') return `${ask.change === 'postpone' ? 'Hoãn' : 'Hủy'} buổi ${fmtDate(ask.slot.date)}?`;
  if (ask.kind === 'pause') return ask.view.current.status === 'active' ? 'Tạm dừng phác đồ?' : 'Tiếp tục phác đồ?';
  if (ask.kind === 'end' && ask.view.current.status === 'expired') return 'Kết thúc phác đồ?';
  return { extend: 'Gia hạn phác đồ', end: 'Kết thúc sớm phác đồ?', endThenNew: 'Kết thúc phác đồ hiện tại?' }[
    ask.kind
  ];
}

function askButton(ask: Ask | null): string {
  if (!ask) return '';
  if (ask.kind === 'slot') return ask.change === 'postpone' ? 'Hoãn buổi' : 'Hủy buổi';
  if (ask.kind === 'pause') return ask.view.current.status === 'active' ? 'Tạm dừng' : 'Tiếp tục';
  if (ask.kind === 'end' && ask.view.current.status === 'expired') return 'Kết thúc phác đồ';
  return { extend: 'Gia hạn', end: 'Kết thúc sớm', endThenNew: 'Kết thúc và tạo mới' }[ask.kind];
}

const SLOT_TONE = { gray: 'gray', blue: 'blue', teal: 'teal', green: 'green', amber: 'amber', red: 'red' } as const;

/** Danh sách phiên dự kiến: ngày, giờ, chip trạng thái; phiên có dữ liệu máy mở chi tiết phiên (M28). */
export function SlotList({
  slots,
  plan,
  canChange,
  onChange,
  limit = 14,
}: {
  slots: Slot[];
  plan?: TreatmentPlan;
  canChange: boolean;
  onChange: (s: Slot, kind: 'postpone' | 'cancel') => void;
  limit?: number;
}) {
  const [all, setAll] = useState(false);
  const today = localDay();
  // Giữ các phiên quanh hôm nay trong cửa sổ xem nhanh.
  const center = slots.findIndex((s) => s.date >= today);
  const start = Math.max(
    0,
    Math.min(slots.length - limit, (center < 0 ? slots.length : center) - Math.floor(limit / 2)),
  );
  const shown = all ? slots : slots.slice(start, start + limit);
  if (!slots.length) return <Muted>Chưa có buổi dự kiến.</Muted>;
  return (
    <View style={{ gap: space.xxs }}>
      {shown.map((s) => {
        const st = SLOT_STATUS[s.status];
        const time = s.sessions[0]
          ? fmtDateTime(s.sessions[0].start).slice(0, 5)
          : plan?.timeWindow
            ? `${plan.timeWindow.from} đến ${plan.timeWindow.to}`
            : 'Chưa đặt giờ';
        const open = () =>
          s.sessions[0] && router.push({ pathname: '/session-detail/[id]', params: { id: s.sessions[0].sessionId } });
        return (
          <View
            key={`${s.date}-${s.originDate ?? ''}`}
            testID={`phien-${s.date}`}
            style={{ paddingVertical: space.s, borderTopWidth: 1, borderTopColor: C.divider, gap: space.xs }}
          >
            <Pressable
              disabled={!s.sessions[0]}
              onPress={open}
              accessibilityRole={s.sessions[0] ? 'button' : undefined}
              accessibilityLabel={`Buổi ${fmtDate(s.date)}, ${time}, ${st.label}${s.originDate ? `, hoãn từ ${fmtDate(s.originDate)}` : ''}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}
            >
              <View style={{ flex: 1 }}>
                <Text style={[{ color: C.text, fontWeight: '600' }, numeric]}>{fmtDate(s.date)}</Text>
                <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>
                  {time}
                  {s.originDate ? ` · hoãn từ ${fmtDate(s.originDate)}` : ''}
                  {s.extra ? ' · ngoài lịch' : ''}
                </Text>
                {s.change ? (
                  <Text
                    style={{ color: C.textSoft, fontSize: T.caption }}
                  >{`Lý do ${s.change.kind === 'postpone' ? `hoãn sang ${fmtDate(s.change.newDate)}` : 'hủy'}: ${s.change.reason}`}</Text>
                ) : null}
              </View>
              <Chip label={st.label} tone={SLOT_TONE[st.tone]} />
            </Pressable>
            {canChange && (s.status === 'upcoming' || s.status === 'due_today') && (
              <View style={{ flexDirection: 'row', gap: space.l }}>
                <TextLink
                  label="Hoãn"
                  accessibilityLabel={`Hoãn buổi ${fmtDate(s.date)}`}
                  onPress={() => onChange(s, 'postpone')}
                />
                <TextLink
                  label="Hủy"
                  tone={C.red}
                  accessibilityLabel={`Hủy buổi ${fmtDate(s.date)}`}
                  onPress={() => onChange(s, 'cancel')}
                />
              </View>
            )}
          </View>
        );
      })}
      {slots.length > shown.length && (
        <TextLink label={`Xem tất cả ${slots.length} buổi`} onPress={() => setAll(true)} />
      )}
    </View>
  );
}

const WEEKDAY = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
type SlotState = Slot['status'];
/** Thứ tự chú giải. */
const SLOT_ORDER: SlotState[] = [
  'completed',
  'running',
  'due_today',
  'upcoming',
  'postponed',
  'cancelled',
  'missed',
  'interrupted',
  'failed',
  'no_data',
];
/** Biểu tượng và màu riêng cho từng trạng thái buổi (hình khác nhau, không chỉ dựa vào màu). */
const SLOT_MARK: Record<SlotState, { icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  completed: { icon: 'checkmark-circle', color: bar.green },
  running: { icon: 'play-circle', color: bar.teal },
  due_today: { icon: 'radio-button-on', color: bar.blue },
  upcoming: { icon: 'ellipse-outline', color: bar.blue },
  postponed: { icon: 'arrow-redo-circle-outline', color: C.textSoft },
  cancelled: { icon: 'close-circle-outline', color: C.textSoft },
  missed: { icon: 'remove-circle', color: bar.amber },
  interrupted: { icon: 'pause-circle', color: bar.amber },
  failed: { icon: 'alert-circle', color: bar.red },
  no_data: { icon: 'help-circle-outline', color: C.textSoft },
};
function SlotIcon({ status }: { status: SlotState }) {
  const m = SLOT_MARK[status];
  return <Ionicons name={m.icon} size={16} color={m.color} />;
}
const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * Tiến độ phác đồ đang áp dụng (thanh tiến trình: buổi hoàn thành trên tổng buổi dự kiến, cùng cách đếm với slotSummary)
 * và lịch tuần này (Thứ Hai đến Chủ nhật, mỗi ngày một ô có trạng thái buổi). Chưa có buổi dự kiến nào thì không vẽ thanh.
 * Chỉ đọc dữ liệu đã có (phiên máy báo về, lịch dự kiến); không suy ra kết quả điều trị.
 */
function PlanProgress({ slots, today, expanded }: { expanded: boolean; slots: Slot[]; today: string }) {
  const sum = slotSummary(slots);
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDays(today, -dow);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const pct = sum.planned ? Math.round((sum.completed / sum.planned) * 100) : 0;
  const [picked, setPicked] = useState<string | null>(null);
  const [fullLegend, setFullLegend] = useState(false);
  const weekStatuses = SLOT_ORDER.filter((st) =>
    days.some((d) => slots.find((x) => x.date === d && !x.extra)?.status === st),
  );
  const pickedSlot = picked ? slots.find((x) => x.date === picked && !x.extra) : undefined;
  return (
    <View testID="tien-do-phac-do" style={{ gap: space.s, paddingTop: space.xs }}>
      {sum.planned ? (
        <View
          style={{ gap: space.s }}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Tiến độ: ${sum.completed} trên ${sum.planned} buổi · ${pct}% hoàn thành`}
          accessibilityValue={{ min: 0, max: sum.planned, now: sum.completed }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            <Text style={{ flex: 1, color: C.textSoft, fontSize: T.small }}>Tiến độ</Text>
            <Text
              style={[{ color: C.text, fontWeight: '700' }, numeric]}
            >{`${sum.completed}/${sum.planned} buổi · ${pct}%`}</Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: C.neutralSoft, overflow: 'hidden' }}>
            <View
              style={{
                width: `${pct}%`,
                height: 8,
                borderRadius: 4,
                backgroundColor: pct >= 100 ? bar.green : bar.blue,
              }}
            />
          </View>
        </View>
      ) : null}
      {/* Mỗi trạng thái buổi một biểu tượng và màu riêng (SLOT_MARK), có chú giải; chạm một ngày để xem chi tiết. */}
      {expanded && (
        <View testID="lich-tuan" style={{ gap: space.s }}>
          <Text style={{ color: C.textSoft, fontSize: T.small }}>Tuần này · chạm ngày để xem</Text>
          <View style={{ flexDirection: 'row', gap: space.xs }}>
            {days.map((d, i) => {
              const sl = slots.find((x) => x.date === d && !x.extra);
              const isToday = d === today;
              const on = picked === d;
              return (
                <Pressable
                  key={d}
                  testID={`ngay-lich-${d}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${WEEKDAY[i]} ${d.slice(8, 10)}/${d.slice(5, 7)}: ${sl ? SLOT_STATUS[sl.status].label : 'không có buổi'}`}
                  onPress={() => setPicked(on ? null : d)}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    gap: space.xs,
                    paddingVertical: space.s,
                    minHeight: 44,
                    borderRadius: radius.s + 2,
                    borderWidth: on ? 1.5 : 0,
                    borderColor: C.primary,
                    backgroundColor: isToday ? C.primarySoft : 'transparent',
                  }}
                >
                  <Text
                    style={{
                      color: isToday ? C.primary : C.textSoft,
                      fontSize: T.caption,
                      fontWeight: isToday ? '700' : '500',
                    }}
                  >
                    {WEEKDAY[i]}
                  </Text>
                  <Text style={[{ color: C.text, fontSize: T.small, fontWeight: '600' }, numeric]}>
                    {d.slice(8, 10)}
                  </Text>
                  {sl ? <SlotIcon status={sl.status} /> : <View style={{ width: 16, height: 16 }} />}
                </Pressable>
              );
            })}
          </View>
          {picked ? (
            <View
              testID="chi-tiet-ngay"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.s,
                padding: space.s,
                borderRadius: radius.m,
                backgroundColor: C.surfaceMuted,
              }}
            >
              {pickedSlot ? <SlotIcon status={pickedSlot.status} /> : null}
              <Text
                style={[{ flex: 1, color: C.textBody, fontSize: T.small }, numeric]}
              >{`${fmtDate(picked)}: ${pickedSlot ? SLOT_STATUS[pickedSlot.status].label : 'Không có buổi theo lịch'}${pickedSlot?.originDate ? ` (hoãn từ ${fmtDate(pickedSlot.originDate)})` : ''}${pickedSlot?.sessions.length ? ` · ${pickedSlot.sessions.length} phiên máy báo về` : ''}${pickedSlot?.change?.reason ? ` · Lý do: ${pickedSlot.change.reason}` : ''}`}</Text>
            </View>
          ) : null}
          <View
            testID="chu-giai-lich-tuan"
            style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.s }}
          >
            {(fullLegend ? SLOT_ORDER : weekStatuses).map((st) => (
              <View
                key={st}
                testID={`chu-giai-${st}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}
              >
                <SlotIcon status={st} />
                <Text style={{ color: C.textSoft, fontSize: T.caption }}>{SLOT_STATUS[st].label}</Text>
              </View>
            ))}
          </View>
          <TextLink
            label={fullLegend ? 'Thu gọn chú giải' : 'Xem đủ chú giải'}
            onPress={() => setFullLegend(!fullLegend)}
          />
        </View>
      )}
    </View>
  );
}
