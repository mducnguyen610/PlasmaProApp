import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { AppState, View } from 'react-native';
import { Text } from '@/components/base/Text';
import { localDay } from '@/lib/plan/course';
import type { Period } from '@/lib/roles/activityGroups';
import { C, GROUP_GAP, space, T } from '@/theme';

// Đổi nhóm khi qua nửa đêm tại Việt Nam, kể cả khi máy vừa sáng lại.
export function useActivityDay() {
  const [day, setDay] = useState(() => localDay());
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout>;
      const refresh = () => {
        clearTimeout(timer);
        const now = Date.now();
        const today = localDay(now);
        setDay(today);
        timer = setTimeout(refresh, Date.parse(today + 'T00:00:00+07:00') + 86400000 - now + 50);
      };
      refresh();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => {
        clearTimeout(timer);
        sub.remove();
      };
    }, []),
  );
  return day;
}

export function ActivityHeading({
  label,
  count,
  first,
}: {
  label: Period | 'Hôm nay' | 'Chờ từ trước';
  count: number;
  first: boolean;
}) {
  return (
    <Text
      accessibilityRole="header"
      testID="nhom-thoi-gian"
      style={{
        color: C.navy,
        fontSize: T.titleM,
        fontWeight: '700',
        marginTop: first ? 0 : GROUP_GAP,
        marginBottom: space.s,
      }}
    >
      {label}
      <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '500' }}>{` (${count})`}</Text>
    </Text>
  );
}

export function ActivityCard({ children }: { children: ReactNode }) {
  // Danh sách là nội dung chính của màn nên nằm thẳng trên nền, dành cả bề ngang cho chữ. Chỉ giữ đường phân cách giữa hai hàng.
  return (
    <View testID="the-thoi-gian" style={{ overflow: 'hidden' }}>
      <View style={{ marginBottom: -1 }}>{children}</View>
    </View>
  );
}

/** Lưới ảnh nằm thẳng trên nền như mọi danh sách, không gom thành thẻ. */
export function AlbumBand({ children }: { children: ReactNode }) {
  return <View style={{ paddingTop: space.s }}>{children}</View>;
}
