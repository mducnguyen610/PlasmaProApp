import { Pressable, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components/base/Text';
import { C, radius, size, space, T } from '@/theme';

/** Thang đau 0 đến 10 dùng chung cho Báo bất thường và Cảm giác sau phiên. Máy hẹp chia 3 hàng để ô chạm vẫn đủ 44 px. */
export function PainScale({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null | undefined;
  onChange: (v: number) => void;
}) {
  const { width } = useWindowDimensions();
  const perRow = width < 380 ? 4 : 6;
  const cells = Array.from({ length: Math.ceil(11 / perRow) * perRow }, (_, i) => (i <= 10 ? i : null));
  const rows = Array.from({ length: cells.length / perRow }, (_, r) => cells.slice(r * perRow, (r + 1) * perRow));
  return (
    <View style={{ gap: space.s }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: space.s }}>
        {rows.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: space.s }}>
            {row.map((n, i) =>
              n === null ? (
                <View key={`trong-${i}`} style={{ flex: 1, minWidth: size.touch }} />
              ) : (
                <Pressable
                  key={n}
                  onPress={() => onChange(n)}
                  accessibilityRole="radio"
                  accessibilityLabel={`${label} ${n}${n === 0 ? ', không đau' : n === 10 ? ', đau nhất' : ''}`}
                  accessibilityState={{ checked: value === n, selected: value === n }}
                  aria-checked={value === n}
                  style={{
                    flex: 1,
                    minWidth: size.touch,
                    height: size.touch,
                    borderRadius: radius.s,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: value === n ? C.primary : C.surfaceMuted,
                    borderWidth: 1,
                    borderColor: value === n ? C.primary : C.cardBorder,
                  }}
                >
                  <Text style={{ color: value === n ? C.onPrimary : C.text, fontWeight: '700' }}>{n}</Text>
                </Pressable>
              ),
            )}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>0: không đau</Text>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>10: đau nhất</Text>
      </View>
    </View>
  );
}
