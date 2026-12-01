import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { HomeBar, HomeGreeting, HomeTiles, type HomeTile } from '@/components/HomeShell';
import { Screen } from '@/components/ui';
import { doctorTasks } from '@/lib/doctorTasks';
import { useStore } from '@/lib/store';
import { C } from '@/theme';

/**
 * Logic chốt 25/11/2026 (TONG-HOP-LOGIC-BAC-SI.md mục 2; TC-6, TC-7, TC-12, M10) và bản trình bày 30/11/2026: Trang chủ bác sĩ.
 * Thanh navy: tên ứng dụng bên trái, chuông bên phải (chấm đỏ theo doctorTasks). Phần chào: chữ viết tắt, "Xin chào, bác sĩ", tên tài khoản.
 * Bốn ô 2x2 bằng nhau, chỉ biểu tượng và tên, căn giữa; không mũi tên, không số, không thanh dưới. Khung dùng chung ở HomeShell.
 */
const TILES: HomeTile[] = [
  { key: 'patients', title: 'Bệnh nhân', icon: 'people-outline', href: '/doctor/patients' },
  // Nhãn dài chủ động chia hai dòng; các nhãn khác một dòng.
  { key: 'capture', title: 'Chụp ảnh\nvà gán nhãn', icon: 'camera-outline', href: '/doctor/dataset' },
  { key: 'devices', title: 'Thiết bị', icon: 'plug-zap', href: '/doctor/devices' },
  { key: 'settings', title: 'Cài đặt', icon: 'settings-outline', href: '/doctor/account' },
];

export default function DoctorHome() {
  const { data, me } = useStore();
  const tasks = doctorTasks(data, me?.id);
  const name = (me?.name ?? '').replace(/^BS\.?\s+/i, '');
  return (
    <Screen header={
      <HomeBar right={
        <Pressable testID="chuong-thong-bao" onPress={() => router.push('/notifications')} accessibilityRole="button"
          accessibilityLabel={tasks.total ? `Thông báo, có ${tasks.total} việc chờ` : 'Thông báo, không có việc chờ'} hitSlop={8}
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.onNavyTint : 'transparent' })}>
          <Ionicons name="notifications-outline" size={24} color={C.onPrimary} />
          {tasks.total > 0 && <View testID="cham-do" style={{ position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: C.red, borderWidth: 1.5, borderColor: C.navy }} />}
        </Pressable>
      } />
    }>
      <HomeGreeting hello="Xin chào, bác sĩ" name={name || 'Bác sĩ'} />
      <HomeTiles tiles={TILES} />
    </Screen>
  );
}
