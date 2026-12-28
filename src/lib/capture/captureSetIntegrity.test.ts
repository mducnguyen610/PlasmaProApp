// Chạy: node src/lib/capture/captureSetIntegrity.test.ts
// P0-01 diện tích cũ sau khi đổi ảnh đại diện, P0-02 ảnh bổ sung không là nguồn đánh giá,
// P0-03 một phiếu có hiệu lực cho mỗi bộ ảnh, VII phân quyền và dữ liệu nghiên cứu.
// Mỗi ca chạy độc lập; ca lỗi được ghi lại và tệp kết thúc với mã lỗi (để ghi được "trước khi sửa" và "sau khi sửa").
import { applyShareEvaluation } from '../assessment/shareEvaluation.ts';
import { doctorInProgress } from '../roles/inProgress.ts';
import { trainingImages } from '../images/imageLabel.ts';
import { barcodeOwner } from '../patient/barcode.ts';
import { researchLabels, researchCsv } from '../research/research.ts';
import { coverImage } from '../images/woundImages.ts';
import { missingMeasure } from '../assessment/assessmentMeasurement.ts';
import { evaluationList } from '../assessment/evaluationList.ts';
import assert from 'node:assert/strict';
import { progressInput } from '../wound/areaProgress.ts';
import { applyImageMarks, exportReasons } from './captureRecord.ts';
import * as CS from './captureSet.ts';
import * as CA from '../assessment/criteriaAssessment.ts';
import { DEFAULT_CATALOG } from '../assessment/criteriaCatalog.ts';
import { completedWithVersion, usageStats } from '../research/criteriaSurvey.ts';
import { woundVisits } from '../wound/visits.ts';
import type { Account, AppData, CaptureSet, Evaluation, WoundImage } from '../types.ts';

let pass = 0;
const fails: string[] = [];
const t = (name: string, fn: () => void) => {
  try {
    fn();
    pass++;
    console.log('ok', name);
  } catch (e) {
    fails.push(name);
    console.log('LỖI', name, '|', e instanceof Error ? e.message.split('\n')[0] : String(e));
  }
};
// Hàm mới chưa có ở mã trước khi sửa: gọi qua bảng để ca lỗi đúng chỗ thay vì dừng cả tệp.
const fn = <T>(mod: Record<string, unknown>, name: string): T => {
  const f = mod[name];
  if (typeof f !== 'function') throw new Error(`chưa có hàm ${name}`);
  return f as T;
};

type P = [number, number];
const sq = (x: number, y: number, s: number): P[] => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
];
const outline = sq(0.2, 0.2, 0.4);
const doctor: Account = { id: 'u-bs1', role: 'doctor', name: 'BS A', username: 'a', locked: false };
const other: Account = { id: 'u-bs2', role: 'doctor', name: 'BS B', username: 'b', locked: false };
const now = '2026-12-16T03:00:00.000Z',
  today = '2026-12-16';

const measured = (id: string, area: number, over: Partial<WoundImage> = {}): WoundImage => ({
  id,
  woundId: 'w-1',
  patientId: 'p-1',
  uri: null,
  ext: 'jpg',
  filename: `${id}.jpg`,
  captureDate: today,
  uploadDate: today,
  uploadedBy: 'u-bs1',
  source: 'doctor',
  areaCm2: area,
  measureMethod: 'Thước giấy',
  status: 'labeled',
  history: [],
  frameFit: 'within',
  visitId: 'V-1',
  captureSetId: 'cs-1',
  verification: { status: 'match', referenceAreaCm2: area, referenceMethod: 'Thước giấy', by: 'u-bs1', at: now },
  label: { outline, outlineSource: 'manual' },
  dims: { lengthCm: 3, widthCm: 2, method: 'Thước giấy' },
  tissue: {
    regions: [{ id: 'R1', tissue: 'granulation', polygon: sq(0.2, 0.2, 0.4) }],
    version: 1,
    confirmedVersion: 1,
    updatedAt: now,
    updatedBy: 'u-bs1',
  },
  ...over,
});
const raw = (id: string, seq: number, over: Partial<WoundImage> = {}): WoundImage => ({
  id,
  woundId: 'w-1',
  patientId: 'p-1',
  uri: null,
  ext: 'jpg',
  filename: `${id}.jpg`,
  captureDate: today,
  uploadDate: today,
  uploadedBy: 'u-bs1',
  source: 'doctor',
  areaCm2: null,
  status: 'unlabeled',
  history: [],
  visitId: 'V-1',
  captureSetId: 'cs-1',
  setSeq: seq,
  setRole: 'supporting',
  ...over,
});
const set0: CaptureSet = {
  id: 'cs-1',
  patientId: 'p-1',
  woundId: 'w-1',
  visitId: 'V-1',
  doctorId: 'u-bs1',
  imageIds: ['IMG-A', 'IMG-B', 'IMG-C'],
  representativeImageId: 'IMG-A',
  status: 'complete',
  createdAt: now,
  updatedAt: now,
};
const base = (): AppData =>
  ({
    accounts: [doctor, other],
    patients: [
      { id: 'p-1', code: 'BN001', doctorId: 'u-bs1', researchConsent: true, createdAt: today } as never,
      { id: 'p-2', code: 'BN002', doctorId: 'u-bs1', createdAt: today } as never,
    ],
    wounds: [
      { id: 'w-1', patientId: 'p-1', code: 'VT01', location: 'Gót chân', startDate: today, status: 'active' },
      { id: 'w-2', patientId: 'p-1', code: 'VT02', location: 'Mu bàn chân', startDate: today, status: 'active' },
    ],
    criteriaCatalogs: [DEFAULT_CATALOG],
    images: [
      measured('IMG-A', 8, { setSeq: 1, setRole: 'representative' }),
      raw('IMG-B', 2),
      raw('IMG-C', 3),
      // Ảnh của vết khác và của lần khám khác (để thử chọn sai nguồn).
      measured('IMG-W2', 3, { woundId: 'w-2', captureSetId: undefined, visitId: 'V-1' }),
      measured('IMG-OLD', 5, { captureSetId: undefined, visitId: undefined, captureDate: '2026-12-01' }),
    ],
    evaluations: [],
    evaluationDrafts: [],
    captureSets: [set0],
    visits: [
      { id: 'V-1', patientId: 'p-1', code: 'LK02', startedAt: now, startedBy: 'u-bs1' },
      { id: 'V-0', patientId: 'p-1', code: 'LK01', startedAt: '2026-12-01T02:00:00.000Z', startedBy: 'u-bs1' },
    ],
    plans: [],
    devices: [],
    sessions: [],
    sessionNotes: [],
    reports: [],
    syncErrors: [],
    counters: { image: 9, patient: 2 },
  }) as unknown as AppData;

