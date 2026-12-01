/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 4, 5, 6, 11): lưu một lần chụp và đánh giá vào hồ sơ. Hàm thuần, chạy được bằng node.
 *
 * Mô hình: Bệnh nhân → Vết thương → Ảnh → Đánh giá. Đánh giá giữ woundId và (tùy chọn) imageId; một ảnh có thể có nhiều đánh giá.
 * - Luồng A (new_wound): ảnh chụp trước, chưa thuộc hồ sơ; chỉ khi lưu mới tạo (nếu cần) hồ sơ theo mã, vết thương mới, ảnh, đánh giá,
 *   tất cả trong MỘT lần ghi. Hủy trước khi lưu thì không có gì vào dữ liệu.
 * - Luồng B (existing_wound): ảnh và đánh giá vào đúng woundId đã chọn, không tạo vết mới, không đổi woundId.
 * - Lưu lặp (bấm lưu nhiều lần, hoặc gửi lại sau lỗi) với cùng captureId không tạo bản ghi trùng.
 * - Dữ liệu AI (capture.automaticMeasurement, capture.wound) không bị ghi đè; số đo tham chiếu của bác sĩ lưu riêng.
 * - Thiếu giá trị là null, không đổi thành 0.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { canManagePatient } from './access.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { assessmentProblems, causeProblem, locationProblem, locationText, PROGRESS_TO_TREND, severityToLegacy, SYMPTOM_SOURCES, type AssessmentLabels, type CauseConfirmationCode, type CauseGroupCode, type CauseSubtypeCode, type LocationCode, type WoundCause, } from './clinicalCatalog.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { gateRecordValid } from './capture/gate.ts';
import type { CaptureMetadata } from './capture/types.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { MEASURE_METHODS } from './measureMethod.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { buildFilename } from './naming.ts';
import type { Account, AppData, Evaluation, EvaluationSnapshot, ImageVerification, Patient, VerificationStatus, Wound, WoundImage } from './types.ts';

export const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  match: 'Phù hợp',
  mismatch: 'Không phù hợp',
  no_result: 'Không có kết quả để kiểm chứng',
};

/** Mã hồ sơ kế tiếp dạng BN-001. Lấy số lớn nhất đã dùng (kể cả mã cũ dạng BN001) cộng 1 nên không trùng số. */
export function nextPatientCode(patients: Pick<Patient, 'code'>[], counter = 0): { code: string; n: number } {
  const used = patients.map((p) => Number(p.code.replace(/\D/g, '')) || 0);
  const n = Math.max(counter, 0, ...used) + 1;
  let code = `BN-${String(n).padStart(3, '0')}`;
  // Phòng hờ: không bao giờ trả mã đã có.
  let k = n;
  while (patients.some((p) => p.code === code)) { k += 1; code = `BN-${String(k).padStart(3, '0')}`; }
  return { code, n: k };
}

/** Hồ sơ chỉ có mã. Không có họ tên, điện thoại, ngày sinh, năm sinh, giới; không điền giá trị giả cho các trường đó. */
export function codeOnlyPatient(args: { id: string; code: string; doctorId: string; today: string; researchCode: string }): Patient {
  return {
    id: args.id, code: args.code, identity: 'code_only', researchCode: args.researchCode, doctorId: args.doctorId,
    // Đồng ý nghiên cứu do bệnh nhân tự chọn khi kích hoạt tài khoản (quy trình cũ giữ nguyên); mặc định chưa đồng ý.
    researchConsent: false, createdAt: args.today,
  };
}

export function nextWoundCode(wounds: Pick<Wound, 'patientId' | 'code'>[], patientId: string): string {
  const used = wounds.filter((w) => w.patientId === patientId).map((w) => Number(w.code.replace(/\D/g, '')) || 0);
  return `VT${String(Math.max(0, ...used) + 1).padStart(2, '0')}`;
}

