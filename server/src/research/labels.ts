/**
 * Nhãn ảnh: một nơi ghi cho cả ba đường (lưu bộ ảnh, sửa nhãn ở ứng dụng, API nhãn), và một nơi tính điều kiện vào bộ dữ liệu.
 * wound_image.marks.label là bản ứng dụng đang hiện; image_label là các phiên bản có tác giả và thời điểm do máy chủ ghi.
 * Hai bên luôn ghi trong cùng giao dịch.
 */
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { User } from '../auth/user.js';
import { audit, type Queryable } from '../db.js';
import { TRAITS, type CreateAnnotation } from './dto.js';

export const LABEL = `image_id AS "imageId", version, image_type AS "imageType", outline, outline_source AS "outlineSource", traits, note, confidence, quality,
  quality_reason AS "qualityReason", confirmed, recorded_by AS "recordedBy", recorded_at AS "recordedAt"`;

type Label = Omit<Partial<CreateAnnotation>, 'baseVersion'>;

/** Nội dung nhãn ở dạng so sánh được: bỏ trường trống, lý do chỉ có nghĩa khi ảnh Không đạt. */
export function labelContent(label: Record<string, any> | null | undefined): string {
  const l = label ?? {};
  return JSON.stringify([
    l.imageType ?? null, l.outline ?? null, l.outlineSource ?? null,
    TRAITS.map((t) => [l.traits?.[t]?.level ?? null, l.traits?.[t]?.note || null]),
    l.note || null, l.confidence ?? null, l.quality ?? null, l.quality === 'fail' ? l.qualityReason || null : null,
  ]);
}
const same = (a: Record<string, any> | null | undefined, aConfirmed: boolean, b: Record<string, any> | null | undefined, bConfirmed: boolean) =>
  aConfirmed === bConfirmed && labelContent(a) === labelContent(b);

/** Đủ phần để xác nhận nghiên cứu. Cùng điều kiện với missingForConfirm trong src/lib/images/imageLabel.ts. */
function check(body: Label) {
  if (body.outline?.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every((v) => typeof v === 'number' && v >= 0 && v <= 1))) {
    throw new BadRequestException('Mỗi điểm của vùng vết là [x, y] từ 0 đến 1.');
  }
  if (!body.confirmed) return;
  const missing = [
    !body.imageType && 'loại ảnh', (body.outline?.length ?? 0) < 3 && 'vùng vết', TRAITS.some((t) => !body.traits?.[t]?.level) && 'đủ 5 tính chất',
    !body.confidence && 'mức tin cậy', body.quality !== 'pass' && 'chất lượng Đạt',
  ].filter(Boolean);
  if (missing.length) throw new BadRequestException(`Chưa xác nhận được nhãn, còn thiếu: ${missing.join(', ')}.`);
}

/**
 * Thêm phiên bản nhãn. Phải đã khóa dòng hồ sơ (lockOwnedPatient). Nội dung và trạng thái xác nhận không đổi thì trả bản đang có.
 */
export async function writeLabel(tx: Queryable, user: User, imageId: string, body: CreateAnnotation) {
  const { rows: [image] } = await tx.query(
    `SELECT i.patient_id, i.excluded_at IS NOT NULL OR i.marks->>'status' = 'excluded' AS excluded, i.capture_set_id IS NOT NULL AND s.representative_image_id <> i.id AS supporting
     FROM wound_image i LEFT JOIN capture_set s ON s.id = i.capture_set_id WHERE i.id = $1`, [imageId]);
  if (image.supporting) throw new ConflictException('Chỉ gán nhãn cho ảnh đại diện của bộ.');
  if (image.excluded) throw new ConflictException('Ảnh đã bị loại, không gán nhãn.');
  check(body);
  const { rows: [latest] } = await tx.query(`SELECT ${LABEL} FROM image_label WHERE image_id = $1 ORDER BY version DESC LIMIT 1`, [imageId]);
  if ((latest?.version ?? 0) !== body.baseVersion) throw new ConflictException('Nhãn đã có phiên bản mới hơn. Tải lại rồi sửa trên bản mới nhất.');
  if (latest && same(latest, latest.confirmed, body, !!body.confirmed)) return { label: latest, added: false };
  const { rows: [label] } = await tx.query(
    `INSERT INTO image_label (image_id, version, image_type, outline, outline_source, traits, note, confidence, quality, quality_reason, confirmed, recorded_by, recorded_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now()) RETURNING ${LABEL}`,
    [imageId, body.baseVersion + 1, body.imageType, body.outline && JSON.stringify(body.outline), body.outlineSource, JSON.stringify(body.traits ?? {}), body.note,
      body.confidence, body.quality, body.quality === 'fail' ? body.qualityReason : null, body.confirmed ?? false, user.id],
  );
  await audit(tx, { actorId: user.id, action: body.confirmed ? 'label_confirm' : 'label_save', patientId: image.patient_id, targetType: 'wound_image', targetId: imageId, after: { version: label.version } });
  return { label, added: true };
}

