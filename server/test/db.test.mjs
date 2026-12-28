/** Chạy trên PostgreSQL thật. Tạo một cơ sở dữ liệu tạm rồi xóa, không đụng dữ liệu đang có. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { databaseUrl } from '../db/config.mjs';
import { migrate } from '../db/migrate.mjs';
import { ID, imageRow, insert, insertCaptureSet, seed } from '../db/seed.mjs';

process.env.DEMO_PASSWORD = randomUUID();
const name = `plasma_test_${randomUUID().replaceAll('-', '')}`;
const url = Object.assign(new URL(databaseUrl), { pathname: `/${name}` }).href;
const AT = '2026-12-20T02:00:00Z';
let admin, db;

before(async () => {
  admin = new pg.Client({ connectionString: databaseUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  assert.equal((await migrate(url)).length, 18);
  assert.equal(await seed(url), true);
  db = new pg.Client({ connectionString: url });
  await db.connect();
});
after(async () => {
  await db?.end();
  await admin?.query(`DROP DATABASE IF EXISTS ${name}`);
  await admin?.end();
});

/** Chạy trong giao dịch rồi hoàn tác, để các kiểm thử không ảnh hưởng nhau. */
const rolledBack = (title, fn) => test(title, async () => {
  await db.query('BEGIN');
  try { await fn(); } finally { await db.query('ROLLBACK'); }
});
/** Kiểm cả ràng buộc hoãn tới lúc COMMIT. */
const settle = () => db.query('SET CONSTRAINTS ALL IMMEDIATE');
const rejects = async (p, code, constraint) => {
  await db.query('SAVEPOINT s');
  await assert.rejects(async () => { await p(); await settle(); }, (e) => {
    assert.equal(e.code, code, e.message);
    if (constraint) assert.match(e.constraint ?? e.message, constraint);
    return true;
  });
  await db.query('ROLLBACK TO s');
};
const FK = '23503', UNIQUE = '23505', CHECK = '23514', NOT_NULL = '23502', RESTRICT = '23001';
const uuids = (n) => Array.from({ length: n }, () => randomUUID());
const set3 = (extra = {}) => ({ id: randomUUID(), imageIds: uuids(5), patientId: ID.patient3, woundId: ID.wound3, doctorId: ID.doctor1, at: AT, ...extra });
const evaluation = (extra) => ({
  patient_id: ID.patient3, wound_id: ID.wound3, doctor_id: ID.doctor1, updated_by: ID.doctor1, evaluated_at: AT,
  form_kind: 'criteria', catalog_version: '1', content: {}, ...extra,
});

rolledBack('giờ kết thúc phác đồ: điền lại từ nhật ký, đã ghi thì không sửa được', async () => {
  const key = randomUUID(), [v1, v2, open] = uuids(3);
  const add = (id, plan_key, version, status, superseded_by = null) => insert(db, 'treatment_plan', { id, plan_key, version, patient_id: ID.patient3, wound_id: ID.wound3, status,
    start_date: '2026-12-01', end_date: '2026-12-31', effective_from: '2026-12-01', dose_level: 2, treatment_mode: 'cold', duration_sec: 180, reason: 'x', created_by: ID.doctor1, superseded_by });
  await add(v1, key, 1, 'ended', v2);
  await add(v2, key, 2, 'ended');
  await add(open, randomUUID(), 1, 'active');
  // Bác sĩ bấm kết thúc ở phiên bản cũ: giờ vẫn thuộc cả phác đồ.
  await db.query("INSERT INTO audit_log (at, actor_id, action, patient_id, target_type, target_id) VALUES ($1, $2, 'plan_end', $3, 'treatment_plan', $4)", [AT, ID.doctor1, ID.patient3, v1]);
  const sql = await readFile(new URL('../db/migrations/015_gio_ket_thuc_phac_do.sql', import.meta.url), 'utf8');
  await db.query(sql.slice(sql.indexOf('UPDATE treatment_plan t')));
  const at = async (id) => (await db.query('SELECT ended_at FROM treatment_plan WHERE id = $1', [id])).rows[0].ended_at?.toISOString() ?? null;
  assert.deepEqual([await at(v1), await at(v2), await at(open)], [null, new Date(AT).toISOString(), null]);
  await rejects(() => db.query('UPDATE treatment_plan SET ended_at = now() WHERE id = $1', [v2]), CHECK, /không sửa được/);
  await rejects(() => db.query('UPDATE treatment_plan SET ended_at = now() WHERE id = $1', [open]), CHECK, /ended_at_check/);
});

test('chạy lại migration và seed không đổi gì', async () => {
  assert.deepEqual(await migrate(url), []);
  assert.equal(await seed(url), false);
});

