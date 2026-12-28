/** Cấp tài khoản: quản trị tạo bác sĩ, bác sĩ cấp mã cho bệnh nhân, người dùng tự đặt mật khẩu. Chỉ dữ liệu mô phỏng. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ID } from '../db/seed.mjs';
import { createServerClient } from '../../src/lib/server/serverApi.ts';
import { startServer } from './helper.mjs';

let server, admin, doctor, patient;
before(async () => {
  server = await startServer();
  [admin, doctor, patient] = await Promise.all(['quantri', 'bacsi1', 'bn001'].map((u) => server.token(u)));
});
after(() => server?.stop());

const add = (token, body) => server.call('POST', '/accounts', { token, body });
const activate = (username, code, password = 'mat-khau-moi-1') => server.call('POST', '/auth/activate', { body: { username, code, password } });
const list = async () => (await server.call('GET', '/accounts', { token: admin })).body;

test('chỉ quản trị tạo được tài khoản bác sĩ, không đặt được vai trò hay mật khẩu', async () => {
  for (const token of [doctor, patient]) assert.equal((await add(token, { name: 'X', username: 'bs.x' })).status, 403);
  assert.equal((await add(undefined, { name: 'X', username: 'bs.x' })).status, 401);
  for (const body of [{ name: 'X', username: 'bs x' }, { name: ' ', username: 'bs.x' }, { name: 'X', username: 'bs.x', role: 'admin' }, { name: 'X', username: 'bs.x', password: 'mat-khau-dai-123' }]) {
    assert.equal((await add(admin, body)).status, 400, JSON.stringify(body));
  }
});

test('bác sĩ mới chưa đăng nhập được, tự đặt mật khẩu bằng mã rồi mới vào được', async () => {
  const made = await add(admin, { name: ' BS. Ba ', username: ' BS.Ba ' });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  assert.equal(made.body.username, 'bs.ba');
  assert.match(made.body.code, /^\d{6}$/);
  assert.equal((await add(admin, { name: 'Khác', username: 'bs.ba' })).status, 409);
  assert.equal((await list()).find((a) => a.id === made.body.id).activated, false);
  assert.equal((await server.call('POST', '/auth/login', { body: { username: 'bs.ba', password: 'mat-khau-moi-1' } })).status, 401);

  // Cấp lại mã: mã cũ hết hiệu lực.
  const again = await server.call('POST', `/accounts/${made.body.id}/activation`, { token: admin });
  assert.equal(again.status, 201);
  if (again.body.code !== made.body.code) assert.equal((await activate('bs.ba', made.body.code)).status, 400);
  assert.equal((await activate('bs.ba', again.body.code)).status, 204);

  const { accessToken } = await server.login('bs.ba', 'mat-khau-moi-1');
  const me = (await server.call('GET', '/auth/me', { token: accessToken })).body;
  assert.deepEqual([me.role, me.name], ['doctor', 'BS. Ba']);
  assert.equal((await server.call('GET', '/accounts', { token: accessToken })).status, 403);
  assert.equal((await list()).find((a) => a.id === made.body.id).activated, true);
});

test('quản trị không cấp mã cho bệnh nhân; bác sĩ khác không cấp mã hộ', async () => {
  assert.equal((await server.call('POST', `/accounts/${ID.patientUser1}/activation`, { token: admin })).status, 400);
  assert.equal((await server.call('POST', `/accounts/${ID.doctor1}/activation`, { token: doctor })).status, 403);
  assert.equal((await server.call('POST', `/patients/${ID.patient2}/activation`, { token: doctor })).status, 403);
});

test('ứng dụng kích hoạt bằng mã rồi đăng nhập luôn', async () => {
  const { username, code } = (await server.call('POST', `/patients/${ID.patient3}/activation`, { token: doctor })).body;
  const client = createServerClient();
  const base = server.base;
  await assert.rejects(client.activate(base, username, code === '000000' ? '111111' : '000000', 'mat-khau-moi-1'), /Mã kích hoạt/);
  assert.equal(client.current(), null);
  const user = await client.activate(base, ` ${username.toUpperCase()} `, code, 'mat-khau-moi-1');
  assert.deepEqual([user.role, user.username], ['patient', username]);
  assert.equal(client.current().user.id, user.id);
});

test('bác sĩ quên mật khẩu: quản trị cấp mã, mật khẩu và phiên cũ chỉ mất khi mã được dùng', async () => {
  const old = await server.login('bacsi2');
  const url = `/accounts/${ID.doctor2}/activation`;
  assert.equal((await server.call('POST', url, { token: doctor })).status, 403);
  const { body } = await server.call('POST', url, { token: admin });
  const hours = (new Date(body.expiresAt) - Date.now()) / 3600_000;
  assert.ok(hours > 23 && hours <= 24.1, `hạn ${hours} giờ`);
  assert.equal((await server.call('GET', '/auth/me', { token: old.accessToken })).status, 200);
  await server.login('bacsi2');
  assert.equal((await activate('bacsi2', body.code, 'mat-khau-dat-lai')).status, 204);
  assert.equal((await server.call('GET', '/auth/me', { token: old.accessToken })).status, 401);
  await server.login('bacsi2', 'mat-khau-dat-lai');
  const { rows } = await server.db.query("SELECT actor_id FROM audit_log WHERE action = 'password_reset_issue' AND target_id = $1", [ID.doctor2]);
  assert.deepEqual(rows.map((r) => r.actor_id), [ID.admin]);
  // Đang khóa thì không cấp.
  await server.call('PATCH', `/accounts/${ID.doctor2}`, { token: admin, body: { locked: true } });
  assert.equal((await server.call('POST', url, { token: admin })).status, 409);
});

test('đổi mật khẩu trong ứng dụng: máy đang dùng vẫn đăng nhập, máy khác bị đăng xuất', async () => {
  const [here, other] = [createServerClient(), createServerClient()];
  for (const c of [here, other]) await c.login(server.base, 'bs.ba', 'mat-khau-moi-1');
  await assert.rejects(here.changePassword('sai-mat-khau', 'mat-khau-moi-2'), /hiện tại không đúng/);
  await here.changePassword('mat-khau-moi-1', 'mat-khau-moi-2');
  assert.equal((await here.request('/auth/me')).username, 'bs.ba');
  await assert.rejects(other.request('/auth/me'));
  await assert.rejects(other.login(server.base, 'bs.ba', 'mat-khau-moi-1'), /Sai tên đăng nhập/);
});
