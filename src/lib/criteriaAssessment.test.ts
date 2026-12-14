// Chạy: node src/lib/criteriaAssessment.test.ts
// 14/12/2026: phiếu 6 bước đồng bộ Scan & Marking: tỷ lệ vùng mô hình học (hợp, trong đường bao, không chuẩn hóa),
// giá trị liên kết một nguồn, trạng thái tách bạch, nháp giữ phiên bản danh mục, xác nhận lại khi đường bao đổi, chống lưu trùng.
import assert from 'node:assert/strict';
import { applyCatalogEdit, currentCatalog, DEFAULT_CATALOG } from './criteriaCatalog.ts';
import {
  applyFinalizeCriteria, applySaveCriteriaDraft, compositionOf, confirmedArea, draftProblems, effective, entryFor, linkedValue, measureVersionOf,
  newCriteriaDraft, resultText, tissueComposition, tissueVersionOf, toggleOption, type CriteriaDraft,
} from './criteriaAssessment.ts';
import type { AppData, WoundImage } from './types.ts';

type P = [number, number];
const sq = (x: number, y: number, s: number): P[] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
const near = (a: number | null, b: number, tol = 1) => assert.ok(a !== null && Math.abs(a - b) <= tol, `${a} ≈ ${b}`);
const outline = sq(0.2, 0.2, 0.4); // diện tích 0,16

// ---- Tỷ lệ mô ----
// Một vùng mô hạt phủ nửa trái: 50%.
let c = tissueComposition(outline, [{ id: 'R1', tissue: 'granulation', polygon: [[0.2, 0.2], [0.4, 0.2], [0.4, 0.6], [0.2, 0.6]] }])!;
near(c.pct.granulation, 50);
assert.equal(c.pct.necrotic, null, 'loại chưa có vùng là chưa gán, không phải 0');
near(c.coverage, 50);
// Hai vùng cùng loại chồng nhau: hợp, không cộng trùng (25% + 25% chồng 12,5% = 37,5%).
c = tissueComposition(outline, [
  { id: 'R1', tissue: 'granulation', polygon: [[0.2, 0.2], [0.4, 0.2], [0.4, 0.4], [0.2, 0.4]] },
  { id: 'R2', tissue: 'granulation', polygon: [[0.3, 0.2], [0.5, 0.2], [0.5, 0.4], [0.3, 0.4]] },
])!;
near(c.pct.granulation, 37.5);
assert.equal(c.overlap, 0);
// Vùng nằm một nửa ngoài đường bao: chỉ tính phần trong (25%), báo phần ngoài.
c = tissueComposition(outline, [{ id: 'R1', tissue: 'necrotic', polygon: [[0.0, 0.2], [0.4, 0.2], [0.4, 0.4], [0.0, 0.4]] }])!;
near(c.pct.necrotic, 25);
near(c.outside, 50, 2);
// Hai loại chồng nhau: mỗi loại tính đủ phần của mình, báo phần chồng lấn; không chuẩn hóa tổng về 100.
c = tissueComposition(outline, [
  { id: 'R1', tissue: 'granulation', polygon: sq(0.2, 0.2, 0.4) },
  { id: 'R2', tissue: 'slough', polygon: [[0.2, 0.2], [0.4, 0.2], [0.4, 0.6], [0.2, 0.6]] },
])!;
near(c.pct.granulation, 100);
near(c.pct.slough, 50);
near(c.overlap, 50);
assert.equal(tissueComposition([[0.1, 0.1], [0.2, 0.2]], []), null);

