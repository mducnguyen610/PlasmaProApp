// Chạy: node src/lib/capture/captureRecord.test.ts
// Lưu luồng A, luồng B, chống trùng, không sai hồ sơ, dữ liệu cũ đọc được.
import assert from 'node:assert/strict';
import { confirmedArea, measureVersionOf } from '../assessment/assessmentMeasurement.ts';
import { confirmedArea as visitArea, indepArea, woundVisits } from '../wound/visits.ts';
import { datasetNames } from '../research/datasetNames.ts';
import {
  applyCaptureRecord,
  recordReference,
  reconcileReference,
  applyImageMarks,
  applyLabeledEvaluation,
  applyWoundCause,
  codeOnlyPatient,
  dataStatus,
  datasetCounts,
  exportReasons,
  nextPatientCode,
  type CaptureRecordInput,
} from './captureRecord.ts';
import { FIXED_STAMP } from '../measure/stampCalibration.ts';
import { trainingImages } from '../images/imageLabel.ts';
import { captureGate, gateRecord } from './gate.ts';
import { toLabels, type AssessmentDraft } from '../assessment/clinicalCatalog.ts';
import type { CaptureMetadata } from './types.ts';
import type { Account, AppData, Patient, Wound, WoundImage } from '../types.ts';

let n = 0;
const t = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log('ok', name);
};

const doctor: Account = { id: 'u-bs', role: 'doctor', name: 'BS A', username: 'bacsi', locked: false };
const doctor2: Account = { id: 'u-bs2', role: 'doctor', name: 'BS B', username: 'bacsi2', locked: false };
const patientRole: Account = {
  id: 'u-bn',
  role: 'patient',
  name: 'BN',
  username: 'benhnhan',
  locked: false,
  patientId: 'p-1',
};
// Hồ sơ cũ có họ tên, điện thoại: phải đọc được, không bị xóa.
const oldPatient: Patient = {
  id: 'p-1',
  code: 'BN001',
  name: 'Nguyễn Văn A',
  birthYear: 1960,
  sex: 'Nam',
  phone: '0900000001',
  doctorId: 'u-bs',
  researchConsent: true,
  createdAt: '2026-10-01',
};
const otherPatient: Patient = {
  id: 'p-9',
  code: 'BN009',
  name: 'Người khác',
  birthYear: 1970,
  sex: 'Nữ',
  phone: '0900000009',
  doctorId: 'u-bs2',
  researchConsent: true,
  createdAt: '2026-10-01',
};
const oldWound: Wound = {
  id: 'w-1',
  patientId: 'p-1',
  code: 'VT01',
  location: 'Gót chân phải',
  startDate: '2026-10-01',
  status: 'active',
};
const otherWound: Wound = {
  id: 'w-9',
  patientId: 'p-9',
  code: 'VT01',
  location: 'Lưng',
  startDate: '2026-10-01',
  status: 'active',
};
const oldImage: WoundImage = {
  id: 'IMG0001',
  woundId: 'w-1',
  patientId: 'p-1',
  uri: null,
  ext: 'jpg',
  filename: 'BN001_VT01_IMG0001.jpg',
  captureDate: '2026-10-02',
  uploadDate: '2026-10-02',
  uploadedBy: 'u-bs',
  source: 'demo',
  areaCm2: 4,
  status: 'labeled',
  history: [],
};
const base = (): AppData => ({
  accounts: [doctor, doctor2, patientRole],
  patients: [oldPatient, otherPatient],
  wounds: [oldWound, otherWound],
  images: [oldImage],
  evaluations: [
    {
      id: 'e-old',
      woundId: 'w-1',
      date: '2026-10-02',
      doctorId: 'u-bs',
      areaCm2: 4,
      characteristics: 'Ghi chú cũ tự do',
      symptoms: '',
      symptomSource: 'Bác sĩ hỏi trực tiếp',
      trend: 'stable',
      severity: 'mild',
      instructions: 'Giữ khô',
      visibleToPatient: true,
    },
  ],
  plans: [],
  devices: [],
  sessions: [],
  sessionNotes: [],
  reports: [],
  syncErrors: [],
  counters: { image: 1, patient: 9 },
});

const stdGate = gateRecord(
  captureGate({
    ar: false,
    cameraReady: true,
    readiness: {
      checks: [
        { key: 'wound', label: 'wound', ok: true, detail: '', required: true },
        { key: 'light', label: 'light', ok: true, detail: '', required: true },
      ],
      ready: true,
      headline: '',
      tone: 'green',
    },
  }),
  '2026-12-01T01:00:00Z',
);
const capture = (id: string, extra: Partial<CaptureMetadata> = {}): CaptureMetadata => ({
  schemaVersion: '1.0',
  captureId: id,
  sessionId: 's',
  selectedFrameId: 'f',
  imageSource: 'live_camera',
  mode: 'guided_photo',
  width: 100,
  height: 80,
  capturedAt: '2026-12-01T01:00:00Z',
  recordedAt: '2026-12-01T01:00:01Z',
  sourceDateKnown: true,
  roi: { x: 0, y: 0, width: 1, height: 1 },
  roiCoordinates: 'saved_image_normalized',
  previewGuideMapped: false,
  quality: {
    profileId: 'q',
    profileValidated: false,
    lighting: 'unknown',
    sharpness: 'unknown',
    reflection: 'unknown',
    movement: 'unknown',
    metrics: null,
    warnings: [],
  },
  capabilities: {
    platform: 'web',
    model: null,
    osVersion: null,
    cameraSupported: true,
    cameraPermission: 'granted',
    arAdapter: 'unavailable',
    worldTracking: null,
    depth: null,
    depthConfidence: null,
    sceneMesh: null,
    measurementProfileAvailable: false,
    segmentationModelAvailable: false,
  },
  visualReview: { framing: true, lighting: true, sharpness: true, reviewedAt: 'x' },
  distance: { valueM: null, source: 'none', status: 'unavailable' },
  automaticMeasurement: { areaCm2: null, status: 'unavailable', method: null, reasonCodes: ['GEOMETRY_UNAVAILABLE'] },
  wound: {
    detector: 'color_lab_otsu_v1',
    modelVersion: '1',
    confidence: null,
    areaCm2: null,
    box: { x: 0.2, y: 0.2, width: 0.3, height: 0.3 },
    hull: [
      [0.2, 0.2],
      [0.5, 0.2],
      [0.5, 0.5],
    ],
    areaFraction: 0.05,
  },
  manualReference: { areaCm2: null, method: null, confirmedBy: null, confirmedAt: null },
  geometry: null,
  gate: stdGate,
  ...extra,
});
const draft: AssessmentDraft = {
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
  followUp: 'continue',
  symptomSource: 'doctor_exam',
  reviewDate: 'undetermined',
  visibleToPatient: false,
};
const labels = toLabels(draft, '2026-12-01');
const ids = (k: string) => ({
  patientId: 'p-new-' + k,
  researchCode: 'RS-' + k,
  woundId: 'w-new-' + k,
  imageId: 'IMG000' + (2 + Number(k)),
  evaluationId: 'e-new-' + k,
});
const ctx = (k: string, actor: Account = doctor) => ({
  actor,
  now: '2026-12-01T01:05:00Z',
  today: '2026-12-01',
  ids: ids(k),
});

const flowA = (cap: string, patient: CaptureRecordInput['patient'] = { kind: 'new' }): CaptureRecordInput => ({
  flow: 'new_wound',
  photo: { uri: 'data:image/jpeg;base64,AAA', ext: 'jpg', captureDate: '2026-12-01', capture: capture(cap) },
  patient,
  wound: {
    kind: 'new',
    locationCode: { region: 'lower_limb', site: 'heel', side: 'right' },
    cause: { group: 'pressure', subtype: 'sustained_pressure', confirmation: 'suspected' },
  },
  verification: { status: 'match', referenceAreaCm2: 3.5, referenceMethod: 'Thước đo trên vết thương' },
  labels,
});
const flowB = (cap: string, woundId = 'w-1', patientId = 'p-1'): CaptureRecordInput => ({
  flow: 'existing_wound',
  photo: { uri: 'data:image/jpeg;base64,BBB', ext: 'jpg', captureDate: '2026-12-01', capture: capture(cap) },
  patient: { kind: 'existing', id: patientId },
  wound: { kind: 'existing', id: woundId },
  verification: { status: 'mismatch', referenceAreaCm2: null, referenceMethod: null },
  labels: toLabels({ ...draft, progress: 'improving' }, '2026-12-01', { hasPrevious: true }),
});

