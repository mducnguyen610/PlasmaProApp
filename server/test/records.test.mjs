/** Kiểm thử API hồ sơ, vết thương, ảnh và phiếu trên PostgreSQL thật, với cơ sở dữ liệu và thư mục ảnh tạm. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { ID } from '../db/seed.mjs';
import { capture, CATALOG_VERSION, criteriaContent, HEIGHT, imageMeta as image, jpeg, segment, WIDTH } from './fixtures.mjs';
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
const files = async () => (await readdir(storage, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).length;
const form = (meta, list, field = 'files') => {
  const body = new FormData();
  body.set('meta', JSON.stringify(meta));
  list.forEach((data, i) => body.append(field, new Blob([data], { type: 'image/jpeg' }), `anh${i}.jpg`));
  return body;
};
const setMeta = (extra = {}) => ({ id: randomUUID(), capturedAt: AT, representative: 2, images: Array.from({ length: 5 }, () => image()), ...extra });
const newPatient = (extra = {}) => ({ name: 'Người Thử Nghiệm', birthDate: '1970-01-31', sex: 'female', phone: '0912345678', woundLocation: 'Gót chân trái', ...extra });
/** Nội dung phiếu khớp các cột gửi kèm. link: mã ảnh và bộ ảnh máy chủ sẽ ghi vào phiếu. */
const content = (areaCm2 = 3.5, link = {}, extra = {}) => criteriaContent({ areaCm2, ...link, instructions: 'Giữ khô', ...extra });
const evaluation = (extra = {}, link) => ({ content: content(3.5, link), evaluatedAt: AT, formKind: 'criteria', catalogVersion: CATALOG_VERSION, areaCm2: 3.5, ...extra });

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
  const link = { captureSetId: set.id, imageId: set.images[1].id };
  const body = evaluation({ id, captureSetId: set.id }, link);
  assert.equal((await create(evaluation({ captureSetId: set.id, imageId: set.images[0].id }))).status, 400);
  const saved = await create(body);
  assert.equal(saved.status, 201, JSON.stringify(saved.body));
  assert.deepEqual([saved.body.imageId, saved.body.revision, saved.body.areaCm2], [set.images[1].id, 1, 3.5]);
  assert.equal((await create(body)).body.id, id);
  assert.equal((await create(evaluation({ captureSetId: set.id }))).status, 409);

  const patient = await token('bn001');
  const seen = async () => (await call('GET', `/wounds/${ID.wound1}/evaluations`, { token: patient })).body;
  assert.equal((await seen()).some((e) => e.id === id), false);
  const edit = (revision) => call('PATCH', `/evaluations/${id}`, { token: t, body: { revision, content: content(3, link), areaCm2: 3, visibleToPatient: true } });
  assert.equal((await edit(1)).body.revision, 2);
  assert.equal((await edit(1)).status, 409);
  const mine = (await seen()).find((e) => e.id === id);
  assert.deepEqual([mine.instructions, 'content' in mine, 'doctorId' in mine], ['Giữ khô', false, false]);
  const history = await call('GET', `/evaluations/${id}/revisions`, { token: t });
  assert.equal(history.body.length, 1);
  assert.equal((await call('GET', `/evaluations/${id}/revisions`, { token: patient })).status, 403);
  assert.equal((await call('GET', `/wounds/${ID.wound2}/evaluations`, { token: patient })).status, 404);
});

// EXIF big-endian: hướng xoay 6, kèm chuỗi giả làm vị trí.
const exif = () => segment(0xe1, Buffer.concat([Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0', 'latin1'), Buffer.from('GPS-21.0278N')]));

test('ảnh được gỡ siêu dữ liệu, còn hướng xoay; tệp sót lại không chặn lần gửi sau', async () => {
  const t = await token('bacsi1');
  const wound = (await call('GET', `/patients/${ID.patient1}`, { token: t })).body.wounds[0].id;
  const meta = setMeta();
  const photos = meta.images.map((_, i) => Buffer.concat([jpeg(i, { extra: [exif(), segment(0xfe, Buffer.from('ghi chú'))] }), Buffer.from('GPS-sau-EOI')]));
  // Tệp sót lại từ một lần gửi bị ngắt giữa chừng.
  await mkdir(join(storage, ID.patient1), { recursive: true });
  await writeFile(join(storage, ID.patient1, `${meta.images[0].id}.jpg`), 'sót lại');
  const res = await call('POST', `/wounds/${wound}/capture-sets`, { token: t, form: form(meta, photos) });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const stored = Buffer.from(await (await server.raw(`/images/${meta.images[0].id}/file`, t)).arrayBuffer());
  assert.equal(stored.includes('GPS'), false);
  assert.equal(stored.includes(Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6])), true);
  assert.equal(stored.subarray(-2).equals(Buffer.from([0xff, 0xd9])), true);
  const broken = setMeta();
  assert.equal((await call('POST', `/wounds/${wound}/capture-sets`, { token: t, form: form(broken, broken.images.map(() => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9]))) })).status, 400);
});

