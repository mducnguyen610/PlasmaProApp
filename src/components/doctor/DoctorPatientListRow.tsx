import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { PatientAvatar } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { useStore } from '@/lib/store';
import type { Patient } from '@/lib/types';
import { woundUpdatedAt } from '@/lib/woundStatus';
import { C, numeric, radius, T } from '@/theme';

/** Thẻ bệnh nhân riêng của bác sĩ; giữ cách đếm phác đồ và mốc cập nhật của danh sách hiện hành. */
export function DoctorPatientListRow({ patient, readOnly }: { patient: Patient; readOnly?: boolean }) {
  const { data } = useStore();
  const wounds = data.wounds.filter((w) => w.patientId === patient.id);
  const plans = data.plans.filter((p) => p.patientId === patient.id);
  const activeProtocols = new Set(plans.filter((p) => p.status === 'active' || p.status === 'paused').map((p) => p.protocolId ?? p.id)).size;
  const updated = wounds.map((w) => woundUpdatedAt(w, data.images, data.plans, data.sessions)).concat(patient.createdAt ?? []).sort().pop();
  const planLine = activeProtocols ? `${activeProtocols} phác đồ đang hoạt động` : 'Chưa có phác đồ hoạt động';
  const updatedLine = updated ? `Cập nhật ${fmtDate(updated)}` : '';
  const accessLine = readOnly ? 'Bác sĩ khác phụ trách, chỉ xem' : '';

  return (
    <Pressable
      testID={`the-bn-${patient.code}`}
      onPress={() => router.push({ pathname: '/patients/[id]', params: { id: patient.id } })}
      accessibilityRole="button"
      accessibilityLabel={[patient.name, `Mã bệnh nhân ${patient.code}`, `${wounds.length} vết thương`, updatedLine, planLine, accessLine].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ paddingVertical: 16, flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: radius.m, backgroundColor: pressed ? C.primarySoft : 'transparent' })}
    >
      <View style={{ paddingTop: 2 }}><PatientAvatar name={patient.name} muted={!!patient.archivedAt} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
        <Text style={{ fontSize: T.titleM, lineHeight: 25, fontWeight: '600', color: C.text }}>{patient.name}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 8 }}>
          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.s, backgroundColor: C.surfaceMuted }}>
            <Text style={[{ color: C.textSoft, fontSize: T.small, lineHeight: 21, fontWeight: '600' }, numeric]}>{patient.code}</Text>
          </View>
          <Text style={{ color: C.textBody, fontSize: T.small, lineHeight: 21, fontWeight: '500' }}>
            <Text style={[{ fontSize: T.small, lineHeight: 21, fontWeight: '600' }, numeric]}>{wounds.length}</Text> vết thương
          </Text>
        </View>
        <Text style={{ color: activeProtocols ? C.primary : C.textSoft, fontSize: T.small, lineHeight: 21, fontWeight: '600' }}>{planLine}</Text>
        {updatedLine ? <Text style={{ color: C.textSoft, fontSize: T.small, lineHeight: 21, fontWeight: '500' }}>{updatedLine}</Text> : null}
        {readOnly ? <Text style={{ color: C.textSoft, fontSize: T.small, lineHeight: 21, fontWeight: '600' }}>{accessLine}</Text> : null}
      </View>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ alignSelf: 'center' }}>
        <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
      </View>
    </Pressable>
  );
}