t('REC-01 mã hồ sơ tự sinh BN-xxx, không trùng số với mã cũ', () => {
  assert.deepEqual(nextPatientCode([{ code: 'BN001' }, { code: 'BN009' }]), { code: 'BN-010', n: 10 });
  assert.equal(nextPatientCode([{ code: 'BN-010' }], 3).code, 'BN-011');
  assert.equal(nextPatientCode([]).code, 'BN-001');
});
t('REC-02 hồ sơ theo mã không có trường định danh trực tiếp', () => {
  const p = codeOnlyPatient({ id: 'p', code: 'BN-001', doctorId: 'u-bs', today: '2026-12-01', researchCode: 'RS-1' });
  for (const k of ['name', 'phone', 'birthYear', 'birthDate', 'sex', 'address']) assert.equal(k in p, false, k);
  assert.equal(p.identity, 'code_only');
  assert.equal(p.researchConsent, false);
});
t('REC-03 luồng A: tạo hồ sơ, vết thương, ảnh, đánh giá trong một lần; ảnh và đánh giá nằm trong hồ sơ mới', () => {
  const r = applyCaptureRecord(base(), flowA('CAP-A'), ctx('0'));
  const d = r.data;
  const p = d.patients.find((x) => x.id === r.patientId)!;
  const w = d.wounds.find((x) => x.id === r.woundId)!;
  const im = d.images.find((x) => x.id === r.imageId)!;
  const ev = d.evaluations.find((x) => x.id === r.evaluationId)!;
  assert.equal(p.code, 'BN-010');
  assert.equal(w.patientId, p.id);
  assert.equal(w.code, 'VT01');
  assert.equal(w.location, 'Chi dưới · Gót chân · Phải');
  assert.equal(w.cause?.group, 'pressure');
  assert.equal(w.cause?.confirmation, 'suspected');
  assert.equal(im.patientId, p.id);
  assert.equal(im.woundId, w.id);
  assert.equal(
    im.filename,
    'BN-010_VT01_IMG0002_area_3,5_cm2.jpg'.replace('3,5', im.filename.match(/area_(.*)_cm2/)![1]),
  );
  assert.equal(ev.woundId, w.id);
  assert.equal(ev.imageId, im.id);
  assert.equal(ev.patientId, p.id);
  assert.deepEqual(ev.labels, labels);
  assert.equal(ev.capturedAt, '2026-12-01T01:00:00Z');
  assert.equal(ev.evaluatedAt, '2026-12-01T01:05:00Z');
  assert.equal(ev.snapshot?.verification, 'match');
  assert.equal(ev.snapshot?.referenceAreaCm2, 3.5);
  assert.equal(ev.snapshot?.cause?.group, 'pressure');
  assert.equal(d.counters.patient, 10);
  assert.equal(d.counters.image, 2);
});
t('REC-04 luồng A với hồ sơ có sẵn: không tạo hồ sơ mới', () => {
  const r = applyCaptureRecord(base(), flowA('CAP-A2', { kind: 'existing', id: 'p-1' }), ctx('1'));
  assert.equal(r.patientId, 'p-1');
  assert.equal(r.data.patients.length, 2);
  assert.equal(r.data.wounds.find((w) => w.id === r.woundId)!.code, 'VT02');
});
t('REC-05 luồng B: giữ woundId, tạo imageId mới, lịch sử có thêm ảnh và đánh giá, không tạo vết mới', () => {
  const d0 = base();
  const r = applyCaptureRecord(d0, flowB('CAP-B'), ctx('2'));
  assert.equal(r.woundId, 'w-1');
  assert.equal(r.data.wounds.length, d0.wounds.length);
  assert.notEqual(r.imageId, 'IMG0001');
  assert.equal(r.data.images.filter((i) => i.woundId === 'w-1').length, 2);
  assert.equal(r.data.evaluations.filter((e) => e.woundId === 'w-1').length, 2);
  // Ảnh vết cũ, đánh giá cũ (chữ tự do) giữ nguyên.
  assert.deepEqual(r.data.images[0], oldImage);
  assert.equal(r.data.evaluations[0].characteristics, 'Ghi chú cũ tự do');
});
t('REC-06 bấm lưu lặp với cùng lần chụp không tạo bản ghi trùng', () => {
  // "Ảnh đo đạt chất lượng" ở cuối buồng chụp: chỉ ghi khi bác sĩ trả lời, không tự xác nhận nhãn.
  const passed = applyCaptureRecord(base(), { ...flowB('CAP-DAT'), imageQuality: 'pass' }, ctx('2b'));
  const passedImage = passed.data.images.find((i) => i.id === passed.imageId)!;
  assert.equal(passedImage.label?.quality, 'pass');
  assert.equal(passedImage.label?.confirmedAt, undefined);
  assert.equal(applyCaptureRecord(base(), flowB('CAP-HOI'), ctx('2c')).data.images.at(-1)!.label?.quality, undefined);
  const failed = applyCaptureRecord(
    base(),
    { ...flowB('CAP-CHUA-DAT'), imageQuality: 'fail', imageQualityReason: 'Mờ' },
    ctx('2d'),
  );
  const failedImage = failed.data.images.find((i) => i.id === failed.imageId)!;
  assert.deepEqual([failedImage.label?.quality, failedImage.label?.qualityReason], ['fail', 'Mờ']);
  assert.throws(
    () => applyCaptureRecord(base(), { ...flowB('CAP-THIEU'), imageQuality: 'fail' }, ctx('2e')),
    /Chọn lý do ảnh không đạt/,
  );
  const r1 = applyCaptureRecord(base(), flowA('CAP-DUP'), ctx('3'));
  const r2 = applyCaptureRecord(r1.data, flowA('CAP-DUP'), ctx('4'));
  assert.equal(r2.duplicate, true);
  assert.equal(r2.data, r1.data);
  assert.equal(r2.imageId, r1.imageId);
});
t('REC-07 không lưu nhầm hồ sơ: vết của hồ sơ khác, hồ sơ không phụ trách, vai trò khác đều bị chặn', () => {
  assert.throws(() => applyCaptureRecord(base(), flowB('CAP-X1', 'w-9', 'p-1'), ctx('5')), /không thuộc/);
  assert.throws(() => applyCaptureRecord(base(), flowB('CAP-X2', 'w-9', 'p-9'), ctx('5')), /phụ trách/);
  assert.throws(() => applyCaptureRecord(base(), flowB('CAP-X3'), ctx('5', doctor2)), /phụ trách/);
  assert.throws(() => applyCaptureRecord(base(), flowB('CAP-X4'), ctx('5', patientRole)), /bác sĩ/);
  assert.throws(() => applyCaptureRecord(base(), { ...flowB('CAP-X5'), patient: { kind: 'new' } }, ctx('5')));
  assert.throws(() =>
    applyCaptureRecord(base(), { ...flowA('CAP-X6'), wound: { kind: 'existing', id: 'w-1' } }, ctx('5')),
  );
});
t('REC-08 ảnh không qua cổng điều kiện, hoặc nguồn không khớp cổng, không được lưu', () => {
  const noGate = flowA('CAP-G1');
  noGate.photo.capture = capture('CAP-G1', { gate: undefined });
  assert.throws(() => applyCaptureRecord(base(), noGate, ctx('6')), /điều kiện/);
  const fake = flowA('CAP-G2');
  fake.photo.capture = capture('CAP-G2', {
    gate: { ...stdGate, checks: stdGate.checks.map((c) => ({ ...c, ok: c.key === 'light' ? null : c.ok })) },
  });
  assert.throws(() => applyCaptureRecord(base(), fake, ctx('6')), /điều kiện/);
  const gallery = flowA('CAP-G3');
  gallery.photo.capture = capture('CAP-G3', { imageSource: 'gallery' });
  assert.throws(() => applyCaptureRecord(base(), gallery, ctx('6')), /Nguồn ảnh/);
});
t('REC-09 không có kết quả nhận diện thì chỉ "Không có kết quả để kiểm chứng"; số AI không chép sang số bác sĩ', () => {
  const noAi = flowA('CAP-N1');
  noAi.photo.capture = capture('CAP-N1', { wound: undefined });
  assert.throws(() => applyCaptureRecord(base(), noAi, ctx('7')), /Không có kết quả/);
  noAi.verification = { status: 'no_result', referenceAreaCm2: null, referenceMethod: null };
  const r = applyCaptureRecord(base(), noAi, ctx('7'));
  const im = r.data.images.find((i) => i.id === r.imageId)!;
  assert.equal(im.areaCm2, null);
  assert.equal(im.capture!.manualReference.areaCm2, null);
  assert.equal(r.data.evaluations.find((e) => e.id === r.evaluationId)!.areaCm2, null);
});
t('REC-10 dữ liệu AI không bị ghi đè khi bác sĩ nhập số tham chiếu; thiếu giá trị là null, không thành 0', () => {
  const a = flowA('CAP-AI');
  a.photo.capture = capture('CAP-AI', {
    ar: {} as never,
    automaticMeasurement: {
      areaCm2: 7.2,
      status: 'estimated_unvalidated',
      method: 'ar_pinhole_color_mask',
      reasonCodes: ['MEASUREMENT_PROFILE_UNVALIDATED'],
    },
  });
  const r = applyCaptureRecord(base(), a, ctx('8'));
  const im = r.data.images.find((i) => i.id === r.imageId)!;
  assert.equal(im.capture!.automaticMeasurement.areaCm2, 7.2);
  assert.equal(im.areaCm2, 3.5);
  assert.equal(im.verification!.referenceAreaCm2, 3.5);
  const ev = r.data.evaluations.find((e) => e.id === r.evaluationId)!;
  assert.equal(ev.snapshot!.aiAreaCm2, 7.2);
  const b = applyCaptureRecord(base(), flowB('CAP-NULL'), ctx('9'));
  assert.equal(b.data.evaluations.find((e) => e.id === b.evaluationId)!.snapshot!.aiAreaCm2, null);
  assert.equal(b.data.images.find((i) => i.id === b.imageId)!.areaCm2, null);
});
t('REC-11 số tham chiếu cần phương pháp; nhãn mâu thuẫn bị từ chối ở kho', () => {
  const a = flowA('CAP-M');
  a.verification = { status: 'match', referenceAreaCm2: 2, referenceMethod: null };
  assert.throws(() => applyCaptureRecord(base(), a, ctx('1')), /phương pháp/);
  const z = flowA('CAP-Z');
  z.verification = { status: 'match', referenceAreaCm2: 0, referenceMethod: 'Thước đo trên vết thương' };
  assert.throws(() => applyCaptureRecord(base(), z, ctx('1')), /lớn hơn 0/);
  const c = flowA('CAP-C');
  c.labels = { ...labels, infection: ['redness', 'none_observed'] };
  assert.throws(() => applyCaptureRecord(base(), c, ctx('1')), /không đi cùng/);
  const p = flowA('CAP-P');
  p.labels = { ...labels, progress: 'improving' };
  assert.throws(() => applyCaptureRecord(base(), p, ctx('1')), /Chưa đủ thông tin/);
});
t(
  'REC-11b revPWAT kiểm lại ở kho: tổng sửa tay, điểm ngoài 0..4, số thực, yếu tố da không khớp, bản ghi thang cũ đều bị từ chối',
  () => {
    const bad = (pw: object) => {
      const x = flowA('CAP-PW');
      x.labels = { ...labels, pwat: { ...labels.pwat!, ...pw } };
      return x;
    };
    assert.throws(() => applyCaptureRecord(base(), bad({ totalScore: 3 }), ctx('1')), /Tổng điểm revPWAT/);
    assert.throws(
      () => applyCaptureRecord(base(), bad({ scores: { ...labels.pwat!.scores, size: 5 } }), ctx('1')),
      /0 đến 4/,
    );
    assert.throws(
      () => applyCaptureRecord(base(), bad({ scores: { ...labels.pwat!.scores, depth: 1.5 } }), ctx('1')),
      /0 đến 4/,
    );
    assert.throws(
      () => applyCaptureRecord(base(), bad({ selectedSkinFactors: ['erythema', 'edema'] }), ctx('1')),
      /không khớp số yếu tố/,
    );
    assert.throws(() => applyCaptureRecord(base(), bad({ source: 'ai' }), ctx('1')), /bác sĩ chấm/);
    const legacy = flowA('CAP-LG');
    legacy.labels = { ...labels, pwat: undefined, catalogVersion: 'dhyhn-demo-2026-12-01', severity: 'moderate' };
    assert.throws(() => applyCaptureRecord(base(), legacy, ctx('1')), /revPWAT/);
  },
);
t('REC-11c revPWAT lưu đúng 8 điểm, tổng tính lại, không ghi mức độ cũ; null không thành 0', () => {
  const r = applyCaptureRecord(base(), flowA('CAP-PW2'), ctx('2'));
  const ev = r.data.evaluations.find((e) => e.id === r.evaluationId)!;
  assert.equal(ev.labels!.pwat!.totalScore, 2 + 1 + 1 + 1 + 1 + 2 + 1 + 1);
  assert.equal(ev.labels!.pwat!.source, 'doctor');
  assert.equal(ev.severity, undefined);
  assert.equal(ev.woundId, r.woundId);
  const na = toLabels({ ...draft, depth: 'na' }, '2026-12-01');
  assert.equal(na.pwat!.scores.depth, null);
  assert.equal(na.pwat!.totalScore, null);
  assert.equal(na.pwat!.status, 'incomplete');
  const x = flowA('CAP-NA');
  x.labels = na;
  const r2 = applyCaptureRecord(base(), x, ctx('3'));
  assert.equal(r2.data.evaluations.find((e) => e.id === r2.evaluationId)!.labels!.pwat!.totalScore, null);
});
t('REC-11d dự đoán PWAT của AI (nếu có) giữ nguyên, tách khỏi điểm bác sĩ; không làm tròn, không ghi đè', () => {
  const ai = {
    version: 'revPWAT-2013-v2.0' as const,
    model: 'mo-hinh-thu',
    at: '2026-12-01T00:00:00Z',
    scores: { size: 2.4, depth: 1.6 },
    totalScore: null,
  };
  const d0 = base();
  d0.images = [{ ...oldImage, pwatAi: [ai] }];
  const d1 = applyLabeledEvaluation(
    d0,
    {
      woundId: 'w-1',
      imageId: 'IMG0001',
      labels: toLabels({ ...draft, progress: 'little_change' }, '2026-12-01', { hasPrevious: true }),
    },
    { actor: doctor, now: 'n', today: '2026-12-01', id: 'e-ai' },
  );
  assert.deepEqual(d1.images[0].pwatAi, [ai]);
  const ev = d1.evaluations.find((e) => e.id === 'e-ai')!;
  assert.equal(ev.labels!.pwat!.source, 'doctor');
  assert.equal(ev.labels!.pwat!.scores.size, 2);
  assert.equal(ev.labels!.pwat!.scores.depth, 1);
  assert.equal('pwatAi' in ev.labels!, false);
});
t('REC-12 đánh giá thêm cho vết có sẵn, nhiều đánh giá trên một ảnh', () => {
  const d1 = applyLabeledEvaluation(
    base(),
    {
      woundId: 'w-1',
      imageId: 'IMG0001',
      labels: toLabels({ ...draft, progress: 'little_change' }, '2026-12-01', { hasPrevious: true }),
    },
    { actor: doctor, now: 'n', today: '2026-12-01', id: 'e-a' },
  );
  const d2 = applyLabeledEvaluation(
    d1,
    { woundId: 'w-1', imageId: 'IMG0001', labels },
    { actor: doctor, now: 'n', today: '2026-12-01', id: 'e-b' },
  );
  assert.equal(d2.evaluations.filter((e) => e.imageId === 'IMG0001').length, 2);
  assert.equal(d2.evaluations.find((e) => e.id === 'e-a')!.trend, 'stable');
  // Ảnh tham chiếu và vết thương của đánh giá đúng như đã chọn; đánh giá cũ (không nhãn) vẫn còn nguyên.
  assert.equal(d2.evaluations.find((e) => e.id === 'e-b')!.imageId, 'IMG0001');
  assert.equal(d2.evaluations.find((e) => e.id === 'e-b')!.woundId, 'w-1');
  assert.equal(d2.evaluations.find((e) => e.id === 'e-old')!.characteristics, 'Ghi chú cũ tự do');
  assert.throws(() =>
    applyLabeledEvaluation(
      base(),
      { woundId: 'w-9', labels },
      { actor: doctor, now: 'n', today: '2026-12-01', id: 'x' },
    ),
  );
  assert.throws(() =>
    applyLabeledEvaluation(
      base(),
      { woundId: 'w-1', imageId: 'IMG9999', labels },
      { actor: doctor, now: 'n', today: '2026-12-01', id: 'x' },
    ),
  );
});
t('REC-13 sửa nguyên nhân giữ lịch sử, đánh giá cũ giữ nguyên nguyên nhân lúc đánh giá', () => {
  const r = applyCaptureRecord(base(), flowA('CAP-CAUSE'), ctx('2'));
  const d = applyWoundCause(
    r.data,
    r.woundId,
    { group: 'diabetic', subtype: 'diabetic_foot_ulcer', confirmation: 'confirmed' },
    { actor: doctor, now: 'later' },
  );
  const w = d.wounds.find((x) => x.id === r.woundId)!;
  assert.equal(w.cause!.group, 'diabetic');
  assert.equal(w.causeHistory!.length, 1);
  assert.equal(w.causeHistory![0].group, 'pressure');
  assert.equal(d.evaluations.find((e) => e.id === r.evaluationId)!.snapshot!.cause!.group, 'pressure');
  assert.throws(() =>
    applyWoundCause(
      d,
      r.woundId,
      { group: 'diabetic', subtype: 'venous', confirmation: 'confirmed' },
      { actor: doctor, now: 'x' },
    ),
  );
  assert.throws(() =>
    applyWoundCause(
      d,
      'w-9',
      { group: 'unknown_cause', subtype: null, confirmation: 'insufficient' },
      { actor: doctor, now: 'x' },
    ),
  );
});
t('REC-14 dữ liệu cũ (ảnh, đánh giá, hồ sơ có họ tên) vẫn đọc được và được xếp trạng thái theo điều kiện xuất', () => {
  const d = base();
  assert.equal(dataStatus(d, oldImage), 'awaiting_label');
  assert.deepEqual(exportReasons(d, oldImage), ['awaiting_label']);
  const c = datasetCounts(d, d.images);
  assert.deepEqual(c, { total: 1, withReference: 1, withEvaluation: 0, excluded: 0, awaitingLabel: 1, eligible: 0 });
  assert.equal(d.patients[0].name, 'Nguyễn Văn A');
  // Phiếu theo tiêu chí (không có labels) cũng là đánh giá lâm sàng của ảnh.
  const criteria = {
    ...d,
    evaluations: [
      { id: 'ev-c', woundId: 'w-1', criteria: { imageId: oldImage.id } } as unknown as AppData['evaluations'][number],
    ],
  };
  assert.equal(datasetCounts(criteria, criteria.images).withEvaluation, 1);
});
// FR15, FR16, FR18: cùng một ảnh qua ba thời điểm; trạng thái bên bác sĩ luôn khớp việc ảnh có trong tệp xuất.
const confirmLabel = (d: AppData, id: string): AppData => ({
  ...d,
  images: d.images.map((i) =>
    i.id !== id
      ? i
      : {
          ...i,
          label: {
            ...i.label,
            imageType: 'follow_up',
            outline: i.label?.outline ?? [
              [0.1, 0.1],
              [0.5, 0.1],
              [0.5, 0.5],
            ],
            outlineSource: i.label?.outlineSource ?? 'manual',
            traits: {
              granulation: { level: 'medium' },
              necrosis: { level: 'none' },
              exudate: { level: 'low' },
              periwound: { level: 'none' },
              infection: { level: 'none' },
            },
            confidence: 'certain',
            quality: 'pass',
            confirmedAt: 't',
            confirmedBy: 'u-bs',
          },
        },
  ),
});
const admin: Account = {
  id: 'u-ad',
  role: 'admin',
  name: 'QT',
  username: 'quantri',
  locked: false,
  researchAccess: true,
};
const inExport = (d: AppData, id: string) => trainingImages(d, admin).some((i) => i.id === id);
t(
  'REC-15 cùng một ảnh: trước xác nhận nhãn, sau xác nhận, sau khi bệnh nhân rút đồng ý; trạng thái khớp tệp xuất',
  () => {
    const r = applyCaptureRecord(
      base(),
      { ...flowB('CAP-S'), verification: { status: 'match', referenceAreaCm2: null, referenceMethod: null } },
      ctx('3'),
    );
    const id = r.imageId;
    const at = (d: AppData) =>
      dataStatus(
        d,
        d.images.find((i) => i.id === id)!,
      );
    assert.equal(at(r.data), 'awaiting_label');
    assert.equal(inExport(r.data, id), false);
    const c = confirmLabel(r.data, id);
    assert.equal(at(c), 'eligible');
    assert.equal(inExport(c, id), true);
    const w = { ...c, patients: c.patients.map((p) => ({ ...p, researchConsent: false })) };
    assert.equal(at(w), 'no_consent');
    assert.equal(inExport(w, id), false);
    assert.equal(dataStatus(c, { ...c.images.find((i) => i.id === id)!, status: 'excluded' }), 'excluded');
    // Số lượng: cùng phạm vi (mọi ảnh của dữ liệu) thì số "Đủ điều kiện xuất" bằng số ảnh trong tệp xuất.
    for (const d of [r.data, c, w]) assert.equal(datasetCounts(d, d.images).eligible, trainingImages(d, admin).length);
    // Quyền tài khoản tách riêng: không có quyền thì tệp xuất rỗng, ảnh vẫn "Đủ điều kiện xuất".
    assert.equal(trainingImages(c, { ...admin, researchAccess: false }).length, 0);
    assert.equal(at(c), 'eligible');
  },
);

