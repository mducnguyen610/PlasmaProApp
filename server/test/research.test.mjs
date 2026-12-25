/** Đồng ý nghiên cứu, nhãn, bộ dữ liệu. Gồm phần máy chủ của ca DB-08: rút đồng ý sau một lần xuất. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import JSZip from 'jszip';
import { ID } from '../db/seed.mjs';
import { startServer } from './helper.mjs';

let server, storage, call, doctor, other, patient, admin;
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const segment = (marker, body) => Buffer.concat([Buffer.from([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff]), body]);
const jpeg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xe0, Buffer.from('JFIF\0')), segment(0xda, Buffer.from([1, 2])), Buffer.from([n, 1, 3, 0xff, 0xd9])]);
const level = (l) => ({ level: l, note: 'ghi chú riêng' });
const label = (extra = {}) => ({
  baseVersion: 0, imageType: 'follow_up', outline: [[0.1, 0.1], [0.5, 0.1], [0.5, 0.5]], outlineSource: 'manual', note: 'Bệnh nhân mô phỏng A',
  traits: { granulation: level('high'), necrosis: level('none'), exudate: level('low'), periwound: level('low'), infection: level('none') },
  confidence: 'certain', quality: 'pass', confirmed: true, ...extra,
});
async function addSet(token, patientId) {
  const wound = ok(await call('GET', `/patients/${patientId}`, { token })).wounds[0].id;
  const meta = { id: randomUUID(), capturedAt: '2026-12-20T02:00:00Z', representative: 1, images: Array.from({ length: 5 }, () => ({ id: randomUUID(), width: 30, height: 40 })) };
  const form = new FormData();
  form.set('meta', JSON.stringify(meta));
  meta.images.forEach((_, i) => form.append('files', new Blob([jpeg(i)]), `${i}.jpg`));
  ok(await call('POST', `/wounds/${wound}/capture-sets`, { token, form }), 201);
  return meta.images.map((i) => i.id);
}
async function download(id, token) {
  const res = await server.raw(`/datasets/${id}/export`, token);
  assert.equal(res.status, 200);
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  return { zip, labels: JSON.parse(await zip.file('labels.json').async('string')) };
}

before(async () => {
  storage = await mkdtemp(join(tmpdir(), 'plasma-nc-'));
  process.env.STORAGE_DIR = storage;
  server = await startServer();
  ({ call } = server);
  [doctor, other, patient, admin] = await Promise.all(['bacsi1', 'bacsi2', 'bn001', 'quantri'].map(server.token));
});
after(async () => {
  await server?.stop();
  await rm(storage, { recursive: true, force: true });
});

test('đồng ý: giữ lịch sử từng lần đổi, bác sĩ ghi phải có mã phiếu', async () => {
  const path = `/patients/${ID.patient1}/consents`;
  const send = (token, body, p = path) => call('POST', p, { token, body });
  ok(await send(patient, { granted: false }), 201);
  ok(await send(patient, { granted: false }), 201);
  ok(await send(patient, { granted: true }), 201);
  assert.deepEqual(ok(await call('GET', path, { token: doctor })).map((c) => c.granted), [true, false, true]);
  assert.equal((await send(doctor, { granted: true })).status, 400);
  assert.equal((await send(other, { granted: false })).status, 403);
  assert.equal((await send(patient, { granted: true }, `/patients/${ID.patient2}/consents`)).status, 404);
  assert.equal((await send(admin, { granted: false })).status, 403);
  assert.equal((await call('GET', path, { token: admin })).status, 403);
});

test('nhãn: mỗi lần sửa là phiên bản mới, thiếu phần thì không xác nhận được', async () => {
  const [main, supporting] = await addSet(doctor, ID.patient1);
  const send = (id, body, token = doctor) => call('POST', `/images/${id}/annotations`, { token, body });
  assert.equal((await send(supporting, label())).status, 409);
  assert.equal((await send(main, label({ traits: { granulation: level('low') } }))).status, 400);
  assert.equal((await send(main, label({ outline: [[2, 0], [0, 0], [0, 1]] }))).status, 400);
  assert.equal((await send(main, label(), other)).status, 403);
  assert.equal(ok(await send(main, label({ confirmed: false })), 201).version, 1);
  const [a, b] = await Promise.all([send(main, label({ baseVersion: 1 })), send(main, label({ baseVersion: 1 }))]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  assert.deepEqual(ok(await call('GET', `/images/${main}/annotations`, { token: doctor })).map((l) => [l.version, l.confirmed]), [[2, true], [1, false]]);
});

test('xuất bộ dữ liệu: đúng ảnh, không có thông tin nhận dạng, rút đồng ý thì lần sau bỏ ảnh', async () => {
  assert.equal((await call('POST', '/datasets', { token: doctor, body: { name: 'Bộ 1' } })).status, 403);
  await server.db.query('UPDATE account SET research_access = true WHERE id = ANY ($1)', [[ID.doctor1, ID.admin]]);
  assert.equal((await call('POST', '/datasets', { token: admin, body: { name: 'Bộ 1' } })).status, 403);

  // Hồ sơ thứ hai có nhãn nhưng chưa đồng ý: chỉ vào bộ sau khi bác sĩ ghi phiếu giấy.
  const [second] = await addSet(other, ID.patient2);
  ok(await call('POST', `/images/${second}/annotations`, { token: other, body: label() }), 201);
  const create = async (name) => ok(await call('POST', '/datasets', { token: doctor, body: { name } }), 201);
  assert.equal((await create('Bộ 1')).images, 1);
  ok(await call('POST', `/patients/${ID.patient2}/consents`, { token: other, body: { granted: true, formCode: 'PDY-01' } }), 201);
  const set = await create('Bộ 2');
  assert.deepEqual([set.images, set.subjects], [2, 2]);

  const first = await download(set.id, doctor);
  assert.equal(first.labels.length, 2);
  assert.equal(Object.keys(first.zip.files).filter((f) => f.endsWith('.jpg')).length, 2);
  const text = JSON.stringify(first.labels);
  for (const secret of ['mô phỏng', 'ghi chú', 'BN00', ID.patient1, second, '2026-12']) assert.equal(text.includes(secret), false, secret);
  assert.ok(first.labels.every((l) => l.traits.granulation === 'high' && l.day >= 0));

  ok(await call('POST', `/patients/${ID.patient1}/consents`, { token: patient, body: { granted: false } }), 201);
  const later = await download(set.id, doctor);
  assert.equal(later.labels.length, 1);
  // Mã người bệnh và số thứ tự giữ nguyên giữa hai lần xuất.
  assert.deepEqual(first.labels.find((l) => l.seq === later.labels[0].seq), later.labels[0]);
  const { rows } = await server.db.query('SELECT cardinality(items) AS n, dropped FROM dataset_export WHERE dataset_id = $1 ORDER BY exported_at', [set.id]);
  assert.deepEqual(rows, [{ n: 2, dropped: 0 }, { n: 1, dropped: 1 }]);
  assert.equal((await create('Bộ 3')).images, 1);
});
