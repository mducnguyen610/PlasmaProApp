/**
 * Bệnh nhân báo phác đồ không phải cho vết thương của mình. Chưa có câu trả lời của bác sĩ thì không xác nhận đã đọc,
 * không nạp máy và không bắt đầu được, kể cả với phiên bản mới của cùng phác đồ. Trạng thái phác đồ không đổi.
 * Máy chủ giữ cùng quy tắc ở server/src/care/service.ts. Máy đã nạp từ trước thì ứng dụng không dừng từ xa được.
 */
import type { SymptomReport, TreatmentPlan } from '../types.ts';

export type WrongWoundOutcome = NonNullable<SymptomReport['outcome']>;
type PlanRef = Pick<TreatmentPlan, 'id' | 'protocolId'>;

export const WRONG_WOUND_CONTENT = 'Phác đồ không đúng vết thương của tôi.';
export const WRONG_WOUND_WAITING = 'Bạn đã báo phác đồ này không đúng vết thương. Chờ bác sĩ trả lời, chưa điều trị.';
export const WRONG_WOUND_OUTCOME: Record<WrongWoundOutcome, string> = {
  plan_wrong: 'Bác sĩ trả lời: phác đồ sai vết, đã kết thúc.',
  plan_correct: 'Bác sĩ trả lời: phác đồ này đúng vết thương của bạn.',
};

/** Báo cáo sai vết của phác đồ này, tính mọi phiên bản, mới trước. */
export function wrongWoundReports(
  reports: readonly SymptomReport[] | undefined,
  plan: PlanRef | undefined | null,
): SymptomReport[] {
  if (!plan) return [];
  return (reports ?? [])
    .filter(
      (r) => r.kind === 'wrong_wound' && (r.planId === plan.id || (!!r.protocolId && r.protocolId === plan.protocolId)),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function awaitsWrongWoundAnswer(
  reports: readonly SymptomReport[] | undefined,
  plan: PlanRef | undefined | null,
): boolean {
  return wrongWoundReports(reports, plan).some((r) => !r.handled);
}
