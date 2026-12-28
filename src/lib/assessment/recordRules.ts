/**
 * Quy tắc dữ liệu áp dụng khi hồ sơ được ghi lên máy chủ. Máy chủ gọi thẳng các hàm này (server/src/shared.ts),
 * nên bộ ảnh và phiếu mà ứng dụng không cho lưu thì gọi API trực tiếp cũng không lưu được.
 * Mỗi hàm trả câu báo lỗi, hoặc null khi hợp lệ. Hàm thuần, không phụ thuộc React.
 */
import { protocolProblem } from '../capture/protocol.ts';
import { BODY_REGIONS, CAUSE_GROUPS, DIGITS, PROGRESS_TO_TREND, SIDES, SURFACES } from './clinicalCatalog.ts';
import { STATUS_LABEL, valueProblem, type CriteriaAssessment, type CriterionResult } from './criteriaAssessment.ts';
import { catalogAt, onAssessmentForm, type CatalogCriterion } from './criteriaCatalog.ts';
import type { CaptureMetadata } from '../capture/types';

/** Đồng hồ điện thoại được lệch với máy chủ tối đa chừng này. */
export const CLOCK_SKEW_MS = 10 * 60_000;
/** Trước ngày này chưa có thiết bị và ứng dụng. */
export const EARLIEST = '2020-01-01T00:00:00Z';
export const MAX_AREA_CM2 = 100_000;

type Row = Record<string, any>;
const isObject = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
/** Dữ liệu gửi thẳng tới API có thể sai kiểu ở bất kỳ đâu: coi là không hợp lệ thay vì làm hỏng yêu cầu. */
const guarded = (message: string, check: () => string | null) => {
  try {
    return check();
  } catch {
    return message;
  }
};

export function timeProblem(at: string | null | undefined, now: number, what: string): string | null {
  if (at == null) return null;
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return `${what} không hợp lệ.`;
  if (t > now + CLOCK_SKEW_MS) return `${what} sau thời điểm hiện tại. Kiểm tra giờ trên điện thoại.`;
  return t < Date.parse(EARLIEST) ? `${what} quá xa trong quá khứ. Kiểm tra giờ trên điện thoại.` : null;
}

/** Mức dài nhất ô thời gian của phác đồ nhận được. Phiên dài hơn là bản ghi cần xem lại, không phải ngưỡng lâm sàng. */
export const MAX_PLAN_DURATION_SEC = 36_000;
export interface SessionTimes {
  startedAt: string;
  endedAt?: string | null;
  durationSec: number;
  status: string;
}
/** Phiên không thể có thật: giờ ở tương lai, kết thúc trước khi bắt đầu, hoàn thành mà không chạy giây nào. */
export function sessionProblem(s: SessionTimes, now: number): string | null {
  const time = timeProblem(s.startedAt, now, 'Giờ bắt đầu') ?? timeProblem(s.endedAt, now, 'Giờ kết thúc');
  if (time) return time;
  if (s.endedAt && Date.parse(s.endedAt) < Date.parse(s.startedAt)) return 'Giờ kết thúc trước giờ bắt đầu.';
  return s.status === 'completed' && s.durationSec <= 0 ? 'Phiên hoàn thành nhưng thời lượng bằng 0.' : null;
}
/** Phiên nhận được nhưng bác sĩ nên xem lại. Tính lúc hiển thị nên áp dụng cho cả phiên cũ. */
export function sessionFlags(s: SessionTimes): string[] {
  const spanMs = s.endedAt ? Date.parse(s.endedAt) - Date.parse(s.startedAt) : null;
  return [
    s.durationSec > MAX_PLAN_DURATION_SEC && 'Thời lượng dài hơn 10 giờ.',
    spanMs !== null &&
      Math.abs(spanMs - s.durationSec * 1000) > CLOCK_SKEW_MS &&
      'Thời lượng không khớp giờ bắt đầu và kết thúc.',
  ].filter((x): x is string => !!x);
}

/** occurredAt, recordedAt theo giờ điện thoại; receivedAt theo giờ máy chủ. */
export interface ReportTimes {
  occurredAt?: string | null;
  recordedAt?: string | null;
  receivedAt: string;
  clockSkewSec?: number | null;
}
/** Điểm đáng ngờ về giờ của báo cáo. Chỉ để bác sĩ biết: không bao giờ từ chối một báo cáo triệu chứng vì giờ. */
export function reportTimeFlags(r: ReportTimes): string[] {
  const at = r.occurredAt ? Date.parse(r.occurredAt) : null;
  const skew = r.clockSkewSec ?? 0;
  return [
    Math.abs(skew) * 1000 > CLOCK_SKEW_MS &&
      `Đồng hồ điện thoại ${skew > 0 ? 'nhanh' : 'chậm'} khoảng ${Math.round(Math.abs(skew) / 60)} phút so với máy chủ.`,
    at !== null &&
      at > Date.parse(r.recordedAt ?? r.receivedAt) + CLOCK_SKEW_MS &&
      'Giờ xảy ra sau lúc bệnh nhân lưu báo cáo.',
    at !== null && at < Date.parse(EARLIEST) && 'Giờ xảy ra quá xa trong quá khứ.',
  ].filter((x): x is string => !!x);
}