test('sửa phiếu không gửi trường nào thì giữ trường đó; gửi lại sau khi lưu trữ vẫn nhận bản đã lưu', async () => {
  const t = await token('bacsi1');
  const patientId = ID.patient1;
  const woundId = (await call('GET', `/patients/${patientId}`, { token: t })).body.wounds[0].id;
  const meta = setMeta();
  const photos = () => meta.images.map((_, i) => jpeg(i));
  assert.equal((await call('POST', `/wounds/${woundId}/capture-sets`, { token: t, form: form(meta, photos()) })).status, 201);
  const body = evaluation({ id: randomUUID(), visibleToPatient: true, trend: 'improving', content: content(3.5, {}, { values: { 'course-progress': { status: 'assessed', value: 'improving' } } }) });
  const made = (await call('POST', `/wounds/${woundId}/evaluations`, { token: t, body })).body;
  const patched = (await call('PATCH', `/evaluations/${made.id}`, { token: t, body: { revision: made.revision, content: content(3.5, {}, { instructions: 'Mới', values: { 'course-progress': { status: 'assessed', value: 'improving' } } }) } })).body;
  assert.deepEqual([patched.areaCm2, patched.trend, patched.visibleToPatient], [3.5, 'improving', true]);
  const cleared = (await call('PATCH', `/evaluations/${made.id}`, { token: t, body: { revision: patched.revision, content: content(null), areaCm2: null, trend: 'insufficient' } })).body;
  assert.equal(cleared.areaCm2, null);

  assert.equal((await call('POST', `/patients/${patientId}/archive`, { token: t, body: { reason: 'Kết thúc' } })).status, 200);
  assert.equal((await call('POST', `/wounds/${woundId}/capture-sets`, { token: t, form: form(meta, photos()) })).status, 201);
  assert.equal((await call('POST', `/wounds/${woundId}/evaluations`, { token: t, body })).status, 201);
  const fresh = setMeta();
  assert.equal((await call('POST', `/wounds/${woundId}/capture-sets`, { token: t, form: form(fresh, fresh.images.map((_, i) => jpeg(i))) })).status, 403);
});

test('hồ sơ bác sĩ phụ trách: đủ vết, nguyên nhân, lịch sử; kết thúc và mở lại vết', async () => {
  const t = await token('bacsi1');
  const send = (method, path, body, tk = t) => call(method, path, { token: tk, body });
  const { id: patientId } = (await send('POST', '/patients', { identityMode: 'code_only', age: 61, demographicSex: 'male' })).body;
  const path = `/patients/${patientId}`;
  assert.equal((await send('POST', `${path}/demographics`, { age: 62, sex: 'male' })).body.demographics.length, 2);
  assert.equal((await send('POST', `${path}/demographics`, { age: 62, sex: 'male' }, await token('bacsi2'))).status, 403);
  const full = (await send('POST', '/patients', newPatient({ name: 'Hồ Sơ Đầy Đủ', phone: '0987654321' }))).body.id;
  assert.equal((await send('POST', `/patients/${full}/demographics`, { age: 62, sex: 'male' })).status, 400);

  const id = randomUUID();
  const input = { id, location: 'Gót chân phải', locationCode: { region: 'lower_limb', site: 'heel', side: 'right' }, cause: { group: 'pressure', subtype: 'pressure_shear' }, onsetDate: '2026-11' };
  const made = (await send('POST', `${path}/wounds`, input)).body;
  assert.deepEqual([made.onsetDate, made.causes.length, made.version], ['2026-11', 1, 1]);
  assert.equal((await send('POST', `${path}/wounds`, input)).body.causes.length, 1);
  assert.equal((await send('POST', `${path}/wounds`, { ...input, id: randomUUID(), onsetDate: '2099-01' })).status, 400);

  const cause = { version: 1, cause: { group: 'vascular', subtype: 'venous' } };
  const changed = (await send('POST', `/wounds/${id}/causes`, cause)).body;
  assert.deepEqual([changed.onsetDate, changed.causes.map((c) => c.group), changed.version], ['2026-11', ['pressure', 'vascular'], 2]);
  assert.equal((await send('POST', `/wounds/${id}/causes`, cause)).status, 409);
  const marked = (await send('PATCH', `/wounds/${id}`, { version: 2, revisit: true })).body;
  assert.ok(marked.revisitAt && marked.location === 'Gót chân phải');
  assert.equal((await send('PATCH', `/wounds/${id}`, { version: 3, revisit: false })).body.revisitAt, null);

  assert.equal((await send('POST', `/wounds/${id}/end`, { reason: 'Chuyển tuyến' }, await token('bacsi2'))).status, 403);
  const ended = (await send('POST', `/wounds/${id}/end`, { reason: 'Chuyển tuyến', note: 'Ghi chú' })).body;
  assert.equal(ended.wounds[0].status, 'closed');
  assert.equal((await send('POST', `/wounds/${id}/end`, { reason: 'Chuyển tuyến' })).status, 409);
  const reopened = (await send('POST', `/wounds/${id}/reopen`, { reason: 'Hoàn tác' })).body;
  assert.equal(reopened.wounds[0].status, 'active');
  assert.equal(reopened.tracking[1].undoOf, reopened.tracking[0].id);

  await send('POST', `${path}/archive`, { reason: 'Kết thúc' });
  const mine = (await send('GET', '/patients/mine')).body;
  assert.ok(mine.some((p) => p.id === patientId && p.archiveReason === 'Kết thúc' && p.wounds.length === 1));
  assert.ok(mine.every((p) => p.doctorId === ID.doctor1));
  assert.equal((await send('GET', '/patients/mine', undefined, await token('bn001'))).status, 403);
  const own = (await send('GET', `/patients/${ID.patient1}`, undefined, await token('bn001'))).body;
  assert.equal('tracking' in own, false);
});

