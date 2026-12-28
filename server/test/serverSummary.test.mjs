/**
 * Bản gọn của danh sách phải cho cùng kết quả với bản đầy đủ ở mọi hàm mà trang chủ và danh sách dùng.
 * Lệch ở đây nghĩa là một danh sách đọc trường mà summary.ts đã bỏ. Chỉ dữ liệu mô phỏng.
 */
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { ID } from '../db/seed.mjs';
import { patientActivity } from '../../src/lib/roles/activityGroups.ts';
import { dataStatus } from '../../src/lib/capture/captureRecord.ts';
import { localDay } from '../../src/lib/plan/course.ts';
import { doctorTasks } from '../../src/lib/roles/doctorTasks.ts';
import { evaluationList, savedArea } from '../../src/lib/assessment/evaluationList.ts';
import { doctorInProgress } from '../../src/lib/roles/inProgress.ts';
import { labelState, withLabelConfirmed, withLabelPatch } from '../../src/lib/images/imageLabel.ts';
import { openReportsFor } from '../../src/lib/assessment/reportView.ts';
import { toAppData } from '../../src/lib/server/serverWorkspace.ts';
import { stampArea } from '../../src/lib/measure/stampArea.ts';
import { cardArea, lastVisit, photoVisits, woundVisits } from '../../src/lib/wound/visits.ts';
import { coverImage } from '../../src/lib/images/woundImages.ts';
import { emptyData, now } from './fixtures.mjs';
import { openApp, saveSet } from './app-helper.mjs';
import { startServer } from './helper.mjs';

let server, storage, app, token, saved;
const patientId = ID.patient1;
const get = async (path, tk = token) => server.call('GET', path, { token: tk });
const log = async (action) => (await server.db.query('SELECT patient_id, target_id FROM audit_log WHERE action = $1 AND actor_id = $2 ORDER BY seq', [action, ID.doctor1])).rows;

before(async () => {
  storage = await mkdtemp(join(tmpdir(), 'plasma-gon-'));
  process.env.STORAGE_DIR = storage;
  server = await startServer();
  [app, token] = await Promise.all([openApp(server, 'bacsi1'), server.token('bacsi1')]);
  // Đủ trạng thái: ảnh đã đo và xác nhận nhãn, bộ ảnh thứ hai chưa xác nhận, ảnh loại, báo cáo, nhiều phiên cũ.
  const wound = app.data().wounds.find((w) => w.id === ID.wound1);
  saved = await saveSet(app, wound, { imageQuality: 'pass' });
  const me = app.actor().id;
  await app.clinical.updateImage(saved.imageId, (im) => withLabelPatch(im, { imageType: 'follow_up', confidence: 'certain', quality: 'pass', traits: Object.fromEntries(['granulation', 'necrosis', 'exudate', 'periwound', 'infection'].map((k) => [k, { level: 'low' }])) }, me, now()));
  await app.clinical.updateImage(saved.imageId, (im) => withLabelConfirmed(im, me, now()));
  await saveSet(app, wound);
  const excluded = (await saveSet(app, wound)).imageId;
  await server.db.query(`UPDATE wound_image SET marks = marks || '{"status":"excluded","excludeReason":"mờ"}' WHERE id = $1`, [excluded]);
  await server.db.query("INSERT INTO symptom_report (patient_id, wound_id, kind, content, pain_level) VALUES ($1, $2, 'symptom', 'Đau tăng', 7)", [patientId, ID.wound1]);
  const { rows: [device] } = await server.db.query('SELECT id FROM device LIMIT 1');
  await server.db.query(
    `INSERT INTO treatment_session (device_id, device_session_id, patient_id, wound_id, started_at, duration_sec, status, source)
     SELECT $1, 'PHIEN-' || n, $2, $3, now() - n * interval '1 day', 170, 'completed', 'simulated' FROM generate_series(1, 20) n`, [device.id, patientId, ID.wound1]);
});
after(async () => {
  await server?.stop();
  await rm(storage, { recursive: true, force: true });
});

