import Svg, { G, Path } from 'react-native-svg';

import { C } from '@/theme';

/** Logo vẽ dạng nét, cùng hình với biểu tượng cài đặt (scripts/cong-cu/tao-bieu-tuong.cjs). Tên ứng dụng nằm ngay cạnh. */
export function AppMark({ compact = false }: { compact?: boolean }) {
  const width = compact ? 28 : 104;
  return (
    <Svg
      testID="bieu-tuong-ung-dung"
      accessible={false}
      style={{ flexShrink: 0 }}
      width={width}
      height={(width * 727) / 783}
      viewBox="33 71 783 727"
    >
      <G fill="none" stroke={compact ? C.onPrimary : C.logo} strokeWidth={57.4} strokeMiterlimit={10}>
        <Path d="M59 85L184 365.5L284 141.5L384 365.5L509 85" />
        <Path d="M59 785L184 504.5L284 728.5L384 504.5L509 785" />
        <Path d="M759 120.5H646A140.25 140.25 0 0 0 646 401H759" />
        <Path d="M534 480H646A140.5 140.5 0 0 1 646 761H534" />
      </G>
    </Svg>
  );
}
