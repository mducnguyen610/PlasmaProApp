/**
 * Biểu đồ tròn tỷ lệ mô, chỉ hiện với bác sĩ. Mỗi lát luôn có tên và số bên cạnh, không chỉ dựa vào màu.
 * Biểu đồ mô tả vùng đã khoanh, không kèm nhận định tốt lên hay xấu đi.
 */
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/components/base/Text';
import { pctLabel, type TissueSlice } from '@/lib/measure/tissueChart';
import { C, numeric, radius, size, space, T } from '@/theme';

const BOX = 100,
  R = 36,
  WIDTH = 20,
  ROUND = 2 * Math.PI * R;

/** labelled: loại mô đã có tên, màu và số ngay phía trên biểu đồ, nên không ghi lại. Trình đọc màn hình vẫn đọc đủ. */
export function TissueDonut({
  slices,
  note,
  labelled = [],
  testID = 'bieu-do-mo',
}: {
  slices: TissueSlice[];
  note?: string;
  labelled?: readonly string[];
  testID?: string;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 300;
  const total = slices.reduce((t, s) => t + s.pct, 0);
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((t, s) => t + s.pct, 0) / total);
  const side = width < 360 ? 88 : 112;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Tỷ lệ mô${note ? `, ${note.toLowerCase()}` : ''}: ${slices.map((s) => `${s.label} ${pctLabel(s.pct)}`).join(', ')}`}
      style={{ flexDirection: stacked ? 'column' : 'row', alignItems: 'center', gap: space.l }}
    >
      <Svg width={side} height={side} viewBox={`0 0 ${BOX} ${BOX}`}>
        {/* Viền xám ngoài và trong để lát màu nhạt vẫn thấy trên nền trắng. */}
        <Circle cx={50} cy={50} r={R} stroke={C.textSoft} strokeWidth={WIDTH + 2} fill="none" />
        {slices.map((s, i) => {
          const length = (s.pct / total) * ROUND,
            gap = slices.length > 1 ? Math.min(1, length / 3) : 0;
          return (
            <Circle
              key={s.code}
              cx={50}
              cy={50}
              r={R}
              stroke={s.color}
              strokeWidth={WIDTH}
              fill="none"
              strokeDasharray={`${length - gap} ${ROUND - length + gap}`}
              strokeDashoffset={-starts[i] * ROUND}
              transform="rotate(-90 50 50)"
            />
          );
        })}
      </Svg>
      <View
        style={{ flex: stacked ? undefined : 1, minWidth: 0, alignSelf: stacked ? 'stretch' : 'center', gap: space.xs }}
      >
        {slices
          .filter((s) => !labelled.includes(s.code))
          .map((s) => (
            <View key={s.code} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <View
                style={{
                  width: size.icon.s,
                  height: size.icon.s,
                  borderRadius: radius.s,
                  borderWidth: 1,
                  borderColor: C.textSoft,
                  backgroundColor: s.color,
                }}
              />
              <Text style={{ flex: 1, minWidth: 0, color: C.textBody, fontSize: T.small }}>{s.label}</Text>
              <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.small }, numeric]}>{pctLabel(s.pct)}</Text>
            </View>
          ))}
        {note ? <Text style={{ color: C.textSoft, fontSize: T.caption }}>{note}</Text> : null}
      </View>
    </View>
  );
}
