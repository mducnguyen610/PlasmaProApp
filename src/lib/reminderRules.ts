/**
 * Mốc nhắc của bệnh nhân, tính riêng theo từng vết thương. Tệp này không dùng react-native để kiểm thử được bằng node;
 * phần đặt thông báo trên điện thoại ở reminders.ts.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node; Metro và tsc vẫn phân giải đúng tệp.
import { followUpDates } from './course.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node; Metro và tsc vẫn phân giải đúng tệp.
import { fmtDate } from './format.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node; Metro và tsc vẫn phân giải đúng tệp.
import { dayPast } from './patientDate.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node; Metro và tsc vẫn phân giải đúng tệp.
import { activeVersionOf } from './planVersion.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node; Metro và tsc vẫn phân giải đúng tệp.
import { parseEveryDays } from './reviewCycle.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node; Metro và tsc vẫn phân giải đúng tệp.
import { woundShortName } from './woundLocation.ts';
import type { AppData } from './types';

export interface Reminder {
  id: string;
  woundId: string;
  date: string;
  kind: 'photo' | 'review' | 'retake' | 'plan' | 'followup';
  title: string;
  body: string;
  shortBody?: string;
  /** Nơi và chi tiết, mỗi thứ một dòng trong khối đầu màn. */
  place?: string;
  detail?: string;
  /** Tiêu đề trong ứng dụng. Giữ riêng với nội dung thông báo trên màn hình khóa. */
  homeTitle?: string;
}

const addDays = (iso: string, n: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

/** Nhắc lịch chụp ảnh / tái đánh giá cho một bệnh nhân (đặc tả mục 8, giai đoạn 2). */
export function computeReminders(data: AppData, patientId: string, today: string): Reminder[] {
  const out: Reminder[] = [];
  // 26/12/2026: mỗi vết một phác đồ riêng. Trước đây lấy một phác đồ rồi áp chu kỳ của nó cho mọi vết.
  const mine = data.wounds.filter((w) => w.patientId === patientId);
  const courses = mine.flatMap((w) => { const plan = activeVersionOf(data.plans, patientId, w.id); return plan ? [{ w, plan }] : []; });
  const wounds = mine.filter((w) => w.status === 'active' || w.status === 'awaiting_closure');
  // Sau khi liền: hẹn chụp ảnh kiểm tra ở các mốc theo dõi (FDA 2006: ít nhất 3 tháng; mốc cụ thể chờ bác sĩ chọn).
  for (const w of mine.filter((x) => x.status === 'follow_up' && x.followUpFrom)) {
    for (const m of followUpDates(w.followUpFrom!).filter((x) => x.date >= today)) {
      out.push({ id: `fu-${w.id}-${m.days}`, woundId: w.id, date: m.date, kind: 'followup',
        homeTitle: `Tái khám sau khi liền · ${woundShortName(w)}`,
        title: 'Tái khám sau khi liền', place: w.location, detail: `${m.days} ngày sau khi vết thương liền.`,
        body: `${w.location}, ${m.days} ngày sau khi liền. Bác sĩ kiểm tra xem vết thương có mở lại không.` });
    }
  }

  for (const w of wounds) {
    const imgs = data.images.filter((i) => i.woundId === w.id && i.capture?.sourceDateKnown !== false).sort((a, b) => b.captureDate.localeCompare(a.captureDate));
    const plan = courses.find((c) => c.w.id === w.id)?.plan;
    const every = plan ? parseEveryDays(plan.reviewSchedule) : null;
    if (every) {
      const base = imgs[0]?.captureDate ?? w.startDate;
      const last = imgs[0] ? `Ảnh gần nhất: ${dayPast(base, today)}.` : 'Chưa có ảnh nào.';
      let due = addDays(base, every);
      if (due < today) due = today;
      out.push({ id: `photo-${w.id}`, woundId: w.id, date: due, kind: 'photo',
        homeTitle: `Tái khám để chụp ảnh · ${woundShortName(w)}`,
        place: w.location, detail: last, shortBody: `${w.location}. ${last}`, title: 'Tái khám để chụp ảnh', body: `${w.location}. ${imgs[0] ? `Ảnh gần nhất: ${fmtDate(base)}. ` : ''}Hãy gọi bác sĩ để hẹn giờ khám.` });
    }
    for (const im of imgs.filter((i) => i.retakeRequested)) {
      out.push({ id: `retake-${im.id}`, woundId: w.id, date: today, kind: 'retake', title: 'Tái khám để chụp lại ảnh', body: `${w.location}: ${im.retakeRequested!}` });
    }
    const ev = data.evaluations
      .filter((e) => e.woundId === w.id && e.visibleToPatient && e.nextReview)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (ev?.nextReview && ev.nextReview >= today) {
      out.push({ id: `review-${ev.id}`, woundId: w.id, date: ev.nextReview, kind: 'review',
        homeTitle: `Tái khám · ${woundShortName(w)}`,
        place: w.location, shortBody: w.location, title: 'Tái khám', body: `${w.location}, ngày ${fmtDate(ev.nextReview)}. Hãy gọi bác sĩ để hẹn giờ khám.` });
    }
  }
  // Một phác đồ thì không cần nêu vết; nhiều phác đồ thì nêu để biết ngày nào của vết nào.
  const several = courses.length > 1;
  for (const { w, plan } of courses.filter((c) => c.plan.endDate >= today)) {
    out.push({ id: `plan-${plan.id}`, woundId: w.id, date: plan.endDate, kind: 'plan',
      ...(several ? { homeTitle: `Tái khám để xem lại phác đồ · ${woundShortName(w)}`, place: w.location } : {}),
      detail: 'Ngày dự kiến kết thúc phác đồ.', shortBody: `${several ? `${w.location}. ` : ''}Ngày dự kiến kết thúc phác đồ.`, title: 'Tái khám để xem lại phác đồ',
      body: `${several ? `${w.location}. ` : ''}Phác đồ dự kiến kết thúc ngày ${fmtDate(plan.endDate)}. Hãy gọi bác sĩ để hẹn giờ khám.` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
