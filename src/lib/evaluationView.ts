/**
 * 08/12/2026 (chỉnh UI ba nhóm, "Xem đánh giá"): cách đọc một phiếu đánh giá đã hoàn tất. Hàm thuần, chạy được bằng node.
 * - Thang của phiếu: revPWAT (có tổng khi đủ 8 tiêu chí), mẫu của khoa (không tính tổng, không tự suy nhãn nặng nhẹ), hoặc danh mục cũ.
 * - Thời điểm hiển thị theo lượt khám của phiếu (mã lượt, ngày, giờ) khi có; phiếu cũ không có lượt thì theo ngày.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import type { AppData, Evaluation } from './types.ts';
// @ts-ignore TS5097
import { recordMoment } from './activityGroups.ts';
// @ts-ignore TS5097
import { localDay } from './course.ts';
// @ts-ignore TS5097
import { catalogAt } from './criteriaCatalog.ts';
// @ts-ignore TS5097
import { EXUDATE_LEVELS, INFECTION_SIGNS, labelOf, PROGRESS_LEVELS } from './clinicalCatalog.ts';

export type EvaluationScale = 'pwat' | 'dept' | 'criteria' | 'legacy';

export function scaleOf(e: Pick<Evaluation, 'labels' | 'custom' | 'criteria'>): EvaluationScale {
  if (e.criteria) return 'criteria';
  if (e.custom) return 'dept';
  if (e.labels?.pwat) return 'pwat';
  return 'legacy';
}

/** Tên thang hoặc mẫu, ghi rõ trên phiếu và biểu đồ. */
export function scaleName(e: Pick<Evaluation, 'labels' | 'custom' | 'criteria'>, data?: Pick<AppData, 'criteriaCatalogs'>): string {
  const k = scaleOf(e);
  if (e.criteria) {
    const label = data && catalogAt(data, e.criteria.catalogVersion)?.label;
    return label ? `Bộ tiêu chí ${label}` : `Danh mục chung (phiên bản ${e.criteria.catalogVersion})`;
  }
  return k === 'dept' ? e.custom!.templateName : k === 'pwat' ? 'revPWAT' : 'Danh mục cũ';
}

/** Tổng điểm nếu mẫu có tính điểm và phiếu đủ tiêu chí; còn lại null (không quy thành 0). */
export function totalOf(e: Pick<Evaluation, 'labels' | 'custom' | 'criteria'>): number | null {
  return scaleOf(e) === 'pwat' ? e.labels!.pwat!.totalScore ?? null : null;
}

/** Một dòng tóm tắt: "revPWAT 8/32", "revPWAT · chưa đủ tiêu chí", tên mẫu của khoa, hoặc "Danh mục cũ". */
export function evaluationHeadline(e: Pick<Evaluation, 'labels' | 'custom' | 'criteria'>, data?: Pick<AppData, 'criteriaCatalogs'>): string {
  const k = scaleOf(e);
  if (k === 'pwat') { const t = totalOf(e); return t !== null ? `revPWAT ${t}/32` : 'revPWAT · chưa đủ tiêu chí'; }
  return scaleName(e, data);
}

type EvaluationTime = Pick<Evaluation, 'date' | 'visitId' | 'evaluatedAt'> & Partial<Pick<Evaluation, 'patientId'>>;

/** Khi có lượt, ngày và giờ phải cùng lấy từ thời điểm bắt đầu khám. */
export function evaluationWhen(d: Pick<AppData, 'visits'>, e: EvaluationTime, today = localDay()): string {
  const v = e.visitId ? d.visits?.find(x => x.id === e.visitId && (!e.patientId || x.patientId === e.patientId)) : undefined;
  return recordMoment(e.evaluatedAt || v?.startedAt || e.date, today);
}

/** Phiếu đã hoàn tất của một vết, mới trước (theo thời điểm đánh giá, rồi ngày). */
export function evaluationsOf(d: Pick<AppData, 'evaluations'>, woundId: string): Evaluation[] {
  return d.evaluations.filter((e) => e.woundId === woundId)
    .sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date) || d.evaluations.indexOf(b) - d.evaluations.indexOf(a));
}

export function latestEvaluation(d: Pick<AppData, 'evaluations'>, woundId: string): Evaluation | undefined {
  return evaluationsOf(d, woundId)[0];
}

