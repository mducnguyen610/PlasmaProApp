/** Phác đồ gửi thẳng tới API: đủ liều, lịch không mâu thuẫn, có câu trả lời trước khi kê và ảnh căn cứ. Không có ngưỡng lâm sàng. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { localDay } from '../../src/lib/plan/course.ts';
import { invalidPlans } from '../db/list-invalid-plans.mjs';
import { ID } from '../db/seed.mjs';
import { basisPhoto, CHECKS, DOSE } from './fixtures.mjs';
import { startServer } from './helper.mjs';

let server, call, token, photo;
const woundId = ID.wound1;
const inDays = (n) => localDay(new Date(Date.now() + n * 86400_000));
const body = (extra = {}, more = {}) => ({ woundId, startDate: localDay(), endDate: inDays(20), sessionsPerDay: 1, ...DOSE, reason: 'Bắt đầu', extra: { checks: CHECKS, basisImageId: photo, ...more }, ...extra });
const post = (b) => call('POST', '/plans', { token, body: b });
const act = (id, action, extra = {}) => call('PATCH', `/plans/${id}`, { token, body: { action, reason: 'x', ...extra } });
const refused = async (b, message) => { const res = await post(b); assert.deepEqual([res.status, message.test(res.body.message)], [400, true], JSON.stringify(res.body)); };
const created = async (b) => { const res = await post(b); assert.equal(res.status, 201, JSON.stringify(res.body)); return res.body; };

before(async () => {
  server = await startServer();
  ({ call } = server);
  token = await server.token('bacsi1');
  const { rows } = await server.db.query("SELECT id FROM treatment_plan WHERE wound_id = $1 AND status IN ('active', 'paused')", [woundId]);
  for (const p of rows) assert.equal((await act(p.id, 'end')).status, 200);
  photo = await basisPhoto(server.db, woundId);
});
after(() => server?.stop());

test('thiếu hoặc sai thông số máy thì không lưu', async () => {
  await refused(body({ doseLevel: undefined }), /mức năng lượng/);
  await refused(body({ treatmentMode: undefined }), /chế độ/);
  await refused(body({ durationSec: undefined }), /thời gian/);
  await refused(body({ doseLevel: 9999 }), /Mức năng lượng/);
  await refused(body({ treatmentMode: 'sieu_manh' }), /Chế độ/);
});

test('lịch mâu thuẫn thì không lưu', async () => {
  const phase = (from, to) => ({ from: inDays(from), to: inDays(to), pattern: 'daily', n: 1 });
  await refused(body({ sessionsPerDay: 6, durationSec: 18_000 }), /24 giờ/);
  await refused(body({ phases: [phase(10, 0), phase(11, 20)] }), /Giai đoạn 1/);
  await refused(body({ phases: [phase(0, 12), phase(10, 20)] }), /Giai đoạn 2/);
  await refused(body({ phases: [phase(0, 12)] }), /ngày kết thúc của phác đồ/);
});

test('phải có câu trả lời trước khi kê; không tự khai là dùng lại', async () => {
  await refused(body({}, { checks: undefined }), /câu trước khi kê/);
  await refused(body({}, { checksFrom: 1 }), /Trả lời lại/);
});

test('ảnh căn cứ: của chính vết đó, chụp hôm nay, chất lượng Đạt', async () => {
  const bad = [
    undefined, 'không phải mã', randomUUID(), await basisPhoto(server.db, ID.wound3), await basisPhoto(server.db, woundId, { quality: 'fail' }),
    await basisPhoto(server.db, woundId, { capturedAt: new Date(Date.now() - 2 * 86400_000).toISOString() }),
  ];
  for (const basisImageId of bad) await refused(body({}, { basisImageId }), /ảnh đạt/);
});

test('phiên bản sau: giữ nguyên liều thì dùng lại câu trả lời, đổi liều thì phải trả lời lại', async () => {
  const v1 = await created(body());
  assert.ok(!(await invalidPlans(server.adminUrl)).some((p) => p.id === v1.id), 'phác đồ đủ thông số không bị liệt kê');
  const next = { planKey: v1.planKey, baseVersion: 1, effectiveFrom: localDay() };
  await refused(body({ ...next, doseLevel: 3 }, { checks: undefined, checksFrom: 1, basisImageId: undefined }), /Trả lời lại/);
  const v2 = await created(body({ ...next, notes: 'Dặn thêm' }, { checks: undefined, checksFrom: 1, basisImageId: undefined }));
  assert.equal(v2.version, 2);
  assert.equal((await act(v2.id, 'end')).status, 200);
});

test('phác đồ cũ thiếu liều: tạm dừng và kết thúc được, chạy lại và gia hạn thì không', async () => {
  // Dòng có từ trước migration 016: tắt trigger để tạo.
  const id = randomUUID();
  await server.db.query('ALTER TABLE treatment_plan DISABLE TRIGGER t_dose');
  await server.db.query(`INSERT INTO treatment_plan (id, plan_key, version, patient_id, wound_id, status, start_date, end_date, effective_from, reason, created_by)
    VALUES ($1, $2, 1, $3, $4, 'active', $5, $6, $5, 'x', $7)`, [id, randomUUID(), ID.patient1, woundId, localDay(), inDays(20), ID.doctor1]);
  await server.db.query('ALTER TABLE treatment_plan ENABLE TRIGGER t_dose');
  assert.deepEqual((await invalidPlans(server.adminUrl)).filter((p) => p.id === id).map((p) => [p.patientCode, p.status, /mức năng lượng/.test(p.problem)]), [['BN001', 'active', true]]);
  assert.equal((await act(id, 'extend', { toEnd: inDays(30) })).status, 400);
  assert.equal((await act(id, 'pause')).status, 200);
  const resumed = await act(id, 'resume');
  assert.deepEqual([resumed.status, /mức năng lượng/.test(resumed.body.message)], [400, true]);
  assert.equal((await act(id, 'end')).status, 200);
  assert.ok(!(await invalidPlans(server.adminUrl)).some((p) => p.id === id));
});
