/**
 * Lưu một lần chụp và đánh giá vào hồ sơ. Hàm thuần, chạy được bằng node.
 *
 * Mô hình: Bệnh nhân → Vết thương → Ảnh → Đánh giá. Đánh giá giữ woundId và (tùy chọn) imageId; một ảnh có thể có nhiều đánh giá.
 * - Luồng A (new_wound): ảnh chụp trước, chưa thuộc hồ sơ; chỉ khi lưu mới tạo (nếu cần) hồ sơ theo mã, vết thương mới, ảnh, đánh giá,
 *   tất cả trong MỘT lần ghi. Hủy trước khi lưu thì không có gì vào dữ liệu.
 * - Luồng B (existing_wound): ảnh và đánh giá vào đúng woundId đã chọn, không tạo vết mới, không đổi woundId.
 * - Lưu lặp (bấm lưu nhiều lần, hoặc gửi lại sau lỗi) với cùng captureId không tạo bản ghi trùng.
 * - Dữ liệu AI (capture.automaticMeasurement, capture.wound) không bị ghi đè; số đo tham chiếu của bác sĩ lưu riêng.
 * - Thiếu giá trị là null, không đổi thành 0.
 */
import { coverageComplete, tissueDecisionProblem, framingProblem, otherAreas, protocolProblem } from './protocol.ts';
import { canManagePatient } from '../access.ts';
import { SET_MAX, applyRefreshReconfirm, assessmentSourceProblem, markSourceProblem } from './captureSet.ts';
import {
  causeProblem,
  labelsProblems,
  locationProblem,
  PROGRESS_TO_TREND,
  severityToLegacy,
  SYMPTOM_SOURCES,
  type AssessmentLabels,
  type CauseConfirmationCode,
  type CauseGroupCode,
  type CauseSubtypeCode,
  type LocationCode,
  type WoundCause,
} from '../assessment/clinicalCatalog.ts';
import { gateRecordValid } from './gate.ts';
import { canUseTemplates, customProblems, TemplateError, type CustomAssessment } from '../assessment/deptTemplate.ts';
import {
  applyLabelPatch,
  withLabelPatch,
  EXPORT_BLOCKER_LABEL,
  exportBlockers,
  researchSourceValid,
  type ExportBlocker,
  type ImageLabel,
  type LabelEvent,
  type Point,
} from '../images/imageLabel.ts';
import { applyTissue, regionProblems, type TissueRegion } from '../measure/tissueRegions.ts';
import type { CaptureMetadata } from './types.ts';
import { MEASURE_METHODS } from '../measure/measureMethod.ts';
import { buildFilename } from '../naming.ts';
import { headByStamp } from '../images/bodyDirection.ts';
import {
  marksProblem,
  measurable,
  type FrameFit,
  type HeadMark,
  type ManualDims,
  type Segment,
} from '../images/photoMarks.ts';
import type {
  Account,
  AppData,
  CaptureSet,
  Evaluation,
  ShotEvent,
  EvaluationSnapshot,
  ImageVerification,
  Patient,
  VerificationStatus,
  VisitRecord,
  Wound,
  WoundImage,
} from '../types.ts';
import { nextVisitCode } from '../wound/visits.ts';
import {
  segmentCmByStamp,
  invalidateStamp,
  stampEstimate,
  stampFromInput,
  type StampInput,
} from '../measure/stampCalibration.ts';
import { woundLocationText, woundShortName } from '../wound/woundLocation.ts';
import { isOtherSite, parseOnset } from '../wound/woundSites.ts';

export const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  not_reviewed: 'Chưa kiểm chứng viền ban đầu',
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
  while (patients.some((p) => p.code === code)) {
    k += 1;
    code = `BN-${String(k).padStart(3, '0')}`;
  }
  return { code, n: k };
}

/** Hồ sơ chỉ có mã. Không có họ tên, điện thoại, ngày sinh, năm sinh, giới; không điền giá trị giả cho các trường đó. */
/** Giờ Việt Nam kèm múi, để 10 ký tự đầu vẫn là ngày tại chỗ. Dùng cho giờ tạo hồ sơ. */
export const vnTimestamp = (at = Date.now()) => new Date(at + 420 * 60000).toISOString().slice(0, 19) + '+07:00';

export function codeOnlyPatient(args: {
  id: string;
  code: string;
  doctorId: string;
  today: string;
  researchCode: string;
  createdAt?: string;
}): Patient {
  return {
    id: args.id,
    code: args.code,
    identity: 'code_only',
    researchCode: args.researchCode,
    doctorId: args.doctorId,
    // Đồng ý nghiên cứu do bệnh nhân tự chọn khi kích hoạt tài khoản (quy trình cũ giữ nguyên); mặc định chưa đồng ý.
    researchConsent: false,
    createdAt: args.createdAt ?? args.today,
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
    detection: cap
      ? { found: !!cap.wound, detector: cap.wound?.detector ?? null, confidence: cap.wound?.confidence ?? null }
      : null,
    aiAreaCm2: cap?.automaticMeasurement.areaCm2 ?? null,
    aiAreaStatus: cap ? cap.automaticMeasurement.status : 'no_capture',
    referenceAreaCm2: image?.verification ? image.verification.referenceAreaCm2 : (image?.areaCm2 ?? null),
    referenceMethod: image?.verification
      ? image.verification.referenceMethod
      : image?.areaCm2 != null
        ? (image?.measureMethod ?? null)
        : null,
    verification: image?.verification?.status ?? null,
    imageSource: cap?.imageSource ?? null,
    captureProfile: cap?.gate?.profile ?? null,
  };
}

