import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import Svg, { Path } from 'react-native-svg';

/** Biểu tượng Ionicons và các biểu tượng SVG riêng của ứng dụng. */
export type AppIconName = ComponentProps<typeof Ionicons>['name'] | 'plasma-device' | 'plug-zap' | 'assessment-list';

/** Lucide plug-zap (ISC, https://lucide.dev/icons/plug-zap). */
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
  // Máy Plasma có dây. Giữ hai nút điều khiển khi thu nhỏ trên thanh tab.
  if (name === 'plasma-device') return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.6}
      strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M16 2.5 6 3.6Q2.7 4 4 7Q5 8.5 4.5 11L3 17.5Q2.7 19 4 19.2L7.5 19.7Q9 20 9.2 18.5L10 14Q10.5 10.2 14 9.3L16 8.6Q17 8.3 17 7V4Q17 2.4 16 2.5Z" />
      <Path d="M17 5.5H20 M21.3 1.8C19.4 1.8 19.4 9.2 21.3 9.2S23.2 1.8 21.3 1.8Z" />
      <Path d="M6.1 15.8Q7.4 8.6 11 8L16.9 6.5 M3.5 15.4 9.5 16.3" strokeWidth={1.2} />
      <Path d="M8 6h.1 M11 5.65h.1" strokeWidth={1.9} />
      <Path d="M5.7 19.5C5.7 26 14 18.3 18 22.5" />
    </Svg>
  );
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
