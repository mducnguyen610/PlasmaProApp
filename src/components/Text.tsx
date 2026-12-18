import { Platform, StyleSheet, Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps, type TextStyle } from 'react-native';

import { createContext, useContext } from 'react';

import { useInk } from '@/components/surface';
import { F, FONT_SCALE, MIN_DISPLAY_FONT, T } from '@/theme';

/** Font đơn cách: Menlo chỉ có trên iOS; Android dùng họ 'monospace' của hệ thống. */
export const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/** Chọn tệp GoogleSansFlex theo độ đậm, vì font tùy chỉnh trên iOS cần tên riêng cho từng độ đậm. */
function withGoogleSansFlex(style: TextProps['style'], base: TextStyle): TextStyle {
  const flat = StyleSheet.flatten([base, style]) ?? {};
  if (flat.fontFamily && !flat.fontFamily.startsWith('GoogleSansFlex')) return flat;
  const w = String(flat.fontWeight ?? '400');
  const family = w === 'bold' || Number(w) >= 700 ? F.bold : Number(w) >= 500 ? F.medium : F.regular;
  const { fontWeight: _drop, ...rest } = flat;
  return { ...rest, fontFamily: family };
}

/** Hệ số cỡ chữ (ROLE_SCALE, FONT_SCALE trong theme.ts). Mặc định FONT_SCALE để màn chưa đăng nhập cùng thang chữ. */
export const FontScaleContext = createContext<number>(FONT_SCALE);
/** Cỡ chữ hiển thị cho chữ vẽ ngoài Text (nhãn SVG của biểu đồ), cùng quy tắc với Text. */
export function useScaledSize(size: number): number {
  const k = useContext(FontScaleContext);
  return Math.max(k >= FONT_SCALE ? MIN_DISPLAY_FONT : 0, Math.round(size * k));
}

/**
 * Nhân hệ số, làm tròn số nguyên (hệ số hiện 1,0: cỡ hiển thị = token), chặn dưới MIN_DISPLAY_FONT khi hệ số đạt FONT_SCALE;
 * lineHeight nhân theo để chữ tiếng Việt có dấu không chồng dòng. Không tắt allowFontScaling: cỡ chữ trợ năng của máy vẫn nhân thêm.
 */
function scaled(style: TextStyle, k: number): TextStyle {
  const size = style.fontSize ?? T.body;
  const out = Math.max(k >= FONT_SCALE ? MIN_DISPLAY_FONT : 0, Math.round(size * k));
  const ratio = out / size;
  return { ...style, fontSize: out, ...(style.lineHeight ? { lineHeight: Math.round(style.lineHeight * ratio) } : {}) };
}

export function Text({ style, ...props }: TextProps) {
  const k = useContext(FontScaleContext);
  // 14/12/2026: màu chữ mặc định theo bề mặt (chữ sáng trong buồng chụp nền tối).
  const ink = useInk();
  return <RNText {...props} style={scaled(withGoogleSansFlex(style, { color: ink.textBody }), k)} />;
}

export function TextInput({ style, ...props }: TextInputProps & { ref?: React.Ref<import('react-native').TextInputInstance> }) {
  const k = useContext(FontScaleContext);
  return <RNTextInput {...props} style={scaled(withGoogleSansFlex(style, {}), k)} />;
}