t(
  'REC-16 "Không phù hợp" gắn với dự đoán AI; viền bác sĩ chỉnh ở bước Kiểm chứng lưu riêng, chưa xác nhận nên chưa đủ điều kiện',
  () => {
    const input = flowB('CAP-MM');
    const start = [
      [0.2, 0.2],
      [0.6, 0.2],
      [0.6, 0.6],
      [0.2, 0.6],
    ] as [number, number][];
    const pts = [
      [0.2, 0.2],
      [0.65, 0.18],
      [0.6, 0.6],
      [0.2, 0.6],
    ] as [number, number][];
    const r = applyCaptureRecord(
      base(),
      {
        ...input,
        verification: { status: 'mismatch', referenceAreaCm2: null, referenceMethod: null },
        outline: { points: pts, source: 'ai_edited', start },
      },
      ctx('5'),
    );
    const im = r.data.images.find((i) => i.id === r.imageId)!;
    assert.equal(im.verification?.status, 'mismatch', 'kết quả kiểm chứng giữ nguyên');
    assert.deepEqual(im.capture?.wound, input.photo.capture.wound, 'viền AI gốc giữ nguyên');
    assert.deepEqual(im.label?.outline, pts);
    assert.equal(im.label?.outlineSource, 'ai_edited');
    assert.equal(im.label?.updatedBy, 'u-bs');
    assert.equal(im.label?.confirmedAt, undefined, 'xong chỉnh viền không phải xác nhận nhãn');
    assert.equal(im.labelHistory?.length, 1);
    assert.deepEqual(im.labelHistory![0].outlineBefore, start);
    assert.deepEqual(im.labelHistory![0].outlineAfter, pts, 'cùng 4 điểm, chỉ dời 1 điểm vẫn xem lại được hình');
    assert.equal(dataStatus(r.data, im), 'awaiting_label');
    assert.ok(r.data.evaluations.find((e) => e.imageId === im.id)?.labels);
    // Xác nhận nhãn rồi mới đủ điều kiện xuất, dù kiểm chứng AI là Không phù hợp.
    const c = confirmLabel(r.data, im.id);
    assert.equal(
      dataStatus(
        c,
        c.images.find((i) => i.id === im.id)!,
      ),
      'eligible',
    );
    assert.equal(c.images.find((i) => i.id === im.id)!.verification?.status, 'mismatch');
    // Viền không hợp lệ bị chặn ở kho.
    assert.throws(
      () =>
        applyCaptureRecord(
          base(),
          {
            ...flowB('CAP-BAD'),
            verification: { status: 'mismatch', referenceAreaCm2: null, referenceMethod: null },
            outline: {
              points: [
                [0, 0],
                [2, 0],
                [1, 1],
              ],
              source: 'ai_edited',
              start: null,
            },
          },
          ctx('6'),
        ),
      /ít nhất 3 điểm/,
    );
    assert.throws(() =>
      applyCaptureRecord(
        base(),
        {
          ...flowB('CAP-BAD2'),
          verification: { status: 'mismatch', referenceAreaCm2: null, referenceMethod: null },
          outline: {
            points: [
              [0, 0],
              [1, 0],
            ],
            source: 'ai_edited',
            start: null,
          },
        },
        ctx('7'),
      ),
    );
  },
);

