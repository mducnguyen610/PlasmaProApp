// Chạy: node src/lib/wound/hoSoDienTien.test.ts
// Phiếu nháp và điền sẵn (F3), kết thúc theo dõi, lưu trữ và hoàn tác (F4), đánh dấu ảnh (F2).
import assert from 'node:assert/strict';
import { toLabels, type AssessmentDraft } from '../assessment/clinicalCatalog.ts';
import {
  applyDiscardDraft,
  applyFinalizeDraft,
  applySaveDraft,
  draftOf,
  INHERITABLE_FIELDS,
  prefillFrom,
} from '../assessment/evaluationDraft.ts';
import {
  alignRotation,
  angleFromPoint,
  calibrationOf,
  marksProblem,
  normDeg,
  segmentProblem,
} from '../images/photoMarks.ts';
import {
  activeEndEvent,
  applyArchive,
  applyEndWound,
  applyReopenWound,
  applyRestore,
  archiveBlockerOf,
  endWoundBlocker,
  trackingHistory,
} from './tracking.ts';
import { lastVisitDate, visitSummary, woundVisits } from './visits.ts';
import type { Account, AppData, Patient, Wound } from '../types.ts';

let n = 0;
const t = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log('ok', name);
};
const doctor: Account = { id: 'u-bs', role: 'doctor', name: 'BS A', username: 'bacsi', locked: false };
const doctor2: Account = { id: 'u-bs2', role: 'doctor', name: 'BS B', username: 'bacsi2', locked: false };
const P: Patient = {
  id: 'p-1',
  code: 'BN-001',
  identity: 'code_only',
  doctorId: 'u-bs',
  researchConsent: true,
  createdAt: '2026-10-01',
};
const WA: Wound = {
  id: 'w-a',
  patientId: 'p-1',
  code: 'VT01',
  location: 'Gót chân phải',
  startDate: '2026-10-01',
  status: 'active',
};
const WB: Wound = {
  id: 'w-b',
  patientId: 'p-1',
  code: 'VT02',
  location: 'Cẳng chân trái',
  startDate: '2026-10-01',
  status: 'active',
};
const full: AssessmentDraft = {
  size: 2,
  depth: 1,
  necroticTissueType: 1,
  necroticTissueAmount: 1,
  granulationTissueType: 1,
  granulationTissueAmount: 2,
  edges: 1,
  periwoundSkinViability: ['erythema'],
  exudate: 'low',
  infection: ['none_observed'],
  pain: 2,
  progress: 'insufficient',
  followUp: 'early_review',
  symptomSource: 'caregiver',
  reviewDate: 'undetermined',
  visibleToPatient: true,
};
const prevEval = {
  id: 'e-prev',
  woundId: 'w-b',
  patientId: 'p-1',
  date: '2026-11-20',
  evaluatedAt: '2026-11-20T02:00:00Z',
  doctorId: 'u-bs',
  areaCm2: 6,
  characteristics: '',
  symptoms: '',
  symptomSource: 'Người hỗ trợ cung cấp',
  trend: 'insufficient' as const,
  instructions: '',
  visibleToPatient: true,
  labels: toLabels(full, '2026-11-20'),
  visitId: 'V-prev',
};
const base = (): AppData => ({
  accounts: [doctor, doctor2],
  patients: [P],
  wounds: [WA, WB],
  images: [
    {
      id: 'IMG0001',
      woundId: 'w-b',
      patientId: 'p-1',
      uri: null,
      ext: 'jpg',
      filename: 'x',
      captureDate: '2026-11-20',
      uploadDate: '2026-11-20',
      uploadedBy: 'u-bs',
      source: 'doctor',
      areaCm2: 6,
      status: 'labeled',
      history: [],
      visitId: 'V-prev',
    },
  ],
  evaluations: [prevEval],
  plans: [],
  devices: [],
  sessions: [],
  sessionNotes: [],
  reports: [],
  syncErrors: [],
  counters: { image: 1, patient: 1 },
});
const NOW = '2026-12-08T02:00:00Z',
  TODAY = '2026-12-08';

