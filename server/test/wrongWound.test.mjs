/** Bệnh nhân báo phác đồ không đúng vết thương của mình: chặn xác nhận cho tới khi bác sĩ trả lời. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { ID } from '../db/seed.mjs';
import { basisPhoto, CHECKS, DOSE } from './fixtures.mjs';
import { startServer } from './helper.mjs';

let server, call, doctor, other, patient, admin, wound, photo, plan;
const day = (n = 0) => new Date(Date.now() + 7 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const refused = (res, status, message) => { assert.equal(res.status, status, JSON.stringify(res.body)); assert.match(String(res.body.message), message); };
const newPlan = async (extra = {}) => ok(await call('POST', '/plans', { token: doctor, body: { woundId: wound, startDate: day(), endDate: day(20), sessionsPerDay: 1, ...DOSE, reason: 'Bắt đầu đợt', extra: { checks: CHECKS, basisImageId: photo }, ...extra } }), 201);
const body = (extra = {}) => ({ id: randomUUID(), kind: 'wrong_wound', planId: plan.id, content: 'Phác đồ không đúng vết thương của tôi.', ...extra });
const report = async (extra) => ok(await call('POST', '/reports', { token: patient, body: body(extra) }), 201);
const answer = (id, outcome, token = doctor) => call('PATCH', `/reports/${id}`, { token, body: { handled: true, outcome } });
const ack = (planId = plan.id) => call('POST', '/plans/ack', { token: patient, body: { planId } });
const status = async (id = plan.id) => (await server.db.query('SELECT status FROM treatment_plan WHERE id = $1', [id])).rows[0].status;
const notices = async (refId) => (await server.db.query('SELECT kind, account_id AS "accountId" FROM notification WHERE ref_id = $1', [refId])).rows.map((n) => n.kind);

before(async () => {
  server = await startServer();
  ({ call } = server);
  [doctor, other, patient, admin] = await Promise.all(['bacsi1', 'bacsi2', 'bn001', 'quantri'].map(server.token));
  wound = ok(await call('GET', `/patients/${ID.patient1}`, { token: doctor })).wounds[0].id;
  photo = await basisPhoto(server.db, wound);
});
after(() => server?.stop());
beforeEach(async () => {
  await server.db.query(`UPDATE treatment_plan SET status = 'ended' WHERE status IN ('active', 'paused', 'scheduled')`);
  plan = await newPlan();
});

test('báo cáo gắn đúng phác đồ và vết, gửi lại không tạo bản thứ hai', async () => {
  const sent = body();
  const r = ok(await call('POST', '/reports', { token: patient, body: sent }), 201);
  assert.deepEqual([r.kind, r.planId, r.planKey, r.woundId, r.outcome, r.handledAt], ['wrong_wound', plan.id, plan.planKey, wound, null, null]);
  assert.equal(ok(await call('POST', '/reports', { token: patient, body: sent }), 201).id, r.id);
  assert.deepEqual(await notices(r.id), ['report_new']);
  const seen = ok(await call('GET', '/reports', { token: doctor })).find((x) => x.id === r.id);
  assert.equal(seen.planKey, plan.planKey);
  assert.ok(!ok(await call('GET', '/reports', { token: admin })).some((x) => x.id === r.id), 'quản trị không thấy');
  assert.ok(!ok(await call('GET', '/reports', { token: other })).some((x) => x.id === r.id), 'bác sĩ khác không thấy');
  // Phác đồ không tự đổi trạng thái.
  assert.equal(await status(), 'active');
});

test('thiếu mã, thừa mã, sai vết hoặc phác đồ của người khác thì không nhận', async () => {
  refused(await call('POST', '/reports', { token: patient, body: body({ planId: undefined }) }), 400, /mã phác đồ/);
  refused(await call('POST', '/reports', { token: patient, body: body({ kind: 'symptom' }) }), 400, /mã phác đồ/);
  assert.equal((await call('POST', '/reports', { token: patient, body: body({ planId: randomUUID() }) })).status, 404);
  const { rows: [mine] } = await server.db.query(`INSERT INTO wound (patient_id, code, location, start_date) VALUES ($1, 'VT-KHAC', 'Cẳng chân', '2026-12-01') RETURNING id`, [ID.patient1]);
  refused(await call('POST', '/reports', { token: patient, body: body({ woundId: mine.id }) }), 400, /không thuộc vết thương/);
  const { rows: [w2] } = await server.db.query('SELECT id, patient_id FROM wound WHERE patient_id <> $1 LIMIT 1', [ID.patient1]);
  const { rows: [foreign] } = await server.db.query(
    `INSERT INTO treatment_plan (plan_key, version, patient_id, wound_id, status, title, start_date, end_date, effective_from, sessions_per_day, duration_sec, dose_level, treatment_mode, notes, reason, created_by)
     SELECT gen_random_uuid(), 1, $1, $2, 'ended', title, start_date, end_date, effective_from, sessions_per_day, duration_sec, dose_level, treatment_mode, notes, reason, created_by FROM treatment_plan WHERE id = $3 RETURNING id`,
    [w2.patient_id, w2.id, plan.id]);
  assert.equal((await call('POST', '/reports', { token: patient, body: body({ planId: foreign.id }) })).status, 404);
});

test('chưa trả lời thì không xác nhận được, kể cả khi bác sĩ lập phiên bản mới; đúng vết thì mở lại', async () => {
  const first = await report(), second = await report();
  refused(await ack(), 409, /chờ bác sĩ trả lời/);
  const v2 = await newPlan({ planKey: plan.planKey, baseVersion: 1, sessionsPerDay: 2, reason: 'Đổi số lần' });
  refused(await ack(v2.id), 409, /chờ bác sĩ trả lời/);

  refused(await call('PATCH', `/reports/${first.id}`, { token: doctor, body: { handled: true } }), 400, /cập nhật ứng dụng/);
  assert.equal((await answer(first.id, 'plan_correct', other)).status, 403);
  assert.equal((await answer(first.id, 'plan_correct', patient)).status, 403);
  assert.equal((await answer(first.id, 'khac')).status, 400);

  // Một câu trả lời áp dụng cho mọi báo cáo còn mở của phác đồ này.
  assert.equal(ok(await answer(first.id, 'plan_correct')).outcome, 'plan_correct');
  assert.equal(ok(await answer(second.id, 'plan_correct')).outcome, 'plan_correct');
  refused(await answer(first.id, 'plan_wrong'), 409, /đã được trả lời/);
  assert.deepEqual(await notices(first.id), ['report_new', 'report_answered']);
  assert.deepEqual(await notices(second.id), ['report_new']);
  assert.equal(await status(v2.id), 'active');
  assert.ok(ok(await ack(v2.id)).patientAckAt);
});

test('sai vết: kết thúc mọi phiên bản còn mở, phác đồ lập lại không bị chặn', async () => {
  const waiting = await newPlan({ planKey: plan.planKey, baseVersion: 1, effectiveFrom: day(2), sessionsPerDay: 2, reason: 'Đổi từ ngày kia' });
  const r = await report();
  ok(await answer(r.id, 'plan_wrong'));
  assert.deepEqual([await status(), await status(waiting.id)], ['ended', 'ended']);
  assert.equal((await ack()).status, 409);
  const { rows: log } = await server.db.query(`SELECT action, after FROM audit_log WHERE target_id IN ($1, $2) AND action IN ('report_handled', 'plan_end') ORDER BY action`, [r.id, plan.id]);
  assert.deepEqual(log.map((l) => l.action), ['plan_end', 'report_handled']);
  assert.equal(log[0].after.reportId, r.id);
  // Bệnh nhân biết bác sĩ đã trả lời gì, không biết ai đã xử lý.
  const mine = ok(await call('GET', '/patients/me', { token: patient })).reports.find((x) => x.id === r.id);
  assert.deepEqual([mine.outcome, mine.handledBy], ['plan_wrong', null]);
  const again = await newPlan();
  assert.ok(ok(await ack(again.id)).patientAckAt);
});

test('báo muộn cho phác đồ đã kết thúc vẫn nhận, trả lời không đổi phác đồ', async () => {
  ok(await call('PATCH', `/plans/${plan.id}`, { token: doctor, body: { action: 'end', reason: 'Lập nhầm' } }));
  const [sent] = ok(await call('POST', '/sync/push', { token: patient, body: { changes: [{ changeId: randomUUID(), type: 'report.create', data: body() }] } })).results;
  assert.equal(sent.status, 'applied');
  const { rows: [before] } = await server.db.query('SELECT ended_at FROM treatment_plan WHERE id = $1', [plan.id]);
  ok(await answer(sent.record.id, 'plan_wrong'));
  assert.deepEqual((await server.db.query('SELECT ended_at FROM treatment_plan WHERE id = $1', [plan.id])).rows[0], before);
});

test('báo cáo loại khác không nhận câu trả lời này; dữ liệu sai bị chặn ở bảng', async () => {
  const r = ok(await call('POST', '/reports', { token: patient, body: { kind: 'symptom', content: 'Ngứa' } }), 201);
  assert.equal((await answer(r.id, 'plan_wrong')).status, 400);
  assert.ok(ok(await answer(r.id)).handledAt);
  assert.equal(await status(), 'active');
  await assert.rejects(server.db.query(`INSERT INTO symptom_report (patient_id, kind, content) VALUES ($1, 'wrong_wound', 'x')`, [ID.patient1]), /symptom_report_has_plan/);
  const w = await report();
  await assert.rejects(server.db.query('UPDATE symptom_report SET handled_at = now() WHERE id = $1', [w.id]), /symptom_report_has_outcome/);
});
