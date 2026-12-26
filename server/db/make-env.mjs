/** Tạo server/.env với mật khẩu ngẫu nhiên. Tệp này không đưa vào kho mã. Đã có thì chỉ thêm dòng còn thiếu. */
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../.env', import.meta.url);
const old = await readFile(file, 'utf8').catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
const keys = { POSTGRES_PASSWORD: 16, APP_DB_PASSWORD: 16, JWT_SECRET: 32, DEMO_PASSWORD: 5, BACKUP_KEY: 32 };
const missing = Object.entries(keys).filter(([key]) => !new RegExp(`^${key}=`, 'm').test(old ?? ''));
const lines = missing.map(([key, bytes]) => `${key}=${randomBytes(bytes).toString('hex')}\n`).join('');

if (old === null) {
  await writeFile(file, lines, { flag: 'wx', mode: 0o600 });
  console.log('Đã tạo server/.env. Mật khẩu của tài khoản mô phỏng nằm ở dòng DEMO_PASSWORD.');
  console.log('Chép dòng BACKUP_KEY ra nơi khác ngoài máy này: mất khóa thì không mở được bản sao lưu.');
} else if (lines) {
  await writeFile(file, (old.endsWith('\n') ? '' : '\n') + lines, { flag: 'a' });
  console.log(`Đã thêm vào server/.env: ${missing.map(([key]) => key).join(', ')}.`);
  if (lines.includes('BACKUP_KEY=')) console.log('Chép dòng BACKUP_KEY ra nơi khác ngoài máy này: mất khóa thì không mở được bản sao lưu.');
} else {
  console.log('server/.env đã đủ, giữ nguyên.');
}
