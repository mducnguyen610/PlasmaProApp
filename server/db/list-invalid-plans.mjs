/**
 * Liệt kê phác đồ đang mở không đạt quy tắc thông số và lịch (src/lib/plan/planRules.ts). Chỉ đọc. Chạy trước khi cập nhật máy chủ:
 *   node db/list-invalid-plans.mjs
 * Phác đồ trong danh sách vẫn tạm dừng, kết thúc được; muốn dùng tiếp thì bác sĩ tạo phiên bản mới có đủ thông số.
 */
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { planProblem } from '../../src/lib/plan/planRules.ts';
import { databaseUrl } from './config.mjs';

export async function invalidPlans(url = databaseUrl) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const { rows } = await client.query(`
      SELECT t.id, p.code AS "patientCode", t.version, t.status, t.start_date::text AS "startDate", t.end_date::text AS "endDate", t.phases, t.sessions_per_day AS "sessionsPerDay",
        t.min_interval_min AS "minIntervalMin", t.duration_sec AS "durationSec", t.dose_level::float8 AS "doseLevel", t.treatment_mode AS "treatmentMode", d.model
      FROM treatment_plan t JOIN patient p ON p.id = t.patient_id
        LEFT JOIN device_assignment a ON a.patient_id = p.id AND a.returned_at IS NULL LEFT JOIN device d ON d.id = a.device_id
      WHERE t.status IN ('active', 'paused', 'scheduled') ORDER BY p.code, t.version`);
    return rows.flatMap(({ model, ...plan }) => {
      const problem = planProblem(plan, model ?? undefined);
      return problem ? [{ id: plan.id, patientCode: plan.patientCode, version: plan.version, status: plan.status, problem }] : [];
    });
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = await invalidPlans();
  for (const p of found) console.log(`${p.patientCode}, phiên bản ${p.version} (${p.status}): ${p.problem}`);
  console.log(found.length ? `${found.length} phác đồ cần bác sĩ tạo phiên bản mới.` : 'Mọi phác đồ đang mở đều đạt.');
}
