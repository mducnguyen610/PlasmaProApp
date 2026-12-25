// Chạy: node src/lib/serverApi.test.ts
import assert from 'node:assert/strict';
// @ts-ignore TS5097: chạy trực tiếp bằng Node
import { createServerClient, normalizeServerUrl, ServerError } from './serverApi.ts';

assert.equal(normalizeServerUrl(' 192.168.1.10:3000/ '), 'http://192.168.1.10:3000');
assert.equal(normalizeServerUrl('https://a.example//'), 'https://a.example');
assert.equal(normalizeServerUrl('  '), '');

const calls: string[] = [];
let valid = 'a1', refreshOk = true;
const reply = (status: number, body: unknown) => new Response(body === null ? '' : JSON.stringify(body), { status });
const fake = (async (url: string, init: RequestInit) => {
  const full = new URL(url).pathname;
  assert.ok(full.startsWith('/api/v1/'), full);
  const path = full.slice('/api/v1'.length);
  calls.push(path);
  const auth = (init.headers as Record<string, string>).authorization;
  if (path === '/auth/login') return reply(200, { accessToken: valid, refreshToken: 'r1' });
  if (path === '/auth/refresh') return refreshOk ? reply(200, { accessToken: (valid = 'a2'), refreshToken: 'r2' }) : reply(401, { message: 'Phiên đăng nhập đã hết hạn.' });
  if (auth !== `Bearer ${valid}`) return reply(401, { message: 'Cần đăng nhập.' });
  if (path === '/auth/me') return reply(200, { name: 'BS', username: 'bacsi1', role: 'doctor' });
  return reply(200, [{ id: 'p', code: 'BN001' }]);
}) as typeof fetch;

const client = createServerClient(fake);
await assert.rejects(client.patients(), ServerError);
assert.equal((await client.login('localhost:3000', 'bacsi1', 'x')).role, 'doctor');
assert.equal((await client.patients())[0].code, 'BN001');

// Hết hạn: hai yêu cầu cùng lúc chỉ làm mới một lần rồi đều thành công.
valid = 'het-han';
calls.length = 0;
const [a, b] = await Promise.all([client.patients(), client.patients()]);
assert.deepEqual([a.length, b.length], [1, 1]);
assert.equal(calls.filter((p) => p === '/auth/refresh').length, 1);

// Phiên bị thu hồi: xóa phiên, yêu cầu đăng nhập lại.
valid = 'thu-hoi';
refreshOk = false;
await assert.rejects(client.patients(), /hết hạn/);
assert.equal(client.current(), null);

const offline = createServerClient((async () => { throw new TypeError('offline'); }) as typeof fetch);
await assert.rejects(offline.login('x', 'u', 'p'), /Không kết nối được/);
const html = createServerClient((async () => new Response('<html>', { status: 200 })) as typeof fetch);
await assert.rejects(html.login('x', 'u', 'p'), /không phải máy chủ/);
const down = createServerClient((async () => new Response('<html>', { status: 530 })) as typeof fetch);
await assert.rejects(down.login('x', 'u', 'p'), /Máy chủ đang tắt/);

console.log('serverApi.test: đạt');
