import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { databaseUrl } from './config.mjs';

const DIR = new URL('./migrations/', import.meta.url);

/**
 * Chạy các tệp SQL chưa chạy, theo thứ tự tên. Mỗi tệp nằm trọn trong một giao dịch: lỗi thì không để lại bảng dở dang.
 * Tệp đã chạy mà bị sửa nội dung thì dừng; muốn đổi bảng thì thêm tệp mới.
 */
export async function migrate(url = databaseUrl) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    // Hai tiến trình cùng khởi động thì tiến trình sau chờ. Khóa tự nhả khi đóng kết nối.
    await client.query("SELECT pg_advisory_lock(hashtext('plasma-migrate'))");
    await client.query('CREATE TABLE IF NOT EXISTS schema_migration (name text PRIMARY KEY, sha256 text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    const applied = new Map((await client.query('SELECT name, sha256 FROM schema_migration')).rows.map((r) => [r.name, r.sha256]));
    const ran = [];
    for (const name of (await readdir(DIR)).filter((f) => f.endsWith('.sql')).sort()) {
      // Bỏ khác biệt xuống dòng giữa Windows và Linux.
      const sql = (await readFile(new URL(name, DIR), 'utf8')).replaceAll('\r\n', '\n');
      const sha256 = createHash('sha256').update(sql).digest('hex');
      if (applied.has(name)) {
        if (applied.get(name) !== sha256) throw new Error(`${name} đã chạy nhưng nội dung bị sửa. Khôi phục tệp và thêm tệp migration mới.`);
        continue;
      }
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migration (name, sha256) VALUES ($1, $2)', [name, sha256]);
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK');
        throw new Error(`${name}: ${e.message}`, { cause: e });
      }
      ran.push(name);
    }
    return ran;
  } finally {
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ran = await migrate();
  console.log(ran.length ? `Đã chạy: ${ran.join(', ')}` : 'Cơ sở dữ liệu đã ở phiên bản mới nhất.');
}
