/**
 * Thẻ và dòng phác đồ của một vết. Trạng thái và quyền theo planCard.ts; các thẻ ở đây chỉ hiển thị và dẫn đường.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { woundSessions } from '@/components/ProtocolTab';
import { Text } from '@/components/Text';
import { Card, Chip } from '@/components/ui';
import { dayDiff, fmtDuration, localDay } from '@/lib/course';
import { modeLabel } from '@/lib/device/capabilities';
import { fmtDate, PLAN_STATUS } from '@/lib/format';
import { planCardAction, planCardState, type PlanCardState } from '@/lib/planCard';
import { protocolsOfWound } from '@/lib/planLifecycle';
import { planPhotoCandidates } from '@/lib/planVersion';
import { protocolSlots, slotSummary } from '@/lib/sessionSchedule';
import { useStore } from '@/lib/store';
import type { AppData, Patient, Wound } from '@/lib/types';
import { bar, C, numeric, size, space, T } from '@/theme';

const ddmm = (iso: string) => fmtDate(iso).slice(0, 5);

/** Các buổi của phác đồ đang mở. */
function openSlots(data: AppData, p: Patient, w: Wound) {
  const views = protocolsOfWound(data.plans, p.id, w.id);
  const open = views.find((v) => v.open);
  if (!open) return [];
  return protocolSlots({
    versions: open.versions, sessions: woundSessions(data, w, p), changes: data.sessionChanges ?? [], live: data.liveSessions, today: localDay(),
    nextProtocolStart: views.map((x) => x.startDate).filter((d) => d > open.startDate).sort()[0],
  });
}

/** Ngày phiên kế tiếp (hôm nay còn phải làm, hoặc ngày sắp tới) của phác đồ đang mở. */
function nextSlotDate(data: AppData, p: Patient, w: Wound): string | null {
  return openSlots(data, p, w).find((s) => s.status === 'due_today' || s.status === 'upcoming')?.date ?? null;
}

export function usePlanCard(p: Patient, w: Wound) {
  const { data, me } = useStore();
  const viewer = me?.role === 'patient' ? 'patient' as const : me?.role === 'doctor' && p.doctorId === me.id ? 'doctor_owner' as const : 'doctor_other' as const;
  const archived = !!p.archivedAt;
  const state = planCardState(data, p.id, w.id, { viewer, doctorId: me?.id, archived, nextSlotDate: nextSlotDate(data, p, w) });
  return { state, action: planCardAction(state, { viewer, archived }), viewer };
}

/**
 * 26/12/2026: thẻ phác đồ ở hồ sơ vết của bệnh nhân: phiên tiếp theo đứng đầu, rồi số phiên đã làm. Chạm mở phác đồ.
 * Bệnh nhân chỉ thấy phiên bản bác sĩ đã xác nhận (planCardState).
 */
export function PatientPlanCard({ patient: p, wound: w }: { patient: Patient; wound: Wound }) {
  const { data } = useStore();
  const { state } = usePlanCard(p, w);
  const today = localDay();
  if (state.kind !== 'active') return <Card testID={`the-phac-do-${w.code}`} style={{ gap: space.xxs }}>
    <Text style={{ color: C.text, fontWeight: '700' }}>Chưa có phác đồ</Text>
    <Text style={{ color: C.textBody, fontSize: T.small }}>{state.kind === 'none' && state.endedTitle ? 'Phác đồ trước đã kết thúc.' : 'Bác sĩ chưa lập phác đồ cho vết thương này.'}</Text>
  </Card>;
  const sum = slotSummary(openSlots(data, p, w));
  const stopped = state.status !== 'active';
  const days = state.next ? dayDiff(today, state.next.date) : null;
  const when = days === null ? 'Đã hết lịch' : days === 0 ? 'Hôm nay' : days === 1 ? 'Ngày mai' : fmtDate(state.next!.date);
  const title = stopped ? PLAN_STATUS[state.status].label : [when, state.next?.time && `lúc ${state.next.time}`, state.next && state.version.durationSec != null && fmtDuration(state.version.durationSec)].filter(Boolean).join(' · ');
  const label = stopped ? 'Phác đồ' : 'Phiên tiếp theo';
  const done = sum.planned ? `Đã làm ${sum.completed}/${sum.planned} phiên` : null;
  const warn = state.ackNeeded ? 'Cần đọc và xác nhận phác đồ' : stopped ? 'Hãy hỏi bác sĩ trước khi điều trị tiếp' : null;
  const pct = sum.planned ? Math.round(sum.completed / sum.planned * 100) : 0;
  return <Card testID={`the-phac-do-${w.code}`} style={{ gap: space.s }} accessibilityLabel={[label, title, done, warn, 'Mở phác đồ'].filter(Boolean).join(', ')}
    onPress={() => router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } })}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <View style={{ flex: 1, minWidth: 0, gap: space.xxs }}>
        <Text style={{ color: C.textBody, fontSize: T.small }}>{label}</Text>
        <Text style={[{ color: C.text, fontSize: T.titleM, fontWeight: '700' }, numeric]}>{title}</Text>
        {done ? <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{done}</Text> : null}
        {warn ? <Text style={{ color: C.amber, fontSize: T.small, fontWeight: '600' }}>{warn}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={size.icon.m} color={C.textSoft} />
    </View>
    {sum.planned ? <ProgressBar pct={pct} tone={stopped ? 'amber' : 'green'} /> : null}
  </Card>;
}

