import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { AppState, View } from 'react-native';
import { Text } from '@/components/Text';
import { localDay } from '@/lib/course';
import type { Period } from '@/lib/activityGroups';
import { C, radius, shadow, space, T } from '@/theme';

// Đổi nhóm khi qua nửa đêm tại Việt Nam, kể cả khi máy vừa sáng lại.
export function useActivityDay() {
  const [day, setDay] = useState(() => localDay());
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const now = Date.now();
      const today = localDay(now);
      setDay(today);
      timer = setTimeout(refresh, Date.parse(today + 'T00:00:00+07:00') + 86400000 - now + 50);
    };
    refresh();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, []));
  return day;
}

export function ActivityHeading({ label, count, first }: { label: Period | 'Hôm nay' | 'Chờ từ trước'; count: number; first: boolean }) {
  return <Text accessibilityRole="header" testID="nhom-thoi-gian"
    style={{ color: C.navy, fontSize: T.titleM, fontWeight: '700', marginTop: first ? 0 : space.xl, marginBottom: space.s }}>
    {label}<Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '500' }}>{` (${count})`}</Text>
  </Text>;
}

const card = { backgroundColor: C.card, borderRadius: radius.card, ...shadow } as const;

export function ActivityCard({ children }: { children: ReactNode }) {
  return <View testID="the-thoi-gian" style={card}>
    <View style={{ borderRadius: radius.card, paddingHorizontal: space.m, overflow: 'hidden' }}>
      {/* Chỉ giữ đường phân cách giữa hai hàng. */}
      <View style={{ marginBottom: -1 }}>{children}</View>
    </View>
  </View>;
}

// FlatList chỉ dựng các hàng ảnh gần khung nhìn. Cắt bóng ở mép nối hai hàng
// để cả nhóm có chung một đường bao, không cần tải cả album vào một View.
export function AlbumBand({ start, end, children }: { start: boolean; end: boolean; children: ReactNode }) {
  const bleed = space.l;
  return <View style={{ overflow: 'hidden', marginHorizontal: -bleed, paddingHorizontal: bleed,
    paddingTop: start ? bleed : 0, marginTop: start ? -bleed : 0,
    paddingBottom: end ? bleed : 0, marginBottom: end ? -bleed : 0 }}>
    <View pointerEvents="none" style={[card, { position: 'absolute', left: bleed, right: bleed,
      top: start ? bleed : -bleed, bottom: end ? bleed : -bleed }]} />
    <View style={{ zIndex: 1, paddingHorizontal: space.m, paddingTop: space.m, paddingBottom: end ? space.m : 0 }}>
      {children}
    </View>
  </View>;
}