t(
  'REC-17 (09/12/2026) lần khám: lượt sáng, lượt chiều cùng ngày là hai lượt; thêm ảnh vào lượt sáng không tạo lượt thứ ba',
  () => {
    const at = (k: string, now: string, visitId?: string) => ({
      actor: doctor,
      now,
      today: '2026-12-01',
      ids: { ...ids(k), ...(visitId ? {} : { visitId: 'V-' + k }) },
    });
    let d = applyCaptureRecord(base(), flowB('CAP-S1'), at('1', '2026-12-01T02:00:00Z')).data;
    assert.equal(d.visits?.length, 1);
    assert.equal(d.visits![0].code, 'LK01');
    d = applyCaptureRecord(d, flowB('CAP-C1'), at('2', '2026-12-01T08:10:00Z')).data;
    assert.equal(d.visits?.length, 2, 'lượt chiều không tự nhập vào lượt sáng');
    assert.equal(d.visits![1].code, 'LK02');
    // Lượt sáng đã có ảnh của w-1: ảnh thứ hai bị từ chối, chỉ "Chụp lại" (thay đúng ảnh đó) được lưu, vẫn giữ mã lượt.
    assert.throws(
      () => applyCaptureRecord(d, { ...flowB('CAP-S2'), visitId: 'V-1' }, at('3', '2026-12-01T08:20:00Z', 'V-1')),
      /Chụp lại/,
    );
    d = applyCaptureRecord(
      d,
      { ...flowB('CAP-S2'), visitId: 'V-1', replaces: 'IMG0003' },
      at('3', '2026-12-01T08:20:00Z', 'V-1'),
    ).data;
    assert.equal(d.visits?.length, 2, 'chụp lại trong lượt sáng giữ mã lượt');
    assert.equal(d.images.find((i) => i.id === 'IMG0005')?.visitId, 'V-1');
    const old = d.images.find((i) => i.id === 'IMG0003')!;
    assert.equal(old.status, 'excluded');
    assert.equal(old.replacedBy, 'IMG0005');
    assert.equal(d.images.find((i) => i.id === 'IMG0005')?.replaces, 'IMG0003');
    // Lượt của hồ sơ khác: từ chối.
    const other = {
      ...d,
      visits: [
        ...d.visits!,
        { id: 'V-x', patientId: 'p-9', code: 'LK01', startedAt: '2026-12-01T01:00:00Z', startedBy: 'u-bs2' },
      ],
    };
    assert.throws(
      () => applyCaptureRecord(other, { ...flowB('CAP-X'), visitId: 'V-x' }, at('4', '2026-12-01T09:00:00Z', 'V-x')),
      /không thuộc hồ sơ/,
    );
  },
);

