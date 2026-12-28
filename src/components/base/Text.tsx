import {
  Platform,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';

import { createContext, useContext } from 'react';

import { displayText, readingLine } from '@/lib/typography';
import { useInk } from '@/components/base/surface';
import { displaySize, F, FONT_SCALE, MIN_LINE_RATIO, primaryActionWeight, T } from '@/theme';

/** Font đơn cách: Menlo chỉ có trên iOS; Android dùng họ 'monospace' của hệ thống. */
export const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/** Chọn tệp font theo độ đậm, vì font tùy chỉnh trên iOS cần tên riêng cho từng độ đậm. */
function withAppFont(style: TextProps['style'], base: TextStyle): TextStyle {
  const flat = StyleSheet.flatten([base, style]) ?? {};
  if (flat.fontFamily && !flat.fontFamily.startsWith('PlasmaProSans')) return flat;
  const w = String(flat.fontWeight ?? '400');
  const family = w === 'bold' || Number(w) >= 700 ? F.bold : Number(w) >= 500 ? F.medium : F.regular;
  const { fontWeight: _drop, ...rest } = flat;
  return { ...rest, fontFamily: family };
}

/** Hệ số cỡ chữ (ROLE_SCALE, FONT_SCALE trong theme.ts). Mặc định FONT_SCALE để màn chưa đăng nhập cùng thang chữ. */
export const FontScaleContext = createContext<number>(FONT_SCALE);
/** Cỡ chữ không bù theo font, cho buồng chụp trên máy rất hẹp (displaySize trong theme.ts). */
export const CompactTextContext = createContext(false);
/** Bên trong hộp thông báo giữa màn hình: Muted và Notice dùng cùng cỡ chữ nội dung của hộp. */
export const BoxTextContext = createContext(false);
// Tách khỏi cỡ chữ và màu nền để giữ độ đậm cả trong hộp thoại, hướng dẫn và buồng chụp.
export const PrimaryActionWeightContext = createContext<'600' | '700'>(primaryActionWeight.default);
/** Cỡ chữ hiển thị cho chữ vẽ ngoài Text (nhãn SVG của biểu đồ), cùng quy tắc với Text. */
export function useScaledSize(size: number): number {
  const k = useContext(FontScaleContext);
  return displaySize(size, k, useContext(CompactTextContext));
}

/**
 * Quy đổi cỡ chữ theo vai trò,
 * lineHeight nhân theo để chữ tiếng Việt có dấu không chồng dòng. Không tắt allowFontScaling: cỡ chữ trợ năng của máy vẫn nhân thêm.
 */
function scaled(style: TextStyle, k: number, compact: boolean, reading = false): TextStyle {
  const size = style.fontSize ?? T.body;
  const out = displaySize(size, k, compact);
  const ratio = out / size;
  const line =
    style.lineHeight != null
      ? Math.max(Math.round(style.lineHeight * ratio), Math.ceil(out * MIN_LINE_RATIO))
      : reading && !style.height && style.fontFamily !== MONO
        ? readingLine(out)
        : undefined;
  return line == null ? { ...style, fontSize: out } : { ...style, fontSize: out, lineHeight: line };
}

export function Text({ style, children, ...props }: TextProps) {
  const k = useContext(FontScaleContext);
  const compact = useContext(CompactTextContext);
  // Màu chữ mặc định theo bề mặt (chữ sáng trong buồng chụp nền tối).
  const ink = useInk();
  const face = withAppFont(style, { color: ink.textBody });
  // Giữ nguyên mã kỹ thuật, nội dung có thể sao chép và cây Text lồng nhau.
  const prose = !props.selectable && face.fontFamily !== MONO;
  const content = prose && typeof children === 'string' ? displayText(children) : children;
  // Trình duyệt hỗ trợ pretty có thể cân lại dòng cuối. Không đổi kiểu cắt dòng của nhãn giới hạn dòng.
  const wrap = Platform.OS === 'web' && prose && !props.numberOfLines ? { textWrap: 'pretty' } : undefined;
  return (
    <RNText
      textBreakStrategy="highQuality"
      {...props}
      style={[scaled(face, k, compact, true), wrap as TextStyle | undefined]}
    >
      {content}
    </RNText>
  );
}

export function TextInput({
  style,
  ...props
}: TextInputProps & { ref?: React.Ref<import('react-native').TextInputInstance> }) {
  const k = useContext(FontScaleContext);
  return (
    <RNTextInput
      {...props}
      style={scaled(withAppFont(style, {}), k, useContext(CompactTextContext), !!props.multiline)}
    />
  );
}
