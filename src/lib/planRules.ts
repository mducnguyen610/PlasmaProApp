/**
 * Quy tắc nội dung phác đồ, dùng chung cho màn kê, kho trên máy (planSave.ts) và máy chủ (server/src/shared.ts).
 * Chỉ có điều kiện kỹ thuật: đủ thông số máy cần, thông số có trong bảng của máy, lịch không mâu thuẫn.
 * Chưa có ngưỡng lâm sàng (liều tối đa, số ngày tối đa): chờ bác sĩ và nhóm làm máy chốt, không tự đặt số ở đây.
 * Mỗi hàm trả câu báo lỗi, hoặc null khi hợp lệ. Hàm thuần.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { CAPABILITIES, SIM_MODEL, capabilitiesFor } from './device/capabilities.ts';
import type { CoursePhase } from './types';

export interface PlanRuleInput {
  startDate: string; endDate: string; phases?: CoursePhase[] | null;
  sessionsPerDay?: number | null; minIntervalMin?: number | null; durationSec?: number | null; doseLevel?: number | null; treatmentMode?: string | null;
}

/** Máy chưa giao hoặc dòng máy chưa có trong bảng thì lấy bảng của máy mẫu. */
export const planCapabilities = (model: string | undefined) => capabilitiesFor(model) ?? CAPABILITIES[SIM_MODEL];

/** Thông số máy cần để chạy. required: phác đồ sẽ được áp dụng, không phải nháp. */
export function doseProblem(p: PlanRuleInput, model: string | undefined, required = true): string | null {
  const caps = planCapabilities(model);
  if (p.doseLevel != null && !caps.energyLevels.includes(p.doseLevel)) return `Mức năng lượng phải là một trong ${caps.energyLevels.join(', ')}.`;
  if (p.treatmentMode && !caps.treatmentModes.some((m) => m.value === p.treatmentMode)) return 'Chế độ điều trị không thuộc danh sách của dòng máy.';
  if (!required) return null;
  if (p.doseLevel == null) return 'Phác đồ chưa có mức năng lượng.';
  if (caps.treatmentModes.length && !p.treatmentMode) return 'Phác đồ chưa có chế độ điều trị.';
  return p.durationSec != null && p.durationSec > 0 ? null : 'Phác đồ chưa có thời gian mỗi lần điều trị.';
}

/** Tổng thời gian chạy máy và giãn cách của một ngày phải nằm trong một ngày. */
export function dayLoadProblem({ sessionsPerDay, minIntervalMin, durationSec }: Pick<PlanRuleInput, 'sessionsPerDay' | 'minIntervalMin' | 'durationSec'>): string | null {
  const n = sessionsPerDay ?? 1;
  return n * (durationSec ?? 0) + (n - 1) * (minIntervalMin ?? 0) * 60 > 86_400
    ? 'Số lần, thời gian mỗi lần và giãn cách cộng lại vượt quá 24 giờ mỗi ngày.' : null;
}

/** Giai đoạn theo thứ tự, không chồng nhau, phủ từ ngày bắt đầu đến ngày kết thúc. */
export function phasesProblem({ startDate, endDate, phases }: Pick<PlanRuleInput, 'startDate' | 'endDate' | 'phases'>): string | null {
  if (!phases?.length) return null;
  for (const [i, p] of phases.entries()) {
    if (p.to < p.from) return `Giai đoạn ${i + 1}: ngày kết thúc phải sau ngày bắt đầu.`;
    if (i > 0 && p.from <= phases[i - 1].to) return `Giai đoạn ${i + 1} phải bắt đầu sau giai đoạn ${i}.`;
    if (p.pattern !== 'daily' && (!Number.isInteger(p.n) || p.n < 1 || (p.pattern === 'n_per_week' && p.n > 7))) {
      return `Giai đoạn ${i + 1}: số ngày hoặc số buổi phải là số nguyên${p.pattern === 'n_per_week' ? ' từ 1 đến 7' : ' từ 1'}.`;
    }
  }
  return phases[0].from === startDate && phases.at(-1)!.to === endDate ? null
    : 'Giai đoạn đầu bắt đầu từ ngày bắt đầu, giai đoạn cuối kết thúc ở ngày kết thúc của phác đồ.';
}

export const planProblem = (p: PlanRuleInput, model: string | undefined, required = true): string | null =>
  doseProblem(p, model, required) ?? dayLoadProblem(p) ?? phasesProblem(p);
