import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { useSurface } from '@/components/surface';
import { Text } from '@/components/Text';
import { C, radius, stage, T } from '@/theme';

export type PromptTone = 'todo' | 'done' | 'warn';

const LOOK: Record<PromptTone, { icon: keyof typeof Ionicons.glyphMap; fg: string; bg: string; border: string }> = {
  todo: { icon: 'hand-left-outline', fg: C.primary, bg: C.primarySoft, border: C.primary },
  done: { icon: 'checkmark-circle', fg: C.green, bg: C.greenSoft, border: C.green },
  warn: { icon: 'alert-circle', fg: C.amber, bg: C.amberSoft, border: C.amber },
};
/** Màu biểu tượng trạng thái trên nền tối của buồng chụp; chữ luôn trắng. */
const STAGE_FG: Record<PromptTone, string> = { todo: stage.accent, done: stage.green, warn: stage.amber };

/**
 * 14/12/2026: câu nhắc từng thao tác (kiểu Face ID), đặt ngay DƯỚI ảnh (bản nền tối), ngoài vùng ảnh để không che bờ vết hay điểm kéo.
 * Một câu ngắn cho biết bác sĩ cần làm gì tiếp theo, đổi theo trạng thái thực tế. Trạng thái biểu thị bằng cả chữ và hình:
 * bàn tay (cần làm), dấu ✓ tròn (đã ghi nhận), dấu chấm than (cần chú ý). Chiều cao cố định để ảnh bên dưới không nhảy vị trí.
 * Trình đọc màn hình đọc lại câu nhắc khi câu đổi (accessibilityLiveRegion).
 */
export function StepPrompt({ text, tone = 'todo', testID = 'cau-nhac' }: { text: string; tone?: PromptTone; testID?: string }) {
  const l = LOOK[tone];
  // 14/12/2026 (nền tối buồng chụp): một câu chữ trắng ngay DƯỚI ảnh, không khung màu; biểu tượng giữ hình theo trạng thái.
  // Chiều cao cố định hai dòng để đổi câu không làm dịch các nút bên dưới.
  if (useSurface() === 'stage') return (
    <View testID={testID} accessibilityRole="text" accessibilityLiveRegion="polite"
      accessibilityLabel={`${tone === 'done' ? 'Đã xong. ' : tone === 'warn' ? 'Chú ý. ' : ''}${text}`}
      style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8 }}>
      <Ionicons name={l.icon} size={22} color={STAGE_FG[tone]} />
      <Text testID={`${testID}-${tone}`} numberOfLines={2} style={{ flexShrink: 1, color: stage.text, fontWeight: '700', fontSize: T.body, textAlign: 'center' }}>{text}</Text>
    </View>
  );
  return (
    <View testID={testID} accessibilityRole="text" accessibilityLiveRegion="polite"
      accessibilityLabel={`${tone === 'done' ? 'Đã xong. ' : tone === 'warn' ? 'Chú ý. ' : ''}${text}`}
      style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.m, borderLeftWidth: 4, borderLeftColor: l.border, backgroundColor: l.bg }}>
      <Ionicons name={l.icon} size={22} color={l.fg} />
      <Text testID={`${testID}-${tone}`} numberOfLines={2} style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.body }}>{text}</Text>
    </View>
  );
}

/**
 * Mũi tên minh họa thao tác kéo, hiện cạnh điểm kéo đầu tiên một lần rồi ẩn sau lần kéo đầu tiên.
 * Không nhận chạm (pointerEvents none) để không cản điểm kéo bên dưới.
 */
export function DragHint({ x, y, testID = 'goi-y-keo' }: { x: number; y: number; testID?: string }) {
  return (
    <View pointerEvents="none" testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: x + 10, top: y + 16, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, height: 24, borderRadius: 12, backgroundColor: C.text + 'CC' }}>
      <Ionicons name="hand-left" size={13} color={C.onPrimary} />
      <Ionicons name="arrow-forward" size={14} color={C.onPrimary} />
    </View>
  );
}