test('danh sách và trang chủ cho cùng kết quả trên bản gọn và bản đầy đủ', async () => {
  const [full, brief, devices] = (await Promise.all(['/patients/mine', '/patients/mine?view=summary', '/devices'].map((p) => get(p)))).map((r) => r.body);
  assert.ok(brief.every((r) => r.summary) && full.every((r) => !r.summary));
  const today = localDay(), me = app.actor();
  const view = (records) => {
    const d = toAppData({ user: { id: me.id, name: me.name, username: me.username, role: 'doctor' }, records, devices }, emptyData());
    const list = evaluationList(d, me.id);
    return {
      tasks: Object.fromEntries(Object.entries(doctorTasks(d, me.id)).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => x.id ?? x) : v])),
      evaluations: JSON.parse(JSON.stringify(list, (k, v) => (v && typeof v === 'object' && 'filename' in v ? v.id : k === 'evaluation' && v ? v.id : v))),
      areas: d.evaluations.map((e) => savedArea(d, e.id, now())),
      activity: [...patientActivity(d, me.id)],
      inProgress: doctorInProgress(d, me.id, today),
      reports: openReportsFor(d, me.id),
      images: d.images.map((i) => [i.id, i.filename, i.areaCm2, i.status, i.captureDate, dataStatus(d, i), labelState(i), stampArea(i), i.setRole, i.sharedWithPatientAt]),
      wounds: d.wounds.map((w) => {
        const images = d.images.filter((i) => i.woundId === w.id), visits = woundVisits(w.id, images, d.evaluations, d.visits);
        return [w, visits, cardArea(visits), photoVisits(visits, images).map((x) => [x.visit.key, x.primary.id]), lastVisit([w.id], images, d.evaluations, d.visits), coverImage(images, w.id, d.visits)?.id];
      }),
      patients: d.patients, plans: d.plans, devices: d.devices, captureSets: d.captureSets.map((s) => [s.id, s.imageIds, s.assessmentId, s.needsReconfirm]), tracking: d.trackingEvents,
    };
  };
  const [a, b] = [view(brief), view(full)];
  assert.ok(b.images.length >= 15 && b.reports.length === 1 && b.evaluations && b.inProgress);
  for (const key of Object.keys(b)) assert.deepEqual(a[key], b[key], key);
});

test('một hồ sơ: đủ nội dung, đúng người được đọc, có trong nhật ký; bản gọn nhỏ hơn hẳn', async () => {
  const [full] = (await get('/patients/mine')).body.filter((r) => r.id === patientId);
  const one = await get(`/patients/${patientId}/record`);
  assert.deepEqual(one.body, full);
  const [brief] = (await get('/patients/mine?view=summary')).body.filter((r) => r.id === patientId);
  assert.ok(JSON.stringify(brief).length < JSON.stringify(full).length / 3, `${JSON.stringify(brief).length} so với ${JSON.stringify(full).length}`);
  assert.equal((await get(`/patients/${patientId}/record`, await server.token('bacsi2'))).status, 200);
  for (const who of ['bn001', 'quantri']) assert.ok([403, 404].includes((await get(`/patients/${patientId}/record`, await server.token(who))).status), who);
  assert.equal((await get(`/patients/${saved.imageId}/record`)).status, 404);
  // Ứng dụng tải lại nhiều lần trong 10 phút chỉ thêm một dòng cho mỗi hồ sơ.
  assert.equal((await log('record_view')).filter((r) => r.patient_id === patientId).length, 1);
  assert.equal((await log('record_list')).length, 1);
});

