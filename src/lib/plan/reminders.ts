import { Platform } from 'react-native';

import type { Reminder } from './reminderRules';

export { computeReminders, type Reminder } from './reminderRules';

/** Đặt thông báo cục bộ trên iPhone lúc 8:00 các ngày nhắc. Không cần máy chủ (chạy được trong Expo Go). */
export async function scheduleReminders(list: Reminder[]): Promise<{ scheduled: number; denied: boolean }> {
  if (Platform.OS === 'web') return { scheduled: 0, denied: true };
  const Notifications = await import('expo-notifications');
  const perm = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: true },
  });
  if (!perm.granted) return { scheduled: 0, denied: true };
  await Notifications.cancelAllScheduledNotificationsAsync();
  let scheduled = 0;
  for (const r of list) {
    const [y, m, d] = r.date.split('-').map(Number);
    const at = new Date(y, m - 1, d, 8, 0, 0);
    if (at.getTime() <= Date.now()) at.setTime(Date.now() + 60_000);
    await Notifications.scheduleNotificationAsync({
      content: { title: r.title, body: r.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
    scheduled++;
  }
  return { scheduled, denied: false };
}
