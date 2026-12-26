/**
 * Tạo tài khoản bác sĩ hoặc quản trị trên máy chủ không dùng tài khoản mô phỏng. Chạy bằng tài khoản chủ cơ sở dữ liệu.
 * NEW_PASSWORD=... node db/create-account.mjs <doctor|admin> <tên đăng nhập> "<họ tên>"
 */
import { hash } from '@node-rs/argon2';
import pg from 'pg';
import { pathToFileURL } from 'node:url';
import { databaseUrl } from './config.mjs';

export async function createAccount(url, { role, username, name, password }) {
  if (!['doctor', 'admin'].includes(role)) throw new Error('Loại tài khoản là doctor hoặc admin. Tài khoản bệnh nhân do bác sĩ cấp mã kích hoạt.');
  if (!username?.trim() || !name?.trim()) throw new Error('Thiếu tên đăng nhập hoặc họ tên.');
  if (!password || password.length < 12) throw new Error('Đặt NEW_PASSWORD dài ít nhất 12 ký tự.');
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    // Cùng tham số băm với server/src/auth/password.ts.
    const { rowCount } = await client.query(
      'INSERT INTO account (role, name, username, password_hash) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
      [role, name.trim(), username.trim().toLowerCase(), await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 })]);
    if (!rowCount) throw new Error('Tên đăng nhập đã có.');
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [role, username, name] = process.argv.slice(2);
  await createAccount(databaseUrl, { role, username, name, password: process.env.NEW_PASSWORD });
  console.log(`Đã tạo tài khoản ${username}.`);
}
