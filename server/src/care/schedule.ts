/** Ngày có phiên theo phác đồ. Cùng quy tắc với src/lib/plan/course.ts của ứng dụng; test/care.test.mjs so hai bên. */
export interface Phase { from: string; to: string; pattern: 'daily' | 'every_n_days' | 'n_per_week'; n: number }

const WEEK_DAYS: Record<number, number[]> = { 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 7] };
const ms = (iso: string) => new Date(`${iso}T00:00:00Z`).getTime();

export function isScheduled(plan: { phases: Phase[] | null; startDate: string; endDate: string }, date: string): boolean {
  const phases = plan.phases?.length ? plan.phases : [{ from: plan.startDate, to: plan.endDate, pattern: 'daily', n: 1 } as Phase];
  return phases.some((p) => {
    if (date < p.from || date > p.to) return false;
    if (p.pattern === 'daily') return true;
    if (p.pattern === 'every_n_days') return Math.round((ms(date) - ms(p.from)) / 86400_000) % Math.max(1, p.n) === 0;
    return WEEK_DAYS[Math.min(7, Math.max(1, p.n))].includes(new Date(ms(date)).getUTCDay() || 7);
  });
}
