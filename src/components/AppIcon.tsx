import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';

type CaptureIcon =
  | 'capture-undo'
  | 'capture-redo'
  | 'capture-skip'
  | 'capture-edit-outline'
  | 'capture-tap'
  | 'capture-done'
  | 'capture-erase';

const capturePaths: Record<CaptureIcon, string> = {
  'capture-undo': 'M9 4 3 10l6 6 M4 10h10a7 7 0 0 1 7 7v2',
  'capture-redo': 'M15 4l6 6-6 6 M20 10H10a7 7 0 0 0-7 7v2',
  'capture-skip': 'M3 12h13 M10 6l6 6-6 6 M21 5v14',
  // Ba điểm điều khiển trên một đường viền khép kín.
  'capture-edit-outline':
    'M5 8Q6 4 11 4 M15 4Q22 6 20 14 M18 18Q6 24 4 12 M6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M15 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M21 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  'capture-tap':
    'M5 9a5.5 5.5 0 1 1 10 0 M8.5 14V7a1.7 1.7 0 0 1 3.4 0v4l6.4 1.6a3 3 0 0 1 2.2 3.5L19 22h-9l-6-7a1.8 1.8 0 0 1 2.5-2.5L8.5 14Z',
  'capture-done': 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7 12l3.5 3.5L17 9',
  // Cục tẩy nằm nghiêng, vạch chia hai đầu, đường nền bên dưới.
  'capture-erase':
    'M8 20 3.2 15.2a2 2 0 0 1 0-2.8L12.4 3.2a2 2 0 0 1 2.8 0L20.8 8.8a2 2 0 0 1 0 2.8L12.4 20Z M7.8 7.8 16.2 16.2 M4 20H21',
};

function isCaptureIcon(name: string): name is CaptureIcon {
  return Object.prototype.hasOwnProperty.call(capturePaths, name);
}

/** Trình đọc màn hình bỏ qua hình. Trên web, react-native-svg đưa thẳng thuộc tính xuống thẻ svg nên phải dùng tên của web. */
const decorative =
  Platform.OS === 'web'
    ? { 'aria-hidden': true }
    : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

/** Biểu tượng Ionicons và các biểu tượng SVG riêng của ứng dụng. */
export type AppIconName = ComponentProps<typeof Ionicons>['name'] | 'plasma-device' | 'assessment-list' | CaptureIcon;

export function AppIcon({ name, size = 24, color }: { name: AppIconName; size?: number; color: string }) {
  if (isCaptureIcon(name))
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...decorative}
      >
        <Path d={capturePaths[name]} />
      </Svg>
    );
  // Máy Plasma có dây. Giữ hai nút điều khiển khi thu nhỏ trên thanh tab.
  if (name === 'plasma-device')
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...decorative}
      >
        <Path d="M16 2.5 6 3.6Q2.7 4 4 7Q5 8.5 4.5 11L3 17.5Q2.7 19 4 19.2L7.5 19.7Q9 20 9.2 18.5L10 14Q10.5 10.2 14 9.3L16 8.6Q17 8.3 17 7V4Q17 2.4 16 2.5Z" />
        <Path d="M17 5.5H20 M21.3 1.8C19.4 1.8 19.4 9.2 21.3 9.2S23.2 1.8 21.3 1.8Z" />
        <Path d="M6.1 15.8Q7.4 8.6 11 8L16.9 6.5 M3.5 15.4 9.5 16.3" strokeWidth={1.2} />
        <Path d="M8 6h.1 M11 5.65h.1" strokeWidth={1.9} />
        <Path d="M5.7 19.5C5.7 26 14 18.3 18 22.5" />
      </Svg>
    );
  if (name === 'assessment-list')
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={1.65}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...decorative}
      >
        <Path d="M8 4H5.5A2 2 0 0 0 3.5 6v14a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H16" />
        <Path d="M9.5 2h5A1.5 1.5 0 0 1 16 3.5v1A1.5 1.5 0 0 1 14.5 6h-5A1.5 1.5 0 0 1 8 4.5v-1A1.5 1.5 0 0 1 9.5 2Z" />
        <Path d="m6.7 11 1.3 1.3 2.5-2.8 M13 11h4.2 M6.7 17l1.3 1.3 2.5-2.8 M13 17h4.2" />
      </Svg>
    );
  return <Ionicons name={name} size={size} color={color} />;
}