export function snapshotOf(wound: Wound, image: WoundImage | undefined): EvaluationSnapshot {
  const cap = image?.capture;
  return {
    location: wound.location,
    ...(wound.locationCode ? { locationCode: wound.locationCode } : {}),
    ...(wound.cause ? { cause: wound.cause } : {}),
    detection: cap ? { found: !!cap.wound, detector: cap.wound?.detector ?? null, confidence: cap.wound?.confidence ?? null } : null,
    aiAreaCm2: cap?.automaticMeasurement.areaCm2 ?? null,
    aiAreaStatus: cap ? cap.automaticMeasurement.status : 'no_capture',
    referenceAreaCm2: image?.verification ? image.verification.referenceAreaCm2 : (image?.areaCm2 ?? null),
    referenceMethod: image?.verification ? image.verification.referenceMethod : (image?.areaCm2 != null ? image?.measureMethod ?? null : null),
    verification: image?.verification?.status ?? null,
    imageSource: cap?.imageSource ?? null,
    captureProfile: cap?.gate?.profile ?? null,
  };
}

export function evaluationFromLabels(args: {
  id: string; wound: Wound; image: WoundImage | undefined; labels: AssessmentLabels; doctorId: string; now: string; today: string;
}): Evaluation {
  const { labels } = args;
  return {
    id: args.id, woundId: args.wound.id, patientId: args.wound.patientId,
    ...(args.image ? { imageId: args.image.id } : {}),
    date: args.today, evaluatedAt: args.now, capturedAt: args.image?.capture?.capturedAt ?? null,
    doctorId: args.doctorId,
    // Diện tích của đánh giá là số đo tham chiếu của bác sĩ (nếu có), không phải số AI.
    areaCm2: args.image?.verification?.referenceAreaCm2 ?? null,
    // Không có chữ tự do trong biểu mẫu mới: các trường chữ cũ để trống.
    characteristics: '', symptoms: '', instructions: '',
    symptomSource: SYMPTOM_SOURCES.find((s) => s.code === labels.symptomSource)!.label,
    // Ánh xạ một chiều, đúng nghĩa, để màn cũ (biểu đồ, bệnh nhân) đọc được.
    trend: PROGRESS_TO_TREND[labels.progress],
    ...(severityToLegacy(labels.severity) ? { severity: severityToLegacy(labels.severity) } : {}),
    ...(labels.reviewDate !== 'undetermined' ? { nextReview: labels.reviewDate } : {}),
    visibleToPatient: labels.visibleToPatient,
    labels,
    snapshot: snapshotOf(args.wound, args.image),
  };
}

export interface VerificationInput { status: VerificationStatus; referenceAreaCm2: number | null; referenceMethod: string | null }

export function verificationProblem(v: VerificationInput | undefined, capture: CaptureMetadata | undefined): string | null {
  if (!v || !(v.status in VERIFICATION_LABEL)) return 'Chọn kết quả kiểm chứng.';
  // Không có kết quả nhận diện thì không thể "phù hợp" hay "không phù hợp".
  if (!capture?.wound && v.status !== 'no_result') return 'Ảnh không có kết quả nhận diện, chỉ chọn được "Không có kết quả để kiểm chứng".';
  if (v.referenceAreaCm2 !== null) {
    if (!Number.isFinite(v.referenceAreaCm2) || v.referenceAreaCm2 <= 0) return 'Diện tích tham chiếu phải lớn hơn 0, hoặc để trống.';
    if (!v.referenceMethod || !(MEASURE_METHODS as readonly string[]).includes(v.referenceMethod)) return 'Chọn phương pháp đo diện tích tham chiếu.';
  } else if (v.referenceMethod) return 'Chưa nhập diện tích tham chiếu nên không ghi phương pháp đo.';
  return null;
}

export type PatientChoice = { kind: 'existing'; id: string } | { kind: 'new' };
export type WoundChoice =
  | { kind: 'existing'; id: string }
  | { kind: 'new'; locationCode: LocationCode; cause: { group: CauseGroupCode; subtype: CauseSubtypeCode | null; confirmation: CauseConfirmationCode } };

export interface CaptureRecordInput {
  flow: 'new_wound' | 'existing_wound';
  photo: { uri: string; ext: WoundImage['ext']; captureDate: string; capture: CaptureMetadata };
  patient: PatientChoice;
  wound: WoundChoice;
  verification: VerificationInput;
  labels: AssessmentLabels;
}
export interface CaptureRecordIds { patientId: string; researchCode: string; woundId: string; imageId: string; evaluationId: string }
export interface CaptureRecordResult { data: AppData; patientId: string; woundId: string; imageId: string; evaluationId: string; duplicate: boolean }

