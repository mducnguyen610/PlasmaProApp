/** Khóa tạm khi sai mật khẩu, nhật ký đăng nhập, tài khoản mô phỏng ở máy chủ thật, xóa dữ liệu bệnh nhân. Chỉ dữ liệu mô phỏng. */
import assert from 'node:assert/strict';
import { access, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { erasePatient } from '../db/erase-patient.mjs';
import { ID, lockDemo } from '../db/seed.mjs';
import { createServerClient } from '../../src/lib/server/serverApi.ts';
import { openApp, saveSet } from './app-helper.mjs';
import { DEMO_PASSWORD, startServer } from './helper.mjs';

let server, storage, admin, doctor;
const login = (username, password = 'sai-mat-khau') => server.call('POST', '/auth/login', { body: { username, password } });
const audit = async (group) => (await server.call('GET', `/audit?group=${group}`, { token: admin })).body;
const account = async (username) => (await server.call('GET', '/accounts', { token: admin })).body.find((a) => a.username === username);
const guard = (sql) => server.db.query(`UPDATE login_guard SET ${sql}`);
before(async () => {
  storage = await mkdtemp(join(tmpdir(), 'plasma-bm-'));
  process.env.STORAGE_DIR = storage;
  server = await startServer();
  [admin, doctor] = await Promise.all(['quantri', 'bacsi1'].map((u) => server.token(u)));
});
after(async () => {
  await server?.stop();
  await rm(storage, { recursive: true, force: true });
});

test('sai 5 lần thì khóa tạm, kể cả gửi song song; mật khẩu đúng cũng phải đợi; quản trị mở được', async () => {
  const tries = await Promise.all(Array.from({ length: 12 }, () => login(' BacSi2 ')));
  assert.deepEqual([401, 429].map((s) => tries.filter((r) => r.status === s).length), [5, 7]);
  const blocked = await login('bacsi2', DEMO_PASSWORD);
  assert.deepEqual([blocked.status, blocked.body.code], [429, 'login_locked']);
  await assert.rejects(createServerClient().login(server.base, 'bacsi2', DEMO_PASSWORD), /tạm khóa\. Thử lại sau 15 phút/);
  assert.ok(new Date((await account('bacsi2')).lockedUntil) > new Date());
  // Người khác và phiên đang mở không bị ảnh hưởng.
  assert.equal((await login('bacsi1', DEMO_PASSWORD)).status, 200);

  // Hết giờ khóa mà vẫn sai thì khóa lâu hơn, tối đa một ngày.
  await guard("locked_until = now() - interval '1 second' WHERE locked_until IS NOT NULL");
  for (let i = 0; i < 5; i++) assert.equal((await login('bacsi2')).status, 401);
  assert.match((await login('bacsi2')).body.message, /30 phút/);
  await guard("failures = 499, locked_until = now() - interval '1 second' WHERE locked_until IS NOT NULL");
  await login('bacsi2');
  assert.match((await login('bacsi2')).body.message, /1440 phút/);

  assert.equal((await server.call('PATCH', `/accounts/${ID.doctor2}`, { token: admin, body: { locked: false } })).status, 200);
  assert.equal((await account('bacsi2')).lockedUntil, null);
  assert.equal((await login('bacsi2', DEMO_PASSWORD)).status, 200);
  // Đăng nhập đúng thì đếm lại từ đầu.
  for (let i = 0; i < 4; i++) await login('bacsi2');
  assert.equal((await login('bacsi2', DEMO_PASSWORD)).status, 200);
  for (let i = 0; i < 4; i++) assert.equal((await login('bacsi2')).status, 401);
});

test('tên không có thật cũng bị khóa như thật; chữ đã gõ không vào cơ sở dữ liệu', async () => {
  const typed = 'mat-khau-go-nham';
  const answers = [];
  for (let i = 0; i < 6; i++) answers.push((await login(typed)).status);
  assert.deepEqual(answers, [401, 401, 401, 401, 401, 429]);
  const { rows } = await server.db.query('SELECT row_to_json(l)::text AS t FROM audit_log l UNION ALL SELECT row_to_json(g)::text FROM login_guard g');
  assert.equal(rows.some((r) => r.t.includes(typed)), false);
});

test('nhật ký đăng nhập chỉ quản trị xem, lọc theo nhóm, có địa chỉ', async () => {
  const rows = await audit('login');
  assert.deepEqual([...new Set(rows.map((r) => r.action))].sort(), ['login', 'login_blocked', 'login_failed']);
  assert.ok(rows.every((r) => r.detail));
  assert.equal(rows.find((r) => r.action === 'login_failed' && r.targetName)?.targetName, 'bacsi2');
  assert.ok((await audit('change')).every((r) => !r.action.startsWith('login') && !r.action.endsWith('_view')));
  assert.equal((await server.call('GET', '/audit', { token: doctor })).status, 403);
  assert.equal((await server.call('GET', '/audit/backups', { token: doctor })).status, 403);
  assert.deepEqual((await server.call('GET', '/audit/backups', { token: admin })).body, []);
});

test('xóa dữ liệu một bệnh nhân: xem trước không đổi gì; xóa xong không còn dòng, tệp, thông tin nhận dạng; người khác còn nguyên', async () => {
  const url = server.adminUrl;
  const app = await openApp(server, 'bacsi1');
  const wound = app.data().wounds.find((w) => w.id === ID.wound1);
  const { imageId } = await saveSet(app, wound);
  const { storage_key } = (await server.db.query('SELECT storage_key FROM wound_image WHERE id = $1', [imageId])).rows[0];
  await server.raw(`/images/${imageId}/file?size=thumb`, doctor);
  await server.call('PATCH', `/patients/${ID.patient1}`, { token: doctor, body: { version: (await server.call('GET', `/patients/${ID.patient1}`, { token: doctor })).body.version, name: 'Tên Cần Xóa' } });
  const { rows: tables } = await server.db.query(`SELECT DISTINCT c.conrelid::regclass::text AS name FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = 'patient'::regclass`);
  const count = async (id) => Object.fromEntries(await Promise.all(tables.map(async ({ name }) => [name, (await server.db.query(`SELECT count(*)::int AS n FROM ${name} WHERE patient_id = $1`, [id])).rows[0].n])));
  const [mine, others] = [await count(ID.patient1), await count(ID.patient3)];
  const options = { patientId: ID.patient1, reason: 'Yêu cầu 01', storageDir: storage };

  const plan = await erasePatient(url, { ...options, dryRun: true });
  assert.ok(plan.files >= 5 && plan.tables.wound_image >= 5);
  assert.deepEqual(await count(ID.patient1), mine);

  await erasePatient(url, options);
  const left = await count(ID.patient1);
  assert.deepEqual(Object.entries(left).filter(([t, n]) => n && !['account', 'audit_log'].includes(t)), []);
  assert.deepEqual(await count(ID.patient3), others);
  const { rows: [row] } = await server.db.query('SELECT name, birth_date, phone, sex, birth_year, archived_at IS NOT NULL AS archived FROM patient WHERE id = $1', [ID.patient1]);
  assert.deepEqual(row, { name: null, birth_date: null, phone: null, sex: null, birth_year: null, archived: true });
  await assert.rejects(access(join(storage, storage_key)));
  assert.deepEqual((await readdir(storage, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => f.name), []);
  // Không còn khóa ngoại nào trỏ vào dòng đã xóa.
  const { rows: links } = await server.db.query(`SELECT conrelid::regclass::text AS child, conname FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace`);
  await server.db.query('BEGIN');
  for (const { child, conname } of links) {
    const { rows: [{ def }] } = await server.db.query('SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = $1 AND conrelid = $2::regclass', [conname, child]);
    await server.db.query(`ALTER TABLE ${child} ADD CONSTRAINT kiem_lai ${def.replace(/ (NOT VALID|DEFERRABLE.*)$/, '')}`).catch((e) => assert.fail(`${child}.${conname}: ${e.message}`));
    await server.db.query(`ALTER TABLE ${child} DROP CONSTRAINT kiem_lai`);
  }
  await server.db.query('ROLLBACK');
  // Tên cũ không còn ở bảng nào, kể cả nhật ký.
  const { rows: all } = await server.db.query("SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public'");
  for (const { t } of all) assert.equal((await server.db.query(`SELECT count(*)::int AS n FROM ${t} x WHERE x::text LIKE '%Tên Cần Xóa%'`)).rows[0].n, 0, t);
  assert.equal((await login('bn001', DEMO_PASSWORD)).status, 401);
  assert.equal((await server.db.query("SELECT detail FROM audit_log WHERE action = 'patient_erase' AND patient_id = $1", [ID.patient1])).rows[0].detail, 'Yêu cầu 01');
  // Danh sách của bác sĩ vẫn mở được. Chạy lại sau khi khôi phục bản cũ không lỗi.
  assert.equal((await server.call('GET', '/patients/mine?view=summary', { token: doctor })).status, 200);
  await erasePatient(url, options);
});

test('máy chủ thật khóa mọi tài khoản mô phỏng', async () => {
  await lockDemo(server.adminUrl);
  for (const name of ['bacsi1', 'bacsi2', 'quantri']) assert.notEqual((await login(name, DEMO_PASSWORD)).status, 200, name);
  assert.equal((await server.call('GET', '/patients/mine', { token: doctor })).status, 401);
});
