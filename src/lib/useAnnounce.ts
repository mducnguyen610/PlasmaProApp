import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { createAnnouncer } from './announce';

/** Dùng cùng accessibilityLiveRegion: Android và web đọc qua live region, iOS đọc qua hook này. */
export function useAnnounce(text: string | null | undefined) {
  const [announcer] = useState(() => createAnnouncer((value) => AccessibilityInfo.announceForAccessibility(value)));
  useEffect(() => { if (Platform.OS === 'ios') announcer.update(text); }, [announcer, text]);
  useEffect(() => () => announcer.cancel(), [announcer]);
}
