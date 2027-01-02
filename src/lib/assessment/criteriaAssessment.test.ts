// Chạy: node src/lib/assessment/criteriaAssessment.test.ts
// Phiếu 6 bước đồng bộ Scan & Marking: tỷ lệ vùng mô hình học (hợp, trong đường bao, không chuẩn hóa),
// giá trị liên kết một nguồn, trạng thái tách bạch, nháp giữ phiên bản danh mục, xác nhận lại khi đường bao đổi, chống lưu trùng.
import assert from 'node:assert/strict';
import { applyCatalogEdit, currentCatalog, DEFAULT_CATALOG, TRIAL_CATALOG, V11_CATALOG } from './criteriaCatalog.ts';
import {
  cmToMm,
  mismatches,
  mmToCm,
  valueProblem,
  createDraftWriter,
  applyFinalizeCriteria,
  applySaveCriteriaDraft,
  areaChange,
  compareCriterion,
  draftFromAssessment,
  reuseDescription,
  reviewValues,
  courseComparison,
  compositionOf,
  confirmedArea,
  criteriaDraftsOf,
  draftProblems,
  effective,
  entryFor,
  linkedValue,
  measureVersionOf,
  newCriteriaDraft,
  previousOf,
  resultText,
  tissueComposition,
  tissueVersionOf,
  toggleOption,
  type CriteriaDraft,
} from './criteriaAssessment.ts';
import type { AppData, WoundImage } from '../types.ts';

type P = [number, number];
const sq = (x: number, y: number, s: number): P[] => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
];
const near = (a: number | null, b: number, tol = 1) => assert.ok(a !== null && Math.abs(a - b) <= tol, `${a} ≈ ${b}`);
const outline = sq(0.2, 0.2, 0.4); // diện tích 0,16

// ---- Tỷ lệ mô ----
// Một vùng mô hạt phủ nửa trái: 50%.
let c = tissueComposition(outline, [
  {
    id: 'R1',
    tissue: 'granulation',
    polygon: [
      [0.2, 0.2],
      [0.4, 0.2],
      [0.4, 0.6],
      [0.2, 0.6],
    ],
  },
])!;
near(c.pct.granulation, 50);
assert.equal(c.pct.necrotic, null, 'loại chưa có vùng là chưa gán, không phải 0');
near(c.coverage, 50);
// Hai vùng cùng loại chồng nhau: hợp, không cộng trùng (25% + 25% chồng 12,5% = 37,5%).
c = tissueComposition(outline, [
  {
    id: 'R1',
    tissue: 'granulation',
    polygon: [
      [0.2, 0.2],
      [0.4, 0.2],
      [0.4, 0.4],
      [0.2, 0.4],
    ],
  },
  {
    id: 'R2',
    tissue: 'granulation',
    polygon: [
      [0.3, 0.2],
      [0.5, 0.2],
      [0.5, 0.4],
      [0.3, 0.4],
    ],
  },
])!;
near(c.pct.granulation, 37.5);
assert.equal(c.overlap, 0);
// Vùng nằm một nửa ngoài đường bao: chỉ tính phần trong (25%), báo phần ngoài.
c = tissueComposition(outline, [
  {
    id: 'R1',
    tissue: 'necrotic',
    polygon: [
      [0.0, 0.2],
      [0.4, 0.2],
      [0.4, 0.4],
      [0.0, 0.4],
    ],
  },
])!;
near(c.pct.necrotic, 25);
near(c.outside, 50, 2);
// Hai loại chồng nhau: mỗi loại tính đủ phần của mình, báo phần chồng lấn; không chuẩn hóa tổng về 100.
c = tissueComposition(outline, [
  { id: 'R1', tissue: 'granulation', polygon: sq(0.2, 0.2, 0.4) },
  {
    id: 'R2',
    tissue: 'slough',
    polygon: [
      [0.2, 0.2],
      [0.4, 0.2],
      [0.4, 0.6],
      [0.2, 0.6],
    ],
  },
])!;
near(c.pct.granulation, 100);
near(c.pct.slough, 50);
near(c.overlap, 50);
assert.equal(
  tissueComposition(
    [
      [0.1, 0.1],
      [0.2, 0.2],
    ],
    [],
  ),
  null,
);

