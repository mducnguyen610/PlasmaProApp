/**
 * Xóa dữ liệu của một bệnh nhân theo yêu cầu. Không hoàn tác được. Chạy bằng tài khoản chủ cơ sở dữ liệu trên máy chủ:
 *   node db/erase-patient.mjs <mã hồ sơ>                                   xem sẽ xóa gì, chưa xóa
 *   node db/erase-patient.mjs <mã hồ sơ> --reason "<lý do>" --confirm <mã hồ sơ>
 *   node db/erase-patient.mjs --replay                                     xóa lại sau khi khôi phục bản sao lưu cũ
 *
 * Xóa hẳn: ảnh, vết thương, phiếu, phác đồ, phiên, báo cáo, nháp, lịch sử và mọi bảng trỏ tới hồ sơ.
 * Giữ lại: một dòng hồ sơ chỉ còn mã, để nhật ký còn chỗ trỏ tới; nhật ký không còn nội dung trước và sau sửa.
 */
import { appendFile, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { databaseUrl } from './config.mjs';

/** Các bảng không xóa dòng theo khóa ngoại: xử lý riêng bên dưới. */
const KEPT = ['patient', 'account', 'audit_log'];

/** Lần theo khóa ngoại từ hồ sơ để không sót bảng thêm sau này. Trả bảng → các ctid phải xóa. */
async function collect(client, patientId) {
  const { rows: links } = await client.query(`
    SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent,
      ARRAY(SELECT quote_ident(attname) FROM unnest(c.conkey) WITH ORDINALITY k(n, o) JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.n ORDER BY o) AS "from",
      ARRAY(SELECT quote_ident(attname) FROM unnest(c.confkey) WITH ORDINALITY k(n, o) JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.n ORDER BY o) AS "to"
    FROM pg_constraint c WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace`);
  const doomed = new Map([['patient', new Set((await client.query('SELECT ctid::text FROM patient WHERE id = $1', [patientId])).rows.map((r) => r.ctid))]]);
  for (let grew = true; grew;) {
    grew = false;
    for (const { child, parent, from, to } of links) {
      if (KEPT.includes(child) || !doomed.get(parent)?.size) continue;
      const { rows } = await client.query(
        `SELECT c.ctid::text FROM ${child} c JOIN ${parent} p ON ${from.map((f, i) => `c.${f} = p.${to[i]}`).join(' AND ')} WHERE p.ctid = ANY ($1::tid[])`, [[...doomed.get(parent)]]);
      const set = doomed.get(child) ?? new Set();
      const before = set.size;
      for (const r of rows) set.add(r.ctid);
      doomed.set(child, set);
      grew ||= set.size > before;
    }
  }
  doomed.delete('patient');
  return new Map([...doomed].filter(([, rows]) => rows.size));
}

/** Xóa trong một giao dịch, rồi xóa tệp. dryRun: chỉ đếm. Trả số dòng theo bảng và số tệp. */
export async function erasePatient(url, { patientId, reason, dryRun = false, storageDir }) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('BEGIN');
    const { rows: [patient] } = await client.query('SELECT id, code FROM patient WHERE id = $1 FOR UPDATE', [patientId]);
    if (!patient) throw new Error('Không tìm thấy hồ sơ.');
    const doomed = await collect(client, patientId);
    const files = [];
    for (const table of ['wound_image', 'draft_file']) {
      if (doomed.has(table)) files.push(...(await client.query(`SELECT storage_key FROM ${table} WHERE ctid = ANY ($1::tid[])`, [[...doomed.get(table)]])).rows.map((r) => r.storage_key));
    }
    const { rows: datasets } = await client.query(
      `SELECT d.name, count(DISTINCT e.id)::int AS exports FROM dataset_item t JOIN wound_image i ON i.id = t.image_id JOIN dataset d ON d.id = t.dataset_id
       LEFT JOIN dataset_export e ON e.dataset_id = d.id AND t.seq = ANY (e.items) WHERE i.patient_id = $1 GROUP BY d.id, d.name`, [patientId]);
    const result = { patientId, code: patient.code, tables: Object.fromEntries([...doomed].map(([t, rows]) => [t, rows.size])), files: files.length, datasets };
    if (dryRun) { await client.query('ROLLBACK'); return result; }

    // Tắt các trigger chặn xóa chỉ trong giao dịch này. Chỉ tài khoản chủ làm được, plasma_app thì không.
    // Khóa ngoại cũng không được kiểm lúc này: collect() đã lấy đủ mọi dòng trỏ tới.
    await client.query('SET LOCAL session_replication_role = replica');
    for (const [table, rows] of doomed) await client.query(`DELETE FROM ${table} WHERE ctid = ANY ($1::tid[])`, [[...rows]]);
    await client.query('UPDATE audit_log SET before = NULL, after = NULL, target_id = NULL WHERE patient_id = $1', [patientId]);
    // Hồ sơ chỉ còn mã. Ngày sinh, giới, số điện thoại, mã nghiên cứu, lý do lưu trữ đều trống.
    await client.query(
      `UPDATE patient SET identity_mode = 'code_only', name = NULL, birth_date = NULL, birth_year = NULL, sex = NULL, phone = NULL, client_ref = NULL, research_code = DEFAULT,
         archived_at = coalesce(archived_at, now()), archived_by = coalesce(archived_by, doctor_id), archive_reason = 'Đã xóa dữ liệu theo yêu cầu' WHERE id = $1`, [patientId]);
    const { rows: accounts } = await client.query('SELECT id FROM account WHERE patient_id = $1', [patientId]);
    for (const { id } of accounts) {
      await client.query('DELETE FROM push_token WHERE account_id = $1', [id]);
      await client.query('DELETE FROM auth_session WHERE account_id = $1', [id]);
      await client.query('DELETE FROM account_activation WHERE account_id = $1', [id]);
      await client.query("UPDATE account SET name = $2, username = 'da-xoa-' || id, email = NULL, password_hash = NULL, locked = true, token_version = token_version + 1 WHERE id = $1", [id, patient.code]);
      await client.query("UPDATE audit_log SET before = NULL, after = NULL, detail = NULL WHERE target_id = $1 OR actor_id = $1", [id]);
    }
    await client.query("INSERT INTO audit_log (action, patient_id, detail) VALUES ('patient_erase', $1, $2)", [patientId, reason]);
    await client.query('COMMIT');
    // Tệp xóa sau khi giao dịch xong: giao dịch hỏng thì ảnh còn nguyên.
    for (const key of files) for (const path of [key, `thumbs/${key}.jpg`]) await rm(join(resolve(storageDir), path), { force: true });
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    await client.end();
  }
}

