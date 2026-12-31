import { AppIcon } from '@/components/base/AppIcon';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { Sheet } from '@/components/base/Sheet';
import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { boxText } from '@/components/base/ui';
import { C as LIGHT } from '@/theme';

/**
 * Nút (i) dùng chung. Giải thích chuyên sâu chuyển vào hộp giữa màn hình thay vì đoạn chữ nhỏ
 * nằm thường trực trên màn. Vùng chạm 44 × 44. Hộp luôn nền sáng (cả trong buồng chụp nền tối).
 * Không dùng cho cảnh báo, nguồn dữ liệu, trạng thái lưu hay xác nhận: những thông tin đó vẫn hiện trên màn.
 */
export function InfoTip({ title, text, testID }: { title: string; text: string; testID?: string }) {
  const [open, setOpen] = useState(false);
  const K = useInk();
  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`Giải thích: ${title}`}
        onPress={() => setOpen(true)}
        hitSlop={4}
        style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <AppIcon name="information-circle-outline" size={24} color={K.textSoft} />
      </Pressable>
      <Sheet
        centered
        visible={open}
        title={title}
        onClose={() => setOpen(false)}
        testID={testID ? `${testID}-bang` : undefined}
      >
        <Text style={{ ...boxText.body, color: LIGHT.textBody }}>{text}</Text>
      </Sheet>
    </>
  );
}