export function evaluationFromLabels(args: {
  id: string;
  wound: Wound;
  image: WoundImage | undefined;
  labels: AssessmentLabels;
  doctorId: string;
  now: string;
  today: string;
}): Evaluation {
  const { labels } = args;
  return {
    id: args.id,
    woundId: args.wound.id,
    patientId: args.wound.patientId,
    ...(args.image ? { imageId: args.image.id } : {}),
    date: args.today,
    evaluatedAt: args.now,
    capturedAt: args.image?.capture?.capturedAt ?? null,
    doctorId: args.doctorId,
    // Diện tích của đánh giá là số đo tham chiếu của bác sĩ (nếu có), không phải số AI.
    areaCm2: args.image?.verification?.referenceAreaCm2 ?? null,
    // Không có chữ tự do trong biểu mẫu mới: các trường chữ cũ để trống.
    characteristics: '',
    symptoms: '',
    instructions: '',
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

export interface VerificationInput {
  status: VerificationStatus;
  referenceAreaCm2: number | null;
  referenceMethod: string | null;
}

export function verificationProblem(
  v: VerificationInput | undefined,
  capture: CaptureMetadata | undefined,
): string | null {
  if (!v || !(v.status in VERIFICATION_LABEL)) return 'Chọn kết quả kiểm chứng.';
  // Không có kết quả nhận diện thì không thể "phù hợp" hay "không phù hợp".
  if (!capture?.wound && v.status !== 'no_result')
    return 'Ảnh không có kết quả nhận diện, chỉ chọn được "Không có kết quả để kiểm chứng".';
  if (v.referenceAreaCm2 !== null) {
    if (!Number.isFinite(v.referenceAreaCm2) || v.referenceAreaCm2 <= 0)
      return 'Diện tích tham chiếu phải lớn hơn 0, hoặc để trống.';
    if (!v.referenceMethod || !(MEASURE_METHODS as readonly string[]).includes(v.referenceMethod))
      return 'Chọn phương pháp đo diện tích tham chiếu.';
  } else if (v.referenceMethod) return 'Chưa nhập diện tích tham chiếu nên không ghi phương pháp đo.';
  return null;
}

export type PatientChoice = { kind: 'existing'; id: string } | { kind: 'new' };
export type WoundChoice =
  | { kind: 'existing'; id: string }
  | {
      kind: 'new';
      locationCode: LocationCode;
      /** Mô tả phân biệt (không bắt buộc). */ locationDetail?: string;
      /** Nháp có thể để trống. Khi lưu bộ ảnh vết mới, lấy nguyên nhân từ đầu phiếu. */
      cause?: { group: CauseGroupCode; subtype: CauseSubtypeCode | null; confirmation?: CauseConfirmationCode };
      /** Ngày xuất hiện theo yyyy-mm-dd hoặc bác sĩ chủ động chọn không rõ. */
      onsetDate?: string;
      onsetUnknown?: boolean;
    };

export interface CaptureRecordInput {
  flow: 'new_wound' | 'existing_wound';
  photo: { uri: string; ext: WoundImage['ext']; captureDate: string; capture: CaptureMetadata };
  patient: PatientChoice;
  wound: WoundChoice;
  verification: VerificationInput;
  /**
   * Luồng B (vết có sẵn) lưu ảnh trước, rồi mới mở phiếu đánh giá của đúng vết và lần khám (labels = null, không tạo đánh giá).
   * Luồng A (vết mới) giữ cách làm hiện có: đánh giá bắt buộc.
   */
  labels: AssessmentLabels | null;
  /**
   * FR16, FR17: đường viền bác sĩ chỉnh hoặc khoanh tay ngay ở bước Kiểm chứng, tọa độ chuẩn hóa 0..1 theo ảnh gốc.
   * start là hình lúc mở công cụ (viền AI rút gọn, hoặc viền mặc định khi khoanh tay) để lịch sử xem được trước và sau.
   * Lưu vào nhãn ảnh (label.outline, chưa xác nhận); viền AI gốc giữ nguyên ở capture.wound.hull.
   */
  outline?: { points: Point[]; source: 'ai_edited' | 'seeded' | 'manual'; start: Point[] | null } | null;
  /**
   * Phân loại viền, hướng đầu, hai đường đo, số đo dài rộng nhập tay. Tọa độ 0..1 theo ảnh gốc.
   * Bản lưu cũ (không có marks) vẫn hợp lệ.
   */
  marks?: {
    frameFit: FrameFit;
    target?: Point | null;
    head: Omit<HeadMark, 'at' | 'by'> | null;
    lines: { length: Segment | null; width: Segment | null } | null;
    dims: ManualDims | null;
  };
  /** Lượt khám đang mở (Thêm ảnh vào lần khám này). Trống thì bắt đầu lượt mới. */
  visitId?: string;
  /**
   * Số đo toàn vết đo độc lập, chỉ cho ảnh một phần (quá lớn). Bác sĩ phải chọn phương pháp và xác nhận
   * đây là kết quả đo độc lập; không suy từ ảnh, không ghi 0.
   */
  independentArea?: { areaCm2: number; method: string; confirmed: boolean } | null;
  /**
   * Vùng mô bác sĩ gán ở bước "Gán vùng mô" (chỉ ảnh nằm trọn khung). Trống hoặc không có: "Chưa gán vùng mô".
   * confirm: bác sĩ xác nhận vùng mô ở Xem lại (phiên bản này mới vào tập huấn luyện phân đoạn).
   */
  tissue?: { regions: TissueRegion[]; confirm: boolean } | null;
  /**
   * Chụp lại thay ảnh cũ của cùng vết trong cùng lượt khám. Ảnh cũ chuyển "Không sử dụng" (không xóa), ghi replacedBy;
   * nhãn của ảnh cũ ở lại với ảnh cũ, ảnh mới không thừa kế.
   */
  replaces?: string;
  /** Bác sĩ trả lời "Ảnh đo có đạt chất lượng không?" lúc lưu. Chưa đạt thì kèm lý do. Trống: chưa đánh giá, không tự suy ra. */
  imageQuality?: 'pass' | 'fail';
  /** Bắt buộc khi chưa đạt (withLabelPatch kiểm). */
  imageQualityReason?: string;
  /** Kết quả bước Hiệu chuẩn (tem tham chiếu) của ảnh mới. Trống: ảnh không qua bước này, ghi "Chưa hiệu chuẩn". */
  stamp?: StampInput;
  review?: { unavailableReason?: string; accepted: boolean; segment?: Segment; framing?: CaptureMetadata['framing'] };
  /**
   * Bộ ảnh 1 đến 5 ảnh. photo là ảnh đại diện (thứ tự repSeq), supporting là các ảnh hỗ trợ (đã qua kiểm tra chất lượng).
   * Ảnh hỗ trợ lưu ảnh gốc và siêu dữ liệu chụp; không nhận đo, viền, vùng mô, hiệu chuẩn. Trống: lưu một ảnh như cũ.
   */
  set?: {
    id: string;
    coverSeq?: number;
    coverageConfirmed?: boolean;
    checkedPairs?: string[];
    coverage?: { status: 'full' | 'partial'; reason?: string; captureIds: string[] };
    repSeq: number;
    supporting: { id: string; seq: number; photo: CaptureRecordInput['photo'] }[];
    history?: ShotEvent[];
  };
}

/** Mỗi vết tối đa một ảnh mới trong một lượt khám (ảnh còn dùng). Ảnh lịch sử đã có nhiều ảnh một lượt giữ nguyên. */
export function visitWoundImage<
  I extends Pick<WoundImage, 'id' | 'woundId' | 'visitId' | 'status' | 'setRole' | 'replacedBy'>,
>(images: I[], woundId: string, visitId: string | undefined | null): I | undefined {
  if (!visitId) return undefined;
  // Bộ ảnh đại diện bằng ảnh đại diện; ảnh hỗ trợ không đại diện cho lần khám.
  return images
    .filter(
      (i) =>
        i.woundId === woundId &&
        i.visitId === visitId &&
        !i.replacedBy &&
        i.status !== 'excluded' &&
        i.setRole !== 'supporting',
    )
    .sort((a, b) => b.id.localeCompare(a.id))[0];
}

/** Kiểm vùng mô gửi kèm một ảnh: chỉ ảnh nằm trọn khung, đa giác hợp lệ. */
export function tissueInputProblem(t: CaptureRecordInput['tissue'], frameFit: FrameFit | undefined): string | null {
  if (!t || t.regions.length === 0) return null;
  if (frameFit && frameFit !== 'within') return 'Chỉ ảnh vết nằm trọn khung mới gán vùng mô.';
  return regionProblems(t.regions)[0] ?? null;
}

/** Kiểm số đo độc lập kèm ảnh một phần. */
export function independentAreaProblem(
  v: CaptureRecordInput['independentArea'],
  frameFit: FrameFit | undefined,
): string | null {
  if (!v) return null;
  if (frameFit !== 'beyond')
    return 'Số đo độc lập chỉ ghi cho ảnh vết thương quá lớn. Ảnh thấy trọn vết ghi diện tích ở bước Kiểm chứng.';
  if (!Number.isFinite(v.areaCm2) || v.areaCm2 <= 0) return 'Diện tích phải lớn hơn 0.';
  if (!v.method || !(MEASURE_METHODS as readonly string[]).includes(v.method)) return 'Chọn phương pháp đo.';
  if (!v.confirmed) return 'Xác nhận đây là kết quả đo độc lập toàn vết.';
  return null;
}

const validPoints = (pts: unknown): pts is Point[] =>
  Array.isArray(pts) &&
  pts.length >= 3 &&
  pts.every(
    (p) =>
      Array.isArray(p) &&
      p.length === 2 &&
      p.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1),
  );
export interface CaptureRecordIds {
  patientId: string;
  researchCode: string;
  woundId: string;
  imageId: string;
  evaluationId: string;
  visitId?: string;
}
export interface CaptureRecordResult {
  data: AppData;
  patientId: string;
  woundId: string;
  imageId: string;
  evaluationId: string;
  duplicate: boolean;
}

export class CaptureRecordError extends Error {}

/**
 * Áp một lần lưu lên dữ liệu. Ném CaptureRecordError khi đầu vào không hợp lệ; không sửa dữ liệu khi lỗi.
 * Đã có ảnh cùng captureId thì trả kết quả cũ, duplicate = true, dữ liệu không đổi.
 */
export function applyCaptureRecord(d: AppData, input: CaptureRecordInput, ctx: CaptureContext): CaptureRecordResult {
  return buildRecord(d, input, ctx, false);
}
type CaptureContext = { actor: Account | null; now: string; today: string; ids: CaptureRecordIds };

/** Chỉ dùng trong phiếu tạm. Không gán xác nhận cho bác sĩ trước khi lưu. */
export function previewRecord(d: AppData, input: CaptureRecordInput, ctx: CaptureContext): CaptureRecordResult {
  return buildRecord(d, input, ctx, true);
}
function buildRecord(
  d: AppData,
  input: CaptureRecordInput,
  ctx: CaptureContext,
  preview: boolean,
): CaptureRecordResult {
  const fail = (m: string): never => {
    throw new CaptureRecordError(m);
  };
  const { actor, now, today, ids } = ctx;
  if (!actor || actor.locked || actor.pendingApproval || actor.role !== 'doctor')
    fail('Chỉ bác sĩ được lưu ảnh và đánh giá.');
  const capId = input.photo.capture?.captureId;
  if (!capId) fail('Thiếu mã lần chụp.');
  const prior = d.images.find((i) => i.capture?.captureId === capId);
  if (prior) {
    const owner = d.patients.find((p) => p.id === prior.patientId);
    if (
      !canManagePatient(actor, owner) ||
      owner?.archivedAt ||
      prior.uploadedBy !== actor?.id ||
      (input.patient.kind === 'existing' && input.patient.id !== prior.patientId) ||
      (input.wound.kind === 'existing' && input.wound.id !== prior.woundId) ||
      (input.visitId && input.visitId !== prior.visitId)
    )
      fail('Mã lần chụp không khớp hồ sơ hoặc người phụ trách.');
    const ev = d.evaluations.find((e) => e.imageId === prior.id);
    return {
      data: d,
      patientId: prior.patientId,
      woundId: prior.woundId,
      imageId: prior.id,
      evaluationId: ev?.id ?? '',
      duplicate: true,
    };
  }
  // Mục 7: chỉ nhận ảnh đã qua cổng điều kiện của đúng chế độ, kể cả ảnh thư viện (cổng ảnh tĩnh).
  if (!gateRecordValid(input.photo.capture.gate)) fail('Ảnh chưa qua đủ điều kiện chụp bắt buộc nên không lưu được.');
  if ((input.photo.capture.gate!.profile === 'gallery_static') !== (input.photo.capture.imageSource === 'gallery'))
    fail('Nguồn ảnh không khớp với kiểm tra đã chạy.');
  if (input.photo.capture.automaticMeasurement.areaCm2 !== null && !input.photo.capture.ar)
    fail('Diện tích tự động chỉ được lưu khi có dữ liệu phiên AR.');
  if (input.photo.capture.framing?.whole === false) {
    if (input.photo.capture.tissueUnavailableReason)
      fail('Ảnh từng phần hoặc từng mặt không ghi nhận vùng mô toàn vết.');
    if (!preview && !input.set?.coverage && input.set?.coverageConfirmed !== true)
      fail('Xác nhận các ảnh có vùng chung và phủ đủ toàn vết.');
    if (
      input.marks?.frameFit !== 'beyond' ||
      input.verification.status !== 'no_result' ||
      input.verification.referenceAreaCm2 != null ||
      input.outline ||
      input.tissue?.regions.length
    )
      fail('Ảnh từng phần hoặc từng mặt chỉ nhận số đo toàn vết từ phương pháp độc lập.');
  }
  if (input.photo.capture.framing?.whole && !preview) {
    const problem = tissueDecisionProblem(
      input.tissue?.regions.length ?? 0,
      input.photo.capture.tissueUnavailableReason,
    );
    if (problem) fail(problem);
  }
  const vErr = verificationProblem(input.verification, input.photo.capture);
  if (vErr) fail(vErr);
  if (input.outline) {
    if (!validPoints(input.outline.points)) fail('Đường viền cần ít nhất 3 điểm nằm trong ảnh.');
    if (input.outline.start !== null && !validPoints(input.outline.start)) fail('Đường viền ban đầu không hợp lệ.');
    if (input.outline.source === 'ai_edited' && !input.photo.capture.wound)
      fail('Ảnh không có viền AI nên chỉ khoanh thủ công được.');
  }
  if (input.marks) {
    const mErr = marksProblem({ ...input.marks, refArea: input.verification.referenceAreaCm2 });
    if (mErr) fail(mErr);
    if (!measurable(input.marks.frameFit) && input.outline)
      fail('Vết thương quá lớn, vết đã đóng hoặc chỉ ghi nhận ảnh: không lưu đường viền.');
  }
  const iErr = independentAreaProblem(input.independentArea, input.marks?.frameFit);
  if (iErr) fail(iErr);
  const tErr = tissueInputProblem(input.tissue, input.marks?.frameFit);
  if (tErr) fail(tErr);
  const sErr = setInputProblem(d, input, ids.imageId, preview);
  if (sErr) fail(sErr);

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
    newPatient = codeOnlyPatient({
      id: ids.patientId,
      code: next.code,
      doctorId: actor!.id,
      today,
      researchCode: ids.researchCode,
      createdAt: vnTimestamp(),
    });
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
    if (isOtherSite(input.wound.locationCode.site) && !input.wound.locationDetail?.trim()) fail('Nhập tên vị trí.');
    if (input.set && !preview && input.photo.capture.framing) {
      if (!input.wound.cause) fail('Chọn nguyên nhân vết thương.');
      if (input.wound.onsetUnknown ? input.wound.onsetDate != null : input.wound.onsetDate?.length !== 10)
        fail('Nhập đủ ngày/tháng/năm hoặc chọn “Không rõ ngày”.');
    }
    if (input.wound.cause) {
      const cErr = causeProblem(input.wound.cause);
      if (cErr) fail(cErr);
    }
    if (
      input.wound.onsetDate &&
      parseOnset(input.wound.onsetDate.split('-').reverse().join('/'), today).value !== input.wound.onsetDate
    )
      fail('Thời điểm khởi phát không hợp lệ.');
    const cause: WoundCause | undefined = input.wound.cause
      ? { ...input.wound.cause, at: now, by: actor!.id }
      : undefined;
    newWound = {
      id: ids.woundId,
      patientId: patient.id,
      code: nextWoundCode(d.wounds, patient.id),
      location: woundLocationText(input.wound.locationCode, input.wound.locationDetail),
      locationCode: input.wound.locationCode,
      locationBy: actor!.id,
      ...(cause ? { cause } : {}),
      ...(input.wound.onsetDate
        ? { onsetDate: input.wound.onsetDate }
        : input.wound.onsetUnknown
          ? { onsetUnknown: true }
          : {}),
      startDate: today,
      status: 'active',
      updatedAt: now,
    };
    wound = newWound;
  }

  const hasPrevious = d.evaluations.some((e) => e.woundId === wound.id);
  // Cả hai luồng lưu ảnh trước rồi mở phiếu đánh giá 6 bước (labels = null); vẫn nhận labels cũ cho dữ liệu, kiểm thử cũ.
  if (input.labels !== null) {
    const problems = labelsProblems(input.labels, today, { hasPrevious });
    if (problems.length) fail(problems.join(' '));
  }
  if (d.images.some((i) => i.id === ids.imageId)) fail('Mã ảnh đã được dùng, hãy lưu lại.');

  const ref = input.verification.referenceAreaCm2;
  const verification: ImageVerification = { ...input.verification, by: actor!.id, at: now };
  const capture: CaptureMetadata = {
    ...input.photo.capture,
    // Số đo tham chiếu ghi vào manualReference như luồng cũ; automaticMeasurement giữ nguyên.
    manualReference:
      ref === null
        ? { areaCm2: null, method: null, confirmedBy: null, confirmedAt: null }
        : { areaCm2: ref, method: input.verification.referenceMethod, confirmedBy: actor!.id, confirmedAt: now },
  };
  const image: WoundImage = {
    id: ids.imageId,
    woundId: wound.id,
    patientId: patient.id,
    uri: input.photo.uri,
    ext: input.photo.ext,
    filename: buildFilename(patient.code, wound.code, ids.imageId, ref, input.photo.ext),
    captureDate: input.photo.captureDate,
    uploadDate: today,
    uploadedBy: actor!.id,
    source: 'doctor',
    capturedAt: input.photo.capture.capturedAt ?? now,
    areaCm2: ref,
    ...(ref !== null ? { measureMethod: input.verification.referenceMethod! } : {}),
    status: ref === null ? 'unlabeled' : 'labeled',
    history: [],
    capture,
    verification,
    ...(input.outline
      ? (() => {
          const o = input.outline!;
          const label: ImageLabel = {
            outline: o.points.map(([x, y]) => [x, y] as Point),
            outlineSource: o.source,
            updatedAt: now,
            updatedBy: actor!.id,
          };
          const ev: LabelEvent = {
            at: now,
            by: actor!.id,
            action: 'save',
            detail: `Vùng vết: ${o.source === 'seeded' ? 'viền gợi ý' : o.source === 'ai_edited' ? 'chỉnh viền AI' : 'khoanh thủ công'} ở bước Kiểm chứng, ${o.points.length} điểm`,
            outlineBefore: o.start,
            outlineAfter: label.outline!,
          };
          return { label, labelHistory: [ev] };
        })()
      : {}),
  };
  // Bộ ảnh theo quy trình mới có mã riêng. Chỉ luồng cũ còn sử dụng VisitRecord.
  const visitRecords = d.visits ?? [];
  let newVisit: VisitRecord | undefined;
  let visitId: string | undefined;
  const timedSet = !!input.set && !!input.photo.capture.framing;
  if (timedSet) {
    if (input.visitId || input.replaces) fail('Bộ ảnh mới phải được lưu riêng.');
  } else if (input.visitId) {
    const ownVisit =
      visitRecords.some((v) => v.id === input.visitId && v.patientId === patient.id) ||
      d.images.some((i) => i.patientId === patient.id && i.visitId === input.visitId) ||
      d.evaluations.some(
        (e) => e.visitId === input.visitId && d.wounds.some((w) => w.id === e.woundId && w.patientId === patient.id),
      );
    if (!ownVisit) fail('Lần khám không thuộc hồ sơ này.');
    visitId = input.visitId;
  } else {
    visitId = ids.visitId ?? `V-${ids.evaluationId}`;
    if (!visitRecords.some((v) => v.id === visitId))
      newVisit = {
        id: visitId,
        patientId: patient.id,
        code: nextVisitCode(visitRecords, patient.id),
        startedAt: now,
        startedBy: actor!.id,
      };
  }
  if (visitId) image.visitId = visitId;
  // Một vết, một lượt khám, một ảnh mới. Đã có ảnh thì chỉ lưu khi là "Chụp lại" thay đúng ảnh đó.
  const existing = visitWoundImage(d.images, wound.id, visitId);
  let replaced: WoundImage | undefined;
  if (input.replaces) {
    replaced = d.images.find((i) => i.id === input.replaces) ?? fail('Không tìm thấy ảnh cần thay.');
    if (replaced.woundId !== wound.id || replaced.visitId !== visitId)
      fail('Ảnh cần thay không thuộc vết và lần khám này.');
    if (replaced.status === 'excluded') fail('Ảnh cần thay đã ở trạng thái Không sử dụng.');
    image.replaces = replaced.id;
  } else if (existing)
    fail(`Lần khám này đã có ảnh ${existing.id} của ${woundShortName(wound)}. Dùng Chụp lại để thay ảnh.`);
  // Thay một ảnh thuộc bộ là thay cả bộ (mỗi vết mỗi lần khám một bộ đang dùng); ảnh cũ giữ, chuyển Không sử dụng.
  const oldSet = replaced?.captureSetId
    ? (d.captureSets ?? []).find((x) => x.id === replaced!.captureSetId && x.status === 'complete')
    : undefined;
  const replacedIds = new Set<string>(replaced ? [replaced.id, ...(oldSet ? oldSet.imageIds : [])] : []);
  let supporting: WoundImage[] = [];
  let newSet: CaptureSet | null = null;
  if (input.set) {
    const st = input.set;
    image.captureSetId = st.id;
    image.setSeq = st.repSeq;
    image.setRole = 'representative';
    supporting = st.supporting.map((sp) => ({
      id: sp.id,
      woundId: wound.id,
      patientId: patient.id,
      uri: sp.photo.uri,
      ext: sp.photo.ext,
      filename: buildFilename(patient.code, wound.code, sp.id, null, sp.photo.ext),
      captureDate: sp.photo.captureDate,
      uploadDate: today,
      uploadedBy: actor!.id,
      source: 'doctor' as const,
      capturedAt: sp.photo.capture.capturedAt ?? now,
      areaCm2: null,
      status: 'unlabeled' as const,
      history: [],
      ...(sp.photo.capture.framing?.whole === false ? { frameFit: 'beyond' as const } : {}),
      capture: {
        ...sp.photo.capture,
        manualReference: { areaCm2: null, method: null, confirmedBy: null, confirmedAt: null },
      },
      ...(visitId ? { visitId } : {}),
      captureSetId: st.id,
      setSeq: sp.seq,
      setRole: 'supporting' as const,
    }));
    if (st.coverSeq !== undefined) {
      const cover = [image, ...supporting].find((i) => i.setSeq === st.coverSeq);
      if (!cover) fail('Ảnh bìa không thuộc bộ ảnh.');
      else cover.displayCover = true;
    }
    const ordered = [{ id: image.id, seq: st.repSeq }, ...st.supporting.map((x) => ({ id: x.id, seq: x.seq }))].sort(
      (a, b) => a.seq - b.seq,
    );
    const capturedAt = [image, ...supporting]
      .map((i) => i.capture?.capturedAt ?? i.capturedAt)
      .filter((v): v is string => !!v && Number.isFinite(Date.parse(v)))
      .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
    newSet = {
      id: st.id,
      patientId: patient.id,
      woundId: wound.id,
      ...(visitId ? { visitId } : { capturedAt: capturedAt ?? now }),
      doctorId: actor!.id,
      imageIds: ordered.map((x) => x.id),
      ...(!preview && capture.framing?.whole === false
        ? { coverageReview: { by: actor!.id, at: now, checkedPairs: st.checkedPairs, ...st.coverage } }
        : {}),
      representativeImageId: image.id,
      status: 'complete',
      createdAt: now,
      updatedAt: now,
      ...(st.history?.length ? { shotHistory: st.history } : {}),
    };
  }
  if (input.tissue && input.tissue.regions.length) {
    const t = applyTissue(undefined, input.tissue.regions, actor!.id, now, input.tissue.confirm);
    if (t) image.tissue = t;
  }
  if (input.marks) {
    const m = input.marks;
    image.frameFit = m.frameFit;
    if (m.target) image.target = { point: [m.target[0], m.target[1]], at: now, by: actor!.id };
    if (m.head) {
      image.head = { ...m.head, at: now, by: actor!.id };
      supporting = supporting.map((s) => withHead(s, headByStamp(image, s)));
    }
    if (m.lines && (m.lines.length || m.lines.width))
      image.lines = { length: m.lines.length, width: m.lines.width, at: now, by: actor!.id };
    if (input.independentArea)
      image.independentArea = {
        areaCm2: input.independentArea.areaCm2,
        method: input.independentArea.method,
        source: 'independent',
        confirmedBy: actor!.id,
        confirmedAt: now,
      };
    if (m.dims && (m.dims.lengthCm !== null || m.dims.widthCm !== null))
      image.dims = {
        lengthCm: m.dims.lengthCm,
        widthCm: m.dims.widthCm,
        ...(m.dims.method?.trim() ? { method: m.dims.method.trim() } : {}),
      };
  }
  const stamped = applyStamp(image, input.stamp, actor!.id, now, fail, input.review);
  Object.assign(image, stamped);
  if (!stamped.stampEstimate) delete image.stampEstimate;
  if (input.imageQuality)
    Object.assign(
      image,
      withLabelPatch(
        image,
        {
          quality: input.imageQuality,
          qualityReason: input.imageQuality === 'fail' ? input.imageQualityReason : undefined,
        },
        actor!.id,
        now,
      ),
    );
  const evaluation = input.labels
    ? evaluationFromLabels({
        id: ids.evaluationId,
        wound,
        image,
        labels: input.labels,
        doctorId: actor!.id,
        now,
        today,
      })
    : null;
  if (evaluation) {
    if (visitId) evaluation.visitId = visitId;
    // Vết thương quá lớn: ảnh chỉ chứa một phần vết, diện tích AI/AR không đại diện cho vết nên không ghi vào bản chụp của đánh giá (dữ liệu AI gốc giữ ở capture).
    if (image.frameFit && image.frameFit !== 'within' && evaluation.snapshot)
      evaluation.snapshot = { ...evaluation.snapshot, aiAreaCm2: null, aiAreaStatus: 'unavailable' };
  }
  const imageNumber = Math.max(
    0,
    ...[ids.imageId, ...supporting.map((x) => x.id)].map((x) => Number(x.replace(/\D/g, '')) || 0),
  );
  return {
    data: {
      ...d,
      patients: newPatient ? [...d.patients, newPatient] : d.patients,
      wounds: newWound
        ? [...d.wounds, newWound]
        : d.wounds.map((w) => (w.id === wound.id ? { ...w, updatedAt: now } : w)),
      images: [
        ...d.images.map((i) =>
          replacedIds.has(i.id)
            ? (({ stampEstimate: _se, ...old }) => ({
                ...old,
                status: 'excluded' as const,
                retakeRequested: undefined,
                excludeReason: i.excludeReason ?? `Đã chụp lại, thay bằng ${image.id}`,
                replacedBy: image.id,
                researchReady: false,
                ...(i.stamp ? { stamp: invalidateStamp(i.stamp, now) } : {}),
              }))(i)
            : i,
        ),
        image,
        ...supporting,
      ],
      ...(newSet || oldSet
        ? {
            captureSets: [
              ...(d.captureSets ?? []).map((x) =>
                oldSet && x.id === oldSet.id
                  ? { ...x, status: 'replaced' as const, replacedBy: newSet?.id ?? image.id, updatedAt: now }
                  : x,
              ),
              ...(newSet ? [newSet] : []),
            ],
          }
        : {}),
      evaluations: evaluation ? [...d.evaluations, evaluation] : d.evaluations,
      ...(newVisit ? { visits: [...visitRecords, newVisit] } : {}),
      counters: { ...d.counters, patient: patientCounter, image: Math.max(d.counters.image, imageNumber) },
    },
    patientId: patient.id,
    woundId: wound.id,
    imageId: image.id,
    evaluationId: evaluation?.id ?? '',
    duplicate: false,
  };
}

