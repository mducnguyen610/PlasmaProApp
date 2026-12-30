import type { Gesture } from './GestureGuide';
import { ToolHint } from './Spotlight';
import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { View } from 'react-native';

import { useSurface } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { C, radius, stage, T, space } from '@/theme';

export type PromptTone = 'todo' | 'done' | 'warn';

const LOOK: Record<PromptTone, { icon: AppIconName; fg: string; bg: string; border: string }> = {
  todo: { icon: 'hand-left-outline', fg: C.primary, bg: C.primarySoft, border: C.primary },
  done: { icon: 'capture-done', fg: C.green, bg: C.greenSoft, border: C.green },
  warn: { icon: 'alert-circle', fg: C.amber, bg: C.amberSoft, border: C.amber },
};
/** Màu biểu tượng trạng thái trên nền tối của buồng chụp; chữ luôn trắng. */
const STAGE_FG: Record<PromptTone, string> = { todo: stage.accent, done: stage.green, warn: stage.amber };

/**
 * Câu nhắc từng thao tác (kiểu Face ID), đặt ngay DƯỚI ảnh (bản nền tối), ngoài vùng ảnh để không che bờ vết hay điểm kéo.
 * Một câu ngắn cho biết bác sĩ cần làm gì tiếp theo, đổi theo trạng thái thực tế. Trạng thái biểu thị bằng cả chữ và hình:
 * bàn tay (cần làm), dấu ✓ tròn (đã ghi nhận), dấu chấm than (cần chú ý). Ảnh nằm trên câu nhắc để giữ vị trí khi nội dung đổi.
 * Trình đọc màn hình đọc lại câu nhắc khi câu đổi (accessibilityLiveRegion).
 */
export function StepPrompt({
  gesture,
  text,
  tone = 'todo',
  tap = false,
  testID = 'cau-nhac',
}: {
  gesture?: Gesture;
  text: string;
  tone?: PromptTone;
  tap?: boolean;
  testID?: string;
}) {
  const l = LOOK[tone];
  const icon = tap && tone === 'todo' ? 'capture-tap' : l.icon;
  // Một câu chữ trắng ngay DƯỚI ảnh, không khung màu; biểu tượng giữ hình theo trạng thái.
  // Dành chỗ cho hai dòng, cho phép xuống dòng khi phóng chữ hoặc dùng màn hẹp.
  if (useSurface() === 'stage')
    return (
      <View
        testID={testID}
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${tone === 'done' ? 'Đã xong. ' : tone === 'warn' ? 'Chú ý. ' : ''}${text}`}
        style={{
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.s,
          paddingHorizontal: space.s,
        }}
      >
        <ToolHint kind={gesture} />
        <AppIcon name={icon} size={24} color={STAGE_FG[tone]} />
        <Text
          testID={`${testID}-${tone}`}
          style={{ flexShrink: 1, color: stage.text, fontWeight: '600', fontSize: T.body, textAlign: 'center' }}
        >
          {text}
        </Text>
      </View>
    );
  return (
    <View
      testID={testID}
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${tone === 'done' ? 'Đã xong. ' : tone === 'warn' ? 'Chú ý. ' : ''}${text}`}
      style={{
        minHeight: 62,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        paddingHorizontal: space.m,
        paddingVertical: space.s,
        borderRadius: radius.m,
        borderLeftWidth: 4,
        borderLeftColor: l.border,
        backgroundColor: l.bg,
      }}
    >
      <AppIcon name={icon} size={24} color={l.fg} />
      <Text testID={`${testID}-${tone}`} style={{ flex: 1, color: C.text, fontWeight: '600', fontSize: T.body }}>
        {text}
      </Text>
    </View>
  );
}
