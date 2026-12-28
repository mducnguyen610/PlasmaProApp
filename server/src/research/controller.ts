/** Đồng ý nghiên cứu, nhãn ảnh, bộ dữ liệu. Điều kiện xuất theo exportBlockers trong src/lib/images/imageLabel.ts của ứng dụng. */
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import JSZip from 'jszip';
import { createHash, randomInt } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { assertCanRead, assertNotArchived, lockOwnedPatient, notFound, outOfScope, today } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { audit, Db, type Queryable } from '../db.js';
import { orientationOf, stripMetadata } from '../images/metadata.js';
import { storagePath } from '../images/storage.js';
import { PatientsService } from '../patients/service.js';
import { imageSize, toAppData, writeServerPackage, type DatasetItem } from '../shared.js';
import { CreateAnnotation, CreateConsent, CreateDataset } from './dto.js';
import { LABEL, LABEL_BLOCKERS, LATEST_LABEL, USE_BLOCKERS, writeLabel } from './labels.js';

const CONSENT = `seq::int, granted, method, form_code AS "formCode", recorded_by AS "recordedBy", effective_at AS "effectiveAt", created_at AS "createdAt"`;
@ApiTags('Dữ liệu nghiên cứu')
@ApiBearerAuth()
@Controller()
export class ResearchController {
  constructor(private readonly db: Db, private readonly patients: PatientsService) {}

  @Roles('doctor', 'patient') @Get('patients/:patientId/consents')
  async consents(@CurrentUser() user: User, @Param('patientId', ParseUUIDPipe) patientId: string) {
    assertCanRead(user, patientId);
    return this.db.query(`SELECT ${CONSENT} FROM research_consent WHERE patient_id = $1 ORDER BY seq DESC`, [patientId]);
  }

  /** Bệnh nhân tự đồng ý hoặc rút; bác sĩ phụ trách ghi phiếu giấy. Mỗi lần thay đổi là một dòng mới. */
  @Roles('doctor', 'patient') @Post('patients/:patientId/consents')
  consent(@CurrentUser() user: User, @Param('patientId', ParseUUIDPipe) patientId: string, @Body() body: CreateConsent) {
    return this.db.transaction(async (tx) => {
      const doctor = user.role === 'doctor';
      if (!doctor && user.patientId !== patientId) throw outOfScope();
      const patient = doctor ? await lockOwnedPatient(tx, user, patientId, { allowArchived: true })
        : (await tx.query('SELECT * FROM patient WHERE id = $1 FOR UPDATE', [patientId])).rows[0];
      // Rút đồng ý luôn được, kể cả khi hồ sơ đã lưu trữ.
      if (body.granted) assertNotArchived(patient);
      if (doctor && body.granted && !body.formCode?.trim()) throw new BadRequestException('Nhập mã phiếu đồng ý.');
      if (!doctor && (body.formCode || body.signedOn)) throw new BadRequestException('Mã phiếu và ngày ký do bác sĩ ghi.');
      if (body.signedOn && body.signedOn > today()) throw new BadRequestException('Ngày ký không được sau hôm nay.');
      const formCode = body.formCode?.trim() ?? null;
      const { rows: [last] } = await tx.query(`SELECT ${CONSENT} FROM research_consent WHERE patient_id = $1 ORDER BY seq DESC LIMIT 1`, [patientId]);
      // Gửi lại cùng nội dung: không thêm dòng.
      if (last && last.granted === body.granted && last.formCode === formCode && last.recordedBy === user.id) return last;
      // Phiếu ký trước hoặc cùng ngày với lần rút đồng ý không được mở lại đồng ý.
      if (body.granted && body.signedOn) {
        const { rowCount } = await tx.query(
          `SELECT 1 FROM research_consent WHERE patient_id = $1 AND NOT granted AND (effective_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= $2::date`,
          [patientId, body.signedOn],
        );
        if (rowCount) throw new ConflictException('Phiếu ký không sau lần rút đồng ý gần nhất. Cần phiếu ký mới.');
      }
      const { rows: [row] } = await tx.query(
        `INSERT INTO research_consent (patient_id, granted, method, form_code, recorded_by, effective_at)
         VALUES ($1, $2, $3, $4, $5, coalesce($6::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', now())) RETURNING ${CONSENT}`,
        [patientId, body.granted, doctor ? 'paper' : 'in_app', formCode, user.id, body.signedOn],
      );
      await audit(tx, { actorId: user.id, action: body.granted ? 'consent_grant' : 'consent_withdraw', patientId, targetType: 'research_consent' });
      return row;
    });
  }

