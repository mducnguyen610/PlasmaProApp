import { radius, space } from '@/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';

import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';

/**
 * Ô tích một dòng của buồng chụp (xác nhận vùng mô, xác nhận số đo độc lập), màu theo bề mặt (nền tối hoặc trắng).
 * Cùng vai trò, trạng thái và nhãn trợ năng với OptionChip kind="checkbox" để kịch bản và trình đọc màn hình không đổi.
 */
export function CheckRow({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const K = useInk();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        paddingHorizontal: space.m,
        paddingVertical: space.s,
        borderRadius: radius.m,
        borderWidth: on ? 2 : 1,
        borderColor: on ? K.primary : K.border,
        backgroundColor: on ? K.primarySoft : K.card,
      }}
    >
      <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? K.primary : K.textSoft} />
      <Text style={{ flexShrink: 1, color: K.text, fontWeight: on ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}