type Marks = { label?: Record<string, any> } | null | undefined;
/** Nhãn gửi kèm phải trùng với nhãn trong marks, để hai bên không lệch nhau ngay từ lúc ghi. */
export function assertLabelMatches(user: User, marks: Marks, body: CreateAnnotation) {
  const shown = marks?.label;
  if (!same(shown, !!shown?.confirmedAt, body, !!body.confirmed) || (body.confirmed && shown?.confirmedBy !== user.id)) {
    throw new BadRequestException('Nhãn gửi kèm không khớp với nhãn trên ảnh.');
  }
}
export const labelChanged = (before: Marks, after: Marks) => !same(before?.label, !!before?.label?.confirmedAt, after?.label, !!after?.label?.confirmedAt);

/** Phiên bản nhãn mới nhất của ảnh i, tên l. */
export const LATEST_LABEL = 'LEFT JOIN LATERAL (SELECT * FROM image_label WHERE image_id = i.id ORDER BY version DESC LIMIT 1) l ON true';

const codes = (list: [string, string][]) => `array_remove(ARRAY[${list.map(([code, when]) => `CASE WHEN ${when} THEN '${code}' END`).join(', ')}], NULL)`;

/**
 * Lý do ảnh i không được dùng, không xét nhãn. Xét lại ở mỗi lần xuất.
 * Ứng dụng ghi phạm vi khung và trạng thái loại trong marks, cột riêng chỉ có ở dữ liệu nạp thẳng: đọc cả hai.
 */
export const USE_BLOCKERS = codes([
  ['excluded', `i.excluded_at IS NOT NULL OR i.marks->>'status' = 'excluded'`],
  ['invalid_source', `i.retake_requested IS NOT NULL OR i.marks->>'retakeRequested' <> '' OR i.marks->>'replacedBy' <> ''
    OR EXISTS (SELECT 1 FROM wound_image r WHERE r.replaces = i.id)
    OR EXISTS (SELECT 1 FROM capture_set s WHERE s.id = i.capture_set_id AND (s.status <> 'complete' OR s.needs_reconfirm))`],
  ['supporting', 'EXISTS (SELECT 1 FROM capture_set s WHERE s.id = i.capture_set_id AND s.representative_image_id <> i.id)'],
  ['frame_partial', `i.frame_fit = 'beyond' OR i.marks->>'frameFit' = 'beyond'`],
  ['no_consent', 'NOT coalesce((SELECT c.granted FROM patient_consent_current c WHERE c.patient_id = i.patient_id), false)'],
]);

/** So nhãn trên ảnh với phiên bản mới nhất. Lệch chỉ có ở dữ liệu ghi bằng bản cũ. */
const differs = (key: string, column: string) => `coalesce(nullif(i.marks->'label'->>'${key}', ''), '') <> coalesce(${column}, '')`;
const UNSYNCED = `(l.version IS NULL AND i.marks->'label'->>'confirmedAt' IS NOT NULL) OR (l.version IS NOT NULL AND i.marks ? 'label' AND (
  (i.marks->'label'->>'confirmedAt' IS NOT NULL) <> l.confirmed OR ${differs('quality', 'l.quality')} OR ${differs('confidence', 'l.confidence')} OR ${differs('imageType', 'l.image_type')}
  OR nullif(i.marks->'label'->'outline', 'null') IS DISTINCT FROM nullif(l.outline, 'null')
  OR ${TRAITS.map((t) => `i.marks->'label'->'traits'->'${t}'->>'level' IS DISTINCT FROM l.traits->'${t}'->>'level'`).join(' OR ')}))`;

/** Lý do nhãn mới nhất (l) chưa dùng được. Trạng thái trên ảnh không bao giờ thay cho xác nhận trong image_label. */
export const LABEL_BLOCKERS = codes([
  ['quality_fail', `l.quality = 'fail'`],
  ['awaiting_label', `l.quality IS DISTINCT FROM 'fail' AND (l.confirmed AND l.quality = 'pass') IS NOT TRUE`],
  ['label_unsynced', UNSYNCED],
]);