/** Kiểm bộ ảnh gửi kèm: 1 đến 5 ảnh, thứ tự 1..5 không trùng, mã ảnh mới, mỗi ảnh hỗ trợ đã qua kiểm tra chất lượng. */
export function setInputProblem(
  d: Pick<AppData, 'images' | 'captureSets'>,
  input: Pick<CaptureRecordInput, 'set' | 'photo'>,
  repId: string,
  preview = false,
): string | null {
  const st = input.set;
  if (input.photo.capture.framing || st?.supporting.some((s) => s.photo.capture.framing)) {
    const photos = [input.photo.capture, ...(st?.supporting ?? []).map((s) => s.photo.capture)];
    if (!preview && photos.some((c) => c.visualReview?.framing === false))
      return 'Kiểm tra đủ bờ và tem trên cả bộ ảnh.';
    const issue = protocolProblem(photos);
    if (issue) return issue;
  }
  if (!st) return null;
  if (input.photo.capture.framing?.whole === false) {
    const ids = [...st.supporting, { seq: st.repSeq, photo: input.photo }]
      .sort((a, b) => a.seq - b.seq)
      .map((x) => x.photo.capture.captureId);
    if (!preview && st.coverage) {
      const { status, reason, captureIds } = st.coverage;
      if (
        JSON.stringify(ids) !== JSON.stringify(captureIds) ||
        !['full', 'partial'].includes(status) ||
        (status === 'partial' && !reason?.trim()) ||
        st.coverageConfirmed !== (status === 'full')
      )
        return 'Kiểm tra lại độ phủ của 5 ảnh hiện tại.';
    } else if (!preview && !coverageComplete(ids, st.checkedPairs ?? [])) return 'Kiểm tra độ phủ của bộ ảnh.';
  }
  const n = 1 + st.supporting.length;
  if (n > SET_MAX) return `Bộ ảnh tối đa ${SET_MAX} ảnh.`;
  if ((d.captureSets ?? []).some((x) => x.id === st.id)) return 'Mã bộ ảnh đã được dùng, hãy lưu lại.';
  const seqs = [st.repSeq, ...st.supporting.map((x) => x.seq)];
  if (seqs.some((q) => !Number.isInteger(q) || q < 1 || q > SET_MAX) || new Set(seqs).size !== seqs.length)
    return 'Thứ tự ảnh trong bộ không hợp lệ.';
  const ids = [repId, ...st.supporting.map((x) => x.id)];
  if (new Set(ids).size !== ids.length || st.supporting.some((x) => d.images.some((i) => i.id === x.id)))
    return 'Mã ảnh đã được dùng, hãy lưu lại.';
  const caps = [input.photo.capture?.captureId, ...st.supporting.map((x) => x.photo.capture?.captureId)];
  if (caps.some((c) => !c) || new Set(caps).size !== caps.length) return 'Mỗi ảnh trong bộ cần mã lần chụp riêng.';
  if (st.supporting.some((x) => d.images.some((i) => i.capture?.captureId === x.photo.capture.captureId)))
    return 'Ảnh hỗ trợ đã được lưu trước đó.';
  if (st.supporting.some((x) => !gateRecordValid(x.photo.capture.gate)))
    return 'Có ảnh hỗ trợ chưa qua kiểm tra chất lượng nên không lưu được.';
  return null;
}

