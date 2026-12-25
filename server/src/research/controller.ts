/** Đồng ý nghiên cứu, nhãn ảnh, bộ dữ liệu. Điều kiện xuất theo exportBlockers trong src/lib/imageLabel.ts của ứng dụng. */
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import JSZip from 'jszip';
import { randomInt } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { assertCanRead, assertNotArchived, lockOwnedPatient, notFound, outOfScope, today } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { audit, Db, type Queryable } from '../db.js';
import { stripMetadata } from '../images/metadata.js';
import { storagePath } from '../images/storage.js';
import { CreateAnnotation, CreateConsent, CreateDataset, TRAITS } from './dto.js';

const CONSENT = `seq::int, granted, method, form_code AS "formCode", recorded_by AS "recordedBy", effective_at AS "effectiveAt", created_at AS "createdAt"`;
const LABEL = `image_id AS "imageId", version, image_type AS "imageType", outline, outline_source AS "outlineSource", traits, note, confidence, quality,
  quality_reason AS "qualityReason", confirmed, recorded_by AS "recordedBy", recorded_at AS "recordedAt"`;

/** Ảnh được phép dùng: bệnh nhân còn đồng ý, ảnh không bị loại, đúng nguồn. Xét lại ở mỗi lần xuất. */
const ALLOWED = `i.excluded_at IS NULL AND i.retake_requested IS NULL AND i.frame_fit IS DISTINCT FROM 'beyond'
  AND NOT EXISTS (SELECT 1 FROM wound_image r WHERE r.replaces = i.id)
  AND (i.capture_set_id IS NULL OR EXISTS (SELECT 1 FROM capture_set s WHERE s.id = i.capture_set_id AND s.representative_image_id = i.id AND s.status = 'complete' AND NOT s.needs_reconfirm))
  AND (SELECT c.granted FROM patient_consent_current c WHERE c.patient_id = i.patient_id)`;

@ApiTags('Dữ liệu nghiên cứu')
@ApiBearerAuth()
@Controller()
export class ResearchController {
  constructor(private readonly db: Db) {}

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
  annotations(@Param('id', ParseUUIDPipe) id: string) {
    return this.db.query(`SELECT ${LABEL} FROM image_label WHERE image_id = $1 ORDER BY version DESC`, [id]);
  }