// ---- Ảnh và liên kết ----
const img = (over: Partial<WoundImage> = {}): WoundImage => ({
  id: 'IMG1', woundId: 'w-1', patientId: 'p-1', uri: null, ext: 'jpg', filename: 'a.jpg', captureDate: '2026-12-14', uploadDate: '2026-12-14', uploadedBy: 'u-bs1',
  source: 'doctor', areaCm2: 4.2, measureMethod: 'Thước giấy', status: 'labeled', history: [], frameFit: 'within',
  verification: { status: 'match', referenceAreaCm2: 4.2, referenceMethod: 'Thước giấy', by: 'u-bs1', at: '2026-12-14T01:00:00.000Z' },
  label: { outline, outlineSource: 'manual' }, dims: { lengthCm: 3, widthCm: 2, method: 'Thước giấy' },
  capture: { automaticMeasurement: { areaCm2: 5.1, status: 'estimated_unvalidated' } } as never,
  tissue: { regions: [{ id: 'R1', tissue: 'granulation', polygon: [[0.2, 0.2], [0.4, 0.2], [0.4, 0.6], [0.2, 0.6]] }], version: 1, updatedAt: '', updatedBy: 'u-bs1' },
  ...over,
});
const im = img();
// Diện tích một nguồn: số bác sĩ xác nhận, không phải số AI.
assert.equal(confirmedArea(im).value, 4.2);
assert.equal(linkedValue('measure.area', im).source, 'measure_confirmed');
assert.equal(linkedValue('measure.length', im).value, 3);
// Chưa hiệu chuẩn: có đường đo trên ảnh nhưng không quy đổi sang cm, không tạo số giả.
const noDims = img({ dims: undefined, lines: { length: { a: [0.2, 0.4], b: [0.6, 0.4] }, width: null, at: '', by: '' } });
assert.equal(linkedValue('measure.length', noDims).value, null);
assert.match(linkedValue('measure.length', noDims).note, /chưa hiệu chuẩn/);
// Ảnh một phần: dùng số đo độc lập, không tính tỷ lệ mô.
const partial = img({ frameFit: 'beyond', independentArea: { areaCm2: 30, method: 'Thước giấy', source: 'independent', confirmedBy: 'u-bs1', confirmedAt: '' } });
assert.equal(confirmedArea(partial).value, 30);
assert.equal(compositionOf(partial), null);
// Không có AI: vẫn đánh giá được (diện tích từ bác sĩ).
assert.equal(linkedValue('measure.area', img({ capture: undefined })).value, 4.2);
// Tỷ lệ mô: mô hạt 50% từ vùng; mô hoại tử chưa gán.
near(linkedValue('tissue.granulation', im).value, 50);
assert.equal(linkedValue('tissue.necrotic', im).value, null);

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
assert.deepEqual([effective(crit('bed-necrotic-pct'), dNo, ctx).status, effective(crit('bed-necrotic-pct'), dNo, ctx).value], ['no_sign', null]);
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
const now = '2026-12-14T03:00:00.000Z', today = '2026-12-14';
const base = {
  accounts: [], patients: [{ id: 'p-1', code: 'BN001', doctorId: 'u-bs1' }], wounds: [{ id: 'w-1', patientId: 'p-1', code: 'VT01', location: 'Gót chân', status: 'active' }],
  images: [im], evaluations: [], evaluationDrafts: [], visits: [{ id: 'V-1', patientId: 'p-1', code: 'LK01', startedAt: now, startedBy: 'u-bs1' }],
} as unknown as AppData;
assert.throws(() => applySaveCriteriaDraft(base, { woundId: 'w-1', criteria: d0, imageId: 'IMG1', visitId: 'V-1' }, { actor: other, now, ids: { draftId: 'D1', evaluationId: 'E1' } }), /bác sĩ phụ trách/);
const full: CriteriaDraft = {
  ...d0, step: 6, symptomSource: 'doctor_exam', followUp: 'continue', reviewDate: 'undetermined', visibleToPatient: false,
  ack: { measure: measureVersionOf(im), tissue: tissueVersionOf(im) },
  entries: {
    'size-edge': entryFor(crit('size-edge'), 'attached'), 'bed-necrotic-pct': { status: 'no_sign', value: null },
    'exu-amount': entryFor(crit('exu-amount'), 'none'), 'peri-skin': entryFor(crit('peri-skin'), ['intact']),
    'peri-erythema': entryFor(crit('peri-erythema'), false), 'peri-edema': entryFor(crit('peri-edema'), true),
    'sym-pain': entryFor(crit('sym-pain'), 0), 'sym-infection': entryFor(crit('sym-infection'), ['none_observed']),
  },
};
let r = applySaveCriteriaDraft(base, { woundId: 'w-1', criteria: { ...full, step: 2 }, imageId: 'IMG1', visitId: 'V-1' }, { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } });
assert.equal(r.data.evaluationDrafts![0].criteria!.step, 2, 'mở lại nháp tiếp tục đúng bước');
assert.equal(r.data.evaluations.length, 0, 'nháp không phải lần khám');
// Lưu lại: cập nhật đúng nháp (không tạo nháp thứ hai).
r = applySaveCriteriaDraft(r.data, { woundId: 'w-1', criteria: full, imageId: 'IMG1', visitId: 'V-1' }, { actor: doctor, now, ids: { draftId: 'D2', evaluationId: 'E2' } });
assert.equal(r.data.evaluationDrafts!.length, 1);
assert.equal(r.draftId, 'D1');
// Nháp giữ phiên bản danh mục lúc mở dù quản trị viên đã phát hành phiên bản mới.
const admin = { id: 'u-qt', role: 'admin', locked: false } as never;
const bumped = applyCatalogEdit(r.data, { type: 'update', id: 'size-depth', patch: { name: 'Độ sâu (cm)' } }, { actor: admin, now }).data;
assert.equal(currentCatalog(bumped).version, 2);
const r2 = applySaveCriteriaDraft(bumped, { woundId: 'w-1', criteria: { ...full, version: 2 }, imageId: 'IMG1', visitId: 'V-1' }, { actor: doctor, now, ids: { draftId: 'D9', evaluationId: 'E9' } });
assert.equal(r2.data.evaluationDrafts![0].criteria!.version, 1);

