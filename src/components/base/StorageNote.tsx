import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { Text } from '@/components/base/Text';
import { useStore } from '@/lib/store';
import { C, space, T } from '@/theme';

/** Nơi lưu hồ sơ của tài khoản đang mở. Hồ sơ trên máy và trên máy chủ tách nhau, nên nói ngay ở Trang chủ. */
export function StorageNote() {
  const { server } = useStore();
  return (
    <View
      testID="noi-luu-ho-so"
      accessible
      accessibilityLabel={server ? 'Hồ sơ lưu trên máy chủ' : 'Hồ sơ chỉ lưu trên điện thoại này'}
      style={{ maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: space.xs }}
    >
      <Ionicons name={server ? 'cloud-outline' : 'phone-portrait-outline'} size={16} color={C.textSoft} />
      <Text style={{ flexShrink: 1, color: C.textSoft, fontSize: T.small }}>
        {server ? 'Hồ sơ lưu trên máy chủ' : 'Chỉ lưu trên điện thoại này'}
      </Text>
    </View>
  );
}