async function main() {
  const { values, positionals: [code] } = parseArgs({ allowPositionals: true, options: { reason: { type: 'string' }, confirm: { type: 'string' }, replay: { type: 'boolean' } } });
  const storageDir = process.env.STORAGE_DIR ?? 'storage';
  // Nằm ngoài cơ sở dữ liệu để khôi phục bản cũ không làm mất danh sách này. Chỉ có mã nội bộ, không có thông tin người bệnh.
  const ledger = join(process.env.BACKUPS_DIR ?? 'backups', 'da-xoa.jsonl');
  if (values.replay) {
    const lines = (await readFile(ledger, 'utf8').catch(() => '')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
    for (const { patientId, reason } of lines) {
      const done = await erasePatient(databaseUrl, { patientId, reason, storageDir }).catch((e) => ({ code: patientId, error: e.message }));
      console.log(done.error ? `${done.code}: ${done.error}` : `Đã xóa lại ${done.code}.`);
    }
    return;
  }
  if (!code) throw new Error('Nêu mã hồ sơ, ví dụ: node db/erase-patient.mjs BN001');
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  const { rows: [patient] } = await client.query('SELECT id FROM patient WHERE code = $1', [code]).finally(() => client.end());
  if (!patient) throw new Error(`Không có hồ sơ ${code}.`);
  const sure = values.confirm === code && !!values.reason?.trim();
  if (sure) await appendFile(ledger, `${JSON.stringify({ patientId: patient.id, reason: values.reason.trim(), at: new Date().toISOString() })}\n`, { mode: 0o600 });
  const result = await erasePatient(databaseUrl, { patientId: patient.id, reason: values.reason?.trim(), dryRun: !sure, storageDir });
  console.log(sure ? `Đã xóa dữ liệu của ${code}:` : `Sẽ xóa của ${code} (chưa xóa gì):`);
  for (const [table, n] of Object.entries(result.tables)) console.log(`  ${table}: ${n} dòng`);
  console.log(`  tệp ảnh: ${result.files}`);
  for (const d of result.datasets) console.log(`  bộ dữ liệu "${d.name}": gỡ ảnh khỏi bộ${d.exports ? `; ${d.exports} tệp đã xuất trước đó phải tự thu hồi` : ''}`);
  console.log(sure ? 'Các bản sao lưu cũ vẫn còn dữ liệu này cho tới khi hết hạn giữ.' : `Để xóa thật, thêm: --reason "<lý do>" --confirm ${code}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main().catch((e) => { console.error(e.message); process.exit(1); });