test('không sửa hay gửi lại nội dung cũ từ bản gọn', async () => {
  const second = await openApp(server, 'bacsi1');
  second.workspace.close();
  await second.client.login(second.base, 'bacsi1', process.env.DEMO_PASSWORD);
  await second.workspace.open();
  const before = (await server.db.query('SELECT marks, version FROM wound_image WHERE id = $1', [saved.imageId])).rows[0];
  await assert.rejects(second.clinical.updateImage(saved.imageId, (im) => withLabelPatch(im, { note: 'x' }, ID.doctor1, now())), /vừa được tải đủ/);
  assert.deepEqual((await server.db.query('SELECT marks, version FROM wound_image WHERE id = $1', [saved.imageId])).rows[0], before);
  await second.clinical.updateImage(saved.imageId, (im) => withLabelPatch(im, { note: 'x' }, ID.doctor1, now()));
  const { marks } = (await server.db.query('SELECT marks FROM wound_image WHERE id = $1', [saved.imageId])).rows[0];
  assert.deepEqual([marks.label.outline, marks.tissue, marks.lines], [before.marks.label.outline, before.marks.tissue, before.marks.lines]);
});

test('ảnh thu nhỏ: tạo một lần, nhỏ hơn, cùng quyền với ảnh gốc; hỏng ảnh gốc thì trả nguyên tệp', async () => {
  const path = `/images/${saved.imageId}/file`;
  // Ảnh của kiểm thử chỉ có phần đầu tệp hợp lệ. Thay bằng ảnh thật để thu nhỏ được.
  const { rows: [stored] } = await server.db.query('SELECT storage_key FROM wound_image WHERE id = $1', [saved.imageId]);
  await writeFile(join(storage, stored.storage_key), await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#a33' } }).jpeg().toBuffer());
  const [full, thumb, again] = await Promise.all([path, `${path}?size=thumb`, path].map(async (p) => Buffer.from(await (await server.raw(p, token)).arrayBuffer())));
  const second = Buffer.from(await (await server.raw(`${path}?size=thumb`, token)).arrayBuffer());
  assert.ok(thumb.length > 100 && thumb.equals(second) && full.equals(again));
  assert.equal(thumb.readUInt16BE(0), 0xffd8);
  const kept = (await readdir(join(storage, 'thumbs'), { recursive: true })).filter((f) => f.endsWith('.jpg'));
  assert.equal(kept.length, 1);
  assert.deepEqual([(await sharp(full).metadata()).width, (await sharp(thumb).metadata()).width], [1600, 480]);
  assert.notEqual((await server.raw(`${path}?size=thumb`, await server.token('bn001'))).status, 200);
  assert.ok((await log('image_view')).some((r) => r.target_id === saved.imageId));
  // Ảnh thu nhỏ ghi một dòng cho cả hồ sơ, không ghi từng ảnh.
  assert.deepEqual((await log('thumbnail_view')).map((r) => [r.patient_id, r.target_id]), [[patientId, null]]);
  const { rows: [other] } = await server.db.query("SELECT id, storage_key FROM wound_image WHERE patient_id = $1 AND id <> $2 AND storage_key NOT LIKE 'demo/%' LIMIT 1", [patientId, saved.imageId]);
  await writeFile(join(storage, other.storage_key), 'không phải ảnh');
  assert.equal(await (await server.raw(`/images/${other.id}/file?size=thumb`, token)).text(), 'không phải ảnh');
});

test('báo cáo của bệnh nhân: bác sĩ phụ trách đánh dấu từ ứng dụng; bệnh nhân thấy đã xử lý, không thấy ai xử lý', async () => {
  await app.workspace.refresh();
  const [report] = openReportsFor(app.data(), app.actor().id);
  await app.clinical.handleReport(report.id);
  assert.equal(app.data().reports.find((r) => r.id === report.id).handled, true);
  const own = (await get('/patients/me', await server.token('bn001'))).body.reports;
  assert.deepEqual(own.map((r) => [r.content, !!r.handledAt, r.handledBy]), [['Đau tăng', true, null]]);
});