// ---------- B. Điền sẵn và nháp (F3) ----------
t('điền sẵn chỉ các trường được kế thừa, ghi nguồn lần khám', () => {
  const r = prefillFrom(base().evaluations, 'w-b')!;
  assert.deepEqual(Object.keys(r.draft).sort(), [...INHERITABLE_FIELDS].sort());
  assert.equal(r.draft.followUp, 'early_review');
  assert.equal(r.prefill.fromDate, '2026-11-20');
  // Điểm revPWAT, đau, tiến triển, ngày tái đánh giá không được kế thừa.
  for (const f of ['size', 'pain', 'progress', 'reviewDate', 'exudate'] as const)
    assert.equal(r.draft[f], undefined, f);
  assert.equal(prefillFrom(base().evaluations, 'w-a'), null, 'vết chưa có phiếu: phiếu trống');
});

t('lưu nháp, sửa, mở lại, hoàn tất hai lần chỉ một phiếu (F3)', () => {
  const d0 = base();
  const pre = prefillFrom(d0.evaluations, 'w-b')!;
  const ids = { draftId: 'dr-1', evaluationId: 'e-new' };
  // Sửa một trường rồi lưu nháp khi còn thiếu trường.
  let r = applySaveDraft(
    d0,
    { woundId: 'w-b', draft: { ...pre.draft, followUp: 'consult', size: 3 }, prefill: pre.prefill },
    { actor: doctor, now: NOW, ids },
  );
  let d = r.data;
  assert.equal(d.evaluations.length, 1, 'nháp không là phiếu chính thức');
  // "Đóng rồi mở lại ứng dụng": dữ liệu qua JSON như bộ nhớ máy.
  d = JSON.parse(JSON.stringify(d));
  const dr = draftOf(d, 'w-b', 'u-bs')!;
  assert.equal(dr.draft.followUp, 'consult', 'giá trị đã sửa còn nguyên');
  assert.equal(dr.draft.size, 3);
  assert.equal(dr.prefill?.fromDate, '2026-11-20');
  // Lưu nháp lần nữa (ví dụ mở lại rồi lưu) cập nhật đúng nháp, không tạo nháp thứ hai, không ghi đè bằng điền sẵn.
  r = applySaveDraft(
    d,
    { woundId: 'w-b', draft: { ...dr.draft, depth: 2 }, prefill: pre.prefill },
    { actor: doctor, now: NOW, ids: { draftId: 'dr-x', evaluationId: 'e-x' } },
  );
  d = r.data;
  assert.equal(d.evaluationDrafts!.length, 1);
  assert.equal(r.draftId, 'dr-1');
  assert.equal(draftOf(d, 'w-b', 'u-bs')!.draft.followUp, 'consult');
  // Trước khi hoàn tất: số lần khám và ngày khám gần nhất giữ nguyên.
  assert.equal(visitSummary(woundVisits('w-b', d.images, d.evaluations)).count, 1);
  assert.equal(lastVisitDate(['w-a', 'w-b'], d.images, d.evaluations), '2026-11-20');
  // Hoàn tất thiếu trường: lỗi, nháp còn.
  assert.throws(() =>
    applyFinalizeDraft(
      d,
      'dr-1',
      { labels: toLabels({ ...full, size: undefined } as AssessmentDraft, TODAY) },
      { actor: doctor, now: NOW, today: TODAY },
    ),
  );
  const labels = toLabels({ ...full, followUp: 'consult', size: 3, depth: 2, progress: 'insufficient' }, TODAY, {
    hasPrevious: true,
  });
  const f1 = applyFinalizeDraft(d, 'dr-1', { labels }, { actor: doctor, now: NOW, today: TODAY });
  assert.equal(f1.duplicate, false);
  assert.equal(f1.data.evaluations.length, 2);
  assert.equal(f1.data.evaluationDrafts!.length, 0);
  // Bấm Hoàn tất lần hai trên cùng dữ liệu cũ (nháp còn) hoặc dữ liệu mới: vẫn một phiếu.
  const again = applyFinalizeDraft(
    { ...f1.data, evaluationDrafts: d.evaluationDrafts },
    'dr-1',
    { labels },
    { actor: doctor, now: NOW, today: TODAY },
  );
  assert.equal(again.duplicate, true);
  assert.equal(again.data.evaluations.filter((e) => e.id === 'e-new').length, 1);
  assert.equal(
    visitSummary(woundVisits('w-b', f1.data.images, f1.data.evaluations)).count,
    2,
    'hoàn tất mới tính lần khám',
  );
  assert.equal(lastVisitDate(['w-b'], f1.data.images, f1.data.evaluations), TODAY);
});

