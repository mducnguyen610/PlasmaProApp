import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ICON_LINE_PATHS, ICON_PATHS } from '@/theme.icons';

/** Trình đọc màn hình bỏ qua hình. Trên web, react-native-svg đưa thẳng thuộc tính xuống thẻ svg nên phải dùng tên của web. */
const decorative =
  Platform.OS === 'web'
    ? { 'aria-hidden': true }
    : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

const named = (label: string) =>
  Platform.OS === 'web'
    ? { role: 'img' as const, 'aria-label': label }
    : { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: label };

/** Hình đặc trong src/theme.icons.ts, máy Plasma và đường viền vết do ứng dụng tự vẽ. */
export type AppIconName = keyof typeof ICON_PATHS | 'plasma-device' | 'capture-edit-outline';

/** `line`: nét thường, chỉ dùng cho tab chưa chọn, nút trợ giúp và chuông trên thanh tiêu đề. */
export function AppIcon({
  name,
  size = 24,
  color,
  line,
  accessibilityLabel,
  ...rest
}: {
  name: AppIconName;
  size?: number;
  color: string;
  line?: boolean;
  /** Chỉ đặt khi hình đứng một mình, không có chữ bên cạnh. */
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const a11y = accessibilityLabel ? named(accessibilityLabel) : decorative;
  // Vùng vết tô nhạt, ba điểm điều khiển đặc trên đường viền.
  if (name === 'capture-edit-outline')
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...a11y}
        {...rest}
      >
        <Path d="M4 10Q6 4 13 4 Q22 6 19 16 Q6 24 4 10Z" fill={color} fillOpacity={0.35} stroke="none" />
        <Path d="M5 8Q6 4 11 4 M15 4Q22 6 20 14 M18 18Q6 24 4 12" />
        <Path
          d="M6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M15 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M21 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0"
          fill={color}
        />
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
        {...a11y}
        {...rest}
      >
        <Path d="M16 2.5 6 3.6Q2.7 4 4 7Q5 8.5 4.5 11L3 17.5Q2.7 19 4 19.2L7.5 19.7Q9 20 9.2 18.5L10 14Q10.5 10.2 14 9.3L16 8.6Q17 8.3 17 7V4Q17 2.4 16 2.5Z" />
        <Path d="M17 5.5H20 M21.3 1.8C19.4 1.8 19.4 9.2 21.3 9.2S23.2 1.8 21.3 1.8Z" />
        <Path d="M6.1 15.8Q7.4 8.6 11 8L16.9 6.5 M3.5 15.4 9.5 16.3" strokeWidth={1.2} />
        <Path d="M8 6h.1 M11 5.65h.1" strokeWidth={1.9} />
        <Path d="M5.7 19.5C5.7 26 14 18.3 18 22.5" />
      </Svg>
    );
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256" fill={color} {...a11y} {...rest}>
      <Path d={(line && ICON_LINE_PATHS[name]) || ICON_PATHS[name]} />
    </Svg>
  );
}
