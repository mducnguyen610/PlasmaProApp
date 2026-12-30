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
export type AppIconName = keyof typeof ICON_PATHS | 'plasma-device' | 'capture-edit-outline' | 'capture-draw-outline';

/** `line`: nét thường, chỉ dùng cho tab chưa chọn, nút trợ giúp và chuông trên thanh tiêu đề. */
export function AppIcon({
  name,
  size = 24,
  color,
  line,
  accessibilityLabel,
  style,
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
  // flexShrink 0: chữ dài cùng hàng không được bóp nhỏ hình.
  const box = {
    width: size,
    height: size,
    style: [{ flexShrink: 0 }, style],
    ...(accessibilityLabel ? named(accessibilityLabel) : decorative),
    ...rest,
  };
  // Vùng vết tô nhạt, năm điểm kéo được trên đường viền: đúng thao tác của bước chỉnh viền.
  if (name === 'capture-edit-outline')
    return (
      <Svg {...box} viewBox="0 0 24 24" fill={color}>
        <Path
          d="M12 4.2 19.6 9.6 17 19.2H7L4.4 9.6Z"
          fillOpacity={0.35}
          stroke={color}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        <Path d="M14.7 4.2a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 1 1 5.4 0ZM22.3 9.6a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 1 1 5.4 0ZM19.7 19.2a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 1 1 5.4 0ZM9.7 19.2a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 1 1 5.4 0ZM7.1 9.6a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 1 1 5.4 0Z" />
      </Svg>
    );
  // Bút vẽ quanh vùng vết, nét chưa khép: khoanh thủ công. Cùng cách tô với hình chỉnh đường viền.
  if (name === 'capture-draw-outline')
    return (
      <Svg {...box} viewBox="0 0 24 24" fill={color}>
        <Path
          d="M19.3 8.2C18.6 5 15.5 2.9 11 2.9 6 2.9 2.4 6.3 2.4 11c0 4.8 3.2 8.3 7.4 8.5L12 15Z"
          fillOpacity={0.35}
        />
        <Path
          d="M18.9 6.6C17.6 4.2 14.8 2.9 11 2.9 6 2.9 2.4 6.3 2.4 11c0 4.3 2.6 7.6 6.3 8.4"
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Path
          transform="translate(9.2 7.9) scale(0.0605)"
          d="M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM192,108.68,147.31,64l24-24L216,84.68Z"
        />
      </Svg>
    );
  // Máy Plasma có dây. Giữ hai nút điều khiển khi thu nhỏ trên thanh tab.
  if (name === 'plasma-device')
    return (
      <Svg
        {...box}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M16 2.5 6 3.6Q2.7 4 4 7Q5 8.5 4.5 11L3 17.5Q2.7 19 4 19.2L7.5 19.7Q9 20 9.2 18.5L10 14Q10.5 10.2 14 9.3L16 8.6Q17 8.3 17 7V4Q17 2.4 16 2.5Z" />
        <Path d="M17 5.5H20 M21.3 1.8C19.4 1.8 19.4 9.2 21.3 9.2S23.2 1.8 21.3 1.8Z" />
        <Path d="M6.1 15.8Q7.4 8.6 11 8L16.9 6.5 M3.5 15.4 9.5 16.3" strokeWidth={1.2} />
        <Path d="M8 6h.1 M11 5.65h.1" strokeWidth={1.9} />
        <Path d="M5.7 19.5C5.7 26 14 18.3 18 22.5" />
      </Svg>
    );
  return (
    <Svg {...box} viewBox="0 0 256 256" fill={color}>
      <Path d={(line && ICON_LINE_PATHS[name]) || ICON_PATHS[name]} />
    </Svg>
  );
}