/**
 * Gắn bản ghi tem và tính lại số đo ước tính từ tem theo dấu hiện tại của ảnh (đường đo, đường viền đã chỉnh, hoặc viền AI
 * bác sĩ đã xác nhận đúng).
 * Ước tính lưu riêng ở stampEstimate; không chạm areaCm2, dims, verification, capture. Không có tem dùng được: bỏ ước tính (không ghi 0).
 */
function applyStamp(
  im: WoundImage,
  input: StampInput | undefined,
  by: string,
  now: string,
  fail: (m: string) => never,
  review?: CaptureRecordInput['review'],
): WoundImage {
  const next: WoundImage = { ...im };
  if (input) {
    try {
      next.stamp = stampFromInput(im.id, input, by, now, im.stamp);
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    }
  }
  const measurableFit = !next.frameFit || next.frameFit === 'within';
  const est = measurableFit
    ? stampEstimate(
        next.stamp,
        {
          length: next.lines?.length ?? null,
          width: next.lines?.width ?? null,
          outline:
            next.label?.outline ??
            (next.verification?.status === 'match' && next.capture?.wound?.hull && next.capture.wound.hull.length >= 3
              ? (next.capture.wound.hull as Point[])
              : null),
        },
        now,
      )
    : null;
  const same =
    est &&
    im.stampEstimate &&
    JSON.stringify([est.lengthCm, est.widthCm, est.areaCm2, est.algoVersion]) ===
      JSON.stringify([
        im.stampEstimate.lengthCm,
        im.stampEstimate.widthCm,
        im.stampEstimate.areaCm2,
        im.stampEstimate.algoVersion,
      ]);
  if (est) next.stampEstimate = same ? im.stampEstimate : est;
  else delete next.stampEstimate;
  delete next.stampReview;
  if (review?.framing && next.capture?.framing) {
    const issue = framingProblem(review.framing, next.capture.width, next.capture.height);
    if (issue || review.framing.mode !== next.capture.framing.mode) fail(issue ?? 'Sai chế độ chụp.');
    next.capture = { ...next.capture, framing: review.framing };
  }
  const framing = next.capture?.framing;
  if (framing?.whole === false) {
    if (
      next.frameFit !== 'beyond' ||
      review?.accepted ||
      review?.segment ||
      next.areaCm2 != null ||
      next.verification?.referenceAreaCm2 != null ||
      next.label?.outline?.length ||
      next.tissue?.regions?.length
    )
      fail('Không suy ra diện tích toàn vết từ một phần ảnh.');
    if (!next.stamp?.corners || JSON.stringify(next.stamp.corners) !== JSON.stringify(framing.stamps[0]))
      fail('Kiểm tra lại tem chính trên ảnh.');
    if (next.independentArea) delete next.unavailableAreaReason;
    else if (review?.unavailableReason?.trim()) next.unavailableAreaReason = review.unavailableReason.trim();
    return next;
  }
  if (
    framing &&
    (!measurableFit || !next.stamp?.corners || JSON.stringify(next.stamp.corners) !== JSON.stringify(framing.stamps[0]))
  )
    fail('Kiểm tra lại tem chính trên ảnh.');
  const unavailable = review?.unavailableReason?.trim();
  if (unavailable) {
    if (
      !framing?.whole ||
      review?.accepted ||
      review?.segment ||
      next.areaCm2 != null ||
      next.verification?.referenceAreaCm2 != null
    )
      fail('Kiểm tra lại trạng thái diện tích.');
    next.unavailableAreaReason = unavailable;
  } else delete next.unavailableAreaReason;
  if (
    framing &&
    !unavailable &&
    !review?.accepted &&
    next.verification?.referenceAreaCm2 == null &&
    next.areaCm2 == null
  )
    fail('Cần xác nhận ước tính theo tem hoặc ghi diện tích đo độc lập.');
  if (review && (review.accepted || review.segment)) {
    const stamp = next.stamp ?? fail('Chưa xác nhận tem.');
    const area = est?.areaCm2 ?? fail('Chưa có diện tích từ tem.');
    if (area <= 0 || (review.accepted && next.verification?.referenceAreaCm2 != null))
      fail('Kiểm tra nguồn số đo diện tích.');
    const outline = next.label?.outline ?? (next.capture?.wound?.hull as Point[] | undefined) ?? [];
    const secondaryCm2 = otherAreas(framing?.stamps.slice(1) ?? [], outline, stamp.imageWidth, stamp.imageHeight);
    if (review.accepted && secondaryCm2.some((v) => v == null || v <= 0)) fail('Cần kiểm tra lại tem đối chiếu.');
    const distance = segmentCmByStamp(review.segment, stamp);
    if (
      review.segment &&
      (!distance ||
        ![review.segment.a, review.segment.b].every(
          (p) => p.length === 2 && p.every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
        ))
    )
      fail('Đường đối chiếu không hợp lệ.');
    next.stampReview = {
      accepted: review.accepted,
      by,
      at: now,
      areaCm2: area,
      version: stamp.algoVersion,
      secondaryCm2,
      ...(review.segment && distance ? { segment: review.segment, distanceCm: distance } : {}),
    };
  }
  return next;
}

