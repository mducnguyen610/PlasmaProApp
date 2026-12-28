/** Phác đồ từ xa: bác sĩ kê trên máy này, điện thoại bệnh nhân đọc, nạp máy và ghi phiên. Chỉ dữ liệu mô phỏng. */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { ID } from '../db/seed.mjs';
import { createAccount } from '../db/create-account.mjs';
import { databaseUrl } from '../db/config.mjs';
import { localDay } from '../../src/lib/plan/course.ts';
import { inEffectVersion, loadBlocker, openProtocolId } from '../../src/lib/plan/planVersion.ts';
import { startBlocker } from '../../src/lib/patient/patientFlow.ts';
import { openApp, now } from './app-helper.mjs';
import { basisPhoto, CHECKS, DOSE } from './fixtures.mjs';
import { startServer } from './helper.mjs';

let server, storage, doctor, phone, token, deviceId;
const patientId = ID.patient1, woundId = ID.wound1;
const inDays = (n) => localDay(new Date(Date.now() + n * 86400_000));
before(async () => {
  storage = await mkdtemp(join(tmpdir(), 'plasma-tu-xa-'));
  process.env.STORAGE_DIR = storage;
  server = await startServer();
  [doctor, token] = await Promise.all([openApp(server, 'bacsi1'), server.token('bacsi1')]);
  for (const p of doctor.data().plans.filter((p) => p.woundId === woundId && p.status !== 'ended')) await doctor.clinical.endPlan(p.protocolId, 'Dọn');
  ({ rows: [{ id: deviceId }] } = await server.db.query("SELECT id FROM device WHERE code = 'TB-901'"));
});
after(async () => {
  await server?.stop();
  await rm(storage, { recursive: true, force: true });
});

