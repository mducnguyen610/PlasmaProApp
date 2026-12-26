import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { dayLong, dayShort } from '@/lib/patientDate';
import { monthOf, shiftPeriod, weekOf, type DayState } from '@/lib/planWeek';
import { C, numeric, radius, space, T } from '@/theme';

/** Dấu của một ngày: trạng thái buổi điều trị và có ngày tái khám hay không. */
export interface DayMark { state: MarkState; visit: boolean }
/** 'off': buổi đã hoãn hoặc hủy, vẫn đánh dấu để bệnh nhân biết lịch đã đổi. */
type MarkState = DayState | 'off';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const STATE_TEXT: Record<MarkState, string> = { done: 'đã điều trị', planned: 'có buổi điều trị', other: 'chưa hoàn thành hoặc chưa đủ dữ liệu', off: 'buổi điều trị đã hoãn hoặc hủy', none: '' };

function StateMark({ state }: { state: MarkState }) {
  if (state === 'done') return <Ionicons name="checkmark" size={16} color={C.green} />;
  if (state === 'planned') return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary }} />;
  if (state === 'other') return <Ionicons name="help" size={14} color={C.textSoft} />;
  if (state === 'off') return <Ionicons name="close" size={14} color={C.textSoft} />;
  return null;
}
const VisitMark = () => <Ionicons name="calendar-outline" size={14} color={C.primary} />;

/**
 * Lịch của bệnh nhân (DESIGN_SYSTEM.md mục 1.12): mở ra là tuần này, "Xem cả tháng" mở rộng thành lưới tháng tại chỗ.
 * Hôm nay có nền xanh nhạt, ngày đang chọn có viền. Chi tiết của ngày đang chọn do màn gọi hiện ngay dưới lịch.
 */
export function CareCalendar({ today, selected, onSelect, markOf }: {
  today: string; selected: string; onSelect: (date: string) => void; markOf: (date: string) => DayMark;
}) {
  const narrow = useWindowDimensions().width < 350;
  const [month, setMonth] = useState(false);
  const [anchor, setAnchor] = useState(today);
  const unit = month ? 'month' : 'week';
  const cells = month ? monthOf(anchor) : weekOf(anchor);
  const shown = cells.filter((d): d is string => !!d);
  const marks = shown.map(markOf);
  const title = month ? `Tháng ${Number(anchor.slice(5, 7))}/${anchor.slice(0, 4)}` : `${dayShort(shown[0], today)} đến ${dayShort(shown[6], today)}`;
  const toggle = () => {
    // Đổi giữa tuần và tháng thì giữ ngày đang chọn trong tầm nhìn, nếu ngày đó thuộc khoảng đang xem.
    if (shown.includes(selected)) setAnchor(selected);
    setMonth(!month);
  };
  return (
    <Card testID="lich" style={narrow ? { marginHorizontal: -10 } : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <NavButton icon="chevron-back" label={month ? 'Tháng trước' : 'Tuần trước'} onPress={() => setAnchor(shiftPeriod(anchor, -1, unit))} />
        <Text testID="lich-khoang" accessibilityRole="header" accessibilityLiveRegion="polite" style={[{ flex: 1, textAlign: 'center', fontSize: T.cardTitle, fontWeight: '700', color: C.text }, numeric]}>{title}</Text>
        <NavButton icon="chevron-forward" label={month ? 'Tháng sau' : 'Tuần sau'} onPress={() => setAnchor(shiftPeriod(anchor, 1, unit))} />
      </View>
      {/* Lưới lấn vào lề thẻ để ô ngày rộng ít nhất 44 pt; máy dưới 350 pt thì thẻ cũng lấn vào lề màn. */}
      <View style={{ marginHorizontal: narrow ? -space.l : -10 }}>
        <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" aria-hidden>
          {WEEKDAYS.map((w) => <Text key={w} maxFontSizeMultiplier={1.3} style={{ flex: 1, textAlign: 'center', fontSize: T.caption, color: C.textSoft }}>{w}</Text>)}
        </View>
        <View testID={month ? 'lich-thang' : 'lich-tuan'} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((date, i) => {
            if (!date) return <View key={`trong-${i}`} style={{ width: `${100 / 7}%`, height: 54 }} />;
            const { state, visit } = markOf(date);
            const on = date === selected, now = date === today, busy = state !== 'none' || visit;
            return (
              <Pressable key={date} testID={`o-${date}`} onPress={() => onSelect(date)} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on}
                accessibilityLabel={[dayLong(date, today), STATE_TEXT[state], visit && 'có ngày tái khám dự kiến', !busy && 'không có lịch'].filter(Boolean).join(', ')}
                style={({ pressed }) => ({ width: `${100 / 7}%`, height: 54, padding: 1, opacity: pressed ? 0.6 : 1 })}>
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.m, borderWidth: 2, borderColor: on ? C.primary : 'transparent', backgroundColor: now ? C.todaySoft : 'transparent' }}>
                  <Text maxFontSizeMultiplier={1.3} style={[{ fontSize: T.body, lineHeight: 24, fontWeight: busy || now ? '700' : '400', color: now ? C.primary : busy ? C.navy : C.textSoft }, numeric]}>{Number(date.slice(8))}</Text>
                  <View style={{ height: 16, flexDirection: 'row', alignItems: 'center', gap: space.xxs }}>
                    <StateMark state={state} />
                    {visit && <VisitMark />}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
      {/* Chú giải chỉ nêu dấu đang có trong khoảng đang xem. */}
      <View testID="chu-giai" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l, rowGap: space.xs }}>
        {([['done', 'Đã làm'], ['planned', 'Buổi điều trị'], ['other', 'Chưa đủ dữ liệu'], ['off', 'Đã hoãn hoặc hủy']] as const).map(([state, label]) => marks.some((m) => m.state === state)
          ? <Legend key={state} label={label}><StateMark state={state} /></Legend> : null)}
        {marks.some((m) => m.visit) && <Legend label="Tái khám"><VisitMark /></Legend>}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.l, borderTopWidth: 1, borderTopColor: C.divider, marginBottom: -space.s }}>
        <CardAction testID="doi-tuan-thang" label={month ? 'Thu gọn về tuần' : 'Xem cả tháng'} icon={month ? 'chevron-up' : 'chevron-down'} expanded={month} onPress={toggle} />
        {!shown.includes(today) && <CardAction testID="ve-hom-nay" label="Về hôm nay" onPress={() => { setAnchor(today); onSelect(today); }} />}
      </View>
    </Card>
  );
}

