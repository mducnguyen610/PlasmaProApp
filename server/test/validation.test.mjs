/** Dữ liệu sai gửi thẳng tới API phải bị từ chối, không để lại dòng hay tệp nào. Quy tắc: src/lib/recordRules.ts và migration 010. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { ID } from '../db/seed.mjs';
import { capture, CATALOG_VERSION, criteriaContent, HEIGHT, imageMeta, jpeg, now, segment, STAMP, WIDTH } from './fixtures.mjs';
import { startServer } from './helper.mjs';

let server, storage, call, db, token;
const wound = ID.wound1;
before(async () => {
  storage = await mkdtemp(join(tmpdir(), 'plasma-kiem-'));
  process.env.STORAGE_DIR = storage;
  server = await startServer();
  ({ call, db } = server);
  token = await server.token('bacsi1');
});
after(async () => {
  await server?.stop();
  await rm(storage, { recursive: true, force: true });
});

const five = () => Array.from({ length: 5 }, (_, i) => jpeg(i));
const form = (meta, files, field = 'files') => {
  const body = new FormData();
  body.set('meta', JSON.stringify(meta));
  files.forEach((f, i) => body.append(field, new Blob([f]), `${i}.jpg`));
  return body;
};
const setMeta = (extra = {}, image = () => imageMeta()) => ({ id: randomUUID(), capturedAt: now(), representative: 1, images: Array.from({ length: 5 }, (_, i) => image(i)), ...extra });
const sendSet = (meta, files = five()) => call('POST', `/wounds/${wound}/capture-sets`, { token, form: form(meta, files) });
const framing = (extra) => (i) => imageMeta({ capture: capture({ framing: { mode: 'standard', whole: true, stamps: [STAMP], ...(typeof extra === 'function' ? extra(i) : extra) } }) });
const refused = async (res, pattern) => { const r = await res; assert.equal(r.status, 400, JSON.stringify(r.body)); if (pattern) assert.match(r.body.message, pattern); };

test('bộ ảnh sai bị từ chối: kích thước, ngày, ảnh trùng, chế độ chụp, số đo', async () => {
  const far = (at) => setMeta({ capturedAt: at });
  await refused(sendSet(setMeta(), Array(5).fill(jpeg(1))), /giống hệt nhau/);
  await refused(sendSet(setMeta({}, () => imageMeta({ width: 4000, height: 3000 }))), /khác tệp ảnh/);
  await refused(sendSet(setMeta({}, () => imageMeta({ capture: capture({ width: 50 }) }))), /thông số chụp khác ảnh/);
  await refused(sendSet(far('1990-01-01T00:00:00Z')), /quá xa trong quá khứ/);
  await refused(sendSet(far('2099-01-01T00:00:00Z')), /sau thời điểm hiện tại/);
  await refused(sendSet(setMeta({}, () => imageMeta({ capturedAt: '2099-01-01T00:00:00Z' }))), /sau thời điểm hiện tại/);
  await refused(sendSet(setMeta({}, () => imageMeta({ capture: undefined }))), /Thiếu thông số chụp/);
  await refused(sendSet(setMeta({}, framing({ mode: 'panorama' }))), /chế độ chụp/);
  await refused(sendSet(setMeta({}, framing({ stamps: [] }))));
  await refused(sendSet(setMeta({}, framing((i) => (i ? {} : { mode: 'sections', whole: false, stamps: [STAMP, [[0.1, 0.6], [0.3, 0.6], [0.3, 0.85], [0.1, 0.85]]] })))), /không đồng nhất/);
  await refused(sendSet(setMeta({}, () => imageMeta({ capture: capture({ framing: { mode: 'standard', whole: true, stamps: 'x' } }) }))));
  await refused(sendSet(setMeta({}, () => imageMeta({ marks: { areaCm2: -5 } }))), /Diện tích/);
  await refused(sendSet(setMeta({}, () => imageMeta({ marks: { frameFit: 'la' } }))), /Phạm vi/);
  // JPEG không có khung kích thước.
  const headless = (n) => Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xda, Buffer.from([1, 2])), Buffer.from([n, 0xff, 0xd9])]);
  await refused(sendSet(setMeta(), [0, 1, 2, 3, 4].map(headless)), /kích thước/);
  const { rows: [{ n }] } = await db.query('SELECT count(*)::int AS n FROM wound_image WHERE wound_id = $1 AND uploaded_at > now() - interval \'1 hour\' AND capture IS NOT NULL', [wound]);
  assert.equal(n, 0);
  assert.equal((await readdir(storage, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).length, 0);
});

test('ảnh ghi hướng xoay 90 độ nhận cả hai chiều rộng, cao; ảnh thường thì không', async () => {
  const exif = segment(0xe1, Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0', 'latin1'));
  const turned = () => setMeta({}, () => imageMeta({ width: HEIGHT, height: WIDTH, capture: capture({ width: HEIGHT, height: WIDTH }) }));
  await refused(sendSet(turned()), /khác tệp ảnh/);
  const res = await sendSet(turned(), Array.from({ length: 5 }, (_, i) => jpeg(i, { extra: [exif] })));
  assert.equal(res.status, 201, JSON.stringify(res.body));
});

test('ảnh bệnh nhân và đánh dấu trên ảnh cũng được kiểm', async () => {
  const patient = await server.token('bn001');
  const send = (meta) => call('POST', `/wounds/${wound}/photos`, { token: patient, form: form(meta, [jpeg(7)], 'file') });
  await refused(send({ width: 1, height: 1 }), /khác tệp ảnh/);
  await refused(send({ width: WIDTH, height: HEIGHT, capturedAt: '2099-01-01T00:00:00Z' }), /sau thời điểm/);
  const saved = await send({ width: WIDTH, height: HEIGHT });
  assert.equal(saved.status, 201, JSON.stringify(saved.body));
  const marks = (value) => call('PATCH', `/images/${saved.body.id}/marks`, { token, body: { version: saved.body.version, marks: value } });
  await refused(marks({ dims: { lengthCm: -1, widthCm: 1 } }));
  assert.equal((await marks({ dims: { lengthCm: 2, widthCm: 1 } })).status, 200);
});

test('phiếu sai bị từ chối ở cả lúc tạo và lúc sửa', async () => {
  const body = (extra = {}, content = {}) => ({ evaluatedAt: now(), formKind: 'criteria', catalogVersion: CATALOG_VERSION, areaCm2: 3, content: criteriaContent({ areaCm2: 3, ...content }), ...extra });
  const send = (b) => call('POST', `/wounds/${wound}/evaluations`, { token, body: b });
  await refused(send(body({ content: {} })), /chưa có nội dung/);
  await refused(send(body({ formKind: 'labels' })));
  await refused(send(body({ catalogVersion: '999' })), /danh mục/);
  await refused(send(body({ evaluatedAt: '2099-01-01T00:00:00Z' })), /sau thời điểm/);
  await refused(send(body({ areaCm2: 4 })), /Diện tích/);
  await refused(send(body({ trend: 'improving' })), /Tiến triển/);
  const dropped = body(); dropped.content.criteria.results.pop();
  await refused(send(dropped), /chưa nhập/);
  const twice = body(); twice.content.criteria.results.push(twice.content.criteria.results[0]);
  await refused(send(twice), /hai lần/);
  const strange = body(); strange.content.criteria.results.push({ ...strange.content.criteria.results[0], criterionId: 'la' });
  await refused(send(strange), /không thuộc danh mục/);
  await refused(send(body({}, { values: { 'exu-amount': { status: 'assessed', value: 'rất nhiều' } } })));
  await refused(send(body({}, { imageId: randomUUID() })), /khác ảnh/);

  const saved = await send(body());
  assert.equal(saved.status, 201, JSON.stringify(saved.body));
  const edit = (b) => call('PATCH', `/evaluations/${saved.body.id}`, { token, body: { revision: 1, ...b } });
  await refused(edit({ content: {} }));
  await refused(edit({ content: criteriaContent({ areaCm2: 9 }) }), /Diện tích/);
  assert.equal((await edit({ content: criteriaContent({ areaCm2: 9 }), areaCm2: 9 })).status, 200);
});

test('mã vị trí và nguyên nhân phải có trong danh mục', async () => {
  const add = (extra) => call('POST', `/patients/${ID.patient1}/wounds`, { token, body: { location: 'Gót', ...extra } });
  await refused(add({ locationCode: { region: 'foot' } }), /Vị trí/);
  await refused(add({ locationCode: { region: 'trunk', site: 'heel', side: 'left' } }), /Vị trí/);
  await refused(add({ cause: { group: 'venous' } }), /Nguyên nhân/);
  await refused(add({ cause: { group: 'burn', subtype: 'venous' } }), /Nguyên nhân/);
  assert.equal((await add({ locationCode: { region: 'lower_limb', site: 'heel', side: 'left' }, cause: { group: 'burn' } })).status, 201);
});

test('câu trả lời trước khi kê được kiểm khi lập phác đồ', async () => {
  const day = (n) => new Date(Date.now() + 7 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);
  const checks = { goal: 'both', bed_prep: 'cleaned', moisture: 'moist', limb_pulse: 'present', sensation: 'intact', caution: ['none'] };
  const plan = (value) => call('POST', '/plans', { token, body: { woundId: wound, startDate: day(0), endDate: day(10), sessionsPerDay: 1, durationSec: 180, reason: 'Bắt đầu', extra: { checks: value } } });
  await refused(plan({ ...checks, goal: 'la' }));
  await refused(plan({ ...checks, la: 'x' }), /không thuộc bộ câu hỏi/);
  await refused(plan({ goal: 'both' }));
  const saved = await plan(checks);
  assert.notEqual(saved.status, 400, JSON.stringify(saved.body));
});

test('ràng buộc trong cơ sở dữ liệu chặn cả đường ghi không qua API', async () => {
  const check = (sql, values) => assert.rejects(db.query(sql, values), (e) => e.code === '23514');
  const { rows: [image] } = await db.query('SELECT id FROM wound_image WHERE captured_at IS NOT NULL LIMIT 1');
  const { rows: [evaluation] } = await db.query('SELECT id FROM evaluation LIMIT 1');
  await db.query('ALTER TABLE wound_image DISABLE TRIGGER USER');
  try {
    await check(`UPDATE wound_image SET captured_at = '2099-01-01' WHERE id = $1`, [image.id]);
    await check(`UPDATE wound_image SET width = 30000 WHERE id = $1`, [image.id]);
  } finally { await db.query('ALTER TABLE wound_image ENABLE TRIGGER USER'); }
  await check(`UPDATE evaluation SET evaluated_at = '1990-01-01' WHERE id = $1`, [evaluation.id]);
  await check(`UPDATE evaluation SET area_cm2 = 200000 WHERE id = $1`, [evaluation.id]);
  const { rows } = await db.query(`SELECT conname FROM pg_constraint WHERE contype = 'c' AND NOT convalidated`);
  assert.deepEqual(rows, []);
});