const crit = (id: string) => DEFAULT_CATALOG.criteria.find((c) => c.id === id)!;
const fullDraft = (image: WoundImage): CA.CriteriaDraft => ({
  version: DEFAULT_CATALOG.version,
  step: 6,
  symptomSource: 'doctor_exam',
  followUp: 'continue',
  reviewDate: 'undetermined',
  visibleToPatient: false,
  ack: { measure: CA.measureVersionOf(image), tissue: CA.tissueVersionOf(image) },
  entries: {
    'size-edge': CA.entryFor(crit('size-edge'), 'attached'),
    'bed-necrotic-pct': { status: 'no_sign', value: null },
    'exu-amount': CA.entryFor(crit('exu-amount'), 'none'),
    'peri-skin': CA.entryFor(crit('peri-skin'), ['intact']),
    'peri-erythema': CA.entryFor(crit('peri-erythema'), false),
    'peri-edema': CA.entryFor(crit('peri-edema'), true),
    'sym-pain': CA.entryFor(crit('sym-pain'), 0),
    'sym-infection': CA.entryFor(crit('sym-infection'), ['none_observed']),
  },
});
const img = (d: AppData, id: string) => d.images.find((i) => i.id === id)!;
const set = (d: AppData) => d.captureSets!.find((s) => s.id === 'cs-1')!;
const visitV1 = (d: AppData) => woundVisits('w-1', d.images, d.evaluations, d.visits).find((v) => v.key === 'V-1')!;
/** Nháp rồi hoàn tất một phiếu trên ảnh (mã nháp, mã phiếu riêng). */
const assess = (d: AppData, imageId: string, k: string, actor = doctor): { data: AppData; evaluationId: string } => {
  const s = CA.applySaveCriteriaDraft(
    d,
    { woundId: 'w-1', criteria: fullDraft(img(d, imageId)), imageId, visitId: 'V-1' },
    { actor, now, ids: { draftId: 'D-' + k, evaluationId: 'E-' + k } },
  );
  const f = CA.applyFinalizeCriteria(s.data, s.draftId, { actor, now, today });
  return { data: f.data, evaluationId: f.evaluationId };
};
/** Đo ảnh bằng công cụ chung (đường viền, diện tích bác sĩ đo). */
const measure = (d: AppData, imageId: string, area: number | null, extra: Record<string, unknown> = {}) =>
  applyImageMarks(
    d,
    {
      imageId,
      frameFit: 'within',
      target: null,
      head: null,
      outline: { points: sq(0.1, 0.1, 0.4), source: 'manual' },
      verification: area === null ? null : { status: 'match', referenceAreaCm2: area, referenceMethod: 'Thước giấy' },
      lines: null,
      dims: area === null ? null : { lengthCm: 3, widthCm: 2, method: 'Thước giấy' },
      tissue:
        area === null
          ? { regions: [], confirm: false }
          : { regions: [{ id: 'R1', tissue: 'granulation', polygon: sq(0.1, 0.1, 0.4) }], confirm: true },
      ...extra,
    } as never,
    { actor: doctor, now },
  );
const change = (d: AppData, to: string, actor: Account = doctor) =>
  CS.applyChangeRepresentative(d, 'cs-1', to, { actor, now });
const unchanged = (before: AppData, f: () => unknown) => {
  const snap = JSON.stringify(before);
  assert.throws(f);
  assert.equal(JSON.stringify(before), snap, 'dữ liệu không đổi');
};

