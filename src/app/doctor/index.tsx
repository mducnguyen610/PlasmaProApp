import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { PatientAvatar, Screen, type IconName } from '@/components/ui';
import { doctorTasks } from '@/lib/doctorTasks';
import { useStore } from '@/lib/store';
import { C, radius, T } from '@/theme';

type Tile = { key: string; title: string; icon: IconName; href: string };

/**
 * Logic chốt 25/11/2026 (TONG-HOP-LOGIC-BAC-SI.md mục 2; TC-6, TC-7, TC-12, M10): Trang chủ bác sĩ.
 * Thanh trên: tên ứng dụng bên trái, chuông thông báo bên phải (chấm đỏ khi có việc chờ). Dải định danh bác sĩ ngắn gọn.
 * Bốn ô 2x2: Bệnh nhân, Chụp ảnh và gán nhãn, Thiết bị, Cài đặt; mỗi ô chỉ có tên và biểu tượng, không có số.
 * Bên dưới các ô không có gì thêm. Không có thanh dưới (giả định 1 mục 8: Cài đặt là ô thứ 4).
 */
const TILES: Tile[] = [
  { key: 'patients', title: 'Bệnh nhân', icon: 'people-outline', href: '/doctor/patients' },
  { key: 'capture', title: 'Chụp ảnh và gán nhãn', icon: 'camera-outline', href: '/doctor/dataset' },
  { key: 'devices', title: 'Thiết bị', icon: 'hardware-chip-outline', href: '/doctor/devices' },
  { key: 'settings', title: 'Cài đặt', icon: 'settings-outline', href: '/doctor/account' },
];

export default function DoctorHome() {
  const { data, me } = useStore();
  const insets = useSafeAreaInsets();
  const tasks = doctorTasks(data, me?.id);
  const name = (me?.name ?? '').replace(/^BS\.?\s+/i, '');
  return (
    <Screen header={
      <View style={{ backgroundColor: C.navy, paddingTop: insets.top + 12, paddingBottom: 12, paddingHorizontal: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
          <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: C.brandMint, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="pulse" size={18} color={C.navy} /></View>
          <Text accessibilityRole="header" style={{ flex: 1, color: C.onPrimary, fontWeight: '700', fontSize: T.titleM }}>Plasma Pro</Text>
          <Pressable testID="chuong-thong-bao" onPress={() => router.push('/notifications')} accessibilityRole="button"
            accessibilityLabel={tasks.total ? `Thông báo, có ${tasks.total} việc chờ` : 'Thông báo, không có việc chờ'} hitSlop={8}
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.onNavyTint : 'transparent' })}>
            <Ionicons name="notifications-outline" size={24} color={C.onPrimary} />
            {tasks.total > 0 && <View testID="cham-do" style={{ position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: C.red, borderWidth: 1.5, borderColor: C.navy }} />}
          </Pressable>
        </View>
      </View>
    }>
      <View testID="dai-chao" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
        <PatientAvatar name={name} size={48} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={{ color: C.textSoft, fontSize: T.small, lineHeight: 20, fontWeight: '500' }}>Bác sĩ</Text>
          <Text style={{ color: C.text, fontSize: T.titleL, lineHeight: 27, fontWeight: '600' }}>{name || 'Tài khoản bác sĩ'}</Text>
        </View>
      </View>
      {/* TC-2, TC-12: 4 ô 2x2, chỉ tên và biểu tượng. */}
      <View testID="o-chuc-nang" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {TILES.map((t) => (
          <Pressable key={t.key} testID={`o-${t.key}`} accessibilityRole="button" accessibilityLabel={t.title} onPress={() => router.navigate(t.href as never)}
            style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', minWidth: 0, minHeight: 180, borderRadius: radius.card, borderWidth: 1, borderColor: pressed ? C.primary : C.cardBorder, backgroundColor: pressed ? C.primarySoft : C.card, alignItems: 'stretch', justifyContent: 'space-between', gap: 16, padding: 16 })}>
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <View style={{ width: 54, height: 54, borderRadius: radius.m, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={t.icon} size={30} color={C.primary} />
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.primary} />
            </View>
            <Text style={{ color: C.text, fontWeight: '600', fontSize: 17, lineHeight: 24, minHeight: 48, textAlign: 'left' }}>{t.title}</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
