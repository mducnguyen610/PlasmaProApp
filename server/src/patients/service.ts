import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { assertCanRead, lockOwnedPatient, nextCode, stale, today } from '../access.js';
import type { User } from '../auth/user.js';
import { audit, Db, type Queryable } from '../db.js';
import { LINK, NOTE, PLAN, REPORT, SESSION, settleDue, settlePlans } from '../care/service.js';
import { CLINICAL_FORM } from '../clinical/controller.js';
import { EVALUATION_COLUMNS } from '../evaluations/controller.js';
import { IMAGE_COLUMNS, IMAGE_FROM } from '../images/service.js';
import { LABEL_BLOCKERS, LATEST_LABEL, USE_BLOCKERS } from '../research/labels.js';
import { WOUND_COLUMNS } from '../wounds/columns.js';
import { logView } from '../views.js';
import { HELD, HELD_FOR_DOCTOR } from '../sync/ops.js';
import { SUMMARY, SUMMARY_SKIPS } from './summary.js';
import type { AddDemographic, ArchivePatient, CreatePatient, UpdatePatient } from './dto.js';

// Cùng cách so khớp với normalizeName, normalizePhone trong src/lib/patient/patientIdentity.ts.
const normalizeName = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ');
const normalizePhone = (s: string) => s.replace(/\s/g, '');