t('bỏ nháp, quyền', () => {
  const r = applySaveDraft(
    base(),
    { woundId: 'w-a', draft: {}, prefill: null },
    { actor: doctor, now: NOW, ids: { draftId: 'dr-2', evaluationId: 'e-2' } },
  );
  assert.throws(() => applyDiscardDraft(r.data, 'dr-2', doctor2));
  assert.equal(applyDiscardDraft(r.data, 'dr-2', doctor).evaluationDrafts!.length, 0);
  assert.throws(
    () =>
      applySaveDraft(
        base(),
        { woundId: 'w-a', draft: {}, prefill: null },
        { actor: doctor2, now: NOW, ids: { draftId: 'a', evaluationId: 'b' } },
      ),
    /bác sĩ phụ trách/,
  );
});

// ---------- D. Kết thúc theo dõi, lưu trữ, hoàn tác (F4) ----------
t('kết thúc một vết rồi hoàn tác', () => {
  let d = applyEndWound(
    base(),
    { woundId: 'w-a', reason: 'Chuyển tuyến điều trị', note: 'BV tỉnh' },
    { actor: doctor, now: NOW, id: 'tk-1' },
  );
  assert.equal(d.wounds.find((w) => w.id === 'w-a')!.status, 'closed');
  assert.equal(d.wounds.find((w) => w.id === 'w-b')!.status, 'active', 'vết khác giữ trạng thái');
  const ev = activeEndEvent(d.trackingEvents, 'w-a')!;
  assert.equal(ev.reason, 'Chuyển tuyến điều trị');
  assert.equal(ev.by, 'u-bs');
  assert.equal(ev.before.woundStatus, 'active');
  assert.throws(
    () => applyEndWound(d, { woundId: 'w-a', reason: 'x lý do' }, { actor: doctor, now: NOW, id: 'tk-1b' }),
    /đã kết thúc/,
  );
  // Vết đã kết thúc không nhận phiếu mới.
  assert.throws(
    () =>
      applySaveDraft(
        d,
        { woundId: 'w-a', draft: {}, prefill: null },
        { actor: doctor, now: NOW, ids: { draftId: 'a', evaluationId: 'b' } },
      ),
    /kết thúc theo dõi/,
  );
  d = applyReopenWound(
    d,
    { woundId: 'w-a', reason: 'Hoàn tác ngay sau thao tác' },
    { actor: doctor, now: NOW, id: 'tk-2' },
  );
  assert.equal(d.wounds.find((w) => w.id === 'w-a')!.status, 'active');
  assert.equal(activeEndEvent(d.trackingEvents, 'w-a'), undefined);
  assert.equal(trackingHistory(d.trackingEvents, 'p-1').length, 2, 'lịch sử ghi cả hoàn tác');
  assert.throws(
    () => applyEndWound(base(), { woundId: 'w-a', reason: '' }, { actor: doctor, now: NOW, id: 'x' }),
    /lý do/,
  );
  assert.throws(
    () => applyEndWound(base(), { woundId: 'w-a', reason: 'Chuyển tuyến' }, { actor: doctor2, now: NOW, id: 'x' }),
    /bác sĩ phụ trách/,
  );
  assert.match(endWoundBlocker(WA, [{ woundId: 'w-a', status: 'active', patientId: 'p-1' }])!, /phác đồ/);
});