/**
 * Lưu nhãn của MỘT ẢNH ĐÃ CÓ (ảnh lượt khám hoặc ảnh bệnh nhân gửi), mở từ tab Ảnh bằng "Gán nhãn" / "Chỉnh sửa nhãn".
 * Cùng dữ liệu đánh dấu với luồng chụp mới: phân loại, điểm chọn vết, hướng đầu, đường viền, vùng mô, hai đường đo, số đo tay, kiểm chứng.
 * Giữ mã ảnh, nguồn ảnh (bác sĩ hay bệnh nhân), người tải lên, thời điểm chụp, lượt khám, phiên điều trị; không tạo lượt khám,
 * không tạo phiếu đánh giá. Người gán nhãn ghi riêng (label.updatedBy, tissue.updatedBy, verification.by), không đổi nguồn ảnh.
 * Đường viền đổi thì nhãn đã xác nhận về Đang gán (applyLabelPatch); vùng mô đổi thì tăng phiên bản, phải xác nhận lại (applyTissue).
 */
export interface ImageMarksInput {
  imageId: string;
  frameFit: FrameFit;
  target: Point | null;
  head: Omit<HeadMark, 'at' | 'by'> | null;
  outline: { points: Point[]; source: 'ai_edited' | 'seeded' | 'manual' } | null;
  verification: { status: VerificationStatus; referenceAreaCm2: number | null; referenceMethod: string | null } | null;
  lines: { length: Segment | null; width: Segment | null } | null;
  dims: ManualDims | null;
  independentArea?: { areaCm2: number; method: string; confirmed: boolean } | null;
  tissue: { regions: TissueRegion[]; confirm: boolean };
  /** Kết quả bước Hiệu chuẩn. undefined: giữ bản ghi tem hiện có (chỉ tính lại ước tính theo dấu mới). */
  stamp?: StampInput;
  review?: { unavailableReason?: string; accepted: boolean; segment?: Segment; framing?: CaptureMetadata['framing'] };
}
/** Ghi đồng thời số đo, nguồn xác nhận và tên tệp. Không thay đổi dự đoán AI hay người kiểm chứng viền. */
export function recordReference(
  im: WoundImage,
  area: number | null,
  method: string | null | undefined,
  filename: string,
  by: string,
  at: string,
  note?: string,
): WoundImage {
  const m = area === null ? null : method?.trim() || null;
  if (area !== null) {
    if (!Number.isFinite(area) || area < 0) throw new Error('Diện tích không hợp lệ.');
    if (im.frameFit && im.frameFit !== 'within') throw new Error('Ảnh này không dùng để đo diện tích toàn vết.');
    if (im.capture && !m) throw new Error('Hãy ghi phương pháp đo.');
  }
  const next: WoundImage = {
    ...im,
    filename,
    areaCm2: area,
    measureMethod: m ?? undefined,
    status: im.status === 'excluded' ? 'excluded' : area === null ? 'unlabeled' : 'labeled',
    researchReady: false,
    history: [
      ...im.history,
      {
        at,
        by,
        fromName: im.filename,
        toName: filename,
        fromArea: im.areaCm2,
        toArea: area,
        fromMethod: im.measureMethod,
        toMethod: m ?? undefined,
        note,
      },
    ],
  };
  if (area !== null) delete next.unavailableAreaReason;
  if (area !== null && next.stampReview?.accepted) next.stampReview = { ...next.stampReview, accepted: false, by, at };
  if (next.verification) next.verification = { ...next.verification, referenceAreaCm2: area, referenceMethod: m };
  if (im.capture)
    next.capture = {
      ...im.capture,
      manualReference: {
        areaCm2: area,
        method: m,
        confirmedBy: area === null ? null : by,
        confirmedAt: area === null ? null : at,
      },
    };
  return next;
}

