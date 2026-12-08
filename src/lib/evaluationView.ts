/**
 * 08/12/2026 (chỉnh UI ba nhóm, "Xem đánh giá"): cách đọc một phiếu đánh giá đã hoàn tất. Hàm thuần, chạy được bằng node.
 * - Thang của phiếu: revPWAT (có tổng khi đủ 8 tiêu chí), mẫu của khoa (không tính tổng, không tự suy nhãn nặng nhẹ), hoặc danh mục cũ.
 * - Biểu đồ điểm chỉ nối các phiếu cùng thang có tổng; không nối điểm của các mẫu khác nhau.
 * - Thời điểm hiển thị theo lượt khám của phiếu (mã lượt, ngày, giờ) khi có; phiếu cũ không có lượt thì theo ngày.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import type { AppData, Evaluation } from './types.ts';
// @ts-ignore TS5097
import { visitTime } from './visits.ts';

export type EvaluationScale = 'pwat' | 'dept' | 'legacy';

export function scaleOf(e: Pick<Evaluation, 'labels' | 'custom'>): EvaluationScale {
  if (e.custom) return 'dept';
  if (e.labels?.pwat) return 'pwat';
  return 'legacy';
}

/** Tên thang hoặc mẫu, ghi rõ trên phiếu và biểu đồ. */
export function scaleName(e: Pick<Evaluation, 'labels' | 'custom'>): string {
  const k = scaleOf(e);
  return k === 'dept' ? e.custom!.templateName : k === 'pwat' ? 'revPWAT' : 'Danh mục cũ';
}

/** Tổng điểm nếu mẫu có tính điểm và phiếu đủ tiêu chí; còn lại null (không quy thành 0). */
export function totalOf(e: Pick<Evaluation, 'labels' | 'custom'>): number | null {
  return scaleOf(e) === 'pwat' ? e.labels!.pwat!.totalScore ?? null : null;
}

/** Một dòng tóm tắt: "revPWAT 8/32", "revPWAT · chưa đủ tiêu chí", tên mẫu của khoa, hoặc "Danh mục cũ". */
export function evaluationHeadline(e: Pick<Evaluation, 'labels' | 'custom'>): string {
  const k = scaleOf(e);
  if (k === 'pwat') { const t = totalOf(e); return t !== null ? `revPWAT ${t}/32` : 'revPWAT · chưa đủ tiêu chí'; }
  return scaleName(e);
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Thời điểm của phiếu theo lượt khám: "LK04 · 08/12 · 15:00"; không có lượt thì "08/12/2026". */
export function evaluationWhen(d: Pick<AppData, 'visits'>, e: Pick<Evaluation, 'visitId' | 'date'>): string {
  const v = e.visitId ? (d.visits ?? []).find((x) => x.id === e.visitId) : undefined;
  if (v) return `${v.code} · ${ddmm(e.date)} · ${visitTime(v.startedAt)}`;
  return ddmmyyyy(e.date);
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