t('lưu trữ và khôi phục hồ sơ có hai vết khác trạng thái', () => {
  let d = applyEndWound(
    base(),
    { woundId: 'w-a', reason: 'Đã liền, hết thời gian theo dõi' },
    { actor: doctor, now: NOW, id: 'tk-1' },
  );
  assert.throws(
    () =>
      applyArchive(
        d,
        { patientId: 'p-1', reason: 'Kết thúc điều trị', effectiveDate: TODAY, confirmed: false },
        { actor: doctor, now: NOW, today: TODAY, id: 'tk-3' },
      ),
    /đồng ý lưu trữ/,
  );
  assert.throws(
    () =>
      applyArchive(
        d,
        { patientId: 'p-1', reason: 'Kết thúc điều trị', effectiveDate: '2026-12-09', confirmed: true },
        { actor: doctor, now: NOW, today: TODAY, id: 'tk-3' },
      ),
    /Ngày hiệu lực/,
  );
  d = applyArchive(
    d,
    { patientId: 'p-1', reason: 'Kết thúc điều trị', effectiveDate: TODAY, confirmed: true },
    { actor: doctor, now: NOW, today: TODAY, id: 'tk-3' },
  );
  assert.ok(d.patients[0].archivedAt);
  assert.equal(d.patients[0].archiveReason, 'Kết thúc điều trị');
  assert.deepEqual(
    d.wounds.map((w) => w.status),
    ['closed', 'active'],
    'lưu trữ không đánh dấu vết đã lành',
  );
  assert.throws(
    () => applyEndWound(d, { woundId: 'w-b', reason: 'Chuyển tuyến' }, { actor: doctor, now: NOW, id: 'x' }),
    /lưu trữ/,
  );
  d = JSON.parse(JSON.stringify(d));
  assert.throws(
    () => applyRestore(d, { patientId: 'p-1', reason: 'Khôi phục' }, { actor: doctor2, now: NOW, id: 'x' }),
    /bác sĩ phụ trách/,
  );
  d = applyRestore(
    d,
    { patientId: 'p-1', reason: 'Bệnh nhân quay lại theo dõi' },
    { actor: doctor, now: NOW, id: 'tk-4' },
  );
  d = JSON.parse(JSON.stringify(d));
  assert.equal(d.patients[0].archivedAt, undefined);
  assert.deepEqual(
    d.wounds.map((w) => w.status),
    ['closed', 'active'],
    'A vẫn kết thúc, B vẫn theo dõi',
  );
  assert.deepEqual(
    trackingHistory(d.trackingEvents, 'p-1').map((e) => e.kind),
    ['patient_restore', 'patient_archive', 'wound_end'],
  );
  assert.equal(trackingHistory(d.trackingEvents, 'p-1')[0].undoOf, 'tk-3');
});

t('lưu trữ bị chặn khi còn giữ máy (H12)', () => {
  const d = {
    ...base(),
    devices: [
      {
        id: 'd-1',
        code: 'TB-001',
        model: '',
        patientId: 'p-1',
        online: false,
        lastSync: null,
        firmware: '',
        power: 'off' as const,
        simulated: true,
      },
    ],
  };
  assert.match(archiveBlockerOf(d, 'p-1')!, /TB-001/);
  assert.throws(
    () =>
      applyArchive(
        d,
        { patientId: 'p-1', reason: 'Kết thúc điều trị', effectiveDate: TODAY, confirmed: true },
        { actor: doctor, now: NOW, today: TODAY, id: 'x' },
      ),
    /Thu hồi/,
  );
});

// ---------- A. Đánh dấu ảnh (F2) ----------
t('hướng đầu, đường đo, hiệu chuẩn, vết đã đóng', () => {
  assert.equal(normDeg(-90), 270);
  assert.equal(normDeg(360), 0);
  assert.equal(angleFromPoint([0.5, 0], 1), 0);
  assert.equal(angleFromPoint([1, 0.5], 1), 90);
  assert.equal(angleFromPoint([0.5, 1], 1), 180);
  assert.equal(
    alignRotation({ deg: 90, source: 'doctor', at: '', by: '' }, { deg: 0, source: 'doctor', at: '', by: '' }),
    90,
  );
  assert.equal(alignRotation(undefined, { deg: 0, source: 'doctor', at: '', by: '' }), null);
  assert.equal(segmentProblem({ a: [0.2, 0.2], b: [0.2, 0.2] }), 'Hai đầu mút đường đo trùng nhau.');
  assert.ok(segmentProblem({ a: [1.2, 0.2], b: [0.2, 0.2] }));
  assert.equal(calibrationOf(undefined), null);
  assert.equal(
    calibrationOf({ calibration: { cmPerUnitX: 10, cmPerUnitY: 10, validated: false } }),
    null,
    'AR chưa kiểm chứng không phải hiệu chuẩn',
  );
  assert.match(marksProblem({ frameFit: 'closed', refArea: 0 })!, /không tự ghi bằng 0/);
  // Quá lớn là ảnh một phần, không ghi số đo toàn vết (trước đây cho nhập dài, rộng tay).
  assert.match(marksProblem({ frameFit: 'beyond', dims: { lengthCm: 3, widthCm: null } })!, /Vết thương quá lớn/);
  assert.equal(marksProblem({ frameFit: 'beyond', target: [0.4, 0.5] }), null);
  assert.ok(marksProblem({ frameFit: 'skipped', lines: { length: { a: [0.1, 0.1], b: [0.5, 0.5] }, width: null } }));
  assert.ok(marksProblem({ head: { deg: 400 } }));
});

console.log(`hoSoDienTien.test: ${n} nhóm đạt`);