/** Chỉ khôi phục số đo cũ bị lệch khi có lịch sử sửa sau lần kiểm chứng. */
export function reconcileReference(im: WoundImage): WoundImage {
  const v = im.verification,
    edit = im.history?.at(-1);
  if (
    !v ||
    !edit ||
    (im.frameFit && im.frameFit !== 'within') ||
    edit.toArea !== im.areaCm2 ||
    !(Date.parse(edit.at) >= Date.parse(v.at))
  )
    return im;
  const method = im.areaCm2 === null ? null : (im.measureMethod ?? null);
  if (v.referenceAreaCm2 === im.areaCm2 && v.referenceMethod === method) return im;
  return { ...im, verification: { ...v, referenceAreaCm2: im.areaCm2, referenceMethod: method } };
}

function withHead({ head: _old, ...im }: WoundImage, head: HeadMark | undefined): WoundImage {
  return head ? { ...im, head } : im;
}

export function applyImageMarks(
  d: AppData,
  input: ImageMarksInput,
  ctx: { actor: Account | null; now: string },
): AppData {
  const fail = (m: string): never => {
    throw new CaptureRecordError(m);
  };
  const { actor, now } = ctx;
  const im = d.images.find((i) => i.id === input.imageId) ?? fail('Không tìm thấy ảnh.');
  const patient = d.patients.find((p) => p.id === im.patientId);
  if (!actor || actor.role !== 'doctor' || !canManagePatient(actor, patient))
    fail('Chỉ bác sĩ phụ trách được gán nhãn ảnh này.');
  if (patient?.archivedAt) fail('Hồ sơ đã lưu trữ, chỉ xem được.');
  if (im.status === 'excluded') fail('Ảnh đã đánh dấu Không sử dụng.');
  // Chỉ ảnh đại diện hiện hành của bộ được đo, hiệu chuẩn, gán nhãn (không chỉ lọc ở giao diện).
  const srcErr = markSourceProblem(d, im.id);
  if (srcErr) fail(srcErr);
  const ref = input.verification?.referenceAreaCm2 ?? null;
  const mErr = marksProblem({
    frameFit: input.frameFit,
    target: input.target,
    head: input.head,
    lines: input.lines,
    dims: input.dims,
    refArea: ref,
  });
  if (mErr) fail(mErr);
  if (input.outline) {
    if (!measurable(input.frameFit))
      fail('Vết thương quá lớn, vết đã đóng hoặc chỉ ghi nhận ảnh: không lưu đường viền.');
    if (!validPoints(input.outline.points)) fail('Đường viền cần ít nhất 3 điểm nằm trong ảnh.');
  }
  if (ref !== null && (!Number.isFinite(ref) || ref <= 0 || !input.verification?.referenceMethod))
    fail('Diện tích bác sĩ đo cần lớn hơn 0 và có phương pháp đo.');
  if (ref !== null && input.frameFit !== 'within') fail('Ảnh này không dùng để đo diện tích toàn vết.');
  const iErr = independentAreaProblem(input.independentArea, input.frameFit);
  if (iErr) fail(iErr);
  const tErr = tissueInputProblem(input.tissue, input.frameFit);
  if (tErr) fail(tErr);

  const by = actor!.id;
  const next: WoundImage = { ...im, frameFit: input.frameFit };
  const set = <K extends keyof WoundImage>(k: K, v: WoundImage[K] | undefined) => {
    if (v === undefined) delete next[k];
    else next[k] = v;
  };
  set(
    'target',
    input.target
      ? im.target && im.target.point[0] === input.target[0] && im.target.point[1] === input.target[1]
        ? im.target
        : { point: [input.target[0], input.target[1]], at: now, by }
      : undefined,
  );
  set(
    'head',
    input.head
      ? im.head?.deg === input.head.deg &&
        im.head.source === input.head.source &&
        im.head.reference === input.head.reference
        ? im.head
        : { ...input.head, at: now, by }
      : undefined,
  );
  const lines = input.lines && (input.lines.length || input.lines.width) ? input.lines : null;
  set(
    'lines',
    lines
      ? JSON.stringify([im.lines?.length ?? null, im.lines?.width ?? null]) ===
        JSON.stringify([lines.length, lines.width])
        ? im.lines
        : { length: lines.length, width: lines.width, at: now, by }
      : undefined,
  );
  set(
    'dims',
    input.dims && (input.dims.lengthCm !== null || input.dims.widthCm !== null)
      ? {
          lengthCm: input.dims.lengthCm,
          widthCm: input.dims.widthCm,
          ...(input.dims.method?.trim() ? { method: input.dims.method.trim() } : {}),
        }
      : undefined,
  );
  set(
    'independentArea',
    input.frameFit === 'beyond' && input.independentArea
      ? im.independentArea?.areaCm2 === input.independentArea.areaCm2 &&
        im.independentArea.method === input.independentArea.method
        ? im.independentArea
        : {
            areaCm2: input.independentArea.areaCm2,
            method: input.independentArea.method,
            source: 'independent',
            confirmedBy: by,
            confirmedAt: now,
          }
      : undefined,
  );
  if (input.verification) next.verification = { ...input.verification, by, at: now };

  // Đường viền toàn vết: vào nhãn ảnh (các phần khác của nhãn giữ nguyên).
  const outlinePatch: Omit<ImageLabel, 'confirmedAt' | 'confirmedBy' | 'updatedAt' | 'updatedBy'> = input.outline
    ? { outline: input.outline.points.map(([x, y]) => [x, y] as Point), outlineSource: input.outline.source }
    : { outline: undefined, outlineSource: undefined };
  const { confirmedAt: _a, confirmedBy: _b, updatedAt: _c, updatedBy: _e, ...rest } = im.label ?? {};
  const hadOutline = !!im.label?.outline;
  if (input.outline || hadOutline) {
    const { label, events } = applyLabelPatch(im.label, { ...rest, ...outlinePatch }, by, now);
    if (events.length) {
      next.label = label;
      next.labelHistory = [...(im.labelHistory ?? []), ...events];
    }
  }

  // Đổi phân loại chỉ giữ số cũ trong lịch sử. Số đo độc lập luôn nằm ở independentArea.
  const partial = input.frameFit !== 'within';
  const method = ref === null ? null : (input.verification?.referenceMethod ?? null);
  if (partial && next.verification)
    next.verification = { status: 'no_result', referenceAreaCm2: null, referenceMethod: null, by, at: now };
  if (
    (partial || input.verification) &&
    (ref !== im.areaCm2 ||
      method !== (im.measureMethod ?? null) ||
      (im.capture && (im.capture.manualReference?.areaCm2 !== ref || im.capture.manualReference?.method !== method)))
  ) {
    const wound = d.wounds.find((w) => w.id === im.woundId);
    const toName = patient && wound ? buildFilename(patient.code, wound.code, im.id, ref, im.ext) : im.filename;
    Object.assign(
      next,
      recordReference(
        next,
        ref,
        method,
        toName,
        by,
        now,
        partial ? 'Bỏ số đo trên ảnh khi đổi phân loại' : 'Gán nhãn ảnh đã có',
      ),
    );
  }

  // Vùng mô: ảnh không nằm trọn khung thì bỏ vùng (ghi thành phiên bản mới, không xóa lịch sử).
  const regions = input.frameFit === 'within' ? input.tissue.regions : [];
  if (regions.length && next.capture?.tissueUnavailableReason) {
    next.capture = { ...next.capture };
    delete next.capture.tissueUnavailableReason;
  }
  set('tissue', applyTissue(im.tissue, regions, by, now, input.tissue.confirm && regions.length > 0));
  // Tem đổi (vị trí, kích thước, không có tem) hoặc dấu đổi thì tính lại ước tính từ tem.
  const stamped = applyStamp(next, input.stamp, by, now, fail, input.review);
  // Hướng đổi thì các ảnh khác trong bộ suy lại theo tem. Hướng bác sĩ tự đặt trên ảnh khác thì giữ.
  const turned = (i: WoundImage) =>
    im.captureSetId && i.captureSetId === im.captureSetId && (!i.head || i.head.source === 'stamp')
      ? withHead(i, headByStamp(stamped, i))
      : i;
  const out = {
    ...d,
    images: d.images.map((i) => (i.id === im.id ? stamped : stamped.head === im.head ? i : turned(i))),
  };
  // Ảnh đại diện mới vừa có số đo: tính lại những gì còn cần xác nhận lại (không tự xóa cờ chỉ vì có hình học).
  return im.captureSetId ? applyRefreshReconfirm(out, im.captureSetId, now) : out;
}