/**
 * Chuỗi điểm cho biểu đồ diễn biến: chỉ phiếu cùng thang với phiếu gần nhất có tính điểm (hiện chỉ revPWAT), cũ trước.
 * Phiếu chưa đủ tiêu chí giữ mốc nhưng không có điểm (ngắt đường). Phiếu mẫu khác không vào chuỗi.
 */
export function scoreSeries(list: Evaluation[]): { scale: 'pwat' | null; points: { e: Evaluation; total: number | null }[] } {
  const scored = list.filter((e) => scaleOf(e) === 'pwat');
  if (!scored.length) return { scale: null, points: [] };
  return { scale: 'pwat', points: [...scored].reverse().map((e) => ({ e, total: totalOf(e) })) };
}

/**
 * 09/12/2026 (tab Đánh giá của hồ sơ vết): nhãn lâm sàng ngắn của một phiếu, theo thứ tự diễn tiến, dịch tiết, dấu hiệu nghi nhiễm trùng.
 * Bỏ giá trị "Không có", "Không ghi nhận", "Chưa đánh giá" (không phải dấu hiệu). Phiếu mẫu của khoa và danh mục cũ: không có nhãn.
 */
export function clinicalTags(e: Pick<Evaluation, 'labels'> & { criteria?: Evaluation['criteria'] }): string[] {
  // 14/12/2026: phiếu theo danh mục chung: tiến triển, lượng dịch tiết, dấu hiệu nghi nhiễm trùng, đọc theo tên đã lưu cùng phiếu.
  if (e.criteria) {
    const r = (id: string) => e.criteria!.results.find((x) => x.criterionId === id && x.status === 'assessed');
    const out: string[] = [];
    const pr = r('course-progress');
    if (typeof pr?.value === 'string' && pr.value !== 'insufficient') out.push(({ improving: 'Cải thiện', little_change: 'Ổn định', deteriorating: 'Xấu đi', healed: 'Đã liền' } as Record<string, string>)[pr.value] ?? pr.value);
    const ex = r('exu-amount');
    if (typeof ex?.value === 'string') out.push(`Dịch tiết ${(({ low: 'ít', medium: 'vừa', high: 'nhiều' } as Record<string, string>)[ex.value] ?? ex.value)}`);
    const inf = r('sym-infection');
    if (Array.isArray(inf?.value)) out.push(...inf.value.map((c) => ({ purulent: 'Chảy mủ', spreading: 'Đỏ lan rộng', fever: 'Sốt', friable: 'Mô hạt dễ chảy máu', breakdown: 'Vết rộng ra',
      erythema: 'Đỏ da', warmth: 'Nóng', edema: 'Sưng', pain_up: 'Đau tăng', odor: 'Mùi hôi', erythema_2cm: 'Đỏ lan trên 2 cm' } as Record<string, string>)[c] ?? c));
    return out;
  }
  const l = e.labels;
  if (!l) return [];
  const out: string[] = [];
  if (l.progress && l.progress !== 'insufficient') out.push(labelOf(PROGRESS_LEVELS, l.progress));
  if (l.exudate && l.exudate !== 'none' && l.exudate !== 'not_assessed') out.push(`Dịch tiết ${labelOf(EXUDATE_LEVELS, l.exudate).toLowerCase()}`);
  for (const c of l.infection ?? []) if (c !== 'none_observed' && c !== 'not_assessed') out.push(labelOf(INFECTION_SIGNS, c));
  return out;
}

/** Tối đa n nhãn, phần còn lại thành "+N". */
export function tagsShown(tags: string[], n = 2): { shown: string[]; more: number } {
  return { shown: tags.slice(0, n), more: Math.max(0, tags.length - n) };
}

const PROGRESS_TEXT: Record<string, string> = { improving: 'Cải thiện', little_change: 'Ổn định', deteriorating: 'Xấu đi', healed: 'Đã liền', insufficient: 'Chưa đủ dữ liệu' };
const TREND_TEXT: Record<Evaluation['trend'], string> = { improving: 'Cải thiện', stable: 'Ổn định', worsening: 'Xấu đi', insufficient: 'Chưa đủ dữ liệu' };
/** Diễn biến do bác sĩ chọn trên phiếu tiêu chí, đúng chữ của lựa chọn. */
export function trendText(e: Pick<Evaluation, 'criteria' | 'trend'>): string {
  const v = e.criteria?.results.find(r => r.criterionId === 'course-progress')?.value;
  return (typeof v === 'string' ? PROGRESS_TEXT[v] : undefined) ?? TREND_TEXT[e.trend];
}
