import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Sheet } from '@/components/base/Sheet';
import { Text } from '@/components/base/Text';
import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { useInk } from '@/components/base/surface';
import { C, T, space } from '@/theme';

export type MenuItem = {
  label: string;
  /** Dòng phụ nêu kết quả của thao tác. */
  detail?: string;
  icon: AppIconName;
  onPress: () => void;
  danger?: boolean;
  /** Mục chưa làm được: hiện mờ kèm lý do, không bấm được. */
  disabledReason?: string;
  testID?: string;
};

/** Các dòng thao tác của một bảng hoặc menu. Màu theo nền đang dùng. Mọi bảng thao tác dùng chung dòng này, không xếp chồng nút. */
export function MenuRows({
  items,
  close,
  brief,
}: {
  items: MenuItem[];
  close: () => void;
  /** Menu hẹp: chỉ hiện tên việc, dòng phụ vẫn đọc bằng trình đọc màn hình. */
  brief?: boolean;
}) {
  const K = useInk();
  return (
    <View>
      {items.map((it, i) => {
        const off = !!it.disabledReason;
        const fg = off ? K.textSoft : it.danger ? K.red : K.text;
        return (
          <Pressable
            key={it.label}
            testID={it.testID}
            disabled={off}
            accessibilityRole="button"
            accessibilityLabel={it.label}
            accessibilityHint={it.disabledReason ?? it.detail}
            accessibilityState={{ disabled: off }}
            onPress={() => {
              close();
              it.onPress();
            }}
            style={({ pressed }) => ({
              minHeight: 52,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.m,
              paddingVertical: space.s,
              borderTopWidth: i ? 1 : 0,
              borderTopColor: K.divider,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <AppIcon name={it.icon} size={22} color={off ? K.textSoft : it.danger ? K.red : K.primary} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: fg, fontWeight: '600', fontSize: T.body }}>{it.label}</Text>
              {off || (it.detail && !brief) ? (
                <Text style={{ color: K.textSoft, fontSize: T.small }}>{it.disabledReason ?? it.detail}</Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Menu dấu ba chấm (giao diện bác sĩ): thao tác ít dùng nằm trong bảng trượt, mở bằng nút 44 x 44.
 * Mỗi mục chỉ gọi lại hàm đã có ở màn cha (quyền, điều kiện, hộp xác nhận giữ nguyên). `children`: nội dung chỉ xem (ví dụ Chi tiết vết thương).
 */
export function MoreMenu({
  title,
  items,
  label = 'Thêm thao tác',
  testID,
  children,
  renderTrigger,
}: {
  title: string;
  items: MenuItem[];
  label?: string;
  testID?: string;
  children?: (close: () => void) => ReactNode;
  renderTrigger?: (open: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  if (!items.length && !children) return null;
  return (
    <>
      {renderTrigger ? (
        renderTrigger(() => setOpen(true))
      ) : (
        <Pressable
          testID={testID}
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={({ pressed }) => ({
            width: 48,
            height: 48,
            borderRadius: 24,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? C.primarySoft : 'transparent',
          })}
        >
          <Ionicons name="ellipsis-vertical" size={22} color={C.text} />
        </Pressable>
      )}
      <Sheet visible={open} title={title} onClose={close} testID={testID ? `${testID}-bang` : undefined}>
        {children ? children(close) : null}
        {items.length > 0 && <MenuRows items={items} close={close} />}
      </Sheet>
    </>
  );
}
