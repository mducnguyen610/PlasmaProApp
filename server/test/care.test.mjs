/** Phác đồ, phiên, báo cáo, thiết bị, đồng bộ và nhật ký từ chối, theo các tiêu chí DB-01 đến DB-07 ở phía máy chủ. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { isScheduled as appRule } from '../../src/lib/plan/course.ts';
import { ID } from '../db/seed.mjs';
import { basisPhoto, CHECKS, DOSE } from './fixtures.mjs';
import { startServer } from './helper.mjs';

let server, call, doctor, other, patient, admin, wound, photo, deviceId;
const day = (n = 0) => new Date(Date.now() + 7 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const plan = (extra = {}) => ({ woundId: wound, startDate: day(), endDate: day(20), sessionsPerDay: 1, ...DOSE, reason: 'Bắt đầu đợt', extra: { checks: CHECKS, basisImageId: photo }, ...extra });
const session = (extra = {}) => ({ deviceId, deviceSessionId: `TB-001-${randomUUID()}`, startedAt: new Date().toISOString(), durationSec: 180, status: 'completed', source: 'simulated', ...extra });
const pull = async (token, since = 0) => ok(await call('GET', `/sync/pull?since=${since}`, { token }));
const push = async (token, changes) => ok(await call('POST', '/sync/push', { token, body: { changes } })).results;

before(async () => {
  server = await startServer();
  ({ call } = server);
  [doctor, other, patient, admin] = await Promise.all(['bacsi1', 'bacsi2', 'bn001', 'quantri'].map(server.token));
  wound = ok(await call('GET', `/patients/${ID.patient1}`, { token: doctor })).wounds[0].id;
  photo = await basisPhoto(server.db, wound);
});
after(() => server?.stop());

test('lịch của máy chủ trùng với lịch của ứng dụng', async () => {
  const { isScheduled } = await import('../dist/src/care/schedule.js');
  const base = { startDate: '2027-01-01', endDate: '2027-03-01' };
  const phases = [null, ...['daily', 'every_n_days', 'n_per_week'].flatMap((pattern) => [1, 2, 3, 7, 9].map((n) => [{ from: '2027-01-03', to: '2027-02-20', pattern, n }]))];
  for (const p of phases) {
    for (let i = 0; i < 70; i++) {
      const date = new Date(Date.UTC(2026, 11, 30) + i * 86400_000).toISOString().slice(0, 10);
      assert.equal(isScheduled({ ...base, phases: p }, date), appRule({ ...base, phases: p ?? undefined }, date), `${JSON.stringify(p)} ${date}`);
    }
  }
});

test('phác đồ: bệnh nhân nhận đúng phiên bản, bản sửa trên gốc cũ bị từ chối', async () => {
  assert.equal((await call('POST', '/plans', { token: other, body: plan() })).status, 403);
  const id = randomUUID();
  const v1 = ok(await call('POST', '/plans', { token: doctor, body: plan({ id }) }), 201);
  assert.equal(ok(await call('POST', '/plans', { token: doctor, body: plan({ id }) }), 201).version, 1);
  assert.equal((await call('POST', '/plans', { token: doctor, body: plan() })).status, 409);

  const edit = () => call('POST', '/plans', { token: doctor, body: plan({ planKey: v1.planKey, baseVersion: 1, sessionsPerDay: 2, reason: 'Tăng số lần' }) });
  const [a, b] = await Promise.all([edit(), edit()]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  const seen = ok(await call('GET', `/wounds/${wound}/plans`, { token: patient }));
  assert.deepEqual(seen.map((p) => [p.version, p.status, p.sessionsPerDay]), [[2, 'active', 2]]);
  await assert.rejects(server.db.query(`UPDATE treatment_plan SET sessions_per_day = 9 WHERE id = $1`, [v1.id]), /không được sửa/);

  // Bản áp dụng từ ngày mai: hôm nay bệnh nhân vẫn đọc bản cũ.
  ok(await call('POST', '/plans', { token: doctor, body: plan({ planKey: v1.planKey, baseVersion: 2, effectiveFrom: day(1), reason: 'Giảm' }) }), 201);
  assert.deepEqual(ok(await call('GET', `/wounds/${wound}/plans`, { token: patient })).map((p) => p.version), [2]);
  assert.deepEqual((await pull(patient)).changes.filter((c) => c.entity === 'treatment_plan').map((c) => c.data.version).sort(), [1, 2]);
  const current = seen[0].id;
  assert.ok(ok(await call('POST', '/plans/ack', { token: patient, body: { planId: current } })).patientAckAt);
});

test('thiết bị: mỗi máy một lần giao, phiên gửi lại không tạo bản thứ hai', async () => {
  const create = { code: 'tb-001', serial: 'SN1', model: 'Plasma Pro' };
  assert.equal((await call('POST', '/devices', { token: doctor, body: create })).status, 403);
  deviceId = ok(await call('POST', '/devices', { token: admin, body: create }), 201).id;
  assert.equal((await call('POST', '/sessions', { token: patient, body: session() })).status, 403);
  ok(await call('POST', `/devices/${deviceId}/assign`, { token: doctor, body: { patientId: ID.patient1 } }));
  await assert.rejects(server.db.query('INSERT INTO device_assignment (device_id, patient_id, assigned_by) SELECT device_id, patient_id, assigned_by FROM device_assignment'), /duplicate/);

  const planId = ok(await call('GET', `/wounds/${wound}/plans`, { token: patient }))[0].id;
  const body = session({ planId });
  const first = ok(await call('POST', '/sessions', { token: patient, body }), 201);
  assert.equal(ok(await call('POST', '/sessions', { token: patient, body }), 201).id, first.id);
  const list = ok(await call('GET', `/patients/${ID.patient1}/sessions`, { token: doctor }));
  assert.deepEqual(list.map((s) => [s.woundId, s.status]), [[wound, 'completed']]);
  assert.equal(ok(await call('GET', '/me/today', { token: patient })).items[0].status, 'completed');
  ok(await call('PUT', `/sessions/${first.id}/note`, { token: patient, body: { painBefore: 5, painAfter: 3 } }));
});

test('đồng bộ: gửi lại cùng changeId chỉ có một bản ghi, kéo theo seq', async () => {
  const before = await pull(doctor);
  const changes = [
    { changeId: randomUUID(), type: 'session.create', data: session({ status: 'interrupted' }) },
    { changeId: randomUUID(), type: 'report.create', data: { kind: 'symptom', content: 'Đỏ quanh vết', painLevel: 4 } },
    { changeId: randomUUID(), type: 'report.create', data: { kind: 'device', content: 'Máy không phát' } },
    { changeId: randomUUID(), type: 'report.create', data: { kind: 'sai', content: 'x' } },
  ];
  // Hai lần gửi cùng lúc như khi mất phản hồi rồi gửi lại.
  const [one, two] = await Promise.all([push(patient, changes), push(patient, changes)]);
  // Phiên có khóa tự nhiên (máy, mã phiên) nên lần thứ hai trả lại đúng bản đã lưu; báo cáo thì nhận ra qua changeId.
  assert.equal(one[0].record?.id ?? two[0].record.id, two[0].record?.id ?? one[0].record.id);
  for (const i of [1, 2]) assert.deepEqual([one[i].status, two[i].status].sort(), ['applied', 'duplicate']);
  assert.equal(one[3].status, 'rejected');
  assert.deepEqual((await push(patient, changes)).map((r) => r.status), ['duplicate', 'duplicate', 'duplicate', 'rejected']);
  const count = async (table) => Number((await server.db.query(`SELECT count(*) FROM ${table}`)).rows[0].count);
  assert.deepEqual([await count('treatment_session'), await count('symptom_report')], [2, 2]);

  const got = await pull(doctor, before.next);
  assert.deepEqual(got.changes.map((c) => c.entity), ['treatment_session', 'symptom_report', 'symptom_report']);
  assert.ok(got.next > before.next);
  assert.deepEqual((await pull(doctor, got.next)).changes, []);
  assert.deepEqual((await pull(other)).changes.filter((c) => c.data.patientId === ID.patient1), []);

  const forAdmin = ok(await call('GET', '/reports', { token: admin }));
  assert.deepEqual(forAdmin.map((r) => [r.kind, r.patientCode, r.painLevel]), [['device', 'BN001', undefined]]);
  const forDoctor = ok(await call('GET', '/reports', { token: doctor }));
  assert.deepEqual(forDoctor.map((r) => r.kind).sort(), ['device', 'symptom']);
  assert.equal((await call('PATCH', `/reports/${forDoctor[0].id}`, { token: other, body: { handled: true } })).status, 403);
  assert.ok(ok(await call('PATCH', `/reports/${forDoctor[0].id}`, { token: doctor, body: { handled: true } })).handledAt);
});

test('truy cập ngoài phạm vi bị từ chối và ghi nhật ký', async () => {
  const count = async () => ok(await call('GET', '/audit', { token: admin })).filter((l) => l.action === 'access_denied').length;
  const start = await count();
  const stranger = ok(await call('GET', '/patients', { token: other })).find((p) => p.id !== ID.patient1).id;
  assert.equal((await call('GET', `/patients/${stranger}/sessions`, { token: patient })).status, 404);
  assert.equal((await call('GET', `/patients/${ID.patient1}`, { token: admin })).status, 403);
  assert.equal((await call('POST', '/plans', { token: other, body: plan() })).status, 403);
  assert.equal(await count(), start + 3);
  assert.equal((await call('GET', '/audit', { token: doctor })).status, 403);
});

test('thu hồi máy rồi mới khử khuẩn và cấp lại', async () => {
  const step = (lifecycle) => call('PATCH', `/devices/${deviceId}/lifecycle`, { token: admin, body: { lifecycle } });
  assert.equal((await step('disinfected')).status, 409);
  assert.equal(ok(await call('POST', `/devices/${deviceId}/return`, { token: doctor })).lifecycle, 'returned');
  ok(await step('disinfected'));
  assert.equal(ok(await step('ready')).patientId, null);
});

test('đổi bác sĩ thì bác sĩ mới kéo đủ dữ liệu cũ; changeId của người khác không bị coi là gửi lại', async () => {
  const before = await pull(other);
  const change = { changeId: randomUUID(), type: 'report.create', data: { kind: 'symptom', content: 'Ngứa' } };
  assert.equal((await push(patient, [change]))[0].status, 'applied');
  const stranger = await server.token('bn002');
  assert.deepEqual((await push(stranger, [change])).map((r) => [r.status, r.code]), [['rejected', 409]]);
  ok(await call('PATCH', `/patients/${ID.patient1}/doctor`, { token: admin, body: { doctorId: ID.doctor2 } }));
  const got = (await pull(other, before.next)).changes.map((c) => c.entity);
  for (const entity of ['patient', 'wound', 'treatment_plan', 'treatment_session', 'session_note', 'symptom_report']) assert.ok(got.includes(entity), entity);
  ok(await call('PATCH', `/patients/${ID.patient1}/doctor`, { token: admin, body: { doctorId: ID.doctor1 } }));
});

test('còn giữ máy thì không lưu trữ được; hồ sơ lưu trữ không còn lịch hôm nay', async () => {
  const device = ok(await call('POST', '/devices', { token: admin, body: { code: 'TB-002', serial: 'SN2', model: 'Plasma Pro' } }), 201);
  ok(await call('POST', `/devices/${device.id}/assign`, { token: doctor, body: { patientId: ID.patient1 } }));
  const archive = () => call('POST', `/patients/${ID.patient1}/archive`, { token: doctor, body: { reason: 'Kết thúc theo dõi' } });
  assert.equal((await archive()).status, 409);
  ok(await call('POST', `/devices/${device.id}/return`, { token: doctor }));
  ok(await archive());
  assert.deepEqual(ok(await call('GET', '/me/today', { token: patient })).items, []);
});