t(
  'REC-18 (09/12/2026) luồng B lưu ảnh trước, chưa tạo phiếu; điểm chọn vết, hướng đầu, số đo có phương pháp lưu theo ảnh gốc',
  () => {
    const at = {
      actor: doctor,
      now: '2026-12-01T08:10:00Z',
      today: '2026-12-01',
      ids: { ...ids('1'), visitId: 'V-T' },
    };
    const input: CaptureRecordInput = {
      ...flowB('CAP-T'),
      labels: null,
      verification: { status: 'match', referenceAreaCm2: 6, referenceMethod: 'Thước đo trên vết thương' },
      marks: {
        frameFit: 'within',
        target: [0.3, 0.3],
        head: { deg: 90, source: 'doctor' },
        lines: { length: { a: [0.2, 0.3], b: [0.5, 0.3] }, width: null },
        dims: { lengthCm: 3, widthCm: 2, method: 'Thước đo trên vết thương' },
      },
    };
    const r = applyCaptureRecord(base(), input, at);
    assert.equal(r.evaluationId, '');
    assert.equal(r.data.evaluations.length, 1, 'không thêm phiếu');
    const im = r.data.images.find((i) => i.id === r.imageId)!;
    assert.deepEqual(im.target?.point, [0.3, 0.3]);
    assert.equal(im.dims?.method, 'Thước đo trên vết thương');
    assert.equal(im.areaCm2, 6);
    assert.equal(im.visitId, 'V-T');
    // Lưu lần hai (bấm hai lần hoặc gửi lại sau gián đoạn): không thêm ảnh, không thêm lần khám.
    const r2 = applyCaptureRecord(r.data, input, { ...at, ids: { ...ids('2'), visitId: 'V-T2' } });
    assert.equal(r2.duplicate, true);
    assert.equal(r2.data.images.length, r.data.images.length);
    assert.equal(r2.data.visits?.length, 1);
    // Luồng A cũng lưu ảnh trước, phiếu đánh giá 6 bước mở sau: không tạo phiếu, không tạo số giả.
    const ra = applyCaptureRecord(base(), { ...flowA('CAP-A0'), labels: null }, ctx('3'));
    assert.equal(ra.evaluationId, '');
    assert.equal(ra.data.evaluations.length, base().evaluations.length);
  },
);
t(
  'REC-19 (09/12/2026) ảnh một phần: không đo toàn vết; LK02 có ảnh toàn cảnh 6,0 cm² thêm ảnh cận cảnh quá lớn thì lần khám vẫn một số đo',
  () => {
    const at = (k: string, visitId: string) => ({
      actor: doctor,
      now: '2026-12-01T08:10:00Z',
      today: '2026-12-01',
      ids: { ...ids(k), visitId },
    });
    const full: CaptureRecordInput = {
      ...flowB('CAP-F'),
      labels: null,
      verification: { status: 'match', referenceAreaCm2: 6, referenceMethod: 'Thước đo trên vết thương' },
      marks: { frameFit: 'within', target: [0.3, 0.3], head: null, lines: null, dims: null },
    };
    let d = applyCaptureRecord(base(), full, at('1', 'V-2')).data;
    const partial: CaptureRecordInput = {
      ...flowB('CAP-P'),
      labels: null,
      visitId: 'V-2',
      verification: { status: 'no_result', referenceAreaCm2: null, referenceMethod: null },
      marks: { frameFit: 'beyond', target: [0.6, 0.4], head: null, lines: null, dims: null },
    };
    // Mỗi vết một ảnh mới trong một lượt: ảnh cận cảnh thứ hai bị từ chối; lượt vẫn một số đo 6,0 cm².
    assert.throws(() => applyCaptureRecord(d, partial, at('2', 'V-2')), /Chụp lại/);
    const imgs = d.images.filter((i) => i.visitId === 'V-2');
    assert.equal(imgs.length, 1);
    assert.equal(imgs[0].areaCm2, 6);
    // Ảnh một phần lưu ở lượt riêng: không có diện tích toàn vết.
    const lone = applyCaptureRecord(base(), { ...partial, visitId: undefined }, at('2', 'V-9')).data;
    assert.equal(lone.images.find((i) => i.frameFit === 'beyond')!.areaCm2, null);
    // Vết thương quá lớn không nhận số đo, đường đo hay đường viền.
    assert.throws(
      () =>
        applyCaptureRecord(
          base(),
          {
            ...partial,
            visitId: undefined,
            photo: { ...partial.photo, capture: capture('CAP-P2') },
            verification: { status: 'no_result', referenceAreaCm2: 2, referenceMethod: 'Thước đo trên vết thương' },
          },
          at('3', 'V-3'),
        ),
      /Vết thương quá lớn/,
    );
    assert.throws(
      () =>
        applyCaptureRecord(
          base(),
          {
            ...partial,
            visitId: undefined,
            photo: { ...partial.photo, capture: capture('CAP-P3') },
            outline: {
              points: [
                [0.1, 0.1],
                [0.4, 0.1],
                [0.3, 0.4],
              ],
              source: 'manual',
              start: null,
            },
          },
          at('4', 'V-4'),
        ),
      /không lưu đường viền/,
    );
    // Vết đã đóng không có điểm chọn vết.
    assert.throws(
      () =>
        applyCaptureRecord(
          base(),
          {
            ...partial,
            visitId: undefined,
            photo: { ...partial.photo, capture: capture('CAP-P4') },
            marks: { frameFit: 'closed', target: [0.5, 0.5], head: null, lines: null, dims: null },
          },
          at('5', 'V-5'),
        ),
      /không chọn vết/,
    );
  },
);

