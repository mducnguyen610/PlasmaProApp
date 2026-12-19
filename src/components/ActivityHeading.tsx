import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { Text } from '@/components/Text';
import { localDay } from '@/lib/course';
import type { Period } from '@/lib/activityGroups';
import { C, space, T } from '@/theme';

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

export function ActivityHeading({ label, count, first }: { label: Period; count: number; first: boolean }) {
  return <Text accessibilityRole="header" testID="nhom-thoi-gian"
    style={{ color: C.textSoft, fontSize: T.small, fontWeight: '500', marginTop: first ? 0 : space.xl, marginBottom: space.xs }}>
    {`${label} (${count})`}
  </Text>;
}
