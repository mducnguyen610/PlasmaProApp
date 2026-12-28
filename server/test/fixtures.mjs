/** Dữ liệu mô phỏng qua được bước kiểm của máy chủ (src/lib/assessment/recordRules.ts). Dùng chung cho mọi tệp kiểm thử. */
import { createHash, randomUUID } from 'node:crypto';
import { ensureTrialCatalog } from '../../src/lib/assessment/criteriaCatalog.ts';
import { currentCatalog } from '../../src/lib/assessment/criteriaAssessment.ts';
import { FIXED_STAMP } from '../../src/lib/measure/stampCalibration.ts';
import { captureGate, gateRecord } from '../../src/lib/capture/gate.ts';

export const now = () => new Date().toISOString();
export const WIDTH = 100, HEIGHT = 80;
export const emptyData = () => ensureTrialCatalog({
  accounts: [], patients: [], wounds: [], images: [], evaluations: [], plans: [], devices: [], sessions: [], sessionNotes: [], reports: [], syncErrors: [],
  captureSets: [], captureDrafts: [], counters: { image: 0, patient: 0 },
}, now());

export const segment = (marker, body) => Buffer.concat([Buffer.from([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff]), body]);
/** JPEG tối thiểu đúng cấu trúc: SOI, APP0, SOF0 (kích thước), SOS, dữ liệu, EOI. `extra` chèn sau SOI. */
export const jpeg = (n = 0, { width = WIDTH, height = HEIGHT, extra = [] } = {}) => Buffer.concat([
  Buffer.from([0xff, 0xd8]), ...extra, segment(0xe0, Buffer.from('JFIF\0')), segment(0xc0, Buffer.from([8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0])),
  segment(0xda, Buffer.from([1, 2])), Buffer.from([n, 0xff, 0, 3, 0xff, 0xd9]),
]);
export const jpegUrl = (n) => `data:image/jpeg;base64,${jpeg(n).toString('base64')}`;

const gate = gateRecord(captureGate({ ar: false, cameraReady: true, readiness: { checks: [
  { key: 'wound', label: 'wound', ok: true, detail: '', required: true }, { key: 'light', label: 'light', ok: true, detail: '', required: true },
], ready: true, headline: '', tone: 'green' } }), now());
/** Tem 15 mm ở góc ảnh, tọa độ 0..1. */
export const STAMP = [[0.7, 0.6], [0.9, 0.6], [0.9, 0.85], [0.7, 0.85]];
export const capture = (extra = {}) => ({
  schemaVersion: '1.0', captureId: `CAP-${randomUUID()}`, sessionId: 's', selectedFrameId: 'f', imageSource: 'live_camera', mode: 'guided_photo', width: WIDTH, height: HEIGHT,
  capturedAt: now(), recordedAt: now(), sourceDateKnown: true, roi: { x: 0, y: 0, width: 1, height: 1 }, roiCoordinates: 'saved_image_normalized', previewGuideMapped: false,
  quality: { profileId: 'q', profileValidated: false, lighting: 'unknown', sharpness: 'unknown', reflection: 'unknown', movement: 'unknown', metrics: null, warnings: [] },
  capabilities: { platform: 'web' }, visualReview: { framing: true, lighting: true, sharpness: true, reviewedAt: 'x' },
  distance: { valueM: null, source: 'none', status: 'unavailable' }, automaticMeasurement: { areaCm2: null, status: 'unavailable', method: null, reasonCodes: [] },
  manualReference: { areaCm2: null, method: null, confirmedBy: null, confirmedAt: null }, geometry: null, gate,
  framing: { mode: 'standard', whole: true, stamps: [STAMP] }, ...extra,
});
export const imageMeta = (extra = {}) => ({ id: randomUUID(), width: WIDTH, height: HEIGHT, capture: capture(), ...extra });

/** Nội dung phiếu đủ mục bắt buộc theo danh mục hiện hành. values: { mã tiêu chí: { status, value } } */
export function criteriaContent({ imageId = null, captureSetId = null, areaCm2 = null, values = {}, ...rest } = {}) {
  const catalog = currentCatalog(emptyData());
  const results = catalog.criteria.filter((c) => c.required || values[c.id])
    .map((c) => ({ criterionId: c.id, catalogVersion: catalog.version, source: 'doctor', status: 'unable', value: null, ...values[c.id] }));
  return { areaCm2, criteria: { kind: 'criteria', catalogVersion: catalog.version, imageId, captureSetId, results }, ...rest };
}
export const CATALOG_VERSION = String(currentCatalog(emptyData()).version);
/** Phần bác sĩ đánh dấu trên ảnh đo: vùng mô đã xác nhận, tem, đường đối chiếu, dài và rộng. Diện tích vẫn đo bằng thước. */
export const MARKED = {
  tissue: { regions: [{ id: 'R1', tissue: 'granulation', polygon: [[0.35, 0.22], [0.58, 0.22], [0.58, 0.45]], source: 'draw' }], confirm: true },
  marks: { frameFit: 'within', target: [0.5, 0.3], head: null, lines: { length: { a: [0.2, 0.2], b: [0.6, 0.6] }, width: { a: [0.6, 0.2], b: [0.5, 0.45] } }, dims: { lengthCm: 3.4, widthCm: 1.6 } },
  stamp: { kind: 'stamp', corners: STAMP, size: FIXED_STAMP, imageWidth: WIDTH, imageHeight: HEIGHT },
  review: { accepted: false, segment: { a: [0.2, 0.2], b: [0.6, 0.2] } },
};

/** Đủ câu trước khi kê, dùng được cho mọi vị trí vết. */
export const CHECKS = { goal: 'both', bed_prep: 'cleaned', moisture: 'moist', limb_pulse: 'present', sensation: 'intact', caution: ['none'] };
/** Thông số máy cần: mức, chế độ, thời gian. */
export const DOSE = { durationSec: 180, doseLevel: 2, treatmentMode: 'cold' };
/** Ảnh vết chụp hôm nay, chất lượng Đạt: phác đồ mới cần một ảnh như vậy làm căn cứ. Trả mã ảnh. */
export async function basisPhoto(db, woundId, { quality = 'pass', capturedAt = now() } = {}) {
  const bytes = jpeg(200), id = randomUUID();
  await db.query(
    `INSERT INTO wound_image (id, patient_id, wound_id, source, storage_key, sha256, byte_size, mime, width, height, captured_at, uploaded_by, marks)
     SELECT $1, w.patient_id, w.id, 'doctor', $1::uuid::text, $3, $4, 'image/jpeg', $5, $6, $7, p.doctor_id, $8 FROM wound w JOIN patient p ON p.id = w.patient_id WHERE w.id = $2`,
    [id, woundId, createHash('sha256').update(bytes).digest(), bytes.length, WIDTH, HEIGHT, capturedAt, { label: { quality } }]);
  return id;
}
