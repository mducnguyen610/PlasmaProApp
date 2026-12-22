/**
 * 09/12/2026 (hồ sơ vết, phác đồ một chạm): thẻ phác đồ của một vết, đặt ngay trên thẻ vết ở hồ sơ bệnh nhân và ở đầu hồ sơ vết.
 * Nút của thẻ là vùng chạm riêng, tách khỏi tên vết: một chạm mở đúng phác đồ, mở biểu mẫu tạo (đã điền sẵn hồ sơ và vết)
 * hoặc tiếp tục bản nháp. Trạng thái và quyền theo planCard.ts; vòng đời phác đồ không đổi.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { woundSessions } from '@/components/ProtocolTab';
import { Text } from '@/components/Text';
import { Button, Chip } from '@/components/ui';
import { localDay } from '@/lib/course';
import { fmtDate, fmtDateTime, PLAN_STATUS } from '@/lib/format';
import { planCardAction, planCardState, type PlanCardState } from '@/lib/planCard';
import { protocolsOfWound } from '@/lib/planLifecycle';
import { protocolSlots } from '@/lib/sessionSchedule';
import { useStore } from '@/lib/store';
import type { AppData, Patient, Wound } from '@/lib/types';
import { C, numeric, radius, raised, T } from '@/theme';

const ddmm = (iso: string) => fmtDate(iso).slice(0, 5);

/** Ngày phiên kế tiếp (hôm nay còn phải làm, hoặc ngày sắp tới) của phác đồ đang mở. */
function nextSlotDate(data: AppData, p: Patient, w: Wound): string | null {
  const views = protocolsOfWound(data.plans, p.id, w.id);
  const open = views.find((v) => v.open);
  if (!open) return null;
  const today = localDay();
  const slots = protocolSlots({
    versions: open.versions, sessions: woundSessions(data, w, p), changes: data.sessionChanges ?? [], live: data.liveSessions, today,
    nextProtocolStart: views.map((x) => x.startDate).filter((d) => d > open.startDate).sort()[0],
  });
  return slots.find((s) => s.status === 'due_today' || s.status === 'upcoming')?.date ?? null;
}

export function usePlanCard(p: Patient, w: Wound) {
  const { data, me } = useStore();
  const viewer = me?.role === 'patient' ? 'patient' as const : me?.role === 'doctor' && p.doctorId === me.id ? 'doctor_owner' as const : 'doctor_other' as const;
  const archived = !!p.archivedAt;
  const state = planCardState(data, p.id, w.id, { viewer, doctorId: me?.id, archived, nextSlotDate: nextSlotDate(data, p, w) });
  return { state, action: planCardAction(state, { viewer, archived }), viewer };
}

function lines(s: PlanCardState, w: Wound, next = 'Buổi'): { title: string; sub: string[] } {
  switch (s.kind) {
    case 'active': return {
      title: s.title,
      sub: [
        `${PLAN_STATUS[s.status].label} · Phiên bản ${s.version.version}`,
        s.next ? `${next} kế tiếp · ${ddmm(s.next.date)}${s.next.time ? ` lúc ${s.next.time}` : ''}` : `${ddmm(s.startDate)} đến ${fmtDate(s.endDate)}`,
        ...(s.pendingFrom ? [`Phiên bản mới áp dụng từ ${fmtDate(s.pendingFrom)}`] : []),
        ...(s.ackNeeded ? ['Bệnh nhân chưa xác nhận đã đọc'] : []),
      ],
    };
    case 'scheduled': return { title: s.title, sub: [`Chờ áp dụng · Phiên bản ${s.version.version}`, `Bắt đầu áp dụng ${fmtDate(s.startsOn)}`] };
    case 'draft': return { title: 'Phác đồ nháp', sub: [`Vết ${w.code} · lưu lúc ${fmtDateTime(s.updatedAt)}`, 'Bệnh nhân chưa thấy'] };
    case 'none': return { title: 'Chưa có phác đồ', sub: [`Vết ${w.code}${s.endedTitle ? ` · ${s.endedTitle} đã kết thúc` : ''}`] };
  }
}

const LABEL = { view: 'Xem phác đồ', create: 'Tạo phác đồ', resume: 'Tiếp tục bản nháp' } as const;
const ICON = { view: 'document-text-outline', create: 'add', resume: 'create-outline' } as const;