const areaProblem = (v: unknown) =>
  v == null || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_AREA_CM2)
    ? null
    : 'Diện tích trên ảnh không hợp lệ.';
const FITS = ['within', 'beyond', 'closed', 'skipped'];

/** Phần bác sĩ gán trên ảnh: số đo trong giới hạn, phạm vi khung đúng mã. Nhãn kiểm riêng theo phiên bản nhãn. */
export function marksProblem(marks: unknown): string | null {
  if (marks == null) return null;
  if (!isObject(marks)) return 'Phần đánh dấu trên ảnh không hợp lệ.';
  if (marks.frameFit != null && !FITS.includes(marks.frameFit)) return 'Phạm vi vết trong khung không hợp lệ.';
  for (const v of [
    marks.areaCm2,
    marks.verification?.referenceAreaCm2,
    marks.independentArea?.areaCm2,
    marks.stampEstimate?.areaCm2,
    marks.stampReview?.areaCm2,
  ]) {
    const issue = areaProblem(v);
    if (issue) return issue;
  }
  for (const v of [marks.dims?.lengthCm, marks.dims?.widthCm]) {
    if (v != null && !(typeof v === 'number' && v > 0 && v <= 100))
      return 'Chiều dài, chiều rộng phải lớn hơn 0 và không quá 100 cm.';
  }
  return null;
}

/** Vị trí và nguyên nhân của vết phải là mã trong danh mục, để cột mã của gói xuất luôn giải nghĩa được. */
export function woundCodesProblem({
  locationCode: at,
  cause,
}: {
  locationCode?: unknown;
  cause?: { group: string; subtype?: string | null } | null;
}): string | null {
  if (at != null) {
    const region = isObject(at) ? BODY_REGIONS.find((r) => r.code === at.region) : undefined;
    if (!isObject(at) || !region?.sites.some((s) => s.code === at.site) || !SIDES.some((s) => s.code === at.side))
      return 'Vị trí vết thương không thuộc danh mục.';
    if (
      (at.surface != null && !SURFACES.some((s) => s.code === at.surface)) ||
      (at.digit != null && !DIGITS.some((s) => s.code === at.digit))
    )
      return 'Vị trí vết thương không thuộc danh mục.';
  }
  if (!cause) return null;
  const group = CAUSE_GROUPS.find((g) => g.code === cause.group);
  return group && (cause.subtype == null || group.subtypes.some((s) => s.code === cause.subtype))
    ? null
    : 'Nguyên nhân không thuộc danh mục.';
}

export interface ImageInput {
  width: number;
  height: number;
  capturedAt?: string | null;
  capture?: object | null;
  marks?: object | null;
}
/** Kích thước đọc từ tệp. rotated: tệp ghi hướng xoay 90 độ, nên rộng và cao có thể khai theo ảnh đã xoay. */
export interface FileFacts {
  width: number;
  height: number;
  rotated: boolean;
  sha256: string;
}

function sizeProblem(meta: Pick<ImageInput, 'width' | 'height'>, file: FileFacts) {
  const same = (w: number, h: number) => meta.width === w && meta.height === h;
  return same(file.width, file.height) || (file.rotated && same(file.height, file.width))
    ? null
    : 'Kích thước ảnh khai báo khác tệp ảnh.';
}

/** Ảnh gửi lẻ. */
export const imageProblem = (meta: ImageInput, file: FileFacts, now: number) =>
  sizeProblem(meta, file) ?? timeProblem(meta.capturedAt, now, 'Thời điểm chụp') ?? marksProblem(meta.marks);

/** Bộ 5 ảnh: cùng điều kiện với nút lưu ở buồng chụp (protocolProblem), thêm phần chỉ máy chủ thấy là tệp ảnh. */
export function captureSetProblem(
  set: { capturedAt: string; images: ImageInput[] },
  files: FileFacts[],
  now: number,
): string | null {
  const time = timeProblem(set.capturedAt, now, 'Thời điểm chụp');
  if (time) return time;
  for (const [i, image] of set.images.entries()) {
    const issue = imageProblem(image, files[i], now);
    if (issue) return `Ảnh ${i + 1}: ${issue}`;
    const c = image.capture as CaptureMetadata | null | undefined;
    if (!c) return `Ảnh ${i + 1}: Thiếu thông số chụp.`;
    if (c.width !== image.width || c.height !== image.height)
      return `Ảnh ${i + 1}: Kích thước trong thông số chụp khác ảnh.`;
    const at = timeProblem(c.capturedAt, now, 'Thời điểm chụp');
    if (at) return `Ảnh ${i + 1}: ${at}`;
  }
  if (new Set(files.map((f) => f.sha256)).size !== files.length)
    return 'Bộ ảnh có hai tệp giống hệt nhau. Chụp lại ảnh bị trùng.';
  return guarded('Thông số chụp không hợp lệ.', () =>
    protocolProblem(set.images.map((i) => i.capture as CaptureMetadata)),
  );
}

