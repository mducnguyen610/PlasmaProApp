/** Dựng server thật trên một cơ sở dữ liệu tạm. Mỗi tệp kiểm thử chạy trong tiến trình riêng. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { databaseUrl, required } from '../db/config.mjs';
import { migrate } from '../db/migrate.mjs';
import { seed } from '../db/seed.mjs';

// Chỉ dùng cho cơ sở dữ liệu tạm của lần chạy này.
export const DEMO_PASSWORD = process.env.DEMO_PASSWORD = randomUUID();
process.env.JWT_SECRET = randomUUID();

export async function startServer() {
  const name = `plasma_api_test_${randomUUID().replaceAll('-', '')}`;
  const url = Object.assign(new URL(databaseUrl), { pathname: `/${name}` }).href;
  const admin = new pg.Client({ connectionString: databaseUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  await migrate(url);
  await seed(url);
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  // Server đọc cấu hình lúc nạp, nên đặt biến môi trường trước khi import.
  // Server trong kiểm thử chạy bằng plasma_app như khi triển khai, để thiếu quyền thì lộ ra ngay.
  process.env.DATABASE_URL = Object.assign(new URL(url), { username: 'plasma_app', password: required('APP_DB_PASSWORD') }).href;
  process.env.AUTH_PER_MINUTE = '1000';
  const { createApp } = await import('../dist/src/app.js');
  const app = await createApp();
  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${app.getHttpServer().address().port}`;

  const raw = (path, token, init = {}) => fetch(`${base}/api/v1${path}`, { ...init, headers: { ...(token && { authorization: `Bearer ${token}` }), ...init.headers } });
  async function call(method, path, { token, body, form } = {}) {
    const res = await raw(path, token, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: form ?? (body && JSON.stringify(body)) });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
  const login = async (username, password = DEMO_PASSWORD) => {
    const res = await call('POST', '/auth/login', { body: { username, password } });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body;
  };
  return {
    app,
    base,
    /** Tài khoản chủ, cho công cụ chạy ngoài API. */
    adminUrl: url,
    db, call, raw, login,
    token: async (username) => (await login(username)).accessToken,
    async stop() {
      await app.close();
      await db.end();
      await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}
