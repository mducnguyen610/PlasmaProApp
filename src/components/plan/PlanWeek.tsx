import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { LeadBlock } from '@/components/base/Lead';
import { Text } from '@/components/base/Text';
import { Button, Card } from '@/components/base/ui';
import { dayLong } from '@/lib/patient/patientDate';
import { fmtDuration } from '@/lib/plan/course';
import type { WeekDay } from '@/lib/plan/planWeek';
import type { TreatmentPlan } from '@/lib/types';
import { bar, C, numeric, radius, space, T } from '@/theme';

/** "3 phút · Mức 4 · 1 lần" của một phiên bản phác đồ. */
export function doseLine(plan: Pick<TreatmentPlan, 'durationSec' | 'doseLevel' | 'sessionsPerDay'>): string {
  return [
    plan.durationSec != null && fmtDuration(plan.durationSec),
    plan.doseLevel != null && `Mức ${plan.doseLevel}`,
    `${plan.sessionsPerDay ?? 1} lần`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Hai ô liều chính để bệnh nhân đối chiếu trước khi nạp. Tên chế độ của máy là từ kỹ thuật, chỉ hiện ở mục Thông số điều trị. Không có thẻ riêng: đặt trong thẻ của màn gọi. */
export function DoseGrid({ plan }: { plan: Pick<TreatmentPlan, 'durationSec' | 'doseLevel'> }) {
  const items = [
    { label: 'Thời gian', value: plan.durationSec != null ? fmtDuration(plan.durationSec) : 'Chưa đặt' },
    { label: 'Mức', value: plan.doseLevel != null ? String(plan.doseLevel) : 'Chưa đặt' },
  ];
  return (
    <View testID="o-lieu" style={{ flexDirection: 'row', alignItems: 'stretch' }}>
      {items.map((it, i) => (
        <View
          key={it.label}
          accessible
          accessibilityLabel={`${it.label}: ${it.value}`}
          style={{
            flex: 1,
            alignItems: 'center',
            gap: space.xxs,
            borderLeftWidth: i ? 1 : 0,
            borderLeftColor: C.divider,
          }}
        >
          <Text style={{ fontSize: T.small, color: C.textSoft }}>{it.label}</Text>
          <Text style={{ fontSize: T.titleL, fontWeight: '700', color: C.navy, textAlign: 'center' }}>{it.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** Khối mức 1 của màn Phác đồ: ngày của buổi tiếp theo. Có buổi hôm nay và làm được thì kèm nút. */
export function NextSession({
  date,
  today,
  detail,
  action,
}: {
  date: string;
  today: string;
  detail: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <LeadBlock
      testID="buoi-tiep-theo"
      tone={action ? 'today' : 'next'}
      icon={action ? 'plasma-device' : undefined}
      eyebrow="Buổi tiếp theo"
      title={dayLong(date, today)}
      lines={[detail]}
    >
      {action && <Button label={action.label} icon="arrow-forward-outline" onPress={action.onPress} />}
    </LeadBlock>
  );
}

const SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const STATE_TEXT: Record<WeekDay['state'], string> = {
  done: 'đã điều trị',
  planned: 'có lịch',
  other: 'chưa hoàn thành hoặc chưa đủ dữ liệu',
  none: 'nghỉ',
};

/** Dải 7 ngày: dấu tích là đã làm, chấm là có lịch, dấu hỏi là chưa hoàn thành. Hôm nay có viền. */
export function WeekStrip({ days, today }: { days: WeekDay[]; today: string }) {
  return (
    <View testID="dai-tuan" style={{ flexDirection: 'row', gap: space.xxs }}>
      {days.map(({ date, state }) => {
        const d = new Date(`${date}T00:00:00Z`);
        const now = date === today;
        const ink = state === 'none' && !now ? C.textSoft : C.navy;
        return (
          <View
            key={date}
            testID={`ngay-${state}`}
            accessible
            accessibilityLabel={`${dayLong(date, today)}, ${STATE_TEXT[state]}`}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: space.xs,
              borderRadius: radius.m,
              borderWidth: 1.5,
              borderColor: now ? C.primary : 'transparent',
            }}
          >
            <Text style={{ fontSize: T.caption, color: C.textSoft }}>{SHORT[d.getUTCDay()]}</Text>
            <Text
              style={[
                { fontSize: T.body, fontWeight: state === 'none' ? '400' : '700', color: now ? C.primary : ink },
                numeric,
              ]}
            >
              {Number(date.slice(8, 10))}
            </Text>
            <View style={{ height: 16, alignItems: 'center', justifyContent: 'center' }}>
              {state === 'done' ? (
                <Ionicons name="checkmark" size={16} color={C.green} />
              ) : state === 'planned' ? (
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary }} />
              ) : state === 'other' ? (
                <Ionicons name="help" size={14} color={C.textSoft} />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** "Đã làm 19/27 buổi" kèm ngày kết thúc và thanh tiến độ. */
export function ProgressLine({ done, total, end }: { done: number; total: number; end?: string }) {
  return (
    <View
      testID="tien-do"
      accessible
      accessibilityLabel={`Đã thực hiện ${done} trên ${total} buổi${end ? `, đến ngày ${end}` : ''}`}
      style={{ gap: space.s }}
    >
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          columnGap: space.s,
        }}
      >
        <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>
          Đã làm <Text style={{ fontWeight: '700', color: C.navy }}>{`${done}/${total}`}</Text> buổi
        </Text>
        {end ? <Text style={{ fontSize: T.small, color: C.textSoft }}>{`Đến ${end}`}</Text> : null}
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: C.divider }}>
        <View
          style={{
            width: `${total ? Math.min(100, Math.round((done / total) * 100)) : 0}%`,
            height: 8,
            borderRadius: 4,
            backgroundColor: total && done >= total ? bar.green : bar.blue,
          }}
        />
      </View>
    </View>
  );
}

/** `lead`: nội dung đặt trên dải tuần, ví dụ buổi tiếp theo khi khối đầu màn đã dành cho việc hôm nay. */
export function WeekCard({
  days,
  today,
  lead,
  children,
}: {
  days: WeekDay[];
  today: string;
  lead?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Card testID="the-tuan">
      {lead}
      <Text accessibilityRole="header" style={{ fontWeight: '700', color: C.text }}>
        Tuần này
      </Text>
      <WeekStrip days={days} today={today} />
      {children}
    </Card>
  );
}
