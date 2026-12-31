/** Hình mặt cắt ngang của bờ vết, vẽ đơn giản và không theo tỷ lệ. Tên mã trùng mã lựa chọn của câu "Bờ vết". */
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { sketch as K } from '@/theme';

const OPEN = 'M31 14V34H69V14';
const FLAT_SKIN = ['M0 14H30V22H0Z', 'M100 14H70V22H100Z'];
/** skin: hai mảnh da; hole: phần trống; bed: nền và thành vết. */
const SHAPES: Record<string, { skin: string[]; hole?: string; bed: string }> = {
  attached: { skin: FLAT_SKIN, bed: 'M32 15.5H68' },
  unattached: { skin: FLAT_SKIN, hole: OPEN, bed: 'M32 24V34H68V24' },
  rolled: {
    skin: [
      'M0 14H22C30 9 36 16 34 23C32 28 27 27 27 23V22H0Z',
      'M100 14H78C70 9 64 16 66 23C68 28 73 27 73 23V22H100Z',
    ],
    hole: 'M34 14V24L28 28V35H72V28L66 24V14Z',
    bed: 'M28 29V35H72V29',
  },
  fibrotic: { skin: ['M0 14H18L30 9V23H0Z', 'M100 14H82L70 9V23H100Z'], hole: OPEN, bed: 'M32 25V34H68V25' },
  undermined: {
    skin: ['M0 14H34V22H0Z', 'M100 14H66V22H100Z'],
    hole: 'M35 14V22.5H18V35H82V22.5H65V14Z',
    bed: 'M18 25V35H82V25',
  },
};

export function WoundSketch({ kind }: { kind: string }) {
  const s = SHAPES[kind];
  if (!s && kind !== 'indistinct') return null;
  return (
    <Svg width={96} height={44} viewBox="0 0 100 46" accessible={false}>
      <Rect y={18} width={100} height={28} fill={K.under} />
      {s ? (
        <>
          {s.hole ? <Path d={s.hole} fill={K.air} /> : null}
          {s.skin.map((d) => (
            <Path key={d} d={d} fill={K.skin} stroke={K.line} strokeWidth={1} />
          ))}
          <Path d={s.bed} fill="none" stroke={K.bed} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          {kind === 'fibrotic' ? (
            <Path d="M20 20V17M24 20V15M27 20V14M80 20V17M76 20V15M73 20V14" stroke={K.line} strokeWidth={1} />
          ) : null}
          {kind === 'undermined' ? (
            <Path d="M52 3L22 28" stroke={K.probe} strokeWidth={2.5} strokeLinecap="round" />
          ) : null}
        </>
      ) : (
        <>
          <Defs>
            <LinearGradient id="bo-mo" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0.2" stopColor={K.skin} />
              <Stop offset="0.5" stopColor={K.bed} />
              <Stop offset="0.8" stopColor={K.skin} />
            </LinearGradient>
          </Defs>
          <Rect y={14} width={100} height={8} fill="url(#bo-mo)" />
        </>
      )}
    </Svg>
  );
}