// ---- Ảnh và liên kết ----
const img = (over: Partial<WoundImage> = {}): WoundImage => ({
  id: 'IMG1',
  woundId: 'w-1',
  patientId: 'p-1',
  uri: null,
  ext: 'jpg',
  filename: 'a.jpg',
  captureDate: '2026-12-14',
  uploadDate: '2026-12-14',
  uploadedBy: 'u-bs1',
  source: 'doctor',
  areaCm2: 4.2,
  measureMethod: 'Thước giấy',
  status: 'labeled',
  history: [],
  frameFit: 'within',
  verification: {
    status: 'match',
    referenceAreaCm2: 4.2,
    referenceMethod: 'Thước giấy',
    by: 'u-bs1',
    at: '2026-12-14T01:00:00.000Z',
  },
  label: { outline, outlineSource: 'manual' },
  dims: { lengthCm: 3, widthCm: 2, method: 'Thước giấy' },
  capture: { automaticMeasurement: { areaCm2: 5.1, status: 'estimated_unvalidated' } } as never,
  tissue: {
    regions: [
      {
        id: 'R1',
        tissue: 'granulation',
        polygon: [
          [0.2, 0.2],
          [0.4, 0.2],
          [0.4, 0.6],
          [0.2, 0.6],
        ],
      },
    ],
    version: 1,
    confirmedVersion: 1,
    updatedAt: '',
    updatedBy: 'u-bs1',
  },
  ...over,
});
const im = img();
// Diện tích một nguồn: số bác sĩ xác nhận, không phải số AI.
assert.equal(confirmedArea(im).value, 4.2);
assert.equal(linkedValue('measure.area', im).source, 'measure_confirmed');
assert.equal(linkedValue('measure.length', im).value, 3);
// Chưa hiệu chuẩn: có đường đo trên ảnh nhưng không quy đổi sang cm, không tạo số giả.
const noDims = img({
  dims: undefined,
  lines: { length: { a: [0.2, 0.4], b: [0.6, 0.4] }, width: null, at: '', by: '' },
});
assert.equal(linkedValue('measure.length', noDims).value, null);
assert.match(linkedValue('measure.length', noDims).note, /chưa hiệu chuẩn/);
// Ảnh một phần: dùng số đo độc lập, không tính tỷ lệ mô.
const partial = img({
  frameFit: 'beyond',
  independentArea: { areaCm2: 30, method: 'Thước giấy', source: 'independent', confirmedBy: 'u-bs1', confirmedAt: '' },
});
assert.equal(confirmedArea(partial).value, 30);
assert.equal(compositionOf(partial), null);
// Không có AI: vẫn đánh giá được (diện tích từ bác sĩ).
assert.equal(linkedValue('measure.area', img({ capture: undefined })).value, 4.2);
// Tỷ lệ mô: mô hạt 50% từ vùng; mô hoại tử chưa gán.
near(linkedValue('tissue.granulation', im).value, 50);
assert.equal(linkedValue('tissue.necrotic', im).value, null);
// Vùng mô chưa xác nhận chỉ cho tỷ lệ tạm tính, không phải kết quả; tiêu chí vẫn "Chưa nhập".
const draftTissue = img({ tissue: { ...im.tissue!, confirmedVersion: undefined } });
assert.equal(linkedValue('tissue.granulation', draftTissue).value, null);
near(linkedValue('tissue.granulation', draftTissue).provisional ?? null, 50);
assert.equal(
  effective(
    DEFAULT_CATALOG.criteria.find((x) => x.id === 'bed-gran-pct')!,
    newCriteriaDraft(DEFAULT_CATALOG),
    { image: draftTissue, hasPrevious: false },
  ).status,
  'empty',
);
// Sửa vùng sau khi đã xác nhận (phiên bản 2, xác nhận phiên bản 1): lại là tạm tính.
assert.equal(
  linkedValue('tissue.granulation', img({ tissue: { ...im.tissue!, version: 2, confirmedVersion: 1 } })).value,
  null,
);

// ---- Giá trị hiệu lực và trạng thái ----
const cat = DEFAULT_CATALOG;
const crit = (id: string) => cat.criteria.find((x) => x.id === id)!;
const ctx = { image: im, hasPrevious: false };
const d0: CriteriaDraft = newCriteriaDraft(cat);
assert.equal(effective(crit('size-area'), d0, ctx).value, 4.2);
assert.equal(effective(crit('size-area'), d0, ctx).auto, 'linked');
// Mô hoại tử chưa gán: "Chưa nhập", không phải 0%.
assert.equal(effective(crit('bed-necrotic-pct'), d0, ctx).status, 'empty');
// Bác sĩ xác nhận "Không có": no_sign, value null (không đổi thành 0).
const dNo = { ...d0, entries: { 'bed-necrotic-pct': { status: 'no_sign' as const, value: null } } };
assert.deepEqual(
  [effective(crit('bed-necrotic-pct'), dNo, ctx).status, effective(crit('bed-necrotic-pct'), dNo, ctx).value],
  ['no_sign', null],
);
// Ước lượng tay: nguồn "Ước lượng", không thành vùng mô.
const dEst = { ...d0, entries: { 'bed-slough-pct': entryFor(crit('bed-slough-pct'), 20) } };
assert.equal(effective(crit('bed-slough-pct'), dEst, ctx).source, 'estimate');
// Đã có vùng thì giá trị tính từ vùng, mục nháp ước lượng không thay được (một nguồn).
const dOver = { ...d0, entries: { 'bed-gran-pct': entryFor(crit('bed-gran-pct'), 90) } };
near(effective(crit('bed-gran-pct'), dOver, ctx).value as number, 50);
// Có/Không: Không là no_sign với false; khác "Chưa nhập" (null).
assert.deepEqual(entryFor(crit('peri-erythema'), false), { status: 'no_sign', value: false, source: 'manual' });
assert.equal(entryFor(crit('peri-erythema'), true).status, 'assessed');
// Điều kiện áp dụng: không có dịch tiết thì tính chất dịch và mùi là "Không áp dụng".
assert.equal(effective(crit('exu-type'), d0, ctx).status, 'not_applicable');
assert.equal(effective(crit('bed-gran-pct'), dOver, { ...ctx, image: draftTissue }).source, 'estimate');
const dNone = { ...d0, entries: { 'exu-amount': entryFor(crit('exu-amount'), 'none') } };
assert.equal(dNone.entries['exu-amount'].status, 'no_sign');
assert.equal(effective(crit('exu-type'), dNone, ctx).status, 'not_applicable');
assert.equal(effective(crit('exu-odor'), dNone, ctx).status, 'not_applicable');
const dLow = { ...d0, entries: { 'exu-amount': entryFor(crit('exu-amount'), 'low') } };
assert.equal(effective(crit('exu-type'), dLow, ctx).status, 'empty');
// Lần đầu: tiến triển, đau tăng là "Chưa đủ dữ liệu".
assert.equal(effective(crit('course-progress'), d0, ctx).value, 'insufficient');
assert.equal(effective(crit('course-progress'), d0, { image: im, hasPrevious: true }).status, 'empty');
// Chọn nhiều: "Không ghi nhận" loại trừ lựa chọn khác.
assert.deepEqual(toggleOption(crit('sym-infection'), ['purulent'], 'none_observed'), ['none_observed']);
assert.deepEqual(toggleOption(crit('sym-infection'), ['none_observed'], 'fever'), ['fever']);
assert.equal(resultText({ status: 'assessed', value: 4.2, unit: 'cm²' }, crit('size-area')), '4,2 cm²');
assert.equal(resultText({ status: 'empty', value: null, unit: null }, crit('size-depth')), 'Chưa nhập');

