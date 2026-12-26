import type { ScheduleItem, SlotStatus } from './sessionSchedule.ts';

/** Dải tuần của bệnh nhân: mỗi ngày một ký hiệu. "other" là buổi đã qua mà không hoàn thành hoặc chưa đủ dữ liệu. */
export type DayState = 'done' | 'planned' | 'other' | 'none';
export interface WeekDay { date: string; state: DayState }

const DAY = 86400000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Bảy ngày từ thứ hai đến chủ nhật của tuần chứa `today` (yyyy-mm-dd). */
export function weekOf(today: string): string[] {
  const at = Date.parse(`${today}T00:00:00Z`);
  const monday = at - ((new Date(at).getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: 7 }, (_, i) => iso(monday + i * DAY));
}

const PLANNED: SlotStatus[] = ['upcoming', 'due_today', 'running'];
const OFF: SlotStatus[] = ['postponed', 'cancelled'];

/** Trạng thái lấy nguyên từ lịch (scheduleItems), không tự suy ra "bỏ lỡ". Nhiều vết: còn buổi chưa làm thì chưa đánh dấu xong. */
export function weekDays(items: Pick<ScheduleItem, 'date' | 'status'>[], today: string): WeekDay[] {
  return weekOf(today).map((date) => {
    const on = items.filter((x) => x.date === date && !OFF.includes(x.status));
    const state: DayState = !on.length ? 'none'
      : on.every((x) => x.status === 'completed') ? 'done'
      : on.some((x) => PLANNED.includes(x.status)) ? 'planned' : 'other';
    return { date, state };
  });
}
