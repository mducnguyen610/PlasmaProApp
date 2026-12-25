/** Tạo server/.env với mật khẩu ngẫu nhiên. Tệp này không đưa vào kho mã. Đã có thì giữ nguyên. */
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const random = (bytes) => randomBytes(bytes).toString('hex');
const text = `POSTGRES_PASSWORD=${random(16)}\nJWT_SECRET=${random(32)}\nDEMO_PASSWORD=${random(5)}\n`;
try {
  await writeFile(new URL('../.env', import.meta.url), text, { flag: 'wx', mode: 0o600 });
  console.log('Đã tạo server/.env. Mật khẩu của tài khoản mô phỏng nằm ở dòng DEMO_PASSWORD.');
} catch (e) {
  if (e.code !== 'EEXIST') throw e;
  console.log('server/.env đã có, giữ nguyên.');
}
