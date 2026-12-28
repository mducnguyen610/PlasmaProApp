/** Lịch sử số đo, sự kiện thiết bị và hàng đợi thông báo (migration 013). Dịch vụ gửi đẩy là máy chủ giả trong tiến trình này. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { ID } from '../db/seed.mjs';
import { today } from '../dist/src/access.js';
import { withLabelPatch } from '../../src/lib/images/imageLabel.ts';
import { jpeg, now, openApp, saveSet } from './app-helper.mjs';
import { basisPhoto, capture, CHECKS, DOSE, imageMeta } from './fixtures.mjs';
import { startServer } from './helper.mjs';

let server, storage, expo, jobs, doctor, doctorToken, doctor2Token, adminToken, phoneToken, deviceId;
/** Cách dịch vụ đẩy trả lời; sent giữ các lượt đã nhận. */
let answer = (messages) => ({ body: { data: messages.map(() => ({ status: 'ok', id: randomUUID() })) } });
const sent = [];
const { patient1: patientId, wound1: woundId } = ID;
const inDays = (n) => new Date(Date.parse(today()) + n * 86400_000).toISOString().slice(0, 10);
const call = async (method, path, token, body, status = 200) => {
  const res = await server.call(method, path, { token, body });
  assert.equal(res.status, status, `${method} ${path}: ${JSON.stringify(res.body)}`);
  return res.body;
};
const notices = async (token) => call('GET', '/notifications', token);
const rows = async (sql, values) => (await server.db.query(sql, values)).rows;

before(async () => {
  storage = await mkdtemp(join(tmpdir(), 'plasma-su-kien-'));
  process.env.STORAGE_DIR = storage;
  expo = createServer((req, res) => {
    let text = '';
    req.on('data', (c) => { text += c; }).on('end', () => {
      const messages = JSON.parse(text);
      sent.push(messages);
      const { status = 200, body = {} } = answer(messages);
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    });
  });
  await new Promise((ok) => expo.listen(0, '127.0.0.1', ok));
  process.env.PUSH_URL = `http://127.0.0.1:${expo.address().port}/`;
  server = await startServer();
  const { NotificationsService } = await import('../dist/src/notifications/service.js');
  jobs = server.app.get(NotificationsService);
  [doctorToken, doctor2Token, adminToken, phoneToken] = await Promise.all(['bacsi1', 'bacsi2', 'quantri', 'bn001'].map(server.token));
  doctor = await openApp(server, 'bacsi1');
  [{ id: deviceId }] = await rows("SELECT id FROM device WHERE code = 'TB-901'");
});
after(async () => {
  await server?.stop();
  expo?.close();
  await rm(storage, { recursive: true, force: true });
});

test('lưu bộ ảnh ghi số đo, vùng mô; sửa thì thêm dòng, giữ dòng cũ', async () => {
  const wound = doctor.data().wounds.find((w) => w.id === woundId);
  const { imageId } = await saveSet(doctor, wound);
  const results = () => call('GET', `/images/${imageId}/results`, doctorToken);
  const first = await results();
  assert.deepEqual(first.measurements.map((m) => [m.kind, m.verification, m.areaCm2, m.lengthCm, m.widthCm, m.measuredBy]), [['reference', 'no_result', 5.2, 3.4, 1.6, ID.doctor1]]);
  assert.match(first.measurements[0].method, /Thước đo trên vết thương/);
  assert.deepEqual(first.tissues.map((t) => [t.version, t.confirmed, t.regions.length]), [[1, true, 1]]);

  // Đổi nhãn không đụng tới số đo.
  await doctor.clinical.updateImage(imageId, (im) => withLabelPatch(im, { quality: 'pass', confidence: 'certain' }, ID.doctor1, now()));
  assert.deepEqual(await results(), first);

  const image = (await call('GET', `/wounds/${woundId}/images`, doctorToken)).find((i) => i.id === imageId);
  const change = (marks) => server.call('PATCH', `/images/${imageId}/marks`, { token: doctorToken, body: { version: image.version, marks: { ...image.marks, ...marks } } });
  assert.equal((await change({ dims: { lengthCm: 0, widthCm: 1 } })).status, 400);
  const stampReview = { areaCm2: 5, accepted: true, by: ID.doctor1, at: now(), version: 'v', secondaryCm2: [] };
  assert.equal((await change({ verification: { ...image.marks.verification, referenceAreaCm2: 4.8 }, tissue: { ...image.marks.tissue, version: 2, regions: [] }, stampReview })).status, 200);
  const next = await results();
  assert.deepEqual(next.measurements.map((m) => [m.kind, m.areaCm2]), [['reference', 5.2], ['reference', 4.8], ['stamp', 5]]);
  assert.ok(next.measurements[2].calibration.corners);
  assert.deepEqual(next.tissues.map((t) => [t.version, t.confirmed, t.regions.length]), [[1, true, 1], [2, false, 0]]);
  assert.equal((await server.call('GET', `/images/${imageId}/results`, { token: phoneToken })).status, 403);
});

