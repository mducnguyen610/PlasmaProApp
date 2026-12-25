import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ID } from '../db/seed.mjs';
import { startServer } from './helper.mjs';

let s, doctor, patient, session;
before(async () => {
  s = await startServer();
  doctor = await s.token('bacsi1');
  patient = await s.token('bn001');
  const { rows: [device] } = await s.db.query('SELECT id FROM device ORDER BY code LIMIT 1');
  await s.db.query(`INSERT INTO device_assignment (device_id, patient_id, assigned_by, assigned_at) VALUES ($1, $2, $3, now() - interval '1 day')`, [device.id, ID.patient1, ID.doctor1]);
  const res = await s.call('POST', '/sessions', { token: patient, body: { deviceId: device.id, deviceSessionId: 'h1', startedAt: new Date().toISOString(), durationSec: 60, status: 'completed', source: 'simulated' } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  session = res.body.id;
});
after(() => s?.stop());

test('ghi chú phiên và báo cáo gửi cùng lúc không bị deadlock', async () => {
  for (let i = 0; i < 25; i++) {
    const [note, report] = await Promise.all([
      s.call('PUT', `/sessions/${session}/note`, { token: patient, body: { painBefore: i % 10 } }),
      s.call('POST', '/reports', { token: patient, body: { kind: 'symptom', content: `lần ${i}` } }),
    ]);
    assert.deepEqual([note.status, report.status], [200, 201]);
  }
});

test('sửa ghi chú giữ bản cũ, gửi lại cùng nội dung thì không', async () => {
  const count = async () => (await s.db.query('SELECT count(*)::int AS n FROM session_note_revision')).rows[0].n;
  const put = (painAfter) => s.call('PUT', `/sessions/${session}/note`, { token: patient, body: { painBefore: 5, painAfter } });
  await put(3);
  const before = await count();
  await put(3);
  assert.equal(await count(), before);
  await put(2);
  assert.equal(await count(), before + 1);
  const { rows: [old] } = await s.db.query('SELECT data FROM session_note_revision ORDER BY seq DESC LIMIT 1');
  assert.equal(old.data.pain_after, 3);
});

test('phiếu giấy ký trước lần rút đồng ý không mở lại đồng ý', async () => {
  const send = (token, body) => s.call('POST', `/patients/${ID.patient1}/consents`, { token, body });
  assert.equal((await send(patient, { granted: false })).status, 201);
  assert.equal((await send(doctor, { granted: true, formCode: 'CU', signedOn: '2026-12-01' })).status, 409);
  const { rows: [now] } = await s.db.query('SELECT granted FROM patient_consent_current WHERE patient_id = $1', [ID.patient1]);
  assert.equal(now.granted, false);
  assert.equal((await send(doctor, { granted: true, formCode: 'MOI' })).status, 201);
});

test('đổi họ tên hồ sơ thì tên tài khoản bệnh nhân đổi theo', async () => {
  const { rows: [{ version }] } = await s.db.query('SELECT version FROM patient WHERE id = $1', [ID.patient1]);
  const res = await s.call('PATCH', `/patients/${ID.patient1}`, { token: doctor, body: { version, name: 'Tên đã sửa' } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal((await s.call('GET', '/auth/me', { token: patient })).body.name, 'Tên đã sửa');
});

test('không xóa được dữ liệu lâm sàng, không đổi được nguồn gốc ảnh', async () => {
  const restrict = (sql, values) => assert.rejects(s.db.query(sql, values), { code: '23001' });
  await restrict('DELETE FROM evaluation WHERE id = $1', [ID.evaluation2]);
  await restrict('DELETE FROM wound_image WHERE id = $1', [ID.homePhoto]);
  await restrict('UPDATE wound_image SET captured_at = now() WHERE id = $1', [ID.homePhoto]);
  await restrict('UPDATE wound_image SET uploaded_by = $2 WHERE id = $1', [ID.homePhoto, ID.doctor2]);
});

test('vai trò của server không xóa, không tắt trigger, không sửa nhật ký', async () => {
  const denied = async (sql) => {
    await s.db.query('BEGIN');
    try {
      await s.db.query('SET LOCAL ROLE plasma_app');
      await assert.rejects(s.db.query(sql), { code: '42501' }, sql);
    } finally {
      await s.db.query('ROLLBACK');
    }
  };
  await denied('DELETE FROM patient');
  await denied(`UPDATE audit_log SET action = 'x'`);
  await denied('SET LOCAL session_replication_role = replica');
  await denied('ALTER TABLE audit_log DISABLE TRIGGER ALL');
  await denied('SELECT * FROM schema_migration');
});
