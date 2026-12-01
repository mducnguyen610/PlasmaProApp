import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { PatientAvatar, Screen } from '@/components/ui';
import { doctorTasks } from '@/lib/doctorTasks';
import { useStore } from '@/lib/store';
import { C, shadow, T } from '@/theme';

type Tile = { key: string; title: string; icon: AppIconName; href: string };

/**
 * Logic chốt 25/11/2026 (TONG-HOP-LOGIC-BAC-SI.md mục 2; TC-6, TC-7, TC-12, M10) và bản trình bày 30/11/2026: Trang chủ bác sĩ.
 * Thanh navy: tên ứng dụng bên trái, chuông bên phải (chấm đỏ theo doctorTasks). Phần chào: chữ viết tắt, "Xin chào, bác sĩ", tên tài khoản.
 * Bốn ô 2x2 bằng nhau, chỉ biểu tượng và tên, căn giữa; không mũi tên, không số, không thanh dưới.
 */
const TILES: Tile[] = [
  { key: 'patients', title: 'Bệnh nhân', icon: 'people-outline', href: '/doctor/patients' },
  // Nhãn dài chủ động chia hai dòng; các nhãn khác một dòng.
  { key: 'capture', title: 'Chụp ảnh\nvà gán nhãn', icon: 'camera-outline', href: '/doctor/dataset' },
  { key: 'devices', title: 'Thiết bị', icon: 'plug-zap', href: '/doctor/devices' },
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
      {/* TC-6 (bản 30/11): chữ viết tắt bên trái, lời chào nhỏ và tên bác sĩ lấy từ tài khoản đăng nhập. */}
      <View testID="dai-chao" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 }}>
        <PatientAvatar name={name || 'Bác sĩ'} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: C.textSoft, fontSize: T.small }}>Xin chào, bác sĩ</Text>
          <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleL, lineHeight: 26, fontWeight: '700' }}>{name}</Text>
        </View>
      </View>
      {/* TC-2, TC-12: 4 ô 2x2, chỉ tên và biểu tượng. */}
      <View testID="o-chuc-nang" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {TILES.map((t) => (
          <Pressable key={t.key} testID={`o-${t.key}`} accessibilityRole="button" accessibilityLabel={t.title.replace('\n', ' ')} onPress={() => router.navigate(t.href as never)}
            style={(st) => ({ flexGrow: 1, flexBasis: '40%', height: 156, borderRadius: 24, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? C.primarySoft : C.card, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 12, ...shadow })}>
            <View style={{ width: 54, height: 54, borderRadius: 16, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <AppIcon name={t.icon} size={24} color={C.primary} />
            </View>
            <Text style={{ color: C.text, fontWeight: '600', fontSize: T.body, lineHeight: 21, textAlign: 'center' }}>{t.title}</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