test('ảnh bệnh nhân gửi: giữ kết quả AI, không nhận số đo', async () => {
  const wound = { detector: 'mo-dun', modelVersion: '5', confidence: 0.87, areaCm2: 3.21, box: { x: 0, y: 0, width: 1, height: 1 }, hull: [[0, 0], [1, 0], [1, 1]], areaFraction: 0.2 };
  const meta = imageMeta({ capture: capture({ wound }), marks: { verification: { status: 'match', referenceAreaCm2: 9, referenceMethod: 'x' } } });
  const form = new FormData();
  form.append('meta', JSON.stringify(meta));
  form.append('file', new Blob([jpeg(77)]), 'a.jpg');
  const res = await server.call('POST', `/wounds/${woundId}/photos`, { token: phoneToken, form });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const { ai, measurements } = await call('GET', `/images/${meta.id}/results`, doctorToken);
  assert.deepEqual(ai.map((a) => [a.model, a.modelVersion, a.confidence, a.areaCm2, a.output.areaFraction]), [['mo-dun', '5', 0.87, 3.21, 0.2]]);
  assert.deepEqual(measurements, []);
});

test('phác đồ: báo bệnh nhân khi có bản áp dụng và khi đổi; bản chờ chỉ báo lúc tới ngày', async () => {
  for (const p of await call('GET', `/wounds/${woundId}/plans`, doctorToken)) if (p.status === 'active') await call('PATCH', `/plans/${p.id}`, doctorToken, { action: 'end', reason: 'Dọn' });
  await server.db.query('UPDATE notification SET read_at = now()');
  const unread = async () => (await notices(phoneToken)).filter((n) => !n.readAt).map((n) => [n.kind, n.refId]).reverse();
  const body = { woundId, startDate: today(), endDate: inDays(20), sessionsPerDay: 1, ...DOSE, reason: 'Bắt đầu', extra: { checks: CHECKS, basisImageId: await basisPhoto(server.db, woundId) } };
  const plan = await call('POST', '/plans', doctorToken, body, 201);
  assert.deepEqual(await unread(), [['plan_new', plan.id]]);
  for (const action of ['pause', 'resume']) await call('PATCH', `/plans/${plan.id}`, doctorToken, { action, reason: 'Đỏ da' });
  const changed = ['plan_changed', plan.id];
  assert.deepEqual(await unread(), [['plan_new', plan.id], changed, changed]);
  const next = await call('POST', '/plans', doctorToken, { ...body, planKey: plan.planKey, baseVersion: 1, effectiveFrom: inDays(3) }, 201);
  assert.equal(next.status, 'scheduled');
  assert.equal((await unread()).length, 3, 'bản chờ chưa báo');

  // Giả như đã tới ngày áp dụng; không ai mở hồ sơ.
  await server.db.query('SET session_replication_role = replica');
  await server.db.query('UPDATE treatment_plan SET effective_from = $2 WHERE id = $1', [next.id, today()]);
  await server.db.query('SET session_replication_role = origin');
  await jobs.settle();
  await jobs.settle();
  assert.deepEqual(await unread(), [['plan_new', plan.id], changed, changed, ['plan_new', next.id]]);

  const [mine] = await notices(phoneToken);
  await call('POST', `/notifications/${mine.id}/read`, doctorToken, undefined, 404);
  await call('POST', `/notifications/${mine.id}/read`, phoneToken);
  assert.ok((await notices(phoneToken))[0].readAt);
  // Kết thúc từ bản chờ cũng dừng bản đang áp dụng nên phải báo.
  const later = await call('POST', '/plans', doctorToken, { ...body, planKey: plan.planKey, baseVersion: 2, effectiveFrom: inDays(3) }, 201);
  await call('PATCH', `/plans/${later.id}`, doctorToken, { action: 'end', reason: 'Lành' });
  assert.equal((await notices(phoneToken))[0].kind, 'plan_changed');
  // Hiện trên màn hình khóa: không có tên hay mã hồ sơ.
  assert.doesNotMatch(JSON.stringify((await notices(phoneToken)).map((n) => [n.title, n.body])), /BN\d|mô phỏng/);
});