const RECORD = `SELECT p.id, p.code, p.research_code AS "researchCode", p.identity_mode AS "identityMode", p.name, to_char(p.birth_date, 'YYYY-MM-DD') AS "birthDate", p.birth_year AS "birthYear",
    p.sex, p.phone, p.doctor_id AS "doctorId", p.created_at AS "createdAt", p.version,
    p.archived_at AS "archivedAt", p.archived_by AS "archivedBy", p.archive_reason AS "archiveReason", to_char(p.archive_effective_date, 'YYYY-MM-DD') AS "archiveEffectiveDate",
    (SELECT c.granted FROM patient_consent_current c WHERE c.patient_id = p.id) AS "researchConsent",
    (SELECT c.effective_at FROM patient_consent_current c WHERE c.patient_id = p.id) AS "consentAt",
    ARRAY(SELECT json_build_object('age', d.age, 'sex', d.sex, 'date', d.recorded_on, 'by', d.recorded_by) FROM patient_demographic d WHERE d.patient_id = p.id ORDER BY d.id) AS demographics,
    ARRAY(SELECT json_build_object('id', e.id, 'kind', e.kind, 'woundId', e.wound_id, 'at', e.recorded_at, 'by', e.recorded_by, 'byName', a.name, 'reason', e.reason, 'note', e.note,
      'effectiveDate', e.effective_date, 'before', e.before, 'undoOf', e.undo_of) FROM tracking_event e JOIN account a ON a.id = e.recorded_by WHERE e.patient_id = p.id ORDER BY e.seq) AS tracking,
    ARRAY(SELECT row_to_json(x) FROM (SELECT ${WOUND_COLUMNS} FROM wound WHERE patient_id = p.id ORDER BY code) x) AS wounds
  FROM patient p`;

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

  /**
   * Mọi hồ sơ bác sĩ đang phụ trách, kể cả đã lưu trữ, đủ nội dung như get() kèm lượt khám, ảnh, phiếu, phác đồ, phiên.
   * summary: bản gọn cho danh sách (summary.ts), mở hồ sơ nào thì gọi record().
   */
  async mine(user: User, summary = false) {
    await settleDue(this.db, 'pt.doctor_id = $1', user.id);
    await logView(this.db, user, 'record_list');
    const ids = await this.db.query('SELECT id FROM patient WHERE doctor_id = $1', [user.id]);
    return this.db.transaction((tx) => this.records(tx, ids.map((r) => r.id), summary));
  }

  /** Một hồ sơ đủ nội dung, cùng dạng với một phần tử của mine(). */
  async record(user: User, id: string) {
    assertCanRead(user, id);
    await settleDue(this.db, 'pt.id = $1', id);
    const [record] = await this.db.transaction((tx) => this.records(tx, [id]));
    if (!record) throw new NotFoundException('Không tìm thấy hồ sơ.');
    return record;
  }

  /**
   * Phần bệnh nhân cần để đọc phác đồ, nạp xuống máy và xem phiên, cùng dạng ServerRecord.
   * Không có ảnh, phiếu, câu hỏi lâm sàng, lịch sử theo dõi và phiên bản phác đồ chưa tới ngày áp dụng.
   */
  async own(user: User) {
    return this.db.transaction(async (tx) => {
      await settlePlans(tx, user.patientId!);
      const [record] = await this.records(tx, [user.patientId!]);
      if (!record) throw new NotFoundException('Không tìm thấy hồ sơ.');
      const hidden = ['visits', 'captureSets', 'images', 'evaluations', 'evaluationRevisions', 'clinicalForms', 'demographics', 'tracking', 'heldChanges'];
      for (const key of hidden) record[key] = [];
      for (const key of ['researchCode', 'archiveReason']) record[key] = null;
      // Báo cáo của chính bệnh nhân: thấy đã gửi và đã xử lý chưa, không kèm người xử lý.
      for (const r of record.reports) r.handledBy = null;
      record.plans = record.plans.filter((p: { status: string }) => p.status !== 'scheduled');
      return record;
    });
  }

  /** Hồ sơ đủ nội dung, dạng ServerRecord trong src/lib/server/serverWorkspace.ts. Không kiểm quyền: nơi gọi phải kiểm trước. */
  async records(tx: Queryable, ids: string[], summary = false): Promise<any[]> {
    const { rows: records } = await tx.query(`${RECORD} WHERE p.id = ANY ($1) ORDER BY p.code`, [ids]);
    const children: Record<string, string> = {
      visits: 'SELECT p.patient_id AS "patientId", p.id, p.code, p.started_at AS "startedAt", p.started_by AS "startedBy" FROM visit p WHERE p.patient_id = ANY ($1) ORDER BY p.started_at',
      captureSets: `SELECT patient_id AS "patientId", id, wound_id AS "woundId", visit_id AS "visitId", doctor_id AS "doctorId", representative_image_id AS "representativeImageId",
        captured_at AS "capturedAt", status, created_at AS "createdAt", updated_at AS "updatedAt" FROM capture_set WHERE patient_id = ANY ($1) ORDER BY captured_at`,
      images: `SELECT i.patient_id AS "patientId", i.uploaded_at AS "uploadedAt", i.uploaded_by AS "uploadedBy", ${IMAGE_COLUMNS},
        json_build_object('version', coalesce(l.version, 0), 'confirmed', coalesce(l.confirmed, false), 'quality', l.quality,
          'confirmedAt', CASE WHEN l.confirmed THEN l.recorded_at END, 'confirmedBy', CASE WHEN l.confirmed THEN l.recorded_by END,
          'blockers', ${LABEL_BLOCKERS} || ${USE_BLOCKERS}) AS research ${IMAGE_FROM} ${LATEST_LABEL}
        WHERE i.patient_id = ANY ($1) ORDER BY i.captured_at, i.set_seq`,
      evaluations: `SELECT patient_id AS "patientId", ${EVALUATION_COLUMNS} FROM evaluation WHERE patient_id = ANY ($1) ORDER BY evaluated_at`,
      plans: `SELECT ${PLAN} FROM treatment_plan p WHERE p.patient_id = ANY ($1) AND p.status <> 'deleted' ORDER BY p.created_at, p.version`,
      sessions: `SELECT ${SESSION} FROM treatment_session p WHERE p.patient_id = ANY ($1) ORDER BY p.started_at`,
      sessionNotes: `SELECT ${NOTE} FROM session_note p WHERE p.patient_id = ANY ($1)`,
      evaluationRevisions: `SELECT e.patient_id AS "patientId", r.evaluation_id AS "evaluationId", r.revision, r.superseded_at AS "supersededAt", r.superseded_by AS "supersededBy", r.data
        FROM evaluation_revision r JOIN evaluation e ON e.id = r.evaluation_id WHERE e.patient_id = ANY ($1) ORDER BY r.evaluation_id, r.revision`,
      clinicalForms: `SELECT ${CLINICAL_FORM} FROM clinical_form p WHERE p.patient_id = ANY ($1) ORDER BY p.seq`,
      reports: `SELECT ${REPORT} FROM symptom_report p WHERE p.patient_id = ANY ($1) ORDER BY p.created_at`,
      heldChanges: `SELECT ${HELD} FROM held_change p WHERE p.patient_id = ANY ($1) AND ${HELD_FOR_DOCTOR} ORDER BY p.received_at DESC`,
      deviceLinks: `SELECT ${LINK} FROM device_link_log p WHERE p.patient_id = ANY ($1) ORDER BY p.at`,
    };
    if (summary) {
      Object.assign(children, SUMMARY);
      for (const key of SUMMARY_SKIPS) delete children[key];
    }
    const byId = new Map(records.map((r) => [r.id, r]));
    for (const [key, sql] of Object.entries(children)) {
      for (const r of records) r[key] = [];
      for (const row of (await tx.query(sql, [ids])).rows) byId.get(row.patientId)[key].push(row);
    }
    if (summary) for (const r of records) r.summary = true;
    return records;
  }

  async get(user: User, id: string) {
    this.assertVisible(user, id);
    const [patient] = await this.db.query(`${RECORD} WHERE p.id = $1`, [id]);
    if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ.');
    // Lý do lưu trữ, lịch sử theo dõi là ghi chú giữa các bác sĩ.
    if (user.role === 'patient') for (const key of ['researchCode', 'archiveReason', 'demographics', 'tracking']) delete patient[key];
    return { ...patient, canEdit: user.role === 'doctor' && patient.doctorId === user.id && !patient.archivedAt };
  }

  /** Tuổi, giới tại lần ghi nhận của hồ sơ theo mã. Mỗi lần ghi là một dòng mới. */
  async addDemographic(user: User, id: string, input: AddDemographic) {
    await this.db.transaction(async (tx) => {
      const patient = await lockOwnedPatient(tx, user, id);
      if (patient.identity_mode !== 'code_only') throw new BadRequestException('Chỉ ghi tuổi và giới cho hồ sơ theo mã.');
      await tx.query('INSERT INTO patient_demographic (patient_id, age, sex, recorded_on, recorded_by) VALUES ($1, $2, $3, $4, $5)', [id, input.age, input.sex, today(), user.id]);
      await audit(tx, { actorId: user.id, action: 'patient_demographic', patientId: id });
    });
    return this.get(user, id);
  }

  /**
   * Ứng dụng tự sinh id khi mất mạng. Gửi lại cùng id trả về hồ sơ đã tạo, không tạo thêm.
   */
  async create(user: User, input: CreatePatient) {
    const full = input.identityMode !== 'code_only';
    if (full && (!input.name?.trim() || !input.birthDate || !input.sex || !input.phone)) {
      throw new BadRequestException('Cần họ tên, ngày sinh, giới tính và số điện thoại.');
    }
    if (!full && (input.name || input.birthDate || input.phone || input.sex || input.age === undefined)) {
      throw new BadRequestException('Hồ sơ theo mã chỉ nhận tuổi và giới, không nhận thông tin nhận dạng.');
    }
    if (input.birthDate && input.birthDate > today()) throw new BadRequestException('Ngày sinh không được sau hôm nay.');

    const id = await this.db.transaction(async (tx) => {
      if (input.id) {
        // Hai lần gửi đồng thời cùng id: lần sau chờ lần trước xong.
        await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [input.id]);
        const { rows: [existing] } = await tx.query('SELECT doctor_id FROM patient WHERE id = $1', [input.id]);
        if (existing) {
          if (existing.doctor_id !== user.id) throw new ConflictException('Mã hồ sơ đã được dùng.');
          return input.id;
        }
      }
      if (full) await this.checkDuplicate(tx, input.name!, input.birthDate!, input.phone!, input.allowPhoneDuplicate);
      const { rows: [patient] } = await tx.query(
        `INSERT INTO patient (id, identity_mode, name, birth_date, birth_year, sex, phone, doctor_id)
         VALUES (coalesce($1, uuidv7()), $2, $3, $4, extract(year FROM $4::date), $5, $6, $7) RETURNING id`,
        [input.id, full ? 'full' : 'code_only', full ? normalizeName(input.name!) : null, input.birthDate, full ? input.sex : null, input.phone && normalizePhone(input.phone), user.id],
      );
      if (!full) {
        await tx.query('INSERT INTO patient_demographic (patient_id, age, sex, recorded_on, recorded_by) VALUES ($1, $2, $3, $4, $5)', [patient.id, input.age, input.demographicSex ?? 'unknown', today(), user.id]);
      }
      if (input.woundLocation) {
        await tx.query('INSERT INTO wound (patient_id, code, location, start_date) VALUES ($1, $2, $3, $4)', [patient.id, await nextCode(tx, 'wound', 'VT', patient.id), input.woundLocation, today()]);
      }
      await audit(tx, { actorId: user.id, action: 'patient_create', patientId: patient.id });
      return patient.id as string;
    });
    return this.get(user, id);
  }

  async update(user: User, id: string, input: UpdatePatient) {
    await this.db.transaction(async (tx) => {
      const patient = await lockOwnedPatient(tx, user, id);
      const { version, allowPhoneDuplicate, ...fields } = input;
      if (patient.version !== version) throw stale();
      if (patient.identity_mode === 'code_only') throw new BadRequestException('Hồ sơ theo mã không có thông tin nhận dạng để sửa.');
      if (fields.birthDate && fields.birthDate > today()) throw new BadRequestException('Ngày sinh không được sau hôm nay.');
      const { rows: [before] } = await tx.query("SELECT name, to_char(birth_date, 'YYYY-MM-DD') AS \"birthDate\", sex, phone FROM patient WHERE id = $1", [id]);
      const after = {
        name: fields.name ? normalizeName(fields.name) : before.name, birthDate: fields.birthDate ?? before.birthDate,
        sex: fields.sex ?? before.sex, phone: fields.phone ? normalizePhone(fields.phone) : before.phone,
      };
      if (after.birthDate && after.phone) await this.checkDuplicate(tx, after.name, after.birthDate, after.phone, allowPhoneDuplicate || after.phone === before.phone, id);
      await tx.query('UPDATE patient SET name = $2, birth_date = $3, birth_year = coalesce(extract(year FROM $3::date), birth_year), sex = $4, phone = $5 WHERE id = $1',
        [id, after.name, after.birthDate, after.sex, after.phone]);
      // Tài khoản bệnh nhân giữ bản chép của họ tên.
      if (after.name !== before.name) await tx.query('UPDATE account SET name = $2 WHERE patient_id = $1', [id, after.name]);
      await audit(tx, { actorId: user.id, action: 'patient_update', patientId: id, before, after });
    });
    return this.get(user, id);
  }

  /** Lưu trữ (xóa mềm) và khôi phục, có lý do và lịch sử như src/lib/wound/tracking.ts. */
  async setArchived(user: User, id: string, archived: boolean, input: ArchivePatient) {
    await this.db.transaction(async (tx) => {
      const patient = await lockOwnedPatient(tx, user, id, { allowArchived: true });
      if (!!patient.archived_at === archived) throw new ConflictException(archived ? 'Hồ sơ đã lưu trữ.' : 'Hồ sơ đang theo dõi.');
      if (archived) {
        // Cùng quy tắc với ứng dụng (archiveBlockerOf): còn giữ máy thì thu hồi trước.
        const { rows: [held] } = await tx.query('SELECT d.code FROM device_assignment a JOIN device d ON d.id = a.device_id WHERE a.patient_id = $1 AND a.returned_at IS NULL', [id]);
        if (held) throw new ConflictException(`Bệnh nhân đang giữ máy ${held.code}. Thu hồi máy trước khi lưu trữ hồ sơ.`);
      }
      const effective = input.effectiveDate ?? today();
      if (effective > today()) throw new BadRequestException('Ngày hiệu lực không được sau hôm nay.');
      await tx.query(
        'UPDATE patient SET archived_at = CASE WHEN $2::boolean THEN now() END, archived_by = $3, archive_reason = $4, archive_effective_date = $5 WHERE id = $1',
        [id, archived, archived ? user.id : null, archived ? input.reason : null, archived ? effective : null],
      );
      await tx.query(
        'INSERT INTO tracking_event (kind, patient_id, recorded_by, recorded_at, reason, effective_date, before) VALUES ($1, $2, $3, now(), $4, $5, $6)',
        [archived ? 'patient_archive' : 'patient_restore', id, user.id, input.reason, archived ? effective : null, JSON.stringify({ archived: !archived })],
      );
    });
    return this.get(user, id);
  }

  /** Trùng cả họ tên, ngày sinh, số điện thoại thì chặn. Chỉ trùng số thì cảnh báo, gửi allowPhoneDuplicate để vẫn lưu. */
  private async checkDuplicate(tx: Queryable, name: string, birthDate: string, phone: string, allowPhone = false, exceptId?: string) {
    const key = normalizePhone(phone);
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`phone:${key}`]);
    const { rows } = await tx.query(
      "SELECT id, name, to_char(birth_date, 'YYYY-MM-DD') AS birth FROM patient WHERE regexp_replace(phone, '\\s', '', 'g') = $1 AND id IS DISTINCT FROM $2",
      [key, exceptId],
    );
    const lower = (s: string) => normalizeName(s ?? '').toLocaleLowerCase('vi');
    const exact = rows.find((r) => r.birth === birthDate && lower(r.name) === lower(name));
    if (exact) throw new ConflictException({ statusCode: 409, code: 'duplicate_patient', patientId: exact.id, message: 'Đã có hồ sơ trùng họ tên, ngày sinh và số điện thoại.' });
    if (rows.length && !allowPhone) throw new ConflictException({ statusCode: 409, code: 'duplicate_phone', message: 'Số điện thoại đã dùng cho hồ sơ khác.' });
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
    user.viewed = id;
  }
}