export function PlanCard({ patient: p, wound: w, testID }: { patient: Patient; wound: Wound; testID?: string }) {
  const { state, action, viewer } = usePlanCard(p, w);
  const { title, sub } = lines(state, w, viewer === 'patient' ? 'Phiên' : undefined);
  const live = state.kind === 'active' || state.kind === 'scheduled';
  const go = () => {
    if (action === 'view' && (state.kind === 'active' || state.kind === 'scheduled')) {
      if (viewer === 'patient') router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } });
      else router.push({ pathname: '/plan-detail/[protocolId]', params: { protocolId: state.protocolId } });
    } else router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } });
  };
  return (
    <View testID={testID ?? `the-phac-do-${w.code}`} style={{
      borderRadius: radius.m, padding: 12, gap: 8,
      backgroundColor: live ? C.accentSoft : C.surfaceMuted, borderWidth: 1, borderColor: live ? C.accent : C.cardBorder,
    }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <Ionicons name={live ? 'medkit' : 'medkit-outline'} size={20} color={live ? C.accent : C.textSoft} style={{ marginTop: 2 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>{title}</Text>
          {sub.map((l) => <Text key={l} style={[{ color: l.startsWith('Bệnh nhân chưa xác nhận') ? C.amber : C.textBody, fontSize: T.small }, numeric]}>{l}</Text>)}
        </View>
      </View>
      {action ? <Button label={LABEL[action]} icon={ICON[action]} variant={action === 'view' ? 'secondary' : 'primary'} onPress={go} /> : null}
    </View>
  );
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

const STATE_CHIP: Record<PlanCardState['kind'], { tone: 'teal' | 'amber' | 'gray' | 'blue' }> = { active: { tone: 'teal' }, scheduled: { tone: 'blue' }, draft: { tone: 'amber' }, none: { tone: 'gray' } };

/** Thẻ "Phác đồ hiện tại" ở đầu hồ sơ vết: tên, trạng thái, buổi kế tiếp và lối mở chi tiết (lịch sử phiên bản nằm trong chi tiết). */
export function PlanSummary({ patient: p, wound: w }: { patient: Patient; wound: Wound }) {
  const { state, action, go } = usePlanGo(p, w);
  const chip = state.kind === 'active' ? (state.status === 'paused' ? 'Tạm dừng' : 'Đang áp dụng') : state.kind === 'scheduled' ? 'Chờ áp dụng' : state.kind === 'draft' ? 'Nháp' : 'Chưa có';
  const sub = state.kind === 'active'
    ? [state.title, state.next ? `Buổi kế tiếp ${ddmm(state.next.date)}${state.next.time ? ` lúc ${state.next.time}` : ''}` : `Đến ${fmtDate(state.endDate)}`].join(' · ')
    : state.kind === 'scheduled' ? `${state.title} · Bắt đầu ${fmtDate(state.startsOn)}`
    : state.kind === 'draft' ? `Lưu lúc ${fmtDateTime(state.updatedAt)} · Bệnh nhân chưa thấy`
    : state.endedTitle ? `${state.endedTitle} đã kết thúc` : `Vết ${w.code} chưa có phác đồ`;
  const link = action === 'view' ? 'Xem phác đồ' : action === 'resume' ? 'Tiếp tục nháp' : action === 'create' ? 'Tạo phác đồ' : null;
  const warn = state.kind === 'active' && state.ackNeeded ? 'Bệnh nhân chưa xác nhận đã đọc' : state.kind === 'active' && state.pendingFrom ? `Phiên bản mới áp dụng từ ${fmtDate(state.pendingFrom)}` : null;
  return (
    <View testID={`the-phac-do-${w.code}`} style={{ borderRadius: radius.card, ...raised, backgroundColor: C.card, padding: 16, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Phác đồ hiện tại</Text>
          <View style={{ flexDirection: 'row' }}><Chip label={chip} tone={STATE_CHIP[state.kind].tone} /></View>
        </View>
        {link ? (
          <Pressable testID="mo-phac-do" accessibilityRole="link" onPress={go} accessibilityLabel={`${link} của ${w.code}`} hitSlop={8}
            style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: C.divider, opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ color: C.primary, fontWeight: '700' }}>{link}</Text>
            <Ionicons name="chevron-forward" size={16} color={C.primary} />
          </Pressable>
        ) : null}
      </View>
      <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{sub}</Text>
      {warn ? <Text style={{ color: C.amber, fontSize: T.small, fontWeight: '600' }}>{warn}</Text> : null}
    </View>
  );
}