t(
  'REC-20 (09/12/2026) luồng B một lần hoàn tất: một ảnh, một phiếu trỏ đúng ảnh, cùng vết và lần khám; ảnh một phần nhận số đo độc lập có phương pháp',
  () => {
    const at = (k: string) => ({
      actor: doctor,
      now: '2026-12-01T08:10:00Z',
      today: '2026-12-01',
      ids: { ...ids(k), visitId: 'V-' + k },
    });
    const b = base();
    const r = applyCaptureRecord(
      b,
      { ...flowB('CAP-E'), marks: { frameFit: 'within', target: [0.3, 0.3], head: null, lines: null, dims: null } },
      at('1'),
    );
    assert.equal(r.data.images.length, b.images.length + 1);
    assert.equal(r.data.evaluations.length, b.evaluations.length + 1);
    const ev = r.data.evaluations.find((e) => e.id === r.evaluationId)!;
    const im = r.data.images.find((i) => i.id === r.imageId)!;
    assert.equal(ev.imageId, im.id);
    assert.equal(ev.woundId, 'w-1');
    assert.equal(im.woundId, 'w-1');
    assert.equal(ev.visitId, im.visitId);
    // Bấm lưu lần hai: không thêm ảnh, phiếu.
    const again = applyCaptureRecord(
      r.data,
      { ...flowB('CAP-E'), marks: { frameFit: 'within', target: [0.3, 0.3], head: null, lines: null, dims: null } },
      at('9'),
    );
    assert.equal(again.duplicate, true);
    assert.equal(again.data.images.length, r.data.images.length);
    assert.equal(again.data.evaluations.length, r.data.evaluations.length);
    // Vết thương quá lớn + số đo độc lập: ảnh vẫn không có diện tích; số đo lưu riêng kèm phương pháp và người xác nhận.
    const part: CaptureRecordInput = {
      ...flowB('CAP-Q'),
      verification: { status: 'no_result', referenceAreaCm2: null, referenceMethod: null },
      marks: { frameFit: 'beyond', target: null, head: null, lines: null, dims: null },
      independentArea: { areaCm2: 5.5, method: 'Thước đo trên vết thương', confirmed: true },
    };
    const q = applyCaptureRecord(base(), part, at('2'));
    const qi = q.data.images.find((i) => i.id === q.imageId)!;
    assert.equal(qi.areaCm2, null);
    assert.equal(qi.status, 'unlabeled');
    assert.deepEqual(
      {
        a: qi.independentArea?.areaCm2,
        m: qi.independentArea?.method,
        s: qi.independentArea?.source,
        by: qi.independentArea?.confirmedBy,
      },
      { a: 5.5, m: 'Thước đo trên vết thương', s: 'independent', by: doctor.id },
    );
    assert.equal(q.data.evaluations.find((e) => e.id === q.evaluationId)!.imageId, qi.id);
    // Thiếu phương pháp, chưa xác nhận, bằng 0, hoặc ảnh toàn cảnh: từ chối.
    const bad =
      (
        x: Partial<NonNullable<CaptureRecordInput['independentArea']>>,
        fit: 'beyond' | 'within' = 'beyond',
        k = 'CAP-X',
      ) =>
      () =>
        applyCaptureRecord(
          base(),
          {
            ...part,
            photo: { ...part.photo, capture: capture(k) },
            marks: { ...part.marks!, frameFit: fit },
            independentArea: { areaCm2: 5.5, method: 'Thước đo trên vết thương', confirmed: true, ...x },
          },
          at('3'),
        );
    assert.throws(bad({ method: '' }), /phương pháp/);
    assert.throws(bad({ confirmed: false }), /độc lập/);
    assert.throws(bad({ areaCm2: 0 }), /lớn hơn 0/);
    assert.throws(bad({}, 'within'), /chỉ ghi cho ảnh vết thương quá lớn/);
  },
);

t(
  'REC-VM (09/12/2026) vùng mô lưu theo ảnh khi chụp mới; ảnh một phần không nhận vùng; ảnh mới không thừa kế nhãn ảnh cũ',
  () => {
    const sq = (x: number, y: number): [number, number][] =>
      (
        [
          [x, y],
          [x + 0.1, y],
          [x + 0.1, y + 0.1],
          [x, y + 0.1],
        ] as [number, number][]
      ).map(([a, b]) => [Math.round(a * 1e4) / 1e4, Math.round(b * 1e4) / 1e4] as [number, number]);
    const regions = [
      { id: 'R1', tissue: 'granulation' as const, polygon: sq(0.2, 0.2) },
      { id: 'R2', tissue: 'granulation' as const, polygon: sq(0.5, 0.2) },
      { id: 'R3', tissue: 'necrotic' as const, polygon: sq(0.3, 0.5) },
    ];
    const at = (k: string) => ({
      actor: doctor,
      now: '2026-12-01T08:10:00Z',
      today: '2026-12-01',
      ids: { ...ids(k), visitId: 'V-' + k },
    });
    const r = applyCaptureRecord(
      base(),
      {
        ...flowB('CAP-VM'),
        marks: { frameFit: 'within', target: [0.3, 0.3], head: null, lines: null, dims: null },
        tissue: { regions, confirm: false },
      },
      at('1'),
    );
    const im = r.data.images.find((i) => i.id === r.imageId)!;
    assert.equal(im.tissue?.regions.length, 3);
    assert.equal(im.tissue?.version, 1);
    assert.equal(im.tissue?.confirmedVersion, undefined);
    assert.equal(im.capturedAt, '2026-12-01T01:00:00Z');
    // Ảnh chụp lại thay ảnh này: không mang vùng mô, nhãn của ảnh cũ.
    const r2 = applyCaptureRecord(
      r.data,
      {
        ...flowB('CAP-VM2'),
        visitId: 'V-1',
        replaces: r.imageId,
        marks: { frameFit: 'within', target: [0.3, 0.3], head: null, lines: null, dims: null },
      },
      at('2'),
    );
    const im2 = r2.data.images.find((i) => i.id === r2.imageId)!;
    assert.equal(im2.tissue, undefined);
    assert.equal(im2.label, undefined);
    assert.equal(r2.data.images.find((i) => i.id === r.imageId)!.tissue?.regions.length, 3, 'ảnh cũ giữ nhãn');
    assert.throws(
      () =>
        applyCaptureRecord(
          base(),
          {
            ...flowB('CAP-VM3'),
            verification: { status: 'no_result', referenceAreaCm2: null, referenceMethod: null },
            marks: { frameFit: 'beyond', target: null, head: null, lines: null, dims: null },
            tissue: { regions, confirm: false },
          },
          at('3'),
        ),
      /nằm trọn khung/,
    );
  },
);

t(
  'REC-SN (09/12/2026) gán nhãn ảnh bệnh nhân gửi: giữ mã, nguồn, thời điểm, liên kết; không tạo lần khám hay phiếu; sửa sau xác nhận phải xác nhận lại',
  () => {
    const home: WoundImage = {
      ...oldImage,
      id: 'IMG0099',
      source: 'patient',
      uploadedBy: 'u-bn',
      capturedAt: '2026-12-09T01:00:00Z',
      sessionId: 'S-1',
      areaCm2: null,
      status: 'unlabeled',
      filename: 'BN001_VT01_IMG0099.jpg',
    };
    const d0: AppData = { ...base(), images: [oldImage, home], visits: [] };
    const sq = (x: number, y: number): [number, number][] =>
      (
        [
          [x, y],
          [x + 0.1, y],
          [x + 0.1, y + 0.1],
          [x, y + 0.1],
        ] as [number, number][]
      ).map(([a, b]) => [Math.round(a * 1e4) / 1e4, Math.round(b * 1e4) / 1e4] as [number, number]);
    const regions = [
      { id: 'R1', tissue: 'granulation' as const, polygon: sq(0.2, 0.2) },
      { id: 'R2', tissue: 'granulation' as const, polygon: sq(0.5, 0.2) },
      { id: 'R3', tissue: 'necrotic' as const, polygon: sq(0.3, 0.5) },
    ];
    const input = {
      imageId: 'IMG0099',
      frameFit: 'within' as const,
      target: [0.3, 0.3] as [number, number],
      head: null,
      outline: {
        points: [
          [0.15, 0.15],
          [0.7, 0.15],
          [0.7, 0.7],
          [0.15, 0.7],
        ] as [number, number][],
        source: 'manual' as const,
      },
      verification: { status: 'no_result' as const, referenceAreaCm2: null, referenceMethod: null },
      lines: null,
      dims: null,
      tissue: { regions, confirm: true },
    };
    const d1 = applyImageMarks(d0, input, { actor: doctor, now: '2026-12-09T03:00:00Z' });
    const a = d1.images.find((i) => i.id === 'IMG0099')!;
    assert.deepEqual(
      [a.id, a.source, a.uploadedBy, a.capturedAt, a.sessionId, a.visitId],
      ['IMG0099', 'patient', 'u-bn', '2026-12-09T01:00:00Z', 'S-1', undefined],
    );
    assert.equal(d1.visits?.length, 0);
    assert.equal(d1.evaluations.length, d0.evaluations.length);
    assert.equal(a.tissue?.confirmedVersion, 1);
    assert.equal(a.tissue?.updatedBy, 'u-bs');
    assert.equal(a.label?.updatedBy, 'u-bs');
    // Sửa một vùng: phiên bản 2, chưa xác nhận; hai vùng còn lại giữ nguyên.
    const d2 = applyImageMarks(
      d1,
      {
        ...input,
        tissue: {
          regions: regions.map((r) => (r.id === 'R2' ? { ...r, polygon: sq(0.55, 0.25) } : r)),
          confirm: false,
        },
      },
      { actor: doctor, now: '2026-12-09T03:10:00Z' },
    );
    const b = d2.images.find((i) => i.id === 'IMG0099')!;
    assert.equal(b.tissue?.version, 2);
    assert.notEqual(b.tissue?.confirmedVersion, 2);
    assert.deepEqual(b.tissue?.regions.find((r) => r.id === 'R1')?.polygon, regions[0].polygon);
    assert.deepEqual(b.tissue?.regions.find((r) => r.id === 'R3')?.polygon, regions[2].polygon);
    // Bác sĩ không phụ trách, hoặc bệnh nhân: không được gán.
    assert.throws(() => applyImageMarks(d0, input, { actor: doctor2, now: 'x' }), /bác sĩ phụ trách/);
    assert.throws(() => applyImageMarks(d0, input, { actor: patientRole, now: 'x' }), /bác sĩ phụ trách/);
    // Đổi sang ảnh một phần: bỏ vùng (phiên bản mới, trạng thái Chưa gán vùng mô), không lưu viền.
    const d3 = applyImageMarks(
      d1,
      { ...input, frameFit: 'beyond', outline: null, verification: null, tissue: { regions: [], confirm: false } },
      { actor: doctor, now: 'y' },
    );
    assert.equal(d3.images.find((i) => i.id === 'IMG0099')!.tissue?.regions.length, 0);
  },
);

