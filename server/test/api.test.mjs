/** Kiểm thử đăng nhập và phân quyền qua HTTP trên PostgreSQL thật, với cơ sở dữ liệu tạm. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { databaseUrl } from '../db/config.mjs';
import { migrate } from '../db/migrate.mjs';
import { DEMO_PASSWORD, ID, seed } from '../db/seed.mjs';

const name = `plasma_api_test_${randomUUID().replaceAll('-', '')}`;
const url = Object.assign(new URL(databaseUrl), { pathname: `/${name}` }).href;
let admin, db, app, base;

before(async () => {
  admin = new pg.Client({ connectionString: databaseUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  await migrate(url);
  await seed(url);
  db = new pg.Client({ connectionString: url });
  await db.connect();
  // Server đọc cấu hình lúc nạp, nên đặt biến môi trường trước khi import.
  process.env.DATABASE_URL = url;
  process.env.AUTH_PER_MINUTE = '1000';
  ({ createApp: app } = await import('../dist/src/app.js'));
  app = await app();
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${app.getHttpServer().address().port}`;
});
after(async () => {
  await app?.close();
  await db?.end();
  await admin?.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin?.end();
});

async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const login = async (username, password = DEMO_PASSWORD) => {
  const res = await call('POST', '/auth/login', { body: { username, password } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
};
const token = async (username) => (await login(username)).accessToken;

test('mọi API trừ đăng nhập đều cần token', async () => {
  for (const [method, path] of [['GET', '/auth/me'], ['GET', '/patients'], ['GET', `/patients/${ID.patient1}`], ['GET', '/accounts'],
    ['PATCH', `/accounts/${ID.doctor1}`], ['PATCH', `/patients/${ID.patient1}/doctor`], ['POST', `/patients/${ID.patient1}/activation`],
    ['POST', '/auth/logout'], ['POST', '/auth/password']]) {
    assert.equal((await call(method, path)).status, 401, `${method} ${path}`);
    assert.equal((await call(method, path, { token: 'sai' })).status, 401, `${method} ${path}`);
  }
  assert.equal((await call('GET', '/health')).status, 200);
});

test('đăng nhập sai trả cùng một thông báo, không lộ tài khoản có tồn tại', async () => {
  const wrong = await call('POST', '/auth/login', { body: { username: 'bacsi1', password: 'sai-mat-khau' } });
  const missing = await call('POST', '/auth/login', { body: { username: 'khongco', password: 'sai-mat-khau' } });
  assert.deepEqual([wrong.status, missing.status], [401, 401]);
  assert.deepEqual(wrong.body, missing.body);
  assert.equal((await call('POST', '/auth/login', { body: { username: 'bacsi1', password: DEMO_PASSWORD, role: 'admin' } })).status, 400);
  const me = await call('GET', '/auth/me', { token: await token(' BacSi1 ') });
  assert.deepEqual([me.body.role, me.body.username], ['doctor', 'bacsi1']);
  assert.equal(JSON.stringify(me.body).includes('argon2'), false);
});

test('bệnh nhân chỉ thấy hồ sơ của mình', async () => {
  const t = await token('bn001');
  assert.deepEqual((await call('GET', '/patients', { token: t })).body.map((p) => p.id), [ID.patient1]);
  const own = await call('GET', `/patients/${ID.patient1}`, { token: t });
  assert.deepEqual([own.status, own.body.canEdit, own.body.wounds.length], [200, false, 1]);
  assert.equal((await call('GET', `/patients/${ID.patient2}`, { token: t })).status, 404);
  assert.equal((await call('GET', '/accounts', { token: t })).status, 403);
  assert.equal((await call('POST', `/patients/${ID.patient1}/activation`, { token: t })).status, 403);
});

test('bác sĩ xem được mọi hồ sơ, chỉ sửa hồ sơ mình phụ trách', async () => {
  const t = await token('bacsi2');
  const list = (await call('GET', '/patients', { token: t })).body;
  assert.deepEqual(list.map((p) => p.canEdit), [false, true, false]);
  const other = await call('GET', `/patients/${ID.patient1}`, { token: t });
  assert.deepEqual([other.status, other.body.canEdit], [200, false]);
  assert.equal((await call('POST', `/patients/${ID.patient1}/activation`, { token: t })).status, 403);
  assert.equal((await call('GET', '/accounts', { token: t })).status, 403);
  assert.equal((await call('GET', `/patients/${randomUUID()}`, { token: t })).status, 404);
  assert.equal((await call('GET', '/patients/khong-phai-uuid', { token: t })).status, 400);
});

test('quản trị chỉ thấy mã hồ sơ, không mở được hồ sơ lâm sàng', async () => {
  const t = await token('quantri');
  const list = await call('GET', '/patients', { token: t });
  assert.equal(list.status, 200);
  assert.equal(JSON.stringify(list.body).includes('mô phỏng'), false);
  assert.equal((await call('GET', `/patients/${ID.patient1}`, { token: t })).status, 403);
  assert.equal((await call('POST', `/patients/${ID.patient1}/activation`, { token: t })).status, 403);
  const accounts = (await call('GET', '/accounts', { token: t })).body;
  assert.equal(accounts.find((a) => a.id === ID.patientUser1).name, 'BN001');
  assert.equal(JSON.stringify(accounts).includes('argon2'), false);
});

test('kích hoạt tài khoản bệnh nhân bằng mã bác sĩ cấp', async () => {
  const doctor = await token('bacsi1');
  const first = await call('POST', `/patients/${ID.patient3}/activation`, { token: doctor });
  assert.equal(first.status, 201);
  const { username, code } = (await call('POST', `/patients/${ID.patient3}/activation`, { token: doctor })).body;
  assert.equal(username, 'bn003');
  const activate = (c) => call('POST', '/auth/activate', { body: { username, code: c, password: 'mat-khau-moi-1' } });
  if (first.body.code !== code) assert.equal((await activate(first.body.code)).status, 400);
  assert.equal((await activate(code)).status, 204);
  assert.equal((await activate(code)).status, 400);
  const me = await call('GET', '/auth/me', { token: (await login(username, 'mat-khau-moi-1')).accessToken });
  assert.equal(me.body.patientId, ID.patient3);
});

test('mã kích hoạt khóa sau 5 lần nhập sai', async () => {
  const { code, username } = (await call('POST', `/patients/${ID.patient3}/activation`, { token: await token('bacsi1') })).body;
  const activate = (c) => call('POST', '/auth/activate', { body: { username, code: c, password: 'mat-khau-moi-2' } });
  const wrong = code === '000000' ? '111111' : '000000';
  await Promise.all(Array.from({ length: 8 }, () => activate(wrong)));
  assert.equal((await activate(code)).status, 400);
  const { rows: [row] } = await db.query('SELECT max(attempts) AS n FROM account_activation');
  assert.equal(row.n, 5);
});

test('refresh token đổi sau mỗi lần dùng; dùng lại token cũ thì thu hồi cả phiên', async () => {
  const first = await login('bacsi1');
  const second = await call('POST', '/auth/refresh', { body: { refreshToken: first.refreshToken } });
  assert.equal(second.status, 200);
  assert.notEqual(second.body.refreshToken, first.refreshToken);
  assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: first.refreshToken } })).status, 401);
  assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: second.body.refreshToken } })).status, 401);
  assert.equal((await call('GET', '/auth/me', { token: second.body.accessToken })).status, 401);
  assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: 'rac' } })).status, 401);
});

test('đăng xuất và đổi mật khẩu làm token cũ mất hiệu lực ngay', async () => {
  const phone = await login('bn002');
  const tablet = await login('bn002');
  assert.equal((await call('POST', '/auth/logout', { token: phone.accessToken })).status, 204);
  assert.equal((await call('GET', '/auth/me', { token: phone.accessToken })).status, 401);
  assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: phone.refreshToken } })).status, 401);

  const change = (currentPassword, newPassword) => call('POST', '/auth/password', { token: tablet.accessToken, body: { currentPassword, newPassword } });
  assert.equal((await change('sai', 'mat-khau-moi-3')).status, 400);
  assert.equal((await change(DEMO_PASSWORD, 'ngan')).status, 400);
  const changed = await change(DEMO_PASSWORD, 'mat-khau-moi-3');
  assert.equal(changed.status, 200);
  assert.equal((await call('GET', '/auth/me', { token: tablet.accessToken })).status, 401);
  assert.equal((await call('GET', '/auth/me', { token: changed.body.accessToken })).status, 200);
  await login('bn002', 'mat-khau-moi-3');
});

test('quản trị khóa tài khoản thì phiên đang mở bị chặn; không tự khóa được', async () => {
  const boss = await token('quantri');
  const victim = await login('bacsi2');
  assert.equal((await call('PATCH', `/accounts/${ID.doctor2}`, { token: boss, body: { locked: true } })).status, 200);
  assert.equal((await call('GET', '/patients', { token: victim.accessToken })).status, 401);
  assert.equal((await call('POST', '/auth/refresh', { body: { refreshToken: victim.refreshToken } })).status, 401);
  assert.equal((await call('POST', '/auth/login', { body: { username: 'bacsi2', password: DEMO_PASSWORD } })).status, 403);
  assert.equal((await call('PATCH', `/accounts/${ID.admin}`, { token: boss, body: { locked: true } })).status, 400);
  assert.equal((await call('PATCH', `/accounts/${ID.doctor2}`, { token: boss, body: { role: 'admin' } })).status, 400);
  await call('PATCH', `/accounts/${ID.doctor2}`, { token: boss, body: { locked: false } });
  // Mở khóa không làm sống lại token cũ.
  assert.equal((await call('GET', '/patients', { token: victim.accessToken })).status, 401);
  await login('bacsi2');
});

test('quản trị đổi bác sĩ phụ trách, quyền sửa đi theo, có nhật ký', async () => {
  const boss = await token('quantri');
  const change = (doctorId) => call('PATCH', `/patients/${ID.patient1}/doctor`, { token: boss, body: { doctorId } });
  assert.equal((await change(ID.patientUser1)).status, 400);
  assert.equal((await change(ID.doctor2)).status, 200);
  assert.equal((await call('POST', `/patients/${ID.patient1}/activation`, { token: await token('bacsi1') })).status, 403);
  const { rows: [log] } = await db.query("SELECT before, after FROM audit_log WHERE action = 'patient_doctor_change'");
  assert.deepEqual([log.before.doctorId, log.after.doctorId], [ID.doctor1, ID.doctor2]);
});
