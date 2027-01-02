/** Nháp của bác sĩ trên máy chủ: đăng xuất hoặc mở ứng dụng ở máy khác vẫn còn, chỉ chủ nháp thấy, lưu hồ sơ thì đóng. Dùng đúng mã của ứng dụng. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { applySaveCaptureDraft } from '../../src/lib/capture/captureSet.ts';
import { applySaveCriteriaDraft } from '../../src/lib/assessment/criteriaAssessment.ts';
import { localDay } from '../../src/lib/plan/course.ts';
import { draftSummary, draftSyncInfo, NO_IMAGE } from '../../src/lib/capture/draftSync.ts';
import { withLabelPatch } from '../../src/lib/images/imageLabel.ts';
import { applySavePlanDraft } from '../../src/lib/plan/planCard.ts';
import { captureDraft, captureInput, jpegUrl, now, openApp, saveSet } from './app-helper.mjs';
import { CHECKS } from './fixtures.mjs';
import { startServer } from './helper.mjs';

let server, app, wound, storagePath, drafts, storage;
before(async () => {
  // Đếm được đúng số tệp của lần chạy này.
  storage = process.env.STORAGE_DIR = await mkdtemp(join(tmpdir(), 'plasma-nhap-'));
  server = await startServer();
  ({ storagePath } = await import('../dist/src/images/storage.js'));
  const { DraftsService } = await import('../dist/src/drafts/service.js');
  drafts = new DraftsService({ query: async (...a) => (await server.db.query(...a)).rows });
  app = await openApp(server, 'bacsi1');
  wound = app.data().wounds.find((w) => w.status !== 'closed' && !app.data().patients.find((p) => p.id === w.patientId).archivedAt);
});
after(async () => { await server.stop(); await rm(storage, { recursive: true, force: true }); });

const until = async (check, what) => {
  for (let i = 0; i < 300; i += 1) { if (check()) return; await new Promise((r) => { setTimeout(r, 10); }); }
  assert.fail(`quá thời gian chờ: ${what}`);
};
const info = (a, kind, id) => draftSyncInfo(a.workspace.state(), kind, id);
const settled = (a, kind, id, state = 'synced') => until(() => info(a, kind, id)?.state === state, `${kind} ${state}, đang là ${JSON.stringify(info(a, kind, id))}`);
const keepCapture = (a, draft) => a.workspace.setDrafts({ captureDrafts: applySaveCaptureDraft(a.data(), draft, a.actor()).captureDrafts });
const keepPlan = (a, form, woundId = wound.id) => {
  const r = applySavePlanDraft(a.data(), { patientId: a.data().wounds.find((w) => w.id === woundId).patientId, woundId, form }, { actor: a.actor(), now: now(), id: `pd-${randomUUID()}` });
  a.workspace.setDrafts({ planDrafts: r.data.planDrafts });
  return r.draftId;
};
const keepForm = (a, imageId, criteria) => {
  const image = a.data().images.find((i) => i.id === imageId);
  const r = applySaveCriteriaDraft(a.data(), { woundId: image.woundId, criteria, imageId, visitId: image.visitId ?? null }, { actor: a.actor(), now: now(), ids: { draftId: `dr-${randomUUID()}`, evaluationId: randomUUID() } });
  a.workspace.setDrafts({ evaluationDrafts: r.data.evaluationDrafts });
  return r.draftId;
};
const row = async (id) => (await server.db.query('SELECT * FROM draft WHERE id = $1', [id])).rows[0];
const storedFiles = () => readdir(storagePath('drafts')).catch(() => []);
const mine = (a, field) => a.workspace.state().drafts[field] ?? [];

test('đăng xuất rồi đăng nhập ở máy khác: đủ ba loại nháp, ảnh đúng nội dung, chưa thành hồ sơ', async () => {
  const saved = await saveSet(app, wound);
  const criteria = captureDraft(app, wound).annotation.criteria;
  const form = keepForm(app, saved.imageId, { ...criteria, followUp: 'stop' });
  const plan = keepPlan(app, { title: 'Đang lập', perVisit: '2' });
  const draft = { ...captureDraft(app, wound), scanEdge: 2 };
  const counts = () => server.db.query('SELECT (SELECT count(*) FROM wound_image) i, (SELECT count(*) FROM evaluation) e, (SELECT count(*) FROM treatment_plan) p, (SELECT count(*) FROM capture_set) s');
  const official = (await counts()).rows[0];
  keepCapture(app, draft);
  assert.ok(draftSummary(app.workspace.state()).atRiskCount >= 1, 'đang gửi thì vẫn cảnh báo');
  for (const [kind, id] of [['evaluation', form], ['plan', plan], ['capture', draft.id]]) await settled(app, kind, id);
  assert.deepEqual(draftSummary(app.workspace.state()), { atRiskCount: 0, savingCount: 0, syncedCount: 3 });
  assert.deepEqual((await counts()).rows[0], official);
  app.workspace.close();

  app = await openApp(server, 'bacsi1');
  assert.deepEqual([mine(app, 'evaluationDrafts')[0].criteria.followUp, mine(app, 'planDrafts')[0].form], ['stop', { title: 'Đang lập', perVisit: '2' }]);
  const back = mine(app, 'captureDrafts')[0];
  assert.deepEqual([back.id, back.scanEdge, back.representativeKey, back.shots[0].uri], [draft.id, 2, draft.representativeKey, NO_IMAGE]);
  await assert.rejects(app.clinical.saveCaptureRecord(captureInput(back), back), /chưa tải xong/);
  const { draft: restored, missing } = await app.workspace.restoreShots(draft.id, now());
  assert.deepEqual([missing, restored.shots.map((s) => s.uri)], [[], [1, 2, 3, 4, 5].map(jpegUrl)]);
  assert.deepEqual(restored.annotation, draft.annotation);

  // Lưu chính thức từng loại: đóng đúng nháp đó, không đụng nháp khác.
  await app.clinical.finalizeCriteria(form).catch((e) => assert.fail(e.message));
  assert.deepEqual([(await row(form)).content, (await row(plan)).closed_at, (await row(draft.id)).closed_at], [null, null, null]);
  await app.clinical.saveCaptureRecord(captureInput(restored), restored);
  assert.ok((await row(draft.id)).closed_at);
  await until(() => !mine(app, 'captureDrafts').length, 'nháp bộ ảnh đã dọn');
  assert.deepEqual([mine(app, 'planDrafts').length, (await storedFiles()).length], [1, 0]);
  await app.workspace.dropDraft('plan', plan);
  assert.ok((await row(plan)).closed_at);
});

const planInput = (woundId, patientId) => ({
  patientId, woundId, status: 'active', phases: [], sessionsPerDay: 1, minIntervalMin: 60, targetEnergyWh: null, doseLevel: 1, treatmentMode: 'cold', checks: CHECKS, durationSec: 60,
  secondsPerCm2: null, areaAtStart: null, reviewAtDay: 7, startDate: localDay(), endDate: localDay(), reviewSchedule: '', notes: '', reason: 'Lập phác đồ mới', confirmed: true, title: 'Thật',
});
test('phác đồ: lưu lỗi thì giữ nháp, lưu xong thì nháp đóng cùng giao dịch và không hiện lại', async () => {
  const patientId = wound.patientId;
  const fresh = await app.workspace.addWound(patientId, { location: 'Vết thử phác đồ' });
  // Phác đồ cần ảnh căn cứ của đúng vết.
  const { imageId } = await saveSet(app, fresh);
  await app.clinical.updateImage(imageId, (im) => withLabelPatch(im, { quality: 'pass' }, app.actor().id, now()));
  const id = keepPlan(app, { title: 'Nháp' }, fresh.id);
  await settled(app, 'plan', id);
  app.intercept = (url, init) => { if (init?.method === 'POST' && url.endsWith('/plans')) throw new TypeError('mất mạng'); };
  const input = { ...planInput(fresh.id, patientId), basisImageId: imageId };
  await assert.rejects(app.clinical.savePlan(input), /Không kết nối/);
  assert.deepEqual([mine(app, 'planDrafts').map((d) => d.id), (await row(id)).closed_at], [[id], null]);
  // Máy chủ đã lưu nhưng mất phản hồi: lần gửi lại không tạo phác đồ thứ hai.
  let lost = true;
  app.intercept = async (url, init) => { if (lost && init?.method === 'POST' && url.endsWith('/plans')) { lost = false; await fetch(url, init); throw new TypeError('mất mạng'); } };
  await assert.rejects(app.clinical.savePlan(input), /Không kết nối/);
  assert.ok((await row(id)).closed_at);
  app.intercept = undefined;
  await app.workspace.refresh();
  assert.equal(mine(app, 'planDrafts').length, 0);
  const other = await openApp(server, 'bacsi1');
  assert.equal(mine(other, 'planDrafts').length, 0);
  other.workspace.close();
  assert.equal((await server.db.query('SELECT count(*)::int n FROM treatment_plan WHERE wound_id = $1', [fresh.id])).rows[0].n, 1);
});

test('bác sĩ khác, bệnh nhân và quản trị không đọc, sửa, đóng được nháp', async () => {
  const draft = captureDraft(app, wound);
  keepCapture(app, draft);
  await settled(app, 'capture', draft.id);
  const file = `/drafts/capture/${draft.id}/files/${draft.shots[0].key}`;
  const other = await server.token('bacsi2');
  assert.deepEqual((await server.call('GET', '/drafts', { token: other })).body, []);
  assert.equal((await server.raw(file, other)).status, 404);
  assert.equal((await server.raw(file)).status, 401);
  assert.equal((await server.call('POST', `/drafts/capture/${draft.id}/close`, { token: other, body: {} })).status, 200, 'không lộ nháp của người khác có tồn tại');
  const body = { revision: randomUUID(), base: [], patientId: wound.patientId, woundId: wound.id, scope: 'x', content: {} };
  assert.ok([403, 404].includes((await server.call('PUT', `/drafts/plan/${randomUUID()}`, { token: other, body })).status));
  for (const who of ['bn001', 'quantri']) assert.equal((await server.call('GET', '/drafts', { token: await server.token(who) })).status, 403, who);
  assert.equal((await row(draft.id)).closed_at, null);
  // Đổi người phụ trách: người cũ không còn đọc được nháp của hồ sơ đó.
  const { rows: [{ doctor_id: owner }] } = await server.db.query('SELECT doctor_id FROM patient WHERE id = $1', [wound.patientId]);
  await server.db.query("UPDATE patient SET doctor_id = (SELECT id FROM account WHERE username = 'bacsi2') WHERE id = $1", [wound.patientId]);
  const token = await server.token('bacsi1');
  assert.equal((await server.call('GET', '/drafts', { token })).body.some((d) => d.id === draft.id), false);
  assert.equal((await server.raw(file, token)).status, 404);
  await server.db.query('UPDATE patient SET doctor_id = $2 WHERE id = $1', [wound.patientId, owner]);
  await app.workspace.dropDraft('capture', draft.id);
});

test('mất mạng giữa lúc gửi ảnh: vẫn cảnh báo, nối lại thì đủ tệp', async () => {
  const draft = captureDraft(app, wound);
  let files = 0;
  app.intercept = (url, init) => { if (init?.method === 'POST' && url.includes('/files/') && ++files > 2) throw new TypeError('mất mạng'); };
  keepCapture(app, draft);
  await settled(app, 'capture', draft.id, 'failed');
  assert.equal(draftSummary(app.workspace.state()).atRiskCount, 1);
  await assert.rejects(app.workspace.retryDraft('capture', draft.id), /Không kết nối/);
  // Rời phiên lúc này: máy sau thấy nháp và biết thiếu ảnh nào.
  app.intercept = undefined;
  const other = await openApp(server, 'bacsi1');
  assert.equal(info(other, 'capture', draft.id).state, 'failed');
  assert.deepEqual((await other.workspace.restoreShots(draft.id, now())).missing, [3, 4, 5]);
  other.workspace.close();
  await app.workspace.retryDraft('capture', draft.id);
  assert.equal(info(app, 'capture', draft.id).state, 'synced');
  assert.equal((await storedFiles()).length, 5);

  // Chụp lại một ảnh: tệp cũ bị xóa. Bỏ nháp: không còn tệp nào.
  keepCapture(app, { ...draft, shots: draft.shots.map((s, i) => (i === 4 ? { ...s, key: `S-${randomUUID()}`, uri: jpegUrl(9) } : s)) });
  await settled(app, 'capture', draft.id);
  assert.equal((await storedFiles()).length, 5);
  await app.workspace.dropDraft('capture', draft.id);
  assert.deepEqual(await storedFiles(), []);
});

test('hai máy cùng sửa: máy sau không ghi đè ngầm, bác sĩ chọn bản giữ lại', async () => {
  const id = keepPlan(app, { title: 'gốc' });
  await settled(app, 'plan', id);
  const other = await openApp(server, 'bacsi1');
  keepPlan(other, { title: 'máy 2' });
  await settled(other, 'plan', id);
  keepPlan(app, { title: 'máy 1' });
  await settled(app, 'plan', id, 'conflict');
  assert.equal((await row(id)).content.form.title, 'máy 2');
  await assert.rejects(app.workspace.dropDraft('plan', id), /máy khác/);
  await app.workspace.resolveDraft('plan', id, 'mine');
  assert.equal((await row(id)).content.form.title, 'máy 1');
  await other.workspace.refresh();
  assert.equal(info(other, 'plan', id).state, 'conflict');
  await other.workspace.resolveDraft('plan', id, 'server');
  assert.deepEqual([mine(other, 'planDrafts')[0].form.title, info(other, 'plan', id).state], ['máy 1', 'synced']);
  // Máy 1 bỏ nháp: máy 2 sửa tiếp thì được báo, không tạo lại nháp ngầm.
  await app.workspace.dropDraft('plan', id);
  keepPlan(other, { title: 'sửa tiếp' });
  await settled(other, 'plan', id, 'conflict');
  await other.workspace.resolveDraft('plan', id, 'server');
  assert.equal(mine(other, 'planDrafts').length, 0);

  // Hai máy cùng lập nháp mới cho một vết khi chưa thấy nhau, gửi cùng lúc: đúng một bản được nhận.
  const a = keepPlan(app, { title: 'a' });
  const b = keepPlan(other, { title: 'b' });
  await until(() => info(app, 'plan', a).state !== 'saving' && info(other, 'plan', b).state !== 'saving', 'hai máy gửi xong');
  assert.deepEqual([info(app, 'plan', a).state, info(other, 'plan', b).state].sort(), ['conflict', 'synced']);
  for (const x of [app, other]) for (const d of mine(x, 'planDrafts')) await x.workspace.resolveDraft('plan', d.id, 'server');
  await app.workspace.dropDraft('plan', mine(app, 'planDrafts')[0].id);
  other.workspace.close();
});

test('lưu bộ ảnh lỗi ở bước phiếu, tiếp tục từ máy khác: không tạo bộ ảnh thứ hai', async () => {
  const draft = captureDraft(app, wound);
  keepCapture(app, draft);
  await settled(app, 'capture', draft.id);
  const sets = async () => (await server.db.query('SELECT count(*)::int n FROM capture_set WHERE wound_id = $1', [wound.id])).rows[0].n;
  const start = await sets();
  app.intercept = (url, init) => { if (init?.method === 'POST' && url.endsWith('/evaluations')) throw new TypeError('mất mạng'); };
  await assert.rejects(app.clinical.saveCaptureRecord(captureInput(draft), draft), /Không kết nối/);
  app.intercept = undefined;
  assert.equal(info(app, 'capture', draft.id).state, 'synced');
  app.workspace.close();
  app = await openApp(server, 'bacsi1');
  const { draft: back } = await app.workspace.restoreShots(draft.id, now());
  // Dấu đo đã đổi sau lần lưu dở: báo rõ, không bỏ ngầm phần vừa sửa.
  await assert.rejects(app.clinical.saveCaptureRecord(captureInput(back, { outline: { points: [[0.1, 0.1], [0.9, 0.1], [0.5, 0.9]], source: 'manual', start: null } }), back), /đã đổi sau lần đó/);
  assert.equal(mine(app, 'captureDrafts').length, 1);
  await app.clinical.saveCaptureRecord(captureInput(back), back);
  assert.equal(await sets(), start + 1);
  assert.ok((await row(draft.id)).closed_at);
});

test('lưu bộ ảnh khi chưa có phiếu: máy chủ nhận ảnh, đóng nháp, không tạo phiếu, điền sau được', async () => {
  const draft = captureDraft(app, wound);
  keepCapture(app, draft);
  await settled(app, 'capture', draft.id);
  const r = await app.clinical.saveCaptureRecord(captureInput(draft), draft, true);
  const forms = async () => (await server.db.query('SELECT count(*)::int n FROM evaluation WHERE capture_set_id = $1', [r.captureSetId])).rows[0].n;
  assert.equal(await forms(), 0);
  assert.ok((await row(draft.id)).closed_at);
  assert.equal(app.data().captureSets.find((s) => s.id === r.captureSetId).assessmentId, undefined);
  // Phần phiếu đã điền thành phiếu nháp của bộ ảnh, lưu chính thức như mọi phiếu khác.
  const form = mine(app, 'evaluationDrafts').find((x) => x.captureSetId === r.captureSetId);
  await app.clinical.finalizeCriteria(form.id);
  assert.equal(await forms(), 1);
});

test('hết phiên rồi đăng nhập lại đúng tài khoản: nháp chưa gửi được gửi tiếp', async () => {
  app.intercept = (url) => (url.includes('/drafts/') || url.includes('/auth/refresh') ? new Response('{"message":"hết hạn"}', { status: 401 }) : undefined);
  const id = keepPlan(app, { title: 'lúc hết phiên' });
  await settled(app, 'plan', id, 'failed');
  app.intercept = undefined;
  await app.client.login(app.base, 'bacsi1', process.env.DEMO_PASSWORD);
  await app.workspace.open();
  await settled(app, 'plan', id);
  await app.workspace.dropDraft('plan', id);
});

test('máy chủ chặn nháp sai và dọn tệp mồ côi', async () => {
  const token = await server.token('bacsi1');
  const put = (kind, id, body) => server.call('PUT', `/drafts/${kind}/${id}`, { token, body: { revision: randomUUID(), scope: 's', patientId: wound.patientId, woundId: wound.id, content: {}, ...body } });
  assert.equal((await put('khac', 'a', {})).status, 400);
  assert.equal((await put('capture', 'a', { content: { shots: [] } })).status, 400);
  assert.equal((await put('capture', 'a', { content: { shots: [{ key: '../x' }] } })).status, 400);
  assert.equal((await put('plan', 'a', { patientId: undefined, woundId: undefined })).status, 400);
  assert.equal((await put('capture', 'nd-tep', { content: { shots: [{ key: 'k1' }] } })).status, 200);
  const form = new FormData();
  form.append('file', new Blob(['không phải ảnh']), 'a.jpg');
  assert.equal((await server.call('POST', '/drafts/capture/nd-tep/files/k1', { token, form })).status, 400);
  const lost = storagePath('drafts/mo-coi.jpg');
  await mkdir(storagePath('drafts'), { recursive: true });
  await writeFile(lost, 'x');
  await drafts.sweep();
  assert.equal((await storedFiles()).includes('mo-coi.jpg'), true, 'tệp mới có thể đang gửi');
  const old = new Date(Date.now() - 2 * 3600_000);
  await utimes(lost, old, old);
  await drafts.sweep();
  assert.equal((await storedFiles()).includes('mo-coi.jpg'), false);
});
