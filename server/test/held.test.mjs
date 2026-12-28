/** Bản ghi máy chủ không nhận: giữ bản gốc, bác sĩ nhận hoặc bỏ. Kèm giờ của báo cáo, phiên và lần nạp máy. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { ID } from '../db/seed.mjs';
import { erasePatient } from '../db/erase-patient.mjs';
import { localDay } from '../../src/lib/plan/course.ts';
import { openApp } from './app-helper.mjs';
import { basisPhoto, CHECKS, DOSE } from './fixtures.mjs';
import { startServer } from './helper.mjs';

let server, storage, call, doctor, other, patient, mine, strange, planId;
const patientId = ID.patient1, woundId = ID.wound1;
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
const change = (type, data) => ({ changeId: randomUUID(), type, data });
const session = (extra = {}) => ({ deviceId: mine, deviceSessionId: `S-${randomUUID()}`, startedAt: ago(5), durationSec: 180, status: 'completed', source: 'simulated', ...extra });
const link = (extra = {}) => ({ planId, deviceId: mine, transport: 'simulated', result: 'acked', attempts: 1, ...extra });
const push = async (changes, { token = patient, clock } = {}) => {
  const res = await server.raw('/sync/push', token, { method: 'POST', headers: { 'content-type': 'application/json', ...(clock && { 'x-client-time': clock }) }, body: JSON.stringify({ changes }) });
  const body = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  return body.results;
};
const heldList = async (token = doctor) => ok(await call('GET', `/patients/${patientId}/record`, { token })).heldChanges;
const resolve = (id, body, token = doctor) => call('PATCH', `/sync/held/${id}`, { token, body });
const count = async (table) => Number((await server.db.query(`SELECT count(*) FROM ${table} WHERE patient_id = $1`, [patientId])).rows[0].count);

before(async () => {
  storage = process.env.STORAGE_DIR = await mkdtemp(join(tmpdir(), 'plasma-giu-'));
  server = await startServer();
  ({ call } = server);
  [doctor, other, patient] = await Promise.all(['bacsi1', 'bacsi2', 'bn001'].map(server.token));
  const { rows: open } = await server.db.query("SELECT id FROM treatment_plan WHERE wound_id = $1 AND status IN ('active', 'paused')", [woundId]);
  for (const p of open) ok(await call('PATCH', `/plans/${p.id}`, { token: doctor, body: { action: 'end', reason: 'Dọn' } }));
  planId = ok(await call('POST', '/plans', { token: doctor, body: { woundId, startDate: localDay(), endDate: localDay(new Date(Date.now() + 14 * 86400_000)), sessionsPerDay: 1, ...DOSE,
    reason: 'Bắt đầu', extra: { confirmed: true, checks: CHECKS, basisImageId: await basisPhoto(server.db, woundId) } } }), 201).id;
  const { rows } = await server.db.query(`INSERT INTO device (code, serial, model, lifecycle) VALUES ('TB-H1', 'H1', 'Plasma Pro', 'ready'), ('TB-H2', 'H2', 'Plasma Pro', 'ready') RETURNING id`);
  [mine, strange] = rows.map((r) => r.id);
  await server.db.query('UPDATE device_assignment SET returned_at = now() WHERE patient_id = $1 AND returned_at IS NULL', [patientId]);
  await server.db.query(`INSERT INTO device_assignment (device_id, patient_id, assigned_by, assigned_at) VALUES ($1, $2, $3, now() - interval '1 day')`, [mine, patientId, ID.doctor1]);
});
after(async () => {
  await server?.stop();
  await rm(storage, { recursive: true, force: true });
});

test('phiên trên máy không được giao: giữ bản gốc, gửi lại không nhân đôi, chưa tính vào hồ sơ; bác sĩ nhận thì vào hồ sơ', async () => {
  const bad = change('session.create', session({ deviceId: strange }));
  const good = change('report.create', { kind: 'symptom', content: 'Đỏ quanh vết', painLevel: 8 });
  const before = await count('treatment_session');
  const [first, second] = await push([bad, good]);
  assert.deepEqual([first.status, first.code, first.reason, first.held, first.retry], ['rejected', 403, 'not_holder', true, false]);
  assert.equal(second.status, 'applied', 'bản ghi sau không bị chặn');
  const [again] = await push([bad]);
  assert.deepEqual([again.status, again.reason, again.held], ['rejected', 'not_holder', true]);
  assert.equal(await count('treatment_session'), before);

  const list = await heldList();
  assert.deepEqual(list.map((h) => [h.id, h.type, h.acceptable]), [[bad.changeId, 'session.create', true]]);
  assert.deepEqual(list[0].data, bad.data, 'nội dung gốc nguyên vẹn');
  assert.equal(Number((await server.db.query("SELECT count(*) FROM notification WHERE kind = 'change_held' AND ref_id = $1", [bad.changeId])).rows[0].count), 1);
  const summary = ok(await call('GET', '/patients/mine?view=summary', { token: doctor }));
  assert.deepEqual((summary.patients ?? summary).find((p) => p.id === patientId).heldChanges.map((h) => h.id), [bad.changeId], 'danh sách việc cần làm có bản ghi này');
  assert.deepEqual(ok(await call('GET', '/patients/me', { token: patient })).heldChanges ?? [], [], 'bệnh nhân không thấy');

  assert.equal((await resolve(bad.changeId, { action: 'accept' }, other)).status, 403);
  assert.equal((await resolve(bad.changeId, { action: 'accept' }, patient)).status, 403);
  assert.equal((await resolve(randomUUID(), { action: 'accept' })).status, 404);
  ok(await resolve(bad.changeId, { action: 'accept' }));
  assert.equal(await count('treatment_session'), before + 1);
  assert.deepEqual(await heldList(), []);
  assert.equal((await resolve(bad.changeId, { action: 'dismiss', note: 'x' })).status, 409);
  const { rows: [row] } = await server.db.query('SELECT resolution, resolved_by, data FROM held_change WHERE change_id = $1', [bad.changeId]);
  assert.deepEqual([row.resolution, row.resolved_by, row.data], ['accepted', ID.doctor1, bad.data]);
  assert.equal((await push([bad]))[0].status, 'duplicate', 'điện thoại gửi lại sau khi nhận thì coi như đã có');
});

test('báo cáo sai định dạng vẫn được giữ; không ghi được thì không cho nhận, bỏ phải có lý do', async () => {
  const bad = change('report.create', { kind: 'symptom', content: 'Đau dữ dội', painLevel: 99, truongLa: true });
  const [r] = await push([bad]);
  assert.deepEqual([r.status, r.code, r.held], ['rejected', 400, true]);
  const [h] = await heldList();
  assert.deepEqual([h.id, h.acceptable, h.data.content], [bad.changeId, false, 'Đau dữ dội']);
  assert.equal((await resolve(bad.changeId, { action: 'accept' })).status, 400);
  assert.equal((await resolve(bad.changeId, { action: 'dismiss' })).status, 400);
  assert.equal((await heldList()).length, 1, 'thao tác hỏng không làm mất bản ghi');
  ok(await resolve(bad.changeId, { action: 'dismiss', note: 'Đã gọi hỏi bệnh nhân' }));
  assert.deepEqual(await heldList(), []);
  await assert.rejects(server.db.query('DELETE FROM held_change'), /xóa/);
});

test('loại dữ liệu máy chủ chưa biết chỉ làm hỏng chính bản ghi đó', async () => {
  const [a, b] = await push([change('report.v2', { x: 1 }), change('report.create', { kind: 'symptom', content: 'Ngứa' })]);
  assert.deepEqual([a.status, a.reason, a.held, a.retry], ['rejected', 'unsupported_type', false, true]);
  assert.equal(b.status, 'applied');
  assert.equal((await heldList()).length, 0);
});

test('xác nhận đọc phác đồ bị từ chối và thay đổi của bác sĩ thì không giữ', async () => {
  const [ack] = await push([change('plan.ack', { planId: randomUUID() })]);
  assert.deepEqual([ack.status, ack.held], ['rejected', false]);
  const [mineToo] = await push([change('plan.create', { woundId, startDate: 'x' })], { token: doctor });
  assert.deepEqual([mineToo.status, mineToo.held], ['rejected', false]);
});

test('phiên có giờ hoặc thời lượng không thể có thật thì giữ lại, không vào hồ sơ', async () => {
  const before = await count('treatment_session');
  const cases = [
    [{ startedAt: '2099-01-01T00:00:00Z' }, 'bad_time'], [{ startedAt: '1990-01-01T00:00:00Z' }, 'bad_time'], [{ durationSec: 0 }, 'bad_time'],
    [{ endedAt: ago(60) }, 'bad_time'],
  ];
  const results = await push(cases.map(([extra]) => change('session.create', session(extra))));
  assert.deepEqual(results.map((r) => [r.reason, r.held]), cases.map(([, reason]) => [reason, true]));
  assert.equal(await count('treatment_session'), before);
  for (const h of await heldList()) { assert.equal(h.acceptable, false); ok(await resolve(h.id, { action: 'dismiss', note: 'Giờ sai' })); }
  // Bị dừng ngay khi bắt đầu là chuyện có thật.
  assert.equal((await push([change('session.create', session({ durationSec: 0, status: 'interrupted' }))]))[0].status, 'applied');
});

test('nhật ký nạp máy phải có máy đang giữ lúc nạp', async () => {
  const results = await push([
    change('link.create', link({ deviceId: undefined })), change('link.create', link({ deviceId: strange })), change('link.create', link({ at: '1990-01-01T00:00:00Z' })), change('link.create', link({ at: ago(3) })),
  ]);
  assert.deepEqual(results.map((r) => [r.status, r.reason]), [['rejected', 'invalid'], ['rejected', 'not_holder'], ['rejected', 'bad_time'], ['applied', undefined]]);
  for (const h of await heldList()) ok(await resolve(h.id, { action: 'dismiss', note: 'Thử' }));
});

test('báo cáo giữ giờ xảy ra, giờ lưu và độ lệch đồng hồ; giờ lạ không làm mất báo cáo', async () => {
  const occurredAt = ago(180), recordedAt = ago(120);
  const [r] = await push([change('report.create', { kind: 'symptom', content: 'Đau từ sáng', painLevel: 6, occurredAt, recordedAt })], { clock: new Date(Date.now() + 3600_000).toISOString() });
  assert.deepEqual([r.status, r.record.occurredAt, r.record.recordedAt], ['applied', occurredAt, recordedAt]);
  assert.ok(Math.abs(r.record.clockSkewSec - 3600) < 5, String(r.record.clockSkewSec));
  assert.ok(Date.now() - Date.parse(r.record.createdAt) < 60_000, 'createdAt là giờ máy chủ nhận');
  const [future, old] = await push([
    change('report.create', { kind: 'symptom', content: 'Giờ sai', occurredAt: '2099-01-01T00:00:00Z' }), change('report.create', { kind: 'symptom', content: 'Ứng dụng cũ' }),
  ], { clock: 'sai' });
  assert.deepEqual([future.status, future.record.clockSkewSec, old.status, old.record.occurredAt], ['applied', null, 'applied', null]);
});

test('ứng dụng: bản ghi bị giữ rời điện thoại, bác sĩ thấy và nhận trong ứng dụng', async () => {
  const phone = await openApp(server, 'bn001'), app = await openApp(server, 'bacsi1');
  const login = { url: phone.workspace.state().url, user: phone.workspace.state().user };
  await phone.queue.add(login, randomUUID(), 'session.create', session({ deviceId: strange, startedAt: ago(20) }));
  await phone.workspace.refresh();
  assert.match(phone.workspace.state().notice, /Máy chủ đã giữ bản ghi này/);
  assert.equal(await phone.queue.pending(login), 0);
  await app.workspace.refresh();
  await app.workspace.openRecord(patientId);
  const [h] = app.data().heldChanges;
  assert.deepEqual([h.type, h.patientId, h.acceptable], ['session.create', patientId, true]);
  await app.clinical.resolveHeld(h.id, 'accept');
  assert.deepEqual(app.data().heldChanges, []);
  assert.ok(app.data().sessions.some((s) => s.deviceId === strange && s.patientId === patientId));
});

test('ứng dụng: báo cáo gửi kèm giờ xảy ra, bác sĩ đọc được', async () => {
  const phone = await openApp(server, 'bn001'), app = await openApp(server, 'bacsi1');
  const occurredAt = ago(90);
  assert.equal(await phone.patient.addReport({ patientId, kind: 'symptom', content: 'Rát sau khi tắm', painLevel: 3, occurredAt }), null);
  await app.workspace.refresh();
  await app.workspace.openRecord(patientId);
  const r = app.data().reports.find((x) => x.content === 'Rát sau khi tắm');
  assert.equal(r.occurredAt, occurredAt);
  assert.ok(r.recordedAt && Math.abs(r.clockSkewSec) < 5);
});

test('xóa dữ liệu theo yêu cầu gồm cả bản ghi đang chờ', async () => {
  await push([change('session.create', session({ deviceId: strange }))]);
  assert.ok(await count('held_change') > 0);
  await erasePatient(server.adminUrl, { patientId, reason: 'Thử', storageDir: process.env.STORAGE_DIR });
  assert.equal(await count('held_change'), 0);
});
