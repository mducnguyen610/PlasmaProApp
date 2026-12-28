import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';

import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import type { FrameFit } from '@/lib/images/photoMarks';
import { T, radius, space } from '@/theme';

/** Hình minh họa nhỏ: khung ảnh (chữ nhật nét đứt) và vết thương. */
function Illustration({ fit }: { fit: FrameFit }) {
  const C = useInk();
  return (
    <Svg width={72} height={56} viewBox="0 0 72 56">
      <Rect
        x={8}
        y={6}
        width={56}
        height={44}
        rx={4}
        fill={C.surfaceMuted}
        stroke={C.textSoft}
        strokeWidth={1.5}
        strokeDasharray="4,3"
      />
      {fit === 'within' ? (
        <Ellipse cx={36} cy={28} rx={14} ry={10} fill={C.red + '99'} stroke={C.red} strokeWidth={1.5} />
      ) : null}
      {fit === 'beyond' ? (
        <Path d="M64 14 A16 14 0 0 0 64 42 Z" fill={C.red + '99'} stroke={C.red} strokeWidth={1.5} />
      ) : null}
    </Svg>
  );
}

export function FrameFitCards({
  value,
  onChange,
  error,
}: {
  value: FrameFit | null;
  onChange: (v: FrameFit) => void;
  error?: string;
}) {
  // Màu theo bề mặt (thẻ tối trong buồng chụp nền tối).
  const C = useInk();
  return (
    <View accessibilityRole="radiogroup" style={{ gap: space.s }} testID="phan-loai-khung">
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.red, fontSize: T.small, fontWeight: '600' }}>
          {error}
        </Text>
      ) : null}
      <Text style={{ color: C.text, fontWeight: '700' }}>Vết thương có nằm trọn trong ảnh?</Text>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {(['within', 'beyond'] as const).map((f) => {
          const on = value === f;
          const label = f === 'within' ? 'Nằm trọn trong ảnh' : 'Chỉ thấy một phần';
          return (
            <Pressable
              key={f}
              testID={`khung-${f}`}
              accessibilityRole="radio"
              aria-checked={on}
              accessibilityLabel={label}
              onPress={() => onChange(f)}
              style={{
                flex: 1,
                alignItems: 'center',
                gap: space.s,
                paddingVertical: space.m,
                paddingHorizontal: space.xs,
                borderRadius: radius.m,
                borderWidth: 2,
                borderColor: on ? C.primary : C.border,
                backgroundColor: on ? C.primarySoft : C.card,
              }}
            >
              <Illustration fit={f} />
              {on ? (
                <Ionicons
                  name="checkmark-circle"
                  style={{ position: 'absolute', top: 4, right: 4 }}
                  size={20}
                  color={C.primary}
                />
              ) : null}
              <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600', textAlign: 'center' }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
