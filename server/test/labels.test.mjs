/** Nhãn lưu bằng mã của ứng dụng, qua API, tới bộ dữ liệu và tệp ZIP. Chỉ dữ liệu mô phỏng. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import JSZip from 'jszip';
import { ID } from '../db/seed.mjs';
import { startServer } from './helper.mjs';
import { now, openApp, saveSet } from './app-helper.mjs';
import { withLabelConfirmed, withLabelPatch } from '../../src/lib/images/imageLabel.ts';
import { labelStatus } from '../../src/lib/server/labelSync.ts';

let server, storage, app, other, call, db, token;
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const FULL = {
  imageType: 'follow_up', confidence: 'certain', quality: 'pass', note: 'ghi chú riêng',
  traits: { granulation: { level: 'high' }, necrosis: { level: 'none' }, exudate: { level: 'low' }, periwound: { level: 'low' }, infection: { level: 'none' } },
};
const patch = (a, id, p) => a.clinical.updateImage(id, (im) => withLabelPatch(im, p, a.actor().id, now()));
const confirm = (a, id) => a.clinical.updateImage(id, (im) => withLabelConfirmed(im, a.actor().id, now()));
const image = (a, id) => a.data().images.find((i) => i.id === id);
const status = (a, id) => labelStatus(image(a, id));
const codes = (a, id) => status(a, id).blockers.map((b) => b.code);
const versions = async (id) => (await db.query('SELECT version, confirmed, quality, recorded_by FROM image_label WHERE image_id = $1 ORDER BY version', [id])).rows;
const woundOf = (a) => a.data().wounds.find((w) => w.status === 'active' && a.data().patients.some((p) => p.id === w.patientId && !p.archivedAt));
const dataset = (name) => call('POST', '/datasets', { token, body: { name } });
const items = async (id) => (await db.query('SELECT image_id, label_version, subject FROM dataset_item WHERE dataset_id = $1', [id])).rows;
const consent = (a, granted) => a.client.request(`/patients/${woundOf(a).patientId}/consents`, 'POST', granted ? { granted, formCode: 'PDY-01' } : { granted });
async function download(id) {
  const res = await server.raw(`/datasets/${id}/export`, token);
  if (res.status !== 200) return { status: res.status };
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  return { status: 200, files: Object.keys(zip.files).filter((f) => f.endsWith('.jpg')), labels: JSON.parse(await zip.file('labels.json').async('string')) };
}

before(async () => {
  storage = await mkdtemp(join(tmpdir(), 'plasma-nhan-'));
  process.env.STORAGE_DIR = storage;
  server = await startServer();
  ({ call, db } = server);
  [app, other, token] = await Promise.all([openApp(server, 'bacsi1'), openApp(server, 'bacsi2'), server.token('bacsi1')]);
  await db.query('UPDATE account SET research_access = true WHERE id = $1', [ID.doctor1]);
  if (!woundOf(other)) await other.workspace.addWound(ID.patient2, { location: 'Cẳng chân' });
  await Promise.all([consent(app, true), consent(other, true)]);
  await Promise.all([app.workspace.refresh(), other.workspace.refresh()]);
});
after(async () => {
  await server?.stop();
  await rm(storage, { recursive: true, force: true });
});

let first;
test('lưu nhãn ở ứng dụng rồi xác nhận: vào bộ dữ liệu và ZIP đúng nội dung; ảnh gốc không đổi', async () => {
  first = (await saveSet(app, woundOf(app))).imageId;
  const file = async () => createHash('sha256').update(await readFile(join(storage, woundOf(app).patientId, `${first}.jpg`))).digest('hex');
  const original = await file();
  // Viền vẽ ở buồng chụp là phiên bản 1, chưa xác nhận.
  assert.deepEqual((await versions(first)).map((v) => [v.version, v.confirmed]), [[1, false]]);
  assert.deepEqual([status(app, first).labeled, status(app, first).confirmed, codes(app, first)], ['draft', false, ['awaiting_label']]);
  assert.equal((await dataset('Chưa có')).status, 409);

  await patch(app, first, FULL);
  // Đủ nhãn, chất lượng Đạt nhưng bác sĩ chưa bấm xác nhận.
  assert.deepEqual([status(app, first).labeled, status(app, first).qualityPass, status(app, first).confirmed, status(app, first).missing, codes(app, first)], ['complete', true, false, [], ['awaiting_label']]);
  assert.equal((await dataset('Chưa có')).status, 409);

  await confirm(app, first);
  assert.deepEqual([status(app, first).confirmed, status(app, first).eligible], [true, true]);
  assert.deepEqual((await versions(first)).map((v) => [v.version, v.confirmed, v.recorded_by]), [[1, false, ID.doctor1], [2, false, ID.doctor1], [3, true, ID.doctor1]]);
  const set = ok(await dataset('Bộ 1'), 201);
  assert.deepEqual((await items(set.id)).map((i) => [i.image_id, i.label_version]), [[first, 3]]);
  const out = await download(set.id);
  assert.equal(out.files.length, 1);
  assert.deepEqual(out.labels[0].outline, [[0.2, 0.2], [0.6, 0.2], [0.6, 0.6]]);
  assert.deepEqual([out.labels[0].traits.granulation, out.labels[0].image_type, out.labels[0].confidence], ['high', 'follow_up', 'certain']);
  assert.equal(JSON.stringify(out.labels).includes('ghi chú'), false);
  assert.equal(await file(), original);
});

test('ảnh phụ không nhận nhãn; sửa trường khác không tạo phiên bản nhãn', async () => {
  const support = app.data().images.find((i) => i.captureSetId === image(app, first).captureSetId && i.id !== first);
  assert.deepEqual(codes(app, support.id), ['awaiting_label', 'supporting']);
  await assert.rejects(patch(app, support.id, FULL), /ảnh đại diện/);
  assert.equal((await versions(support.id)).length, 0);
  assert.equal(image(app, support.id).label, undefined);
  await app.clinical.updateImage(first, (im) => ({ ...im, filename: 'ten-moi.jpg' }));
  await app.clinical.shareImage(first, true);
  await patch(app, first, FULL);
  assert.equal(image(app, first).filename, 'ten-moi.jpg');
  assert.equal((await versions(first)).length, 3);
  assert.equal(status(app, first).eligible, true);
});

test('sửa thành Không đạt: bộ mới không lấy ảnh, bộ cũ giữ phiên bản đã đóng băng', async () => {
  const frozen = ok(await dataset('Bộ 2'), 201);
  await patch(app, first, { quality: 'fail', qualityReason: 'Mờ' });
  assert.deepEqual([status(app, first).confirmed, codes(app, first)], [false, ['quality_fail']]);
  assert.equal((await dataset('Không có ảnh')).status, 409);
  assert.deepEqual((await items(frozen.id)).map((i) => i.label_version), [3]);
  assert.equal((await download(frozen.id)).labels[0].confidence, 'certain');
  await patch(app, first, { quality: 'pass' });
  assert.deepEqual(codes(app, first), ['awaiting_label']);
  await confirm(app, first);
  assert.deepEqual((await versions(first)).map((v) => v.confirmed), [false, false, true, false, false, true]);
});

test('lỗi giữa chừng không để lại nửa nào; mất phản hồi rồi gửi lại không thêm phiên bản', async () => {
  const count = (await versions(first)).length;
  const before = image(app, first).label;
  // Nhãn ghi được nhưng cập nhật ảnh lỗi: cả hai cùng hủy.
  await db.query(`CREATE FUNCTION fail_marks() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'thử lỗi'; END $$;
    CREATE TRIGGER t_fail BEFORE UPDATE ON wound_image FOR EACH ROW EXECUTE FUNCTION fail_marks()`);
  try { await assert.rejects(patch(app, first, { note: 'khác' })); } finally { await db.query('DROP TRIGGER t_fail ON wound_image; DROP FUNCTION fail_marks'); }
  assert.equal((await versions(first)).length, count);
  await app.workspace.refresh();
  assert.deepEqual(image(app, first).label, before);

  // Máy chủ đã ghi nhưng ứng dụng không nhận được phản hồi, tải lại cũng lỗi.
  let down = false;
  app.intercept = async (url, init) => {
    if (down) throw new Error('đứt mạng');
    if (!url.endsWith('/marks')) return undefined;
    await fetch(url, init);
    down = true;
    throw new Error('đứt mạng');
  };
  await assert.rejects(patch(app, first, { note: 'khác' }), /Không kết nối/);
  app.intercept = undefined;
  await assert.rejects(patch(app, first, { note: 'khác' }), /người khác sửa/);
  await patch(app, first, { note: 'khác' });
  assert.equal((await versions(first)).length, count + 1);
  await confirm(app, first);
  await confirm(app, first);
  assert.equal((await versions(first)).length, count + 2);
});

test('hai máy cùng sửa: máy sau bị từ chối; bác sĩ khác không sửa được; API nhãn và màn hình thấy cùng bản', async () => {
  const second = await openApp(server, 'bacsi1');
  await patch(app, first, { note: 'máy một' });
  await assert.rejects(patch(second, first, { note: 'máy hai' }), /người khác sửa/);
  assert.equal(image(second, first).label.note, 'máy một');
  const row = app.workspace.state().records.flatMap((r) => r.images).find((i) => i.id === first);
  const body = { version: row.version, marks: row.marks };
  const strange = { token: await server.token('bacsi2'), body };
  assert.equal((await call('PATCH', `/images/${first}/marks`, strange)).status, 403);
  // Ứng dụng bản cũ đổi nhãn mà không gửi kèm phiên bản nhãn; hoặc gửi kèm nội dung khác.
  const changed = { ...row.marks, label: { ...row.marks.label, quality: 'fail' } };
  assert.equal((await call('PATCH', `/images/${first}/marks`, { token, body: { version: row.version, marks: changed } })).status, 400);
  assert.equal((await call('PATCH', `/images/${first}/marks`, { token, body: { ...body, annotation: { baseVersion: row.research.version, quality: 'pass' } } })).status, 400);
  const label = ok(await call('POST', `/images/${first}/annotations`, { token, body: { baseVersion: row.research.version, ...FULL, outline: [[0, 0], [1, 0], [1, 1]], outlineSource: 'manual', confirmed: true } }), 201);
  await app.workspace.refresh();
  assert.deepEqual([image(app, first).label.outline, image(app, first).label.confirmedBy, status(app, first).eligible], [label.outline, ID.doctor1, true]);
});

test('ảnh loại, vết quá khung, nhãn cũ thiếu bằng chứng xác nhận: không vào bộ, có lý do', async () => {
  const wound = woundOf(app);
  const save = async (frameFit) => {
    const { imageId } = await saveSet(app, wound);
    if (frameFit) await db.query(`UPDATE wound_image SET marks = marks || $2 WHERE id = $1`, [imageId, { frameFit }]);
    await app.workspace.refresh();
    await patch(app, imageId, FULL);
    await confirm(app, imageId);
    return imageId;
  };
  const beyond = await save('beyond');
  const excluded = await save();
  await db.query(`UPDATE wound_image SET marks = marks || '{"status":"excluded"}' WHERE id = $1`, [excluded]);
  // Nhãn lưu bằng bản trước: chỉ có trong marks.
  const legacy = (await saveSet(app, wound)).imageId;
  await db.query('ALTER TABLE image_label DISABLE TRIGGER t_append_only');
  await db.query('DELETE FROM image_label WHERE image_id = $1', [legacy]);
  await db.query('ALTER TABLE image_label ENABLE TRIGGER t_append_only');
  await db.query(`UPDATE wound_image SET marks = marks || jsonb_build_object('label', marks->'label' || $2::jsonb) WHERE id = $1`, [legacy, JSON.stringify({ ...FULL, confirmedAt: now(), confirmedBy: ID.doctor1 })]);
  await app.workspace.refresh();
  assert.deepEqual([codes(app, beyond), codes(app, excluded), codes(app, legacy)], [['frame_partial'], ['excluded'], ['awaiting_label', 'label_unsynced']]);
  assert.deepEqual([status(app, legacy).labeled, status(app, legacy).confirmed], ['confirmed', false]);
  assert.deepEqual((await items(ok(await dataset('Bộ 3'), 201).id)).map((i) => i.image_id), [first]);

  const { total, eligible, reasons } = ok(await call('GET', '/datasets/eligibility', { token }));
  console.log(`Ảnh mô phỏng: ${total}, đủ điều kiện: ${eligible}, theo lý do: ${JSON.stringify(reasons)}`);
  assert.deepEqual([eligible, reasons.frame_partial, reasons.excluded, reasons.label_unsynced], [1, 1, 1, 1]);
  assert.equal((await call('GET', '/datasets/eligibility', { token: await server.token('bacsi2') })).status, 403);

  // Bác sĩ bấm xác nhận lại nhãn cũ thì mới có phiên bản đã xác nhận.
  await confirm(app, legacy);
  assert.deepEqual([status(app, legacy).eligible, (await versions(legacy)).map((v) => v.confirmed)], [true, [true]]);
});

test('rút đồng ý trước và sau khi tạo bộ; mỗi bệnh nhân một mã trong bộ', async () => {
  const theirs = (await saveSet(other, woundOf(other))).imageId;
  await patch(other, theirs, FULL);
  await confirm(other, theirs);
  const both = ok(await dataset('Bộ 4'), 201);
  assert.equal(both.subjects, 2);
  const list = await items(both.id);
  const mine = list.filter((i) => i.image_id !== theirs);
  assert.equal(mine.length, 2);
  assert.equal(new Set(mine.map((i) => i.subject)).size, 1);
  assert.notEqual(list.find((i) => i.image_id === theirs).subject, mine[0].subject);

  await consent(other, false);
  await other.workspace.refresh();
  assert.deepEqual(codes(other, theirs), ['no_consent']);
  assert.equal((await download(both.id)).labels.length, 2);
  assert.equal((await items(ok(await dataset('Bộ 5'), 201).id)).some((i) => i.image_id === theirs), false);
  assert.equal((await call('POST', '/datasets', { token: await server.token('bacsi2'), body: { name: 'x' } })).status, 403);
});