// ===== P0-01 =====
t('P0-01a đổi ảnh đại diện A (8 cm², có phiếu) sang B chưa đo: diện tích lần khám null, không có nguồn', () => {
  const a = assess(base(), 'IMG-A', '1').data;
  assert.equal(visitV1(a).areaCm2, 8);
  const d = change(a, 'IMG-B');
  assert.equal(set(d).needsReconfirm, true);
  const v = visitV1(d);
  assert.equal(v.areaCm2, null, `areaCm2 = ${v.areaCm2}`);
  assert.equal(v.areaFrom, null, `areaFrom = ${JSON.stringify(v.areaFrom)}`);
});
t('P0-01b biểu đồ không có điểm 8 cm² hay 0 cm² khi ảnh đại diện mới chưa đo', () => {
  const d = change(assess(base(), 'IMG-A', '1').data, 'IMG-B');
  const pts = progressInput(d.images, 'w-1', today, d.evaluations).points.filter((p) => p.date === today);
  assert.deepEqual(
    pts.map((p) => p.areaCm2),
    [],
    `điểm ${JSON.stringify(pts.map((p) => [p.imageId, p.areaCm2]))}`,
  );
});
t('P0-01c đo B được 6 cm²: lần khám 6 cm² từ ảnh B; ảnh A vẫn giữ 8 cm² trong lịch sử', () => {
  const d = measure(change(assess(base(), 'IMG-A', '1').data, 'IMG-B'), 'IMG-B', 6);
  assert.equal(visitV1(d).areaCm2, 6);
  assert.deepEqual(visitV1(d).areaFrom, { kind: 'image', id: 'IMG-B' });
  assert.equal(img(d, 'IMG-A').areaCm2, 8);
  assert.ok(img(d, 'IMG-A').label?.outline);
  const pts = progressInput(d.images, 'w-1', today, d.evaluations).points.filter((p) => p.date === today);
  assert.deepEqual(
    pts.map((p) => [p.imageId, p.areaCm2]),
    [['IMG-B', 6]],
  );
});
t('P0-01d đo B xong vẫn cần xác nhận lại vì phiếu còn gắn ảnh A; xác nhận lại phiếu bằng B thì hết', () => {
  const d = measure(change(assess(base(), 'IMG-A', '1').data, 'IMG-B'), 'IMG-B', 6);
  assert.equal(set(d).needsReconfirm, true, 'không tự xóa chỉ vì ảnh mới có hình học');
  assert.deepEqual(fn<(d: AppData, s: CaptureSet) => string[]>(CS, 'reconfirmReasons')(d, set(d)), ['assessment']);
  const r = assess(d, 'IMG-B', '2');
  assert.equal(set(r.data).needsReconfirm, false);
  assert.equal(r.evaluationId, 'E-1', 'xác nhận lại là phiên bản của phiếu cũ, không phải phiếu độc lập');
});
t(
  'P0-01e ảnh đại diện mới chỉ có tem, đường viền, hướng ảnh, chưa có số đo hợp lệ: vẫn chưa có số đo, vẫn cần xác nhận lại',
  () => {
    const d0 = change(assess(base(), 'IMG-A', '1').data, 'IMG-B');
    const d = measure(d0, 'IMG-B', null, { head: { deg: 90, source: 'manual' } });
    assert.ok(img(d, 'IMG-B').label?.outline);
    assert.equal(visitV1(d).areaCm2, null);
    assert.equal(set(d).needsReconfirm, true);
    assert.ok(fn<(d: AppData, s: CaptureSet) => string[]>(CS, 'reconfirmReasons')(d, set(d)).includes('measure'));
  },
);
t('P0-01f đổi lại về ảnh A: số đo A dùng lại, phiếu (đã xác nhận bằng B) phải xác nhận lại', () => {
  let d = measure(change(assess(base(), 'IMG-A', '1').data, 'IMG-B'), 'IMG-B', 6);
  d = assess(d, 'IMG-B', '2').data;
  d = change(d, 'IMG-A');
  assert.equal(visitV1(d).areaCm2, 8);
  assert.equal(set(d).needsReconfirm, true);
  assert.deepEqual(fn<(d: AppData, s: CaptureSet) => string[]>(CS, 'reconfirmReasons')(d, set(d)), ['assessment']);
});
t('P0-01g dữ liệu cũ không có bộ ảnh: vẫn lấy diện tích phiếu khi ảnh chưa đo (logic cũ)', () => {
  const d = {
    ...base(),
    images: [
      raw('IMG-L', 1, {
        captureSetId: undefined,
        setRole: undefined,
        setSeq: undefined,
        visitId: undefined,
        captureDate: '2026-11-01',
      }),
    ],
    evaluations: [
      {
        id: 'e-old',
        woundId: 'w-1',
        imageId: 'IMG-L',
        date: '2026-11-01',
        doctorId: 'u-bs1',
        areaCm2: 4,
        characteristics: '',
        symptoms: '',
        symptomSource: '',
        trend: 'stable',
        instructions: '',
        visibleToPatient: true,
      },
    ],
  } as AppData;
  const v = woundVisits('w-1', d.images, d.evaluations, [])[0];
  assert.equal(v.areaCm2, 4);
  assert.equal(v.areaFrom?.kind, 'evaluation');
});