// ---- Lưu nháp, xác nhận lại, lưu chính thức ----
const doctor = { id: 'u-bs1', role: 'doctor', locked: false, name: 'BS' } as never;
const other = { id: 'u-bs2', role: 'doctor', locked: false, name: 'BS2' } as never;
const now = '2026-12-14T03:00:00.000Z',
  today = '2026-12-14';
const base = {
  accounts: [],
  patients: [{ id: 'p-1', code: 'BN001', doctorId: 'u-bs1' }],
  wounds: [{ id: 'w-1', patientId: 'p-1', code: 'VT01', location: 'Gót chân', status: 'active' }],
  // Ghim danh mục gốc (phiếu 6 bước); dữ liệu mới mặc định có thêm V1.0.
  criteriaCatalogs: [DEFAULT_CATALOG],
  images: [im],
  evaluations: [],
  evaluationDrafts: [],
  visits: [{ id: 'V-1', patientId: 'p-1', code: 'LK01', startedAt: now, startedBy: 'u-bs1' }],
} as unknown as AppData;
assert.throws(
  () =>
    applySaveCriteriaDraft(
      base,
      { woundId: 'w-1', criteria: d0, imageId: 'IMG1', visitId: 'V-1' },
      { actor: other, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
    ),
  /bác sĩ phụ trách/,
);
const full: CriteriaDraft = {
  ...d0,
  step: 6,
  symptomSource: 'doctor_exam',
  ack: { measure: measureVersionOf(im), tissue: tissueVersionOf(im) },
  entries: {
    'size-edge': entryFor(crit('size-edge'), 'attached'),
    'bed-necrotic-pct': { status: 'no_sign', value: null },
    'exu-amount': entryFor(crit('exu-amount'), 'none'),
    'peri-skin': entryFor(crit('peri-skin'), ['intact']),
    'peri-erythema': entryFor(crit('peri-erythema'), false),
    'peri-edema': entryFor(crit('peri-edema'), true),
    'sym-pain': entryFor(crit('sym-pain'), 0),
    'sym-infection': entryFor(crit('sym-infection'), ['none_observed']),
  },
};
let r = applySaveCriteriaDraft(
  base,
  { woundId: 'w-1', criteria: { ...full, step: 2, visibleToPatient: true }, imageId: 'IMG1', visitId: 'V-1' },
  { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
);
assert.equal(r.data.evaluationDrafts![0].criteria!.visibleToPatient, false);
assert.equal(r.data.evaluationDrafts![0].criteria!.step, 2, 'mở lại nháp tiếp tục đúng bước');
assert.equal(r.data.evaluations.length, 0, 'nháp không phải lần khám');
// Lưu lại theo mã nháp: cập nhật đúng nháp (không tạo nháp thứ hai).
r = applySaveCriteriaDraft(
  r.data,
  { woundId: 'w-1', criteria: full, imageId: 'IMG1', visitId: 'V-1', draftId: 'D1' },
  { actor: doctor, now, ids: { draftId: 'D2', evaluationId: 'E2' } },
);
assert.equal(r.data.evaluationDrafts!.length, 1);
assert.equal(r.draftId, 'D1');
// Không có mã nháp (đánh giá ảnh khác): tạo nháp mới, nháp cũ giữ nguyên ảnh và lần khám.
const replaced = {
  ...r.data,
  images: r.data.images.map((im) => (im.id === 'IMG1' ? { ...im, replacedBy: 'IMG2' } : im)),
};
assert.throws(
  () =>
    applySaveCriteriaDraft(
      replaced,
      { woundId: 'w-1', criteria: full, imageId: null, visitId: 'V-1', draftId: 'D1' },
      { actor: doctor, now, ids: { draftId: 'D3', evaluationId: 'E3' } },
    ),
  /Chỉ có thể xem lại/,
);
const two = applySaveCriteriaDraft(
  r.data,
  { woundId: 'w-1', criteria: d0, imageId: null, visitId: null },
  { actor: doctor, now: '2026-12-14T04:00:00.000Z', ids: { draftId: 'D5', evaluationId: 'E5' } },
);
assert.equal(two.data.evaluationDrafts!.length, 2);
assert.deepEqual([two.data.evaluationDrafts![0].imageId, two.data.evaluationDrafts![0].visitId], ['IMG1', 'V-1']);
assert.deepEqual(
  criteriaDraftsOf(two.data, 'w-1', 'u-bs1').map((x) => x.id),
  ['D5', 'D1'],
  'nháp mới nhất trước',
);
// Đổi sang ảnh không thuộc lần khám: bỏ lần khám cũ (không giữ visitId cũ).
const noVisit = applySaveCriteriaDraft(
  r.data,
  { woundId: 'w-1', criteria: full, imageId: 'IMG1', visitId: null, draftId: 'D1' },
  { actor: doctor, now, ids: { draftId: 'X', evaluationId: 'X' } },
);
assert.equal(noVisit.data.evaluationDrafts![0].visitId, undefined);
// Mã nháp của bác sĩ khác hoặc vết khác: từ chối.
assert.throws(
  () =>
    applySaveCriteriaDraft(
      r.data,
      { woundId: 'w-1', criteria: full, imageId: 'IMG1', visitId: 'V-1', draftId: 'KHONG-CO' },
      { actor: doctor, now, ids: { draftId: 'X', evaluationId: 'X' } },
    ),
  /Không tìm thấy phiếu nháp/,
);
// Nháp giữ phiên bản danh mục lúc mở dù quản trị viên đã phát hành phiên bản mới.
const admin = { id: 'u-qt', role: 'admin', locked: false } as never;
const bumped = applyCatalogEdit(
  r.data,
  { type: 'update', id: 'size-depth', patch: { name: 'Độ sâu (cm)' } },
  { actor: admin, now },
).data;
assert.equal(currentCatalog(bumped).version, 2);
const r2 = applySaveCriteriaDraft(
  bumped,
  { woundId: 'w-1', criteria: { ...full, version: 2 }, imageId: 'IMG1', visitId: 'V-1', draftId: 'D1' },
  { actor: doctor, now, ids: { draftId: 'D9', evaluationId: 'E9' } },
);
assert.equal(r2.data.evaluationDrafts![0].criteria!.version, 1);

// Sửa đường bao sau khi đã nhập: tỷ lệ tự tính lại và phải xác nhận lại.
const moved = { ...r2.data, images: [img({ label: { outline: sq(0.2, 0.2, 0.2), outlineSource: 'manual' } })] };
const pm = draftProblems(DEFAULT_CATALOG, full, {
  image: moved.images[0],
  hasPrevious: false,
  today,
  measureNow: measureVersionOf(moved.images[0]),
  tissueNow: tissueVersionOf(moved.images[0]),
});
assert.ok(pm.some((p) => /xác nhận lại kết quả đo/.test(p.message)));
near(linkedValue('tissue.granulation', moved.images[0]).value, 100);
assert.throws(() => applyFinalizeCriteria(moved, 'D1', { actor: doctor, now, today }), /xác nhận lại/);

// Thiếu tiêu chí bắt buộc: không lưu, nháp còn nguyên.
const missing = applySaveCriteriaDraft(
  r2.data,
  {
    woundId: 'w-1',
    criteria: { ...full, entries: { ...full.entries, 'sym-pain': { status: 'empty', value: null } } },
    imageId: 'IMG1',
    visitId: 'V-1',
    draftId: 'D1',
  },
  { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
).data;
assert.throws(() => applyFinalizeCriteria(missing, 'D1', { actor: doctor, now, today }), /Mức đau/);

// Lưu chính thức: đúng một phiếu, kết quả từng tiêu chí có phiên bản, nguồn, trạng thái, người xác nhận, ảnh, phiên bản đo.
const f = applyFinalizeCriteria(r2.data, 'D1', { actor: doctor, now, today });
const privateForm = f.data.evaluations.find((x) => x.id === f.evaluationId)!;
assert.equal(privateForm.visibleToPatient, false);
assert.equal(privateForm.criteria?.visibleToPatient, false);
assert.equal(f.duplicate, false);
assert.equal(f.data.evaluations.length, 1);
assert.equal(f.data.evaluationDrafts!.length, 0);
const ev = f.data.evaluations[0];
assert.equal(ev.id, 'E1');
assert.equal(ev.visitId, 'V-1');
assert.equal(ev.areaCm2, 4.2);
assert.equal(ev.criteria!.catalogVersion, 1);
assert.ok(!('followUp' in ev.criteria!) && !('reviewDate' in ev.criteria!) && !('nextReview' in ev));
assert.equal(ev.criteria!.results.length, 23);
assert.ok(ev.criteria!.results.every((r) => !['size-length', 'size-width'].includes(r.criterionId)));
assert.ok(ev.criteria!.results.some((r) => r.criterionId === 'size-area'));
const res = (id: string) => ev.criteria!.results.find((x) => x.criterionId === id)!;
assert.deepEqual(
  [res('size-area').value, res('size-area').source, res('size-area').status],
  [4.2, 'measure_confirmed', 'assessed'],
);
assert.equal(res('size-area').measureVersion, measureVersionOf(im));
assert.equal(res('bed-gran-pct').source, 'tissue_label');
assert.equal(res('bed-gran-pct').tissueVersion, 1);
assert.deepEqual([res('bed-necrotic-pct').status, res('bed-necrotic-pct').value], ['no_sign', null]);
assert.equal(res('bed-epi-pct').status, 'empty');
assert.equal(res('exu-type').status, 'not_applicable');
assert.deepEqual([res('peri-erythema').status, res('peri-erythema').value], ['no_sign', false]);
assert.deepEqual(
  [res('sym-pain').status, res('sym-pain').value],
  ['assessed', 0],
  'đau 0 là giá trị, không phải không ghi nhận',
);
assert.equal(res('size-depth').status, 'empty');
assert.equal(res('course-progress').value, 'insufficient');
assert.equal(ev.trend, 'insufficient');
assert.equal(res('size-area').confirmedBy, 'u-bs1');
assert.equal(ev.severity, undefined, 'không tự phân loại mức độ');
// Ảnh, đường bao, vùng mô không bị sửa.
assert.deepEqual(f.data.images, r2.data.images);
// Bấm lưu lần hai: không tạo phiếu trùng.
const again = applyFinalizeCriteria({ ...f.data, evaluationDrafts: r2.data.evaluationDrafts }, 'D1', {
  actor: doctor,
  now,
  today,
});
assert.equal(again.duplicate, true);
assert.equal(again.data.evaluations.length, 1);

// Nguồn triệu chứng: bệnh nhân cung cấp ghi nguồn "patient" cho tiêu chí triệu chứng.
const pr = applySaveCriteriaDraft(
  base,
  { woundId: 'w-1', criteria: { ...full, symptomSource: 'patient_app' }, imageId: 'IMG1', visitId: null },
  { actor: doctor, now, ids: { draftId: 'D3', evaluationId: 'E3' } },
);
const pf = applyFinalizeCriteria(pr.data, 'D3', { actor: doctor, now, today });
assert.equal(pf.data.evaluations[0].criteria!.results.find((x) => x.criterionId === 'sym-pain')!.source, 'patient');
assert.equal(pf.data.evaluations[0].criteria!.results.find((x) => x.criterionId === 'size-edge')!.source, 'manual');

// Vùng mô chưa xác nhận lúc lưu: tỷ lệ mô hạt (bắt buộc) chưa có kết quả, không lưu.
const unconf = { ...r2.data, images: [img({ tissue: { ...im.tissue!, confirmedVersion: undefined } })] };
assert.throws(
  () => applyFinalizeCriteria(unconf, 'D1', { actor: doctor, now, today }),
  /Tỷ lệ mô hạt: vùng mô chưa xác nhận/,
);

// ---- Mốc lần trước theo thời điểm ảnh ----
const at = (d: string) => `${d}T03:00:00.000Z`;
const pic = (id: string, day: string, visitId: string | undefined, area: number) =>
  img({
    id,
    captureDate: day,
    capturedAt: at(day),
    visitId,
    areaCm2: area,
    verification: { status: 'match', referenceAreaCm2: area, referenceMethod: 'Thước giấy', by: 'u-bs1', at: at(day) },
  });
const ev0 = (id: string, imageId: string, day: string, area: number, visitId?: string) =>
  ({
    id,
    woundId: 'w-1',
    patientId: 'p-1',
    imageId,
    visitId,
    date: day,
    evaluatedAt: at(day),
    capturedAt: at(day),
    areaCm2: area,
  }) as never;
const hist = {
  images: [
    pic('A', '2026-12-01', 'V-A', 4.1),
    pic('B', '2026-12-08', 'V-B', 3.6),
    pic('B2', '2026-12-08', 'V-B', 3.5),
    pic('C', '2026-12-12', 'V-C', 3.0),
  ],
  evaluations: [ev0('EA', 'A', '2026-12-01', 4.1, 'V-A'), ev0('EC', 'C', '2026-12-12', 3.0, 'V-C')],
  visits: [],
} as unknown as AppData;
const img_ = (id: string) => hist.images.find((x) => x.id === id)!;
// Đánh giá ảnh B (08/12): lần trước là phiếu 01/12 (ảnh A), không lấy phiếu 12/12 mới hơn.
let pv = previousOf(hist, 'w-1', img_('B'), '2026-12-14T09:00:00.000Z');
assert.deepEqual([pv.evaluation?.id, pv.image?.id, pv.area], ['EA', 'A', 4.1]);
assert.deepEqual(areaChange(pv, 3.6, at('2026-12-08')), { kind: 'down', pct: 12 });
// Ảnh B2 cùng lần khám V-B: không lấy ảnh B (cùng lần khám) làm lần trước.
pv = previousOf(
  { ...hist, evaluations: [ev0('EB', 'B', '2026-12-08', 3.6, 'V-B')] } as AppData,
  'w-1',
  img_('B2'),
  '2026-12-14T09:00:00.000Z',
);
assert.equal(pv.evaluation, undefined);
assert.equal(pv.image?.id, 'A', 'không có phiếu trước: ảnh lần khám trước có diện tích đã xác nhận');
// Phiếu cũ không ghi diện tích: lấy diện tích đã xác nhận của ảnh phiếu đó.
pv = previousOf(
  {
    ...hist,
    evaluations: [{ ...(ev0('EA', 'A', '2026-12-01', 4.1, 'V-A') as object), areaCm2: undefined } as never],
  } as AppData,
  'w-1',
  img_('B'),
  '2026-12-14T09:00:00.000Z',
);
assert.deepEqual([pv.evaluation?.id, pv.area], ['EA', 4.1]);
// Phiếu ảnh 08/12 lưu muộn (13/12, không ghi giờ chụp) vẫn là lần trước của ảnh 12/12: mốc phiếu theo thời điểm ảnh.
pv = previousOf(
  {
    ...hist,
    evaluations: [{ ...(ev0('EB', 'B', '2026-12-13', 3.6, 'V-B') as object), capturedAt: null } as never],
  } as AppData,
  'w-1',
  img_('C'),
  '2026-12-14T09:00:00.000Z',
);
assert.deepEqual([pv.evaluation?.id, pv.image?.id], ['EB', 'B']);
// Hai phiếu cùng một ảnh trước đó: lấy phiếu lưu sau cùng.
pv = previousOf(
  {
    ...hist,
    evaluations: [
      ev0('EB1', 'B', '2026-12-08', 3.6, 'V-B'),
      { ...(ev0('EB2', 'B', '2026-12-08', 3.6, 'V-B') as object), evaluatedAt: '2026-12-13T03:00:00.000Z' } as never,
    ],
  } as AppData,
  'w-1',
  img_('C'),
  '2026-12-14T09:00:00.000Z',
);
assert.equal(pv.evaluation?.id, 'EB2');
// Ảnh đầu tiên: không có lần trước, không tính thay đổi.
pv = previousOf(hist, 'w-1', img_('A'), '2026-12-14T09:00:00.000Z');
assert.deepEqual([pv.evaluation, pv.image, pv.area], [undefined, undefined, null]);
assert.deepEqual(areaChange(pv, 4.1, at('2026-12-01')), { kind: 'insufficient' });
// Đánh giá lại chính ảnh C: không so với chính nó; lần trước là phiếu 01/12.
pv = previousOf(hist, 'w-1', img_('C'), '2026-12-14T09:00:00.000Z');
assert.equal(pv.evaluation?.id, 'EA');
// Lưu chính thức dùng cùng mốc: ảnh lịch sử A không bị coi là có lần trước nhờ phiếu mới hơn.
assert.equal(
  effective(
    DEFAULT_CATALOG.criteria.find((x) => x.id === 'course-progress')!,
    d0,
    { image: img_('A'), hasPrevious: !!previousOf(hist, 'w-1', img_('A'), now).evaluation },
  ).value,
  'insufficient',
);

// Không ghép ảnh A vào phiếu gần hơn chỉ có số đo.
const newer = {
  ...hist.evaluations[0],
  id: 'EN',
  visitId: 'V-N',
  imageId: undefined,
  capturedAt: at('2026-12-06'),
  evaluatedAt: at('2026-12-06'),
  areaCm2: 4,
};
const withNewer = { ...hist, evaluations: [...hist.evaluations, newer] };
const bPhoto = img_('B');
const bTime = at('2026-12-08');
const noPhoto = previousOf(withNewer, 'w-1', bPhoto, now);
assert.deepEqual([noPhoto.evaluation?.id, noPhoto.image, noPhoto.area], ['EN', undefined, 4]);
assert.equal(courseComparison(noPhoto, bPhoto, bTime).percent, null);
assert.equal(previousOf(withNewer, 'w-1', undefined, bTime, 'V-N').evaluation?.id, 'EA');
const prior = previousOf(hist, 'w-1', bPhoto, now);
assert.equal(Math.round(courseComparison(prior, bPhoto, bTime).percent!), -12);
const otherMethod = { ...bPhoto, verification: { ...bPhoto.verification!, referenceMethod: 'Phần mềm đo trên ảnh' } };
const different = courseComparison(prior, otherMethod, bTime);
assert.equal(different.percent, null);
assert.match(different.warning!, /khác nhau/);
const noMethod = {
  ...bPhoto,
  measureMethod: 'Thước giấy',
  verification: { ...bPhoto.verification!, referenceMethod: null },
};
assert.equal(courseComparison(prior, noMethod, bTime).percent, null);
assert.equal(courseComparison({ ...prior, area: 0 }, bPhoto, bTime).percent, null);
assert.equal(courseComparison(prior, bPhoto, null).percent, null);
assert.equal(
  previousOf({ ...hist, evaluations: [{ ...hist.evaluations[0], areaCm2: null }] }, 'w-1', bPhoto, now).area,
  null,
);
for (const change of [{ replacedBy: 'B' }, { patientId: 'p-2' }, { captureSetId: 'set-b' }]) {
  const data = { ...hist, images: [{ ...img_('A'), ...change }, bPhoto] };
  assert.equal(previousOf(data, 'w-1', { ...bPhoto, captureSetId: 'set-b' }, now).image, undefined);
}

// Hai lần lưu liên tiếp trong khi chưa có mã nháp. Lỗi giữa hàng đợi không làm mất lần sửa cuối.
const writer = createDraftWriter(null);
const writes: (string | null)[] = [];
const firstSave = writer.write(async (id) => {
  writes.push(id);
  return 'saved';
});
const failed = writer.write(async (id) => {
  writes.push(id);
  throw new Error('Không ghi được');
});
const lastSave = writer.write(async (id) => {
  writes.push(id);
  return id!;
});
assert.ok(writer.hasDraft());
assert.equal(await firstSave, 'saved');
await assert.rejects(failed, /Không ghi được/);
assert.equal(await writer.drain(), 'saved');
assert.equal(await lastSave, 'saved');
assert.deepEqual(writes, [null, 'saved', 'saved']);

console.log('criteriaAssessment: đạt');

{
  const sections = img({
    frameFit: 'beyond',
    areaCm2: null,
    capture: { framing: { mode: 'sections', whole: false } } as WoundImage['capture'],
  });
  const area = crit('size-area');
  for (const status of ['not_measured', 'unable'] as const) {
    const ef = effective(
      area,
      { entries: { 'size-area': { status, value: null } } },
      { image: sections, hasPrevious: false },
    );
    assert.equal(ef.status, status);
    assert.equal(ef.value, null);
    assert.equal(resultText(ef, area), status === 'not_measured' ? 'Chưa có số đo' : 'Không thể đo');
  }
}

// Tái khám: chỉ xác nhận lại mô tả tương thích, không coi thứ tự chọn là thay đổi.
{
  const saved = privateForm.criteria!;
  const result = (id: string) => saved.results.find((x) => x.criterionId === id)!;
  const exu = crit('exu-amount');
  const prev = result(exu.id);
  const version = saved.catalogVersion;
  const reused = reuseDescription(exu, prev, version, 'prior')!;
  assert.deepEqual(reused, { status: 'no_sign', value: 'none', source: 'manual', reusedFrom: 'prior' });
  assert.equal(reuseDescription(exu, prev, version + 1, 'prior'), null);
  assert.equal(reuseDescription(exu, { ...prev, status: 'unable' }, version, 'prior'), null);
  assert.equal(
    reuseDescription({ ...exu, options: exu.options!.map((o) => ({ ...o, inactive: true })) }, prev, version, 'prior'),
    null,
  );
  for (const id of ['sym-pain', 'sym-infection', 'bed-gran-pct', 'size-area', 'course-progress'])
    assert.equal(reuseDescription(crit(id), result(id), version, 'prior'), null);
  const context = { image: im, hasPrevious: true };
  assert.equal(compareCriterion(exu, effective(exu, d0, context), prev, version), null);
  assert.equal(compareCriterion(exu, effective(exu, dNone, context), prev, version), 'same');
  assert.equal(compareCriterion(exu, effective(exu, dLow, context), prev, version), 'changed');
  const skin = crit('peri-skin');
  const old = { ...result(skin.id), status: 'assessed' as const, value: ['dry', 'callus'] };
  const nowSkin = effective(skin, { entries: { [skin.id]: entryFor(skin, ['callus', 'dry']) } }, context);
  assert.equal(compareCriterion(skin, nowSkin, old, version), 'same');
  assert.equal(compareCriterion(skin, nowSkin, old, version + 1), null);
  const updated = { ...full, entries: { ...full.entries, [exu.id]: reused } };
  const savedDraft = applySaveCriteriaDraft(
    base,
    { woundId: 'w-1', criteria: updated, imageId: 'IMG1', visitId: 'V-1' },
    { actor: doctor, now, ids: { draftId: 'REUSE', evaluationId: 'NEW' } },
  );
  const final = applyFinalizeCriteria(savedDraft.data, 'REUSE', { actor: doctor, now, today }).data.evaluations[0]
    .criteria!;
  assert.equal(draftFromAssessment(final, DEFAULT_CATALOG).entries[exu.id].reusedFrom, 'prior');
  assert.equal(final.results.find((r) => r.criterionId === 'exu-type')?.status, 'not_applicable');
}

// ---- V1.0 mới. Độ sâu cm theo điều kiện, tỷ lệ mô đi theo loại mô bác sĩ chọn, tiến triển "Đã liền" ----
{
  const v1 = (id: string) => TRIAL_CATALOG.criteria.find((x) => x.id === id)!;
  const one = (value: string) => ({ status: 'assessed' as const, value, source: 'manual' as const });
  const none = { image: undefined, hasPrevious: false };
  const depth = (entries: CriteriaDraft['entries']) => effective(v1('size-depth'), { entries }, none).status;
  assert.equal(depth({}), 'not_applicable');
  assert.equal(
    depth({
      'size-undermining': { status: 'no_sign', value: 'none', source: 'manual' },
      'size-depth-class': one('superficial'),
    }),
    'not_applicable',
  );
  assert.equal(depth({ 'size-undermining': one('present') }), 'empty');
  assert.equal(depth({ 'size-depth-class': one('full') }), 'empty');
  assert.equal(depth({ 'size-depth-class': one('deep') }), 'empty');
  const missing = (entries: CriteriaDraft['entries']) =>
    draftProblems(
      TRIAL_CATALOG,
      { ...newCriteriaDraft(TRIAL_CATALOG), entries },
      { ...none, today: '2026-12-26', measureNow: null, tissueNow: null },
    ).map((x) => x.criterionId);
  assert.ok(missing({ 'size-depth-class': one('full') }).includes('size-depth'));
  assert.ok(
    !missing({ 'size-depth-class': one('full'), 'size-depth': { status: 'unable', value: null } }).includes(
      'size-depth',
    ),
  );
  assert.ok(!missing({}).some((x) => x?.endsWith('-pct')), 'tỷ lệ mô không bắt buộc');

  const im = (confirmed: boolean) =>
    ({
      id: 'i',
      label: { outline },
      tissue: {
        version: 1,
        regions: [
          {
            id: 'R1',
            tissue: 'granulation',
            polygon: [
              [0.2, 0.2],
              [0.4, 0.2],
              [0.4, 0.6],
              [0.2, 0.6],
            ],
          },
        ],
        ...(confirmed ? { confirmedAt: '2026-12-26T00:00:00.000Z', confirmedBy: 'bs', confirmedVersion: 1 } : {}),
      },
    }) as unknown as WoundImage;
  const image = im(false),
    ctx = { image, hasPrevious: false, comp: compositionOf(image) };
  assert.equal(
    effective(v1('bed-gran-pct'), { entries: {} }, ctx).status,
    'empty',
    'chưa chọn loại mô thì tỷ lệ chỉ là tạm tính',
  );
  const picked = {
    entries: {
      'bed-tissue': { status: 'assessed' as const, value: ['granulation', 'necrotic'], source: 'manual' as const },
    },
  };
  const pct = effective(v1('bed-gran-pct'), picked, ctx);
  assert.equal(pct.source, 'region_estimate');
  near(pct.value as number, 50);
  assert.equal(
    effective(v1('bed-necrotic-pct'), picked, ctx).status,
    'empty',
    'thấy mô nhưng chưa vẽ vùng thì không có tỷ lệ',
  );
}

// ---- V1.1: điều kiện theo loại mô, câu nhắc hai câu không khớp, độ sâu theo mm ----
{
  const v = (id: string) => TRIAL_CATALOG.criteria.find((x) => x.id === id)!;
  const one = (value: string) => ({ status: 'assessed' as const, value, source: 'manual' as const });
  const many = (...value: string[]) => ({ status: 'assessed' as const, value, source: 'manual' as const });
  const ctx = { image: undefined, hasPrevious: false };
  const necrotic = (entries: CriteriaDraft['entries']) => effective(v('bed-necrotic-type'), { entries }, ctx).status;
  assert.equal(necrotic({}), 'not_applicable');
  assert.equal(necrotic({ 'bed-tissue': many('granulation') }), 'not_applicable');
  assert.equal(necrotic({ 'bed-tissue': many('granulation', 'slough') }), 'empty');
  const image = {
    id: 'i',
    label: { outline },
    tissue: {
      version: 1,
      regions: [
        {
          id: 'R1',
          tissue: 'slough',
          polygon: [
            [0.2, 0.2],
            [0.4, 0.2],
            [0.4, 0.6],
          ],
        },
      ],
      confirmedAt: '2026-12-26T00:00:00.000Z',
      confirmedBy: 'bs',
      confirmedVersion: 1,
    },
  } as unknown as WoundImage;
  assert.equal(
    effective(v('bed-necrotic-type'), { entries: {} }, { image, hasPrevious: false }).status,
    'empty',
    'vùng giả mạc đã xác nhận cũng mở câu loại hoại tử',
  );

  const notes = (entries: CriteriaDraft['entries']) =>
    mismatches(V11_CATALOG, { ...newCriteriaDraft(V11_CATALOG), entries }, ctx);
  assert.deepEqual(notes({}), {});
  assert.ok(notes({ 'size-edge': one('attached'), 'size-undermining': one('present') })['size-undermining']);
  assert.deepEqual(notes({ 'size-edge': one('rolled'), 'size-undermining': one('present') }), {});
  const intact = { status: 'no_sign' as const, value: ['intact'], source: 'manual' as const };
  const noSigns = { status: 'no_sign' as const, value: ['none_observed'], source: 'manual' as const };
  assert.match(notes({ 'peri-skin': intact, 'sym-infection': many('warmth') })['sym-infection'], /da lành/);
  assert.deepEqual(notes({ 'peri-skin': intact, 'sym-infection': many('fever') }), {});
  assert.match(
    notes({ 'exu-amount': one('low'), 'exu-type': one('purulent'), 'sym-infection': noSigns })['sym-infection'],
    /có mủ/,
  );
  assert.deepEqual(
    notes({ 'exu-amount': one('none'), 'exu-type': one('purulent'), 'sym-infection': noSigns }),
    {},
    'câu tính chất dịch đang ẩn thì không nhắc',
  );

  assert.deepEqual(toggleOption(v('sym-infection'), ['erythema_near', 'fever'], 'erythema_2cm'), [
    'fever',
    'erythema_2cm',
  ]);

  const depth = v('size-depth');
  assert.equal(resultText({ status: 'assessed', value: 0.7, unit: 'cm' }, depth), '7 mm');
  assert.equal(resultText({ status: 'assessed', value: 0.35, unit: 'cm' }, depth), '3,5 mm');
  assert.equal(mmToCm(7), 0.7);
  assert.equal(cmToMm(mmToCm(12.5)), 12.5);
  assert.match(valueProblem(depth, { status: 'assessed', value: 31 })!, /từ 0 mm đến 300 mm/);
}

// ---- V1.2: mủ trong dấu hiệu nhiễm trùng, độ sâu và hướng hốc, dài rộng từ đường viền ----
{
  const v = (id: string, cat = TRIAL_CATALOG) => cat.criteria.find((x) => x.id === id)!;
  const one = (value: string) => ({ status: 'assessed' as const, value, source: 'manual' as const });
  const many = (...value: string[]) => ({ status: 'assessed' as const, value, source: 'manual' as const });
  const noSigns = { status: 'no_sign' as const, value: ['none_observed'], source: 'manual' as const };
  const ctx = { image: undefined, hasPrevious: false };
  const pus = { 'exu-amount': one('low'), 'exu-type': one('purulent') };
  const clear = { 'exu-amount': one('low'), 'exu-type': one('serous') };
  const signs = (entries: CriteriaDraft['entries'], cat = TRIAL_CATALOG) => {
    const e = effective(v('sym-infection', cat), { entries }, ctx);
    return [e.status, e.value];
  };
  assert.deepEqual(signs(pus), ['assessed', ['purulent']], 'có mủ thì tự ghi');
  assert.deepEqual(signs({ ...pus, 'sym-infection': noSigns }), ['assessed', ['purulent']]);
  assert.deepEqual(signs({ ...pus, 'sym-infection': many('fever') }), ['assessed', ['fever', 'purulent']]);
  assert.deepEqual(signs({ ...clear, 'sym-infection': many('purulent') }), ['empty', null], 'đổi sang dịch trong');
  assert.deepEqual(signs({ ...clear, 'sym-infection': noSigns }), ['no_sign', ['none_observed']]);
  assert.deepEqual(signs({ 'sym-infection': many('purulent') }), ['assessed', ['purulent']], 'chưa rõ dịch');
  assert.deepEqual(signs({ ...pus, 'sym-infection': { status: 'unable', value: null } }), ['unable', null]);
  assert.deepEqual(signs({ ...pus, 'sym-infection': noSigns }, V11_CATALOG), ['no_sign', ['none_observed']], 'V1.1');

  const asked = (id: string, state: string) =>
    effective(v(id), { entries: { 'size-undermining': one(state) } }, ctx).status;
  assert.equal(asked('size-undermining-depth', 'present'), 'empty');
  assert.equal(asked('size-undermining-clock', 'present'), 'empty');
  assert.equal(asked('size-undermining-clock', 'none'), 'not_applicable');
  const clock = v('size-undermining-clock');
  assert.equal(resultText({ status: 'assessed', value: 3, unit: null }, clock), '3 giờ');
  assert.ok(valueProblem(clock, { status: 'assessed', value: 13 }));
  assert.equal(resultText({ status: 'assessed', value: 0.8, unit: 'cm' }, v('size-undermining-depth')), '8 mm');

  // 1000 điểm ảnh là 100 mm. Hình chữ nhật 40 × 30 mm: dài nhất là đường chéo 50 mm, rộng vuông góc 2 × 24 mm.
  const image = {
    id: 'i',
    label: {
      outline: [
        [0.2, 0.2],
        [0.6, 0.2],
        [0.6, 0.5],
        [0.2, 0.5],
      ],
    },
    stamp: {
      status: 'stamp_unvalidated',
      homography: [0.1, 0, 0, 0, 0.1, 0, 0, 0, 1],
      imageWidth: 1000,
      imageHeight: 1000,
    },
    stampEstimate: { areaCm2: 12 },
    stampReview: { accepted: true, areaCm2: 12 },
  } as unknown as WoundImage;
  assert.deepEqual([linkedValue('measure.length', image).value, linkedValue('measure.width', image).value], [5, 4.8]);
  const value = (im: WoundImage) => linkedValue('measure.length', im).value;
  assert.equal(value({ ...image, stampReview: { ...image.stampReview!, accepted: false } }), null, 'chưa duyệt viền');
  assert.equal(value({ ...image, capture: { framing: { mode: 'planes', whole: true } } } as never), null, 'hai mặt');
  const rows = (im: WoundImage | undefined, cat = TRIAL_CATALOG) =>
    reviewValues(cat, newCriteriaDraft(cat), { image: im, hasPrevious: false }).map((r) => r.criterionId);
  assert.ok(rows(image).includes('size-length') && rows(image).includes('size-width'));
  assert.ok(!rows(undefined).includes('size-length'), 'không có số thì không ghi dòng trống');
  assert.ok(!rows(image, V11_CATALOG).includes('size-length'), 'phiếu V1.1 giữ nguyên');
}