  @Roles('doctor') @Get('images/:id/annotations')
  async annotations(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    const [image] = await this.db.query('SELECT patient_id FROM wound_image WHERE id = $1', [id]);
    if (image) assertCanRead(user, image.patient_id);
    return this.db.query(`SELECT ${LABEL} FROM image_label WHERE image_id = $1 ORDER BY version DESC`, [id]);
  }

  /** Mỗi lần sửa nhãn là một phiên bản mới, gửi đủ nội dung nhãn. */
  @Roles('doctor') @Post('images/:id/annotations')
  annotate(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: CreateAnnotation) {
    return this.db.transaction(async (tx) => {
      const { rows: [image] } = await tx.query('SELECT patient_id FROM wound_image WHERE id = $1', [id]);
      if (!image) throw notFound();
      await lockOwnedPatient(tx, user, image.patient_id);
      const { label, added } = await writeLabel(tx, user, id, body);
      if (added) {
        // Màn hình đọc nhãn từ marks: ghi cùng giao dịch để ứng dụng thấy đúng bản này.
        const at = label.recordedAt.toISOString();
        const { baseVersion: _base, confirmed, ...content } = body;
        const shown = { ...content, updatedAt: at, updatedBy: user.id, ...(confirmed ? { confirmedAt: at, confirmedBy: user.id } : {}) };
        const event = { at, by: user.id, action: confirmed ? 'confirm' : 'save', detail: `Phiên bản nhãn ${label.version} ghi qua API.` };
        await tx.query(
          `UPDATE wound_image SET marks = coalesce(marks, '{}') || jsonb_build_object('label', $2::jsonb, 'labelHistory', coalesce(marks->'labelHistory', '[]') || $3::jsonb) WHERE id = $1`,
          [id, JSON.stringify(shown), JSON.stringify(event)]);
      }
      return label;
    });
  }

  @Roles('doctor') @Get('datasets')
  async datasets(@CurrentUser() user: User) {
    await this.assertResearcher(user);
    return this.db.query(
      `SELECT d.id, d.name, d.created_by AS "createdBy", d.created_at AS "createdAt",
         (SELECT count(*)::int FROM dataset_item WHERE dataset_id = d.id) AS images, (SELECT count(*)::int FROM dataset_export WHERE dataset_id = d.id) AS exports
       FROM dataset d ORDER BY d.created_at DESC`);
  }

  /** Số ảnh đủ điều kiện và số ảnh theo từng lý do. Một ảnh có thể có nhiều lý do. Chỉ trả số đếm, không trả mã ảnh hay hồ sơ. */
  @Roles('doctor') @Get('datasets/eligibility')
  async eligibility(@CurrentUser() user: User) {
    await this.assertResearcher(user);
    const rows = await this.db.query(`SELECT i.storage_key, ${LABEL_BLOCKERS} || ${USE_BLOCKERS} AS blockers FROM wound_image i ${LATEST_LABEL}`);
    const reasons: Record<string, number> = {};
    let eligible = 0;
    for (const row of rows) {
      const blockers: string[] = row.blockers.length ? row.blockers : await hasFile(row.storage_key) ? [] : ['no_file'];
      if (!blockers.length) eligible++;
      for (const b of blockers) reasons[b] = (reasons[b] ?? 0) + 1;
    }
    return { total: rows.length, eligible, reasons };
  }

