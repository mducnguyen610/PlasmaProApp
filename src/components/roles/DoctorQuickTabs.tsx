import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { Text } from '@/components/base/Text';
import { C, radius, size, space, T } from '@/theme';

type TabFrame = { x: number; width: number };
type Props = {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
};

// Giữ nguyên chiều rộng chữ. Đo lại khi xoay màn hình, đổi cỡ chữ hoặc số phiếu.
export function DoctorQuickTabs({ value, options, onChange }: Props) {
  const scroll = useRef<ScrollViewInstance>(null);
  const [viewport, setViewport] = useState(0);
  const [content, setContent] = useState(0);
  const [frames, setFrames] = useState<Record<string, TabFrame>>({});
  const [offset, setOffset] = useState(0);
  const active = frames[value];
  const max = Math.max(0, content - viewport);

  useEffect(() => {
    if (!viewport || !active) return;
    const center = active.x + (active.width - viewport) / 2;
    scroll.current?.scrollTo({ x: Math.min(max, Math.max(0, center)), animated: true });
  }, [active, viewport, max]);

  function arrow(left: boolean) {
    const direction = left ? -1 : 1;
    const target = Math.max(0, Math.min(max, offset + (direction * viewport) / 2));
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={left ? 'Cuộn bộ lọc sang trái' : 'Cuộn bộ lọc sang phải'}
        onPress={() => scroll.current?.scrollTo({ x: target, animated: true })}
        style={{ position: 'absolute', top: 0, bottom: 0, width: size.touch, [left ? 'left' : 'right']: 0 }}
      >
        <LinearGradient
          colors={['transparent', C.card, C.card]}
          start={{ x: left ? 1 : 0, y: 0 }}
          end={{ x: left ? 0 : 1, y: 0 }}
          style={{ flex: 1, justifyContent: 'center', alignItems: left ? 'flex-start' : 'flex-end' }}
        >
          <Ionicons name={left ? 'chevron-back' : 'chevron-forward'} color={C.primary} size={size.icon.m} />
        </LinearGradient>
      </Pressable>
    );
  }

  return (
    <View testID="bo-loc-nhanh" style={{ borderBottomColor: C.divider, borderBottomWidth: 1 }}>
      <ScrollView
        horizontal
        ref={scroll}
        testID="tab-noi-dung"
        accessibilityRole="tablist"
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', gap: space.l }}
        onLayout={(e) => setViewport(e.nativeEvent.layout.width)}
        onContentSizeChange={(width) => setContent(width)}
        scrollEventThrottle={32}
        onScroll={(e) => setOffset(e.nativeEvent.contentOffset.x)}
      >
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="tab"
              accessibilityLabel={option.label}
              accessibilityState={{ selected }}
              aria-selected={selected}
              onPress={() => onChange(option.value)}
              onLayout={(e) => {
                const { x, width } = e.nativeEvent.layout;
                setFrames((prev) =>
                  prev[option.value]?.x === x && prev[option.value]?.width === width
                    ? prev
                    : { ...prev, [option.value]: { x, width } },
                );
              }}
              style={({ pressed }) => ({
                flexShrink: 0,
                flexGrow: options.length === 2 ? 1 : 0,
                minWidth: size.touch,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View style={{ minHeight: size.input, paddingVertical: space.s, justifyContent: 'center' }}>
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: T.small,
                    fontWeight: selected ? '700' : '500',
                    color: selected ? C.primary : C.textSoft,
                  }}
                >
                  {option.label}
                </Text>
                {selected && (
                  <View
                    testID="gach-chan-bo-loc"
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      height: 3,
                      borderRadius: radius.s,
                      backgroundColor: C.primary,
                    }}
                  />
                )}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {max > 1 && offset > 1 && arrow(true)}
      {max > 1 && offset < max - 1 && arrow(false)}
    </View>
  );
}
