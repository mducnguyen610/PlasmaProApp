import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { User } from '../auth/user.js';
import { Db } from '../db.js';

/**
 * Quyền xem theo src/lib của ứng dụng:
 * - Bác sĩ: xem mọi hồ sơ và lịch sử, chỉ bác sĩ phụ trách được sửa (CN1 H9).
 * - Bệnh nhân: chỉ hồ sơ của mình. Hồ sơ người khác trả 404 để không lộ là hồ sơ có tồn tại.
 * - Quản trị viên: chỉ thấy mã hồ sơ, không mở được hồ sơ lâm sàng.
 */
@Injectable()
export class PatientsService {
  constructor(private readonly db: Db) {}

  list(user: User) {
    if (user.role === 'admin') {
      return this.db.query('SELECT id, code, doctor_id AS "doctorId", archived_at AS "archivedAt" FROM patient ORDER BY code');
    }
    const columns = 'id, code, name, doctor_id AS "doctorId", archived_at AS "archivedAt"';
    if (user.role === 'patient') return this.db.query(`SELECT ${columns} FROM patient WHERE id = $1`, [user.patientId]);
    return this.db.query(`SELECT ${columns}, doctor_id = $1 AS "canEdit" FROM patient ORDER BY code`, [user.id]);
  }

  async get(user: User, id: string) {
    this.assertVisible(user, id);
    const [patient] = await this.db.query(
      `SELECT id, code, identity_mode AS "identityMode", name, to_char(birth_date, 'YYYY-MM-DD') AS "birthDate", birth_year AS "birthYear",
              sex, phone, doctor_id AS "doctorId", archived_at AS "archivedAt", version
       FROM patient WHERE id = $1`,
      [id],
    );
    if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ.');
    const wounds = await this.db.query(
      `SELECT id, code, location, to_char(start_date, 'YYYY-MM-DD') AS "startDate", status, version FROM wound WHERE patient_id = $1 ORDER BY code`,
      [id],
    );
    return { ...patient, canEdit: user.role === 'doctor' && patient.doctorId === user.id && !patient.archivedAt, wounds };
  }

  /** Chỉ bác sĩ phụ trách, hồ sơ chưa lưu trữ. */
  async assertOwner(user: User, id: string) {
    const [patient] = await this.db.query('SELECT doctor_id, archived_at FROM patient WHERE id = $1', [id]);
    if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ.');
    if (patient.doctor_id !== user.id) throw new ForbiddenException('Chỉ bác sĩ phụ trách được thực hiện.');
    if (patient.archived_at) throw new ForbiddenException('Hồ sơ đã lưu trữ, chỉ xem được.');
  }

  private assertVisible(user: User, id: string) {
    if (user.role === 'patient' && user.patientId !== id) throw new NotFoundException('Không tìm thấy hồ sơ.');
  }
}
