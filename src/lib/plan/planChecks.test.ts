// Chạy: node src/lib/plan/planChecks.test.ts
// Sáu câu trước khi kê chỉ hỏi lại khi đổi liều hoặc tần suất.
import assert from 'node:assert/strict';
import { effectiveChecks, reusableChecks, sameDose } from './planChecks.ts';
import { applySavePlan } from './planSave.ts';

const today = '2026-12-26';
const checks = {
  goal: 'both',
  bed_prep: 'cleaned',
  moisture: 'moist',
  limb_pulse: 'present',
  sensation: 'intact',
  caution: ['none'],
};
const phases = [{ from: '2026-12-01', to: '2027-01-10', pattern: 'n_per_week', n: 3 }];
const v1 = {
  id: 'v1',
  protocolId: 'k',
  patientId: 'p',
  woundId: 'w',
  version: 1,
  status: 'active',
  doseLevel: 2,
  treatmentMode: 'cold',
  durationSec: 120,
  sessionsPerDay: 1,
  minIntervalMin: null,
  startDate: '2026-12-01',
  endDate: '2027-01-10',
  phases,
  notes: '',
  reviewSchedule: '',
  reason: 'Lập',
  checks,
} as never;
const next = (x: object = {}) => ({ ...(v1 as object), ...x }) as never;
const reuse = (x: object = {}, plans = [v1], wound: object | undefined = undefined) =>
  reusableChecks(next(x), plans, 'k', wound as never, today);

for (const [name, x] of Object.entries({
  'khung giờ': { timeWindow: { from: '08:00', to: '09:00' } },
  'ghi chú': { notes: 'x' },
  'nhắc chụp ảnh': { reviewSchedule: 'Tái đánh giá mỗi 7 ngày' },
  'mốc xem lại': { reviewAtDay: 14 },
  'hệ số gợi ý': { secondsPerCm2: 30 },
  'ngày áp dụng': { effectiveFrom: '2026-12-30' },
}))
  assert.equal(reuse(x)?.version, 1, `${name}: không hỏi lại`);

for (const [name, x] of Object.entries({
  mức: { doseLevel: 3 },
  'chế độ': { treatmentMode: 'hybrid' },
  'thời gian': { durationSec: 180 },
  'số lần mỗi buổi': { sessionsPerDay: 2 },
  'giãn cách': { minIntervalMin: 30 },
  'số buổi mỗi tuần': { phases: [{ ...phases[0], n: 5 }] },
  'kiểu lịch': { phases: [{ ...phases[0], pattern: 'daily' }] },
  'ngày kết thúc': { endDate: '2027-02-10' },
  'thêm giai đoạn': {
    phases: [
      { ...phases[0], to: '2026-12-31' },
      { ...phases[0], from: '2027-01-01' },
    ],
  },
}))
  assert.equal(reuse(x), null, `${name}: hỏi lại`);

assert.ok(sameDose(next({ sessionsPerDay: null }), next({ sessionsPerDay: 1 })), 'trống là một lần mỗi buổi');
assert.equal(reusableChecks(v1, [v1], undefined, undefined, today), null, 'phác đồ mới luôn hỏi');
assert.equal(reuse({}, [next({ checks: undefined })]), null, 'phiên bản cũ chưa có câu trả lời');
assert.equal(reuse({}, [next({ checks: { goal: 'both' } })]), null, 'phiên bản trước trả lời thiếu');

// Dùng lại nhiều lần liền: luôn trỏ về phiên bản đã trả lời.
const v2 = next({ id: 'v2', version: 2, checks: undefined, checksFrom: 1 });
assert.equal(reuse({}, [v1, v2])?.version, 1);
assert.deepEqual(effectiveChecks(v2, [v1, v2])?.checks, checks);
assert.equal(effectiveChecks(v2, [v2]), null, 'mất phiên bản gốc thì không suy đoán');
const v3 = next({ id: 'v3', version: 3, doseLevel: 3, checks: undefined, checksFrom: undefined });
assert.equal(reuse({}, [v1, v3]), null, 'so với bản gần nhất, không so với bản cũ hơn');

// Kho tự kiểm, không tin màn hình.
const d = {
  patients: [{ id: 'p' }],
  wounds: [{ id: 'w', patientId: 'p' }],
  devices: [],
  images: [],
  plans: [v1],
} as never;
const ctx = { planId: 'n', freshProtocol: 'x', by: 'u', now: '2026-12-26T03:00:00.000Z', today };
const saved = applySavePlan(
  d,
  next({ checks: undefined, checksFrom: 1, reason: 'Đổi giờ', timeWindow: { from: '08:00', to: '09:00' } }),
  ctx,
).plans.at(-1)!;
assert.equal(saved.checksFrom, 1);
assert.equal(saved.checks, undefined);
assert.equal(saved.version, 2);
assert.equal(saved.patientAckAt, undefined);
assert.throws(
  () => applySavePlan(d, next({ checks: undefined, checksFrom: 1, doseLevel: 3, reason: 'Đổi mức' }), ctx),
  /Trả lời lại/,
);
assert.equal(applySavePlan(d, next({ doseLevel: 3, reason: 'Đổi mức' }), ctx).plans.at(-1)!.checks, checks);

console.log('planChecks.test: đạt');
