import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Chip, ListCard } from '@/components/ui';
import { fmtDate, longDay } from '@/lib/format';
import { timeWindowText } from '@/lib/patientToday';
import { SLOT_STATUS, type ScheduleItem } from '@/lib/sessionSchedule';
import type { Wound } from '@/lib/types';
import { woundDisplayName } from '@/lib/woundLocation';
import { C, numeric, space, T } from '@/theme';

/** Trạng thái còn có thể nạp phác đồ cho phiên (bệnh nhân bấm để nạp). */
const LOADABLE = new Set(['due_today', 'upcoming']);

/** Buổi theo lịch, chia theo ngày để không lặp ngày ở từng dòng. */
export function scheduleDays(items: ScheduleItem[]): { date: string; items: ScheduleItem[] }[] {
  const days: { date: string; items: ScheduleItem[] }[] = [];
  for (const item of items) {
    const last = days.at(-1);
    if (last?.date === item.date) last.items.push(item); else days.push({ date: item.date, items: [item] });
  }
  return days;
}

/**
 * Các phiên của một ngày, mỗi vết một dòng, gọi theo vị trí. Xếp theo mã vết để dễ đọc, không phải thứ tự ưu tiên.
 * Chạm buổi hôm nay để chuẩn bị đúng vết, đúng phiên bản phác đồ và đúng ngày.
 */
export function ScheduleItemList({ items, wounds, today }: { items: ScheduleItem[]; wounds: Wound[]; today: string }) {
  return (
    <ListCard>
      {items.map((it) => {
        const wound = wounds.find((x) => x.id === it.woundId);
        const location = wound ? woundDisplayName(wound, wounds) : it.woundCode;
        const st = SLOT_STATUS[it.status];
        const canLoad = it.date === today && LOADABLE.has(it.status) && !!it.versionId;
        const note = [it.timeWindow && timeWindowText(it.timeWindow), it.originDate && `Hoãn từ ${fmtDate(it.originDate)}`, it.extra && 'Ngoài lịch'].filter(Boolean).join(' · ');
        return (
          <Pressable key={it.key} testID={`lich-${it.woundCode}-${it.date}`} disabled={!canLoad} accessibilityRole={canLoad ? 'button' : undefined}
            accessibilityLabel={[longDay(it.date, today), location, note, st.label, canLoad && 'Chạm để chuẩn bị phiên'].filter(Boolean).join(', ')}
            onPress={() => router.push({ pathname: '/connect-device', params: { woundId: it.woundId, planId: it.versionId!, date: it.date } })}
            style={({ pressed }) => ({ minHeight: 56, paddingVertical: space.m, flexDirection: 'row', alignItems: 'center', gap: space.s, opacity: pressed ? 0.7 : 1 })}>
            <View style={{ flex: 1, gap: space.xs }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>
                <Text style={{ color: C.text, fontWeight: '700', flexShrink: 1 }}>{location}</Text>
                <Chip label={st.label} tone={st.tone} />
              </View>
              {note ? <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{note}</Text> : null}
            </View>
            {canLoad && <Ionicons name="chevron-forward" size={20} color={C.textSoft} />}
          </Pressable>
        );
      })}
    </ListCard>
  );
}
