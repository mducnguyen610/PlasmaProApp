import type { AppData, WoundImage } from './types';
// @ts-ignore TS5097: dùng chung với bài kiểm thử node
import { dayDiff, localDay, VN_OFFSET_MIN } from './course.ts';
// @ts-ignore TS5097: dùng chung với bài kiểm thử node
import { fmtDate, fmtDateTime } from './format.ts';

export const periods = ['Vừa thực hiện', '3 ngày qua', '7 ngày qua', 'Gần đây'] as const;
export type Period = typeof periods[number];

// Mốc chỉ có ngày được hiểu là đầu ngày tại Việt Nam, không phụ thuộc múi giờ máy.
export function activityTime(value?: string | null) {
  if (!value) return 0;
  const ms = Date.parse(value.length === 10 ? value + 'T00:00:00+07:00' : value);
  return Number.isFinite(ms) ? ms : 0;
}

export function periodOf(at: number, today: string): Period {
  if (!at) return periods[3];
  const days = dayDiff(localDay(at), today);
  return periods[days <= 0 ? 0 : days <= 3 ? 1 : days <= 7 ? 2 : 3];
}

// Không suy ra giờ từ ngày đã chuẩn hóa thành 00:00 để sắp xếp.
export type ActivityStamp = { time: number; hasTime: boolean };
export function activityStamp(value: string): ActivityStamp {
  return { time: activityTime(value), hasTime: /[T ]\d{2}:\d{2}/.test(value) };
}

// Thẻ hồ sơ luôn có cả hai ngày, kể cả trong nhóm Hôm nay. Chỉ hiện giờ đã ghi.
export function patientCardDate(stamp?: ActivityStamp) {
  if (!stamp?.time) return 'Chưa rõ';
  return stamp.hasTime ? fmtDateTime(new Date(stamp.time).toISOString()) : fmtDate(localDay(stamp.time));
}

export function activityLabel({ time, hasTime }: ActivityStamp, today: string) {
  if (!time) return { text: '', full: '' };
  const day = localDay(time);
  const full = fmtDate(day);
  const age = dayDiff(day, today);
  if (age === 0) {
    const text = hasTime ? new Date(time + VN_OFFSET_MIN * 60000).toISOString().slice(11, 16) : '';
    return { text, full: text ? text + ' ' + full : full };
  }
  return { text: age > 0 && age <= 7 ? full.slice(0, 5) : full, full };
}

// Trong hồ sơ không có tiêu đề nhóm thời gian. Luôn giữ ngày và chỉ ghép
// giờ khi mốc gốc thực sự có giờ của chính ngày đó.
export function recordDay(value: string, today: string) {
  const stamp = activityStamp(value);
  if (!stamp.time) return 'Chưa rõ ngày';
  return localDay(stamp.time) === today ? 'Hôm nay' : activityLabel(stamp, today).text;
}

export function recordTime(value?: string | null) {
  if (!value) return '';
  const stamp = activityStamp(value);
  return stamp.time && stamp.hasTime ? activityLabel(stamp, localDay(stamp.time)).text : '';
}

// Hai bộ liền nhau có thể được chụp cùng phút. Chỉ hiện giây khi cần phân biệt.
export function captureTimeAt(rows: readonly { at?: string; inferred: boolean }[], i: number) {
  const row = rows[i];
  const label = row?.inferred ? '' : recordTime(row?.at);
  if (!label || !row.at) return '';
  const time = activityTime(row.at);
  const sameMinute = [rows[i - 1], rows[i + 1]].some(other => other?.at && !other.inferred &&
    Math.floor(activityTime(other.at) / 60000) === Math.floor(time / 60000));
  return sameMinute ? label + ':' + String(new Date(time).getUTCSeconds()).padStart(2, '0') : label;
}

export function recordMoment(value: string, today: string, at = value) {
  const time = recordTime(at);
  const sameDay = time && activityTime(value) && localDay(activityTime(value)) === localDay(activityTime(at));
  return [recordDay(value, today), sameDay ? time : ''].filter(Boolean).join(' · ');
}

export function visitMoment(v: { date: string; at?: string; inferred: boolean }, today: string) {
  return recordMoment(v.date, today, v.inferred ? '' : v.at ?? '');
}

// Đầu vào đã lọc, xếp mới nhất trước. Giữ nguyên thứ tự phụ của từng màn.
export function byPeriod<T>(rows: T[], at: (item: T) => number, today: string) {
  const groups = new Map<Period, T[]>();
  for (const row of rows) {
    const key = periodOf(at(row), today);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return Array.from(groups, ([label, items]) => ({ label, items }));
}

export function photoTime(im: WoundImage) {
  if (im.capture?.sourceDateKnown === false) return activityTime(im.uploadDate);
  return activityTime(im.capture?.capturedAt) || activityTime(im.captureDate) || activityTime(im.capturedAt);
}

// Chỉ tính dữ liệu đã ghi. Mở xem và lịch hẹn trong tương lai không làm thay đổi thứ tự.
export function patientActivity(d: AppData, doctorId: string) {
  const latest = new Map<string, ActivityStamp>();
  const add = (id: string, ...dates: (string | null | undefined)[]) => {
    for (const value of dates) {
      if (!value) continue;
      const stamp = activityStamp(value);
      const prev = latest.get(id);
      if (stamp.time && (!prev || stamp.time > prev.time || (stamp.time === prev.time && stamp.hasTime))) latest.set(id, stamp);
    }
  };
  for (const p of d.patients) add(p.id, p.createdAt, p.consentDate);
  for (const w of d.wounds) add(w.patientId, w.startDate, w.updatedAt, w.cause?.at);
  for (const e of d.patientEdits ?? []) add(e.patientId, e.at);
  for (const b of d.demoBarcodeLinks ?? []) add(b.patientId, b.at);
  for (const b of d.barcodeLinks ?? []) for (const h of b.history) add(b.patientId, h.at);
  for (const v of d.visits ?? []) add(v.patientId, v.startedAt);
  for (const im of d.images) {
    if (im.source !== 'patient') add(im.patientId, im.uploadDate, im.captureDate, im.capturedAt, im.capture?.capturedAt);
    add(im.patientId, im.label?.updatedAt, im.label?.confirmedAt, im.verification?.at);
    for (const h of im.history ?? []) add(im.patientId, h.at);
  }
  for (const s of d.captureSets ?? []) add(s.patientId, s.updatedAt, s.createdAt);
  const owner = new Map(d.wounds.map(w => [w.id, w.patientId]));
  for (const e of d.evaluations) {
    const id = owner.get(e.woundId);
    if (id && (!e.patientId || e.patientId === id)) add(id, e.updatedAt, e.evaluatedAt, e.createdAt, e.date);
  }
  for (const p of d.plans) add(p.patientId, p.editedAt);
  for (const drafts of [d.evaluationDrafts, d.planDrafts]) {
    for (const a of drafts ?? []) if (a.doctorId === doctorId) add(a.patientId, a.updatedAt);
  }
  return latest;
}