/** Đánh giá mới theo danh mục cho vết thương có sẵn (màn Đánh giá), có thể gắn một ảnh của chính vết đó. */
export function applyLabeledEvaluation(
  d: AppData,
  input: { woundId: string; imageId?: string; visitId?: string; labels: AssessmentLabels },
  ctx: { actor: Account | null; now: string; today: string; id: string },
): AppData {
  const fail = (m: string): never => {
    throw new CaptureRecordError(m);
  };
  const wound = d.wounds.find((w) => w.id === input.woundId) ?? fail('Không tìm thấy vết thương.');
  const patient = d.patients.find((p) => p.id === wound.patientId);
  if (!canManagePatient(ctx.actor, patient)) fail('Chỉ bác sĩ phụ trách được thêm đánh giá.');
  if (patient?.archivedAt) fail('Hồ sơ đã lưu trữ, chỉ xem được.');
  const image = input.imageId ? d.images.find((i) => i.id === input.imageId) : undefined;
  if (input.imageId && image?.woundId !== wound.id) fail('Ảnh được chọn không thuộc vết thương này.');
  // Kiểm tra nguồn ảnh tập trung (ảnh bổ sung, ảnh đại diện cũ không làm nguồn đánh giá).
  const srcErr = input.imageId
    ? assessmentSourceProblem(d, { woundId: wound.id, imageId: input.imageId, visitId: input.visitId })
    : null;
  if (srcErr) fail(srcErr);
  const problems = labelsProblems(input.labels, ctx.today, {
    hasPrevious: d.evaluations.some((e) => e.woundId === wound.id),
  });
  if (problems.length) fail(problems.join(' '));
  const ev = evaluationFromLabels({
    id: ctx.id,
    wound,
    image,
    labels: input.labels,
    doctorId: ctx.actor!.id,
    now: ctx.now,
    today: ctx.today,
  });
  if (image?.visitId)
    ev.visitId = image.visitId; // Đánh giá gắn ảnh thì cùng lượt khám với ảnh.
  // Phiếu mở từ một lượt khám mà không gắn ảnh có lượt: giữ lượt đã chọn (phải thuộc hồ sơ).
  else if (input.visitId && (d.visits ?? []).some((v) => v.id === input.visitId && v.patientId === wound.patientId))
    ev.visitId = input.visitId;
  return { ...d, evaluations: [...d.evaluations, ev] };
}

