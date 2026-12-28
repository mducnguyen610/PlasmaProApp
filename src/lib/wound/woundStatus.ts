/**
 * Giai đoạn B, CN1 (H6, H7; XN-12): trạng thái hiển thị của vết thương và trạng thái chung của bệnh nhân. Hàm thuần.
 *
 * - Đã kết thúc: vết đã lành (đang theo dõi sau điều trị) hoặc đã kết thúc theo dõi.
 * - Đang điều trị: có phác đồ Đang áp dụng hoặc Tạm dừng (gồm tạm dừng tự động khi ghi nhận khép lần 1).
 * - Cần tái khám: bác sĩ đặt thủ công (Wound.revisitAt), hoặc vết từng có phác đồ, phác đồ đã kết thúc hoặc hết hạn mà vết chưa lành
 *   (người dùng chốt 24/11/2026). Hết khi có lần khám mới, tính từ lúc đặt dấu hoặc lúc phác đồ kết thúc (người dùng chốt 26/12/2026).
 * - Đã tái khám: phác đồ đã kết thúc hoặc hết hạn, vết chưa lành, đã có lần khám sau đó.
 * - Chưa điều trị: chưa từng có phác đồ (bản nháp không tính).
 * Trạng thái quy trình liền thương (WoundStatus) giữ nguyên, chỉ dùng để suy ra; không đổi quy tắc 2 lần khám cách 14 ngày.
 */
import { planEndTime } from '../plan/planLifecycle.ts';
import type { AppData, TreatmentPlan, Wound } from '../types.ts';

export type CareStatus = 'not_treated' | 'treating' | 'revisit' | 'examined' | 'ended';

export const CARE_STATUS: Record<CareStatus, { label: string; tone: 'gray' | 'blue' | 'amber' | 'green' }> = {
  treating: { label: 'Đang điều trị', tone: 'blue' },
  revisit: { label: 'Cần tái khám', tone: 'amber' },
  not_treated: { label: 'Chưa điều trị', tone: 'gray' },
  examined: { label: 'Đã tái khám', tone: 'blue' },
  ended: { label: 'Đã kết thúc', tone: 'green' },
};

/** Thứ tự ưu tiên cho trạng thái chung (H7): đang điều trị > cần tái khám > chưa điều trị > đã tái khám > đã kết thúc. */
export const CARE_PRIORITY: CareStatus[] = ['treating', 'revisit', 'not_treated', 'examined', 'ended'];

type CarePlan = Pick<TreatmentPlan, 'woundId' | 'status'> &
  Partial<Pick<TreatmentPlan, 'statusLog' | 'endedAt' | 'endDate' | 'supersededBy'>>;
type ExamData = Pick<AppData, 'evaluations' | 'captureSets'>;
/** Mã vết → lúc khám gần nhất (mili giây). */
export type LastExams = ReadonlyMap<string, number>;

let cached: { evaluations: ExamData['evaluations']; captureSets: ExamData['captureSets']; exams: LastExams } | null =
  null;
/**
 * Lần khám gần nhất của từng vết. Chỉ tính lần đã lưu phiếu: bộ ảnh thiếu phiếu và phiếu nháp không tính.
 * Lấy giờ chụp của bộ ảnh, không lấy giờ lưu phiếu: ghi phiếu cho ảnh chụp trước lúc đặt dấu thì chưa phải khám lại.
 * Phiếu cũ chỉ có ngày thì lấy đầu ngày.
 */
export function lastExams({ evaluations, captureSets }: ExamData): LastExams {
  if (cached && cached.evaluations === evaluations && cached.captureSets === captureSets) return cached.exams;
  const sets = captureSets ?? [];
  const byId = new Map(sets.map((s) => [s.id, s]));
  const byForm = new Map(sets.flatMap((s) => (s.assessmentId ? [[s.assessmentId, s] as const] : [])));
  const exams = new Map<string, number>();
  for (const e of evaluations) {
    const set = byForm.get(e.id) ?? byId.get(e.criteria?.captureSetId ?? '');
    const at = Date.parse(
      set
        ? (set.capturedAt ?? set.createdAt)
        : (e.evaluatedAt ?? (e.date.length === 10 ? `${e.date}T00:00:00+07:00` : e.date)),
    );
    if (Number.isFinite(at) && at > (exams.get(e.woundId) ?? -Infinity)) exams.set(e.woundId, at);
  }
  cached = { evaluations, captureSets, exams };
  return exams;
}

/** Dấu bác sĩ đặt còn hiệu lực không. Lần khám sau lúc đặt làm dấu hết hiệu lực; mốc đặt vẫn nằm trong hồ sơ. */
export const revisitFlagged = (w: Pick<Wound, 'id' | 'revisitAt'>, exams: LastExams): boolean =>
  !!w.revisitAt && !((exams.get(w.id) ?? -Infinity) > Date.parse(w.revisitAt));