test('migration đã chạy mà bị sửa thì dừng', async () => {
  const { rows: [r] } = await db.query("SELECT sha256 FROM schema_migration WHERE name LIKE '001%'");
  await db.query("UPDATE schema_migration SET sha256 = 'khac' WHERE name LIKE '001%'");
  await assert.rejects(migrate(url), /bị sửa/);
  await db.query("UPDATE schema_migration SET sha256 = $1 WHERE name LIKE '001%'", [r.sha256]);
});

test('không nạp dữ liệu mô phỏng ở máy chủ thật', async () => {
  const old = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try { await assert.rejects(seed(url), /máy chủ thật/); } finally { if (old === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = old; }
});

rolledBack('mã hồ sơ tăng dần và không bị cắt khi quá 999', async () => {
  assert.deepEqual((await db.query('SELECT code FROM patient ORDER BY code')).rows.map((r) => r.code), ['BN001', 'BN002', 'BN003']);
  await db.query("SELECT setval('patient_code_seq', 1233)");
  assert.equal((await db.query('SELECT next_patient_code() AS c')).rows[0].c, 'BN1234');
});

rolledBack('tài khoản: tên đăng nhập, mật khẩu, liên kết hồ sơ', async () => {
  const doctor = { role: 'doctor', name: 'X' };
  await rejects(() => insert(db, 'account', { ...doctor, username: 'bacsi1' }), UNIQUE);
  await rejects(() => insert(db, 'account', { ...doctor, username: 'BacSi9' }), CHECK);
  await rejects(() => insert(db, 'account', { ...doctor, username: 'x', password_hash: 'mat-khau-tho' }), CHECK);
  await rejects(() => insert(db, 'account', { ...doctor, username: 'x', patient_id: ID.patient3 }), CHECK);
  await rejects(() => insert(db, 'account', { role: 'patient', name: 'X', username: 'x' }), CHECK);
  await insert(db, 'account', { ...doctor, username: 'x', password_hash: '$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA' });
});

rolledBack('hồ sơ: người phụ trách phải là bác sĩ, hồ sơ theo mã không nhận thông tin nhận dạng', async () => {
  await rejects(() => insert(db, 'patient', { name: 'X', doctor_id: ID.admin }), FK);
  await rejects(() => insert(db, 'patient', { identity_mode: 'code_only', phone: '09', doctor_id: ID.doctor1 }), CHECK);
  await rejects(() => insert(db, 'patient', { doctor_id: ID.doctor1 }), CHECK);
});

rolledBack('đồng ý nghiên cứu: dòng mới nhất có hiệu lực, chưa ghi là không đồng ý', async () => {
  const granted = async (id) => (await db.query('SELECT granted FROM patient_consent_current WHERE patient_id = $1', [id])).rows[0].granted;
  assert.equal(await granted(ID.patient1), true);
  assert.equal(await granted(ID.patient2), false);
  await insert(db, 'research_consent', { patient_id: ID.patient1, granted: false, method: 'in_app', recorded_by: ID.patientUser1, effective_at: AT });
  assert.equal(await granted(ID.patient1), false);
});

rolledBack('version tăng khi sửa, người sửa sau với version cũ không ghi đè', async () => {
  const update = () => db.query("UPDATE wound SET location = 'Khác' WHERE id = $1 AND version = 1", [ID.wound1]);
  assert.equal((await update()).rowCount, 1);
  assert.equal((await update()).rowCount, 0);
  assert.equal((await db.query('SELECT version FROM wound WHERE id = $1', [ID.wound1])).rows[0].version, 2);
});

rolledBack('bảng lịch sử không sửa, không xóa được', async () => {
  await insert(db, 'audit_log', { action: 'thu' });
  for (const t of ['audit_log', 'research_consent', 'patient_demographic', 'wound_cause', 'tracking_event', 'ai_result', 'image_label', 'tissue_label', 'measurement', 'evaluation_revision', 'device_event']) {
    await rejects(() => db.query(`DELETE FROM ${t}`), RESTRICT);
    await rejects(() => db.query(`TRUNCATE ${t} CASCADE`), RESTRICT);
  }
  await rejects(() => db.query("UPDATE audit_log SET action = 'x'"), RESTRICT);
  await rejects(() => db.query('UPDATE ai_result SET area_cm2 = 1'), RESTRICT);
});

rolledBack('bộ ảnh hợp lệ lưu được; thiếu ảnh đại diện hoặc quá 5 ảnh thì không', async () => {
  const good = set3();
  await insertCaptureSet(db, good);
  await settle();
  await db.query('SET CONSTRAINTS ALL DEFERRED');
  await rejects(() => insertCaptureSet(db, set3({ imageIds: uuids(6) })), CHECK);
  const base = { patient_id: ID.patient3, wound_id: ID.wound3, doctor_id: ID.doctor1, captured_at: AT };
  await rejects(() => insert(db, 'capture_set', base), NOT_NULL);
  await rejects(() => insert(db, 'capture_set', { ...base, representative_image_id: randomUUID() }), FK);
  await rejects(() => insert(db, 'capture_set', { ...base, representative_image_id: good.imageIds[0] }), FK);
});

rolledBack('ảnh, bộ ảnh, lượt khám không gắn chéo bệnh nhân', async () => {
  await rejects(() => insertCaptureSet(db, set3({ patientId: ID.patient2 })), FK);
  await rejects(() => insertCaptureSet(db, set3({ visitId: ID.visit1 })), FK);
  await rejects(() => insert(db, 'wound_image', imageRow(randomUUID(), { patient_id: ID.patient2, wound_id: ID.wound1, uploaded_by: ID.doctor1 })), FK);
  const four = set3({ imageIds: uuids(4) });
  await insertCaptureSet(db, four);
  await rejects(() => insert(db, 'wound_image', imageRow(randomUUID(), { patient_id: ID.patient1, wound_id: ID.wound1, capture_set_id: four.id, set_seq: 5, uploaded_by: ID.doctor1 })), FK);
});

rolledBack('gửi lại cùng một ảnh không tạo bản ghi thứ hai, tệp gốc không thay được', async () => {
  const row = imageRow(ID.homePhoto, { patient_id: ID.patient1, wound_id: ID.wound1, source: 'patient', uploaded_by: ID.patientUser1 });
  await rejects(() => insert(db, 'wound_image', row), UNIQUE);
  await rejects(() => db.query("UPDATE wound_image SET storage_key = 'khac.jpg' WHERE id = $1", [ID.homePhoto]), RESTRICT);
});

rolledBack('nhãn chỉ xác nhận khi đủ phần bắt buộc và ảnh đạt chất lượng', async () => {
  const label = {
    image_id: ID.homePhoto, version: 1, image_type: 'follow_up', outline: [[0, 0], [1, 0], [1, 1]], confidence: 'certain', quality: 'pass',
    confirmed: true, recorded_by: ID.doctor1, recorded_at: AT,
  };
  for (const bad of [{ outline: null }, { outline: [[0, 0], [1, 1]] }, { confidence: null }, { quality: null }, { quality: 'fail' }, { image_type: null }]) {
    await rejects(() => insert(db, 'image_label', { ...label, ...bad }), CHECK);
  }
  await insert(db, 'image_label', label);
  await rejects(() => insert(db, 'image_label', label), UNIQUE);
});

rolledBack('số đo phải có phương pháp, diện tích không âm', async () => {
  const m = { image_id: ID.homePhoto, kind: 'reference', area_cm2: 1, method: 'Thước', measured_by: ID.doctor1, measured_at: AT };
  await rejects(() => insert(db, 'measurement', { ...m, method: null }), CHECK);
  await rejects(() => insert(db, 'measurement', { ...m, area_cm2: -1 }), CHECK);
  await rejects(() => insert(db, 'measurement', { ...m, area_cm2: null }), CHECK);
  await rejects(() => insert(db, 'measurement', { ...m, kind: 'stamp' }), CHECK);
  await insert(db, 'measurement', { ...m, area_cm2: null, verification: 'no_result' });
});

rolledBack('chép số đo từ marks: bỏ giá trị hỏng của dữ liệu cũ, chạy lại không thêm dòng', async () => {
  const copy = async (marks, capture = null) => {
    await db.query('UPDATE wound_image SET marks = $2, capture = $3 WHERE id = $1', [ID.homePhoto, JSON.stringify(marks), JSON.stringify(capture)]);
    await db.query('SELECT record_image_results($1, $2, now())', [ID.homePhoto, ID.doctor1]);
    const count = (t) => db.query(`SELECT count(*)::int AS n FROM ${t} WHERE image_id = $1`, [ID.homePhoto]).then((r) => r.rows[0].n);
    return [await count('measurement'), await count('tissue_label'), await count('ai_result')];
  };
  const junk = { verification: 'x', dims: { lengthCm: '3', widthCm: 0 }, independentArea: { areaCm2: -1 }, stampReview: { accepted: 'true', areaCm2: 1 }, tissue: { regions: {} } };
  assert.deepEqual(await copy(junk, { wound: 5 }), [0, 0, 0]);
  assert.deepEqual(await copy([]), [0, 0, 0]);
  const good = [{ dims: { lengthCm: 2, widthCm: null }, independentArea: { areaCm2: 3.00001, method: 'Thước' }, tissue: { version: 4, regions: [{ id: 'R1' }] } }, { wound: { confidence: 7 } }];
  assert.deepEqual(await copy(...good), [2, 1, 1]);
  assert.deepEqual(await copy(...good), [2, 1, 1]);
  assert.deepEqual(await copy({ ...good[0], tissue: { ...good[0].tissue, confirmedVersion: 4 } }), [2, 2, 1]);
});

rolledBack('phiếu chỉ gắn ảnh đại diện hiện hành, mỗi bộ ảnh một phiếu', async () => {
  const s = set3();
  await insertCaptureSet(db, s);
  const link = { capture_set_id: s.id, image_id: s.imageIds[0] };
  await rejects(() => insert(db, 'evaluation', evaluation({ ...link, image_id: s.imageIds[1] })), CHECK, /đại diện/);
  await rejects(() => insert(db, 'evaluation', evaluation({ image_id: s.imageIds[0] })), CHECK, /đúng bộ ảnh/);
  await rejects(() => insert(db, 'evaluation', evaluation({ ...link, patient_id: ID.patient1, wound_id: ID.wound1 })), FK);
  await rejects(() => insert(db, 'evaluation', evaluation({ ...link, doctor_id: ID.admin })), FK);
  await insert(db, 'evaluation', evaluation(link));
  await rejects(() => insert(db, 'evaluation', evaluation(link)), UNIQUE);

  const old = set3();
  await insertCaptureSet(db, old);
  await db.query("UPDATE capture_set SET status = 'replaced', replaced_by = $2 WHERE id = $1", [old.id, s.id]);
  await rejects(() => insert(db, 'evaluation', evaluation({ capture_set_id: old.id, image_id: old.imageIds[0] })), CHECK, /được thay/);
  await db.query("UPDATE capture_set SET status = 'complete', replaced_by = NULL WHERE id = $1", [old.id]);
  await db.query("UPDATE wound_image SET excluded_at = now(), exclude_reason = 'Mờ' WHERE id = $1", [old.imageIds[0]]);
  await rejects(() => insert(db, 'evaluation', evaluation({ capture_set_id: old.id, image_id: old.imageIds[0] })), CHECK, /bị loại/);
});

rolledBack('đổi ảnh đại diện vẫn sửa được nội dung phiếu cũ', async () => {
  await db.query('UPDATE capture_set SET representative_image_id = $2, needs_reconfirm = true WHERE id = $1', [ID.set1, ID.set1img2]);
  await settle();
  await db.query('UPDATE evaluation SET visible_to_patient = false WHERE id = $1', [ID.evaluation1]);
  await db.query('UPDATE evaluation SET image_id = $2 WHERE id = $1', [ID.evaluation1, ID.set1img2]);
  await rejects(() => db.query('UPDATE evaluation SET image_id = $2 WHERE id = $1', [ID.evaluation1, ID.set1img3]), CHECK, /đại diện/);
});

rolledBack('sửa phiếu giữ mã, tăng revision và lưu nguyên bản cũ', async () => {
  await db.query("UPDATE evaluation SET area_cm2 = 5, updated_by = $2 WHERE id = $1", [ID.evaluation1, ID.doctor2]);
  const { rows: [now] } = await db.query('SELECT revision, area_cm2 FROM evaluation WHERE id = $1', [ID.evaluation1]);
  assert.deepEqual([now.revision, Number(now.area_cm2)], [2, 5]);
  const { rows: [old] } = await db.query('SELECT * FROM evaluation_revision WHERE evaluation_id = $1', [ID.evaluation1]);
  assert.deepEqual([old.revision, old.superseded_by, old.data.area_cm2], [1, ID.doctor2, 6.4]);
});

test('sơ đồ trong README có đủ bảng và không nhắc bảng lạ', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  const drawn = new Set([...readme.matchAll(/^ {2}(\w+) [|}o]{2}--[|{o]{2} (\w+) :/gm)].flatMap((m) => [m[1], m[2]]));
  // Bảng không nối bảng nào đứng riêng một dòng.
  for (const [, name] of readme.matchAll(/^ {2}([a-z_]+)$/gm)) drawn.add(name);
  const { rows } = await db.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migration'");
  assert.deepEqual([...drawn].sort(), rows.map((r) => r.tablename).sort());
});

rolledBack('cột vị trí tự tính từ mã; mặt và số ngón chỉ nhận giá trị trong tập', async () => {
  const set = (code) => db.query('UPDATE wound SET location_code = $2 WHERE id = $1 RETURNING body_region, body_site, body_side, body_surface, body_digit', [ID.wound1, JSON.stringify(code)]);
  const { rows: [row] } = await set({ region: 'lower_limb', site: 'thigh', side: 'right', surface: 'front' });
  assert.deepEqual(row, { body_region: 'lower_limb', body_site: 'thigh', body_side: 'right', body_surface: 'front', body_digit: null });
  await rejects(() => set({ region: 'lower_limb', site: 'toe', side: 'left', digit: '6' }), CHECK);
  await rejects(() => set({ region: 'lower_limb', site: 'thigh', side: 'left', surface: 'trước' }), CHECK);
});
