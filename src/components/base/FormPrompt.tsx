/** Một dòng nhắc còn câu hỏi một lần chưa ghi. Hết câu thiếu thì ẩn, sửa lại từ menu ba chấm. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';

import { Text } from '@/components/base/Text';
import { C, size, space, T } from '@/theme';

export function FormPrompt({
  label,
  left,
  onPress,
  testID,
}: {
  label: string;
  left: number;
  onPress: () => void;
  testID: string;
}) {
  if (left <= 0) return null;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        minHeight: size.touch,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name="clipboard-outline" size={size.icon.m} color={C.primary} />
      <Text
        style={{ flex: 1, color: C.primary, fontSize: T.small, fontWeight: '500' }}
      >{`${label} · còn ${left} câu`}</Text>
      <Ionicons name="chevron-forward" size={size.icon.s} color={C.textSoft} />
    </Pressable>
  );
}
