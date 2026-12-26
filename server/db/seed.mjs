import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { hash } from '@node-rs/argon2';
import pg from 'pg';
import { databaseUrl, required } from './config.mjs';

/** UUID cố định cho dữ liệu mô phỏng, để kiểm thử và tài liệu gọi đúng bản ghi. */
export const ID = Object.fromEntries([
  'admin', 'doctor1', 'doctor2', 'patientUser1', 'patientUser2',
  'patient1', 'patient2', 'patient3', 'wound1', 'wound2', 'wound3', 'visit1', 'visit2', 'set1', 'set2', 'evaluation1', 'evaluation2',
  ...[1, 2].flatMap((s) => [1, 2, 3, 4, 5].map((n) => `set${s}img${n}`)), 'homePhoto',
].map((k, i) => [k, `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`]));

const HULL = [[0.35, 0.4], [0.62, 0.38], [0.66, 0.6], [0.4, 0.64]];
const TRAITS = { granulation: { level: 'medium' }, necrosis: { level: 'none' }, exudate: { level: 'low' }, periwound: { level: 'low' }, infection: { level: 'none' } };

/** Chèn một dòng từ object { cột: giá trị }. Tên bảng và cột chỉ lấy từ mã nguồn này. */
export async function insert(client, table, row) {
  const keys = Object.keys(row);
  const values = keys.map((k) => (row[k] !== null && typeof row[k] === 'object' && !Buffer.isBuffer(row[k]) && !(row[k] instanceof Date) ? JSON.stringify(row[k]) : row[k]));
  const { rows } = await client.query(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`, values);
  return rows[0];
}

export const imageRow = (id, extra) => ({
  id, source: 'doctor', storage_key: `demo/${id}.jpg`, sha256: createHash('sha256').update(id).digest(),
  byte_size: 2_000_000, mime: 'image/jpeg', width: 3000, height: 4000, ...extra,
});

/** Bộ 5 ảnh, ảnh 1 là ảnh đại diện. Phải chạy trong một giao dịch vì bộ ảnh và ảnh trỏ tới nhau. */
export async function insertCaptureSet(client, { id, imageIds, patientId, woundId, visitId = null, doctorId, at }) {
  await insert(client, 'capture_set', {
    id, patient_id: patientId, wound_id: woundId, visit_id: visitId, doctor_id: doctorId,
    representative_image_id: imageIds[0], cover_image_id: imageIds[0], captured_at: at,
  });
  for (const [i, imageId] of imageIds.entries()) {
    await insert(client, 'wound_image', imageRow(imageId, {
      patient_id: patientId, wound_id: woundId, visit_id: visitId, capture_set_id: id, set_seq: i + 1,
      captured_at: at, uploaded_by: doctorId, frame_fit: i === 0 ? 'within' : null,
    }));
  }
}

/** Đặt mật khẩu cho tài khoản mô phỏng chưa có, kể cả cơ sở dữ liệu đã nạp từ trước. */
async function setDemoPasswords(client) {
  const ids = [ID.admin, ID.doctor1, ID.doctor2, ID.patientUser1, ID.patientUser2];
  const { rows } = await client.query('SELECT id FROM account WHERE id = ANY($1) AND password_hash IS NULL', [ids]);
  for (const { id } of rows) {
    const hashed = await hash(required('DEMO_PASSWORD'), { memoryCost: 19456, timeCost: 2, parallelism: 1 });
    await client.query('UPDATE account SET password_hash = $2 WHERE id = $1', [id, hashed]);
  }
}

/** Hai máy mô phỏng để thử giao máy và ghi phiên. Chạy lại không thêm trùng. */
async function addDemoDevices(client) {
  await client.query(`INSERT INTO device (code, serial, model) VALUES ('TB-901', 'MO-PHONG-901', 'Plasma Pro (mô phỏng)'), ('TB-902', 'MO-PHONG-902', 'Plasma Pro (mô phỏng)') ON CONFLICT DO NOTHING`);
}

/** Máy chủ thật: khóa các tài khoản mô phỏng mà bản cài trước đã nạp, đăng xuất mọi phiên của chúng. */
export async function lockDemo(url = databaseUrl) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const ids = [ID.admin, ID.doctor1, ID.doctor2, ID.patientUser1, ID.patientUser2];
    const { rowCount } = await client.query('UPDATE account SET locked = true, token_version = token_version + 1 WHERE id = ANY($1) AND NOT locked', [ids]);
    return rowCount;
  } finally {
    await client.end();
  }
}

/** Dữ liệu mô phỏng: không có người thật. */
export async function seed(url = databaseUrl) {
  if (process.env.NODE_ENV === 'production') throw new Error('Không nạp dữ liệu mô phỏng vào máy chủ thật.');
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('plasma-seed'))");
    if ((await client.query('SELECT 1 FROM account LIMIT 1')).rowCount) {
      await setDemoPasswords(client);
      await addDemoDevices(client);
      await client.query('COMMIT');
      return false;
    }
    await insert(client, 'department', { code: 'CTCH', name: 'Khoa Chấn thương chỉnh hình (mô phỏng)' });
    await insert(client, 'account', { id: ID.admin, role: 'admin', name: 'Quản trị mô phỏng', username: 'quantri' });
    await insert(client, 'account', { id: ID.doctor1, role: 'doctor', name: 'BS. Mô phỏng Một', username: 'bacsi1', department_code: 'CTCH' });
    await insert(client, 'account', { id: ID.doctor2, role: 'doctor', name: 'BS. Mô phỏng Hai', username: 'bacsi2', department_code: 'CTCH' });

    await insert(client, 'patient', { id: ID.patient1, name: 'Bệnh nhân mô phỏng A', birth_date: '1958-04-12', sex: 'male', phone: '0900000001', doctor_id: ID.doctor1 });
    await insert(client, 'patient', { id: ID.patient2, name: 'Bệnh nhân mô phỏng B', birth_date: '1965-09-30', sex: 'female', phone: '0900000002', doctor_id: ID.doctor2 });
    await insert(client, 'patient', { id: ID.patient3, identity_mode: 'code_only', doctor_id: ID.doctor1 });
    await insert(client, 'patient_demographic', { patient_id: ID.patient3, age: 54, sex: 'unknown', recorded_on: '2026-12-01', recorded_by: ID.doctor1 });
    await insert(client, 'account', { id: ID.patientUser1, role: 'patient', name: 'Bệnh nhân mô phỏng A', username: 'bn001', patient_id: ID.patient1 });
    await insert(client, 'account', { id: ID.patientUser2, role: 'patient', name: 'Bệnh nhân mô phỏng B', username: 'bn002', patient_id: ID.patient2 });
    await insert(client, 'research_consent', { patient_id: ID.patient1, granted: true, method: 'in_app', recorded_by: ID.patientUser1, effective_at: '2026-12-01T02:00:00Z' });

    await insert(client, 'wound', { id: ID.wound1, patient_id: ID.patient1, code: 'VT01', location: 'Cẳng chân trái, mặt trước', start_date: '2026-12-01' });
    await insert(client, 'wound', { id: ID.wound2, patient_id: ID.patient2, code: 'VT01', location: 'Gót chân phải', start_date: '2026-12-02', status: 'paused' });
    await insert(client, 'wound', { id: ID.wound3, patient_id: ID.patient3, code: 'VT01', location: 'Mu bàn tay trái', start_date: '2026-12-01', onset_unknown: true });
    await insert(client, 'wound_cause', { wound_id: ID.wound1, cause_group: 'trauma', subtype: 'laceration', confirmation: 'confirmed', recorded_by: ID.doctor1, recorded_at: '2026-12-01T02:05:00Z' });

    const sets = [
      { n: 1, at: '2026-12-01T02:10:00Z', area: 6.4, aiArea: 6.1, trend: 'insufficient' },
      { n: 2, at: '2026-12-15T02:10:00Z', area: 4.2, aiArea: 4.5, trend: 'improving' },
    ];
    for (const { n, at, area, aiArea, trend } of sets) {
      const imageIds = [1, 2, 3, 4, 5].map((k) => ID[`set${n}img${k}`]);
      await insert(client, 'visit', { id: ID[`visit${n}`], patient_id: ID.patient1, code: `LK0${n}`, started_at: at, started_by: ID.doctor1 });
      await insertCaptureSet(client, { id: ID[`set${n}`], imageIds, patientId: ID.patient1, woundId: ID.wound1, visitId: ID[`visit${n}`], doctorId: ID.doctor1, at });
      await insert(client, 'ai_result', {
        image_id: imageIds[0], kind: 'detection', model: 'mo-phong', model_version: '0', found: true, confidence: 0.9, area_cm2: aiArea,
        output: { hull: HULL }, computed_at: at,
      });
      await insert(client, 'image_label', {
        image_id: imageIds[0], version: 1, image_type: n === 1 ? 'baseline' : 'follow_up', outline: HULL, outline_source: 'ai_edited',
        traits: TRAITS, confidence: 'certain', quality: 'pass', confirmed: true, recorded_by: ID.doctor1, recorded_at: at,
      });
      await insert(client, 'measurement', { image_id: imageIds[0], kind: 'reference', verification: 'match', area_cm2: area, method: 'Thước đo (mô phỏng)', measured_by: ID.doctor1, measured_at: at });
      await insert(client, 'evaluation', {
        id: ID[`evaluation${n}`], patient_id: ID.patient1, wound_id: ID.wound1, visit_id: ID[`visit${n}`], capture_set_id: ID[`set${n}`], image_id: imageIds[0],
        doctor_id: ID.doctor1, updated_by: ID.doctor1, evaluated_at: at, form_kind: 'criteria', catalog_version: 'mo-phong', content: { results: [] },
        area_cm2: area, trend, visible_to_patient: n === 1,
      });
    }
    await insert(client, 'wound_image', imageRow(ID.homePhoto, {
      patient_id: ID.patient1, wound_id: ID.wound1, source: 'patient', captured_at: '2026-12-10T12:00:00Z', uploaded_by: ID.patientUser1,
    }));
    await setDemoPasswords(client);
    await addDemoDevices(client);
    await client.query('COMMIT');
    return true;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.NODE_ENV === 'production') console.log(`Máy chủ thật: không nạp dữ liệu mô phỏng. Đã khóa ${await lockDemo()} tài khoản mô phỏng.`);
  else console.log(await seed() ? 'Đã nạp dữ liệu mô phỏng.' : 'Cơ sở dữ liệu đã có dữ liệu, không nạp thêm.');
}