// Sửa đường bao sau khi đã nhập: tỷ lệ tự tính lại và phải xác nhận lại.
const moved = { ...r2.data, images: [img({ label: { outline: sq(0.2, 0.2, 0.2), outlineSource: 'manual' } })] };
const pm = draftProblems(DEFAULT_CATALOG, full, { image: moved.images[0], hasPrevious: false, today, measureNow: measureVersionOf(moved.images[0]), tissueNow: tissueVersionOf(moved.images[0]) });
assert.ok(pm.some((p) => /xác nhận lại kết quả đo/.test(p.message)));
near(linkedValue('tissue.granulation', moved.images[0]).value, 100);
assert.throws(() => applyFinalizeCriteria(moved, 'D1', { actor: doctor, now, today }), /xác nhận lại/);

// Thiếu tiêu chí bắt buộc: không lưu, nháp còn nguyên.
const missing = applySaveCriteriaDraft(r2.data, { woundId: 'w-1', criteria: { ...full, entries: { ...full.entries, 'sym-pain': { status: 'empty', value: null } } }, imageId: 'IMG1', visitId: 'V-1' }, { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } }).data;
assert.throws(() => applyFinalizeCriteria(missing, 'D1', { actor: doctor, now, today }), /Mức đau/);

// Lưu chính thức: đúng một phiếu, kết quả từng tiêu chí có phiên bản, nguồn, trạng thái, người xác nhận, ảnh, phiên bản đo.
const f = applyFinalizeCriteria(r2.data, 'D1', { actor: doctor, now, today });
assert.equal(f.duplicate, false);
assert.equal(f.data.evaluations.length, 1);
assert.equal(f.data.evaluationDrafts!.length, 0);
const ev = f.data.evaluations[0];
assert.equal(ev.id, 'E1');
assert.equal(ev.visitId, 'V-1');
assert.equal(ev.areaCm2, 4.2);
assert.equal(ev.criteria!.catalogVersion, 1);
assert.equal(ev.criteria!.results.length, 25);
const res = (id: string) => ev.criteria!.results.find((x) => x.criterionId === id)!;
assert.deepEqual([res('size-area').value, res('size-area').source, res('size-area').status], [4.2, 'measure_confirmed', 'assessed']);
assert.equal(res('size-area').measureVersion, measureVersionOf(im));
assert.equal(res('bed-gran-pct').source, 'tissue_label');
assert.equal(res('bed-gran-pct').tissueVersion, 1);
assert.deepEqual([res('bed-necrotic-pct').status, res('bed-necrotic-pct').value], ['no_sign', null]);
assert.equal(res('bed-epi-pct').status, 'empty');
assert.equal(res('exu-type').status, 'not_applicable');
assert.deepEqual([res('peri-erythema').status, res('peri-erythema').value], ['no_sign', false]);
assert.deepEqual([res('sym-pain').status, res('sym-pain').value], ['assessed', 0], 'đau 0 là giá trị, không phải không ghi nhận');
assert.equal(res('size-depth').status, 'empty');
assert.equal(res('course-progress').value, 'insufficient');
assert.equal(ev.trend, 'insufficient');
assert.equal(res('size-area').confirmedBy, 'u-bs1');
assert.equal(ev.severity, undefined, 'không tự phân loại mức độ');
// Ảnh, đường bao, vùng mô không bị sửa.
assert.deepEqual(f.data.images, r2.data.images);
// Bấm lưu lần hai: không tạo phiếu trùng.
const again = applyFinalizeCriteria({ ...f.data, evaluationDrafts: r2.data.evaluationDrafts }, 'D1', { actor: doctor, now, today });
assert.equal(again.duplicate, true);
assert.equal(again.data.evaluations.length, 1);

// Nguồn triệu chứng: bệnh nhân cung cấp ghi nguồn "patient" cho tiêu chí triệu chứng.
const pr = applySaveCriteriaDraft(base, { woundId: 'w-1', criteria: { ...full, symptomSource: 'patient_app' }, imageId: 'IMG1', visitId: null }, { actor: doctor, now, ids: { draftId: 'D3', evaluationId: 'E3' } });
const pf = applyFinalizeCriteria(pr.data, 'D3', { actor: doctor, now, today });
assert.equal(pf.data.evaluations[0].criteria!.results.find((x) => x.criterionId === 'sym-pain')!.source, 'patient');
assert.equal(pf.data.evaluations[0].criteria!.results.find((x) => x.criterionId === 'size-edge')!.source, 'manual');

console.log('criteriaAssessment: đạt');