function ProgressBar({ pct, tone }: { pct: number; tone: 'green' | 'amber' }) {
  return <View style={{ height: 6, borderRadius: 3, backgroundColor: C.neutralSoft, overflow: 'hidden' }}>
    <View style={{ width: `${pct}%`, height: 6, borderRadius: 3, backgroundColor: bar[tone] }} />
  </View>;
}

/**
 * 08/12/2026 (chỉnh UI ba nhóm): mở phác đồ của đúng vết bằng một chạm. Dùng chung cho dòng phác đồ ở hồ sơ bệnh nhân và
 * thẻ "Phác đồ hiện tại" ở hồ sơ vết; đích giống PlanCard (xem chi tiết, tạo đã chọn sẵn vết, tiếp tục nháp).
 */
function usePlanGo(p: Patient, w: Wound) {
  const { state, action, viewer } = usePlanCard(p, w);
  const go = () => {
    if (action === 'view' && (state.kind === 'active' || state.kind === 'scheduled')) {
      if (viewer === 'patient') router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } });
      else router.push({ pathname: '/plan-detail/[protocolId]', params: { protocolId: state.protocolId } });
    } else router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } });
  };
  return { state, action, go };
}

/** Nhãn một dòng, phản ánh trạng thái và quyền: "Phác đồ đang áp dụng", "Tiếp tục phác đồ nháp", "Tạo phác đồ"... */
export function planLinkLabel(s: PlanCardState, action: 'view' | 'create' | 'resume' | null): string {
  if (s.kind === 'active') return s.status === 'paused' ? 'Phác đồ tạm dừng' : 'Phác đồ đang áp dụng';
  if (s.kind === 'scheduled') return `Phác đồ chờ áp dụng từ ${ddmm(s.startsOn)}`;
  if (s.kind === 'draft') return action === 'resume' ? 'Tiếp tục phác đồ nháp' : 'Phác đồ nháp, chưa gửi';
  return action === 'create' ? 'Tạo phác đồ' : 'Chưa có phác đồ';
}

/** Dòng phác đồ trong hàng vết của hồ sơ bệnh nhân: vùng chạm riêng, tách khỏi ảnh và tên vết. */
export function PlanLink({ patient: p, wound: w }: { patient: Patient; wound: Wound }) {
  const { state, action, go } = usePlanGo(p, w);
  const label = planLinkLabel(state, action);
  if (!action) return <Text testID={`dong-phac-do-${w.code}`} style={{ color: C.textSoft, fontSize: T.small, paddingVertical: 10 }}>{label}</Text>;
  return (
    <Pressable testID={`dong-phac-do-${w.code}`} accessibilityRole="link" onPress={go} accessibilityLabel={`${label} của ${w.code}`}
      style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ color: C.primary, fontWeight: '700' }}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={C.primary} />
    </Pressable>
  );
}

