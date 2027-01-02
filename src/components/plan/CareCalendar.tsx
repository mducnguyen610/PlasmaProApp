import { AppIcon } from '@/components/base/AppIcon';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components/base/Text';
import { TextPill } from '@/components/base/ui';
import { dayLong } from '@/lib/patient/patientDate';
import { monthOf, shiftPeriod, weekOf, type DayState } from '@/lib/plan/planWeek';
import { C, numeric, radius, space, T } from '@/theme';

/** Dấu của một ngày: trạng thái buổi điều trị và có ngày tái khám hay không. */
export interface DayMark {
  state: MarkState;
  visit: boolean;
}
/** 'off': buổi đã hoãn hoặc hủy, vẫn đánh dấu để bệnh nhân biết lịch đã đổi. */
type MarkState = DayState | 'off';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const STATE_TEXT: Record<MarkState, string> = {
  done: 'đã điều trị',
  planned: 'có buổi điều trị',
  other: 'chưa hoàn thành hoặc chưa đủ dữ liệu',
  off: 'buổi điều trị đã hoãn hoặc hủy',
  none: '',
};

/** "21 đến 27/12", khác tháng thì "28/12 đến 3/1". Năm đã có ở dạng tháng. */
function weekText(from: string, to: string) {
  const dm = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
  return `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : dm(from)} đến ${dm(to)}`;
}

function StateMark({ state }: { state: MarkState }) {
  if (state === 'done') return <AppIcon name="checkmark" size={16} color={C.green} />;
  if (state === 'planned') return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary }} />;
  if (state === 'other') return <AppIcon name="help" size={16} color={C.textSoft} />;
  if (state === 'off') return <AppIcon name="close" size={16} color={C.textSoft} />;
  return null;
}
const VisitMark = () => <AppIcon name="calendar-outline" size={16} color={C.primary} />;

/**
 * Lịch của bệnh nhân (DESIGN_SYSTEM.md mục 1.12): mở ra là tuần này, "Cả tháng" mở rộng thành lưới tháng tại chỗ.
 * Lịch nằm thẳng trên nền, không có thẻ, để khối của ngày đang chọn là khối nổi duy nhất trên màn.
 * Hôm nay có nền xanh nhạt, ngày đang chọn có viền. Chi tiết của ngày đang chọn do màn gọi hiện ngay dưới lịch.
 */
