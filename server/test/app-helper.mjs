/** Mở hồ sơ máy chủ bằng đúng mã của ứng dụng (src/lib) và lưu một bộ ảnh giả như buồng chụp. */
import { randomUUID } from 'node:crypto';
import { createServerClient } from '../../src/lib/serverApi.ts';
import { createServerWorkspace, toAppData } from '../../src/lib/serverWorkspace.ts';
import { serverClinical } from '../../src/lib/serverClinical.ts';
import { currentCatalog, newCriteriaDraft } from '../../src/lib/criteriaAssessment.ts';
import { ensureTrialCatalog } from '../../src/lib/criteriaCatalog.ts';
import { addShot, applySaveCaptureDraft, chooseRepresentative, draftScope, newDraft } from '../../src/lib/captureSet.ts';
import { captureGate, gateRecord } from '../../src/lib/capture/gate.ts';
import { localDay } from '../../src/lib/course.ts';

// Ứng dụng đọc ảnh tải về bằng FileReader, node không có sẵn.
globalThis.FileReader ??= class {
  readAsDataURL(blob) {
    blob.arrayBuffer().then((b) => { this.result = `data:${blob.type};base64,${Buffer.from(b).toString('base64')}`; this.onload(); });
  }
};

const segment = (marker, data) => Buffer.concat([Buffer.from([0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 0xff]), data]);
export const jpeg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xe0, Buffer.from('JFIF\0')), segment(0xda, Buffer.from([1, 2])), Buffer.from([n, 0xff, 0, 3, 0xff, 0xd9])]);
export const jpegUrl = (n) => `data:image/jpeg;base64,${jpeg(n).toString('base64')}`;
export const now = () => new Date().toISOString();
const empty = ensureTrialCatalog({
  accounts: [], patients: [], wounds: [], images: [], evaluations: [], plans: [], devices: [], sessions: [], sessionNotes: [], reports: [], syncErrors: [],
  captureSets: [], captureDrafts: [], counters: { image: 0, patient: 0 },
}, now());

const gate = gateRecord(captureGate({ ar: false, cameraReady: true, readiness: { checks: [
  { key: 'wound', label: 'wound', ok: true, detail: '', required: true }, { key: 'light', label: 'light', ok: true, detail: '', required: true },
], ready: true, headline: '', tone: 'green' } }), now());
const capture = () => ({
  schemaVersion: '1.0', captureId: `CAP-${randomUUID()}`, sessionId: 's', selectedFrameId: 'f', imageSource: 'live_camera', mode: 'guided_photo', width: 100, height: 80,
  capturedAt: now(), recordedAt: now(), sourceDateKnown: true, roi: { x: 0, y: 0, width: 1, height: 1 }, roiCoordinates: 'saved_image_normalized', previewGuideMapped: false,
  quality: { profileId: 'q', profileValidated: false, lighting: 'unknown', sharpness: 'unknown', reflection: 'unknown', movement: 'unknown', metrics: null, warnings: [] },
  capabilities: { platform: 'web' }, visualReview: { framing: true, lighting: true, sharpness: true, reviewedAt: 'x' },
  distance: { valueM: null, source: 'none', status: 'unavailable' }, automaticMeasurement: { areaCm2: null, status: 'unavailable', method: null, reasonCodes: [] },
  manualReference: { areaCm2: null, method: null, confirmedBy: null, confirmedAt: null }, geometry: null, gate,
});

/** Một máy đã đăng nhập. intercept(url, init): trả Response hoặc ném lỗi để giả sự cố mạng; không trả gì thì gọi server thật. */
export async function openApp(server, username, { intercept } = {}) {
  const app = { intercept };
  const base = new URL((await server.raw('/auth/me', 'x')).url).origin;
  const client = createServerClient(async (url, init) => (await app.intercept?.(String(url), init)) ?? fetch(url, init));
  await client.login(base, username, process.env.DEMO_PASSWORD);
  const workspace = createServerWorkspace(client, randomUUID);
  await workspace.open();
  const data = () => toAppData(workspace.state(), empty);
  const actor = () => data().accounts.find((a) => a.id === workspace.state().user.id);
  const clinical = serverClinical({
    workspace, data, actorId: () => workspace.state().user.id, newId: randomUUID, now, today: localDay,
    readFile: async (uri) => (await fetch(uri)).blob(),
  });
  return Object.assign(app, { base, client, workspace, clinical, data, actor });
}

/** Nháp bộ ảnh đủ 5 ảnh, có phiếu, như lúc bấm lưu ở buồng chụp. */
export function captureDraft(app, wound) {
  const by = app.actor().id;
  const shots = [1, 2, 3, 4, 5].map((n) => ({ key: `S-${randomUUID()}`, uri: jpegUrl(n), ext: 'jpg', takenAt: now(), width: 100, height: 80, capture: capture() }));
  let draft = newDraft({ id: `nd-${randomUUID()}`, by, scope: draftScope(by, { bn: wound.patientId, vet: wound.id }), params: {}, patientId: wound.patientId, woundId: wound.id, visitId: null, now: now() });
  for (const shot of shots) draft = addShot(draft, shot, now());
  draft = chooseRepresentative(draft, shots[0].key, now());
  const catalog = currentCatalog(app.data());
  const criteria = {
    ...newCriteriaDraft(catalog), symptomSource: 'doctor_exam', followUp: 'continue', reviewDate: 'undetermined',
    entries: Object.fromEntries(catalog.criteria.filter((c) => c.required).map((c) => [c.id, { status: 'unable', value: null }])),
  };
  return { ...draft, annotation: { state: '{}', captureId: shots[0].capture.captureId, criteria } };
}
export function captureInput({ shots, patientId, woundId }, extra = {}) {
  const photo = (s) => ({ uri: s.uri, ext: 'jpg', captureDate: localDay(), capture: s.capture });
  return {
    flow: 'existing_wound', photo: photo(shots[0]), patient: { kind: 'existing', id: patientId }, wound: { kind: 'existing', id: woundId },
    verification: { status: 'no_result', referenceAreaCm2: 5.2, referenceMethod: 'Thước đo trên vết thương' }, labels: null,
    outline: { points: [[0.2, 0.2], [0.6, 0.2], [0.6, 0.6]], source: 'manual', start: null },
    set: { id: 'cs-x', repSeq: 1, supporting: shots.slice(1).map((s, i) => ({ id: `IMG${i}`, seq: i + 2, photo: photo(s) })) }, ...extra,
  };
}
/** Lưu nháp vào bộ nhớ rồi lưu chính thức. */
export async function saveSet(app, wound, extra) {
  const draft = captureDraft(app, wound);
  app.workspace.setDrafts({ captureDrafts: applySaveCaptureDraft(app.data(), draft, app.actor()).captureDrafts });
  return app.clinical.saveCaptureRecord(captureInput(draft, extra), draft);
}