export class CaptureRecordError extends Error {}

/**
 * Áp một lần lưu lên dữ liệu. Ném CaptureRecordError khi đầu vào không hợp lệ; không sửa dữ liệu khi lỗi.
 * Đã có ảnh cùng captureId thì trả kết quả cũ, duplicate = true, dữ liệu không đổi.
 */
export function applyCaptureRecord(d: AppData, input: CaptureRecordInput, ctx: { actor: Account | null; now: string; today: string; ids: CaptureRecordIds }): CaptureRecordResult {
  const fail = (m: string): never => { throw new CaptureRecordError(m); };
  const { actor, now, today, ids } = ctx;
  if (!actor || actor.locked || actor.pendingApproval || actor.role !== 'doctor') fail('Chỉ bác sĩ được lưu ảnh và đánh giá.');
  const capId = input.photo.capture?.captureId;
  if (!capId) fail('Thiếu mã lần chụp.');
  const prior = d.images.find((i) => i.capture?.captureId === capId);
  if (prior) {
    const ev = d.evaluations.find((e) => e.imageId === prior.id);
    return { data: d, patientId: prior.patientId, woundId: prior.woundId, imageId: prior.id, evaluationId: ev?.id ?? '', duplicate: true };
  }
  // Mục 7: chỉ nhận ảnh đã qua cổng điều kiện của đúng chế độ, kể cả ảnh thư viện (cổng ảnh tĩnh).
  if (!gateRecordValid(input.photo.capture.gate)) fail('Ảnh chưa qua đủ điều kiện chụp bắt buộc nên không lưu được.');
  if ((input.photo.capture.gate!.profile === 'gallery_static') !== (input.photo.capture.imageSource === 'gallery')) fail('Nguồn ảnh không khớp với kiểm tra đã chạy.');
  if (input.photo.capture.automaticMeasurement.areaCm2 !== null && !input.photo.capture.ar) fail('Diện tích tự động chỉ được lưu khi có dữ liệu phiên AR.');
  const vErr = verificationProblem(input.verification, input.photo.capture);
  if (vErr) fail(vErr);

  // Hồ sơ.
  let patient: Patient;
  let newPatient: Patient | null = null;
  let patientCounter = d.counters.patient;
  if (input.patient.kind === 'existing') {
    const pid = input.patient.id;
    patient = d.patients.find((p) => p.id === pid) ?? fail('Không tìm thấy hồ sơ bệnh nhân.');
    if (!canManagePatient(actor, patient)) fail('Chỉ bác sĩ phụ trách được lưu vào hồ sơ này.');
    if (patient.archivedAt) fail('Hồ sơ đã lưu trữ, chỉ xem được.');
  } else {
    if (input.flow !== 'new_wound') fail('Luồng vết thương cũ không tạo hồ sơ mới.');
    const next = nextPatientCode(d.patients, d.counters.patient);
    patientCounter = next.n;
    newPatient = codeOnlyPatient({ id: ids.patientId, code: next.code, doctorId: actor!.id, today, researchCode: ids.researchCode });
    patient = newPatient;
  }

  // Vết thương.
  let wound: Wound;
  let newWound: Wound | null = null;
  if (input.wound.kind === 'existing') {
    if (input.flow !== 'existing_wound') fail('Luồng vết thương mới phải tạo vết thương mới.');
    const wid = input.wound.id;
    wound = d.wounds.find((w) => w.id === wid) ?? fail('Không tìm thấy vết thương.');
    if (wound.patientId !== patient.id) fail('Vết thương không thuộc hồ sơ đã chọn.');
    if (wound.status === 'closed') fail('Vết thương đã kết thúc theo dõi.');
  } else {
    if (input.flow !== 'new_wound') fail('Luồng vết thương cũ không tạo vết thương mới.');
    const lErr = locationProblem(input.wound.locationCode);
    if (lErr) fail(lErr);
    const cErr = causeProblem(input.wound.cause);
    if (cErr) fail(cErr);
    const cause: WoundCause = { ...input.wound.cause, at: now, by: actor!.id };
    newWound = {
      id: ids.woundId, patientId: patient.id, code: nextWoundCode(d.wounds, patient.id),
      location: locationText(input.wound.locationCode), locationCode: input.wound.locationCode,
      cause, startDate: today, status: 'active', updatedAt: now,
    };
    wound = newWound;
  }

  const hasPrevious = d.evaluations.some((e) => e.woundId === wound.id);
  const problems = assessmentProblems(input.labels, today, { hasPrevious });
  if (problems.length) fail(problems.map((p) => p.message).join(' '));
  if (d.images.some((i) => i.id === ids.imageId)) fail('Mã ảnh đã được dùng, hãy lưu lại.');

  const ref = input.verification.referenceAreaCm2;
  const verification: ImageVerification = { ...input.verification, by: actor!.id, at: now };
  const capture: CaptureMetadata = {
    ...input.photo.capture,
    // Số đo tham chiếu ghi vào manualReference như luồng cũ; automaticMeasurement giữ nguyên.
    manualReference: ref === null
      ? { areaCm2: null, method: null, confirmedBy: null, confirmedAt: null }
      : { areaCm2: ref, method: input.verification.referenceMethod, confirmedBy: actor!.id, confirmedAt: now },
  };
  const image: WoundImage = {
    id: ids.imageId, woundId: wound.id, patientId: patient.id, uri: input.photo.uri, ext: input.photo.ext,
    filename: buildFilename(patient.code, wound.code, ids.imageId, ref, input.photo.ext),
    captureDate: input.photo.captureDate, uploadDate: today, uploadedBy: actor!.id, source: 'doctor',
    areaCm2: ref, ...(ref !== null ? { measureMethod: input.verification.referenceMethod! } : {}),
    status: ref === null ? 'unlabeled' : 'labeled', history: [], capture, verification,
  };
  const evaluation = evaluationFromLabels({ id: ids.evaluationId, wound, image, labels: input.labels, doctorId: actor!.id, now, today });
  const imageNumber = Number(ids.imageId.replace(/\D/g, '')) || 0;
  return {
    data: {
      ...d,
      patients: newPatient ? [...d.patients, newPatient] : d.patients,
      wounds: newWound ? [...d.wounds, newWound] : d.wounds.map((w) => (w.id === wound.id ? { ...w, updatedAt: now } : w)),
      images: [...d.images, image],
      evaluations: [...d.evaluations, evaluation],
      counters: { ...d.counters, patient: patientCounter, image: Math.max(d.counters.image, imageNumber) },
    },
    patientId: patient.id, woundId: wound.id, imageId: image.id, evaluationId: evaluation.id, duplicate: false,
  };
}

