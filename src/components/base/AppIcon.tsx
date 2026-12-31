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

const PENCIL =
  'M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM192,108.68,147.31,64l24-24L216,84.68Z';
/** Hình tự vẽ một nét tô, khung 24. */
const OWN = {
  'resize-outline':
    'M11.6 3.1L10.7 3.3L9.8 3.6L8.9 3.9L8.1 4.3L7.3 4.8L6.5 5.3L5.9 5.9L5.3 6.5L4.7 7.1L4.2 7.8L3.8 8.6L3.5 9.4L3.2 10.2L3.1 10.9L3 11.7L2.9 12.4L2.9 13.1L3 13.8L3.1 14.6L3.3 15.2L3.5 15.9L3.8 16.6L4.2 17.2L4.6 17.8L5.1 18.4L5.7 18.9L6.4 19.4L7.1 19.8L7.9 20.2L8.7 20.5L9.6 20.8L10.5 21L11.4 21.1L12.3 21.2L13.3 21.2L14.2 21.1L15.1 20.9L16 20.7L16.8 20.3L17.6 19.9L18.3 19.4L18.9 18.8L19.5 18.3L19.9 17.7L20.2 17.1L20.5 16.5L20.7 15.9L20.8 15.3L20.9 14.7L21 13.4L21 10.6L21 9.6L20.8 8.7L20.6 7.8L20.2 7L19.8 6.2L19.2 5.6L18.6 4.9L18 4.4L17.2 3.9L16.4 3.5L15.5 3.2L14.6 3.1L13.6 3L12.6 3ZM15.7 9.9L9.8 15.8L12.5 15.8L12.8 15.8L13.1 15.9L13.3 16.1L13.4 16.4L13.4 16.7L13.4 17L13.3 17.3L13.1 17.5L12.8 17.6L12.5 17.6L7.5 17.6L7.2 17.6L6.9 17.5L6.7 17.3L6.6 17L6.5 16.7L6.5 11.7L6.6 11.4L6.7 11.1L6.9 10.9L7.2 10.8L7.5 10.8L7.8 10.8L8.1 10.9L8.3 11.1L8.4 11.4L8.4 11.7L8.4 14.4L14.3 8.5L11.6 8.5L11.3 8.5L11 8.4L10.8 8.2L10.7 7.9L10.7 7.6L10.7 7.3L10.8 7L11 6.8L11.3 6.7L11.6 6.6L16.6 6.6L16.9 6.7L17.2 6.8L17.4 7L17.5 7.3L17.6 7.6L17.6 12.6L17.5 12.9L17.4 13.2L17.2 13.4L16.9 13.5L16.6 13.5L16.3 13.5L16 13.4L15.8 13.2L15.7 12.9L15.7 12.6Z',
  'keypad-outline':
    'M4.4 4.6L3.5 4.7L2.6 5.2L2 5.8L1.5 6.7L1.4 7.6L1.4 16.4L1.5 17.3L2 18.2L2.6 18.8L3.5 19.3L4.4 19.4L19.6 19.4L20.5 19.3L21.4 18.8L22 18.2L22.5 17.3L22.6 16.4L22.6 7.6L22.5 6.7L22 5.8L21.4 5.2L20.5 4.7L19.6 4.6ZM10.4 10.2L10.3 10.5L10.3 10.8L10.1 11L9.9 11.1L9.7 11.2L9.4 11.2L9.1 11.2L8.9 11L8.8 10.8L8.7 10.6L8.7 10.3L8.7 9.9L8.8 9.7L9 9.1L9.4 8.7L9.7 8.5L10.3 8.2L10.8 8L11.3 8L11.7 8L12.2 8.1L12.7 8.3L12.9 8.4L13.3 8.8L13.6 9.1L13.8 9.6L13.9 10.3L13.9 10.8L13.7 11.5L13.5 11.9L13 12.6L12.6 12.9L11.3 14.2L13.3 14.2L13.6 14.3L13.8 14.4L14 14.6L14.1 14.8L14.2 15.1L14.1 15.4L14 15.6L13.8 15.8L13.6 15.9L13.3 15.9L9.5 15.9L9.2 15.9L9 15.8L8.8 15.6L8.7 15.4L8.7 15.1L8.7 14.9L8.8 14.6L9 14.2L9.7 13.4L11.7 11.5L12.1 10.9L12.2 10.6L12.2 10.4L12.2 10.2L12.2 10L11.9 9.8L11.6 9.7L11.3 9.7L11.1 9.7L10.9 9.8L10.5 10ZM16.8 16L16.8 15.7L16.8 8.3L16.8 8L16.9 7.8L17.1 7.6L17.3 7.5L17.6 7.5L17.9 7.5L18.1 7.6L18.3 7.8L18.4 8L18.5 8.3L18.5 15.7L18.4 16L18.3 16.2L18.1 16.4L17.9 16.5L17.6 16.6L17.3 16.5L17.1 16.4L16.9 16.2ZM5.7 15.1L5.7 10.6L5.4 10.8L5.2 10.9L4.9 10.9L4.6 10.9L4.4 10.8L4.2 10.6L4.1 10.4L4.1 10.1L4.1 9.8L4.2 9.6L4.4 9.4L6 8.2L6.2 8.1L6.5 8.1L6.8 8.1L7 8.2L7.2 8.4L7.3 8.6L7.3 8.9L7.3 15.1L7.3 15.4L7.2 15.6L7 15.8L6.8 15.9L6.5 15.9L6.2 15.9L6 15.8L5.8 15.6L5.7 15.4Z',
};