/**
 * Lúc phác đồ thôi hiệu lực: lúc bác sĩ kết thúc hoặc cuối ngày kết thúc dự kiến, lấy mốc sớm hơn.
 * Phác đồ đã hết hạn, đã khám lại rồi bác sĩ mới bấm kết thúc thì không quay về "Cần tái khám".
 */
function planEndedAt(p: CarePlan): number {
  const times = [planEndTime(p) ?? '', `${p.endDate}T23:59:59+07:00`].map((x) => Date.parse(x)).filter(Number.isFinite);
  return Math.min(...times);
}

export function woundCareStatus(
  w: Pick<Wound, 'id' | 'status' | 'revisitAt'>,
  plans: CarePlan[],
  exams: LastExams,
): CareStatus {
  if (w.status === 'follow_up' || w.status === 'closed') return 'ended';
  const mine = plans.filter((p) => p.woundId === w.id);
  if (mine.some((p) => p.status === 'active' || p.status === 'paused')) return 'treating';
  if (revisitFlagged(w, exams)) return 'revisit';
  // Phiên bản bị thay không phải là phác đồ kết thúc.
  const ended = mine.filter((p) => p.status === 'ended' || p.status === 'expired');
  if (!ended.length) return 'not_treated';
  const own = ended.filter((p) => !p.supersededBy);
  return (exams.get(w.id) ?? -Infinity) > Math.max(...(own.length ? own : ended).map(planEndedAt))
    ? 'examined'
    : 'revisit';
}

/** Trạng thái chung của bệnh nhân theo thứ tự ưu tiên; chưa có vết thương thì Chưa điều trị. */
export function patientCareStatus(
  wounds: Pick<Wound, 'id' | 'status' | 'revisitAt'>[],
  plans: CarePlan[],
  exams: LastExams,
): CareStatus {
  if (wounds.length === 0) return 'not_treated';
  const all = new Set(wounds.map((w) => woundCareStatus(w, plans, exams)));
  return CARE_PRIORITY.find((s) => all.has(s)) ?? 'not_treated';
}

/** Ngày hẹn không bắt buộc. Trả lý do chưa lưu được. */
export const revisitDateBlocker = (date: string | undefined, today: string): string | null =>
  date && date < today ? 'Ngày hẹn phải từ hôm nay trở đi.' : null;

/**
 * Mốc cập nhật gần nhất của vết thương (H6: danh sách vết mới cập nhật trước): lớn nhất trong ngày bắt đầu, ngày chụp ảnh,
 * lần sửa phác đồ, phiên điều trị, các mốc liền thương và thời điểm bác sĩ đặt tái khám. So chuỗi ISO.
 */
export function woundUpdatedAt(
  w: Pick<Wound, 'id' | 'startDate' | 'closureCheck1' | 'followUpFrom' | 'revisitAt' | 'updatedAt'>,
  images: { woundId: string; uploadDate: string; captureDate: string }[],
  plans: { woundId?: string; editedAt: string }[],
  sessions: { woundId?: string; start: string }[],
): string {
  const dates = [
    w.startDate,
    w.closureCheck1,
    w.followUpFrom,
    w.revisitAt,
    w.updatedAt,
    ...images.filter((i) => i.woundId === w.id).flatMap((i) => [i.uploadDate, i.captureDate]),
    ...plans.filter((p) => p.woundId === w.id).map((p) => p.editedAt),
    ...sessions.filter((s) => s.woundId === w.id).map((s) => s.start),
  ].filter((x): x is string => !!x);
  return dates.sort().pop() ?? w.startDate;
}

/** Lý do chưa xóa được vết thương (H11). Vết đã có ảnh, phác đồ (kể cả nháp) hoặc phiên thì không xóa. */
export function woundDeleteBlocker(
  woundId: string,
  data: {
    images: { woundId: string }[];
    plans: { woundId?: string }[];
    sessions: { woundId?: string }[];
    evaluations?: { woundId: string }[];
  },
): string | null {
  const parts: string[] = [];
  const n = (xs: { woundId?: string }[]) => xs.filter((x) => x.woundId === woundId).length;
  if (n(data.images)) parts.push(`${n(data.images)} ảnh`);
  if (n(data.plans)) parts.push(`${n(data.plans)} phiên bản phác đồ`);
  if (n(data.sessions)) parts.push(`${n(data.sessions)} phiên điều trị`);
  if (data.evaluations && n(data.evaluations)) parts.push(`${n(data.evaluations)} đánh giá`);
  return parts.length ? `Vết thương đã có ${parts.join(', ')} nên không xóa được.` : null;
}