/** Đánh giá mới theo danh mục cho vết thương có sẵn (màn Đánh giá), có thể gắn một ảnh của chính vết đó. */
export function applyLabeledEvaluation(d: AppData, input: { woundId: string; imageId?: string; labels: AssessmentLabels }, ctx: { actor: Account | null; now: string; today: string; id: string }): AppData {
  const fail = (m: string): never => { throw new CaptureRecordError(m); };
  const wound = d.wounds.find((w) => w.id === input.woundId) ?? fail('Không tìm thấy vết thương.');
  const patient = d.patients.find((p) => p.id === wound.patientId);
  if (!canManagePatient(ctx.actor, patient)) fail('Chỉ bác sĩ phụ trách được thêm đánh giá.');
  if (patient?.archivedAt) fail('Hồ sơ đã lưu trữ, chỉ xem được.');
  const image = input.imageId ? d.images.find((i) => i.id === input.imageId) : undefined;
  if (input.imageId && image?.woundId !== wound.id) fail('Ảnh được chọn không thuộc vết thương này.');
  const problems = assessmentProblems(input.labels, ctx.today, { hasPrevious: d.evaluations.some((e) => e.woundId === wound.id) });
  if (problems.length) fail(problems.map((p) => p.message).join(' '));
  const ev = evaluationFromLabels({ id: ctx.id, wound, image, labels: input.labels, doctorId: ctx.actor!.id, now: ctx.now, today: ctx.today });
  return { ...d, evaluations: [...d.evaluations, ev] };
}

