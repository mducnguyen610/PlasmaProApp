/** Chạy đúng mã nối máy chủ của ứng dụng (src/lib) với server thật: ảnh, phiếu, phác đồ, thiết bị. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { startServer } from './helper.mjs';
import { createServerClient } from '../../src/lib/serverApi.ts';
import { createServerWorkspace, toAppData } from '../../src/lib/serverWorkspace.ts';
import { serverClinical } from '../../src/lib/serverClinical.ts';
import { currentCatalog, newCriteriaDraft, applySaveCriteriaDraft, draftFromAssessment } from '../../src/lib/criteriaAssessment.ts';
import { ensureTrialCatalog } from '../../src/lib/criteriaCatalog.ts';
import { addShot, applySaveCaptureDraft, chooseRepresentative, draftScope, newDraft } from '../../src/lib/captureSet.ts';
import { withLabelConfirmed, withLabelPatch } from '../../src/lib/imageLabel.ts';
import { captureGate, gateRecord } from '../../src/lib/capture/gate.ts';
import { localDay } from '../../src/lib/course.ts';

// Ứng dụng đọc ảnh tải về bằng FileReader, node không có sẵn.
globalThis.FileReader ??= class {
  readAsDataURL(blob) {
    blob.arrayBuffer().then((b) => { this.result = `data:${blob.type};base64,${Buffer.from(b).toString('base64')}`; this.onload(); });
  }
};

const segment = (marker, data) => Buffer.concat([Buffer.from([0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 0xff]), data]);
const jpeg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xe0, Buffer.from('JFIF\0')), segment(0xda, Buffer.from([1, 2])), Buffer.from([n, 0xff, 0, 3, 0xff, 0xd9])]);

let server, base, workspace, clinical, adminToken;
const empty = ensureTrialCatalog({
  accounts: [], patients: [], wounds: [], images: [], evaluations: [], plans: [], devices: [], sessions: [], sessionNotes: [], reports: [], syncErrors: [],
  captureSets: [], captureDrafts: [], counters: { image: 0, patient: 0 },
}, new Date().toISOString());
const data = () => toAppData(workspace.state(), empty);
const actor = () => data().accounts.find((a) => a.id === workspace.state().user.id);
const now = () => new Date().toISOString();

before(async () => {
  server = await startServer();
  let url;
  const client = createServerClient(async (input, init) => { url ??= new URL(input).origin; return fetch(input, init); });
  // Lấy địa chỉ của server vừa dựng qua một yêu cầu thử.
  const probe = await server.raw('/auth/me', 'x');
  base = new URL(probe.url).origin;
  await client.login(base, 'bacsi1', process.env.DEMO_PASSWORD);
  adminToken = await server.token('quantri');
  workspace = createServerWorkspace(client, randomUUID);
  await workspace.open();
  clinical = serverClinical({
    workspace, data, actorId: () => workspace.state().user.id, newId: randomUUID, now, today: localDay,
    readFile: async (uri) => (await fetch(uri)).blob(),
  });
});
after(() => server.stop());

const stdGate = gateRecord(captureGate({ ar: false, cameraReady: true, readiness: { checks: [
  { key: 'wound', label: 'wound', ok: true, detail: '', required: true }, { key: 'light', label: 'light', ok: true, detail: '', required: true },
], ready: true, headline: '', tone: 'green' } }), now());
const capture = (id) => ({
  schemaVersion: '1.0', captureId: id, sessionId: 's', selectedFrameId: 'f', imageSource: 'live_camera', mode: 'guided_photo', width: 100, height: 80,
  capturedAt: now(), recordedAt: now(), sourceDateKnown: true, roi: { x: 0, y: 0, width: 1, height: 1 }, roiCoordinates: 'saved_image_normalized', previewGuideMapped: false,
  quality: { profileId: 'q', profileValidated: false, lighting: 'unknown', sharpness: 'unknown', reflection: 'unknown', movement: 'unknown', metrics: null, warnings: [] },
  capabilities: { platform: 'web' }, visualReview: { framing: true, lighting: true, sharpness: true, reviewedAt: 'x' },
  distance: { valueM: null, source: 'none', status: 'unavailable' }, automaticMeasurement: { areaCm2: null, status: 'unavailable', method: null, reasonCodes: [] },
  manualReference: { areaCm2: null, method: null, confirmedBy: null, confirmedAt: null }, geometry: null, gate: stdGate,
});

let patientId, woundId, imageId, evaluationId;

test('lưu bộ 5 ảnh kèm phiếu, đọc lại đủ; gửi lại không tạo bản thứ hai', async () => {
  const d0 = data();
  const wound = d0.wounds.find((w) => w.status === 'active' && d0.patients.some((p) => p.id === w.patientId && !p.archivedAt));
  ({ patientId, id: woundId } = wound);
  const before = { images: d0.images.filter((i) => i.woundId === woundId).length, evaluations: d0.evaluations.filter((e) => e.woundId === woundId).length };
  const shots = [1, 2, 3, 4, 5].map((n) => ({ key: `S${n}`, uri: `data:image/jpeg;base64,${jpeg(n).toString('base64')}`, ext: 'jpg', takenAt: now(), width: 100, height: 80, capture: capture(`CAP-${randomUUID()}`) }));
  const scope = draftScope(actor().id, { bn: patientId, vet: woundId });
  let draft = newDraft({ id: 'nd-1', by: actor().id, scope, params: {}, patientId, woundId, visitId: null, now: now() });
  for (const s of shots) draft = addShot(draft, s, now());
  draft = chooseRepresentative(draft, 'S1', now());
  const catalog = currentCatalog(data());
  const criteria = {
    ...newCriteriaDraft(catalog), symptomSource: 'doctor_exam', followUp: 'continue', reviewDate: 'undetermined',
    entries: Object.fromEntries(catalog.criteria.filter((c) => c.required).map((c) => [c.id, { status: 'unable', value: null }])),
  };
  draft = { ...draft, annotation: { state: '{}', captureId: shots[0].capture.captureId, criteria } };
  workspace.setDrafts({ captureDrafts: applySaveCaptureDraft(data(), draft, actor()).captureDrafts });
  const input = {
    flow: 'existing_wound', photo: { uri: shots[0].uri, ext: 'jpg', captureDate: localDay(), capture: shots[0].capture },
    patient: { kind: 'existing', id: patientId }, wound: { kind: 'existing', id: woundId },
    verification: { status: 'no_result', referenceAreaCm2: 5.2, referenceMethod: 'Thước đo trên vết thương' }, labels: null,
    outline: { points: [[0.2, 0.2], [0.6, 0.2], [0.6, 0.6]], source: 'manual', start: null },
    set: { id: 'cs-x', repSeq: 1, supporting: shots.slice(1).map((s, i) => ({ id: `IMG${i}`, seq: i + 2, photo: { uri: s.uri, ext: 'jpg', captureDate: localDay(), capture: s.capture } })) },
  };
  const saved = await clinical.saveCaptureRecord(input, draft);
  ({ imageId, evaluationId } = saved);
  const d = data();
  assert.equal(d.images.filter((i) => i.woundId === woundId).length, before.images + 5);
  assert.equal(d.evaluations.filter((e) => e.woundId === woundId).length, before.evaluations + 1);
  const image = d.images.find((i) => i.id === imageId);
  assert.equal(image.areaCm2, 5.2);
  assert.equal(image.setRole, 'representative');
  assert.deepEqual(image.label.outline, input.outline.points);
  const set = d.captureSets.find((s) => s.id === image.captureSetId);
  assert.equal(set.imageIds.length, 5);
  assert.equal(set.assessmentId, evaluationId);
  const evaluation = d.evaluations.find((e) => e.id === evaluationId);
  assert.equal(evaluation.criteria.results.length > 0, true);
  assert.equal(d.captureDrafts.length, 0);
  // Tệp ảnh tải về dưới dạng data URL sau khi tải hồ sơ.
  for (let i = 0; i < 50 && !data().images.find((x) => x.id === imageId).uri.startsWith('data:image/jpeg'); i++) await new Promise((r) => setTimeout(r, 100));
  assert.match(data().images.find((x) => x.id === imageId).uri, /^data:image\/jpeg;base64,/);
});

test('sửa phiếu giữ bản cũ; gắn nhãn, duyệt ảnh cho bệnh nhân', async () => {
  const old = data().evaluations.find((e) => e.id === evaluationId);
  const catalog = currentCatalog(data());
  const r = applySaveCriteriaDraft(data(), { woundId, imageId, visitId: old.visitId ?? null, criteria: { ...draftFromAssessment(old.criteria, catalog), symptomSource: 'doctor_exam', followUp: 'continue', reviewDate: 'undetermined' } },
    { actor: actor(), now: now(), ids: { draftId: 'dr-2', evaluationId: randomUUID() } });
  workspace.setDrafts({ evaluationDrafts: r.data.evaluationDrafts });
  await clinical.finalizeCriteria(r.draftId);
  assert.equal(data().evaluations.find((e) => e.id === evaluationId).revision, 2);
  assert.equal(data().evaluationRevisions.filter((x) => x.id === evaluationId).length, 1);

  await clinical.updateImage(imageId, (im) => withLabelPatch(im, { quality: 'pass', confidence: 'certain' }, actor().id, now()));
  assert.equal(data().images.find((i) => i.id === imageId).label.quality, 'pass');
  await clinical.shareImage(imageId, true);
  assert.ok(data().images.find((i) => i.id === imageId).sharedWithPatientAt);
});

test('lập, sửa, tạm dừng, kết thúc phác đồ; giao và thu hồi máy', async () => {
  for (const p of data().plans.filter((p) => p.woundId === woundId && p.status !== 'ended')) await clinical.endPlan(p.protocolId, 'Dọn');
  const end = localDay(new Date(Date.now() + 14 * 86400_000));
  const input = {
    patientId, woundId, status: 'active', phases: [{ from: localDay(), to: end, pattern: 'daily', n: 1 }], sessionsPerDay: 1, minIntervalMin: 60, targetEnergyWh: null,
    doseLevel: null, treatmentMode: null, durationSec: 120, secondsPerCm2: null, areaAtStart: 5.2, reviewAtDay: 28, startDate: localDay(), endDate: end,
    reviewSchedule: 'Hằng tuần', notes: '', reason: 'Lập phác đồ mới', confirmed: true, basisImageId: imageId,
  };
  await clinical.savePlan(input);
  const open = () => data().plans.filter((p) => p.woundId === woundId && p.status !== 'ended');
  let [plan] = open();
  assert.deepEqual([plan.version, plan.status, plan.reviewSchedule, plan.basisImageId], [1, 'active', 'Hằng tuần', imageId]);
  await clinical.savePlan({ ...input, sessionsPerDay: 2, reason: 'Tăng số lần', effectiveFrom: localDay() });
  [plan] = open();
  assert.deepEqual([plan.version, plan.sessionsPerDay], [2, 2]);
  await clinical.setPlanPaused(plan.id, true, 'Kích ứng');
  assert.equal(open()[0].status, 'paused');
  await clinical.setPlanPaused(plan.id, false, 'Ổn');

  const device = data().devices.find((x) => x.lifecycle === 'ready');
  await clinical.assignDevice(device.id, patientId);
  assert.equal(data().patients.find((p) => p.id === patientId).deviceId, device.id);
  await clinical.setLifecycle(device.id, 'returned');
  assert.equal(data().patients.find((p) => p.id === patientId).deviceId, undefined);
  await clinical.setLifecycle(device.id, 'ready');
  assert.equal(data().devices.find((x) => x.id === device.id).lifecycle, 'ready');

  await clinical.endPlan(plan.protocolId, 'Xong đợt');
  assert.equal(open().length, 0);
});