test('sự kiện máy từ điện thoại: mất mạng thì giữ lại, máy lỗi thì báo bác sĩ phụ trách', async () => {
  await call('POST', '/plans', doctorToken, { woundId, startDate: today(), endDate: inDays(20), sessionsPerDay: 1, ...DOSE, reason: 'Bắt đầu', extra: { checks: CHECKS, basisImageId: await basisPhoto(server.db, woundId) } }, 201);
  await call('POST', `/devices/${deviceId}/assign`, doctorToken, { patientId });
  const phone = await openApp(server, 'bn001');
  const events = async (token = doctorToken) => (await call('GET', `/patients/${patientId}/device-events`, token)).reverse();

  // Máy chủ không nhận loại sự kiện (bản cũ): phiên và báo cáo vẫn gửi được.
  phone.intercept = async (url, init) => (url.endsWith('/sync/push') && String(init.body).includes('event.create') ? new Response('{"message":"cũ"}', { status: 400 }) : undefined);
  await phone.patient.recordDeviceConnection('connect', 'simulated');
  await phone.patient.addReport({ patientId, kind: 'device', content: 'Máy nóng' });
  assert.deepEqual(await events(), []);
  assert.equal((await notices(doctorToken))[0].kind, 'report_new');
  phone.intercept = undefined;

  const startedAt = now();
  await phone.patient.recordDeviceSession({ patientId, deviceId, startedAt, endedAt: now(), durationSec: 5, outcome: 'error', simulated: true });
  const list = await events();
  assert.deepEqual(list.map((e) => [e.kind, e.code, e.source]), [['connected', null, 'simulated'], ['device_error', 'STA_ERROR', 'simulated']]);
  const [session] = await rows('SELECT device_session_id FROM treatment_session WHERE device_id = $1 ORDER BY received_at DESC LIMIT 1', [deviceId]);
  assert.equal(list[1].deviceSessionId, session.device_session_id);
  assert.deepEqual([(await notices(doctorToken))[0].kind, (await notices(doctorToken))[0].refId], ['device_error', list[1].id]);
  assert.deepEqual(await notices(doctor2Token), [], 'bác sĩ khác không nhận');

  const event = { id: randomUUID(), deviceId, kind: 'reading', data: { temperatureC: 36.5 }, source: 'device', at: now() };
  await call('POST', '/device-events', phoneToken, event, 201);
  await call('POST', '/device-events', phoneToken, event, 201);
  assert.equal((await events()).length, 3, 'gửi lại không thêm dòng');
  await call('POST', '/device-events', phoneToken, { ...event, id: randomUUID(), data: { a: { b: 1 } } }, 400);
  await call('POST', '/device-events', phoneToken, { ...event, id: randomUUID(), data: undefined }, 400);
  await call('POST', '/device-events', phoneToken, { ...event, id: randomUUID(), at: '2026-01-01T00:00:00Z' }, 403);
  await call('POST', '/device-events', await server.token('bn002'), { ...event, id: randomUUID() }, 403);
  await call('POST', '/device-events', doctorToken, event, 403);
  await call('GET', `/patients/${patientId}/device-events`, adminToken, undefined, 403);
  const forAdmin = await call('GET', `/devices/${deviceId}/events`, adminToken);
  assert.equal(forAdmin.length, 3);
  assert.deepEqual([forAdmin[0].patientCode, 'patientId' in forAdmin[0], 'deviceSessionId' in forAdmin[0]], ['BN001', false, false]);
});

