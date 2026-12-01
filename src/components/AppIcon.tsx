import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import Svg, { Path } from 'react-native-svg';

/**
 * Biểu tượng dùng chung: tên Ionicons, thêm 'plug-zap' (phích cắm kèm tia điện) đại diện chức năng Thiết bị của bác sĩ (30/11/2026).
 * Hình 'plug-zap' lấy từ Lucide (lucide-static 0.460.0, giấy phép ISC, https://lucide.dev/icons/plug-zap); nét 1,75 cho gần độ dày nét
 * của bộ Ionicons dạng outline đang dùng.
 */
export type AppIconName = ComponentProps<typeof Ionicons>['name'] | 'plug-zap';

export function PlugZapIcon({ size = 24, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z" />
      <Path d="m2 22 3-3" />
      <Path d="M7.5 13.5 10 11" />
      <Path d="M10.5 16.5 13 14" />
      <Path d="m18 3-4 4h6l-4 4" />
    </Svg>
  );
}

export function AppIcon({ name, size = 24, color }: { name: AppIconName; size?: number; color: string }) {
  if (name === 'plug-zap') return <PlugZapIcon size={size} color={color} />;
  return <Ionicons name={name} size={size} color={color} />;
}