// ===== P0-02 =====
t('P0-02a lưu nháp phiếu bằng ảnh bổ sung: từ chối, dữ liệu không đổi', () => {
  const d = base();
  unchanged(d, () =>
    CA.applySaveCriteriaDraft(
      d,
      { woundId: 'w-1', criteria: fullDraft(img(d, 'IMG-B')), imageId: 'IMG-B', visitId: 'V-1' },
      { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
    ),
  );
});
t('P0-02b hoàn tất trực tiếp nháp gắn ảnh bổ sung (dữ liệu ghi tay): từ chối', () => {
  const d = {
    ...base(),
    evaluationDrafts: [
      {
        id: 'D1',
        evaluationId: 'E1',
        woundId: 'w-1',
        patientId: 'p-1',
        doctorId: 'u-bs1',
        createdAt: now,
        updatedAt: now,
        imageId: 'IMG-B',
        visitId: 'V-1',
        draft: {},
        prefill: null,
        catalogVersion: 'x',
        criteria: fullDraft(raw('IMG-B', 2)),
      },
    ],
  } as AppData;
  unchanged(d, () => CA.applyFinalizeCriteria(d, 'D1', { actor: doctor, now, today }));
});
t('P0-02c đo, gán nhãn ảnh bổ sung (đường dẫn gán nhãn): từ chối', () => {
  const d = base();
  unchanged(d, () => measure(d, 'IMG-B', 6));
});
t('P0-02d nháp tạo trước khi đổi ảnh đại diện: hoàn tất bị chặn, yêu cầu cập nhật nguồn ảnh', () => {
  const s = CA.applySaveCriteriaDraft(
    base(),
    { woundId: 'w-1', criteria: fullDraft(img(base(), 'IMG-A')), imageId: 'IMG-A', visitId: 'V-1' },
    { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
  );
  const d = change(s.data, 'IMG-B');
  assert.throws(() => CA.applyFinalizeCriteria(d, 'D1', { actor: doctor, now, today }), /ảnh đại diện/i);
  assert.equal(d.evaluations.length, 0);
});
t('P0-02e chọn ảnh của vết khác hoặc lần khám khác: từ chối', () => {
  const d = base();
  unchanged(d, () =>
    CA.applySaveCriteriaDraft(
      d,
      { woundId: 'w-1', criteria: fullDraft(img(d, 'IMG-W2')), imageId: 'IMG-W2', visitId: 'V-1' },
      { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
    ),
  );
  unchanged(d, () =>
    CA.applySaveCriteriaDraft(
      d,
      { woundId: 'w-1', criteria: fullDraft(img(d, 'IMG-A')), imageId: 'IMG-A', visitId: 'V-0' },
      { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
    ),
  );
});
t('P0-02f bỏ liên kết ảnh của phiếu thuộc bộ ảnh: từ chối', () => {
  const s = CA.applySaveCriteriaDraft(
    base(),
    { woundId: 'w-1', criteria: fullDraft(img(base(), 'IMG-A')), imageId: 'IMG-A', visitId: 'V-1' },
    { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
  );
  unchanged(s.data, () =>
    CA.applySaveCriteriaDraft(
      s.data,
      { woundId: 'w-1', criteria: fullDraft(img(base(), 'IMG-A')), imageId: null, visitId: 'V-1', draftId: 'D1' },
      { actor: doctor, now, ids: { draftId: 'X', evaluationId: 'X' } },
    ),
  );
});
t('P0-02g cho phép đánh giá khi còn một hoặc hai ảnh, miễn là ảnh đại diện hợp lệ', () => {
  for (const excluded of [['IMG-C'], ['IMG-B', 'IMG-C']]) {
    const d = {
      ...base(),
      images: base().images.map((i) => (excluded.includes(i.id) ? { ...i, status: 'excluded' as const } : i)),
    };
    const result = assess(d, 'IMG-A', 'short');
    if (!result.data.evaluations.some((e) => e.id === result.evaluationId && e.imageId === 'IMG-A'))
      throw new Error('Thiếu phiếu cho ảnh đại diện');
  }
});
t('P0-02g2 ảnh đại diện đã loại không được dùng làm nguồn đánh giá', () => {
  const d = {
    ...base(),
    images: base().images.map((i) => (i.id === 'IMG-A' ? { ...i, status: 'excluded' as const } : i)),
  };
  unchanged(d, () => assess(d, 'IMG-A', 'excluded'));
});
t('P0-02h bác sĩ không phụ trách, tài khoản bị khóa: không ghi nháp, không đổi ảnh đại diện', () => {
  const d = base();
  unchanged(d, () =>
    CA.applySaveCriteriaDraft(
      d,
      { woundId: 'w-1', criteria: fullDraft(img(d, 'IMG-A')), imageId: 'IMG-A', visitId: 'V-1' },
      { actor: other, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
    ),
  );
  unchanged(d, () => change(d, 'IMG-B', other));
  unchanged(d, () => change(d, 'IMG-B', { ...doctor, locked: true }));
  unchanged(d, () => change(d, 'IMG-B', { ...doctor, pendingApproval: true } as Account));
});
t('P0-02i dữ liệu cũ chưa có bộ ảnh: vẫn đánh giá bằng ảnh đơn lẻ được', () => {
  const r = assess(base(), 'IMG-OLD', 'L');
  assert.equal(r.data.evaluations.length, 1);
});
t('P0-02j kiểm tra tập trung: ảnh đại diện hiện hành hợp lệ; ảnh bổ sung, ảnh ngoài bộ bị báo lý do', () => {
  const chk = fn<(d: AppData, x: { woundId: string; imageId: string; visitId?: string | null }) => string | null>(
    CS,
    'assessmentSourceProblem',
  );
  const d = base();
  assert.equal(chk(d, { woundId: 'w-1', imageId: 'IMG-A', visitId: 'V-1' }), null);
  assert.match(chk(d, { woundId: 'w-1', imageId: 'IMG-B' })!, /bổ sung/);
  assert.match(chk(d, { woundId: 'w-1', imageId: 'IMG-W2' })!, /vết thương/);
});

// ===== P0-03 =====
t('P0-03a hai nháp khác mã cho cùng bộ ảnh: chỉ còn một nháp', () => {
  const d = base();
  const a = CA.applySaveCriteriaDraft(
    d,
    { woundId: 'w-1', criteria: fullDraft(img(d, 'IMG-A')), imageId: 'IMG-A', visitId: 'V-1' },
    { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
  );
  const b = CA.applySaveCriteriaDraft(
    a.data,
    { woundId: 'w-1', criteria: fullDraft(img(d, 'IMG-A')), imageId: 'IMG-A', visitId: 'V-1' },
    { actor: doctor, now, ids: { draftId: 'D2', evaluationId: 'E2' } },
  );
  assert.equal(b.data.evaluationDrafts!.length, 1, `số nháp ${b.data.evaluationDrafts!.length}`);
  assert.equal(b.draftId, 'D1');
});
t('P0-03b hoàn thành hai phiếu khác mã cho cùng bộ ảnh: một phiếu có hiệu lực, phiếu sau là phiên bản 2', () => {
  let d = assess(base(), 'IMG-A', '1').data;
  // Nháp thứ hai ghi thẳng (như mở từ đường dẫn khác trước khi có bảo vệ).
  d = {
    ...d,
    evaluationDrafts: [
      {
        id: 'D-2',
        evaluationId: 'E-2',
        woundId: 'w-1',
        patientId: 'p-1',
        doctorId: 'u-bs1',
        createdAt: now,
        updatedAt: now,
        imageId: 'IMG-A',
        visitId: 'V-1',
        draft: {},
        prefill: null,
        catalogVersion: 'x',
        criteria: fullDraft(img(d, 'IMG-A')),
      },
    ],
  } as AppData;
  const f = CA.applyFinalizeCriteria(d, 'D-2', { actor: doctor, now, today });
  const ofSet = f.data.evaluations.filter((e) => e.criteria?.captureSetId === 'cs-1');
  assert.equal(ofSet.length, 1, `số phiếu có hiệu lực ${ofSet.length}`);
  assert.equal(ofSet[0].id, 'E-1');
  assert.equal((ofSet[0] as { revision?: number }).revision, 2);
  assert.equal(set(f.data).assessmentId, 'E-1');
});
t('P0-03c bấm lưu hai lần liên tiếp: một phiếu', () => {
  const s = CA.applySaveCriteriaDraft(
    base(),
    { woundId: 'w-1', criteria: fullDraft(img(base(), 'IMG-A')), imageId: 'IMG-A', visitId: 'V-1' },
    { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
  );
  const f1 = CA.applyFinalizeCriteria(s.data, 'D1', { actor: doctor, now, today });
  // Lần bấm thứ hai đọc dữ liệu cũ còn nháp: chỉ dọn nháp, không thêm phiếu.
  const f2 = CA.applyFinalizeCriteria({ ...f1.data, evaluationDrafts: s.data.evaluationDrafts }, 'D1', {
    actor: doctor,
    now,
    today,
  });
  assert.equal(f2.duplicate, true);
  assert.equal(f2.data.evaluations.length, 1);
});
t('P0-03d chỉnh sửa phiếu đã hoàn thành nhiều lần: một phiếu, phiên bản tăng, lịch sử giữ đủ, không đếm trùng', () => {
  let d = assess(base(), 'IMG-A', '1').data;
  const edit = fn<(a: CA.CriteriaAssessment) => CA.CriteriaDraft>(CA, 'draftFromAssessment');
  for (const k of ['2', '3']) {
    const cd = edit(d.evaluations[0].criteria!);
    const s = CA.applySaveCriteriaDraft(
      d,
      {
        woundId: 'w-1',
        criteria: { ...cd, entries: { ...cd.entries, 'sym-pain': CA.entryFor(crit('sym-pain'), Number(k)) } },
        imageId: 'IMG-A',
        visitId: 'V-1',
      },
      { actor: doctor, now: `2026-12-16T0${k}:30:00.000Z`, ids: { draftId: 'D-' + k, evaluationId: 'E-' + k } },
    );
    d = CA.applyFinalizeCriteria(s.data, s.draftId, { actor: doctor, now: `2026-12-16T0${k}:31:00.000Z`, today }).data;
  }
  assert.equal(d.evaluations.length, 1);
  const ev = d.evaluations[0] as Evaluation & { revision?: number; previousRevisionId?: string; updatedBy?: string };
  assert.equal(ev.id, 'E-1');
  assert.equal(ev.revision, 3);
  assert.equal(ev.updatedBy, 'u-bs1');
  assert.equal(ev.criteria!.results.find((r) => r.criterionId === 'sym-pain')!.value, 3);
  const hist = (d as AppData & { evaluationRevisions?: { id: string; revision?: number }[] }).evaluationRevisions ?? [];
  assert.deepEqual(
    hist.map((h) => [h.id, h.revision ?? 1]),
    [
      ['E-1', 1],
      ['E-1', 2],
    ],
  );
  assert.equal(ev.previousRevisionId, 'E-1@2');
  assert.equal(completedWithVersion(d, 'u-bs1', DEFAULT_CATALOG.version).length, 1, 'điều kiện khảo sát');
  assert.equal(usageStats(d, DEFAULT_CATALOG.version).forms, 1, 'thống kê sử dụng');
  assert.equal(visitV1(d).evaluationIds.length, 1, 'biểu đồ, lần khám');
});
t('P0-03e sửa phiếu đã công bố: lời dặn và quyền xem của phiếu giữ nguyên', () => {
  let d = assess(base(), 'IMG-A', '1').data;
  d = applyShareEvaluation(d, 'E-1', { shared: true, instructions: 'Giữ khô.' }, { by: 'u-bs1', now });
  const s = CA.applySaveCriteriaDraft(
    d,
    {
      woundId: 'w-1',
      criteria: CA.draftFromAssessment(d.evaluations[0].criteria!, DEFAULT_CATALOG),
      imageId: 'IMG-A',
      visitId: 'V-1',
    },
    { actor: doctor, now, ids: { draftId: 'D-e', evaluationId: 'E-e' } },
  );
  const ev = CA.applyFinalizeCriteria(s.data, s.draftId, { actor: doctor, now: '2026-12-16T04:00:00.000Z', today }).data
    .evaluations[0];
  assert.equal(ev.instructions, 'Giữ khô.');
  assert.equal(ev.visibleToPatient, true);
  assert.equal(ev.criteria!.visibleToPatient, true);
});
t(
  'P0-03g chỉnh sửa phiếu theo danh mục: giữ mục bác sĩ tự nhập ở tiêu chí liên kết (không thấy mô hoại tử), bỏ giá trị lấy từ ảnh; lưu được phiên bản 2',
  () => {
    const d = assess(base(), 'IMG-A', '1').data;
    const cd = CA.draftFromAssessment(d.evaluations[0].criteria!, DEFAULT_CATALOG);
    assert.deepEqual(
      cd.entries['bed-necrotic-pct'],
      { status: 'no_sign', value: null, source: 'manual' },
      'mục bác sĩ tự ghi giữ lại',
    );
    assert.equal(cd.entries['bed-gran-pct'], undefined, 'tỷ lệ mô hạt lấy lại từ vùng mô của ảnh');
    assert.equal(cd.entries['size-length'], undefined, 'chiều dài lấy lại từ số đo của ảnh');
    const s = CA.applySaveCriteriaDraft(
      d,
      { woundId: 'w-1', criteria: cd, imageId: 'IMG-A', visitId: 'V-1' },
      { actor: doctor, now, ids: { draftId: 'D-g', evaluationId: 'E-g' } },
    );
    const f = CA.applyFinalizeCriteria(s.data, s.draftId, { actor: doctor, now: '2026-12-16T04:00:00.000Z', today });
    assert.equal(f.evaluationId, 'E-1');
    assert.equal((f.data.evaluations[0] as Evaluation & { revision?: number }).revision, 2);
  },
);
t(
  'P0-01h ảnh đại diện cũ chỉ có đường viền, vùng mô (chưa có số đo), chưa có phiếu: đổi sang ảnh chưa đánh dấu vẫn cần xác nhận lại',
  () => {
    const d0 = base();
    d0.images = d0.images.map((i) =>
      i.id === 'IMG-A' ? { ...i, areaCm2: null, verification: undefined, dims: undefined } : i,
    );
    const d = change(d0, 'IMG-B');
    assert.equal(set(d).needsReconfirm, true);
    const d2 = measure(d, 'IMG-B', null);
    assert.deepEqual(fn<(d: AppData, s: CaptureSet) => string[]>(CS, 'reconfirmReasons')(d2, set(d2)), []);
    assert.ok(!set(d2).needsReconfirm, 'đánh dấu ảnh mới thì hết');
  },
);
t('P0-03e đổi ảnh đại diện khi đã có phiếu: phiếu giữ mã, bộ cần xác nhận lại; nháp mới là chỉnh sửa phiếu cũ', () => {
  let d = change(assess(base(), 'IMG-A', '1').data, 'IMG-B');
  assert.equal(set(d).assessmentId, 'E-1');
  assert.equal(set(d).needsReconfirm, true);
  d = measure(d, 'IMG-B', 6);
  const s = CA.applySaveCriteriaDraft(
    d,
    { woundId: 'w-1', criteria: fullDraft(img(d, 'IMG-B')), imageId: 'IMG-B', visitId: 'V-1' },
    { actor: doctor, now, ids: { draftId: 'D-9', evaluationId: 'E-9' } },
  );
  assert.equal(s.data.evaluationDrafts![0].evaluationId, 'E-1');
  const f = CA.applyFinalizeCriteria(s.data, s.draftId, { actor: doctor, now, today });
  assert.equal(f.data.evaluations.length, 1);
  assert.equal(f.data.evaluations[0].imageId, 'IMG-B');
  assert.equal(f.data.evaluations[0].areaCm2, 6);
});
t('P0-03f trạng thái nút của bộ ảnh: chưa có phiếu, nháp, đã có phiếu, cần xác nhận lại', () => {
  const st = fn<(d: AppData, s: CaptureSet, doctorId?: string) => string>(CS, 'setAssessmentState');
  let d = base();
  assert.equal(st(d, set(d), 'u-bs1'), 'none');
  d = CA.applySaveCriteriaDraft(
    d,
    { woundId: 'w-1', criteria: fullDraft(img(d, 'IMG-A')), imageId: 'IMG-A', visitId: 'V-1' },
    { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
  ).data;
  assert.equal(st(d, set(d), 'u-bs1'), 'draft');
  d = CA.applyFinalizeCriteria(d, 'D1', { actor: doctor, now, today }).data;
  assert.equal(st(d, set(d), 'u-bs1'), 'done');
  d = change(d, 'IMG-B');
  assert.equal(st(d, set(d), 'u-bs1'), 'reconfirm');
});

// ===== VII =====
t(
  'VII-a ảnh đại diện cũ sau khi đổi: giữ nhãn làm lịch sử, không vào tập có nhãn, không được đo lại như ảnh đại diện',
  () => {
    const d = change(assess(base(), 'IMG-A', '1').data, 'IMG-B');
    assert.ok(exportReasons(d, img(d, 'IMG-A')).includes('supporting'));
    assert.throws(() => measure(d, 'IMG-A', 9));
    assert.equal(img(d, 'IMG-B').label, undefined, 'không chép nhãn hình học sang ảnh mới');
  },
);
t('VII-b chỉ phiếu hoàn thành mới tính; nháp không tính vào điều kiện khảo sát', () => {
  const d = CA.applySaveCriteriaDraft(
    base(),
    { woundId: 'w-1', criteria: fullDraft(img(base(), 'IMG-A')), imageId: 'IMG-A', visitId: 'V-1' },
    { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
  ).data;
  assert.equal(completedWithVersion(d, 'u-bs1', DEFAULT_CATALOG.version).length, 0);
});

t('VII-c nháp bộ ảnh: bác sĩ khác hoặc tài khoản khóa không lưu, không bỏ được', () => {
  const dr = {
    id: 'nd-1',
    by: 'u-bs1',
    scope: 's',
    params: {},
    patientId: 'p-1',
    woundId: 'w-1',
    visitId: 'V-1',
    shots: [{ key: 'S1', uri: 'idb:nhap-S1', ext: 'jpg', takenAt: now, width: 1, height: 1, capture: {} as never }],
    representativeKey: null,
    history: [],
    createdAt: now,
    updatedAt: now,
  };
  const d = CS.applySaveCaptureDraft(base(), dr, doctor);
  assert.throws(() => CS.applySaveCaptureDraft(base(), dr, { ...doctor, locked: true }));
  for (const patient of [
    { ...d.patients[0], doctorId: other.id },
    { ...d.patients[0], archivedAt: now },
  ]) {
    const denied = { ...d, patients: [patient] };
    assert.equal(CS.canAccessCaptureDraft(denied, dr, doctor), false);
    assert.throws(() => CS.applySaveCaptureDraft(denied, dr, doctor));
    assert.throws(() => CS.applyDropCaptureDraft(denied, 'nd-1', doctor));
  }
  assert.equal(CS.canAccessCaptureDraft(d, { ...dr, id: 'new', scope: 'new', visitId: 'missing' }, doctor), false);
  assert.throws(() => CS.applyDropCaptureDraft(d, 'nd-1', other));
  assert.equal(CS.applyDropCaptureDraft(d, 'nd-1', doctor).captureDrafts!.length, 0);
});
t('VII-d sửa phiếu không làm đổi thống kê sử dụng của lần hoàn thành đầu', () => {
  const s = CA.applySaveCriteriaDraft(
    base(),
    {
      woundId: 'w-1',
      criteria: {
        ...fullDraft(img(base(), 'IMG-A')),
        usage: { shown: ['size-edge'], extrasOpened: 1, activeMs: 60000 },
      },
      imageId: 'IMG-A',
      visitId: 'V-1',
    },
    { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
  );
  let d = CA.applyFinalizeCriteria(s.data, 'D1', { actor: doctor, now, today }).data;
  const cd = CA.draftFromAssessment(d.evaluations[0].criteria!);
  const s2 = CA.applySaveCriteriaDraft(
    d,
    {
      woundId: 'w-1',
      criteria: { ...cd, usage: { shown: ['size-edge', 'sym-pain'], extrasOpened: 3, activeMs: 5000 } },
      imageId: 'IMG-A',
      visitId: 'V-1',
    },
    { actor: doctor, now, ids: { draftId: 'D2', evaluationId: 'E2' } },
  );
  d = CA.applyFinalizeCriteria(s2.data, s2.draftId, { actor: doctor, now, today }).data;
  assert.deepEqual(d.evaluations[0].criteria!.usage, { shown: ['size-edge'], extrasOpened: 1, activeMs: 60000 });
  assert.equal(usageStats(d, DEFAULT_CATALOG.version).forms, 1);
});

const saveSource = (d: AppData, imageId: string, id: string, draftId?: string) =>
  CA.applySaveCriteriaDraft(
    d,
    {
      woundId: 'w-1',
      criteria: fullDraft(img(d, imageId)),
      imageId,
      visitId: img(d, imageId).visitId ?? null,
      draftId,
    },
    { actor: doctor, now, ids: { draftId: id, evaluationId: 'E-' + id } },
  ).data;
t('P0-04a nháp của bộ ảnh không chuyển sang ảnh lịch sử cùng vết', () => {
  const d = saveSource(assess(base(), 'IMG-A', '0').data, 'IMG-A', 'D1');
  assert.throws(() => saveSource(d, 'IMG-OLD', 'D2', 'D1'), /bộ ảnh/);
  assert.equal(d.evaluationDrafts![0].imageId, 'IMG-A');
});
t('P0-04b từ chối hoàn tất nháp cũ bị lệch bộ ảnh dù ảnh lịch sử hợp lệ', () => {
  const d = saveSource(assess(base(), 'IMG-A', '0').data, 'IMG-A', 'D1');
  Object.assign(d.evaluationDrafts![0], {
    imageId: 'IMG-OLD',
    visitId: undefined,
    criteria: fullDraft(img(d, 'IMG-OLD')),
  });
  assert.throws(() => CA.applyFinalizeCriteria(d, 'D1', { actor: doctor, now, today }), /bộ ảnh/);
});
t('P0-05 nháp ảnh cũ không được chiếm bộ đã có nháp khác', () => {
  const d = saveSource(saveSource(base(), 'IMG-A', 'D1'), 'IMG-OLD', 'D2');
  assert.throws(() => saveSource(d, 'IMG-A', 'D3', 'D2'), /nháp/);
  assert.equal(d.evaluationDrafts!.filter((r) => r.captureSetId === 'cs-1').length, 1);
});

t('Danh sách phiếu theo bộ, đúng người phụ trách, không lặp ảnh bổ sung', () => {
  const d = base();
  const rows = evaluationList(d, doctor.id);
  assert.deepEqual(
    rows.map((r) => [r.state, r.visit, r.action]),
    [['none', 'LK02', { kind: 'form', imageId: 'IMG-A', visitId: 'V-1', nhap: undefined, sua: undefined }]],
  );
  assert.equal(evaluationList(d, other.id).length, 0);
  assert.equal(evaluationList(d, undefined).length, 0);
  assert.equal(evaluationList({ ...d, captureSets: [{ ...set0, status: 'replaced' }] }, doctor.id).length, 0);
  d.patients[0].archivedAt = today;
  assert.equal(evaluationList(d, doctor.id).length, 0);
});

t('Mở đúng nháp, phiếu đã lưu và bước xác nhận sau đổi ảnh đại diện', () => {
  const d = base();
  const draft = CA.applySaveCriteriaDraft(
    d,
    { woundId: 'w-1', criteria: fullDraft(img(d, 'IMG-A')), imageId: 'IMG-A', visitId: 'V-1' },
    { actor: doctor, now, ids: { draftId: 'D1', evaluationId: 'E1' } },
  );
  const list = (x: AppData) => evaluationList(x, doctor.id);
  const pending = list(draft.data);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].state, 'draft');
  assert.ok(pending[0].action.kind === 'form' && pending[0].action.nhap === 'D1');
  const saved = CA.applyFinalizeCriteria(draft.data, draft.draftId, { actor: doctor, now, today }).data;
  assert.deepEqual(
    list(saved).map((r) => r.action),
    [{ kind: 'read', id: 'E1' }],
  );
  const changed = change(saved, 'IMG-B');
  assert.deepEqual(
    list(changed).map((r) => r.action),
    [{ kind: 'measure', imageId: 'IMG-B' }],
  );
  const row = list(measure(changed, 'IMG-B', 5))[0];
  assert.equal(row.state, 'reconfirm');
  assert.ok(row.action.kind === 'form' && row.action.sua === 'E1' && row.action.imageId === 'IMG-B');
});

t('Thiếu số đo không tự động có nghĩa là không thể đo', () => {
  const im = raw('n', 1, { setRole: 'representative', areaCm2: null });
  assert.equal(missingMeasure(undefined), 'Chưa gắn ảnh');
  assert.equal(missingMeasure(im), 'Chưa đo');
  assert.equal(missingMeasure({ ...im, setRole: 'supporting' }), 'Ảnh bổ sung');
  assert.equal(missingMeasure({ ...im, frameFit: 'beyond' }), 'Chưa đo toàn vết');
  assert.equal(
    missingMeasure({ ...im, stampEstimate: { areaCm2: 2 } as NonNullable<WoundImage['stampEstimate']> }),
    'Chờ xác nhận',
  );
});

t('Trang chủ không đề nghị tiếp tục nhãn trên ảnh đã mất vai trò đại diện', () => {
  const d = base();
  d.labelDrafts = [{ by: doctor.id, imageId: 'IMG-A', at: now, step: 'fit', state: '{}' }];
  const has = (data: AppData) => doctorInProgress(data, doctor.id, today).some((x) => x.kind === 'label_draft');
  assert.ok(has(d));
  assert.ok(!has(change(d, 'IMG-B')));
  assert.ok(has(change(change(d, 'IMG-B'), 'IMG-A')));
});

t('Bộ ảnh trùng hoặc sai bệnh nhân, vết, lần khám không được dùng đánh giá', () => {
  for (const patch of [{ patientId: 'p-2' }, { woundId: 'w-2' }, { visitId: 'V-0' }, { captureSetId: 'other' }]) {
    const d = base();
    Object.assign(img(d, 'IMG-B'), patch);
    assert.ok(CS.markSourceProblem(d, 'IMG-A'));
    assert.throws(() => change(d, 'IMG-B'));
  }
  const d = base();
  d.captureSets = [{ ...set0, imageIds: ['IMG-A', 'IMG-B', 'IMG-B'] }];
  assert.ok(CS.markSourceProblem(d, 'IMG-A'));
});

t('Dữ liệu nghiên cứu tách mã đối chiếu, đúng quyền, đúng ảnh và sự đồng ý', () => {
  const d = base();
  const admin = { role: 'admin', locked: false, researchAccess: true };
  const p = d.patients[0];
  p.researchCode = 'RS101';
  d.demoBarcodeLinks = [
    { patientId: p.id, digest: 'PRIVATE-DEMO', fileId: 'PRIVATE-DEMO-PHOTO', site: 'PRIVATE-TEST', at: now },
  ];
  Object.assign(d, {
    barcodeLinks: [{ patientId: p.id, fileId: 'PRIVATE-FILE', digest: 'PRIVATE-DIGEST', site: 'PRIVATE-SITE' }],
  });
  assert.equal(barcodeOwner(d, doctor.id, p.id), p);
  assert.throws(() => barcodeOwner(d, other.id, p.id));
  const a = img(d, 'IMG-A');
  a.label = { ...a.label, confirmedAt: now, quality: 'pass' } as NonNullable<WoundImage['label']>;
  a.uri = 'file:///wound.png';
  const images = trainingImages(d, admin);
  assert.deepEqual(
    images.map((i) => i.id),
    ['IMG-A'],
  );
  const json = researchLabels(d, images, 'all');
  const csv = researchCsv(d, images, 'all');
  assert.ok(csv.includes(json[0].filename));
  assert.doesNotMatch(JSON.stringify(json) + csv, /PRIVATE-|BN001|file:\/\//);
  for (const actor of [
    doctor,
    { ...admin, locked: true },
    { ...admin, pendingApproval: true },
    { ...admin, researchAccess: false },
  ])
    assert.equal(trainingImages(d, actor).length, 0);
  for (const patch of [{ needsReconfirm: true }, { status: 'replaced' as const }, { visitId: 'V-0' }]) {
    const bad = { ...d, captureSets: [{ ...set0, ...patch }] };
    assert.equal(trainingImages(bad, admin).length, 0);
    assert.ok(exportReasons(bad, a).includes('invalid_source'));
  }
  p.researchConsent = false;
  assert.equal(trainingImages(d, admin).length, 0);
});

t('Hai bộ cùng ngày, mỗi bộ một phiếu và một số đo, không tạo mã lần khám', () => {
  let d = base();
  d.images = [];
  d.visits = [];
  d.captureSets = [];
  const later = '2026-12-16T10:00:00.000Z';
  const earlier = '2026-12-16T02:00:00.000Z';
  for (const [id, at, area] of [
    ['cs-2', later, 6],
    ['cs-1', earlier, 8],
  ] as const) {
    const ids = Array.from({ length: 5 }, (_, i) => id + '-' + i);
    const rep = ids[3];
    d.captureSets!.push({ ...set0, id, visitId: undefined, capturedAt: at, imageIds: ids, representativeImageId: rep });
    ids.forEach((key, i) => {
      const attrs = {
        visitId: undefined,
        captureSetId: id,
        captureDate: '2026-12-16',
        setSeq: i + 1,
        capturedAt: new Date(Date.parse(at) + i * 5000).toISOString(),
      };
      d.images.push(
        key === rep ? measured(key, area, { ...attrs, setRole: 'representative' }) : raw(key, i + 1, attrs),
      );
    });
    const saved = CA.applySaveCriteriaDraft(
      d,
      { woundId: 'w-1', imageId: rep, visitId: null, criteria: fullDraft(img(d, rep)) },
      { actor: doctor, now, ids: { draftId: 'D' + id, evaluationId: 'E' + id } },
    );
    assert.equal(saved.data.evaluationDrafts!.at(-1)?.captureSetId, id);
    d = CA.applyFinalizeCriteria(saved.data, saved.draftId, { actor: doctor, now, today }).data;
  }
  assert.equal(d.visits?.length, 0);
  assert.ok(d.evaluations.every((e) => !e.visitId));
  assert.deepEqual(
    evaluationList(d, doctor.id).map((row) => [row.key, row.at]),
    [
      ['Ecs-2', later],
      ['Ecs-1', earlier],
    ],
  );
  const groups = () => woundVisits('w-1', d.images, d.evaluations, d.visits);
  assert.deepEqual(
    groups().map((v) => [v.key, v.at, v.imageIds.length, v.evaluationIds, v.areaCm2]),
    [
      ['cs-1', earlier, 5, ['Ecs-1'], 8],
      ['cs-2', later, 5, ['Ecs-2'], 6],
    ],
  );
  assert.equal(CA.previousOf(d, 'w-1', img(d, 'cs-2-3'), now).image?.id, 'cs-1-3');
  d = change(d, 'cs-1-1');
  assert.deepEqual(
    groups().map((v) => [v.key, v.at, v.areaCm2]),
    [
      ['cs-1', earlier, null],
      ['cs-2', later, 6],
    ],
  );
  const atOnce = d.images.map((i) => ({ ...i, capturedAt: earlier }));
  assert.equal(woundVisits('w-1', atOnce, d.evaluations, []).length, 2);
});

t('Đổi bìa giữ nguyên nguồn, nhãn, số đo và phiếu, kiểm tra quyền và bộ ảnh', () => {
  const d = assess(base(), 'IMG-A', 'cover').data;
  const changed = CS.applyDisplayCover(d, 'cs-1', 'IMG-B', doctor);
  assert.equal(coverImage(changed.images, 'w-1', changed.visits)?.id, 'IMG-B');
  assert.equal(set(changed).representativeImageId, 'IMG-A');
  assert.equal(visitV1(changed).areaCm2, 8);
  assert.equal(changed.evaluations, d.evaluations);
  assert.equal(changed.captureSets, d.captureSets);
  assert.deepEqual(img(changed, 'IMG-A').label, img(d, 'IMG-A').label);
  assert.throws(() => CS.applyDisplayCover(d, 'cs-1', 'IMG-B', other));
  assert.throws(() => CS.applyDisplayCover(d, 'cs-1', 'IMG-W2', doctor));
  const again = CS.applyDisplayCover(changed, 'cs-1', 'IMG-C', doctor);
  assert.deepEqual(
    again.images.filter((i) => i.displayCover).map((i) => i.id),
    ['IMG-C'],
  );
  assert.equal(
    coverImage(
      again.images.filter((i) => i.id !== 'IMG-C'),
      'w-1',
      again.visits,
    )?.id,
    'IMG-A',
  );
});

console.log(`captureSetIntegrity: đạt ${pass}/${pass + fails.length} ca`);
if (fails.length) {
  console.log('Ca lỗi:', fails.join('; '));
  process.exit(1);
}
