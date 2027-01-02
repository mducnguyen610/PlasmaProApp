// Chạy: node src/lib/capture/captureSet.test.ts
// 16/12/2026 (buổi làm việc với bệnh viện 15/12/2026, mục IV, V, IX, XI, XIII A01..A16): bộ ảnh 1 đến 5 ảnh, một ảnh đại diện.
import {
  applyCompletedCapture,
  applyPhotosOnly,
  captureSaveIds,
  previewCapture,
  readIndependent,
  withoutHalfSaved,
} from './captureAssessment.ts';
import { currentCatalog, newCriteriaDraft, type CriteriaDraft } from '../assessment/criteriaAssessment.ts';
import assert from 'node:assert/strict';
import { applyCaptureRecord, applyImageMarks, exportReasons, type CaptureRecordInput } from './captureRecord.ts';
import {
  setAssessmentState,
  matchingCoverage,
  retainClinicalEntries,
  isHistoricalSource,
  captureDraftVisit,
  assessmentSourceProblem,
  addShot,
  applyChangeRepresentative,
  applyDropCaptureDraft,
  applySaveCaptureDraft,
  canFinish,
  chooseRepresentative,
  counterText,
  draftOf,
  draftScope,
  measureBlocker,
  newDraft,
  removeShot,
  replaceShot,
  setImages,
  setStage,
  visitSet,
  woundSets,
} from './captureSet.ts';
import { needsLabel } from '../images/imageLabel.ts';
import { captureGate, gateRecord } from './gate.ts';
import { woundVisits } from '../wound/visits.ts';
import { coverImage } from '../images/woundImages.ts';
import type { CaptureMetadata } from './types.ts';
import type { Account, AppData, CaptureShot, Patient, Wound, WoundImage } from '../types.ts';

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
// Dữ liệu giả lập để kiểm tra hồ sơ cũ vẫn giữ các trường tên và điện thoại.
const oldPatient: Patient = {
  id: 'p-1',
  code: 'TEST_PATIENT_1',
  name: 'TEST_PATIENT_A',
  birthYear: 1960,
  sex: 'Nam',
  phone: 'TEST_PHONE_A',
  doctorId: 'u-bs',
  researchConsent: true,
  createdAt: '2026-10-01',
};
const otherPatient: Patient = {
  id: 'p-9',
  code: 'TEST_PATIENT_9',
  name: 'TEST_PATIENT_B',
  birthYear: 1970,
  sex: 'Nữ',
  phone: 'TEST_PHONE_B',
  doctorId: 'u-bs2',
  researchConsent: true,
  createdAt: '2026-10-01',
};
const oldWound: Wound = {
  id: 'w-1',
  patientId: 'p-1',
  code: 'VT01',
  location: 'TEST_SITE_A',
  startDate: '2026-10-01',
  status: 'active',
};
const otherWound: Wound = {
  id: 'w-9',
  patientId: 'p-9',
  code: 'VT01',
  location: 'TEST_SITE_B',
  startDate: '2026-10-01',
  status: 'active',
};
const oldImage: WoundImage = {
  id: 'IMG0001',
  woundId: 'w-1',
  patientId: 'p-1',
  uri: null,
  ext: 'jpg',
  filename: 'TEST_PATIENT_1_VT01_IMG0001.jpg',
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
      instructions: 'TEST_INSTRUCTIONS',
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
    cameraReady: true,
    checks: [
      { key: 'wound', label: 'wound', ok: true, detail: '' },
      { key: 'light', label: 'light', ok: true, detail: '' },
    ],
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

const shot = (k: string): CaptureShot => ({
  key: k,
  uri: `data:image/jpeg;base64,${k}`,
  ext: 'jpg',
  takenAt: '2026-12-01T01:00:00Z',
  width: 100,
  height: 80,
  capture: capture('CAP-' + k),
});
const now = '2026-12-01T01:05:00Z';
const draft0 = () =>
  newDraft({
    id: 'nd-1',
    by: 'u-bs',
    scope: draftScope('u-bs', { luong: 'cu', bn: 'p-1', vet: 'w-1' }),
    params: { luong: 'cu', bn: 'p-1', vet: 'w-1' },
    patientId: 'p-1',
    woundId: 'w-1',
    visitId: null,
    now,
  });
const fill = (k: number) => {
  let d = draft0();
  for (let i = 1; i <= k; i++) d = addShot(d, shot('S' + i), now);
  return d;
};

/** Lưu bộ ảnh vào vết có sẵn: ảnh đại diện là S<rep>, các ảnh còn lại là ảnh hỗ trợ. */
const setInput = (
  count: number,
  rep: number,
  prefix = 'S',
  extra: Partial<CaptureRecordInput> = {},
): CaptureRecordInput => {
  const shots = Array.from({ length: count }, (_, i) => shot(prefix + (i + 1)));
  const r = shots[rep - 1];
  return {
    flow: 'existing_wound',
    photo: { uri: r.uri, ext: 'jpg', captureDate: '2026-12-01', capture: r.capture },
    patient: { kind: 'existing', id: 'p-1' },
    wound: { kind: 'existing', id: 'w-1' },
    verification: { status: 'match', referenceAreaCm2: 5.2, referenceMethod: 'Thước đo trên vết thương' },
    labels: null,
    outline: {
      points: [
        [0.2, 0.2],
        [0.6, 0.2],
        [0.6, 0.6],
        [0.2, 0.6],
      ],
      source: 'manual',
      start: null,
    },
    set: {
      id: 'cs-' + prefix,
      repSeq: rep,
      supporting: shots.flatMap((s, i) =>
        i === rep - 1
          ? []
          : [
              {
                id: `IMG${prefix}${i + 1}`,
                seq: i + 1,
                photo: { uri: s.uri, ext: 'jpg' as const, captureDate: '2026-12-01', capture: s.capture },
              },
            ],
      ),
    },
    ...extra,
  };
};
const sctx = (img: string, visitId?: string) => ({
  actor: doctor,
  now,
  today: '2026-12-01',
  ids: {
    patientId: 'x',
    researchCode: 'x',
    woundId: 'x',
    imageId: img,
    evaluationId: 'e-' + img,
    ...(visitId ? { visitId } : {}),
  },
});

t('Số đo độc lập trong phiếu từng phần phải hợp lệ và đã xác nhận', () => {
  const valid = { areaText: '12,5', method: 'Thước đo trên vết thương', confirmedAt: now };
  assert.equal(readIndependent(valid).value?.areaCm2, 12.5);
  assert.equal(readIndependent(undefined).value, null);
  for (const patch of [
    { areaText: '0' },
    { areaText: '-2' },
    { areaText: 'abc' },
    { method: '' },
    { confirmedAt: undefined },
  ]) {
    const result = readIndependent({ ...valid, ...patch });
    assert.ok(result.error);
    assert.equal(result.value, null);
  }
});

t('Phiếu tạm chưa xác nhận ảnh, lưu thật phải kiểm chứng đủ 5 ảnh', () => {
  const input = setInput(5, 1);
  const ctx = sctx('IMG0021');
  const d = base();
  const images = [input.photo, ...input.set!.supporting.map((x) => x.photo)];
  for (const { capture } of images) {
    capture.framing = {
      mode: 'standard',
      whole: true,
      stamps: [
        [
          [0.1, 0.1],
          [0.3, 0.1],
          [0.3, 0.3],
          [0.1, 0.3],
        ],
      ],
    };
    capture.visualReview = { framing: false, lighting: false, sharpness: false, reviewedAt: '' };
  }
  input.photo.capture.tissueUnavailableReason = 'Không rõ mô';
  input.stamp = {
    kind: 'stamp',
    corners: input.photo.capture.framing!.stamps[0],
    size: { kind: '15x15', widthMm: 15, heightMm: 15 },
    imageWidth: 100,
    imageHeight: 80,
  };
  const preview = previewCapture(d, input, doctor, now, ctx.today);
  const pending = preview.data.images.find((im) => im.id === preview.imageId);
  assert.equal(pending?.capture?.visualReview.framing, false);
  assert.throws(() => applyCaptureRecord(d, input, ctx), /Kiểm tra đủ bờ và tem/);
  images[4].capture.framing!.stamps.push([
    [0.6, 0.6],
    [0.8, 0.6],
    [0.8, 0.8],
    [0.6, 0.8],
  ]);
  assert.doesNotThrow(() => previewCapture(d, input, doctor, now, ctx.today));
  images[4].capture.framing!.stamps = [];
  assert.throws(() => previewCapture(d, input, doctor, now, ctx.today), /đủ tem/);
});

t('Máy chủ đã nhận bộ ảnh mà chưa nhận phiếu: nháp của bộ đó vẫn mở được phiếu', () => {
  const ids = captureSaveIds('cd-00000000-0000-4000-8000-0000000000a0')!;
  assert.deepEqual(
    [ids.woundId, ids.setId, ids.imageIds[4]],
    [
      '00000000-0000-4000-8000-0000000000a1',
      '00000000-0000-4000-8000-0000000000a2',
      '00000000-0000-4000-8000-0000000000a9',
    ],
  );
  assert.equal(captureSaveIds('cd-1'), null);
  const input = setInput(5, 1),
    ctx = sctx('IMG0021');
  input.set!.id = ids.setId;
  const d = base(),
    half = applyCaptureRecord(d, input, ctx).data;
  assert.equal(half.captureSets!.at(-1)!.id, ids.setId);
  assert.throws(() => previewCapture(half, input, doctor, now, ctx.today), /đã được lưu/);
  const clean = withoutHalfSaved(half, ids);
  assert.equal(clean.images.length, d.images.length);
  assert.doesNotThrow(() => previewCapture(clean, input, doctor, now, ctx.today));
  // Đã có phiếu, hoặc bộ của nháp khác: giữ nguyên, vẫn báo đã lưu.
  const done = {
    ...half,
    captureSets: half.captureSets!.map((x) => (x.id === ids.setId ? { ...x, assessmentId: 'e' } : x)),
  };
  assert.equal(withoutHalfSaved(done, ids), done);
  assert.equal(withoutHalfSaved(half, captureSaveIds('cd-00000000-0000-4000-8000-0000000000b0')), half);
});

t('Bộ mới chỉ được ghi cùng phiếu đủ mục, đúng bộ và đúng ảnh đại diện', () => {
  const input = setInput(5, 2);
  const ctx = sctx('IMG0021');
  const dr = chooseRepresentative(fill(5), 'S2', now);
  const d = applySaveCaptureDraft(base(), dr, doctor);
  const snapshot = JSON.stringify(d);
  const preview = previewCapture(d, input, doctor, now, ctx.today);
  assert.equal(preview.data.images.length, d.images.length + 5);
  assert.equal(JSON.stringify(d), snapshot);
  assert.throws(() => applyCompletedCapture(d, input, ctx, dr), /Bộ ảnh đã thay đổi/);
  const empty = newCriteriaDraft(currentCatalog(d));
  const withForm = (criteria?: CriteriaDraft) =>
    applySaveCaptureDraft(
      d,
      {
        ...dr,
        annotation: { state: '{}', captureId: input.photo.capture.captureId, criteria },
      },
      doctor,
    );
  assert.throws(() => applyCompletedCapture(withForm(), input, ctx, dr), /Điền phiếu/);
  const partial = withForm(empty);
  assert.throws(() => applyCompletedCapture(partial, input, ctx, dr), /chưa|thiếu/i);
  assert.equal(partial.images.length, d.images.length);
  assert.equal(partial.evaluations.length, d.evaluations.length);
  assert.equal(partial.captureDrafts?.length, 1);
  const ready = withForm({
    ...empty,
    symptomSource: 'doctor_exam',
    followUp: 'continue',
    reviewDate: 'undetermined',
    entries: Object.fromEntries(
      currentCatalog(d)
        .criteria.filter((c) => c.required)
        .map((c) => [c.id, { status: 'unable', value: null }]),
    ),
  });
  assert.throws(() => applyCompletedCapture(ready, input, ctx, { ...dr, updatedAt: 'stale' }), /Bộ ảnh đã thay đổi/);
  assert.throws(() => applyCompletedCapture(ready, setInput(5, 1), ctx, dr), /Bộ ảnh đã thay đổi/);
  const result = applyCompletedCapture(ready, input, ctx, dr);
  const data = result.data;
  assert.equal(data.images.length, d.images.length + 5);
  assert.equal(data.evaluations.length, d.evaluations.length + 1);
  assert.equal(data.captureSets?.[0].assessmentId, result.evaluationId);
  assert.equal(data.evaluations.find((e) => e.id === result.evaluationId)?.imageId, result.imageId);
  assert.equal(data.captureDrafts?.length, 0);
  assert.equal(data.evaluationDrafts?.length, 0);
  const repeat = applyCompletedCapture(data, input, ctx, dr);
  assert.equal(repeat.duplicate, true);
  assert.equal(repeat.evaluationId, result.evaluationId);
  assert.equal(repeat.data, data);
});

t('Lưu bộ ảnh khi chưa có phiếu: chưa đánh giá, giữ phần đã điền làm phiếu nháp', () => {
  const input = setInput(5, 2);
  const ctx = sctx('IMG0021');
  const dr = fill(5);
  const d = applySaveCaptureDraft(base(), dr, doctor);
  assert.throws(() => applyPhotosOnly(d, input, ctx, { ...dr, updatedAt: 'stale' }), /Bộ ảnh đã thay đổi/);
  assert.throws(() => applyPhotosOnly(d, setInput(4, 1), ctx, dr));
  const result = applyPhotosOnly(d, input, ctx, dr);
  const set = result.data.captureSets!.at(-1)!;
  assert.equal(result.evaluationId, '');
  assert.equal(result.data.images.length, d.images.length + 5);
  assert.equal(result.data.evaluations.length, d.evaluations.length);
  assert.equal(result.data.captureDrafts?.length, 0);
  assert.equal(result.data.evaluationDrafts?.length ?? 0, 0);
  assert.equal(set.assessmentId, undefined);
  assert.equal(setAssessmentState(result.data, set, doctor.id), 'none');
  assert.equal(applyPhotosOnly(result.data, input, ctx, dr).duplicate, true);
  // Đã điền một phần: thành phiếu nháp của đúng bộ ảnh này.
  const criteria = {
    ...newCriteriaDraft(currentCatalog(d)),
    entries: { 'exu-amount': { status: 'assessed' as const, value: 'low' } },
  };
  const annotation = { state: '{}', captureId: input.photo.capture.captureId, criteria };
  const half = applyPhotosOnly(applySaveCaptureDraft(d, { ...dr, annotation }, doctor), input, ctx, dr).data;
  const form = half.evaluationDrafts!.at(-1)!;
  assert.equal(form.captureSetId, half.captureSets!.at(-1)!.id);
  assert.deepEqual(form.criteria!.entries, criteria.entries);
  assert.equal(setAssessmentState(half, half.captureSets!.at(-1)!, doctor.id), 'draft');
});

t('A01 chưa có ảnh: bộ trống, không hoàn tất được', () => {
  assert.equal(setStage(0), 'empty');
  assert.equal(canFinish(0), false);
  assert.equal(counterText(0), '0/5 ảnh');
});
t('A02 chỉ đọc bộ cũ với một hoặc hai ảnh, không nhận bộ trống hoặc quá 5 ảnh', () => {
  assert.match(measureBlocker(fill(0))!, /tối thiểu 5/);
  assert.equal(canFinish(6), false);
  for (const n of [1, 2]) {
    assert.equal(setStage(n), 'ready');
    assert.equal(canFinish(n), false);
    assert.ok(measureBlocker(chooseRepresentative(fill(n), 'S1', now)));
    const { data } = applyCaptureRecord(base(), setInput(n, 1), sctx('IMG0010', 'V-1'));
    const set = data.captureSets![0];
    assert.equal(set.status, 'complete');
    assert.equal(set.imageIds.length, n);
    assert.equal(set.representativeImageId, 'IMG0010');
    assert.equal(assessmentSourceProblem(data, { woundId: 'w-1', visitId: 'V-1', imageId: 'IMG0010' }), null);
  }
});
t('A03 3 ảnh: chỉ lưu nháp hoặc chụp thêm', () => {
  assert.equal(setStage(3), 'ready');
  assert.equal(canFinish(3), false);
  assert.equal(counterText(3), '3/5 ảnh');
});
t('A04 4 ảnh: vẫn chụp thêm được', () => {
  assert.equal(setStage(4), 'ready');
  assert.doesNotThrow(() => addShot(fill(4), shot('S5'), now));
});
t('A05 5 ảnh: đủ, không có ảnh thứ 6', () => {
  assert.equal(setStage(5), 'full');
  assert.throws(() => addShot(fill(5), shot('S6'), now), /đã đủ 5 ảnh/);
});
t('A06 chụp lại chỉ thay đúng ảnh đã chọn, giữ lịch sử, ảnh đại diện bị thay thì phải chọn lại', () => {
  let d = chooseRepresentative(fill(3), 'S2', now);
  d = replaceShot(d, 'S2', shot('S2b'), now);
  assert.deepEqual(
    d.shots.map((s) => s.key),
    ['S1', 'S2b', 'S3'],
  );
  assert.equal(d.representativeKey, null);
  const ev = d.history.at(-1)!;
  assert.equal(ev.action, 'replace');
  assert.equal(ev.oldKey, 'S2');
  assert.equal(ev.oldUri, 'data:image/jpeg;base64,S2');
  d = chooseRepresentative(d, 'S1', now);
  assert.equal(replaceShot(d, 'S3', shot('S3b'), now).representativeKey, 'S1', 'thay ảnh khác không bỏ đại diện');
});
t('A07 còn 2 ảnh sau khi xóa ảnh đại diện thì chọn lại', () => {
  let d = chooseRepresentative(fill(3), 'S3', now);
  d = removeShot(d, 'S3', now);
  assert.equal(d.shots.length, 2);
  assert.equal(d.representativeKey, null);
  assert.match(measureBlocker(d)!, /tối thiểu 5/);
});
t('A08 chưa chọn ảnh đại diện thì chưa sang Đo và gán nhãn; chọn ảnh ngoài bộ bị từ chối', () => {
  assert.equal(measureBlocker(fill(5)), 'Chọn một ảnh đại diện.');
  assert.equal(measureBlocker(chooseRepresentative(fill(5), 'S1', now)), null);
  assert.throws(() => chooseRepresentative(fill(3), 'X', now), /không thuộc bộ/);
});
t('A09 nháp tự lưu, mở lại đúng ngữ cảnh, không tạo nháp trùng, bỏ nháp được', () => {
  let data = applySaveCaptureDraft(base(), fill(1), doctor);
  data = applySaveCaptureDraft(data, fill(2), doctor);
  assert.equal(data.captureDrafts!.length, 1);
  assert.equal(draftOf(data, draft0().scope)!.shots.length, 2);
  // Ngữ cảnh khác (vết khác) là nháp khác.
  assert.equal(draftOf(data, draftScope('u-bs', { luong: 'cu', bn: 'p-1', vet: 'w-2' })), undefined);
  assert.throws(() => applySaveCaptureDraft(data, fill(2), doctor2), /bác sĩ đang chụp/);
  assert.equal(applyDropCaptureDraft(data, 'nd-1').captureDrafts!.length, 0);
  // Nháp chưa xác nhận lưu không vào hồ sơ: không tạo ảnh, lần khám, phiếu.
  assert.equal(data.images.length, 1);
  assert.equal(data.evaluations.length, 1);
});
t('A09b nháp cũ theo lựa chọn lần khám và nháp mới không đổi chỗ', () => {
  const { data } = applyCaptureRecord(base(), setInput(3, 1), sctx('IMG0010', 'V-1'));
  const legacy = { ...fill(1), params: { ...draft0().params, lkChon: 'V-1' } };
  assert.equal(captureDraftVisit(legacy), 'V-1');
  const old = applySaveCaptureDraft(data, legacy, doctor);
  const fresh = {
    ...fill(1),
    id: 'nd-2',
    scope: draftScope(doctor.id, { vet: 'w-1', lk: 'new' }),
    params: { woundId: 'w-1', lanKham: 'moi' },
  };
  const both = applySaveCaptureDraft(old, fresh, doctor);
  assert.deepEqual(both.captureDrafts!.map(captureDraftVisit), ['V-1', 'new']);
  assert.throws(() => applySaveCaptureDraft(both, { ...fresh, id: legacy.id }, doctor), /lần khám/);
  assert.throws(() => applySaveCaptureDraft(both, { ...fresh, visitId: 'V-1' }, doctor), /lần khám/);
  assert.throws(() => applySaveCaptureDraft(data, { ...legacy, params: { lkChon: 'khong-co' } }, doctor), /lần khám/);
});
t('A10 lưu bộ 4 ảnh: một bản ghi bộ, 1 ảnh đại diện có số đo, 3 ảnh hỗ trợ không có hình học', () => {
  const r = applyCaptureRecord(base(), setInput(4, 2), sctx('IMG0010', 'V-1'));
  const d = r.data;
  const set = d.captureSets![0];
  assert.equal(d.captureSets!.length, 1);
  assert.deepEqual(set.imageIds, ['IMGS1', 'IMG0010', 'IMGS3', 'IMGS4'], 'theo thứ tự chụp');
  assert.equal(set.representativeImageId, 'IMG0010');
  assert.equal(set.visitId, 'V-1');
  assert.equal(set.status, 'complete');
  const rep = d.images.find((i) => i.id === 'IMG0010')!;
  assert.equal(rep.setRole, 'representative');
  assert.equal(rep.setSeq, 2);
  assert.equal(rep.areaCm2, 5.2);
  assert.ok(rep.label?.outline);
  for (const id of ['IMGS1', 'IMGS3', 'IMGS4']) {
    const s = d.images.find((i) => i.id === id)!;
    assert.equal(s.setRole, 'supporting');
    assert.equal(s.captureSetId, set.id);
    assert.equal(s.visitId, 'V-1');
    assert.equal(s.areaCm2, null);
    assert.equal(s.label, undefined);
    assert.equal(s.lines, undefined);
    assert.equal(s.tissue, undefined);
    assert.equal(s.stamp, undefined);
    assert.equal(s.verification, undefined);
    assert.ok(s.uri, 'giữ ảnh gốc');
  }
  assert.equal(setImages(d, set).filter((x) => x.representative).length, 1);
  assert.equal(visitSet(d, 'w-1', 'V-1')!.id, set.id);
  assert.equal(d.counters.image >= 10, true);
});
t('A11 bộ trên 5 ảnh, thứ tự trùng, ảnh hỗ trợ chưa qua kiểm tra: không lưu', () => {
  assert.throws(() => applyCaptureRecord(base(), setInput(6, 1), sctx('IMG0010')), /tối đa 5/);
  const dup = setInput(3, 1);
  dup.set!.supporting[1].seq = 2;
  assert.throws(() => applyCaptureRecord(base(), dup, sctx('IMG0010')), /Thứ tự/);
  const bad = setInput(3, 1);
  bad.set!.supporting[0].photo.capture = { ...bad.set!.supporting[0].photo.capture, gate: undefined };
  assert.throws(() => applyCaptureRecord(base(), bad, sctx('IMG0010')), /kiểm tra chất lượng/);
});
t('A12 lưu lặp cùng mã chụp: không tạo bộ, ảnh trùng', () => {
  const r1 = applyCaptureRecord(base(), setInput(3, 1), sctx('IMG0010', 'V-1'));
  const r2 = applyCaptureRecord(r1.data, setInput(3, 1), sctx('IMG0011', 'V-1'));
  assert.throws(
    () => applyCaptureRecord(r1.data, setInput(3, 1), { ...sctx('IMG0011', 'V-1'), actor: doctor2 }),
    /người phụ trách/,
  );
  assert.equal(r2.duplicate, true);
  assert.equal(r2.data.captureSets!.length, 1);
  assert.equal(r2.data.images.length, r1.data.images.length);
});
t(
  'A13 chụp lại cả bộ trong cùng lần khám: bộ cũ chuyển "đã thay", ảnh cũ giữ (Không sử dụng), không có hai bộ đang dùng',
  () => {
    const r1 = applyCaptureRecord(base(), setInput(3, 1), sctx('IMG0010', 'V-1'));
    assert.throws(() => applyCaptureRecord(r1.data, setInput(3, 1, 'T'), sctx('IMG0020', 'V-1')), /Chụp lại/);
    r1.data.images.find((i) => i.id === 'IMG0010')!.retakeRequested = 'Ảnh mờ';
    const r2 = applyCaptureRecord(
      r1.data,
      setInput(3, 1, 'T', { visitId: 'V-1', replaces: 'IMG0010' }),
      sctx('IMG0020', 'V-1'),
    );
    assert.equal(r2.data.images.find((i) => i.id === 'IMG0010')!.retakeRequested, undefined);
    const sets = r2.data.captureSets!;
    assert.equal(sets.find((s) => s.id === 'cs-S')!.status, 'replaced');
    assert.equal(isHistoricalSource(r2.data, { captureSetId: 'cs-S' }), true);
    assert.equal(isHistoricalSource(r2.data, { imageId: 'IMG0010' }), true);
    assert.equal(isHistoricalSource(r2.data, { imageId: 'IMG0020' }), false);
    assert.equal(woundSets(r2.data, 'w-1').length, 1);
    for (const id of ['IMG0010', 'IMGS2', 'IMGS3'])
      assert.equal(r2.data.images.find((i) => i.id === id)!.status, 'excluded');
  },
);
t('A14 ảnh hỗ trợ không tính là ảnh thiếu nhãn, không làm ảnh bìa, không vào tập có nhãn', () => {
  const d = applyCaptureRecord(base(), setInput(4, 3), sctx('IMG0010', 'V-1')).data;
  const sup = d.images.filter((i) => i.setRole === 'supporting');
  assert.equal(sup.filter((i) => needsLabel(i)).length, 0);
  assert.equal(coverImage(d.images, 'w-1')!.id, 'IMG0010');
  for (const s of sup) assert.ok(exportReasons(d, s).includes('supporting'));
  // Liên kết bộ ảnh giữ trên từng ảnh để bản xuất nghiên cứu truy được (research.ts ghi capture_set_id, set_seq, image_role).
  for (const s of sup) {
    assert.equal(s.captureSetId, 'cs-S');
    assert.equal(s.label?.outline, undefined, 'không chép viền sang ảnh hỗ trợ');
  }
});
t('A15 biểu đồ: một điểm mỗi lần khám, lấy số đo của ảnh đại diện (không theo mã nhỏ nhất, không trung bình)', () => {
  const d = applyCaptureRecord(base(), setInput(4, 3), sctx('IMG0010', 'V-1')).data;
  // Ảnh hỗ trợ có mã nhỏ hơn: trước đây quy tắc "mã nhỏ nhất" có thể chọn nhầm.
  const v = woundVisits('w-1', d.images, d.evaluations, d.visits).find((x) => x.key === 'V-1')!;
  assert.equal(v.areaCm2, 5.2);
  assert.deepEqual(v.areaFrom, { kind: 'image', id: 'IMG0010' });
  assert.equal(v.imageIds.length, 4, 'một lần khám, bốn ảnh');
});
t(
  'A16 đổi ảnh đại diện sau khi đo: kết quả cũ ở lại ảnh cũ, ảnh mới không thừa kế, lần khám chưa có số đo, cần xác nhận lại',
  () => {
    const d = applyCaptureRecord(base(), setInput(3, 1), sctx('IMG0010', 'V-1')).data;
    const d2 = applyChangeRepresentative(d, 'cs-S', 'IMGS2', { actor: doctor, now: '2026-12-01T02:00:00Z' });
    const set = d2.captureSets![0];
    assert.equal(set.representativeImageId, 'IMGS2');
    assert.equal(set.needsReconfirm, true);
    assert.deepEqual(set.repHistory, [{ at: '2026-12-01T02:00:00Z', by: 'u-bs', from: 'IMG0010', to: 'IMGS2' }]);
    const old = d2.images.find((i) => i.id === 'IMG0010')!,
      nw = d2.images.find((i) => i.id === 'IMGS2')!;
    assert.equal(old.areaCm2, 5.2);
    assert.ok(old.label?.outline, 'nhãn cũ giữ làm lịch sử');
    assert.equal(old.setRole, 'supporting');
    assert.equal(nw.areaCm2, null);
    assert.equal(nw.label, undefined);
    assert.equal(nw.setRole, 'representative');
    assert.equal(d2.images.length, d.images.length, 'không mất ảnh');
    const v = woundVisits('w-1', d2.images, d2.evaluations, d2.visits).find((x) => x.key === 'V-1')!;
    assert.equal(v.areaCm2, null, 'chưa đo ảnh đại diện mới: thiếu, không thay bằng số cũ, không thành 0');
    assert.equal(needsLabel(nw), true);
    assert.equal(needsLabel(old), false);
    // Đo ảnh đại diện mới bằng công cụ chung: lần khám có số đo mới.
    const d3 = applyImageMarks(
      d2,
      {
        imageId: 'IMGS2',
        frameFit: 'within',
        target: null,
        head: null,
        outline: {
          points: [
            [0.1, 0.1],
            [0.5, 0.1],
            [0.5, 0.5],
          ],
          source: 'manual',
        },
        verification: { status: 'match', referenceAreaCm2: 4.8, referenceMethod: 'Thước đo trên vết thương' },
        lines: null,
        dims: null,
        tissue: { regions: [], confirm: false },
      },
      { actor: doctor, now: '2026-12-01T02:10:00Z' },
    );
    assert.equal(woundVisits('w-1', d3.images, d3.evaluations, d3.visits).find((x) => x.key === 'V-1')!.areaCm2, 4.8);
    assert.throws(() => applyChangeRepresentative(d, 'cs-S', 'IMG0001', { actor: doctor, now }), /không thuộc bộ/);
  },
);
t('A17 dữ liệu cũ (ảnh đơn lẻ, không có bộ) đọc như trước', () => {
  const v = woundVisits('w-1', base().images, base().evaluations, []);
  assert.equal(v[0].areaCm2, 4);
  void (0 as unknown as Patient | Wound | WoundImage | AppData);
});
t('Thay ảnh đo chỉ bỏ kết quả gắn với ảnh và giữ thông tin nhập tay', () => {
  const original: CriteriaDraft = {
    version: 1,
    step: 3,
    newWound: { cause: {}, onset: '29/02/2024' },
    ack: { measure: 'm1', tissue: 1 },
    tissueReason: 'Không rõ vùng mô',
    symptomSource: 'doctor_exam',
    entries: {
      'sym-pain': { status: 'assessed', value: 3, source: 'manual' },
      'bed-necrotic-pct': { status: 'assessed', value: 20, source: 'region_estimate' },
      'size-area': { status: 'unable', value: null },
      'size-edge': { status: 'assessed', value: 'rolled', source: 'manual' },
    },
  };
  const kept = retainClinicalEntries(original);
  assert.deepEqual(kept.newWound, original.newWound);
  assert.equal(kept.step, 0);
  assert.equal(kept.ack, undefined);
  assert.equal(kept.tissueReason, undefined);
  assert.equal(kept.symptomSource, original.symptomSource);
  assert.deepEqual(Object.keys(kept.entries), ['sym-pain', 'size-edge']);
  assert.equal(Object.keys(original.entries).length, 4);
});
t('Độ phủ chỉ khôi phục cho cùng 5 ảnh theo đúng thứ tự', () => {
  const d = fill(5);
  d.coverage = { status: 'partial', reason: 'Không đổi tư thế', captureIds: d.shots.map((s) => s.capture.captureId) };
  assert.deepEqual(matchingCoverage(d), d.coverage);
  assert.equal(matchingCoverage({ ...d, shots: [...d.shots].reverse() }), undefined);
  assert.equal(matchingCoverage({ ...d, shots: d.shots.slice(1) }), undefined);
  assert.equal(replaceShot(d, 'S1', shot('new'), now).coverage, undefined);
  assert.equal(removeShot(d, 'S2', now).coverage, undefined);
});
console.log(`captureSet: đạt ${n} ca`);