/**
 * 26/12/2026: thẻ phác đồ của màn vết thương (chỉ bản đầy đủ). Một thẻ, một cỡ cho mọi trạng thái: thông số, tiến độ, buổi tới.
 * Chạm thẻ mở màn Phác đồ của vết; chưa có phác đồ mà đã có ảnh đạt hôm nay, hoặc đang soạn dở, thì mở thẳng biểu mẫu.
 */
export function WoundPlanCard({ patient: p, wound: w }: { patient: Patient; wound: Wound }) {
  const { data } = useStore();
  const { state, action } = usePlanCard(p, w);
  const today = localDay();
  const closed = w.status === 'closed' || w.status === 'follow_up';
  if (state.kind === 'none' && closed && !state.endedTitle) return null;
  const live = state.kind === 'active' || state.kind === 'scheduled' ? state : null;
  const ready = planPhotoCandidates(data.images, w.id, today).length > 0;
  const make = !live && !!action && !closed && (state.kind === 'draft' || ready);
  const v = live?.version;
  const dose = v ? [v.treatmentMode && modeLabel(v.treatmentMode), v.doseLevel != null && `Mức ${v.doseLevel}`, v.durationSec != null && fmtDuration(v.durationSec)].filter(Boolean).join(' · ') : '';
  const sum = state.kind === 'active' ? slotSummary(openSlots(data, p, w)) : null;
  const stopped = state.kind === 'active' && state.status !== 'active';
  const title = live ? dose || live.title : state.kind === 'draft' ? 'Phác đồ đang soạn' : 'Chưa có phác đồ';
  const sub = state.kind === 'active'
    ? [sum?.planned ? `${sum.completed}/${sum.planned} buổi` : null, !stopped && state.next ? `Tiếp theo ${state.next.date === today ? 'hôm nay' : ddmm(state.next.date)}` : `Đến ${fmtDate(state.endDate)}`].filter(Boolean).join(' · ')
    : state.kind === 'scheduled' ? `Bắt đầu ${fmtDate(state.startsOn)}`
    : state.kind === 'draft' ? 'Chưa gửi bệnh nhân'
    : closed || !action ? state.endedTitle ? 'Phác đồ trước đã kết thúc' : 'Chưa có dữ liệu'
    : ready ? 'Đã có ảnh đạt hôm nay' : 'Cần ảnh đạt chụp trong ngày';
  const chip = stopped ? { label: PLAN_STATUS[(state as Extract<PlanCardState, { kind: 'active' }>).status].label, tone: 'amber' as const } : state.kind === 'scheduled' ? { label: 'Chờ áp dụng', tone: 'gray' as const } : null;
  const warn = state.kind !== 'active' ? null : state.ackNeeded ? 'Bệnh nhân chưa xác nhận đã đọc' : state.pendingFrom ? `Phiên bản mới áp dụng từ ${fmtDate(state.pendingFrom)}` : null;
  const go = () => router.push(make ? { pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } } : { pathname: '/wound-plan/[woundId]', params: { woundId: w.id } });
  const pct = sum?.planned ? Math.round(sum.completed / sum.planned * 100) : 0;
  return <Card testID={`the-phac-do-${w.code}`} onPress={go} style={{ gap: space.s }}
    accessibilityLabel={['Phác đồ', title, sub, chip?.label, warn, make ? state.kind === 'draft' ? 'Tiếp tục soạn' : 'Tạo phác đồ' : 'Mở phác đồ'].filter(Boolean).join(', ')}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <View style={{ flex: 1, minWidth: 0, gap: space.xxs }}>
        <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{title}</Text>
        <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{sub}</Text>
        {warn ? <Text style={{ color: C.amber, fontSize: T.small }}>{warn}</Text> : null}
      </View>
      {chip ? <Chip label={chip.label} tone={chip.tone} /> : null}
      {make ? <Text style={{ color: C.primary, fontWeight: '700' }}>{state.kind === 'draft' ? 'Tiếp tục' : 'Tạo'}</Text>
        : <Ionicons name="chevron-forward" size={size.icon.m} color={C.textSoft} />}
    </View>
    {sum?.planned ? <ProgressBar pct={pct} tone={stopped ? 'amber' : 'green'} /> : null}
  </Card>;
}
