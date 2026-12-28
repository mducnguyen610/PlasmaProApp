import assert from 'node:assert/strict';
import { SIM_MODEL } from '../device/capabilities.ts';
import { planProblem, type PlanRuleInput } from './planRules.ts';

const base: PlanRuleInput = {
  startDate: '2027-01-01',
  endDate: '2027-01-31',
  doseLevel: 2,
  treatmentMode: 'cold',
  durationSec: 180,
  sessionsPerDay: 2,
  minIntervalMin: 60,
};
const problem = (extra: Partial<PlanRuleInput>, required = true) =>
  planProblem({ ...base, ...extra }, SIM_MODEL, required);

assert.equal(problem({}), null);
assert.equal(planProblem(base, 'Máy chưa có trong bảng'), null);
// Thiếu thông số: chặn khi áp dụng, cho qua khi còn là nháp. Sai bảng máy thì chặn cả hai.
for (const extra of [{ doseLevel: null }, { treatmentMode: null }, { durationSec: null }, { durationSec: 0 }]) {
  assert.match(problem(extra)!, /chưa có/);
  assert.equal(problem(extra, false), null);
}
assert.match(problem({ doseLevel: 9999 }, false)!, /Mức năng lượng/);
assert.match(problem({ treatmentMode: 'khong-co' }, false)!, /Chế độ/);

// Đúng 24 giờ thì được, quá một giây thì không.
assert.equal(problem({ sessionsPerDay: 24, durationSec: 3600, minIntervalMin: 0 }), null);
assert.match(problem({ sessionsPerDay: 24, durationSec: 3601, minIntervalMin: 0 })!, /24 giờ/);
assert.match(problem({ sessionsPerDay: 3, durationSec: 180, minIntervalMin: 720 })!, /24 giờ/);

const phase = (from: string, to: string, pattern: 'daily' | 'every_n_days' | 'n_per_week' = 'daily', n = 1) => ({
  from: `2027-01-${from}`,
  to: `2027-01-${to}`,
  pattern,
  n,
});
assert.equal(problem({ phases: [phase('01', '10'), phase('12', '31', 'n_per_week', 7)] }), null);
assert.match(problem({ phases: [phase('01', '10'), phase('10', '31')] })!, /Giai đoạn 2 phải bắt đầu sau/);
assert.match(problem({ phases: [phase('31', '01')] })!, /ngày kết thúc/);
assert.match(problem({ phases: [phase('01', '31', 'n_per_week', 8)] })!, /1 đến 7/);
assert.match(problem({ phases: [phase('02', '31')] })!, /Giai đoạn đầu/);
assert.match(problem({ phases: [phase('01', '30')] })!, /giai đoạn cuối/);
console.log('planRules.test: đạt');