/** Sửa nguyên nhân của vết thương. Nguyên nhân cũ vào causeHistory; đánh giá cũ giữ snapshot nên lịch sử không mất. */
export function applyWoundCause(d: AppData, woundId: string, cause: { group: CauseGroupCode; subtype: CauseSubtypeCode | null; confirmation: CauseConfirmationCode }, ctx: { actor: Account | null; now: string }): AppData {
  const fail = (m: string): never => { throw new CaptureRecordError(m); };
  const wound = d.wounds.find((w) => w.id === woundId) ?? fail('Không tìm thấy vết thương.');
  if (!canManagePatient(ctx.actor, d.patients.find((p) => p.id === wound.patientId))) fail('Chỉ bác sĩ phụ trách được sửa nguyên nhân.');
  const err = causeProblem(cause);
  if (err) fail(err);
  const next: WoundCause = { ...cause, at: ctx.now, by: ctx.actor!.id };
  return {
    ...d,
    wounds: d.wounds.map((w) => (w.id !== woundId ? w : { ...w, cause: next, causeHistory: w.cause ? [...(w.causeHistory ?? []), w.cause] : w.causeHistory, updatedAt: ctx.now })),
  };
}

// ---- Trạng thái dữ liệu (màn Dữ liệu) ----

export type DataStatus = 'excluded' | 'no_evaluation' | 'incomplete' | 'outline_rejected' | 'no_consent' | 'eligible';
export const DATA_STATUS_LABEL: Record<DataStatus, string> = {
  excluded: 'Đã loại',
  no_evaluation: 'Chưa có đánh giá lâm sàng',
  incomplete: 'Đánh giá chưa đầy đủ',
  outline_rejected: 'Không chấp nhận kết quả tự động',
  no_consent: 'Chưa có đồng ý nghiên cứu',
  eligible: 'Đủ điều kiện nghiên cứu',
};

/**
 * Trạng thái một ảnh theo tiêu chí của bản demo (đề xuất, chờ ĐH Y Hà Nội xác nhận):
 * - excluded: bác sĩ đánh dấu Không sử dụng.
 * - no_evaluation: chưa có đánh giá theo danh mục gắn với ảnh.
 * - incomplete: có đánh giá nhưng chưa kiểm chứng kết quả nhận diện, hoặc ảnh không qua cổng điều kiện (ảnh cũ trước bản demo).
 * - outline_rejected: bác sĩ kiểm chứng vùng khoanh là Không phù hợp. Vùng khoanh tự động bị bác bỏ không bao giờ là nhãn đã xác nhận,
 *   nên ảnh không đủ điều kiện cho đến khi có quy tắc khác (chờ ĐH Y Hà Nội). Nhận định lâm sàng của bác sĩ vẫn lưu đầy đủ.
 * - no_consent: đủ dữ liệu nhưng bệnh nhân chưa đồng ý dùng dữ liệu cho nghiên cứu.
 * - eligible: đủ các điều kiện trên. Không tự xuất; quyền xuất giữ nguyên (researchAccess, màn xuất có sẵn).
 */
export function dataStatus(d: Pick<AppData, 'evaluations' | 'patients'>, im: WoundImage): DataStatus {
  if (im.status === 'excluded') return 'excluded';
  const labeled = d.evaluations.some((e) => e.imageId === im.id && !!e.labels);
  if (!labeled) return 'no_evaluation';
  if (!im.verification || !gateRecordValid(im.capture?.gate)) return 'incomplete';
  if (im.verification.status === 'mismatch') return 'outline_rejected';
  if (!d.patients.find((p) => p.id === im.patientId)?.researchConsent) return 'no_consent';
  return 'eligible';
}

export function datasetCounts(d: Pick<AppData, 'evaluations' | 'patients'>, images: WoundImage[]) {
  const st = images.map((im) => dataStatus(d, im));
  return {
    total: images.length,
    withReference: images.filter((im) => (im.verification ? im.verification.referenceAreaCm2 !== null : im.areaCm2 !== null)).length,
    withEvaluation: images.filter((im) => d.evaluations.some((e) => e.imageId === im.id && !!e.labels)).length,
    incomplete: st.filter((s) => s === 'incomplete' || s === 'no_evaluation').length,
    excluded: st.filter((s) => s === 'excluded').length,
    outlineRejected: st.filter((s) => s === 'outline_rejected').length,
    eligible: st.filter((s) => s === 'eligible').length,
  };
}