const NO_VALUE = ['not_measured', 'not_applicable', 'unable', 'empty'];
function resultProblem(c: CatalogCriterion, r: CriterionResult, partial: boolean): string | null {
  if (!Object.hasOwn(STATUS_LABEL, r.status)) return 'Trạng thái không hợp lệ.';
  if (NO_VALUE.includes(r.status)) return r.value === null ? null : 'Có giá trị nhưng trạng thái là chưa có kết quả.';
  // Ảnh từng phần không tính được tỷ lệ mô, bác sĩ chỉ ghi có thấy.
  if (partial && c.link?.startsWith('tissue.') && r.value === true) return null;
  if (c.link?.startsWith('measure.'))
    return typeof r.value === 'number' && r.value >= 0 && r.value <= MAX_AREA_CM2 ? null : 'Nhập số hợp lệ.';
  if (r.status === 'no_sign' && r.value === null) return c.kind === 'linked' ? null : 'Thiếu giá trị.';
  return valueProblem(c, r);
}

export interface EvaluationInput {
  content: unknown;
  catalogVersion: string;
  evaluatedAt?: string | null;
  areaCm2?: number | null;
  trend?: string | null;
  imageId?: string | null;
  captureSetId?: string | null;
}
/**
 * Phiếu theo danh mục tiêu chí: đúng phiên bản danh mục, đủ mục bắt buộc, giá trị thuộc danh mục,
 * và các cột riêng (diện tích, tiến triển) khớp nội dung phiếu. partial: ảnh của phiếu không thấy trọn vết.
 */
export function evaluationProblem(
  input: EvaluationInput,
  { now, partial = false }: { now: number; partial?: boolean },
): string | null {
  return guarded('Nội dung phiếu không hợp lệ.', () => {
    const time = timeProblem(input.evaluatedAt, now, 'Thời điểm đánh giá');
    if (time) return time;
    const content = input.content;
    if (
      !isObject(content) ||
      !isObject(content.criteria) ||
      content.criteria.kind !== 'criteria' ||
      !Array.isArray(content.criteria.results)
    )
      return 'Phiếu chưa có nội dung đánh giá.';
    const a = content.criteria as CriteriaAssessment;
    const catalog = catalogAt({}, a.catalogVersion);
    if (!catalog || String(a.catalogVersion) !== input.catalogVersion)
      return 'Phiên bản danh mục của phiếu không đúng. Cập nhật ứng dụng rồi thử lại.';
    if ((a.imageId ?? null) !== (input.imageId ?? null) || (a.captureSetId ?? null) !== (input.captureSetId ?? null))
      return 'Ảnh ghi trong phiếu khác ảnh của phiếu.';
    const seen = new Map<string, CriterionResult>();
    for (const r of a.results) {
      const c = catalog.criteria.find((x) => x.id === r.criterionId);
      if (!c || r.catalogVersion !== catalog.version) return 'Phiếu có tiêu chí không thuộc danh mục.';
      if (seen.has(c.id)) return `${c.name}: ghi hai lần.`;
      const issue = resultProblem(c, r, partial);
      if (issue) return `${c.name}: ${issue}`;
      seen.set(c.id, r);
    }
    for (const c of catalog.criteria) {
      if (!c.required || !onAssessmentForm(c) || (partial && c.link?.startsWith('tissue.'))) continue;
      if ((seen.get(c.id)?.status ?? 'empty') === 'empty') return `${c.name}: chưa nhập.`;
    }
    if ((content.areaCm2 ?? null) !== (input.areaCm2 ?? null)) return 'Diện tích gửi kèm khác diện tích trong phiếu.';
    const area = seen.get('size-area');
    if (area?.status === 'assessed' && area.value !== (input.areaCm2 ?? null))
      return 'Diện tích trong mục Diện tích khác diện tích của phiếu.';
    const progress = seen.get('course-progress')?.value;
    const trend =
      typeof progress === 'string' && Object.hasOwn(PROGRESS_TO_TREND, progress)
        ? PROGRESS_TO_TREND[progress as keyof typeof PROGRESS_TO_TREND]
        : 'insufficient';
    return (input.trend ?? 'insufficient') === trend ? null : 'Tiến triển gửi kèm khác mục Tiến triển trong phiếu.';
  });
}
