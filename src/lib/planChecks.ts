/**
 * 26/12/2026 (người dùng chốt): sáu câu trước khi kê chỉ phải trả lời lại khi đổi liều hoặc tần suất. Hàm thuần.
 *
 * - Hỏi lại: mức năng lượng, chế độ, thời gian mỗi lần, số lần mỗi buổi, giãn cách, kiểu lịch, và ngày của lịch (làm đổi số buổi).
 * - Không hỏi lại: khung giờ, ghi chú, tên, nhắc chụp ảnh, mốc xem lại, hệ số gợi ý thời gian, ngày bắt đầu áp dụng.
 * Phiên bản không hỏi lại ghi checksFrom (phiên bản đã trả lời), không chép câu trả lời, để không đọc nhầm là vừa trả lời.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { phasesOf } from './course.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { planQuestions, problemsOf, type Answers } from './clinicalQuestions.ts';
import type { TreatmentPlan, Wound } from './types';

export type PlanDose = Pick<TreatmentPlan, 'doseLevel' | 'treatmentMode' | 'durationSec' | 'sessionsPerDay' | 'minIntervalMin' | 'phases' | 'startDate' | 'endDate'>;

const doseKey = (p: PlanDose) => JSON.stringify([
  p.doseLevel ?? null, p.treatmentMode || null, p.durationSec ?? null, p.sessionsPerDay ?? 1, p.minIntervalMin ?? null, p.startDate, p.endDate,
  phasesOf(p as TreatmentPlan).map((x) => [x.from, x.to, x.pattern, x.pattern === 'daily' ? 1 : x.n]),
]);
export const sameDose = (a: PlanDose, b: PlanDose) => doseKey(a) === doseKey(b);

/** Câu trả lời đang có hiệu lực của một phiên bản và phiên bản đã trả lời. */
export function effectiveChecks(plan: Pick<TreatmentPlan, 'protocolId' | 'version' | 'checks' | 'checksFrom'> | undefined, plans: TreatmentPlan[]): { version: number; checks: Answers } | null {
  if (!plan) return null;
  if (plan.checksFrom === undefined) return plan.checks ? { version: plan.version, checks: plan.checks } : null;
  const source = plan.protocolId ? plans.find((x) => x.protocolId === plan.protocolId && x.version === plan.checksFrom) : undefined;
  return source?.checks ? { version: source.version, checks: source.checks } : null;
}

/** Bản gần nhất của phác đồ, để so liều. */
const lastVersion = (plans: TreatmentPlan[], protocolId: string) =>
  plans.filter((x) => x.protocolId === protocolId && x.status !== 'draft').sort((a, b) => b.version - a.version)[0];

/**
 * Câu trả lời cũ còn dùng được cho phiên bản sắp lưu không. null: phải trả lời lại.
 * Phác đồ mới, liều hoặc lịch khác bản gần nhất, hoặc bản gần nhất thiếu câu trả lời thì phải trả lời lại.
 */
export function reusableChecks(next: PlanDose, plans: TreatmentPlan[], protocolId: string | undefined, wound: Pick<Wound, 'locationCode'> | undefined, today: string): { version: number; checks: Answers } | null {
  const last = protocolId ? lastVersion(plans, protocolId) : undefined;
  if (!last || !sameDose(last, next)) return null;
  const found = effectiveChecks(last, plans);
  return found && !Object.keys(problemsOf(planQuestions(wound), found.checks, today)).length ? found : null;
}
