import type { ScheduleItem, SlotStatus } from './sessionSchedule.ts';

/** Dải tuần của bệnh nhân: mỗi ngày một ký hiệu. "other" là buổi đã qua mà không hoàn thành hoặc chưa đủ dữ liệu. */
export type DayState = 'done' | 'planned' | 'other' | 'none';
export interface WeekDay {
  date: string;
  state: DayState;
}

const DAY = 86400000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Bảy ngày từ thứ hai đến chủ nhật của tuần chứa `today` (yyyy-mm-dd). */
export function weekOf(today: string): string[] {
  const at = Date.parse(`${today}T00:00:00Z`);
  const monday = at - ((new Date(at).getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: 7 }, (_, i) => iso(monday + i * DAY));
}

/** Các ngày của tháng chứa `date`, xếp từ thứ hai; ô ngoài tháng là null. */
export function monthOf(date: string): (string | null)[] {
  const [y, m] = date.split('-').map(Number);
  const first = Date.UTC(y, m - 1, 1);
  const cells: (string | null)[] = Array.from({ length: (new Date(first).getUTCDay() + 6) % 7 }, () => null);
  for (let t = first; new Date(t).getUTCMonth() === m - 1; t += DAY) cells.push(iso(t));
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** Tuần hoặc tháng liền trước (-1), liền sau (1). Tháng trả về ngày đầu tháng. */
export function shiftPeriod(date: string, by: -1 | 1, unit: 'week' | 'month'): string {
  if (unit === 'week') return iso(Date.parse(`${date}T00:00:00Z`) + by * 7 * DAY);
  const [y, m] = date.split('-').map(Number);
  return iso(Date.UTC(y, m - 1 + by, 1));
}

const PLANNED: SlotStatus[] = ['upcoming', 'due_today', 'running'];
const OFF: SlotStatus[] = ['postponed', 'cancelled'];

/** Trạng thái của một ngày từ các buổi trong ngày đó. */
export function dayState(onDay: Pick<ScheduleItem, 'status'>[]): DayState {
  const on = onDay.filter((x) => !OFF.includes(x.status));
  return !on.length
    ? 'none'
    : on.every((x) => x.status === 'completed')
      ? 'done'
      : on.some((x) => PLANNED.includes(x.status))
        ? 'planned'
        : 'other';
}

/** Trạng thái lấy nguyên từ lịch (scheduleItems), không tự suy ra "bỏ lỡ". Nhiều vết: còn buổi chưa làm thì chưa đánh dấu xong. */
export function weekDays(items: Pick<ScheduleItem, 'date' | 'status'>[], today: string): WeekDay[] {
  return weekOf(today).map((date) => ({ date, state: dayState(items.filter((x) => x.date === date)) }));
}
