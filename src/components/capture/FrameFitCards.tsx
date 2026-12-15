import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';

import { useInk } from '@/components/surface';
import { Text } from '@/components/Text';
import { FRAME_FIT_HINT, FRAME_FIT_LABEL, type FrameFit } from '@/lib/photoMarks';
import { T } from '@/theme';

/** Hình minh họa nhỏ: khung ảnh (chữ nhật nét đứt) và vết thương. */
function Illustration({ fit }: { fit: FrameFit }) {
  const C = useInk();
  return <Svg width={72} height={56} viewBox="0 0 72 56">
    <Rect x={8} y={6} width={56} height={44} rx={4} fill={C.surfaceMuted} stroke={C.textSoft} strokeWidth={1.5} strokeDasharray="4,3" />
    {fit === 'within' ? <Ellipse cx={36} cy={28} rx={14} ry={10} fill={C.red + '99'} stroke={C.red} strokeWidth={1.5} /> : null}
    {fit === 'beyond' ? <Ellipse cx={36} cy={28} rx={19} ry={28} fill={C.red + '99'} stroke={C.red} strokeWidth={1.5} /> : null}
    {fit === 'closed' ? <Path d="M20 30 C 30 24, 42 34, 52 27" stroke={C.textSoft} strokeWidth={3} fill="none" strokeLinecap="round" /> : null}
  </Svg>;
}

/**
 * 08/12/2026: ba thẻ có hình minh họa để bác sĩ phân loại ảnh ngay sau khi chụp, trước khi đo; thêm lựa chọn bỏ qua đo
 * cho ảnh khó xác định viền. Không có lựa chọn nào được chọn sẵn.
 */
export function FrameFitCards({ value, onChange, error }: { value: FrameFit | null; onChange: (v: FrameFit) => void; error?: string }) {
  // 14/12/2026: màu theo bề mặt (thẻ tối trong buồng chụp nền tối).
  const C = useInk();
  return <View accessibilityRole="radiogroup" style={{ gap: 10 }} testID="phan-loai-khung">
    {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontSize: T.small, fontWeight: '600' }}>{error}</Text> : null}
    {(['within', 'beyond', 'closed'] as const).map((f) => {
      const on = value === f;
      return <Pressable key={f} testID={`khung-${f}`} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={FRAME_FIT_LABEL[f]} onPress={() => onChange(f)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : C.card }}>
        <Illustration fit={f} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>{FRAME_FIT_LABEL[f]}</Text>
          <Text style={{ color: C.textBody, fontSize: T.small }}>{FRAME_FIT_HINT[f]}</Text>
        </View>
        <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? C.primary : C.textSoft} />
      </Pressable>;
    })}
    <Pressable testID="khung-skipped" accessibilityRole="radio" accessibilityState={{ checked: value === 'skipped' }} onPress={() => onChange('skipped')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 4 }}>
      <Ionicons name={value === 'skipped' ? 'radio-button-on' : 'radio-button-off'} size={20} color={value === 'skipped' ? C.primary : C.textSoft} />
      <Text style={{ flex: 1, color: C.textBody }}>{`${FRAME_FIT_LABEL.skipped}. ${FRAME_FIT_HINT.skipped}`}</Text>
    </Pressable>
  </View>;
}