test('ngày hẹn tái khám đi cùng dấu "Cần tái khám"', async () => {
  const t = await token('bacsi1');
  const send = (method, path, body, tk = t) => call(method, path, { token: tk, body });
  const { id: patientId } = (await send('POST', '/patients', { identityMode: 'code_only', age: 61, demographicSex: 'male' })).body;
  const made = (await send('POST', `/patients/${patientId}/wounds`, { location: 'Gót chân phải' })).body;
  assert.equal(made.revisitDate, null);
  let { version } = made;
  const patch = async (body, status = 200) => {
    const res = await send('PATCH', `/wounds/${made.id}`, { version, ...body });
    assert.equal(res.status, status, JSON.stringify(res.body));
    if (status === 200) version = res.body.version;
    return res.body;
  };
  const day = (n) => new Date(Date.now() + 7 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);

  const set = await patch({ revisit: true, revisitDate: day(7) });
  assert.ok(set.revisitAt);
  assert.equal(set.revisitDate, day(7));
  for (const path of ['/patients/mine', '/patients/mine?view=summary']) {
    const wound = (await send('GET', path)).body.find((p) => p.id === patientId).wounds[0];
    assert.deepEqual([wound.revisitDate, Date.parse(wound.revisitAt)], [day(7), Date.parse(set.revisitAt)], path);
  }
  assert.equal((await send('GET', `/patients/${patientId}/record`)).body.wounds[0].revisitDate, day(7));

  const moved = await patch({ location: 'Gót chân trái' });
  assert.deepEqual([moved.revisitDate, moved.revisitAt], [day(7), set.revisitAt], 'sửa phần khác không đụng tới ngày hẹn');
  // Ứng dụng cũ không gửi revisitDate.
  const old = await patch({ revisit: true });
  assert.ok(old.revisitAt);
  assert.equal(old.revisitDate, null, 'đặt lại dấu không kèm ngày thì bỏ ngày cũ');
  assert.equal((await patch({ revisit: true, revisitDate: day(0) })).revisitDate, day(0), 'hẹn hôm nay được');
  const off = await patch({ revisit: false });
  assert.deepEqual([off.revisitAt, off.revisitDate], [null, null]);

  await patch({ revisit: true, revisitDate: day(-1) }, 400);
  await patch({ revisitDate: day(7) }, 400);
  await patch({ revisit: false, revisitDate: day(7) }, 400);
  for (const revisitDate of ['2099-02-30', '2099-1-5', '2099-01-05T00:00:00Z', 20990105]) await patch({ revisit: true, revisitDate }, 400);
  assert.equal((await send('PATCH', `/wounds/${made.id}`, { version, revisit: true, revisitDate: day(7) }, await token('bacsi2'))).status, 403);
  await assert.rejects(server.db.query('UPDATE wound SET revisit_date = $2 WHERE id = $1', [made.id, day(7)]), { constraint: 'wound_revisit_date_check' });
});
