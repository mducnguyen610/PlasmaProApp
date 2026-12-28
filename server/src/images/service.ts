import { createHash, randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { assertCanRead, assertNotArchived, lockOwnedPatient, nextCode, notFound, outOfScope, stale, woundOf } from '../access.js';
import type { User } from '../auth/user.js';
import { audit, Db, type Queryable } from '../db.js';
import type { CreateAnnotation } from '../research/dto.js';
import { assertLabelMatches, labelChanged, writeLabel } from '../research/labels.js';
import type { CaptureSetMeta, ImageMeta } from './dto.js';
import { imageSize, rules } from '../shared.js';
import { orientationOf, stripMetadata } from './metadata.js';
import { logView } from '../views.js';
import { imageType, removeFiles, saveFile } from './storage.js';

export const IMAGE_COLUMNS = `i.id, i.wound_id AS "woundId", i.visit_id AS "visitId", i.capture_set_id AS "captureSetId", i.set_seq AS "setSeq",
  i.source, i.mime, i.width, i.height, i.byte_size AS "byteSize", encode(i.sha256, 'hex') AS sha256, i.captured_at AS "capturedAt",
  i.shared_at AS "sharedAt", i.version, i.marks, i.capture, s.representative_image_id = i.id AS representative`;
export const IMAGE_FROM = 'FROM wound_image i LEFT JOIN capture_set s ON s.id = i.capture_set_id';

const refuse = (problem: string | null) => { if (problem) throw new BadRequestException(problem); };

/** Xóa các tệp vừa ghi trước khi giao dịch hủy, lúc yêu cầu cùng id còn đang chờ khóa. */
async function removeOnError<T>(written: string[], work: () => Promise<T>) {
  try {
    return await work();
  } catch (e) {
    await removeFiles(written);
    throw e;
  }
}

/** Chép số đo, vùng mô, kết quả AI vừa đổi vào bảng lịch sử (migration 013). Gọi sau mỗi lần ghi marks hoặc capture. */
const recordResults = (tx: Queryable, imageId: string, user: User) => tx.query('SELECT record_image_results($1, $2, now())', [imageId, user.id]);

@Injectable()
export class ImagesService {
  constructor(private readonly db: Db) {}

  async list(user: User, woundId: string) {
    const [wound] = await this.db.query('SELECT patient_id FROM wound WHERE id = $1', [woundId]);
    if (!wound) throw notFound();
    assertCanRead(user, wound.patient_id);
    // Bệnh nhân chỉ thấy ảnh bác sĩ đã duyệt (patientCanSeeImage trong src/lib/patient/patientView.ts).
    const visible = user.role === 'patient' ? 'AND i.shared_at IS NOT NULL AND i.excluded_at IS NULL' : '';
    const rows = await this.db.query(`SELECT ${IMAGE_COLUMNS} ${IMAGE_FROM} WHERE i.wound_id = $1 ${visible} ORDER BY i.captured_at, i.set_seq`, [woundId]);
    // Phần bác sĩ gán trên ảnh và metadata lúc chụp không gửi cho bệnh nhân.
    return user.role === 'patient' ? rows.map(({ marks, capture, ...row }) => row) : rows;
  }

  async file(user: User, id: string, thumb = false) {
    const [image] = await this.db.query('SELECT patient_id, storage_key, mime, shared_at, excluded_at FROM wound_image WHERE id = $1', [id]);
    if (!image) throw notFound();
    assertCanRead(user, image.patient_id);
    if (user.role === 'patient' && (!image.shared_at || image.excluded_at)) throw notFound();
    // Danh sách tải nhiều ảnh thu nhỏ cùng lúc: ghi một dòng cho mỗi hồ sơ, không ghi từng ảnh.
    user.viewed = undefined;
    await logView(this.db, user, thumb ? 'thumbnail_view' : 'image_view', image.patient_id, thumb ? undefined : id);
    return image as { storage_key: string; mime: string };
  }

  /**
   * Lưu cả bộ 5 ảnh trong một giao dịch. Ứng dụng sinh id của bộ; gửi lại cùng id trả về bộ đã lưu.
   * Lỗi giữa chừng thì xóa các tệp vừa ghi.
   */
  async createCaptureSet(user: User, woundId: string, meta: CaptureSetMeta, files: Express.Multer.File[]) {
    if (files.length !== meta.images.length) throw new BadRequestException(`Cần đúng ${meta.images.length} tệp ảnh.`);
    const prepared = files.map((f, i) => this.prepare(f, meta.images[i]));
    const written: string[] = [];
    return this.db.transaction((tx) => removeOnError(written, async () => {
        const wound = await woundOf(tx, woundId);
        const patient = await lockOwnedPatient(tx, user, wound.patient_id, { allowArchived: true });
        const { rows: [existing] } = await tx.query('SELECT wound_id FROM capture_set WHERE id = $1', [meta.id]);
        if (existing) {
          if (existing.wound_id !== woundId) throw new ConflictException('Mã bộ ảnh đã được dùng.');
          return this.setResult(tx, meta.id);
        }
        assertNotArchived(patient);
        if (wound.status === 'closed') throw new ConflictException('Vết thương đã kết thúc theo dõi.');
        // Sau bước kiểm mã đã lưu: gửi lại bộ cũ vẫn nhận được kết quả.
        refuse(rules.captureSetProblem(meta, prepared.map((p) => p.facts), Date.now()));
        if (meta.visitId) await this.ensureVisit(tx, user, wound.patient_id, meta.visitId, meta.capturedAt);
        const representative = prepared[meta.representative - 1].id;
        await tx.query(
          `INSERT INTO capture_set (id, patient_id, wound_id, visit_id, doctor_id, representative_image_id, cover_image_id, captured_at)
           VALUES ($1, $2, $3, $4, $5, $6, $6, $7)`,
          [meta.id, wound.patient_id, woundId, meta.visitId, user.id, representative, meta.capturedAt],
        );
        for (const [i, image] of prepared.entries()) {
          await this.insertImage(tx, written, image, {
            patientId: wound.patient_id, woundId, visitId: meta.visitId, setId: meta.id, seq: i + 1, source: 'doctor', userId: user.id,
            capturedAt: image.meta.capturedAt ?? meta.capturedAt,
          });
        }
        for (const { id } of prepared) await recordResults(tx, id, user);
        for (const [i, { annotation, marks }] of meta.images.entries()) {
          if (!annotation) continue;
          assertLabelMatches(user, marks, annotation);
          await writeLabel(tx, user, prepared[i].id, annotation);
        }
        await audit(tx, { actorId: user.id, action: 'capture_set_create', patientId: wound.patient_id, targetType: 'capture_set', targetId: meta.id });
        return this.setResult(tx, meta.id);
      }));
  }

  /** Ảnh bệnh nhân tự chụp tại nhà. */
  async createPatientPhoto(user: User, woundId: string, meta: ImageMeta, file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Thiếu tệp ảnh.');
    const image = this.prepare(file, meta);
    const written: string[] = [];
    return this.db.transaction((tx) => removeOnError(written, async () => {
        const wound = await woundOf(tx, woundId);
        if (wound.patient_id !== user.patientId) throw outOfScope();
        const { rows: [patient] } = await tx.query('SELECT archived_at FROM patient WHERE id = $1 FOR UPDATE', [wound.patient_id]);
        const read = async () => (await tx.query(`SELECT ${IMAGE_COLUMNS} ${IMAGE_FROM} WHERE i.id = $1`, [image.id])).rows[0];
        const { rows: [existing] } = await tx.query('SELECT wound_id, source FROM wound_image WHERE id = $1', [image.id]);
        if (existing) {
          if (existing.wound_id !== woundId || existing.source !== 'patient') throw new ConflictException('Mã ảnh đã được dùng.');
          return read();
        }
        if (patient.archived_at || wound.status === 'closed') throw new ConflictException('Hồ sơ hoặc vết thương đã ngừng theo dõi.');
        refuse(rules.imageProblem(meta, image.facts, Date.now()));
        await this.insertImage(tx, written, image, { patientId: wound.patient_id, woundId, source: 'patient', userId: user.id, capturedAt: meta.capturedAt });
        await recordResults(tx, image.id, user);
        await audit(tx, { actorId: user.id, action: 'patient_photo_create', patientId: wound.patient_id, targetType: 'wound_image', targetId: image.id });
        return read();
      }));
  }

  /**
   * Phần bác sĩ gán trên ảnh đã lưu. Tệp và nguồn gốc ảnh không đổi (trigger keep_original_image).
   * Nhãn đổi thì phiên bản nhãn mới được ghi trong cùng giao dịch: lỗi ở đâu cũng không còn nửa nào.
   */
  async setMarks(user: User, id: string, version: number, marks: object, annotation?: CreateAnnotation) {
    refuse(rules.marksProblem(marks));
    return this.db.transaction(async (tx) => {
      const { rows: [found] } = await tx.query('SELECT patient_id FROM wound_image WHERE id = $1', [id]);
      if (!found) throw notFound();
      await lockOwnedPatient(tx, user, found.patient_id);
      const { rows: [image] } = await tx.query('SELECT patient_id, version, marks FROM wound_image WHERE id = $1', [id]);
      if (image.version !== version) throw stale();
      if (annotation) {
        assertLabelMatches(user, marks, annotation);
        await writeLabel(tx, user, id, annotation);
      } else if (labelChanged(image.marks, marks)) {
        // Ứng dụng bản cũ: nếu nhận, bộ dữ liệu vẫn dùng nhãn trước khi sửa.
        throw new BadRequestException('Ứng dụng này chưa gửi đủ thông tin nhãn. Cập nhật ứng dụng rồi lưu lại nhãn.');
      }
      const { rowCount } = await tx.query('UPDATE wound_image SET marks = $3 WHERE id = $1 AND version = $2', [id, version, JSON.stringify(marks)]);
      if (!rowCount) throw stale();
      await recordResults(tx, id, user);
      await audit(tx, { actorId: user.id, action: 'image_marks', patientId: image.patient_id, targetType: 'wound_image', targetId: id });
      return (await tx.query(`SELECT ${IMAGE_COLUMNS} ${IMAGE_FROM} WHERE i.id = $1`, [id])).rows[0];
    });
  }

  /** Lịch sử số đo, vùng mô và kết quả AI của một ảnh, cũ trước. Bản đang dùng nằm ở marks của ảnh. */
  async results(user: User, id: string) {
    const [image] = await this.db.query('SELECT patient_id FROM wound_image WHERE id = $1', [id]);
    if (!image) throw notFound();
    assertCanRead(user, image.patient_id);
    const [measurements, tissues, ai] = await Promise.all([
      this.db.query(`SELECT id, kind, verification, area_cm2::float8 AS "areaCm2", length_cm::float8 AS "lengthCm", width_cm::float8 AS "widthCm", method, calibration,
        measured_by AS "measuredBy", measured_at AS "measuredAt" FROM measurement WHERE image_id = $1 ORDER BY seq`, [id]),
      this.db.query('SELECT version, regions, confirmed, recorded_by AS "recordedBy", recorded_at AS "recordedAt" FROM tissue_label WHERE image_id = $1 ORDER BY version', [id]),
      this.db.query(`SELECT id, kind, model, model_version AS "modelVersion", found, confidence::float8, area_cm2::float8 AS "areaCm2", output, computed_at AS "computedAt"
        FROM ai_result WHERE image_id = $1 ORDER BY computed_at, id`, [id]),
    ]);
    return { measurements, tissues, ai };
  }

  async share(user: User, id: string, shared: boolean) {
    return this.db.transaction(async (tx) => {
      const { rows: [image] } = await tx.query('SELECT patient_id, excluded_at FROM wound_image WHERE id = $1', [id]);
      if (!image) throw notFound();
      await lockOwnedPatient(tx, user, image.patient_id);
      if (shared && image.excluded_at) throw new ConflictException('Ảnh đã bị loại, không duyệt cho bệnh nhân xem.');
      await tx.query('UPDATE wound_image SET shared_at = CASE WHEN $2::boolean THEN coalesce(shared_at, now()) END, shared_by = CASE WHEN $2::boolean THEN coalesce(shared_by, $3::uuid) END WHERE id = $1', [id, shared, user.id]);
      await audit(tx, { actorId: user.id, action: shared ? 'image_share' : 'image_unshare', patientId: image.patient_id, targetType: 'wound_image', targetId: id });
      return (await tx.query(`SELECT ${IMAGE_COLUMNS} ${IMAGE_FROM} WHERE i.id = $1`, [id])).rows[0];
    });
  }

  private prepare(file: Express.Multer.File, meta: ImageMeta) {
    const type = imageType(file.buffer);
    // HEIC chưa gỡ được siêu dữ liệu nên chưa nhận.
    if (!type || type.mime === 'image/heic') throw new BadRequestException('Chỉ nhận ảnh JPEG, PNG hoặc WebP.');
    const data = stripMetadata(file.buffer, type.mime);
    if (!data) throw new BadRequestException('Tệp ảnh bị hỏng.');
    const size = imageSize(data);
    if (!size) throw new BadRequestException('Không đọc được kích thước tệp ảnh.');
    const sha256 = createHash('sha256').update(data).digest('hex');
    return { id: meta.id ?? randomUUID(), meta, data, facts: { ...size, rotated: orientationOf(data) >= 5, sha256 }, ...type };
  }

  private async ensureVisit(tx: Queryable, user: User, patientId: string, visitId: string, startedAt: string) {
    const { rows: [visit] } = await tx.query('SELECT patient_id FROM visit WHERE id = $1', [visitId]);
    if (visit) {
      if (visit.patient_id !== patientId) throw new ConflictException('Lượt khám thuộc hồ sơ khác.');
      return;
    }
    await tx.query('INSERT INTO visit (id, patient_id, code, started_at, started_by) VALUES ($1, $2, $3, $4, $5)',
      [visitId, patientId, await nextCode(tx, 'visit', 'LK', patientId), startedAt, user.id]);
  }

  private async insertImage(tx: Queryable, written: string[], image: ReturnType<ImagesService['prepare']>,
    to: { patientId: string; woundId: string; visitId?: string; setId?: string; seq?: number; source: 'doctor' | 'patient'; userId: string; capturedAt?: string }) {
    const key = `${to.patientId}/${image.id}.${image.ext}`;
    await tx.query(
      `INSERT INTO wound_image (id, patient_id, wound_id, visit_id, capture_set_id, set_seq, source, storage_key, sha256, byte_size, mime, width, height, captured_at, uploaded_by, capture, marks)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
      [image.id, to.patientId, to.woundId, to.visitId, to.setId, to.seq, to.source, key, Buffer.from(image.facts.sha256, 'hex'), image.data.length,
        image.mime, image.meta.width, image.meta.height, to.capturedAt, to.userId, image.meta.capture && JSON.stringify(image.meta.capture), image.meta.marks && JSON.stringify(image.meta.marks)],
    );
    // Ghi tệp sau khi dòng được chấp nhận: id trùng thì không tới đây, nên tệp cùng tên (nếu còn) không thuộc dòng nào.
    await saveFile(key, image.data);
    written.push(key);
  }

  private async setResult(tx: Queryable, setId: string) {
    const { rows: [set] } = await tx.query(
      `SELECT id, wound_id AS "woundId", visit_id AS "visitId", representative_image_id AS "representativeImageId", captured_at AS "capturedAt", status, version
       FROM capture_set WHERE id = $1`, [setId]);
    const { rows: images } = await tx.query(`SELECT ${IMAGE_COLUMNS} ${IMAGE_FROM} WHERE i.capture_set_id = $1 ORDER BY i.set_seq`, [setId]);
    return { ...set, images };
  }
}