test('gửi đẩy: thử lại khi dịch vụ lỗi, bỏ địa chỉ hỏng, thôi gửi khi đăng xuất', async () => {
  const report = () => call('POST', '/reports', phoneToken, { kind: 'symptom', content: 'Đau' }, 201);
  const last = async () => (await rows("SELECT push_state, attempts, last_error, sent_at IS NOT NULL AS sent FROM notification WHERE kind = 'report_new' ORDER BY created_at DESC, id DESC LIMIT 1"))[0];
  const due = () => server.db.query("UPDATE notification SET next_attempt_at = now() WHERE push_state = 'pending'");
  await report();
  assert.equal((await last()).push_state, 'none', 'chưa có điện thoại nào đăng ký');

  const session = await server.login('bacsi1');
  const token = 'ExponentPushToken[thu-1]';
  await call('PUT', '/notifications/push-token', session.accessToken, { token: 'khong-dung' }, 400);
  await call('PUT', '/notifications/push-token', session.accessToken, { token });

  const ok = answer;
  answer = () => ({ status: 503 });
  await report();
  await jobs.deliver();
  assert.deepEqual(await last(), { push_state: 'pending', attempts: 1, last_error: 'HTTP 503', sent: false });
  const before = sent.length;
  await jobs.deliver();
  assert.equal(sent.length, before, 'chưa tới giờ thử lại');
  await due();
  answer = ok;
  await jobs.deliver();
  assert.deepEqual(await last(), { push_state: 'sent', attempts: 2, last_error: null, sent: true });
  assert.deepEqual(sent.at(-1).map((m) => [m.to, m.title]), [[token, 'Có báo cáo mới từ bệnh nhân']]);

  answer = () => ({ status: 503 });
  await report();
  for (let i = 0; i < 5; i++) { await due(); await jobs.deliver(); }
  assert.deepEqual(await last(), { push_state: 'failed', attempts: 5, last_error: 'HTTP 503', sent: false });

  // Hai lượt chạy cùng lúc không gửi trùng.
  answer = ok;
  await report();
  const count = sent.length;
  await Promise.all([jobs.deliver(), jobs.deliver()]);
  assert.equal(sent.length, count + 1);

  answer = (messages) => ({ body: { data: messages.map(() => ({ status: 'error', details: { error: 'DeviceNotRegistered' } })) } });
  await report();
  await jobs.deliver();
  assert.deepEqual(await last(), { push_state: 'failed', attempts: 1, last_error: 'DeviceNotRegistered', sent: false });
  await report();
  assert.equal((await last()).push_state, 'none');

  answer = ok;
  await call('PUT', '/notifications/push-token', session.accessToken, { token });
  await report();
  await server.call('POST', '/auth/logout', { token: session.accessToken });
  const stopped = sent.length;
  await jobs.deliver();
  assert.equal(sent.length, stopped);
  assert.equal((await last()).push_state, 'none');
});