const newPlan = async (days = 14) => {
  const res = await server.call('POST', '/plans', { token, body: { woundId, startDate: localDay(), endDate: inDays(days), sessionsPerDay: 1, ...DOSE, reason: 'Bắt đầu', extra: { confirmed: true, checks: CHECKS, basisImageId: await basisPhoto(server.db, woundId) } } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
};
const own = (app) => ({ patient: app.data().patients[0], plan: app.data().plans.find((p) => p.status === 'active') });
const blocker = (app, plan) => loadBlocker(app.data(), app.actor(), { patientId, woundId, planId: plan.id, deviceId, today: localDay(), changes: [] });

test('bệnh nhân chỉ nhận phần của mình, không có ảnh, phiếu, lịch sử', async () => {
  phone = await openApp(server, 'bn001');
  const d = phone.data();
  assert.equal(phone.actor().role, 'patient');
  assert.equal(phone.actor().patientId, patientId);
  assert.deepEqual(d.patients.map((p) => p.id), [patientId]);
  assert.deepEqual([d.images.length, d.evaluations.length, d.clinicalForms.length, d.trackingEvents.length], [0, 0, 0, 0]);
  assert.equal(d.patients[0].researchCode, undefined);
  assert.equal((await server.call('GET', '/patients/me', { token })).status, 403, 'bác sĩ không dùng đường của bệnh nhân');
});

test('phác đồ bác sĩ kê hiện trên điện thoại, xác nhận đọc rồi nạp, ghi phiên; bác sĩ thấy lại', async () => {
  const made = await newPlan();
  // Giao máy cần phác đồ đang áp dụng.
  await doctor.workspace.refresh();
  await doctor.clinical.assignDevice(deviceId, patientId);
  await phone.workspace.refresh();
  let { plan, patient } = own(phone);
  assert.equal(plan.id, made.id);
  assert.equal(patient.deviceId, deviceId);
  assert.match(blocker(phone, plan), /chưa xác nhận/);
  await phone.patient.acknowledgePlan(plan.id);
  ({ plan } = own(phone));
  assert.equal(blocker(phone, plan), null);

  const link = await phone.patient.recordDeviceLink({ deviceId, patientId, planId: plan.id, planVersion: plan.version, woundId, transport: 'simulated', result: 'acked', attempts: 1, protocolVersion: 1, capsSource: 'table' });
  assert.equal(startBlocker(phone.data(), phone.actor(), { patientId, woundId, deviceId, now: now() }), null);

  // Mất mạng giữa phiên: ghi "chưa đủ dữ liệu", sau đó máy báo xong. Không mất phiên, không thành hai phiên.
  const startedAt = now();
  phone.intercept = async () => { throw new TypeError('fetch failed'); };
  assert.equal(await phone.patient.recordDeviceSession({ patientId, deviceId, woundId, linkId: link.id, startedAt, durationSec: 60, outcome: 'unknown', simulated: true }), true);
  assert.equal(phone.data().sessions.at(-1).status, 'unknown', 'hiện ngay trên máy dù chưa gửi được');
  phone.intercept = undefined;
  await phone.workspace.refresh();
  assert.equal(await phone.patient.recordDeviceSession({ patientId, deviceId, woundId, linkId: link.id, startedAt, endedAt: now(), durationSec: 180, outcome: 'done', simulated: true }), true);
  await phone.workspace.refresh();
  const mine = phone.data().sessions.filter((s) => s.planId === plan.id);
  assert.deepEqual(mine.map((s) => [s.status, s.source, s.woundId, s.durationMin]), [['completed', 'simulated', woundId, 3]]);

  await doctor.workspace.refresh();
  assert.equal(doctor.data().sessions.filter((s) => s.planId === plan.id).length, 1);
  assert.equal(doctor.data().deviceLinks.filter((l) => l.planId === plan.id)[0].result, 'acked');
  await assert.rejects(doctor.clinical.deletePlan(plan.protocolId, 'Nhập nhầm'), /đã nạp xuống máy/);
  await assert.rejects(server.db.query("UPDATE treatment_session SET duration_sec = 1 WHERE plan_id = $1", [plan.id]), /không sửa được/);
});

test('gia hạn đổi ngày kết thúc, bệnh nhân phải xác nhận lại; nội dung khác vẫn không sửa được', async () => {
  await doctor.workspace.refresh();
  const plan = doctor.data().plans.find((p) => p.woundId === woundId && p.status === 'active');
  await assert.rejects(doctor.clinical.extendPlan(plan.protocolId, plan.endDate, 'Cần thêm'), /sau ngày kết thúc/);
  await doctor.clinical.extendPlan(plan.protocolId, inDays(30), 'Vết liền chậm');
  const after = doctor.data().plans.find((p) => p.id === plan.id);
  assert.deepEqual([after.endDate, after.version, after.extensions.length], [inDays(30), plan.version, 1]);
  await phone.workspace.refresh();
  assert.equal(own(phone).plan.extensions[0].ackAt, undefined);
  await phone.patient.acknowledgePlan(plan.id);
  assert.ok(own(phone).plan.extensions[0].ackAt);
  await assert.rejects(server.db.query('UPDATE treatment_plan SET dose_level = 5 WHERE id = $1', [plan.id]), /không được sửa/);
  await assert.rejects(server.db.query('UPDATE treatment_plan SET end_date = end_date + 1 WHERE id = $1', [plan.id]), /gia hạn/);
});

test('bác sĩ tạm dừng từ xa thì điện thoại không nạp được', async () => {
  const plan = doctor.data().plans.find((p) => p.woundId === woundId && p.status === 'active');
  await doctor.clinical.setPlanPaused(plan.id, true, 'Đỏ da');
  await phone.workspace.refresh();
  assert.ok(blocker(phone, plan));
  await doctor.clinical.endPlan(plan.protocolId, 'Xong');
});

test('xóa phác đồ chưa dùng: không còn hiện ở đâu, dòng vẫn còn', async () => {
  const made = await newPlan();
  await doctor.workspace.refresh();
  await doctor.clinical.deletePlan(made.planKey, 'Nhập nhầm');
  assert.equal(doctor.data().plans.some((p) => p.id === made.id), false);
  await phone.workspace.refresh();
  assert.equal(phone.data().plans.some((p) => p.id === made.id), false);
  assert.equal((await server.db.query('SELECT status FROM treatment_plan WHERE id = $1', [made.id])).rows[0].status, 'deleted');
  // Phác đồ mới đếm lại phiên bản từ 1: vẫn phải được chọn thay cho phác đồ đã kết thúc.
  const next = await newPlan();
  await phone.workspace.refresh();
  assert.equal(inEffectVersion(phone.data().plans, patientId, woundId, { patientView: true }).id, next.id);
  assert.equal(openProtocolId(phone.data().plans, patientId, woundId), next.planKey);
});

test('tạo tài khoản bác sĩ không qua dữ liệu mô phỏng', async () => {
  const input = { role: 'doctor', username: 'BS.An', name: 'BS. An', password: 'mat-khau-du-dai-123' };
  // Tài khoản chủ, trỏ vào cơ sở dữ liệu tạm của lần chạy này.
  const owner = Object.assign(new URL(databaseUrl), { pathname: new URL(process.env.DATABASE_URL).pathname }).href;
  await createAccount(owner, input);
  const { accessToken } = await server.login('bs.an', input.password);
  assert.equal((await server.call('GET', '/auth/me', { token: accessToken })).body.role, 'doctor');
  await assert.rejects(createAccount(process.env.DATABASE_URL, { ...input, role: 'patient' }), /doctor hoặc admin/);
  await assert.rejects(createAccount(process.env.DATABASE_URL, { ...input, password: 'ngan' }), /12 ký tự/);
});

test('báo phác đồ sai vết: mất mạng vẫn chặn ngay trên điện thoại; bác sĩ trả lời thì điện thoại nhận được', async () => {
  await doctor.workspace.refresh();
  await doctor.workspace.openRecord(patientId);
  for (const p of doctor.data().plans.filter((p) => p.woundId === woundId && p.status !== 'ended')) await doctor.clinical.endPlan(p.protocolId, 'Dọn');
  await newPlan();
  await phone.workspace.refresh();
  let { plan } = own(phone);
  const sendReport = () => phone.patient.addReport({ patientId, kind: 'wrong_wound', planId: plan.id, content: 'Phác đồ không đúng vết thương của tôi.' });
  phone.intercept = () => { throw new TypeError('mất mạng'); };
  assert.equal(await sendReport(), null);
  assert.match(blocker(phone, plan), /Chờ bác sĩ trả lời/);
  phone.intercept = undefined;
  await phone.workspace.refresh();
  assert.equal(phone.data().reports.filter((r) => r.planId === plan.id).length, 1);
  await assert.rejects(phone.patient.acknowledgePlan(plan.id), /chờ bác sĩ trả lời/);

  const answer = async (outcome) => {
    await doctor.workspace.refresh();
    await doctor.workspace.openRecord(patientId);
    const r = doctor.data().reports.find((x) => x.planId === plan.id && !x.handled);
    assert.deepEqual([r.kind, r.woundId, r.protocolId], ['wrong_wound', woundId, plan.protocolId]);
    await doctor.clinical.handleReport(r.id, outcome);
    await phone.workspace.refresh();
  };
  await answer('plan_correct');
  await phone.patient.acknowledgePlan(plan.id);
  ({ plan } = own(phone));
  assert.doesNotMatch(blocker(phone, plan) ?? '', /Chờ bác sĩ/);

  await sendReport();
  await answer('plan_wrong');
  assert.equal(own(phone).plan, undefined);
  assert.equal(phone.data().reports.find((r) => r.planId === plan.id && r.outcome === 'plan_wrong').handled, true);
});
