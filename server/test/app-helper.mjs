/** Mở hồ sơ máy chủ bằng đúng mã của ứng dụng (src/lib) và lưu một bộ ảnh giả như buồng chụp. */
import { randomUUID } from 'node:crypto';
import { createServerClient } from '../../src/lib/server/serverApi.ts';
import { createServerWorkspace, toAppData } from '../../src/lib/server/serverWorkspace.ts';
import { serverClinical } from '../../src/lib/server/serverClinical.ts';
import { patientQueue, serverPatient } from '../../src/lib/server/serverPatient.ts';
import { currentCatalog, newCriteriaDraft } from '../../src/lib/assessment/criteriaAssessment.ts';
import { addShot, applySaveCaptureDraft, chooseRepresentative, draftScope, newDraft } from '../../src/lib/capture/captureSet.ts';
import { localDay } from '../../src/lib/plan/course.ts';
import { capture, emptyData, HEIGHT, jpegUrl, now, MARKED, WIDTH } from './fixtures.mjs';
export { jpeg, jpegUrl, now } from './fixtures.mjs';

// Ứng dụng đọc ảnh tải về bằng FileReader, node không có sẵn.
globalThis.FileReader ??= class {
  readAsDataURL(blob) {
    blob.arrayBuffer().then((b) => { this.result = `data:${blob.type};base64,${Buffer.from(b).toString('base64')}`; this.onload(); });
  }
};

const empty = emptyData();

/** Bộ nhớ của điện thoại: hàng đợi chờ gửi nằm ở đây. */
export function memory() {
  const items = new Map();
  return { getItem: async (k) => items.get(k) ?? null, setItem: async (k, v) => { items.set(k, v); } };
}

/** Một máy đã đăng nhập. intercept(url, init): trả Response hoặc ném lỗi để giả sự cố mạng; không trả gì thì gọi server thật. */
export async function openApp(server, username, { intercept, storage = memory() } = {}) {
  const app = { intercept };
  const base = new URL((await server.raw('/auth/me', 'x')).url).origin;
  const client = createServerClient(async (url, init) => (await app.intercept?.(String(url), init)) ?? fetch(url, init));
  await client.login(base, username, process.env.DEMO_PASSWORD);
  const queue = patientQueue(storage, (...args) => client.request(...args));
  const workspace = createServerWorkspace(client, randomUUID, { flush: queue.flush });
  await workspace.open();
  // Danh sách chỉ có bản gọn. Kiểm thử thao tác như bác sĩ đã mở từng hồ sơ.
  if (workspace.state().user.role === 'doctor') for (const r of workspace.state().records) await workspace.openRecord(r.id);
  const data = () => toAppData(workspace.state(), empty);
  const actor = () => data().accounts.find((a) => a.id === workspace.state().user.id);
  const clinical = serverClinical({
    workspace, data, actorId: () => workspace.state().user.id, newId: randomUUID, now, today: localDay,
    readFile: async (uri) => (await fetch(uri)).blob(),
  });
  const patient = serverPatient({ workspace, data, request: (...args) => client.request(...args), queue, newId: randomUUID, now });
  return Object.assign(app, { base, client, workspace, clinical, patient, queue, storage, data, actor });
}

/** Nháp bộ ảnh đủ 5 ảnh, có phiếu, như lúc bấm lưu ở buồng chụp. */
export function captureDraft(app, wound) {
  const by = app.actor().id;
  const shots = [1, 2, 3, 4, 5].map((n) => ({ key: `S-${randomUUID()}`, uri: jpegUrl(n), ext: 'jpg', takenAt: now(), width: WIDTH, height: HEIGHT, capture: capture() }));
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
    ...MARKED,
    set: { id: 'cs-x', repSeq: 1, supporting: shots.slice(1).map((s, i) => ({ id: `IMG${i}`, seq: i + 2, photo: photo(s) })) }, ...extra,
  };
}
/** Lưu nháp vào bộ nhớ rồi lưu chính thức. */
export async function saveSet(app, wound, extra) {
  const draft = captureDraft(app, wound);
  app.workspace.setDrafts({ captureDrafts: applySaveCaptureDraft(app.data(), draft, app.actor()).captureDrafts });
  return app.clinical.saveCaptureRecord(captureInput(draft, extra), draft);
}
