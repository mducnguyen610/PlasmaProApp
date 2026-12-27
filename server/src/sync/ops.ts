/** Các loại thay đổi điện thoại gửi được, và phần giữ lại bản ghi không ghi được vào hồ sơ (bảng held_change). */
import { BadRequestException, ConflictException, HttpException, NotFoundException, ValidationPipe } from '@nestjs/common';
import { lockOwnedPatient } from '../access.js';
import type { User } from '../auth/user.js';
import { AckPlan, CreateDeviceEvent, CreateLink, CreatePlan, CreateReport, CreateSession, PushSessionNote, type ResolveHeld } from '../care/dto.js';
import type { CareService, WriteContext } from '../care/service.js';
import { audit, type Queryable } from '../db.js';
import { notify } from '../notifications/notify.js';

export const OPS = {
  'plan.create': [CreatePlan, 'createPlan'],
  'plan.ack': [AckPlan, 'ackPlan'],
  'session.create': [CreateSession, 'createSession'],
  'session.note': [PushSessionNote, 'putNote'],
  'report.create': [CreateReport, 'createReport'],
  'link.create': [CreateLink, 'createLink'],
  'event.create': [CreateDeviceEvent, 'createEvent'],
} as const;
type OpType = keyof typeof OPS;
export const isOp = (type: string): type is OpType => Object.hasOwn(OPS, type);

export interface ChangeInput { changeId: string; type: string; data: object }
/** acceptable: chỉ thiếu xác nhận của bác sĩ, nội dung thì ghi được. */
export const HELD = `p.change_id AS id, p.patient_id AS "patientId", p.type, p.data, p.reason, p.message, p.reason = 'not_holder' AS acceptable, p.received_at AS "receivedAt"`;
/** Sự kiện máy chỉ để theo dõi máy: giữ lại nhưng không đưa cho bác sĩ. */
export const HELD_FOR_DOCTOR = `p.resolution IS NULL AND p.type <> 'event.create'`;

const validator = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });

/** Ghi một thay đổi bằng quyền của tài khoản đã gửi nó. */
export async function applyChange(care: CareService, tx: Queryable, user: User, { changeId, type, data }: ChangeInput, context: WriteContext): Promise<unknown> {
  const [dto, method] = OPS[type as OpType];
  const value = await validator.transform(data, { type: 'body', metatype: dto });
  await tx.query(`SELECT set_config('app.change_id', $1, true), set_config('app.account_id', $2, true)`, [changeId, user.id]);
  return (care[method] as (tx: Queryable, user: User, body: unknown, context: WriteContext) => Promise<unknown>).call(care, tx, user, value, context);
}

export interface Refusal { status: number; reason: string; message: string }
const REASONS: Record<number, string> = { 400: 'invalid', 403: 'forbidden', 404: 'not_found', 409: 'conflict' };
/** Lỗi do nội dung thay đổi. null: lỗi của máy chủ, gửi lại sau thì có thể được. */
export function refusalOf(e: any): Refusal | null {
  if (typeof e?.code === 'string' && /^(22|23)/.test(e.code)) return { status: 400, reason: 'invalid', message: 'Dữ liệu không hợp lệ hoặc không khớp nhau.' };
  if (!(e instanceof HttpException)) return null;
  const body = e.getResponse() as { code?: string; message?: string | string[] };
  // Mảng là danh sách trường sai của bước kiểm định dạng, viết bằng tiếng Anh cho người lập trình.
  return { status: e.getStatus(), reason: body.code ?? REASONS[e.getStatus()] ?? 'invalid', message: typeof body.message === 'string' ? body.message : 'Nội dung bản ghi không đúng định dạng.' };
}

/** Giữ nguyên nội dung điện thoại gửi lên. true: đã nằm ở máy chủ, điện thoại được phép xóa. */
export async function hold(tx: Queryable, user: User, { changeId, type, data }: ChangeInput, { reason, message }: Refusal, skewSec: number | null) {
  const { rowCount } = await tx.query(
    `INSERT INTO held_change (change_id, patient_id, account_id, type, data, reason, message, clock_skew_sec) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING`,
    [changeId, user.patientId, user.id, type, JSON.stringify(data), reason, message, skewSec]);
  if (rowCount && type !== 'event.create') await notify(tx, 'change_held', user.patientId!, changeId);
}

/** Bác sĩ phụ trách nhận bản ghi vào hồ sơ, hoặc ghi lý do không dùng. */
export async function resolveHeld(care: CareService, tx: Queryable, doctor: User, id: string, { action, note }: ResolveHeld) {
  const find = async () => (await tx.query(
    `SELECT h.*, a.username, a.name FROM held_change h JOIN account a ON a.id = h.account_id WHERE h.change_id = $1 FOR UPDATE OF h`, [id])).rows[0];
  const { rows: [target] } = await tx.query('SELECT patient_id FROM held_change WHERE change_id = $1', [id]);
  if (!target) throw new NotFoundException('Không tìm thấy.');
  // Khóa hồ sơ trước như mọi đường ghi khác.
  await lockOwnedPatient(tx, doctor, target.patient_id, { allowArchived: true });
  const held = await find();
  if (held.resolution) throw new ConflictException('Bản ghi này đã được xử lý.');
  if (action === 'dismiss' && !note?.trim()) throw new BadRequestException('Nhập lý do không dùng bản ghi này.');
  if (action === 'accept') {
    const sender: User = { id: held.account_id, role: 'patient', name: held.name, username: held.username, patientId: held.patient_id, sessionId: doctor.sessionId };
    await applyChange(care, tx, sender, { changeId: id, type: held.type, data: held.data }, { skewSec: held.clock_skew_sec, confirmed: true });
  }
  await tx.query('UPDATE held_change SET resolution = $2, resolved_at = now(), resolved_by = $3, note = $4 WHERE change_id = $1',
    [id, action === 'accept' ? 'accepted' : 'dismissed', doctor.id, note?.trim()]);
  await audit(tx, { actorId: doctor.id, action: `held_${action}`, patientId: held.patient_id, targetType: 'held_change', targetId: id, after: note ? { note: note.trim() } : undefined });
}
