/**
 * 09/12/2026 (hồ sơ vết, phác đồ một chạm): thẻ phác đồ của một vết, đặt ngay trên thẻ vết ở hồ sơ bệnh nhân và ở đầu hồ sơ vết.
 * Nút của thẻ là vùng chạm riêng, tách khỏi tên vết: một chạm mở đúng phác đồ, mở biểu mẫu tạo (đã điền sẵn hồ sơ và vết)
 * hoặc tiếp tục bản nháp. Trạng thái và quyền theo planCard.ts; vòng đời phác đồ không đổi.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';

import { woundSessions } from '@/components/ProtocolTab';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { localDay } from '@/lib/course';
import { fmtDate, fmtDateTime, PLAN_STATUS } from '@/lib/format';
import { planCardAction, planCardState, type PlanCardState } from '@/lib/planCard';
import { protocolsOfWound } from '@/lib/planLifecycle';
import { protocolSlots } from '@/lib/sessionSchedule';
import { useStore } from '@/lib/store';
import type { AppData, Patient, Wound } from '@/lib/types';
import { C, numeric, radius, T } from '@/theme';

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

function lines(s: PlanCardState, w: Wound): { title: string; sub: string[] } {
  switch (s.kind) {
    case 'active': return {
      title: s.title,
      sub: [
        `${PLAN_STATUS[s.status].label} · Phiên bản ${s.version.version}`,
        s.next ? `Buổi kế tiếp · ${ddmm(s.next.date)}${s.next.time ? ` lúc ${s.next.time}` : ''}` : `${ddmm(s.startDate)} đến ${fmtDate(s.endDate)}`,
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
  const { title, sub } = lines(state, w);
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
