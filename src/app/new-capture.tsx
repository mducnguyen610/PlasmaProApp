import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Header, Screen } from '@/components/ui';
import { useStore } from '@/lib/store';
import { C, T } from '@/theme';

function Option({ testID, icon, title, onPress }: { testID: string; icon: keyof typeof Ionicons.glyphMap; title: string; onPress: () => void }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 88, borderRadius: 16, backgroundColor: pressed ? C.primarySoft : C.card, borderWidth: 1, borderColor: C.border, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 14 })}>
      {/* 02/12/2026 (tối ưu 22 màn, màn 07): thẻ thấp hơn, viền mảnh thay bóng; biểu tượng và tiêu đề đủ nhận biết, không thêm mô tả. */}
      <View style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={26} color={C.primary} />
      </View>
      <Text style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.titleM }}>{title}</Text>
      <Ionicons name="chevron-forward" size={22} color={C.textSoft} />
    </Pressable>
  );
}

/** 01/12/2026 (demo ĐH Y Hà Nội, mục 3): "Chụp ảnh mới" mở màn chọn hai luồng. Hai luồng dùng chung một quy trình ảnh. */
export default function NewCaptureChoice() {
  const { me } = useStore();
  if (me?.role !== 'doctor') return <NoAccess />;
  return (
    <Screen header={<Header back title="Chụp ảnh mới" />}>
      <View style={{ gap: 12 }}>
        <Option testID="luong-a" icon="add-circle-outline" title="Vết thương mới" onPress={() => router.push({ pathname: '/guided-capture', params: { luong: 'moi' } })} />
        <Option testID="luong-b" icon="git-compare-outline" title="Theo dõi vết thương cũ" onPress={() => router.push('/capture')} />
      </View>
    </Screen>
  );
}
