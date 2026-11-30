import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, type ScrollViewInstance } from 'react-native';

import { DoctorWound, woundTitle } from '@/components/DoctorWound';
import { NoAccess, useCanView } from '@/components/Guard';
import { PatientWoundDashboard } from '@/components/PatientWoundDashboard';
import { Header, Screen } from '@/components/ui';
import { useLookups, useStore } from '@/lib/store';
import { C, radius } from '@/theme';

// BS04 Chi tiết vết thương. Bệnh nhân: tổng quan theo tác vụ (N05). Bác sĩ: tổng quan và ba thẻ (logic chốt 25/11/2026).
export default function WoundDetail() {
  const { id, the } = useLocalSearchParams<{ id: string; the?: string }>();
  const [menuOpen, setMenuOpen] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { me } = useStore();
  const { wound, patient } = useLookups();
  const w = wound(id);
  const p = patient(w?.patientId);
  const canView = useCanView(p);
  if (!w || !p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;

  const isDoctor = me?.role === 'doctor';
  // N05 (vai trò khác bác sĩ, tức bệnh nhân): trang tổng quan theo tác vụ, các phần chuyên sâu mở màn riêng (PatientWoundDashboard).
  // Nhánh bệnh nhân giữ nguyên; phần trình bày mới chỉ áp dụng cho bác sĩ.
  if (!isDoctor) {
    return (
      <Screen header={<Header back title={`Vết thương ${w.code}`} />}>
        <PatientWoundDashboard patient={p} wound={w} />
      </Screen>
    );
  }
  // Logic chốt 25/11/2026 (mục 3.4): trang vết thương của bác sĩ gồm tổng quan và ba thẻ Ảnh, Đánh giá, Phác đồ (DoctorWound).
  return (
    <Screen scrollRef={scrollRef} header={<Header back compact title={woundTitle(w.code)} subtitle={`${p.name} · ${p.code}`}
      right={<Pressable testID="menu-vet-trigger" accessibilityRole="button" accessibilityLabel="Thao tác khác của vết thương"
        accessibilityState={{ expanded: menuOpen }} onPress={() => setMenuOpen(true)}
        style={({ pressed }) => ({ width: 48, height: 48, borderRadius: radius.m, borderWidth: 1, borderColor: C.cardBorder, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.primarySoft : C.card })}>
        <Ionicons name="ellipsis-horizontal" size={22} color={C.primary} />
      </Pressable>} />}>
      <DoctorWound key={w.id} patient={p} wound={w} initialTab={the} menuOpen={menuOpen} onMenuClose={() => setMenuOpen(false)}
        onRevealClosure={() => scrollRef.current?.scrollTo({ y: 0, animated: true })} />
    </Screen>
  );
}