  /** Đóng băng một bộ từ mọi ảnh đang đủ điều kiện: nhãn mới nhất đã xác nhận, chất lượng Đạt, bệnh nhân còn đồng ý. */
  @Roles('doctor') @Post('datasets')
  async createDataset(@CurrentUser() user: User, @Body() body: CreateDataset) {
    await this.assertResearcher(user);
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT i.id, i.patient_id, i.storage_key, l.version
         FROM wound_image i ${LATEST_LABEL} WHERE ${LABEL_BLOCKERS} || ${USE_BLOCKERS} = '{}'`);
      const found = await Promise.all(rows.map((r) => hasFile(r.storage_key)));
      const images = shuffle(rows.filter((_, i) => found[i]));
      if (!images.length) throw new ConflictException('Chưa có ảnh nào đủ điều kiện: nhãn đã xác nhận, chất lượng Đạt, bệnh nhân còn đồng ý.');
      const patients = [...new Set(images.map((r) => r.patient_id))];
      const { rows: [dataset] } = await tx.query('INSERT INTO dataset (name, created_by) VALUES ($1, $2) RETURNING id, name, created_at AS "createdAt"', [body.name.trim(), user.id]);
      for (const [i, image] of images.entries()) {
        const subject = `S${String(patients.indexOf(image.patient_id) + 1).padStart(4, '0')}`;
        await tx.query('INSERT INTO dataset_item (dataset_id, seq, image_id, label_version, subject) VALUES ($1, $2, $3, $4, $5)', [dataset.id, i + 1, image.id, image.version, subject]);
      }
      await audit(tx, { actorId: user.id, action: 'dataset_create', targetType: 'dataset', targetId: dataset.id, after: { images: images.length } });
      return { ...dataset, images: images.length, subjects: patients.length };
    });
  }

  /**
   * Gói ZIP đủ ảnh, nhãn, số đo, phiếu, câu hỏi lâm sàng, phác đồ, phiên và từ điển, cùng cấu trúc với gói xuất từ ứng dụng.
   * Nhãn theo phiên bản đã đóng băng, phần còn lại theo lúc xuất. Người đã rút đồng ý bị bỏ khỏi mọi tệp.
   */
  @Roles('doctor') @Get('datasets/:id/export')
  async export(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    await this.assertResearcher(user);
    const zip = await this.db.transaction(async (tx) => {
      const { rows: [dataset] } = await tx.query('SELECT id FROM dataset WHERE id = $1', [id]);
      if (!dataset) throw notFound();
      // Khóa hồ sơ để lần rút đồng ý không chen vào giữa lúc đang xuất.
      await tx.query('SELECT 1 FROM patient WHERE id IN (SELECT i.patient_id FROM dataset_item t JOIN wound_image i ON i.id = t.image_id WHERE t.dataset_id = $1) ORDER BY id FOR SHARE', [id]);
      const { rows } = await tx.query(
        `SELECT t.seq, t.subject, t.image_id AS "imageId", i.patient_id AS "patientId", i.storage_key, i.mime, i.width, i.height, ${USE_BLOCKERS} = '{}' AS allowed,
           json_build_object('imageType', l.image_type, 'outline', l.outline, 'outlineSource', l.outline_source, 'traits', l.traits, 'confidence', l.confidence,
             'quality', l.quality, 'confirmedAt', l.recorded_at, 'confirmedBy', l.recorded_by) AS label
         FROM dataset_item t JOIN wound_image i ON i.id = t.image_id JOIN image_label l ON l.image_id = t.image_id AND l.version = t.label_version
         WHERE t.dataset_id = $1 ORDER BY t.seq`, [id]);
      const items: DatasetItem[] = [];
      const patients = new Set<string>();
      for (const { storage_key, mime, allowed, patientId, ...item } of rows) {
        const data = allowed ? await readFile(storagePath(storage_key)).catch(() => null) : null;
        const bytes = data && stripMetadata(data, mime);
        if (!bytes) continue;
        patients.add(patientId);
        // Dòng ghi trước khi API kiểm kích thước có thể khai sai: lấy theo tệp. Khai đúng thì giữ, vì tọa độ nhãn theo hướng đã khai.
        const size = imageSize(bytes);
        const turned = size && item.width === size.height && item.height === size.width && orientationOf(bytes) >= 5;
        items.push({ ...item, ...(turned ? {} : size), bytes, ext: mime.slice('image/'.length).replace('jpeg', 'jpg') });
      }
      if (!items.length) throw new ConflictException('Không còn ảnh nào được phép xuất.');
      // Đi qua JSON để có đúng dạng dữ liệu mà ứng dụng nhận từ API.
      const records = JSON.parse(JSON.stringify(await this.patients.records(tx, [...patients])));
      const files = new JSZip();
      await writeServerPackage(files, toAppData({ user: { id: user.id, name: '', username: '' }, records }, EMPTY), items, {
        sha256: async (bytes) => createHash('sha256').update(bytes).digest('hex'), created: new Date().toISOString(),
      });
      await this.logExport(tx, user, id, items.map((i) => i.seq), rows.length - items.length);
      return files.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    });
    return new StreamableFile(zip, { type: 'application/zip', disposition: `attachment; filename="dataset-${id}.zip"` });
  }

  private async logExport(tx: Queryable, user: User, id: string, items: number[], dropped: number) {
    await tx.query('INSERT INTO dataset_export (dataset_id, exported_by, items, dropped) VALUES ($1, $2, $3, $4)', [id, user.id, items, dropped]);
    await audit(tx, { actorId: user.id, action: 'dataset_export', targetType: 'dataset', targetId: id, after: { images: items.length, dropped } });
  }

  private async assertResearcher(user: User) {
    const [account] = await this.db.query('SELECT research_access FROM account WHERE id = $1', [user.id]);
    if (!account?.research_access) throw new ForbiddenException('Tài khoản chưa được cấp quyền dữ liệu nghiên cứu.');
  }
}

/** Các danh sách của AppData mà hồ sơ máy chủ không có. */
const EMPTY = { reports: [], syncErrors: [], captureDrafts: [], evaluationDrafts: [] };

const hasFile = (key: string) => access(storagePath(key)).then(() => true, () => false);

function shuffle<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
