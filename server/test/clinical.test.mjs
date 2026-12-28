/** Câu hỏi lâm sàng lưu bằng mã của ứng dụng và qua API. Chỉ dữ liệu mô phỏng. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ID } from '../db/seed.mjs';
import { latestForm, QUESTION_VERSION } from '../../src/lib/assessment/clinicalQuestions.ts';
import { openApp } from './app-helper.mjs';
import { startServer } from './helper.mjs';

let server, call, db, token, other, app;
before(async () => {
  server = await startServer();
  ({ call, db } = server);
  [token, other, app] = await Promise.all([server.token('bacsi1'), server.token('bacsi2'), openApp(server, 'bacsi1')]);
});
after(() => server?.stop());

const PATIENT = { comorbidity: ['diabetes'], medication: ['none'], dialysis: 'no', mobility: 'walking', smoking: 'never', fitzpatrick: '4', implant: 'unable' };
const path = `/patients/${ID.patient1}/clinical-forms`;
const send = (body, tk = token, p = path) => call('POST', p, { token: tk, body: { version: QUESTION_VERSION, ...body } });
const patientId = ID.patient1, woundId = ID.wound1;

test('lưu ở màn hình, máy khác đọc lại đúng; mỗi lần lưu là một bản mới', async () => {
  await app.clinical.saveClinicalForm({ kind: 'patient', patientId, answers: PATIENT });
  await app.clinical.saveClinicalForm({ kind: 'patient', patientId, answers: { ...PATIENT, smoking: 'former' } });
  await app.clinical.saveClinicalForm({ kind: 'wound', patientId, woundId, answers: { recurrent: 'no' } });
  const second = await openApp(server, 'bacsi1');
  assert.deepEqual(latestForm(second.data(), { kind: 'patient', patientId }).answers, { ...PATIENT, smoking: 'former' });
  assert.deepEqual(latestForm(second.data(), { kind: 'wound', patientId, woundId }).answers, { recurrent: 'no' });
  assert.equal(second.data().clinicalForms.length, 3);
  assert.ok(second.data().clinicalForms.every((f) => f.version === QUESTION_VERSION && f.by === ID.doctor1));
  await assert.rejects(db.query(`UPDATE clinical_form SET answers = '{}'`));
  await assert.rejects(db.query('DELETE FROM clinical_form'));
});

test('hai máy cùng sửa: máy sau phải tải lại; gửi lại cùng mã không thêm bản', async () => {
  const second = await openApp(server, 'bacsi1');
  await app.clinical.saveClinicalForm({ kind: 'patient', patientId, answers: PATIENT });
  await assert.rejects(second.clinical.saveClinicalForm({ kind: 'patient', patientId, answers: PATIENT }), /người khác sửa/);
  const latest = latestForm(app.data(), { kind: 'patient', patientId }).id;
  const body = { id: randomUUID(), kind: 'patient', answers: PATIENT, basedOn: latest };
  assert.equal((await send(body)).status, 201);
  assert.equal((await send(body)).body.id, body.id);
  assert.equal((await send({ ...body, id: randomUUID() })).status, 409);
  assert.equal((await call('GET', path, { token: other })).body.filter((f) => f.kind === 'patient').length, 4);
});

test('câu trả lời sai, sai phiên bản, sai vết, không có quyền thì bị từ chối', async () => {
  const basedOn = (await call('GET', path, { token })).body.filter((f) => f.kind === 'patient').at(-1).id;
  const bad = async (body, status = 400) => { const r = await send({ kind: 'patient', answers: PATIENT, basedOn, ...body }); assert.equal(r.status, status, JSON.stringify(r.body)); };
  await bad({ answers: { ...PATIENT, smoking: 'la' } });
  await bad({ answers: { ...PATIENT, la: 'x' } });
  await bad({ answers: { smoking: 'never' } });
  await bad({ version: 99 });
  await bad({ woundId });
  await bad({ kind: 'wound' });
  await bad({ kind: 'wound', woundId: ID.wound2, answers: { recurrent: 'no' } }, 404);
  await bad({ kind: 'session', sessionId: randomUUID(), answers: {} }, 404);
  assert.equal((await send({ kind: 'patient', answers: PATIENT, basedOn }, other)).status, 403);
  const patient = await server.token('bn001');
  assert.equal((await send({ kind: 'patient', answers: PATIENT, basedOn }, patient)).status, 403);
  assert.equal((await call('GET', path, { token: patient })).status, 403);
});

test('ghi sau phiên: gắn đúng phiên, chỉ hỏi da 24 giờ khi đã có phiên trước', async () => {
  const { rows: [device] } = await db.query('SELECT id FROM device LIMIT 1');
  const add = async (daysAgo) => {
    const { rows: [s] } = await db.query(
      `INSERT INTO treatment_session (device_id, device_session_id, patient_id, wound_id, started_at, duration_sec, status, source)
       VALUES ($1, $2, $3, $4, now() - $5 * interval '1 day', 180, 'completed', 'simulated') RETURNING id, device_session_id AS code`,
      [device.id, `P-${randomUUID()}`, patientId, woundId, daysAgo]);
    return s;
  };
  await db.query('ALTER TABLE treatment_session DISABLE TRIGGER USER');
  const first = await add(2000), next = await add(1);
  await db.query('ALTER TABLE treatment_session ENABLE TRIGGER USER');
  const answers = { pain_max: 3, feeling: ['normal'], spacer: 'spacer' };
  assert.equal((await send({ kind: 'session', sessionId: first.id, answers: { ...answers, skin_24h: ['normal'] } })).status, 400);
  assert.equal((await send({ kind: 'session', sessionId: next.id, answers })).status, 400);
  assert.equal((await send({ kind: 'session', sessionId: first.id, answers })).body.woundId, woundId);
  await app.workspace.refresh();
  await app.clinical.saveClinicalForm({ kind: 'session', patientId, woundId, sessionId: next.code, answers: { ...answers, skin_24h: ['redness'] } });
  assert.deepEqual(latestForm(app.data(), { kind: 'session', patientId, sessionId: next.code }).answers, { ...answers, skin_24h: ['redness'] });
  assert.deepEqual(latestForm(app.data(), { kind: 'session', patientId, sessionId: first.code }).answers, answers);
});
