/**
 * Bản gọn của GET /patients/mine cho danh sách và trang chủ, cùng dạng ServerRecord với bản đầy đủ.
 * Chỉ bỏ phần nặng mà các danh sách không đọc: tọa độ viền, vùng mô, thông số chụp, nội dung từng tiêu chí, phiên cũ.
 * serverSummary.test.mjs so kết quả các hàm danh sách của ứng dụng trên hai bản. Thêm trường cho danh sách thì thêm ở đây.
 */
import { SESSION } from '../care/service.js';
import { IMAGE_FROM } from '../images/service.js';

/** Giữ các khóa này của một đối tượng jsonb, bỏ khóa trống. */
const pick = (from: string, keys: string[]) => `jsonb_strip_nulls(jsonb_build_object(${keys.map((k) => `'${k}', ${from}->'${k}'`).join(', ')}))`;
/** Danh sách chỉ hỏi có hay không: thay nội dung bằng {}. */
const present = (from: string, keys: string[]) => keys.map((k) => `'${k}', CASE WHEN jsonb_typeof(${from}->'${k}') <> 'null' THEN '{}'::jsonb END`).join(', ');

const LABEL = `CASE WHEN jsonb_typeof(i.marks->'label') = 'object' THEN (i.marks->'label') - '{outlineSource,quads}'::text[]
  || CASE WHEN jsonb_typeof(i.marks->'label'->'outline') = 'array' THEN jsonb_build_object('outline', jsonb_path_query_array(i.marks->'label'->'outline', '$[0 to 2]')) ELSE '{}' END END`;
const MARKS = `CASE WHEN i.marks IS NOT NULL THEN ${pick('i.marks', [
  'filename', 'captureDate', 'areaCm2', 'measureMethod', 'status', 'excludeReason', 'retakeRequested', 'replacedBy', 'history', 'verification', 'frameFit',
  'independentArea', 'stampReview', 'displayCover', 'researchUri', 'demoAsset', 'send',
])} || jsonb_strip_nulls(jsonb_build_object('label', ${LABEL}, 'stampEstimate', ${pick("i.marks->'stampEstimate'", ['areaCm2'])},
  'stamp', CASE WHEN jsonb_typeof(i.marks->'stamp') = 'object' THEN ${pick("i.marks->'stamp'", ['invalidatedAt'])} END,
  'set', CASE WHEN jsonb_typeof(i.marks->'set') = 'object' THEN (i.marks->'set') - '{history,checkedPairs,coverage}'::text[] END,
  ${present('i.marks', ['lines', 'tissue', 'dims', 'target', 'head'])})) END`;
const CAPTURE = `CASE WHEN i.capture IS NOT NULL THEN ${pick('i.capture', ['capturedAt', 'sourceDateKnown', 'imageSource', 'mode', 'referenceOnly'])}
  || jsonb_strip_nulls(jsonb_build_object('automaticMeasurement', ${pick("i.capture->'automaticMeasurement'", ['areaCm2', 'status'])},
  'framing', CASE WHEN jsonb_typeof(i.capture->'framing') = 'object' THEN ${pick("i.capture->'framing'", ['mode', 'whole', 'view'])} END, ${present('i.capture', ['wound', 'ar'])})) END`;

export const SUMMARY = {
  images: `SELECT i.patient_id AS "patientId", i.uploaded_at AS "uploadedAt", i.uploaded_by AS "uploadedBy", i.id, i.wound_id AS "woundId", i.visit_id AS "visitId",
      i.capture_set_id AS "captureSetId", i.set_seq AS "setSeq", i.source, i.mime, i.captured_at AS "capturedAt", i.shared_at AS "sharedAt",
      s.representative_image_id = i.id AS representative, ${MARKS} AS marks, ${CAPTURE} AS capture ${IMAGE_FROM}
    WHERE i.patient_id = ANY ($1) ORDER BY i.captured_at, i.set_seq`,
  evaluations: `SELECT patient_id AS "patientId", id, wound_id AS "woundId", visit_id AS "visitId", capture_set_id AS "captureSetId", image_id AS "imageId", doctor_id AS "doctorId",
      evaluated_at AS "evaluatedAt", area_cm2::float8 AS "areaCm2", trend, severity, to_char(next_review, 'YYYY-MM-DD') AS "nextReview", visible_to_patient AS "visibleToPatient", revision,
      ${pick('content', ['date', 'evaluatedAt', 'updatedAt', 'createdAt'])} || jsonb_strip_nulls(jsonb_build_object(
        'criteria', CASE WHEN jsonb_typeof(content->'criteria') = 'object' THEN ${pick("content->'criteria'", ['kind', 'catalogVersion', 'captureSetId', 'imageId', 'areaMethod'])} END,
        ${present('content', ['labels'])})) AS content
    FROM evaluation WHERE patient_id = ANY ($1) ORDER BY evaluated_at`,
  // Phiên gần nhất của mỗi vết và mỗi máy: thời điểm cập nhật của hồ sơ và lần đồng bộ của máy.
  sessions: `SELECT ${SESSION} FROM treatment_session p WHERE p.id IN (
      (SELECT DISTINCT ON (wound_id) id FROM treatment_session WHERE patient_id = ANY ($1) ORDER BY wound_id, started_at DESC)
      UNION (SELECT DISTINCT ON (device_id) id FROM treatment_session WHERE patient_id = ANY ($1) ORDER BY device_id, received_at DESC)) ORDER BY p.started_at`,
};
/** Danh sách không đọc các bảng này. */
export const SUMMARY_SKIPS = ['sessionNotes', 'evaluationRevisions', 'clinicalForms', 'deviceLinks'];
