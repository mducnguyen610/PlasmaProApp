import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/base/Text';
import { C, numeric, radius, size, space, T } from '@/theme';
import { EVALUATION_TODO, type EvaluationTodo } from '@/theme.status';

const KEYS = Object.keys(EVALUATION_TODO) as EvaluationTodo[];
type IconName = ComponentProps<typeof Ionicons>['name'];

/** Ký hiệu tròn của một việc đánh giá. Hình khác nhau nên không chỉ dựa vào màu. */
export function EvaluationSymbol({ state }: { state: EvaluationTodo }) {
  const { icon, color } = EVALUATION_TODO[state];
  const ring = { width: size.evaluationMark, height: size.evaluationMark, borderRadius: size.evaluationMark / 2 };
  if (state === 'none')
    return <View style={{ ...ring, borderWidth: 4, borderColor: color, backgroundColor: C.card }} />;
  return (
    <View style={{ ...ring, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon as IconName} size={12} color={C.onPrimary} />
    </View>
  );
}

/** Khung ảnh có viền và ký hiệu ở góc. Mọi ảnh giữ cùng lề để thẳng hàng, kể cả khi không còn việc. */
export function EvaluationFrame({ state, children }: { state?: EvaluationTodo; children: ReactNode }) {
  const mark = state && EVALUATION_TODO[state];
  return (
    <View
      testID={state && 'khung-' + state}
      style={{
        alignSelf: 'flex-start',
        padding: space.xxs,
        borderWidth: 2,
        borderRadius: radius.m + 2,
        borderColor: mark?.border ? mark.line : 'transparent',
        borderStyle: mark?.border ?? 'solid',
      }}
    >
      {children}
      {state && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -5,
            right: -5,
            padding: space.xxs,
            borderRadius: size.evaluationMark,
            backgroundColor: C.card,
          }}
        >
          <EvaluationSymbol state={state} />
        </View>
      )}
    </View>
  );
}

/** Chú giải ký hiệu: thu gọn còn một dòng ký hiệu và số lượng, mở ra thì mỗi trạng thái một dòng. */
export function EvaluationLegend({ counts }: { counts: Record<EvaluationTodo, number> }) {
  const [open, setOpen] = useState(false);
  const shown = KEYS.filter((k) => counts[k] > 0);
  if (!shown.length) return null;
  return (
    <View>
      <Pressable
        testID="chu-giai"
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityState={{ expanded: open }}
        accessibilityLabel={
          'Chú giải ký hiệu. ' + shown.map((k) => `${EVALUATION_TODO[k].label}: ${counts[k]}`).join(', ')
        }
        onPress={() => setOpen((v) => !v)}
        style={({ pressed }) => ({
          minHeight: size.touch,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.m,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        {!open &&
          shown.map((k) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
              <EvaluationSymbol state={k} />
              <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{String(counts[k])}</Text>
            </View>
          ))}
        <View
          style={{
            marginLeft: open ? 0 : 'auto',
            flexGrow: open ? 1 : 0,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space.xs,
          }}
        >
          <Text numberOfLines={1} style={{ color: C.primary, fontSize: T.small, fontWeight: '600' }}>
            Chú giải
          </Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={C.primary} />
        </View>
      </Pressable>
      {open && (
        <View testID="chu-giai-chi-tiet" style={{ gap: space.s, paddingBottom: space.s }}>
          {shown.map((k) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <EvaluationSymbol state={k} />
              <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>{EVALUATION_TODO[k].label}</Text>
              <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{String(counts[k])}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