/**
 * Lưu một lần đánh giá theo mẫu của khoa. Bản ghi giữ mã, phiên bản mẫu và tiêu chí áp dụng lúc mở phiếu (do phiếu gửi lên),
 * không đọc lại mẫu hiện tại, nên mẫu đổi phiên bản giữa chừng không làm đổi phiếu đang nhập.
 * Không có tổng điểm, không có mức độ: severity để trống, trend 'insufficient' (Chưa đủ thông tin) để màn cũ đọc được mà không suy diễn.
 * Không hiện cho bệnh nhân (bệnh nhân chỉ thấy đánh giá bác sĩ chủ động chia sẻ qua revPWAT).
 */
export function applyCustomEvaluation(
  d: AppData,
  input: { woundId: string; custom: Omit<CustomAssessment, 'recordedBy' | 'recordedAt'> },
  ctx: { actor: Account | null; now: string; today: string; id: string },
): AppData {
  const fail = (m: string): never => {
    throw new TemplateError(m);
  };
  const wound = d.wounds.find((w) => w.id === input.woundId) ?? fail('Không tìm thấy vết thương.');
  const patient = d.patients.find((p) => p.id === wound.patientId);
  if (!canManagePatient(ctx.actor, patient)) fail('Chỉ bác sĩ phụ trách được thêm đánh giá.');
  if (patient?.archivedAt) fail('Hồ sơ đã lưu trữ, chỉ xem được.');
  const c = input.custom;
  if (!canUseTemplates(ctx.actor, c.departmentCode)) fail('Mẫu thuộc khoa khác, không dùng được.');
  const tpl = (d.deptTemplates ?? []).find((t) => t.id === c.templateId) ?? fail('Không tìm thấy mẫu.');
  const ver = tpl.history.find((h) => h.version === c.templateVersion) ?? fail('Không tìm thấy phiên bản mẫu.');
  if (tpl.departmentCode !== c.departmentCode) fail('Mẫu thuộc khoa khác.');
  if (ver.criteriaIds.length !== c.applied.length || ver.criteriaIds.some((id) => !c.applied.some((a) => a.id === id)))
    fail('Tiêu chí của phiếu không khớp phiên bản mẫu.');
  const problems = customProblems(
    { ...c, recordedBy: '', recordedAt: '' },
    (d.deptCriteria ?? []).filter((x) => x.departmentCode === c.departmentCode),
  );
  if (problems.length) fail(problems.join(' '));
  const ev: Evaluation = {
    id: ctx.id,
    woundId: wound.id,
    patientId: wound.patientId,
    date: ctx.today,
    evaluatedAt: ctx.now,
    capturedAt: null,
    doctorId: ctx.actor!.id,
    areaCm2: null,
    characteristics: '',
    symptoms: '',
    symptomSource: 'Bác sĩ',
    instructions: '',
    trend: 'insufficient',
    visibleToPatient: false,
    custom: { ...c, recordedBy: ctx.actor!.id, recordedAt: ctx.now },
    snapshot: snapshotOf(wound, undefined),
  };
  return { ...d, evaluations: [...d.evaluations, ev] };
}

/** Sửa nguyên nhân của vết thương. Nguyên nhân cũ vào causeHistory; đánh giá cũ giữ snapshot nên lịch sử không mất. */
export function applyWoundCause(
  d: AppData,
  woundId: string,
  cause: { group: CauseGroupCode; subtype: CauseSubtypeCode | null; confirmation?: CauseConfirmationCode },
  ctx: { actor: Account | null; now: string; today?: string; onset?: string | null },
): AppData {
  const fail = (m: string): never => {
    throw new CaptureRecordError(m);
  };
  const wound = d.wounds.find((w) => w.id === woundId) ?? fail('Không tìm thấy vết thương.');
  if (
    !canManagePatient(
      ctx.actor,
      d.patients.find((p) => p.id === wound.patientId),
    )
  )
    fail('Chỉ bác sĩ phụ trách được sửa nguyên nhân.');
  const err = causeProblem(cause);
  if (err) fail(err);
  const after = ctx.onset ?? undefined;
  if (after && parseOnset(after.split('-').reverse().join('/'), ctx.today ?? ctx.now.slice(0, 10)).value !== after)
    fail('Thời điểm xuất hiện không hợp lệ.');
  const change =
    ctx.onset !== undefined && (after !== wound.onsetDate || (!after && !wound.onsetUnknown))
      ? {
          onsetDate: after,
          onsetUnknown: !after,
          onsetHistory: [
            ...(wound.onsetHistory ?? []),
            { before: wound.onsetDate, after, by: ctx.actor!.id, at: ctx.now },
          ],
        }
      : {};
  const next: WoundCause = { ...cause, at: ctx.now, by: ctx.actor!.id };
  return {
    ...d,
    wounds: d.wounds.map((w) =>
      w.id !== woundId
        ? w
        : {
            ...w,
            ...change,
            cause: next,
            causeHistory: w.cause ? [...(w.causeHistory ?? []), w.cause] : w.causeHistory,
            updatedAt: ctx.now,
          },
    ),
  };
}

// ---- Trạng thái dữ liệu (màn Hình ảnh của bác sĩ) ----

/**
 * FR15, FR16, FR18: trạng thái dữ liệu của ảnh dùng CHUNG quy tắc với màn xuất của quản trị và tệp xuất thực tế
 * (imageLabel.exportBlockers, trainingEligible). Trước đây màn bác sĩ tính "Đủ điều kiện" theo đánh giá, kiểm chứng và cổng chụp,
 * còn màn xuất chọn ảnh theo nhãn đã xác nhận, nên hai bên có thể lệch nhau. Nay "Đủ điều kiện xuất" khi và chỉ khi ảnh có trong tệp xuất
 * (với tài khoản quản trị có quyền). Trạng thái là lý do đầu tiên còn chặn; mọi lý do lấy bằng exportReasons.
 * Kiểm chứng "Không phù hợp" vẫn lưu gắn với dự đoán AI (verification) và lọc riêng ở bộ lọc Kiểm chứng; không còn tự chặn xuất:
 * ảnh chỉ xuất khi bác sĩ đã xác nhận nhãn (gồm đường viền do bác sĩ chốt).
 */
export type DataStatus = ExportBlocker | 'eligible';
export const DATA_STATUS_LABEL: Record<DataStatus, string> = { ...EXPORT_BLOCKER_LABEL, eligible: 'Đủ điều kiện xuất' };

export function exportReasons(
  d: Pick<AppData, 'patients'> & Partial<Pick<AppData, 'images' | 'wounds' | 'captureSets' | 'visits'>>,
  im: WoundImage,
): ExportBlocker[] {
  const reasons = exportBlockers(
    im,
    d.patients.find((p) => p.id === im.patientId),
  );
  if (!reasons.length && !researchSourceValid(d, im)) reasons.push('invalid_source');
  return reasons;
}
export function dataStatus(d: Pick<AppData, 'patients'>, im: WoundImage): DataStatus {
  return exportReasons(d, im)[0] ?? 'eligible';
}

export function datasetCounts(d: Pick<AppData, 'evaluations' | 'patients'>, images: WoundImage[]) {
  const st = images.map((im) => dataStatus(d, im));
  return {
    total: images.length,
    withReference: images.filter((im) =>
      im.verification ? im.verification.referenceAreaCm2 !== null : im.areaCm2 !== null,
    ).length,
    withEvaluation: images.filter((im) =>
      d.evaluations.some((e) => (e.imageId ?? e.criteria?.imageId) === im.id && !!(e.labels || e.criteria)),
    ).length,
    excluded: st.filter((s) => s === 'excluded').length,
    awaitingLabel: st.filter((s) => s === 'awaiting_label').length,
    eligible: st.filter((s) => s === 'eligible').length,
  };
}
