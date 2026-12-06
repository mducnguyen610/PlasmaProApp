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
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 3): Trang chủ bác sĩ. Thao tác chính "Chụp ảnh mới" nổi bật, mở màn chọn luồng A hoặc B.
 * 02/12/2026: đúng bốn ô 2×2, trùng tên và biểu tượng với thanh dưới: Hồ sơ, Hình ảnh, Đánh giá, Cài đặt (thay Dữ liệu; chức năng
 * dữ liệu ảnh nay ở Hình ảnh). Không chú thích dưới tên. Thiết bị ở menu góc phải của thanh trên; Cài đặt bỏ khỏi menu vì đã có ô riêng.
 */
const TILES: HomeTile[] = [
  { key: 'patients', title: 'Hồ sơ', icon: 'people-outline', href: '/doctor/patients' },
  { key: 'images', title: 'Hình ảnh', icon: 'images-outline', href: '/doctor/images' },
  { key: 'evaluations', title: 'Đánh giá', icon: 'clipboard-outline', href: '/doctor/evaluations' },
  { key: 'account', title: 'Cài đặt', icon: 'settings-outline', href: '/doctor/account' },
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
          <MoreMenu title="Khác" testID="menu-trang-chu" label="Menu khác: Thiết bị"
            renderTrigger={(open) => (
              <Pressable testID="menu-trang-chu" onPress={open} accessibilityRole="button" accessibilityLabel="Menu khác: Thiết bị" hitSlop={4}
                style={({ pressed }) => ({ ...barButton, backgroundColor: pressed ? C.onNavyTint : 'transparent' })}>
                <Ionicons name="ellipsis-vertical" size={22} color={C.onPrimary} />
              </Pressable>
            )}
            items={[
              { label: tasks.faults.length ? `Thiết bị (${tasks.faults.length} lỗi)` : 'Thiết bị', icon: 'hardware-chip-outline', onPress: () => router.navigate('/doctor/devices'), testID: 'menu-thiet-bi' },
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
