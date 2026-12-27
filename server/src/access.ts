import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { User } from './auth/user.js';
import type { Queryable } from './db.js';

export const notFound = () => new NotFoundException('Không tìm thấy.');
/** Bản ghi của người khác: trả lời như không tồn tại, nhưng ghi nhật ký. */
export class OutOfScope extends NotFoundException {}
export const outOfScope = () => new OutOfScope('Không tìm thấy.');
export const stale = () => new ConflictException('Dữ liệu đã được người khác sửa. Tải lại rồi thử lại.');

/** Lý do từ chối cho máy đọc, đi kèm câu cho người đọc. */
export const badTime = (message: string) => new BadRequestException({ statusCode: 400, code: 'bad_time', message });
export const notHolder = (message: string) => new ForbiddenException({ statusCode: 403, code: 'not_holder', message });

/** Đọc: bác sĩ xem mọi hồ sơ, bệnh nhân chỉ hồ sơ của mình (hồ sơ khác coi như không có). Mọi đường đọc phải gọi để có nhật ký xem. */
export function assertCanRead(user: User, patientId: string) {
  if (user.role === 'patient' && user.patientId !== patientId) throw outOfScope();
  if (user.role === 'admin') throw new ForbiddenException('Quản trị viên không mở được hồ sơ lâm sàng.');
  user.viewed = patientId;
}

/**
 * Ghi: chỉ bác sĩ phụ trách, hồ sơ chưa lưu trữ. Gọi trong giao dịch: khóa dòng hồ sơ để việc đổi bác sĩ
 * hoặc lưu trữ không chen vào giữa lúc đang ghi, và để mã VT, LK không bị cấp trùng.
 */
export async function lockOwnedPatient(tx: Queryable, user: User, patientId: string, { allowArchived = false } = {}) {
  const { rows: [patient] } = await tx.query('SELECT * FROM patient WHERE id = $1 FOR UPDATE', [patientId]);
  if (!patient) throw notFound();
  if (user.role !== 'doctor' || patient.doctor_id !== user.id) throw new ForbiddenException('Chỉ bác sĩ phụ trách được thực hiện.');
  if (!allowArchived) assertNotArchived(patient);
  return patient;
}

export function assertNotArchived(patient: { archived_at: Date | null }) {
  if (patient.archived_at) throw new ForbiddenException('Hồ sơ đã lưu trữ, chỉ xem được.');
}

export async function woundOf(tx: Queryable, woundId: string): Promise<{ id: string; patient_id: string; status: string }> {
  const { rows: [wound] } = await tx.query('SELECT id, patient_id, status FROM wound WHERE id = $1', [woundId]);
  if (!wound) throw notFound();
  return wound;
}

/** Mã kế tiếp trong một hồ sơ: VT01, VT02... hoặc LK01, LK02... Phải đã khóa dòng hồ sơ. */
export async function nextCode(tx: Queryable, table: 'wound' | 'visit', prefix: 'VT' | 'LK', patientId: string) {
  const { rows: [r] } = await tx.query(`SELECT coalesce(max(substring(code FROM '[0-9]+')::int), 0) + 1 AS n FROM ${table} WHERE patient_id = $1`, [patientId]);
  return prefix + String(r.n).padStart(2, '0');
}

/** Ngày hôm nay theo giờ Việt Nam. */
export const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
