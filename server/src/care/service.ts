/** Phác đồ, phiên, báo cáo, nhật ký gửi máy. Mỗi hàm ghi chạy trong giao dịch, dùng chung cho API thường và đồng bộ. */
import { ConflictException, ForbiddenException, BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { assertCanRead, badTime, lockOwnedPatient, notFound, notHolder, outOfScope, today, woundOf } from '../access.js';
import type { User } from '../auth/user.js';
import { closeDraft } from '../drafts/close.js';
import { audit, type Db, type Queryable } from '../db.js';
import { planPhotoCandidates, planProblem, questions, reusableChecks, rules } from '../shared.js';
import { notify } from '../notifications/notify.js';
import type { AckPlan, CreateDeviceEvent, CreateLink, CreatePlan, CreateReport, CreateSession, HandleReport, PlanAction, PushSessionNote } from './dto.js';

export const PLAN = `p.id, p.plan_key AS "planKey", p.version, p.patient_id AS "patientId", p.wound_id AS "woundId", p.status, p.title,
  to_char(p.start_date, 'YYYY-MM-DD') AS "startDate", to_char(p.end_date, 'YYYY-MM-DD') AS "endDate", to_char(p.effective_from, 'YYYY-MM-DD') AS "effectiveFrom",
  p.sessions_per_day AS "sessionsPerDay", p.min_interval_min AS "minIntervalMin", p.duration_sec AS "durationSec", p.dose_level::float8 AS "doseLevel",
  p.treatment_mode AS "treatmentMode", p.phases, p.notes, p.reason, p.created_by AS "createdBy", p.created_at AS "createdAt",
  p.patient_ack_at AS "patientAckAt", p.superseded_by AS "supersededBy", p.ended_at AS "endedAt", p.extensions, p.extra`;
export const SESSION = `p.id, p.device_id AS "deviceId", p.device_session_id AS "deviceSessionId", p.patient_id AS "patientId", p.wound_id AS "woundId", p.plan_id AS "planId",
  p.started_at AS "startedAt", p.ended_at AS "endedAt", p.duration_sec AS "durationSec", p.energy_wh::float8 AS "energyWh", p.status, p.source,
  p.end_state AS "endState", p.stop_cause AS "stopCause", p.received_at AS "receivedAt"`;
export const NOTE = `p.session_id AS "sessionId", p.patient_id AS "patientId", p.pain_before AS "painBefore", p.pain_after AS "painAfter", p.burning, p.stinging,
  p.redness_next_day AS "rednessNextDay", p.swelling_next_day AS "swellingNextDay", p.updated_at AS "updatedAt"`;
export const REPORT = `p.id, p.patient_id AS "patientId", p.kind, p.content, p.pain_level AS "painLevel", p.wound_id AS "woundId", p.device_id AS "deviceId",
  p.occurred_at AS "occurredAt", p.recorded_at AS "recordedAt", p.clock_skew_sec AS "clockSkewSec", p.created_at AS "createdAt", p.handled_at AS "handledAt", p.handled_by AS "handledBy",
  p.plan_id AS "planId", (SELECT t.plan_key FROM treatment_plan t WHERE t.id = p.plan_id) AS "planKey", p.outcome`;
export const LINK = `p.id, p.patient_id AS "patientId", p.plan_id AS "planId", p.device_id AS "deviceId", p.account_id AS "accountId", p.at, p.transport, p.result, p.attempts, p.code`;
export const EVENT = `p.id, p.device_id AS "deviceId", p.patient_id AS "patientId", p.device_session_id AS "deviceSessionId", p.kind, p.code, p.data, p.source, p.at, p.received_at AS "receivedAt"`;

/** Phần đi kèm một lần ghi. skewSec: giờ điện thoại trừ giờ máy chủ. confirmed: bác sĩ phụ trách đã nhận một bản ghi bị giữ lại. */
export interface WriteContext { skewSec?: number | null; confirmed?: boolean }

/** Độ lệch lấy từ header X-Client-Time: giờ điện thoại lúc gửi. Thiếu hoặc sai định dạng thì coi như không biết. */
export function clockSkew(header: string | undefined): number | null {
  const sec = Math.round((Date.parse(header ?? '') - Date.now()) / 1000);
  return Math.abs(sec) < 2 ** 31 ? sec : null;
}

/** Tới ngày thì bản chờ thành bản áp dụng; quá ngày kết thúc thì hết hạn. Gọi trước khi đọc hoặc ghi phác đồ. */
export async function settlePlans(tx: Queryable, patientId: string) {
  // Mọi đường ghi khóa hồ sơ trước khi trigger đồng bộ lấy khóa chung. Ngược thứ tự thì hai giao dịch chờ nhau (deadlock).
  await tx.query('SELECT 1 FROM patient WHERE id = $1 FOR UPDATE', [patientId]);
  const day = today();
  const { rows: due } = await tx.query(
    `SELECT id, plan_key, version FROM treatment_plan WHERE patient_id = $1 AND status = 'scheduled' AND effective_from <= $2 ORDER BY version`,
    [patientId, day],
  );
  for (const v of due) {
    const { rows: older } = await tx.query(
      `WITH old AS (SELECT id, status FROM treatment_plan WHERE plan_key = $1 AND version < $2 AND status IN ('active', 'paused', 'expired', 'scheduled') FOR UPDATE)
       UPDATE treatment_plan t SET status = 'ended', superseded_by = $3 FROM old WHERE t.id = old.id RETURNING old.status`,
      [v.plan_key, v.version, v.id],
    );
    await tx.query('UPDATE treatment_plan SET status = $2 WHERE id = $1', [v.id, older.some((o) => o.status === 'paused') ? 'paused' : 'active']);
    await notify(tx, 'plan_new', patientId, v.id);
  }
  await tx.query(`UPDATE treatment_plan SET status = 'expired' WHERE patient_id = $1 AND status = 'active' AND end_date < $2`, [patientId, day]);
}

/** Chuyển trạng thái tới hạn trước khi đọc nhiều hồ sơ: chỉ khóa hồ sơ có phác đồ tới hạn, mỗi hồ sơ một giao dịch. scope là điều kiện SQL trên pt với tham số $1. */
export async function settleDue(db: Db, scope: string, owner: string | null) {
  const due = await db.query(
    `SELECT DISTINCT t.patient_id AS id FROM treatment_plan t JOIN patient pt ON pt.id = t.patient_id
     WHERE ${scope} AND ((t.status = 'scheduled' AND t.effective_from <= $2) OR (t.status = 'active' AND t.end_date < $2))`, [owner, today()]);
  for (const { id } of due) await db.transaction((tx) => settlePlans(tx, id));
}

/** Câu trả lời phải thuộc bộ câu hỏi, đủ câu bắt buộc. Trả bản đã bỏ câu không còn hiện. */
export function assertAnswers(list: { id: string }[], answers: unknown, day: string): object {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new BadRequestException('Câu trả lời không hợp lệ.');
  const known = new Set(list.map((q) => q.id));
  if (Object.keys(answers).some((id) => !known.has(id))) throw new BadRequestException('Có câu trả lời không thuộc bộ câu hỏi.');
  const [first] = Object.entries(questions.problemsOf(list, answers, day));
  if (first) throw new BadRequestException(`Câu ${first[0]}: ${first[1]}`);
  return questions.cleanAnswers(list, answers);
}

@Injectable()
export class CareService {
  private async plan(tx: Queryable, id: string) {
    const { rows: [plan] } = await tx.query(`SELECT ${PLAN} FROM treatment_plan p WHERE p.id = $1`, [id]);
    return plan;
  }

  async createPlan(tx: Queryable, user: User, body: CreatePlan) {
    const wound = await woundOf(tx, body.woundId);
    const patient = await lockOwnedPatient(tx, user, wound.patient_id, { allowArchived: true });
    await settlePlans(tx, wound.patient_id);
    if (body.id) {
      const existing = await this.plan(tx, body.id);
      if (existing) {
        if (existing.woundId !== body.woundId) throw new ConflictException('Mã phác đồ đã được dùng.');
        await closeDraft(tx, user, body.draft);
        return existing;
      }
    }
    if (patient.archived_at) throw new ForbiddenException('Hồ sơ đã lưu trữ, chỉ xem được.');
    if (wound.status === 'closed') throw new ConflictException('Vết thương đã kết thúc theo dõi.');
    const { rows: versions } = await tx.query('SELECT id, plan_key, version, status FROM treatment_plan WHERE wound_id = $1 AND status <> \'deleted\'', [body.woundId]);
    const open = versions.filter((v) => ['active', 'paused', 'scheduled'].includes(v.status));
    let version = 1;
    let paused = false;
    if (body.planKey) {
      const mine = versions.filter((v) => v.plan_key === body.planKey);
      if (!mine.length) throw notFound();
      if (open.some((v) => v.plan_key !== body.planKey)) throw new ConflictException('Vết thương đang có phác đồ khác.');
      const latest = Math.max(...mine.map((v) => v.version));
      // Hai bác sĩ (hoặc hai máy) sửa cùng một bản gốc: bản đến sau bị từ chối.
      if (body.baseVersion !== latest) throw new ConflictException('Phác đồ đã có phiên bản mới hơn. Tải lại rồi sửa trên bản mới nhất.');
      if (!mine.some((v) => ['active', 'paused', 'scheduled', 'expired'].includes(v.status))) throw new ConflictException('Phác đồ đã kết thúc. Lập phác đồ mới.');
      version = latest + 1;
      paused = mine.some((v) => v.status === 'paused');
    } else if (open.length) {
      throw new ConflictException('Vết thương đang có phác đồ mở. Gửi planKey và baseVersion để tạo phiên bản mới.');
    }
    const day = today();
    const effectiveFrom = version === 1 ? body.startDate : (body.effectiveFrom ?? day);
    if (body.endDate < body.startDate || effectiveFrom > body.endDate) throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu và ngày áp dụng.');
    if (body.endDate < day) throw new BadRequestException('Ngày kết thúc đã qua.');
    await this.assertPlan(tx, wound.patient_id, body);
    await this.assertChecks(tx, body, day);
    if (version === 1) await this.assertBasis(tx, body, day);
    if (version > 1 && effectiveFrom < day) throw new BadRequestException('Ngày bắt đầu áp dụng không được trước hôm nay.');
    const waits = version > 1 && effectiveFrom > day;
    const id = body.id ?? randomUUID();
    const planKey = body.planKey ?? randomUUID();
    if (version > 1) {
      // Bản chờ cũ luôn bị thay; bản đang áp dụng chỉ bị thay khi bản mới áp dụng ngay.
      await tx.query(
        `UPDATE treatment_plan SET status = 'ended', superseded_by = $2 WHERE plan_key = $1 AND status = ANY ($3)`,
        [planKey, id, waits ? ['scheduled'] : ['scheduled', 'active', 'paused', 'expired']],
      );
    }
    await tx.query(
      `INSERT INTO treatment_plan (id, plan_key, version, patient_id, wound_id, status, title, start_date, end_date, effective_from,
         sessions_per_day, min_interval_min, duration_sec, dose_level, treatment_mode, phases, notes, reason, created_by, extra)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)`,
      [id, planKey, version, wound.patient_id, body.woundId, waits ? 'scheduled' : paused ? 'paused' : 'active', body.title, body.startDate, body.endDate, effectiveFrom,
        body.sessionsPerDay, body.minIntervalMin, body.durationSec, body.doseLevel, body.treatmentMode, body.phases && JSON.stringify(body.phases), body.notes ?? '', body.reason, user.id, body.extra && JSON.stringify(body.extra)],
    );
    // Bản chờ chưa hiện với bệnh nhân: tới ngày áp dụng settlePlans mới báo.
    if (!waits) await notify(tx, 'plan_new', wound.patient_id, id);
    await audit(tx, { actorId: user.id, action: 'plan_create', patientId: wound.patient_id, targetType: 'treatment_plan', targetId: id });
    await closeDraft(tx, user, body.draft);
    return this.plan(tx, id);
  }

  /** Thông số có trên máy và lịch không mâu thuẫn: cùng quy tắc với màn kê (src/lib/plan/planRules.ts). */
  private async assertPlan(tx: Queryable, patientId: string, plan: Record<string, any>) {
    const { rows: [device] } = await tx.query('SELECT d.model FROM device_assignment a JOIN device d ON d.id = a.device_id WHERE a.patient_id = $1 AND a.returned_at IS NULL', [patientId]);
    const problem = planProblem(plan, device?.model);
    if (problem) throw new BadRequestException(problem);
  }

  /** Các câu trước khi kê: trả lời đủ, hoặc dùng lại của phiên bản trước khi liều và lịch không đổi. */
  private async assertChecks(tx: Queryable, body: CreatePlan, day: string) {
    const { rows: [wound] } = await tx.query('SELECT location_code AS "locationCode" FROM wound WHERE id = $1', [body.woundId]);
    const { checks, checksFrom } = body.extra ?? {};
    if (checksFrom == null) {
      if (checks == null) throw new BadRequestException('Trả lời các câu trước khi kê.');
      assertAnswers(questions.planQuestions(wound), checks, day);
      return;
    }
    const { rows } = await tx.query(`SELECT ${PLAN} FROM treatment_plan p WHERE p.plan_key = $1 AND p.status <> 'deleted'`, [body.planKey]);
    const plans = rows.map(({ extra, planKey, ...p }) => ({ ...extra, ...p, protocolId: planKey }));
    if (reusableChecks(body, plans, body.planKey, wound, day)?.version !== checksFrom) throw new BadRequestException('Liều hoặc tần suất đã đổi. Trả lời lại các câu trước khi kê.');
  }

  /** Phác đồ mới cần ảnh của chính vết đó, chụp hôm nay, chất lượng Đạt. */
  private async assertBasis(tx: Queryable, body: CreatePlan, day: string) {
    const { rows } = await tx.query(
      `SELECT id, wound_id AS "woundId", marks, capture, to_char(coalesce(captured_at, uploaded_at) AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS "captureDate",
         uploaded_at::text AS "uploadDate" FROM wound_image WHERE id::text = $1`, [String(body.extra?.basisImageId ?? '')]);
    if (!planPhotoCandidates(rows.map(({ marks, ...i }) => ({ ...marks, ...i })), body.woundId, day).length) throw new BadRequestException('Hãy chọn một ảnh đạt của vết thương, chụp hôm nay.');
  }

  async changePlan(tx: Queryable, user: User, id: string, body: PlanAction) {
    const found = await this.plan(tx, id);
    if (!found) throw notFound();
    await lockOwnedPatient(tx, user, found.patientId);
    await settlePlans(tx, found.patientId);
    const plan = await this.plan(tx, id);
    const { rows: [{ latest }] } = await tx.query('SELECT max(version) AS latest FROM treatment_plan WHERE plan_key = $1', [plan.planKey]);
    if (plan.status === 'deleted') throw new ConflictException('Phác đồ đã xóa.');
    // Bệnh nhân không thấy bản chờ, nên việc chỉ đụng bản đó thì không báo. Xóa và kết thúc áp dụng cho mọi phiên bản.
    const { rowCount: visible } = await tx.query(
      `SELECT 1 FROM treatment_plan WHERE plan_key = $1 AND status IN ('active', 'paused', 'expired') AND (id = $2 OR $3) LIMIT 1`, [plan.planKey, id, ['delete', 'end'].includes(body.action)]);
    if (body.action === 'extend') {
      const open = ['active', 'paused', 'expired'].includes(plan.status);
      const why = plan.version !== latest && plan.status !== 'active' && plan.status !== 'paused' ? 'Chỉ gia hạn phiên bản đang áp dụng.'
        : !open ? 'Chỉ gia hạn phác đồ đang hoạt động, tạm dừng hoặc hết hạn.'
        : !body.toEnd ? 'Thiếu ngày kết thúc mới.'
        : body.toEnd <= plan.endDate ? 'Ngày kết thúc mới phải sau ngày kết thúc hiện tại.'
        : plan.status === 'expired' && body.toEnd < today() ? 'Phác đồ đã hết hạn: ngày kết thúc mới phải từ hôm nay trở đi.' : null;
      if (why) throw new ConflictException(why);
      // Bản đang hiệu lực và bản chờ áp dụng cùng đổi ngày kết thúc.
      const { rows: targets } = await tx.query(
        `SELECT ${PLAN} FROM treatment_plan p WHERE p.plan_key = $1 AND (p.id = $2 OR p.status = 'scheduled') AND p.end_date < $3`, [plan.planKey, id, body.toEnd]);
      for (const v of targets) {
        const phases = v.phases?.length ? v.phases.map((ph: object, i: number, all: object[]) => (i === all.length - 1 ? { ...ph, to: body.toEnd } : ph)) : v.phases;
        await this.assertPlan(tx, plan.patientId, { ...v, endDate: body.toEnd, phases });
        const extension = { at: new Date().toISOString(), by: user.id, fromEnd: v.endDate, toEnd: body.toEnd, reason: body.reason.trim() };
        await tx.query(`UPDATE treatment_plan SET end_date = $2, phases = $3, extensions = extensions || $4::jsonb, status = CASE WHEN status = 'expired' THEN 'active' ELSE status END WHERE id = $1`,
          [v.id, body.toEnd, phases && JSON.stringify(phases), JSON.stringify(extension)]);
      }
    } else if (body.action === 'delete') {
      const { rowCount: used } = await tx.query(
        `SELECT 1 FROM treatment_plan p WHERE p.plan_key = $1 AND (EXISTS (SELECT 1 FROM treatment_session s WHERE s.plan_id = p.id) OR EXISTS (SELECT 1 FROM device_link_log l WHERE l.plan_id = p.id))`, [plan.planKey]);
      if (used) throw new ConflictException('Phác đồ đã nạp xuống máy hoặc đã có phiên nên không xóa được. Kết thúc phác đồ thay vì xóa.');
      await tx.query(`UPDATE treatment_plan SET status = 'deleted' WHERE plan_key = $1`, [plan.planKey]);
    } else if (body.action === 'end') {
      const { rowCount } = await tx.query(`UPDATE treatment_plan SET status = 'ended', ended_at = now() WHERE plan_key = $1 AND status <> 'ended'`, [plan.planKey]);
      if (!rowCount) throw new ConflictException('Phác đồ đã kết thúc.');
    } else {
      const from = body.action === 'pause' ? 'active' : 'paused';
      if (plan.version !== latest || plan.status !== from) throw new ConflictException(body.action === 'pause' ? 'Chỉ tạm dừng phác đồ đang áp dụng.' : 'Phác đồ không ở trạng thái tạm dừng.');
      // Phác đồ lập trước khi có quy tắc này có thể thiếu liều: không cho chạy lại, bác sĩ tạo phiên bản mới.
      if (body.action === 'resume') await this.assertPlan(tx, plan.patientId, plan);
      await tx.query('UPDATE treatment_plan SET status = $2 WHERE id = $1', [id, body.action === 'pause' ? 'paused' : 'active']);
    }
    if (visible) await notify(tx, 'plan_changed', plan.patientId, id);
    await audit(tx, { actorId: user.id, action: `plan_${body.action}`, patientId: plan.patientId, targetType: 'treatment_plan', targetId: id, after: { reason: body.reason } });
    return this.plan(tx, id);
  }

  async ackPlan(tx: Queryable, user: User, body: AckPlan) {
    const found = await this.plan(tx, body.planId);
    if (!found) throw notFound();
    if (user.role !== 'patient' || user.patientId !== found.patientId) throw outOfScope();
    await settlePlans(tx, found.patientId);
    const plan = await this.plan(tx, body.planId);
    if (plan.status !== 'active' && plan.status !== 'paused') throw new ConflictException('Phiên bản này không còn áp dụng.');
    if ((await this.openWrongWound(tx, plan.planKey)).length) throw new ConflictException('Bạn đã báo phác đồ này không đúng vết thương. Hãy chờ bác sĩ trả lời.');
    const unread = plan.extensions.some((e: { ackAt?: string }) => !e.ackAt);
    if (!plan.patientAckAt || unread) {
      const at = new Date().toISOString();
      await tx.query('UPDATE treatment_plan SET patient_ack_at = coalesce(patient_ack_at, now()), extensions = $2::jsonb WHERE id = $1',
        [body.planId, JSON.stringify(plan.extensions.map((e: { ackAt?: string }) => (e.ackAt ? e : { ...e, ackAt: at })))]);
      await audit(tx, { actorId: user.id, action: 'plan_ack', patientId: plan.patientId, targetType: 'treatment_plan', targetId: body.planId });
    }
    return this.plan(tx, body.planId);
  }

  /** Báo cáo sai vết chưa được trả lời, tính cho mọi phiên bản của phác đồ. */
  private async openWrongWound(tx: Queryable, planKey: string): Promise<string[]> {
    const { rows } = await tx.query(
      `SELECT r.id FROM symptom_report r JOIN treatment_plan t ON t.id = r.plan_id WHERE t.plan_key = $1 AND r.handled_at IS NULL ORDER BY r.created_at`, [planKey]);
    return rows.map((r) => r.id);
  }

  private ownPatient(user: User) {
    if (user.role !== 'patient' || !user.patientId) throw new ForbiddenException('Chỉ bệnh nhân ghi được cho hồ sơ của mình.');
    return user.patientId;
  }

  /** Bệnh nhân có giữ máy lúc đó không. Đồng hồ điện thoại có thể lệch máy chủ: chấp nhận sai số 5 phút. */
  private async held(tx: Queryable, deviceId: string, patientId: string, at: string) {
    const { rowCount } = await tx.query(
      `SELECT 1 FROM device_assignment WHERE device_id = $1 AND patient_id = $2 AND assigned_at <= $3::timestamptz + interval '5 minutes' AND (returned_at IS NULL OR returned_at > $3::timestamptz - interval '5 minutes')`,
      [deviceId, patientId, at]);
    return !!rowCount;
  }

  async createEvent(tx: Queryable, user: User, body: CreateDeviceEvent, { confirmed }: WriteContext = {}) {
    const patientId = this.ownPatient(user);
    const values = Object.values(body.data ?? {});
    if (values.length > 30 || values.some((v) => !['number', 'boolean'].includes(typeof v) && !(typeof v === 'string' && v.length <= 200))) throw new BadRequestException('Thông số của sự kiện không hợp lệ.');
    if (body.kind === 'reading' && !values.length) throw new BadRequestException('Thiếu thông số.');
    await tx.query('SELECT 1 FROM patient WHERE id = $1 FOR UPDATE', [patientId]);
    const read = async () => (await tx.query(`SELECT ${EVENT} FROM device_event p WHERE p.id = $1`, [body.id])).rows[0];
    const existing = await read();
    if (existing) {
      if (existing.patientId !== patientId) throw new ConflictException('Mã sự kiện đã được dùng.');
      return existing;
    }
    if (!confirmed && !(await this.held(tx, body.deviceId, patientId, body.at))) throw notHolder('Máy này không được giao cho bệnh nhân lúc sự kiện xảy ra.');
    await tx.query(
      `INSERT INTO device_event (id, device_id, patient_id, device_session_id, kind, code, data, source, at, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, least($9::timestamptz, now() + interval '10 minutes'), $10)`,
      [body.id, body.deviceId, patientId, body.deviceSessionId, body.kind, body.code, body.data && JSON.stringify(body.data), body.source, body.at, user.id]);
    if (body.kind === 'device_error') await notify(tx, 'device_error', patientId, body.id);
    return read();
  }

  async createSession(tx: Queryable, user: User, body: CreateSession, { confirmed }: WriteContext = {}) {
    const patientId = this.ownPatient(user);
    const problem = rules.sessionProblem(body, Date.now());
    if (problem) throw badTime(problem);
    // Khóa hồ sơ rồi tới máy, cùng thứ tự với lúc giao máy. Hai lần gửi cùng lúc không tạo hai bản ghi.
    await tx.query('SELECT 1 FROM patient WHERE id = $1 FOR UPDATE', [patientId]);
    const { rows: [device] } = await tx.query('SELECT id FROM device WHERE id = $1 FOR UPDATE', [body.deviceId]);
    if (!device) throw notFound();
    const { rows: [existing] } = await tx.query(`SELECT ${SESSION} FROM treatment_session p WHERE p.device_id = $1 AND p.device_session_id = $2`, [body.deviceId, body.deviceSessionId]);
    if (existing) {
      if (existing.patientId !== patientId) throw outOfScope();
      // Lần ghi trước mất kết nối giữa phiên; nay máy đã báo kết thúc.
      if (existing.status !== 'unknown' || body.status === 'unknown') return existing;
      await tx.query('UPDATE treatment_session SET status = $2, ended_at = $3, duration_sec = $4, energy_wh = $5, end_state = $6, stop_cause = $7 WHERE id = $1',
        [existing.id, body.status, body.endedAt, body.durationSec, body.energyWh, body.endState, body.stopCause]);
      await audit(tx, { actorId: user.id, action: 'session_complete', patientId, targetType: 'treatment_session', targetId: existing.id });
      return (await tx.query(`SELECT ${SESSION} FROM treatment_session p WHERE p.id = $1`, [existing.id])).rows[0];
    }
    if (!confirmed && !(await this.held(tx, body.deviceId, patientId, body.startedAt))) throw notHolder('Máy này không được giao cho bệnh nhân lúc phiên bắt đầu.');
    let woundId = body.woundId;
    if (body.planId) {
      const plan = await this.plan(tx, body.planId);
      if (!plan || plan.patientId !== patientId) throw notFound();
      if (woundId && woundId !== plan.woundId) throw new BadRequestException('Phác đồ không thuộc vết thương này.');
      woundId = plan.woundId;
    }
    const id = body.id ?? randomUUID();
    await tx.query(
      `INSERT INTO treatment_session (id, device_id, device_session_id, patient_id, wound_id, plan_id, started_at, ended_at, duration_sec, energy_wh, status, source, end_state, stop_cause)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [id, body.deviceId, body.deviceSessionId, patientId, woundId, body.planId, body.startedAt, body.endedAt, body.durationSec, body.energyWh, body.status, body.source, body.endState, body.stopCause],
    );
    await audit(tx, { actorId: user.id, action: 'session_create', patientId, targetType: 'treatment_session', targetId: id });
    return (await tx.query(`SELECT ${SESSION} FROM treatment_session p WHERE p.id = $1`, [id])).rows[0];
  }

  async putNote(tx: Queryable, user: User, body: PushSessionNote) {
    const patientId = this.ownPatient(user);
    await tx.query('SELECT 1 FROM patient WHERE id = $1 FOR UPDATE', [patientId]);
    const { rows: [session] } = await tx.query('SELECT patient_id FROM treatment_session WHERE id = $1', [body.sessionId]);
    if (!session) throw notFound();
    if (session.patient_id !== patientId) throw outOfScope();
    await tx.query(
      `INSERT INTO session_note (session_id, patient_id, pain_before, pain_after, burning, stinging, redness_next_day, swelling_next_day)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (session_id) DO UPDATE SET pain_before = $3, pain_after = $4, burning = $5, stinging = $6, redness_next_day = $7, swelling_next_day = $8, updated_at = now()`,
      [body.sessionId, patientId, body.painBefore, body.painAfter, body.burning, body.stinging, body.rednessNextDay, body.swellingNextDay],
    );
    await audit(tx, { actorId: user.id, action: 'session_note', patientId, targetType: 'treatment_session', targetId: body.sessionId });
    return (await tx.query(`SELECT ${NOTE} FROM session_note p WHERE p.session_id = $1`, [body.sessionId])).rows[0];
  }

  async createReport(tx: Queryable, user: User, body: CreateReport, { skewSec }: WriteContext = {}) {
    const patientId = this.ownPatient(user);
    await tx.query('SELECT 1 FROM patient WHERE id = $1 FOR UPDATE', [patientId]);
    const read = async (id: string) => (await tx.query(`SELECT ${REPORT} FROM symptom_report p WHERE p.id = $1`, [id])).rows[0];
    if (body.id) {
      const existing = await read(body.id);
      if (existing) {
        if (existing.patientId !== patientId) throw new ConflictException('Mã báo cáo đã được dùng.');
        return existing;
      }
    }
    if (body.woundId && (await woundOf(tx, body.woundId)).patient_id !== patientId) throw outOfScope();
    if ((body.kind === 'wrong_wound') !== !!body.planId) throw new BadRequestException('Chỉ báo cáo phác đồ sai vết mới kèm mã phác đồ, và phải có mã đó.');
    let woundId = body.woundId;
    if (body.planId) {
      // Nhận cả khi phác đồ vừa kết thúc hoặc vừa có phiên bản mới: báo cáo có thể gửi muộn vì mất mạng.
      const plan = await this.plan(tx, body.planId);
      if (!plan || plan.patientId !== patientId) throw notFound();
      if (woundId && woundId !== plan.woundId) throw new BadRequestException('Phác đồ không thuộc vết thương này.');
      woundId = plan.woundId;
    }
    const id = body.id ?? randomUUID();
    // Sự cố thiết bị gắn máy đang giữ lúc báo; không giữ máy nào thì để trống.
    await tx.query(
      `INSERT INTO symptom_report (id, patient_id, kind, content, pain_level, wound_id, occurred_at, recorded_at, clock_skew_sec, plan_id, device_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $3 = 'device' THEN (SELECT device_id FROM device_assignment WHERE patient_id = $2 AND returned_at IS NULL) END)`,
      [id, patientId, body.kind, body.content, body.painLevel, woundId, body.occurredAt, body.recordedAt, skewSec, body.planId],
    );
    await notify(tx, 'report_new', patientId, id);
    await audit(tx, { actorId: user.id, action: 'report_create', patientId, targetType: 'symptom_report', targetId: id });
    return read(id);
  }

  async handleReport(tx: Queryable, user: User, id: string, { outcome }: Pick<HandleReport, 'outcome'>) {
    const read = async () => (await tx.query(`SELECT ${REPORT} FROM symptom_report p WHERE p.id = $1`, [id])).rows[0];
    const found = await read();
    if (!found) throw notFound();
    await lockOwnedPatient(tx, user, found.patientId, { allowArchived: true });
    const report = await read();
    if (report.kind === 'wrong_wound') {
      if (!outcome) throw new BadRequestException('Chọn phác đồ sai vết hay đúng vết. Nếu không thấy hai lựa chọn này, hãy cập nhật ứng dụng.');
      if (!report.handledAt) await this.answerWrongWound(tx, user, report, outcome);
      else if (report.outcome !== outcome) throw new ConflictException('Báo cáo này đã được trả lời khác. Tải lại để xem.');
    } else if (outcome) {
      throw new BadRequestException('Chỉ báo cáo phác đồ sai vết mới có câu trả lời này.');
    } else if (!report.handledAt) {
      await tx.query('UPDATE symptom_report SET handled_at = now(), handled_by = $2 WHERE id = $1', [id, user.id]);
      await audit(tx, { actorId: user.id, action: 'report_handled', patientId: report.patientId, targetType: 'symptom_report', targetId: id });
    }
    return read();
  }

  /** Một câu trả lời áp dụng cho mọi báo cáo sai vết còn mở của phác đồ. Sai vết thì kết thúc phác đồ trong cùng giao dịch. */
  private async answerWrongWound(tx: Queryable, user: User, report: { id: string; patientId: string; planId: string; planKey: string }, outcome: 'plan_wrong' | 'plan_correct') {
    await settlePlans(tx, report.patientId);
    const ids = await this.openWrongWound(tx, report.planKey);
    await tx.query('UPDATE symptom_report SET handled_at = now(), handled_by = $2, outcome = $3 WHERE id = ANY ($1::uuid[])', [ids, user.id, outcome]);
    for (const targetId of ids) await audit(tx, { actorId: user.id, action: 'report_handled', patientId: report.patientId, targetType: 'symptom_report', targetId, after: { outcome } });
    if (outcome === 'plan_wrong') {
      const { rowCount } = await tx.query(
        `UPDATE treatment_plan SET status = 'ended', ended_at = now() WHERE plan_key = $1 AND status IN ('scheduled', 'active', 'paused', 'expired')`, [report.planKey]);
      if (rowCount) await audit(tx, { actorId: user.id, action: 'plan_end', patientId: report.patientId, targetType: 'treatment_plan', targetId: report.planId, after: { reason: 'Bệnh nhân báo phác đồ không đúng vết thương', reportId: report.id } });
    }
    await notify(tx, 'report_answered', report.patientId, report.id);
  }

  async createLink(tx: Queryable, user: User, body: CreateLink, { confirmed }: WriteContext = {}) {
    const plan = await this.plan(tx, body.planId);
    if (!plan) throw notFound();
    assertCanRead(user, plan.patientId);
    if (user.role === 'doctor') await lockOwnedPatient(tx, user, plan.patientId);
    else await tx.query('SELECT 1 FROM patient WHERE id = $1 FOR UPDATE', [plan.patientId]);
    const read = async (id: string) => (await tx.query(`SELECT ${LINK} FROM device_link_log p WHERE p.id = $1`, [id])).rows[0];
    if (body.id) {
      const existing = await read(body.id);
      if (existing) {
        if (existing.patientId !== plan.patientId) throw new ConflictException('Mã nhật ký đã được dùng.');
        return existing;
      }
    }
    const at = body.at ?? new Date().toISOString();
    const problem = rules.timeProblem(at, Date.now(), 'Giờ nạp máy');
    if (problem) throw badTime(problem);
    if (!confirmed && !(await this.held(tx, body.deviceId, plan.patientId, at))) throw notHolder('Máy này không được giao cho bệnh nhân lúc nạp phác đồ.');
    const id = body.id ?? randomUUID();
    await tx.query(
      `INSERT INTO device_link_log (id, patient_id, plan_id, device_id, account_id, transport, result, attempts, code, at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, plan.patientId, body.planId, body.deviceId, user.id, body.transport, body.result, body.attempts, body.code, at],
    );
    return read(id);
  }
}