/** Hình đặc trong src/theme.icons.ts, máy Plasma và đường viền vết do ứng dụng tự vẽ. */
export type AppIconName =
  | keyof typeof ICON_PATHS
  | 'plasma-device'
  | 'capture-edit-outline'
  | 'capture-draw-outline'
  | 'capture-tap'
  | keyof typeof OWN;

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
  // Vết đặc khoét mũi tên hai đầu (chiều dài), ô số có con trỏ (nhập tay).
  if (name === 'resize-outline' || name === 'keypad-outline')
    return (
      <Svg {...box} viewBox="0 0 24 24" fill={color}>
        <Path fillRule="evenodd" d={OWN[name]} />
      </Svg>
    );
  // Bàn tay đủ năm ngón, ngón trỏ đang chạm: việc cần làm trên ảnh.
  if (name === 'capture-tap')
    return (
      <Svg {...box} viewBox="0 0 24 24" fill={color}>
        <Path d="M5.6 7.2A4.3 4.3 0 1 1 13.6 7.2" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
        <Path d="M8 6a1.5 1.5 0 0 1 3 0v5.7a.45.45 0 0 0 .9 0V10.5a1.3 1.3 0 0 1 2.6 0v1.7a.45.45 0 0 0 .9 0v-1a1.3 1.3 0 0 1 2.6 0v1.5a.45.45 0 0 0 .9 0v-.5a1.25 1.25 0 0 1 2.5 0V16.3c0 3.6-2.4 6.2-6 6.2h-2c-2.3 0-3.9-.9-5.1-2.6l-3.7-5.2a1.5 1.5 0 0 1 2.4-1.8L8 14.2Z" />
      </Svg>
    );
  // Bút trên viền nét đứt đã có sẵn: chỉnh đường viền.
  if (name === 'capture-edit-outline')
    return (
      <Svg {...box} viewBox="0 0 24 24" fill={color}>
        <Path
          d="M20.3 9.2C19.6 5.6 16.5 3.3 12.6 3.6 8.2 4 4.6 6.6 3.7 10.3 2.9 13.5 3.6 16.9 6.7 18.9 7.6 19.5 8.3 19.8 9.2 20.1"
          fill="none"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeDasharray="3.6 3.7"
        />
        <Path transform="translate(9.8 8.8) scale(0.057)" d={PENCIL} />
      </Svg>
    );
  // Bút vẽ quanh vùng vết tô nhạt, nét liền: khoanh thủ công.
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
        <Path transform="translate(9.2 7.9) scale(0.0605)" d={PENCIL} />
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
