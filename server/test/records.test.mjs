/** Kiểm thử API hồ sơ, vết thương, ảnh và phiếu trên PostgreSQL thật, với cơ sở dữ liệu và thư mục ảnh tạm. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { ID } from '../db/seed.mjs';
import { startServer } from './helper.mjs';

let server, storage, call, token;
before(async () => {
  storage = await mkdtemp(join(tmpdir(), 'plasma-anh-'));
  process.env.STORAGE_DIR = storage;
  server = await startServer();
  ({ call, token } = server);
});
after(async () => {
  await server?.stop();
  await rm(storage, { recursive: true, force: true });
});

const AT = '2026-12-20T02:00:00Z';
const jpeg = (n = 0) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, 1, 2, 3]);
const files = async () => (await readdir(storage, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).length;
const image = () => ({ id: randomUUID(), width: 30, height: 40 });
const form = (meta, list, field = 'files') => {
  const body = new FormData();
  body.set('meta', JSON.stringify(meta));
  list.forEach((data, i) => body.append(field, new Blob([data], { type: 'image/jpeg' }), `anh${i}.jpg`));
  return body;
};
const setMeta = (extra = {}) => ({ id: randomUUID(), capturedAt: AT, representative: 2, images: Array.from({ length: 5 }, image), ...extra });
const newPatient = (extra = {}) => ({ name: 'Người Thử Nghiệm', birthDate: '1970-01-31', sex: 'female', phone: '0912345678', woundLocation: 'Gót chân trái', ...extra });
const evaluation = (extra = {}) => ({ content: { instructions: 'Giữ khô' }, evaluatedAt: AT, formKind: 'criteria', catalogVersion: '1', areaCm2: 3.5, ...extra });

test('tạo hồ sơ: gửi lại không tạo trùng, trùng người thì báo, mã tự tăng', async () => {
  const t = await token('bacsi1');
  const id = randomUUID();
  const create = (body) => call('POST', '/patients', { token: t, body });
  const first = await create(newPatient({ id }));
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.deepEqual([first.body.code, first.body.wounds[0].code, first.body.canEdit], ['BN004', 'VT01', true]);
  const [again, other] = await Promise.all([create(newPatient({ id })), create(newPatient({ id }))]);
  assert.deepEqual([again.body.code, other.body.code], ['BN004', 'BN004']);
  const duplicate = await create(newPatient({ name: '  người   thử nghiệm ', phone: '091 234 5678' }));
  assert.deepEqual([duplicate.status, duplicate.body.code, duplicate.body.patientId], [409, 'duplicate_patient', id]);
  const samePhone = newPatient({ name: 'Người Khác' });
  assert.equal((await create(samePhone)).body.code, 'duplicate_phone');
  assert.equal((await create({ ...samePhone, allowPhoneDuplicate: true })).status, 201);
  assert.equal((await create(newPatient({ birthDate: '1970-02-30' }))).status, 400);
  assert.equal((await create(newPatient({ phone: '123' }))).status, 400);
  assert.equal((await create({ identityMode: 'code_only', age: 60, name: 'X' })).status, 400);
  assert.equal((await create({ identityMode: 'code_only', age: 60 })).status, 201);
});

test('sửa hồ sơ cần đúng version và đúng bác sĩ; lưu trữ thì chỉ xem', async () => {
  const t = await token('bacsi1');
  const path = `/patients/${ID.patient1}`;
  const { version } = (await call('GET', path, { token: t })).body;
  const update = (token, v) => call('PATCH', path, { token, body: { version: v, name: 'Bệnh nhân mô phỏng A sửa' } });
  assert.equal((await update(await token('bacsi2'), version)).status, 403);
  assert.equal((await update(t, version)).status, 200);
  assert.equal((await update(t, version)).status, 409);

  const archive = (action) => call('POST', `${path}/${action}`, { token: t, body: { reason: 'Kết thúc theo dõi' } });
  assert.equal((await archive('archive')).status, 200);
  assert.equal((await call('POST', `${path}/wounds`, { token: t, body: { location: 'Tay' } })).status, 403);
  assert.equal((await archive('archive')).status, 409);
  assert.equal((await archive('restore')).status, 200);
  assert.equal((await call('POST', `${path}/wounds`, { token: t, body: { location: 'Tay' } })).body.code, 'VT02');
});

test('bộ 5 ảnh: lưu một lần, gửi lại không tạo thêm, lỗi thì không để lại tệp', async () => {
  const t = await token('bacsi1');
  const send = (meta, list, wound = ID.wound3, tk = t) => call('POST', `/wounds/${wound}/capture-sets`, { token: tk, form: form(meta, list) });
  const five = Array.from({ length: 5 }, (_, i) => jpeg(i));
  const meta = setMeta({ visitId: randomUUID() });
  const saved = await send(meta, five);
  assert.equal(saved.status, 201, JSON.stringify(saved.body));
  assert.deepEqual(saved.body.images.map((i) => i.setSeq), [1, 2, 3, 4, 5]);
  assert.equal(saved.body.representativeImageId, meta.images[1].id);
  assert.equal((await send(meta, five)).body.id, meta.id);
  assert.equal(await files(), 5);

  assert.equal((await send(setMeta(), five.slice(0, 4))).status, 400);
  assert.equal((await send(setMeta(), [...five.slice(0, 4), Buffer.from('<html>')])).status, 400);
  // Ảnh cuối trùng mã với ảnh đã có: cả bộ bị từ chối và 4 tệp vừa ghi bị xóa.
  const clash = setMeta();
  clash.images[4].id = meta.images[0].id;
  assert.equal((await send(clash, five)).status, 409);
  assert.equal((await send(setMeta(), five, ID.wound3, await token('bacsi2'))).status, 403);
  assert.equal(await files(), 5);

  const download = await server.raw(`/images/${meta.images[0].id}/file`, t);
  assert.equal(download.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), five[0]);
});

test('bệnh nhân gửi ảnh của mình, chỉ xem ảnh bác sĩ đã duyệt', async () => {
  const patient = await token('bn001');
  const doctor = await token('bacsi1');
  const send = (wound, meta) => call('POST', `/wounds/${wound}/photos`, { token: patient, form: form(meta, [jpeg(9)], 'file') });
  const meta = image();
  assert.equal((await send(ID.wound1, meta)).status, 201);
  assert.equal((await send(ID.wound1, meta)).body.id, meta.id);
  assert.equal((await send(ID.wound2, image())).status, 404);

  const list = async () => (await call('GET', `/wounds/${ID.wound1}/images`, { token: patient })).body.map((i) => i.id);
  assert.deepEqual(await list(), []);
  assert.equal((await server.raw(`/images/${meta.id}/file`, patient)).status, 404);
  const share = (tk, shared) => call('PATCH', `/images/${meta.id}/share`, { token: tk, body: { shared } });
  assert.equal((await share(patient, true)).status, 403);
  assert.equal((await share(doctor, true)).status, 200);
  assert.deepEqual(await list(), [meta.id]);
  assert.equal((await server.raw(`/images/${meta.id}/file`, patient)).status, 200);
  assert.equal((await server.raw(`/images/${meta.id}/file`, await token('quantri'))).status, 403);
  await share(doctor, false);
  assert.deepEqual(await list(), []);
});

test('phiếu đánh giá: một phiếu mỗi bộ, sửa theo revision, bệnh nhân chỉ thấy phiếu đã công bố', async () => {
  const t = await token('bacsi1');
  const set = setMeta();
  await call('POST', `/wounds/${ID.wound1}/capture-sets`, { token: t, form: form(set, Array.from({ length: 5 }, (_, i) => jpeg(i))) });
  const create = (body) => call('POST', `/wounds/${ID.wound1}/evaluations`, { token: t, body });
  const id = randomUUID();
  const body = evaluation({ id, captureSetId: set.id });
  assert.equal((await create(evaluation({ captureSetId: set.id, imageId: set.images[0].id }))).status, 400);
  const saved = await create(body);
  assert.equal(saved.status, 201, JSON.stringify(saved.body));
  assert.deepEqual([saved.body.imageId, saved.body.revision, saved.body.areaCm2], [set.images[1].id, 1, 3.5]);
  assert.equal((await create(body)).body.id, id);
  assert.equal((await create(evaluation({ captureSetId: set.id }))).status, 409);

  const patient = await token('bn001');
  const seen = async () => (await call('GET', `/wounds/${ID.wound1}/evaluations`, { token: patient })).body;
  assert.equal((await seen()).some((e) => e.id === id), false);
  const edit = (revision) => call('PATCH', `/evaluations/${id}`, { token: t, body: { revision, content: { instructions: 'Giữ khô' }, areaCm2: 3, visibleToPatient: true } });
  assert.equal((await edit(1)).body.revision, 2);
  assert.equal((await edit(1)).status, 409);
  const mine = (await seen()).find((e) => e.id === id);
  assert.deepEqual([mine.instructions, 'content' in mine, 'doctorId' in mine], ['Giữ khô', false, false]);
  const history = await call('GET', `/evaluations/${id}/revisions`, { token: t });
  assert.equal(history.body.length, 1);
  assert.equal((await call('GET', `/evaluations/${id}/revisions`, { token: patient })).status, 403);
  assert.equal((await call('GET', `/wounds/${ID.wound2}/evaluations`, { token: patient })).status, 404);
});