export function CareCalendar({
  today,
  selected,
  onSelect,
  markOf,
}: {
  today: string;
  selected: string;
  onSelect: (date: string) => void;
  markOf: (date: string) => DayMark;
}) {
  const narrow = useWindowDimensions().width < 350;
  const [month, setMonth] = useState(false);
  const [anchor, setAnchor] = useState(today);
  const [last, setLast] = useState(selected);
  const unit = month ? 'month' : 'week';
  const cells = month ? monthOf(anchor) : weekOf(anchor);
  const shown = cells.filter((d): d is string => !!d);
  // Màn gọi chọn một ngày ngoài khoảng đang xem (dòng "Tiếp theo") thì lịch lật tới ngày đó.
  if (selected !== last) {
    setLast(selected);
    if (!shown.includes(selected)) setAnchor(selected);
  }
  const marks = shown.map(markOf);
  const title = month ? `Tháng ${Number(anchor.slice(5, 7))}/${anchor.slice(0, 4)}` : weekText(shown[0], shown[6]);
  const toggle = () => {
    // Đổi giữa tuần và tháng thì giữ ngày đang chọn trong tầm nhìn, nếu ngày đó thuộc khoảng đang xem.
    if (shown.includes(selected)) setAnchor(selected);
    setMonth(!month);
  };
  return (
    <View testID="lich" style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text
          testID="lich-khoang"
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={[{ flex: 1, fontSize: T.cardTitle, fontWeight: '700', color: C.text }, numeric]}
        >
          {title}
        </Text>
        <CalendarLink
          testID="doi-tuan-thang"
          label={month ? 'Thu gọn' : 'Cả tháng'}
          spoken={month ? 'Thu gọn về tuần' : 'Xem cả tháng'}
          icon={month ? 'chevron-up' : 'chevron-down'}
          expanded={month}
          onPress={toggle}
        />
        <NavButton
          icon="chevron-back"
          label={month ? 'Tháng trước' : 'Tuần trước'}
          onPress={() => setAnchor(shiftPeriod(anchor, -1, unit))}
        />
        <NavButton
          icon="chevron-forward"
          label={month ? 'Tháng sau' : 'Tuần sau'}
          onPress={() => setAnchor(shiftPeriod(anchor, 1, unit))}
        />
      </View>
      {/* Lưới nằm thẳng trên nền màn. Máy dưới 350 pt thì lấn vào lề màn để ô ngày rộng ít nhất 44 pt. */}
      <View style={narrow ? { marginHorizontal: -10 } : undefined}>
        <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" aria-hidden>
          {WEEKDAYS.map((w) => (
            <Text
              key={w}
              maxFontSizeMultiplier={1.3}
              style={{ flex: 1, textAlign: 'center', fontSize: T.caption, color: C.textSoft }}
            >
              {w}
            </Text>
          ))}
        </View>
        <View testID={month ? 'lich-thang' : 'lich-tuan'} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((date, i) => {
            if (!date) return <View key={`trong-${i}`} style={{ width: `${100 / 7}%`, height: 54 }} />;
            const { state, visit } = markOf(date);
            const on = date === selected,
              now = date === today,
              busy = state !== 'none' || visit;
            return (
              <Pressable
                key={date}
                testID={`o-${date}`}
                onPress={() => onSelect(date)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                aria-pressed={on}
                accessibilityLabel={[
                  dayLong(date, today),
                  STATE_TEXT[state],
                  visit && 'có ngày tái khám dự kiến',
                  !busy && 'không có lịch',
                ]
                  .filter(Boolean)
                  .join(', ')}
                style={({ pressed }) => ({ width: `${100 / 7}%`, height: 54, padding: 1, opacity: pressed ? 0.6 : 1 })}
              >
                <View
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: radius.m,
                    borderWidth: 2,
                    borderColor: on ? C.primary : 'transparent',
                    backgroundColor: now ? C.todaySoft : 'transparent',
                  }}
                >
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={[
                      {
                        fontSize: T.body,
                        lineHeight: 24,
                        fontWeight: busy || now ? '700' : '400',
                        color: now ? C.primary : busy ? C.navy : C.textSoft,
                      },
                      numeric,
                    ]}
                  >
                    {Number(date.slice(8))}
                  </Text>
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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.l }}>
        <View
          testID="chu-giai"
          style={{ flexGrow: 1, flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m }}
        >
          {(
            [
              ['done', 'Đã làm'],
              ['planned', 'Điều trị'],
              ['other', 'Thiếu dữ liệu'],
              ['off', 'Hoãn, hủy'],
            ] as const
          ).map(([state, label]) =>
            marks.some((m) => m.state === state) ? (
              <Legend key={state} label={label}>
                <StateMark state={state} />
              </Legend>
            ) : null,
          )}
          {marks.some((m) => m.visit) && (
            <Legend label="Tái khám">
              <VisitMark />
            </Legend>
          )}
        </View>
        {!shown.includes(today) && (
          <CalendarLink
            testID="ve-hom-nay"
            label="Về hôm nay"
            onPress={() => {
              setAnchor(today);
              onSelect(today);
            }}
          />
        )}
      </View>
    </View>
  );
}

function Legend({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
      {children}
      <Text style={{ fontSize: T.small, color: C.textSoft }}>{label}</Text>
    </View>
  );
}

function CalendarLink({
  label,
  spoken,
  icon,
  expanded,
  onPress,
  testID,
}: {
  label: string;
  spoken?: string;
  icon?: 'chevron-up' | 'chevron-down';
  expanded?: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      aria-expanded={expanded}
      accessibilityLabel={spoken ?? label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {/* Có mũi tên thì đã rõ là bấm được; không thêm viền để hàng tên tháng đủ chỗ. */}
      {icon ? (
        <>
          <Text style={{ color: C.primary, fontSize: T.small, fontWeight: '600' }}>{label}</Text>
          <AppIcon name={icon} size={20} color={C.primary} />
        </>
      ) : (
        <TextPill small label={label} />
      )}
    </Pressable>
  );
}

function NavButton({
  icon,
  label,
  onPress,
}: {
  icon: 'chevron-back' | 'chevron-forward';
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <AppIcon name={icon} size={20} color={C.primary} />
    </Pressable>
  );
}

/** Dòng "Tiếp theo": thứ, ngày, việc và số ngày còn lại trên một dòng. Chạm để xem ngày đó trong lịch. */
export function DateRow({
  date,
  today,
  title,
  sub,
  onPress,
}: {
  date: string;
  today: string;
  title: string;
  sub: string;
  onPress: () => void;
}) {
  const weekday = WEEKDAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];
  return (
    <Pressable
      testID={`ngay-${date}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${dayLong(date, today)}. ${title}. ${sub}`}
      style={({ pressed }) => ({
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        paddingVertical: space.s,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text
        style={[{ minWidth: 88, color: C.navy, fontWeight: '700' }, numeric]}
      >{`${weekday}, ${Number(date.slice(8))}/${Number(date.slice(5, 7))}`}</Text>
      {/* Thiếu chỗ thì khoảng cách ngày xuống dòng dưới tên việc, không ngắt giữa từ. */}
      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: space.m,
        }}
      >
        <Text style={{ maxWidth: '100%', color: C.text }}>{title}</Text>
        <Text style={[{ maxWidth: '100%', marginLeft: 'auto', color: C.textSoft, fontSize: T.small }, numeric]}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}
