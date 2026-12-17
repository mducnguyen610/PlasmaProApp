import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import Svg, { Path } from 'react-native-svg';

/**
 * Biểu tượng dùng chung: tên Ionicons, thêm 'plug-zap' (phích cắm kèm tia điện) đại diện chức năng Thiết bị của bác sĩ (30/11/2026).
 * Hình 'plug-zap' lấy từ Lucide (lucide-static 0.460.0, giấy phép ISC, https://lucide.dev/icons/plug-zap); nét 1,75 cho gần độ dày nét
 * của bộ Ionicons dạng outline đang dùng.
 */
export type AppIconName = ComponentProps<typeof Ionicons>['name'] | 'plug-zap' | 'assessment-list';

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
  if (name === 'assessment-list') return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.65}
      strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M8 4H5.5A2 2 0 0 0 3.5 6v14a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H16" />
      <Path d="M9.5 2h5A1.5 1.5 0 0 1 16 3.5v1A1.5 1.5 0 0 1 14.5 6h-5A1.5 1.5 0 0 1 8 4.5v-1A1.5 1.5 0 0 1 9.5 2Z" />
      <Path d="m6.7 11 1.3 1.3 2.5-2.8 M13 11h4.2 M6.7 17l1.3 1.3 2.5-2.8 M13 17h4.2" />
    </Svg>
  );
  if (name === 'plug-zap') return <PlugZapIcon size={size} color={color} />;
  return <Ionicons name={name} size={size} color={color} />;
}