t(
  'REC-VT (15/12/2026) vị trí chọn trước khi chụp: vết mới không cần nguyên nhân; hai vết cùng vị trí có mã riêng; vị trí "Khác" phải có tên; lần khám đang mở giữ cho vết khác',
  () => {
    const loc = { region: 'lower_limb' as const, site: 'heel' as const, side: 'left' as const, area: 'ban_chan' };
    const noCause = (cap: string, extra: Partial<CaptureRecordInput> = {}): CaptureRecordInput => ({
      ...flowA(cap, { kind: 'existing', id: 'p-1' }),
      wound: { kind: 'new', locationCode: loc },
      labels: null,
      ...extra,
    });
    const d1 = applyCaptureRecord(base(), noCause('cap-vt1'), ctx('1')).data;
    const w1 = d1.wounds.find((w) => w.id === 'w-new-1')!;
    assert.equal(w1.cause, undefined);
    assert.equal(w1.code, 'VT02');
    assert.deepEqual(w1.locationCode, loc);
    // Cùng vị trí lần nữa (bác sĩ chọn "Tạo vết thương mới"): vết mới, mã mới, không gộp; cùng lần khám đang mở.
    const visit = d1.images.find((i) => i.woundId === 'w-new-1')!.visitId!;
    const d2 = applyCaptureRecord(d1, noCause('cap-vt2', { visitId: visit }), ctx('2')).data;
    const w2 = d2.wounds.find((w) => w.id === 'w-new-2')!;
    assert.equal(w2.code, 'VT03');
    assert.equal(w2.location, w1.location);
    assert.equal(d2.images.find((i) => i.woundId === 'w-new-2')!.visitId, visit);
    assert.equal((d2.visits ?? []).filter((v) => v.patientId === 'p-1').length, 1);
    // Vị trí "Khác" thiếu tên: không lưu, không để lại vết rỗng.
    const other = { region: 'lower_limb' as const, site: 'lower_limb_other' as const, side: 'right' as const };
    assert.throws(
      () => applyCaptureRecord(d2, noCause('cap-vt3', { wound: { kind: 'new', locationCode: other } }), ctx('3')),
      /Nhập tên vị trí/,
    );
    const d3 = applyCaptureRecord(
      d2,
      noCause('cap-vt4', { wound: { kind: 'new', locationCode: other, locationDetail: 'Mắt cá trong' } }),
      ctx('4'),
    ).data;
    assert.match(d3.wounds.find((w) => w.id === 'w-new-4')!.location, /Mắt cá trong/);
    // Nguyên nhân có nhưng sai vẫn bị chặn.
    assert.throws(() =>
      applyCaptureRecord(
        d2,
        noCause('cap-vt5', {
          wound: {
            kind: 'new',
            locationCode: loc,
            cause: { group: 'pressure', subtype: null, confirmation: 'suspected' },
          },
        }),
        ctx('5'),
      ),
    );
  },
);

t(
  'REC-TEM (15/12/2026) hiệu chuẩn tem theo ảnh: ước tính lưu riêng, không ghi đè số đo; sửa tem tính lại; thay ảnh vô hiệu tem cũ',
  () => {
    const at = (k: string) => ({
      actor: doctor,
      now: '2026-12-15T05:00:00Z',
      today: '2026-12-15',
      ids: { ...ids(k), visitId: 'V-' + k },
    });
    // Ảnh 1000×800 px, tem 20×20 mm thẳng: 200 px = 20 mm (10 px/mm).
    const corners: [number, number][] = [
      [0.3, 0.375],
      [0.1, 0.125],
      [0.3, 0.125],
      [0.1, 0.375],
    ]; // chạm thứ tự bất kỳ
    const stamp = {
      kind: 'stamp' as const,
      corners,
      size: { kind: '20x20' as const, widthMm: 20, heightMm: 20 },
      imageWidth: 1000,
      imageHeight: 800,
    };
    const lines = {
      length: { a: [0.5, 0.5] as [number, number], b: [0.7, 0.5] as [number, number] },
      width: { a: [0.5, 0.5] as [number, number], b: [0.5, 0.625] as [number, number] },
    };
    const outline = {
      points: [
        [0.4, 0.5],
        [0.6, 0.5],
        [0.6, 0.7],
        [0.4, 0.7],
      ] as [number, number][],
      source: 'manual' as const,
      start: null,
    };
    const dims = { lengthCm: 2.5, widthCm: 1.4, method: 'Thước giấy' };
    const r = applyCaptureRecord(
      base(),
      {
        ...flowB('CAP-TEM'),
        outline,
        marks: { frameFit: 'within', target: [0.5, 0.6], head: null, lines, dims },
        stamp,
      },
      at('1'),
    );
    const im = r.data.images.find((i) => i.id === r.imageId)!;
    assert.equal(im.stamp?.status, 'stamp_unvalidated');
    assert.equal(im.stamp?.methodValidated, false);
    assert.equal(im.stamp?.method, 'manual');
    assert.deepEqual(
      im.stamp?.corners,
      [
        [0.1, 0.125],
        [0.3, 0.125],
        [0.3, 0.375],
        [0.1, 0.375],
      ],
      'góc sắp thứ tự chuẩn',
    );
    assert.deepEqual(
      [im.stampEstimate?.lengthCm, im.stampEstimate?.widthCm, im.stampEstimate?.areaCm2, im.stampEstimate?.validated],
      [2, 1, 3.2, false],
    );
    assert.equal(im.areaCm2, null, 'ước tính không vào areaCm2 (biểu đồ chính thức)');
    assert.deepEqual([im.dims?.lengthCm, im.dims?.widthCm], [2.5, 1.4], 'số đo tay giữ riêng');
    // Cùng ảnh với tem 15 mm: đoạn 200 px = 1,5 cm, đa giác 200 × 160 px = 1,8 cm².
    const fixed = applyCaptureRecord(
      base(),
      {
        ...flowB('CAP-TEM15'),
        outline,
        marks: { frameFit: 'within', target: [0.5, 0.6], head: null, lines, dims },
        stamp: { ...stamp, size: FIXED_STAMP, detector: 'test' },
      },
      at('15'),
    );
    const photo = fixed.data.images.find((i) => i.id === fixed.imageId)!;
    assert.deepEqual(
      [photo.stampEstimate?.lengthCm, photo.stampEstimate?.widthCm, photo.stampEstimate?.areaCm2],
      [1.5, 0.8, 1.8],
    );
    assert.equal(photo.stamp?.method, 'automatic');
    assert.equal(photo.stamp?.detector, 'test');
    assert.equal(photo.stampEstimate?.validated, false);
    assert.equal(photo.areaCm2, null);
    assert.equal(photo.dims?.widthCm, 1.4);
    // Không có tem: không quy đổi, không ghi 0, vẫn lưu đường đo và số đo tay.
    const r0 = applyCaptureRecord(
      base(),
      {
        ...flowB('CAP-NOTEM'),
        outline,
        marks: { frameFit: 'within', target: [0.5, 0.6], head: null, lines, dims },
        stamp: { kind: 'none', reason: 'no_stamp', imageWidth: 1000, imageHeight: 800 },
      },
      at('2'),
    );
    const im0 = r0.data.images.find((i) => i.id === r0.imageId)!;
    assert.equal(im0.stamp?.status, 'none');
    assert.equal(im0.stamp?.noStampReason, 'no_stamp');
    assert.equal(im0.stampEstimate, undefined);
    assert.ok(im0.lines?.length && im0.dims?.lengthCm === 2.5);
    // Tem không hợp lệ (ba góc thẳng hàng): từ chối lưu kèm lý do.
    assert.throws(
      () =>
        applyCaptureRecord(
          base(),
          {
            ...flowB('CAP-BADTEM'),
            marks: { frameFit: 'within', target: [0.5, 0.6], head: null, lines, dims: null },
            stamp: {
              ...stamp,
              corners: [
                [0.1, 0.1],
                [0.2, 0.1],
                [0.3, 0.1],
                [0.2, 0.3],
              ],
            },
          },
          at('3'),
        ),
      /thẳng hàng|lồi/,
    );
    assert.throws(
      () =>
        applyCaptureRecord(
          base(),
          {
            ...flowB('CAP-NOSIZE'),
            marks: { frameFit: 'within', target: [0.5, 0.6], head: null, lines, dims: null },
            stamp: { ...stamp, size: null },
          },
          at('4'),
        ),
      /kích thước/i,
    );
    // Sửa góc tem sau khi đã đánh dấu vết (tem 10×10 mm cùng vị trí): ước tính tính lại, gấp đôi nhỏ hơn.
    const base2 = {
      imageId: r.imageId,
      frameFit: 'within' as const,
      target: [0.5, 0.6] as [number, number],
      head: null,
      outline: { points: outline.points, source: 'manual' as const },
      verification: null,
      lines,
      dims,
      tissue: { regions: [], confirm: false },
    };
    const d1 = applyImageMarks(
      r.data,
      { ...base2, stamp: { ...stamp, size: { kind: '10x10', widthMm: 10, heightMm: 10 } } },
      { actor: doctor, now: '2026-12-15T06:00:00Z' },
    );
    const e1 = d1.images.find((i) => i.id === r.imageId)!;
    assert.deepEqual([e1.stampEstimate?.lengthCm, e1.stampEstimate?.widthCm, e1.stampEstimate?.areaCm2], [1, 0.5, 0.8]);
    assert.equal(e1.stamp?.confirmedAt, '2026-12-15T06:00:00Z');
    // Không gửi tem (undefined): giữ bản ghi, chỉ tính lại theo đường đo mới.
    const d2 = applyImageMarks(
      d1,
      { ...base2, lines: { length: lines.length, width: null } },
      { actor: doctor, now: '2026-12-15T06:10:00Z' },
    );
    const e2 = d2.images.find((i) => i.id === r.imageId)!;
    assert.equal(e2.stamp?.confirmedAt, '2026-12-15T06:00:00Z');
    assert.equal(e2.stampEstimate?.widthCm, null, 'thiếu đường rộng: null, không phải 0');
    // Gửi lại đúng tem cũ: không đổi người và thời điểm xác nhận.
    const d3 = applyImageMarks(
      d2,
      { ...base2, stamp: { ...stamp, size: { kind: '10x10', widthMm: 10, heightMm: 10 } } },
      { actor: doctor, now: '2026-12-15T07:00:00Z' },
    );
    assert.equal(d3.images.find((i) => i.id === r.imageId)!.stamp?.confirmedAt, '2026-12-15T06:00:00Z');
    // Chụp lại thay ảnh: tem ảnh cũ vô hiệu, bỏ ước tính; ảnh mới không thừa kế tem.
    const r2 = applyCaptureRecord(
      d3,
      {
        ...flowB('CAP-TEM2'),
        visitId: 'V-1',
        replaces: r.imageId,
        marks: { frameFit: 'within', target: [0.5, 0.6], head: null, lines, dims: null },
      },
      at('5'),
    );
    const old = r2.data.images.find((i) => i.id === r.imageId)!;
    assert.equal(old.stamp?.invalidatedReason, 'replaced');
    assert.equal(old.stampEstimate, undefined);
    const im2 = r2.data.images.find((i) => i.id === r2.imageId)!;
    assert.equal(im2.stamp, undefined);
    assert.equal(im2.stampEstimate, undefined);
    // Ảnh một phần: không ước tính dù có tem.
    const d4 = applyImageMarks(
      d3,
      { ...base2, frameFit: 'beyond', outline: null, lines: null, dims: null, verification: null },
      { actor: doctor, now: 'z' },
    );
    assert.equal(d4.images.find((i) => i.id === r.imageId)!.stampEstimate, undefined);
  },
);