function Legend({ label, children }: { label: string; children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>{children}<Text style={{ fontSize: T.small, color: C.textSoft }}>{label}</Text></View>;
}

function CardAction({ label, icon, expanded, onPress, testID }: { label: string; icon?: 'chevron-up' | 'chevron-down'; expanded?: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded} accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.xs, opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ color: C.primary, fontWeight: '600' }}>{label}</Text>
      {icon && <Ionicons name={icon} size={18} color={C.primary} />}
    </Pressable>
  );
}

function NavButton({ icon, label, onPress }: { icon: 'chevron-back' | 'chevron-forward'; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.primarySoft, opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name={icon} size={20} color={C.primary} />
    </Pressable>
  );
}

/** Dòng "Tiếp theo": ô ngày bên trái, việc và số ngày còn lại bên phải. */
export function DateRow({ date, today, title, sub, visit }: { date: string; today: string; title: string; sub: string; visit?: boolean }) {
  const weekday = WEEKDAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];
  return (
    <View testID={`ngay-${date}`} accessible accessibilityLabel={`${dayLong(date, today)}. ${title}. ${sub}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m }}>
      <View style={{ width: 52, alignItems: 'center', paddingVertical: space.xs, borderRadius: radius.m, backgroundColor: C.surfaceMuted }}>
        <Text maxFontSizeMultiplier={1.3} style={{ fontSize: T.caption, lineHeight: 18, color: C.textSoft }}>{weekday}</Text>
        <Text maxFontSizeMultiplier={1.3} style={[{ fontSize: T.titleL, lineHeight: 28, fontWeight: '700', color: C.navy }, numeric]}>{Number(date.slice(8))}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: C.text, fontWeight: '600' }}>{title}</Text>
        <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{sub}</Text>
      </View>
      {visit && <Ionicons name="calendar-outline" size={20} color={C.primary} />}
    </View>
  );
}
