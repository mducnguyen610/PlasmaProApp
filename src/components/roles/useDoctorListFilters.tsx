import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useLayoutTier } from '@/components/base/ui';
import { C, layout, radius, size, space } from '@/theme';

type Mode = 'top' | 'compact' | 'quick';

/** Dùng chung cho danh sách và album. Đổi hướng đủ xa mới hiện lại hàng lọc nhanh. */
export function useDoctorListFilters(tabs: ReactNode, label: string, active: boolean, open: () => void) {
  const tier = useLayoutTier();
  const [mode, setMode] = useState<Mode>('top');
  const [height, setHeight] = useState(0);
  const edge = useRef(0);
  const tabsTop = useRef(0);

  const reset = useCallback(() => {
    edge.current = 0;
    setMode('top');
  }, []);

  const onScroll = (y: number) => {
    if (y < size.button + space.l) {
      edge.current = y;
      if (mode !== 'top') setMode('top');
    } else if (y <= tabsTop.current) {
      edge.current = y;
      if (mode !== 'compact') setMode('compact');
    } else if (mode === 'quick') {
      edge.current = Math.min(edge.current, y);
      if (y - edge.current >= space.l) {
        edge.current = y;
        setMode('compact');
      }
    } else {
      edge.current = Math.max(edge.current, y);
      if (edge.current - y >= space.xl) {
        edge.current = y;
        setMode('quick');
      } else if (mode === 'top') setMode('compact');
    }
  };

  const compact = mode !== 'top' && (
    <Pressable
      testID="loc-thu-gon"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={open}
      style={({ pressed }) => ({
        width: size.touch,
        height: size.input,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ padding: space.xs, borderRadius: radius.m, backgroundColor: active ? C.primary : C.primarySoft }}>
        <Ionicons name="options-outline" size={size.icon.l} color={active ? C.onPrimary : C.primary} />
      </View>
    </Pressable>
  );
  // Giữ chỗ cho hàng gốc khi chuyển các tab lên trên để danh sách không nhảy.
  const quick = (
    <View
      onLayout={({ nativeEvent: { layout: box } }) => {
        tabsTop.current = box.y + (tier === 'phone' ? space.l : space.xl);
        setHeight(box.height);
      }}
    >
      {mode === 'quick' ? <View style={{ height }} /> : tabs}
    </View>
  );
  const overlay = !!tabs && mode === 'quick' && (
    <View
      testID="loc-nhanh-khi-cuon"
      style={{
        backgroundColor: C.card,
        paddingHorizontal: layout.gutter[tier],
        alignItems: 'center',
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
      }}
    >
      <View style={{ width: '100%', maxWidth: tier === 'desktop' ? layout.maxContentWide : size.maxContent }}>
        {tabs}
      </View>
    </View>
  );
  return { compact, quick, reset, tools: { onScroll, overlay } };
}
