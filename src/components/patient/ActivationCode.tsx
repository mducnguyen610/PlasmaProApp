import { View } from 'react-native';

import { Text } from '@/components/base/Text';
import { Muted } from '@/components/base/ui';
import { fmtDateTime } from '@/lib/format';
import type { Activation } from '@/lib/store';
import { C, radius, T, space } from '@/theme';

/** Khung hiện mã kích hoạt của tài khoản máy chủ để đưa cho người dùng; mã chỉ hiện một lần. */
export function ActivationCode({ activation }: { activation: Activation }) {
  return (
    <View
      testID="ma-kich-hoat"
      style={{ gap: space.s, backgroundColor: C.primarySoft, borderRadius: radius.m, padding: space.m }}
    >
      <Muted>Tên đăng nhập</Muted>
      <Text selectable style={{ fontSize: T.cardTitle, fontWeight: '700', color: C.text }}>
        {activation.username}
      </Text>
      <Muted>Mã kích hoạt</Muted>
      <Text selectable style={{ fontSize: T.display, fontWeight: '700', letterSpacing: 6, color: C.primary }}>
        {activation.code}
      </Text>
      <Muted>
        Đưa hai thông tin này cho người dùng. Họ mở “Đăng nhập máy chủ”, chọn “Tôi có mã kích hoạt”, nhập mã và tự đặt
        mật khẩu. Mã dùng một lần, hết hạn lúc {fmtDateTime(activation.expiresAt)} và không hiện lại. Nếu mất mã, hãy
        cấp mã mới.
      </Muted>
    </View>
  );
}
