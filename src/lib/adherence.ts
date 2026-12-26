import type { DeviceSession } from './types';

// Giống localDay trong course.ts: ngày theo giờ Việt Nam (UTC+7). Tệp này chạy bằng node trong kiểm thử nên không import giá trị.
const dayOf = (iso: string) => new Date(new Date(iso).getTime() + 420 * 60000).toISOString().slice(0, 10);

// Đã bỏ todayStatus và metStreak (chuỗi ngày liên tiếp, mẫu myAir): điều trị plasma theo đợt có ngày nghỉ
// theo lịch, nên chuỗi bị gãy dù bệnh nhân làm đúng y lệnh. Thay bằng courseProgress/courseStatus trong course.ts.

/** Trạng thái một ngày trên lịch tháng (mẫu Nerivio, nhưng tách "chưa đồng bộ" khỏi "không dùng"). */
export type DayKind = 'met' | 'partial' | 'none' | 'over' | 'unsynced' | 'today' | 'rest' | 'planned' | 'outside';
export interface DayCell { date: string; count: number; kind: DayKind }

/**
 * Các ô của một tháng (yyyy-mm), bắt đầu từ thứ Hai; ô đệm của tháng trước/sau có date rỗng.
 * - outside: ngoài thời gian liệu trình hoặc trong tương lai.
 * - today: hôm nay chưa đủ (ngày chưa kết thúc, không tính là thiếu).
 * - unsynced: ngày đã qua nhưng thiết bị chưa gửi dữ liệu (đặc tả 7.2).
 * - planned: ngày có buổi theo lịch trong tương lai.
 * - rest: ngày nghỉ theo lịch của đợt (khi có `scheduled`); có phiên vào ngày nghỉ thì là over.
 */
export function monthCells(month: string, sessions: DeviceSession[], target: number | null | undefined, lastSyncDay: string | null, planStart: string | null, planEnd: string | null, today: string, scheduled?: (date: string) => boolean): DayCell[] {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const done = sessions.filter((s) => s.status === 'completed');
  const cells: DayCell[] = Array.from({ length: lead }, () => ({ date: '', count: 0, kind: 'outside' as const }));
  for (let d = 1; d <= daysIn; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const count = done.filter((s) => dayOf(s.start) === date).length;
    let kind: DayKind;
    if (date > today && scheduled && (!planStart || date >= planStart) && (!planEnd || date <= planEnd)) kind = scheduled(date) ? 'planned' : 'rest';
    else if (date > today || (planStart && date < planStart) || (planEnd && date > planEnd)) kind = count > 0 ? 'partial' : 'outside';
    else if (scheduled && !scheduled(date)) kind = count > 0 ? 'over' : 'rest';
    else if (target != null && target > 0 && count > target) kind = 'over';
    else if (target != null && target > 0 && count === target) kind = 'met';
    else if (date === today) kind = 'today';
    else if (count === 0 && (lastSyncDay === null || date > lastSyncDay)) kind = 'unsynced';
    else if (count === 0) kind = 'none';
    else kind = target == null ? 'met' : 'partial';
    cells.push({ date, count, kind });
  }
  while (cells.length % 7) cells.push({ date: '', count: 0, kind: 'outside' });
  return cells;
}
