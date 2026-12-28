// Chạy: node src/lib/plan/planCard.test.ts
// Thẻ phác đồ trên thẻ vết (đang áp dụng, chờ áp dụng, nháp, chưa có), quyền và nháp biểu mẫu.
import assert from 'node:assert/strict';
import { applyDiscardPlanDraft, applySavePlanDraft, planCardAction, planCardState } from './planCard.ts';
import type { AppData, TreatmentPlan } from '../types.ts';

const plan = (id: string, x: Partial<TreatmentPlan> = {}): TreatmentPlan => ({
  id,
  patientId: 'p',
  woundId: 'w1',
  protocolId: 'pr1',
  version: 1,
  status: 'active',
  sessionsPerDay: 1,
  minIntervalMin: null,
  targetEnergyWh: null,
  startDate: '2026-12-08',
  endDate: '2026-12-15',
  reviewSchedule: '',
  notes: '',
  editedBy: 'u-bs',
  editedAt: '2026-12-08T01:00:00Z',
  reason: '',
  confirmed: true,
  timeWindow: { from: '08:30', to: '09:00' },
  ...x,
});
const base = (plans: TreatmentPlan[]): AppData => ({
  accounts: [],
  patients: [{ id: 'p', code: 'BN003', doctorId: 'u-bs', researchConsent: true, createdAt: '2026-12-01' }],
  wounds: [
    { id: 'w1', patientId: 'p', code: 'VT01', location: 'x', startDate: '2026-12-01', status: 'active' },
    { id: 'w2', patientId: 'p', code: 'VT02', location: 'y', startDate: '2026-12-01', status: 'active' },
  ],
  images: [],
  evaluations: [],
  plans,
  devices: [],
  sessions: [],
  sessionNotes: [],
  reports: [],
  syncErrors: [],
  counters: { image: 0, patient: 3 },
});
const owner = { viewer: 'doctor_owner' as const, doctorId: 'u-bs' };

// Đang áp dụng, có buổi kế tiếp và giờ.
let s = planCardState(base([plan('a')]), 'p', 'w1', { ...owner, nextSlotDate: '2026-12-09' });
assert.equal(s.kind, 'active');
if (s.kind === 'active') {
  assert.deepEqual(s.next, { date: '2026-12-09', time: '08:30' });
  assert.equal(s.version.version, 1);
}
assert.equal(planCardAction(s, owner), 'view');
// VT02 chưa có: tạo phác đồ; bác sĩ khác và hồ sơ lưu trữ: không có nút.
s = planCardState(base([plan('a')]), 'p', 'w2', owner);
assert.equal(s.kind, 'none');
assert.equal(planCardAction(s, owner), 'create');
assert.equal(planCardAction(s, { viewer: 'doctor_other' }), null);
assert.equal(planCardAction(s, { viewer: 'doctor_owner', archived: true }), null);
assert.equal(planCardAction(s, { viewer: 'patient' }), null);
// Đang áp dụng kèm bản chờ áp dụng: hiện bản hiệu lực và ngày bắt đầu của bản chờ.
s = planCardState(
  base([plan('a'), plan('b', { version: 2, status: 'scheduled', effectiveFrom: '2026-12-12' })]),
  'p',
  'w1',
  owner,
);
assert.equal(s.kind, 'active');
if (s.kind === 'active') {
  assert.equal(s.version.id, 'a');
  assert.equal(s.pendingFrom, '2026-12-12');
}
// Bệnh nhân không thấy bản chờ, không thấy bản chưa xác nhận.
s = planCardState(
  base([plan('a'), plan('b', { version: 2, status: 'scheduled', effectiveFrom: '2026-12-12' })]),
  'p',
  'w1',
  { viewer: 'patient' },
);
assert.equal(s.kind === 'active' && s.pendingFrom, undefined);
assert.equal(planCardState(base([plan('a', { confirmed: false })]), 'p', 'w1', { viewer: 'patient' }).kind, 'none');
// Phác đồ đã kết thúc: về "chưa có", ghi tên phác đồ cũ.
s = planCardState(base([plan('a', { status: 'ended' })]), 'p', 'w1', owner);
assert.equal(s.kind, 'none');

// Nháp: lưu cho VT02, VT01 không đổi; chỉ bác sĩ phụ trách thấy nháp.
let d = base([plan('a')]);
d = applySavePlanDraft(
  d,
  { patientId: 'p', woundId: 'w2', form: { title: 'Nháp VT02' } },
  { actor: { id: 'u-bs', role: 'doctor' }, now: '2026-12-08T03:00:00Z', id: 'pd1' },
).data;
s = planCardState(d, 'p', 'w2', owner);
assert.equal(s.kind, 'draft');
assert.equal(planCardAction(s, owner), 'resume');
assert.equal(planCardState(d, 'p', 'w1', owner).kind, 'active', 'VT01 không đổi');
assert.equal(
  planCardState(d, 'p', 'w2', { viewer: 'doctor_other', doctorId: 'u-bs2' }).kind,
  'none',
  'bác sĩ khác không thấy nháp',
);
assert.equal(planCardState(d, 'p', 'w2', { viewer: 'patient' }).kind, 'none', 'bệnh nhân không thấy nháp');
// Lưu lại ghi đè, không thêm bản thứ hai.
d = applySavePlanDraft(
  d,
  { patientId: 'p', woundId: 'w2', form: { title: 'Nháp 2' } },
  { actor: { id: 'u-bs', role: 'doctor' }, now: '2026-12-08T03:05:00Z', id: 'pd2' },
).data;
assert.equal(d.planDrafts?.length, 1);
assert.equal(d.planDrafts?.[0].form.title, 'Nháp 2');
// Từ chối: bác sĩ khác, vết của hồ sơ khác, hồ sơ lưu trữ.
assert.throws(() =>
  applySavePlanDraft(
    d,
    { patientId: 'p', woundId: 'w2', form: {} },
    { actor: { id: 'u-bs2', role: 'doctor' }, now: 'x', id: 'q' },
  ),
);
assert.throws(() =>
  applySavePlanDraft(
    d,
    { patientId: 'p', woundId: 'w9', form: {} },
    { actor: { id: 'u-bs', role: 'doctor' }, now: 'x', id: 'q' },
  ),
);
assert.throws(() =>
  applySavePlanDraft(
    { ...d, patients: [{ ...d.patients[0], archivedAt: '2026-12-08' }] },
    { patientId: 'p', woundId: 'w2', form: {} },
    { actor: { id: 'u-bs', role: 'doctor' }, now: 'x', id: 'q' },
  ),
);
d = applyDiscardPlanDraft(d, 'w2', 'u-bs');
assert.equal(d.planDrafts?.length, 0);
console.log('planCard.test: đạt');
