import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { HomeBar, HomeGreeting, HomeTiles, type HomeTile } from '@/components/HomeShell';
import { MoreMenu } from '@/components/MoreMenu';
import { Text } from '@/components/Text';
import { Screen } from '@/components/ui';
import { doctorTasks } from '@/lib/doctorTasks';
import { useStore } from '@/lib/store';
import { C, shadow, T } from '@/theme';

/**
 * Trang chủ bác sĩ. Thao tác chính "Chụp ảnh mới" nổi bật, mở màn chọn luồng A (vết thương mới) hoặc B (vết thương đang theo dõi).
 * 05/12/2026: bốn ô 2×2, trùng tên và biểu tượng với thanh dưới: hàng trên Hồ sơ bệnh nhân, Hình ảnh; hàng dưới Đánh giá, Thiết bị.
 * Ô Thiết bị (phích cắm) mở thẳng màn quản lý thiết bị (giao máy, thu hồi, khử khuẩn, ghi xử lý lỗi, lịch sử máy).
 * Cài đặt nằm trong menu góc phải; chuông thông báo giữ nguyên (có nhóm Máy báo lỗi), menu có thêm lối vào danh sách máy báo lỗi.
 */
const TILES: HomeTile[] = [
  { key: 'patients', title: 'Hồ sơ bệnh nhân', icon: 'people-outline', href: '/doctor/patients' },
  { key: 'images', title: 'Hình ảnh', icon: 'images-outline', href: '/doctor/images' },
  { key: 'evaluations', title: 'Đánh giá', icon: 'clipboard-outline', href: '/doctor/evaluations' },
  { key: 'devices', title: 'Thiết bị', icon: 'plug-zap', href: '/doctor/devices' },
];

export default function DoctorHome() {
  const { data, me } = useStore();
  const tasks = doctorTasks(data, me?.id);
  const name = (me?.name ?? '').replace(/^BS\.?\s+/i, '');
  const barButton = { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Screen header={
      <HomeBar right={
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable testID="chuong-thong-bao" onPress={() => router.push('/notifications')} accessibilityRole="button"
            accessibilityLabel={tasks.total ? `Thông báo, có ${tasks.total} việc chờ` : 'Thông báo, không có việc chờ'} hitSlop={8}
            style={({ pressed }) => ({ ...barButton, backgroundColor: pressed ? C.onNavyTint : 'transparent' })}>
            <Ionicons name="notifications-outline" size={24} color={C.onPrimary} />
            {tasks.total > 0 && <View testID="cham-do" style={{ position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: C.red, borderWidth: 1.5, borderColor: C.navy }} />}
          </Pressable>
          <MoreMenu title="Khác" testID="menu-trang-chu" label="Menu khác: Cài đặt, máy báo lỗi"
            renderTrigger={(open) => (
              <Pressable testID="menu-trang-chu" onPress={open} accessibilityRole="button" accessibilityLabel="Menu khác: Cài đặt, máy báo lỗi" hitSlop={4}
                style={({ pressed }) => ({ ...barButton, backgroundColor: pressed ? C.onNavyTint : 'transparent' })}>
                <Ionicons name="ellipsis-vertical" size={22} color={C.onPrimary} />
              </Pressable>
            )}
            items={[
              { label: 'Cài đặt', icon: 'settings-outline', onPress: () => router.navigate('/doctor/account'), testID: 'menu-cai-dat' },
              { label: tasks.faults.length ? `Máy báo lỗi (${tasks.faults.length})` : 'Máy báo lỗi', icon: 'warning-outline', onPress: () => router.navigate({ pathname: '/doctor/devices', params: { loc: 'fault' } }), testID: 'menu-may-loi' },
            ]} />
        </View>
      } />
    }>
      <HomeGreeting hello="Xin chào, bác sĩ" name={name || 'Bác sĩ'} />
      <Pressable testID="chup-anh-moi" accessibilityRole="button" accessibilityLabel="Chụp ảnh mới" onPress={() => router.push('/new-capture')}
        style={({ pressed }) => ({ minHeight: 76, borderRadius: 16, backgroundColor: pressed ? C.navy : C.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 20, ...shadow })}>
        <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="camera" size={28} color={C.onPrimary} />
        </View>
        <Text style={{ color: C.onPrimary, fontWeight: '700', fontSize: T.titleM }}>Chụp ảnh mới</Text>
      </Pressable>
      <HomeTiles tiles={TILES} />
    </Screen>
  );
}