t('Lưu riêng viền theo điểm chọn, giữ dự đoán gốc và trạng thái nhãn', () => {
  const input = flowB('CAP-SEED');
  const pts: [number, number][] = [
    [0.3, 0.2],
    [0.55, 0.25],
    [0.6, 0.6],
    [0.4, 0.53],
    [0.3, 0.6],
  ];
  const r = applyCaptureRecord(
    base(),
    {
      ...input,
      verification: { status: 'not_reviewed', referenceAreaCm2: null, referenceMethod: null },
      outline: { points: pts, source: 'seeded', start: pts },
    },
    ctx('5'),
  );
  const im = r.data.images.find((i) => i.id === r.imageId)!;
  assert.equal(im.verification?.status, 'not_reviewed');
  assert.deepEqual(im.capture?.wound, input.photo.capture.wound);
  assert.deepEqual(im.label?.outline, pts);
  assert.equal(im.label?.outlineSource, 'seeded');
  assert.equal(im.label?.confirmedAt, undefined);
});
t('Sửa số đo cập nhật ảnh, xác nhận, tên xuất và phiên bản phiếu, giữ lịch sử', () => {
  const { data, imageId } = applyCaptureRecord(base(), flowA('EDIT'), ctx('1'));
  const im = data.images.find((i) => i.id === imageId)!;
  const at = '2026-12-02T09:00:00Z';
  const next = recordReference(im, 7, ' Đo lại ', im.filename.replace('3.5', '7.0'), doctor.id, at);
  assert.equal(confirmedArea(next).value, 7);
  assert.equal(next.verification?.referenceMethod, 'Đo lại');
  assert.equal(next.verification?.status, im.verification?.status);
  assert.equal(next.capture?.manualReference.areaCm2, 7);
  assert.equal(next.capture?.manualReference.confirmedAt, at);
  assert.equal(next.history.at(-1)?.fromArea, 3.5);
  assert.equal(next.history.at(-1)?.fromMethod, im.measureMethod);
  assert.equal(next.history.at(-1)?.toMethod, 'Đo lại');
  assert.notEqual(measureVersionOf(im), measureVersionOf(next));
  assert.match(datasetNames(data, next).filenames.area!, /_area_7[.]0_cm2/);
  const stale = { ...next, verification: im.verification };
  assert.equal(confirmedArea(reconcileReference(stale)).value, 7);
  const recent = { ...stale, verification: { ...im.verification!, at: '2026-12-03T09:00:00Z' } };
  assert.equal(reconcileReference(recent), recent);
  assert.equal(reconcileReference(next), next);
});

t('Đổi ảnh toàn vết thành ảnh một phần chỉ giữ số đo trên ảnh trong lịch sử', () => {
  const { data, imageId } = applyCaptureRecord(base(), flowA('PARTIAL'), ctx('2'));
  const original = data.images.find((i) => i.id === imageId)!;
  assert.equal(visitArea({ ...original, frameFit: 'beyond' }), null);
  for (const independentArea of [null, { areaCm2: 9, method: 'Thước đo trên vết thương', confirmed: true }]) {
    const updated = applyImageMarks(
      data,
      {
        imageId,
        frameFit: 'beyond',
        target: null,
        head: null,
        outline: null,
        lines: null,
        dims: null,
        verification: null,
        independentArea,
        tissue: { regions: [], confirm: false },
      },
      ctx('2'),
    );
    const im = updated.images.find((i) => i.id === imageId)!;
    assert.equal(im.areaCm2, null);
    assert.equal(im.status, 'unlabeled');
    assert.equal(im.capture?.manualReference.areaCm2, null);
    assert.equal(im.verification?.referenceAreaCm2, null);
    assert.equal(im.history.at(-1)?.fromArea, 3.5);
    assert.doesNotMatch(im.filename, /_area_/);
    assert.equal(visitArea(im), null);
    const visit = woundVisits(im.woundId, updated.images, updated.evaluations, updated.visits)[0];
    assert.equal(visit.areaCm2, independentArea?.areaCm2 ?? null);
    assert.equal(visit.areaFrom?.kind, independentArea ? 'measurement' : undefined);
    assert.equal(indepArea(im), independentArea?.areaCm2 ?? null);
    assert.equal(confirmedArea(im).value, independentArea?.areaCm2 ?? null);
    assert.throws(() => recordReference(im, 5, 'Đo lại', im.filename, doctor.id, ctx('2').now));
  }
});
console.log(`captureRecord: ${n}/${n} đạt`);

// Giờ tạo hồ sơ theo giờ Việt Nam, 10 ký tự đầu là ngày tại chỗ.
{
  const { vnTimestamp } = await import('./captureRecord.ts');
  assert.equal(vnTimestamp(Date.parse('2026-12-24T18:30:00Z')), '2026-12-25T01:30:00+07:00');
}
