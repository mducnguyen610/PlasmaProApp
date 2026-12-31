import { AppIcon } from '@/components/base/AppIcon';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '../base/Text';
import { Muted } from '../base/ui';
import { C, space } from '@/theme';

export function CheckRow({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      aria-checked={checked}
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s, paddingVertical: space.s, minHeight: 44 }}
    >
      <AppIcon name={checked ? 'checkbox' : 'square-outline'} size={24} color={checked ? C.primary : C.textSoft} />
      <Text style={{ flex: 1, lineHeight: 21 }}>{label}</Text>
    </Pressable>
  );
}
/** researchNote: false khi ngay dưới đã có ô đồng ý nghiên cứu ghi "(không bắt buộc)" (đăng ký, kích hoạt). */
export function Consent({
  agreed,
  onChange,
  researchNote = true,
}: {
  agreed: boolean;
  onChange: (value: boolean) => void;
  researchNote?: boolean;
}) {
  return (
    <View style={{ gap: space.xs }}>
      <CheckRow
        checked={agreed}
        onChange={onChange}
        label="Tôi đồng ý Điều khoản sử dụng và Chính sách quyền riêng tư"
      />
      <Pressable
        accessibilityRole="link"
        hitSlop={8}
        onPress={() => router.push('/terms')}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <Text style={{ color: C.primary, fontWeight: '500' }}>Đọc điều khoản và chính sách</Text>
      </Pressable>
      {researchNote ? (
        <Muted>Dùng ảnh cho nghiên cứu cần sự đồng ý riêng. Bạn không đồng ý vẫn dùng được ứng dụng.</Muted>
      ) : null}
    </View>
  );
}