  /** Mỗi lần sửa nhãn là một phiên bản mới, gửi đủ nội dung nhãn. */
  @Roles('doctor') @Post('images/:id/annotations')
  annotate(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: CreateAnnotation) {
    return this.db.transaction(async (tx) => {
      const { rows: [image] } = await tx.query(
        `SELECT i.patient_id, i.excluded_at, i.capture_set_id IS NOT NULL AND s.representative_image_id <> i.id AS supporting
         FROM wound_image i LEFT JOIN capture_set s ON s.id = i.capture_set_id WHERE i.id = $1`, [id]);
      if (!image) throw notFound();
      await lockOwnedPatient(tx, user, image.patient_id);
      if (image.supporting) throw new ConflictException('Chỉ gán nhãn cho ảnh đại diện của bộ.');
      if (image.excluded_at) throw new ConflictException('Ảnh đã bị loại, không gán nhãn.');
      if (body.outline?.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every((v) => typeof v === 'number' && v >= 0 && v <= 1))) {
        throw new BadRequestException('Mỗi điểm của vùng vết là [x, y] từ 0 đến 1.');
      }
      if (body.confirmed) {
        const missing = [
          !body.imageType && 'loại ảnh', (body.outline?.length ?? 0) < 3 && 'vùng vết', TRAITS.some((t) => !body.traits?.[t]?.level) && 'đủ 5 tính chất',
          !body.confidence && 'mức tin cậy', body.quality !== 'pass' && 'chất lượng Đạt',
        ].filter(Boolean);
        if (missing.length) throw new BadRequestException(`Chưa xác nhận được nhãn, còn thiếu: ${missing.join(', ')}.`);
      }
      const { rows: [{ latest }] } = await tx.query('SELECT coalesce(max(version), 0) AS latest FROM image_label WHERE image_id = $1', [id]);
      if (latest !== body.baseVersion) throw new ConflictException('Nhãn đã có phiên bản mới hơn. Tải lại rồi sửa trên bản mới nhất.');
      const { rows: [label] } = await tx.query(
        `INSERT INTO image_label (image_id, version, image_type, outline, outline_source, traits, note, confidence, quality, quality_reason, confirmed, recorded_by, recorded_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now()) RETURNING ${LABEL}`,
        [id, latest + 1, body.imageType, body.outline && JSON.stringify(body.outline), body.outlineSource, JSON.stringify(body.traits ?? {}), body.note,
          body.confidence, body.quality, body.quality === 'fail' ? body.qualityReason : null, body.confirmed ?? false, user.id],
      );
      await audit(tx, { actorId: user.id, action: body.confirmed ? 'label_confirm' : 'label_save', patientId: image.patient_id, targetType: 'wound_image', targetId: id });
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

  /** Đóng băng một bộ từ mọi ảnh đang đủ điều kiện: nhãn mới nhất đã xác nhận, chất lượng Đạt, bệnh nhân còn đồng ý. */
  @Roles('doctor') @Post('datasets')
  async createDataset(@CurrentUser() user: User, @Body() body: CreateDataset) {
    await this.assertResearcher(user);
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT i.id, i.patient_id, i.storage_key, l.version
         FROM wound_image i JOIN LATERAL (SELECT * FROM image_label WHERE image_id = i.id ORDER BY version DESC LIMIT 1) l ON true
         WHERE l.confirmed AND l.quality = 'pass' AND ${ALLOWED}`);
      const found = await Promise.all(rows.map((r) => access(storagePath(r.storage_key)).then(() => true, () => false)));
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

  /** Tệp ZIP gồm ảnh đã gỡ siêu dữ liệu và labels.json. Ảnh của người đã rút đồng ý sau khi đóng băng bị bỏ ra. */
  @Roles('doctor') @Get('datasets/:id/export')
  async export(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    await this.assertResearcher(user);
    const zip = await this.db.transaction(async (tx) => {
      const { rows: [dataset] } = await tx.query('SELECT id FROM dataset WHERE id = $1', [id]);
      if (!dataset) throw notFound();
      // Khóa hồ sơ để lần rút đồng ý không chen vào giữa lúc đang xuất.
      await tx.query('SELECT 1 FROM patient WHERE id IN (SELECT i.patient_id FROM dataset_item t JOIN wound_image i ON i.id = t.image_id WHERE t.dataset_id = $1) ORDER BY id FOR SHARE', [id]);
      const { rows } = await tx.query(
        `SELECT t.seq, t.subject, i.storage_key, i.mime, i.width, i.height, l.image_type, l.outline, l.outline_source, l.traits, l.confidence,
           (i.captured_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - w.start_date AS day, (${ALLOWED}) AS allowed
         FROM dataset_item t JOIN wound_image i ON i.id = t.image_id JOIN wound w ON w.id = i.wound_id
           JOIN image_label l ON l.image_id = t.image_id AND l.version = t.label_version
         WHERE t.dataset_id = $1 ORDER BY t.seq`, [id]);
      const files = new JSZip();
      const labels = [];
      for (const r of rows.filter((x) => x.allowed)) {
        const data = await readFile(storagePath(r.storage_key)).catch(() => null);
        const clean = data && stripMetadata(data, r.mime);
        if (!clean) continue;
        const file = `images/${String(r.seq).padStart(5, '0')}.${r.mime.slice('image/'.length).replace('jpeg', 'jpg')}`;
        files.file(file, clean);
        // Không đưa ghi chú tự do, mã hồ sơ, mã ảnh hay ngày thật vào tệp.
        labels.push({
          seq: r.seq, file, subject: r.subject, day: r.day, width: r.width, height: r.height, imageType: r.image_type, outline: r.outline, outlineSource: r.outline_source,
          traits: Object.fromEntries(TRAITS.map((t) => [t, r.traits[t]?.level ?? null])), confidence: r.confidence,
        });
      }
      if (!labels.length) throw new ConflictException('Không còn ảnh nào được phép xuất.');
      files.file('labels.json', JSON.stringify(labels, null, 2));
      await this.logExport(tx, user, id, labels.map((l) => l.seq), rows.length - labels.length);
      return files.generateAsync({ type: 'nodebuffer' });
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

function shuffle<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
