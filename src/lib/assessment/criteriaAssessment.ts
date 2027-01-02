/**
 * Phiếu đánh giá vết thương 6 bước theo danh mục tiêu chí dùng chung (criteriaCatalog.ts), đồng bộ với Scan & Marking.
 * Hàm thuần, chạy được bằng node (src/lib/assessment/criteriaAssessment.test.ts).
 *
 * Một nguồn dữ liệu duy nhất:
 * - Diện tích đọc từ ảnh (số đo bác sĩ đã xác nhận ở Scan & Marking). Phiếu không có ô nhập lại diện tích;
 *   muốn sửa thì mở lại công cụ vùng đo. Không quy đổi điểm ảnh sang cm khi chưa có hiệu chuẩn hợp lệ (calibrationOf).
 * - Tỷ lệ mô = diện tích HỢP các vùng của loại mô đó, chỉ phần nằm TRONG đường bao, chia diện tích trong đường bao, nhân 100.
 *   Phần chồng lấn trong cùng loại không cộng trùng. Vùng chưa gán không coi là 0%, không chuẩn hóa tổng về 100%.
 *   Tỷ lệ là tỷ số hai diện tích trên cùng mặt phẳng ảnh nên không cần hiệu chuẩn cm.
 * - Loại mô chưa có vùng: "Chưa gán", khác với bác sĩ xác nhận "Không có" (no_sign) hay nhập ước lượng (estimate, không biến thành vùng).
 * - Sửa đường bao hoặc vùng mô sau khi đã xem: giá trị tự tính lại, phiếu yêu cầu bác sĩ xác nhận lại số đo mới (ack).
 *
 * AI chỉ đề xuất diện tích vết thương (capture.automaticMeasurement, hiển thị là "AI đề xuất, chưa xác nhận"); không có AI cho mô,
 * dịch tiết, da, đau, nhiễm trùng, liền thương, tiến triển hay mức độ.
 */
import { canManagePatient } from '../access.ts';
import { applyRefreshReconfirm, isHistoricalSource, assessmentSourceProblem, setOf } from '../capture/captureSet.ts';
import { snapshotOf } from '../capture/captureRecord.ts';
import { PROGRESS_TO_TREND, SYMPTOM_SOURCES, type FollowUpCode, type SymptomSourceCode } from './clinicalCatalog.ts';
import {
  activeOptions,
  onAssessmentForm,
  catalogAt,
  CRITERIA_GROUPS,
  currentCatalog,
  type CatalogCriterion,
  type CriteriaCatalog,
  type GroupCode,
  type LinkKey,
} from './criteriaCatalog.ts';
import { calibrationOf, segmentCm } from '../images/photoMarks.ts';
import {
  inRegion,
  REGION_CHOICES,
  tissueState,
  type RegionTissue,
  type TissueRegion,
} from '../measure/tissueRegions.ts';
import { outlineSizeByStamp } from '../measure/stampCalibration.ts';
import { compareArea, methodOfArea, methodWarning } from '../wound/visits.ts';
import { imageWhen } from '../images/woundImages.ts';
import type { Account, AppData, Evaluation, EvaluationDraftRecord, EvaluationRevision, WoundImage } from '../types.ts';

import { confirmedArea, measureVersionOf, sameMeasure, tissueVersionOf } from './assessmentMeasurement.ts';
export { confirmedArea, measureVersionOf, sameMeasure, tissueVersionOf };

type Point = [number, number];

// ---- Trạng thái và nguồn ----
export type ResultStatus = 'not_measured' | 'assessed' | 'no_sign' | 'not_applicable' | 'unable' | 'empty';
export const STATUS_LABEL: Record<ResultStatus, string> = {
  not_measured: 'Chưa có số đo',
  assessed: 'Đã đánh giá',
  no_sign: 'Không ghi nhận dấu hiệu',
  not_applicable: 'Không áp dụng',
  unable: 'Không thể đánh giá',
  empty: 'Chưa nhập',
};
export type ValueSource =
  | 'ai_suggested'
  | 'measure_confirmed'
  | 'geometry'
  | 'manual'
  | 'estimate'
  | 'patient'
  | 'tissue_label'
  | 'region_estimate';
export const SOURCE_LABEL: Record<ValueSource, string> = {
  ai_suggested: 'AI đề xuất',
  measure_confirmed: 'Đo đã xác nhận',
  geometry: 'Tính hình học',
  manual: 'Nhập tay',
  region_estimate: 'Ước tính từ vùng đã vẽ',
  estimate: 'Ước lượng',
  patient: 'Bệnh nhân cung cấp',
  tissue_label: 'Gán nhãn vùng mô',
};
export type CriterionValue = number | string | string[] | boolean | null;

/** Một mục trong nháp (bác sĩ nhập). Tiêu chí liên kết có giá trị từ Scan & Marking thì không đọc mục nháp. */
export interface DraftEntry {
  reusedFrom?: string;
  status: ResultStatus;
  value: CriterionValue;
  source?: ValueSource;
}
export interface CriteriaDraft {
  tissueReason?: string;
  /** Sau khi thay ảnh đo từ màn cuối, chỉ xem lại phần gắn với ảnh. */
  reviewAfterRetake?: boolean;
  /** Chỉ dành cho nháp chụp từng phần, kể cả khi chưa nhập xong. */
  independentReason?: string;
  independent?: { areaText: string; method: string; confirmedAt?: string };
  /** Thông tin vết mới nhập sau buồng chụp. Chỉ lưu chính thức trên hồ sơ vết. */
  newWound?: {
    cause: Partial<Pick<import('./clinicalCatalog').WoundCause, 'group' | 'subtype'>>;
    onset: string;
    onsetUnknown?: boolean;
  };
  /** Phiên bản danh mục lúc mở phiếu; giữ nguyên tới khi lưu. */
  version: number;
  /** Bước đang làm (0..5) hoặc 6 = Xem lại. Mở lại nháp tiếp tục đúng bước. */
  step: number;
  entries: Record<string, DraftEntry>;
  /** Phiên bản số đo, vùng mô bác sĩ đã xem ở bước 1, bước 2. Khác phiên bản hiện tại: phải xác nhận lại. */
  ack?: { measure: string | null; tissue: number | null };
  symptomSource?: SymptomSourceCode;
  followUp?: FollowUpCode;
  /** yyyy-mm-dd hoặc 'undetermined'. */
  reviewDate?: string;
  visibleToPatient?: boolean;
  /** Thống kê sử dụng đang tích lũy (chuyển vào phiếu khi hoàn tất). */
  usage?: FormUsage;
}
export interface CriterionResult {
  /** Mã phiếu nguồn khi bác sĩ chủ động xác nhận lại một mô tả. */
  reusedFrom?: string;
  criterionId: string;
  catalogVersion: number;
  /** Tên lúc lưu (đọc lại đúng nghĩa dù danh mục đổi tên sau đó). */
  name: string;
  value: CriterionValue;
  unit: string | null;
  source: ValueSource | null;
  status: ResultStatus;
  confirmedBy: string;
  confirmedAt: string;
  imageId: string | null;
  measureVersion: string | null;
  tissueVersion: number | null;
}
/** Phiếu theo danh mục (Evaluation.criteria). */
export interface CriteriaAssessment {
  areaMethod?: string;
  kind: 'criteria';
  catalogVersion: number;
  results: CriterionResult[];
  imageId: string | null;
  measureVersion: string | null;
  tissueVersion: number | null;
  /** Phần trăm diện tích vết đã gán vùng mô lúc lưu; null khi chưa có đường bao. */
  tissueCoverage: number | null;
  symptomSource: SymptomSourceCode | null;
  followUp?: FollowUpCode;
  reviewDate?: string;
  visibleToPatient: boolean;
  confirmedBy: string;
  confirmedAt: string;
  /**
   * Thống kê sử dụng thực tế (khảo sát bộ tiêu chí): tiêu chí đã hiện trên màn, số lần mở phần Đánh giá bổ sung,
   * thời gian thao tác khi ứng dụng ở tiền cảnh (không tính lúc chạy nền). Phiếu cũ không có.
   */
  usage?: FormUsage;
  /** Bộ ảnh của phiếu (phiếu thuộc vết thương trong lần khám; ảnh đại diện là nguồn đo và gán nhãn). */
  captureSetId?: string | null;
}
export interface FormUsage {
  shown: string[];
  extrasOpened: number;
  activeMs: number;
}

// ---- Hình học vùng mô ----
function inside(p: Point, poly: readonly Point[]): boolean {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i],
      [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
}
export interface TissueComposition {
  /** Tỷ lệ (%) theo loại mô; null = loại đó chưa có vùng nào (chưa gán), khác 0. */
  pct: Record<RegionTissue, number | null>;
  /** Phần trăm diện tích trong đường bao đã có ít nhất một vùng. */
  coverage: number;
  /** Phần trăm diện tích trong đường bao có từ hai loại mô trở lên chồng nhau. */
  overlap: number;
  /** Phần trăm diện tích các vùng nằm ngoài đường bao (không tính), so với tổng diện tích vùng. */
  outside: number;
}
const r1 = (x: number) => Math.round(x * 10) / 10;
/**
 * Tính tỷ lệ mô bằng lưới điểm trên khung bao của đường bao (res x res ô). Đếm ô có tâm nằm trong đường bao; một ô thuộc loại mô
 * khi nằm trong ít nhất một vùng của loại đó (phép hợp, không cộng trùng). Ô ngoài đường bao không tính.
 */
export function tissueComposition(
  outline: readonly Point[],
  regions: readonly TissueRegion[],
  res = 240,
): TissueComposition | null {
  if (!outline || outline.length < 3) return null;
  const xs = outline.map((p) => p[0]),
    ys = outline.map((p) => p[1]);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  if (x1 - x0 <= 0 || y1 - y0 <= 0) return null;
  const codes = REGION_CHOICES.map((t) => t.code);
  const hit: Record<string, number> = Object.fromEntries(codes.map((c) => [c, 0]));
  let total = 0,
    labeled = 0,
    overlap = 0;
  for (let j = 0; j < res; j++) {
    const y = y0 + ((j + 0.5) / res) * (y1 - y0);
    for (let i = 0; i < res; i++) {
      const x = x0 + ((i + 0.5) / res) * (x1 - x0);
      if (!inside([x, y], outline)) continue;
      total++;
      let kinds = 0;
      for (const c of codes) {
        if (regions.some((r) => r.tissue === c && inRegion([x, y], r))) {
          hit[c]++;
          kinds++;
        }
      }
      if (kinds) labeled++;
      if (kinds > 1) overlap++;
    }
  }
  if (!total) return null;
  // Phần vùng nằm ngoài đường bao: lưới trên khung bao của các vùng.
  let regionCells = 0,
    outsideCells = 0;
  if (regions.length) {
    const rx = regions.flatMap((r) => r.polygon.map((p) => p[0])),
      ry = regions.flatMap((r) => r.polygon.map((p) => p[1]));
    const a0 = Math.min(...rx),
      a1 = Math.max(...rx),
      b0 = Math.min(...ry),
      b1 = Math.max(...ry);
    const n = 120;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const p: Point = [a0 + ((i + 0.5) / n) * (a1 - a0), b0 + ((j + 0.5) / n) * (b1 - b0)];
        if (!regions.some((r) => inRegion(p, r))) continue;
        regionCells++;
        if (!inside(p, outline)) outsideCells++;
      }
  }
  const pct = Object.fromEntries(
    codes.map((c) => [c, regions.some((r) => r.tissue === c) ? r1((hit[c] / total) * 100) : null]),
  ) as Record<RegionTissue, number | null>;
  return {
    pct,
    coverage: r1((labeled / total) * 100),
    overlap: r1((overlap / total) * 100),
    outside: regionCells ? r1((outsideCells / regionCells) * 100) : 0,
  };
}

// ---- Liên kết với Scan & Marking ----
/**
 * provisional: tỷ lệ tính tạm từ vùng mô CHƯA xác nhận, chỉ để bác sĩ tham khảo ("Tạm tính"). Không phải kết quả:
 * value vẫn null, tiêu chí vẫn "Chưa nhập" cho tới khi bác sĩ xác nhận vùng mô (ở công cụ Gán vùng mô) hoặc tự chọn Không ghi nhận / Ước lượng.
 */
export interface LinkedValue {
  value: number | null;
  unit: string;
  source: ValueSource | null;
  note: string;
  provisional?: number | null;
}
/** Diện tích AI đề xuất (chỉ để xem, không phải kết quả đo). */
export function aiArea(im: WoundImage | undefined): number | null {
  return im?.frameFit && im.frameFit !== 'within' ? null : (im?.capture?.automaticMeasurement.areaCm2 ?? null);
}
export function compositionOf(im: WoundImage | undefined): TissueComposition | null {
  if (!im?.label?.outline || (im.frameFit && im.frameFit !== 'within')) return null;
  return tissueComposition(im.label.outline as Point[], im.tissue?.regions ?? []);
}
/** Dài nhất, và rộng nhất theo phương vuông góc với chiều dài, của đường viền bác sĩ đã duyệt. Chỉ tính khi diện tích lấy từ tem. */
export function outlineSize(im: WoundImage | undefined): { lengthCm: number; widthCm: number } | null {
  if (!im?.stampReview?.accepted || im.unavailableAreaReason || (im.frameFit && im.frameFit !== 'within')) return null;
  // Bộ hai mặt: đường viền chỉ là một mặt nên không có dài, rộng của toàn vết.
  if (im.capture?.framing?.mode === 'planes') return null;
  if (im.capture?.framing?.whole === false || im.stampEstimate?.areaCm2 !== im.stampReview.areaCm2) return null;
  return outlineSizeByStamp(im.label?.outline as Point[] | undefined, im.stamp);
}
export function linkedValue(link: LinkKey, im: WoundImage | undefined, comp?: TissueComposition | null): LinkedValue {
  if (link === 'measure.area') {
    const a = confirmedArea(im);
    return { value: a.value, unit: 'cm²', source: a.value !== null ? 'measure_confirmed' : null, note: a.note };
  }
  if (link === 'measure.length' || link === 'measure.width') {
    const k = link === 'measure.length' ? 'lengthCm' : 'widthCm';
    const v = im?.dims?.[k] ?? null;
    if (v !== null) return { value: v, unit: 'cm', source: 'measure_confirmed', note: im?.dims?.method ?? 'Bác sĩ đo' };
    const seg = link === 'measure.length' ? im?.lines?.length : im?.lines?.width;
    const cal = calibrationOf(im?.capture as never);
    if (seg && cal)
      return {
        value: Math.round(segmentCm(seg, cal) * 10) / 10,
        unit: 'cm',
        source: 'geometry',
        note: 'Tính từ đường đo đã hiệu chuẩn',
      };
    const size = outlineSize(im);
    if (size) return { value: size[k], unit: 'cm', source: 'geometry', note: 'Tính từ đường viền theo tem' };
    return {
      value: null,
      unit: 'cm',
      source: null,
      note: !im
        ? 'Chưa có ảnh đánh giá'
        : seg
          ? 'Đã kẻ đường đo nhưng chưa hiệu chuẩn nên chưa đổi được sang cm'
          : 'Chưa có số đo',
    };
  }
  const code = link.slice('tissue.'.length) as RegionTissue;
  const c = comp === undefined ? compositionOf(im) : comp;
  if (!im) return { value: null, unit: '%', source: null, note: 'Chưa có ảnh đánh giá' };
  if (!c)
    return {
      value: null,
      unit: '%',
      source: null,
      note:
        im.frameFit && im.frameFit !== 'within'
          ? 'Vết không nằm trọn trong ảnh nên không tính tỷ lệ mô'
          : 'Chưa có đường viền',
    };
  const v = c.pct[code];
  if (v === null) return { value: null, unit: '%', source: null, note: 'Chưa gán vùng loại mô này' };
  // Vùng mô chưa xác nhận: chỉ tạm tính, không dùng làm kết quả chính thức.
  if (tissueState(im.tissue) !== 'confirmed')
    return { value: null, unit: '%', source: null, note: 'Vùng mô chưa xác nhận', provisional: v };
  return { value: v, unit: '%', source: 'tissue_label', note: 'Tính từ vùng mô đã xác nhận trong đường viền' };
}

// ---- Giá trị hiệu lực của từng tiêu chí ----
export interface EvalContext {
  image: WoundImage | undefined;
  hasPrevious: boolean;
  comp?: TissueComposition | null;
}
export interface Effective {
  status: ResultStatus;
  value: CriterionValue;
  source: ValueSource | null;
  unit: string | null;
  auto: 'linked' | 'condition' | 'first' | null;
}

export function conditionMet(c: CatalogCriterion, entries: Record<string, DraftEntry>): boolean {
  if (c.applyAny)
    return c.applyAny.some((rule) => {
      const v = entries[rule.criterionId];
      if (v?.status !== 'assessed') return false;
      return (Array.isArray(v.value) ? v.value : [v.value]).some((x) => rule.values.includes(x as string));
    });
  if (!c.applyIf) return true;
  const e = entries[c.applyIf.criterionId];
  // Chỉ hỏi tính chất và mùi sau khi đã ghi nhận có dịch tiết.
  if (!e || e.status === 'empty') return c.applyIf.criterionId !== 'exu-amount';
  return e.status === 'assessed' || e.status === 'no_sign'
    ? typeof e.value === 'string' && c.applyIf.values.includes(e.value)
    : false;
}

/** Loại mô có vùng vẽ nằm trong đường bao. confirmed: chỉ đọc vùng đã xác nhận. */
export function tissuesOf(ctx: Pick<EvalContext, 'image' | 'comp'>, confirmed: boolean): string[] {
  if (confirmed && tissueState(ctx.image?.tissue) !== 'confirmed') return [];
  const comp = ctx.comp === undefined ? compositionOf(ctx.image) : ctx.comp;
  return comp
    ? ['granulation', 'slough', 'necrotic', 'epithelial'].filter((code) => (comp.pct[code as RegionTissue] ?? 0) > 0)
    : [];
}

const PUS = ['purulent', 'seropurulent'];
/** Câu tính chất dịch tiết đã cho biết có mủ hay không. null: chưa trả lời hoặc không rõ. */
export function pusSeen(entries: Record<string, DraftEntry>): boolean | null {
  const amount = entries['exu-amount'];
  if (amount?.status === 'no_sign') return false;
  const type = entries['exu-type'];
  return amount?.status === 'assessed' && type?.status === 'assessed' ? PUS.includes(type.value as string) : null;
}
/** Từ V1.2: "Chảy mủ" trong dấu hiệu nhiễm trùng đi theo câu tính chất dịch tiết, để hai câu không trái nhau. */
function withPus(c: CatalogCriterion, entries: Record<string, DraftEntry>): DraftEntry | undefined {
  const e = entries[c.id];
  if (c.id !== 'sym-infection' || !activeOptions(c).some((o) => o.code === 'purulent')) return e;
  const pus = pusSeen(entries);
  if (pus === null || e?.status === 'unable') return e;
  const noSign = c.options?.find((o) => o.noSign)?.code;
  const old = (Array.isArray(e?.value) ? e.value : []).filter((x) => x !== 'purulent');
  const value = pus ? [...old.filter((x) => x !== noSign), 'purulent'] : old;
  return value.length ? { ...e, ...entryFor(c, value) } : undefined;
}

export function effective(
  c: CatalogCriterion,
  draft: Pick<CriteriaDraft, 'entries' | 'tissueReason'>,
  ctx: EvalContext,
): Effective {
  const unit = c.unit ?? null;
  // Loại mô lấy từ vùng đã xác nhận không nằm trong câu trả lời của bác sĩ.
  const seenTissue = c.applyAny?.some((r) => r.criterionId === 'bed-tissue') ? tissuesOf(ctx, true) : [];
  const entries: Record<string, DraftEntry> = seenTissue.length
    ? { ...draft.entries, 'bed-tissue': { status: 'assessed', value: seenTissue } }
    : draft.entries;
  if (!conditionMet(c, entries))
    return { status: 'not_applicable', value: null, source: null, unit, auto: 'condition' };
  if (c.kind === 'linked' && c.link) {
    const lv = linkedValue(c.link, ctx.image, ctx.comp);
    if (lv.value !== null)
      return { status: 'assessed', value: lv.value, source: lv.source, unit: lv.unit, auto: 'linked' };
    const e = draft.entries[c.id];
    if (c.id === 'size-area' && e?.status === 'not_measured' && ctx.image?.capture?.framing?.whole === false)
      return { status: 'not_measured', value: null, source: null, unit: lv.unit, auto: null };
    if (
      !e &&
      draft.tissueReason?.trim() &&
      c.link.startsWith('tissue.') &&
      ctx.image?.capture?.framing?.whole &&
      !ctx.image.tissue?.regions.length
    )
      return { status: 'unable', value: null, source: null, unit: lv.unit, auto: null };
    // V1.0 từ 26/12/2026: bác sĩ chọn loại mô thì tỷ lệ của vùng đã vẽ được ghi kèm, nguồn là ước lượng theo vùng.
    const picked = draft.entries['bed-tissue'];
    if (
      !e &&
      c.link.startsWith('tissue.') &&
      picked?.status === 'assessed' &&
      Array.isArray(picked.value) &&
      picked.value.includes(c.link.slice(7)) &&
      lv.provisional != null &&
      !ctx.comp?.overlap &&
      !ctx.comp?.outside
    )
      return { status: 'assessed', value: lv.provisional, source: 'region_estimate', unit: '%', auto: null };
    if (c.link.startsWith('tissue.') && e?.status === 'assessed') {
      if (ctx.image?.capture?.framing?.whole === false && e.source === 'manual' && e.value === true)
        return { status: 'assessed', value: true, source: 'manual', unit: null, auto: null };
      if (
        e.source === 'region_estimate' &&
        !ctx.comp?.overlap &&
        !ctx.comp?.outside &&
        lv.provisional != null &&
        e.value === lv.provisional
      )
        return { status: 'assessed', value: e.value, source: 'region_estimate', unit: '%', auto: null };
    }
    // Không có số đo: đo lường chỉ có "Chưa đánh giá được"; tỷ lệ mô cho phép "Không có" hoặc ước lượng tay.
    if (
      e &&
      (e.status === 'unable' ||
        (c.link.startsWith('tissue.') &&
          (e.status === 'no_sign' || (e.status === 'assessed' && e.source === 'estimate'))))
    ) {
      return {
        status: e.status,
        value: e.status === 'assessed' ? e.value : null,
        source: e.status === 'assessed' ? 'estimate' : e.status === 'no_sign' ? 'manual' : null,
        unit: lv.unit,
        auto: null,
      };
    }
    return { status: 'empty', value: null, source: null, unit: lv.unit, auto: null };
  }
  // Vùng mô đã xác nhận là nguồn chính của loại mô, bác sĩ không chọn lại.
  if (c.id === 'bed-tissue') {
    const seen = tissuesOf(ctx, true);
    if (seen.length) return { status: 'assessed', value: seen, source: 'tissue_label', unit, auto: 'linked' };
    if (!draft.entries[c.id] && draft.tissueReason?.trim())
      return { status: 'unable', value: null, source: null, unit, auto: null };
  }
  if (c.firstVisit && !ctx.hasPrevious)
    return { status: 'assessed', value: c.firstVisit, source: 'manual', unit, auto: 'first' };
  const e = withPus(c, draft.entries);
  if (!e) return { status: 'empty', value: null, source: null, unit, auto: null };
  return {
    status: e.status,
    value: e.status === 'assessed' || e.status === 'no_sign' ? e.value : null,
    source: e.source ?? (e.status === 'assessed' || e.status === 'no_sign' ? 'manual' : null),
    unit,
    auto: null,
  };
}

/** Độ sâu lưu bằng cm như số đo dài, rộng và gói dữ liệu, nhưng nhập và hiện bằng mm vì vết thường chỉ sâu vài mm. */
export const inMm = (criterionId: string | undefined) =>
  criterionId === 'size-depth' || criterionId === 'size-undermining-depth';
// Làm tròn để 0,7 cm không thành 7,000000000000001 mm.
export const cmToMm = (cm: number) => Math.round(cm * 1000) / 100;
export const mmToCm = (mm: number) => Math.round(mm * 100) / 1000;

/** Giá trị nhập hợp lệ theo kiểu dữ liệu; null nếu hợp lệ. */
export function valueProblem(c: CatalogCriterion, e: Pick<DraftEntry, 'status' | 'value'>): string | null {
  if (e.status === 'not_measured' && c.id === 'size-area') return null;
  if (e.status === 'empty' || e.status === 'unable') return null;
  if (e.status === 'not_applicable') return c.allowNA ? null : 'Tiêu chí này không có lựa chọn "Không áp dụng".';
  const v = e.value;
  const codes = (c.options ?? []).map((o) => o.code);
  switch (c.kind) {
    case 'number':
    case 'percent':
    case 'linked': {
      if (e.status === 'no_sign') return c.kind === 'linked' ? null : 'Nhập số.';
      if (typeof v !== 'number' || !Number.isFinite(v)) return 'Nhập số hợp lệ.';
      const min = c.kind === 'number' ? (c.min ?? 0) : 0,
        max = c.kind === 'number' ? (c.max ?? Infinity) : 100;
      const shown = (n: number) => (inMm(c.id) ? `${cmToMm(n)} mm` : n);
      return v < min || v > max
        ? `Giá trị phải từ ${shown(min)} đến ${max === Infinity ? 'không giới hạn' : shown(max)}.`
        : null;
    }
    case 'scale':
      return typeof v === 'number' && Number.isInteger(v) && v >= (c.min ?? 0) && v <= (c.max ?? 10)
        ? null
        : `Chọn từ ${c.min ?? 0} đến ${c.max ?? 10}.`;
    case 'yes_no':
      return typeof v === 'boolean'
        ? e.status === 'no_sign' && v
          ? 'Có dấu hiệu thì không là "Không ghi nhận".'
          : null
        : 'Chọn Có hoặc Không.';
    case 'single':
      return typeof v === 'string' && codes.includes(v) ? null : 'Chọn một lựa chọn.';
    case 'multi': {
      if (!Array.isArray(v) || !v.length || v.some((x) => !codes.includes(x))) return 'Chọn ít nhất một lựa chọn.';
      const ns = v.filter((x) => c.options!.find((o) => o.code === x)?.noSign);
      return ns.length && v.length > 1
        ? `"${c.options!.find((o) => o.code === ns[0])!.label}" không chọn cùng lựa chọn khác.`
        : null;
    }
  }
  return null;
}

/** Mục nháp từ một lựa chọn của bác sĩ (giữ phân biệt Không = no_sign, false, 0). */
export function entryFor(c: CatalogCriterion, value: CriterionValue): DraftEntry {
  if (c.kind === 'yes_no') return { status: value === false ? 'no_sign' : 'assessed', value, source: 'manual' };
  if (c.kind === 'single')
    return {
      status: c.options?.find((o) => o.code === value)?.noSign ? 'no_sign' : 'assessed',
      value,
      source: 'manual',
    };
  if (c.kind === 'multi') {
    const arr = Array.isArray(value) ? value : [];
    return {
      status: arr.length === 1 && c.options?.find((o) => o.code === arr[0])?.noSign ? 'no_sign' : 'assessed',
      value: arr,
      source: 'manual',
    };
  }
  if (c.kind === 'linked') return { status: 'assessed', value, source: 'estimate' };
  return { status: 'assessed', value, source: 'manual' };
}
/** Chọn nhiều: bật, tắt một lựa chọn; lựa chọn "không ghi nhận" loại trừ các lựa chọn khác. */
export function toggleOption(c: CatalogCriterion, cur: CriterionValue, code: string): string[] {
  const arr = Array.isArray(cur) ? cur : [];
  if (arr.includes(code)) return arr.filter((x) => x !== code);
  const picked = c.options?.find((o) => o.code === code);
  const keep = (x: string) => !c.options?.find((o) => o.code === x)?.noSign && !picked?.excludes?.includes(x);
  return picked?.noSign ? [code] : [...arr.filter(keep), code];
}

/**
 * Hai câu trả lời không khớp nhau, theo mã tiêu chí cần xem lại. Chỉ nhắc, không chặn lưu: bác sĩ có thể có lý do.
 * Chỉ áp dụng cho danh mục có câu tương ứng.
 */
export function mismatches(cat: CriteriaCatalog, draft: CriteriaDraft, ctx: EvalContext): Record<string, string> {
  const codes = (id: string): string[] => {
    const c = cat.criteria.find((x) => x.id === id && x.active);
    const v = c && effective(c, draft, ctx).value;
    return Array.isArray(v) ? v : typeof v === 'string' ? [v] : [];
  };
  const out: Record<string, string> = {};
  if (codes('size-edge').includes('attached') && codes('size-undermining').includes('present'))
    out['size-undermining'] = 'Bờ đang ghi là phẳng, liền nền. Bờ này thường không có hốc. Kiểm tra lại hai câu.';
  const signs = codes('sym-infection');
  const notes: string[] = [];
  const skin = ['erythema', 'erythema_near', 'erythema_2cm', 'warmth', 'edema'];
  if (codes('peri-skin').includes('intact') && signs.some((x) => skin.includes(x)))
    notes.push('Da quanh vết đang ghi là da lành. Kiểm tra lại hai câu.');
  if (signs.includes('none_observed') && codes('exu-type').some((x) => x === 'purulent' || x === 'seropurulent'))
    notes.push('Dịch tiết đang ghi là có mủ. Mủ là một dấu hiệu nghi nhiễm trùng. Kiểm tra lại hai câu.');
  if (notes.length) out['sym-infection'] = notes.join(' ');
  return out;
}

export interface Problem {
  criterionId: string | null;
  group: GroupCode;
  message: string;
}
/** Mục còn thiếu hoặc sai trước khi xác nhận cuối. Chuyển bước không cần đủ; chỉ lần lưu cuối kiểm. */
export function draftProblems(
  cat: CriteriaCatalog,
  draft: CriteriaDraft,
  ctx: EvalContext & { today: string; measureNow: string | null; tissueNow: number | null },
): Problem[] {
  const out: Problem[] = [];
  const qualitative =
    ctx.image?.capture?.framing?.whole === false &&
    cat.criteria.some(
      (c) => onAssessmentForm(c) && c.link?.startsWith('tissue.') && effective(c, draft, ctx).status === 'assessed',
    );
  for (const c of cat.criteria.filter(onAssessmentForm)) {
    const ef = effective(c, draft, ctx);
    if (ef.status === 'empty') {
      if (qualitative && c.link?.startsWith('tissue.')) continue;
      const unconfirmed = c.link?.startsWith('tissue.') && linkedValue(c.link, ctx.image, ctx.comp).provisional != null;
      if (c.required)
        out.push({
          criterionId: c.id,
          group: c.group,
          message: `${c.name}: ${unconfirmed ? 'vùng mô chưa xác nhận.' : 'chưa nhập.'}`,
        });
      continue;
    }
    if (ef.auto) continue;
    if (qualitative && c.link?.startsWith('tissue.') && ef.value === true) continue;
    const p = valueProblem(c, { status: ef.status, value: ef.value });
    if (p) out.push({ criterionId: c.id, group: c.group, message: `${c.name}: ${p}` });
  }
  if (qualitative) {
    const total = cat.criteria
      .filter((c) => onAssessmentForm(c) && c.link?.startsWith('tissue.'))
      .reduce((sum, c) => {
        const v = effective(c, draft, ctx).value;
        return sum + (typeof v === 'number' ? v : 0);
      }, 0);
    if (total > 100.000001)
      out.push({
        criterionId: null,
        group: 'bed',
        message: 'Tổng tỷ lệ mô vượt 100%. Kiểm tra lại các tỷ lệ đã nhập.',
      });
  }
  const symptomAssessed = cat.criteria.some(
    (c) =>
      c.active &&
      c.group === 'symptom' &&
      !effective(c, draft, ctx).auto &&
      ['assessed', 'no_sign'].includes(effective(c, draft, ctx).status),
  );
  if (symptomAssessed && !draft.symptomSource)
    out.push({ criterionId: null, group: 'symptom', message: 'Chọn nguồn thông tin triệu chứng.' });
  if (ctx.image) {
    if (
      draft.ack &&
      draft.ack.measure !== null &&
      draft.ack.measure !== ctx.measureNow &&
      !sameMeasure(draft.ack.measure, ctx.image)
    )
      out.push({ criterionId: null, group: 'size', message: 'Số đo đã thay đổi. Hãy xác nhận lại kết quả đo.' });
    if (draft.ack && draft.ack.tissue !== ctx.tissueNow && draft.ack.tissue !== null)
      out.push({
        criterionId: null,
        group: 'bed',
        message: 'Vùng mô hoặc đường viền đã thay đổi. Hãy xác nhận lại tỷ lệ mô.',
      });
  }
  return out;
}

/** Số tiêu chí đã có kết quả (không tính "Chưa nhập") của một nhóm, để hiện trên thanh tiến trình. */
export function groupProgress(
  cat: CriteriaCatalog,
  group: GroupCode,
  draft: CriteriaDraft,
  ctx: EvalContext,
): { done: number; total: number; missingRequired: number } {
  const list = cat.criteria.filter((c) => onAssessmentForm(c) && c.group === group);
  let done = 0,
    miss = 0;
  for (const c of list) {
    const s = effective(c, draft, ctx).status;
    if (s !== 'empty') done++;
    else if (c.required) miss++;
  }
  return { done, total: list.length, missingRequired: miss };
}

export function newCriteriaDraft(cat: CriteriaCatalog): CriteriaDraft {
  return { version: cat.version, step: 0, entries: {}, visibleToPatient: false };
}

// ---- Lưu nháp và lưu chính thức ----
export class CriteriaError extends Error {}
function guardWound(d: AppData, woundId: string, actor: Account | null) {
  const fail = (m: string): never => {
    throw new CriteriaError(m);
  };
  const wound = d.wounds.find((w) => w.id === woundId) ?? fail('Không tìm thấy vết thương.');
  const patient = d.patients.find((p) => p.id === wound.patientId);
  if (!canManagePatient(actor, patient)) fail('Chỉ bác sĩ phụ trách được lưu phiếu đánh giá.');
  if (patient!.archivedAt) fail('Hồ sơ đã lưu trữ, chỉ xem được.');
  if (wound.status === 'closed') fail('Vết thương đã kết thúc theo dõi. Mở lại theo dõi trước khi ghi phiếu mới.');
  return { wound, patient: patient! };
}

// Các thao tác tự lưu, chuyển bước và hoàn tất trên một màn dùng chung mã nháp.
// Một lần ghi lỗi không chặn thao tác thử lại hoặc làm mất mã đã lưu thành công.
export function createDraftWriter(initialId: string | null) {
  let id = initialId;
  let tail = Promise.resolve();
  let pending = 0;
  return {
    select(next: string | null) {
      id = next;
    },
    hasDraft: () => !!id || pending > 0,
    async drain() {
      await tail;
      return id;
    },
    write(save: (current: string | null) => Promise<string>) {
      pending++;
      const result = tail
        .then(() => save(id))
        .then((saved) => {
          id = saved;
          return saved;
        });
      tail = result.then(
        () => {
          pending--;
        },
        () => {
          pending--;
        },
      );
      return result;
    },
  };
}

/**
 * Lưu nháp phiếu 6 bước. Có draftId thì cập nhật đúng nháp đó (giữ mã, mã đánh giá cấp sẵn, phiên bản danh mục); không có thì tạo nháp mới.
 * Một bác sĩ có thể có nhiều nháp cho một vết (mỗi nháp gắn một ảnh, một lần khám). Nháp cũ theo mẫu revPWAT (trường draft) giữ nguyên.
 */
export function applySaveCriteriaDraft(
  d: AppData,
  input: {
    woundId: string;
    criteria: CriteriaDraft;
    imageId: string | null;
    visitId: string | null;
    draftId?: string | null;
  },
  ctx: { actor: Account | null; now: string; ids: { draftId: string; evaluationId: string } },
): { data: AppData; draftId: string } {
  const { wound, patient } = guardWound(d, input.woundId, ctx.actor);
  if (input.imageId && !d.images.some((i) => i.id === input.imageId && i.woundId === wound.id))
    throw new CriteriaError('Ảnh không thuộc vết thương này.');
  if (input.visitId && !(d.visits ?? []).some((v) => v.id === input.visitId && v.patientId === patient.id))
    throw new CriteriaError('Lần khám không thuộc hồ sơ này.');
  // Nguồn ảnh kiểm tra tập trung ở tầng dữ liệu (không chỉ lọc ở giao diện).
  const srcErr = input.imageId
    ? assessmentSourceProblem(d, { woundId: wound.id, imageId: input.imageId, visitId: input.visitId })
    : null;
  if (srcErr) throw new CriteriaError(srcErr);
  const list = d.evaluationDrafts ?? [];
  // Nháp xác định theo mã. Không có mã: tạo nháp mới (không ghi đè nháp của ảnh hoặc lần khám khác).
  let prev = input.draftId ? list.find((x) => x.id === input.draftId) : undefined;
  if (input.draftId && (!prev || prev.woundId !== wound.id || prev.doctorId !== ctx.actor!.id))
    throw new CriteriaError('Không tìm thấy phiếu nháp của vết này.');
  // Mỗi bộ ảnh tối đa một nháp đang tiếp tục; mở từ đường dẫn khác thì dùng lại nháp đó.
  const set = setOf(d, d.images.find((i) => i.id === input.imageId)?.captureSetId);
  if (prev && isHistoricalSource(d, prev))
    throw new CriteriaError('Ảnh của phiếu nháp đã được thay hoặc bị loại. Chỉ có thể xem lại nháp này.');
  const bound = prev?.captureSetId ?? d.images.find((i) => i.id === prev?.imageId)?.captureSetId;
  if (bound && bound !== set?.id) throw new CriteriaError('Không thể chuyển phiếu của bộ ảnh sang ảnh khác.');
  if (set) {
    const same = list.find(
      (x) =>
        x.id !== prev?.id &&
        !!x.criteria &&
        (x.captureSetId === set.id || (!!x.imageId && set.imageIds.includes(x.imageId))),
    );
    if (same && (prev || same.doctorId !== ctx.actor!.id))
      throw new CriteriaError('Bộ ảnh đã có phiếu nháp. Mở nháp hiện có để tiếp tục.');
    if (same) prev = same;
  }
  // Giữ phiên bản danh mục của nháp đã có (không đổi nghĩa khi danh mục có phiên bản mới).
  const criteria: CriteriaDraft = {
    ...input.criteria,
    version: prev?.criteria?.version ?? input.criteria.version,
    // Chia sẻ phiếu chưa triển khai. Không kế thừa quyền từ nháp cũ.
    visibleToPatient: false,
  };
  if (!catalogAt(d, criteria.version)) throw new CriteriaError('Không tìm thấy phiên bản danh mục của phiếu.');
  const rec: EvaluationDraftRecord = prev
    ? { ...prev, criteria, updatedAt: ctx.now }
    : {
        id: ctx.ids.draftId,
        evaluationId: ctx.ids.evaluationId,
        woundId: wound.id,
        patientId: patient.id,
        doctorId: ctx.actor!.id,
        createdAt: ctx.now,
        updatedAt: ctx.now,
        draft: {},
        prefill: null,
        catalogVersion: `tieu-chi-v${criteria.version}`,
        criteria,
      };
  if (input.imageId) rec.imageId = input.imageId;
  else delete rec.imageId;
  // Lần khám đi theo ảnh đang đánh giá: không giữ lần khám cũ khi đổi sang ảnh không thuộc lần khám đó.
  if (input.visitId) rec.visitId = input.visitId;
  else delete rec.visitId;
  if (set) {
    rec.captureSetId = set.id;
    if (set.visitId) rec.visitId = set.visitId;
    else delete rec.visitId;
    // Bộ đã có phiếu chính thức: nháp là chỉnh sửa phiếu đó (cùng mã phiếu), không phải phiếu độc lập.
    const active = set.assessmentId ? d.evaluations.find((e) => e.id === set.assessmentId) : undefined;
    if (active && rec.revisionOf?.evaluationId !== active.id) {
      rec.revisionOf = { evaluationId: active.id, revision: active.revision ?? 1 };
      rec.evaluationId = active.id;
    }
  }
  return {
    data: { ...d, evaluationDrafts: prev ? list.map((x) => (x.id === prev.id ? rec : x)) : [...list, rec] },
    draftId: rec.id,
  };
}

/**
 * Xác nhận và lưu: kiểm lại mọi mục (không tin giao diện), dựng kết quả từng tiêu chí với giá trị liên kết đọc lại từ ảnh hiện tại,
 * tạo đúng một phiếu với mã cấp sẵn, xóa nháp trong cùng lần ghi. Đã có phiếu cùng mã: chỉ xóa nháp còn sót (chống lưu trùng).
 * Không sửa ảnh, đường bao, vùng mô hay dữ liệu xuất huấn luyện.
 */
export function applyFinalizeCriteria(
  d: AppData,
  draftId: string,
  ctx: { actor: Account | null; now: string; today: string },
): { data: AppData; evaluationId: string; duplicate: boolean } {
  const fail = (m: string): never => {
    throw new CriteriaError(m);
  };
  const rec = (d.evaluationDrafts ?? []).find((x) => x.id === draftId) ?? fail('Không tìm thấy phiếu nháp.');
  if (!ctx.actor || rec.doctorId !== ctx.actor.id) fail('Chỉ bác sĩ tạo nháp được xác nhận phiếu.');
  const rest = (d.evaluationDrafts ?? []).filter((x) => x.id !== draftId);
  // Chống lưu trùng: phiếu mới đã có cùng mã, hoặc bản chỉnh sửa đã được lưu (phiên bản hiện tại khác phiên bản lúc mở nháp).
  const cur = d.evaluations.find((e) => e.id === rec.evaluationId);
  if (cur && (!rec.revisionOf || (cur.revision ?? 1) !== rec.revisionOf.revision))
    return { data: { ...d, evaluationDrafts: rest }, evaluationId: rec.evaluationId, duplicate: true };
  const { wound } = guardWound(d, rec.woundId, ctx.actor);
  const draft = rec.criteria ?? fail('Nháp không phải phiếu 6 bước.');
  const cat = catalogAt(d, draft.version) ?? fail('Không tìm thấy phiên bản danh mục của phiếu.');
  const image = rec.imageId ? d.images.find((i) => i.id === rec.imageId) : undefined;
  if (rec.imageId && image?.woundId !== wound.id) fail('Ảnh không thuộc vết thương này.');
  // Nháp tạo trước khi đổi ảnh đại diện bị phát hiện ở đây; phải cập nhật nguồn ảnh trước khi hoàn tất.
  const srcErr = rec.imageId
    ? assessmentSourceProblem(d, { woundId: wound.id, imageId: rec.imageId, visitId: rec.visitId })
    : null;
  if (srcErr) fail(srcErr);
  // Kiểm lại khi hoàn tất, kể cả nháp tạo bởi phiên bản cũ.
  const source = setOf(d, image?.captureSetId);
  const original = cur?.criteria?.captureSetId ?? d.images.find((i) => i.id === cur?.imageId)?.captureSetId;
  if ((rec.captureSetId && rec.captureSetId !== source?.id) || (original && original !== source?.id))
    fail('Ảnh đại diện không khớp bộ ảnh của phiếu. Mở lại bộ ảnh để tiếp tục.');
  if (source && rec.visitId !== source.visitId) fail('Lần khám của phiếu không khớp bộ ảnh.');
  const hasPrevious = !!previousOf(d, wound.id, image, ctx.now, rec.visitId).evaluation;
  const comp = compositionOf(image);
  const ectx = {
    image,
    hasPrevious,
    comp,
    today: ctx.today,
    measureNow: measureVersionOf(image),
    tissueNow: tissueVersionOf(image),
  };
  const problems = draftProblems(cat, draft, ectx);
  if (problems.length) fail(problems.map((p) => p.message).join(' '));
  const mv = measureVersionOf(image),
    tv = tissueVersionOf(image);
  const by = ctx.actor!.id;
  const results: CriterionResult[] = reviewValues(cat, draft, ectx).map((r) => {
    const c = cat.criteria.find((x) => x.id === r.criterionId)!;
    return {
      ...(draft.entries[c.id]?.reusedFrom && (r.status === 'assessed' || r.status === 'no_sign')
        ? { reusedFrom: draft.entries[c.id].reusedFrom }
        : {}),
      ...r,
      catalogVersion: cat.version,
      confirmedBy: by,
      confirmedAt: ctx.now,
      imageId: image?.id ?? null,
      measureVersion: c.link?.startsWith('measure.') ? mv : null,
      tissueVersion: c.link?.startsWith('tissue.') ? tv : null,
    };
  });
  const progress = results.find((r) => r.criterionId === 'course-progress');
  const pv =
    typeof progress?.value === 'string' && progress.value in PROGRESS_TO_TREND
      ? (progress.value as keyof typeof PROGRESS_TO_TREND)
      : 'insufficient';
  const area = confirmedArea(image).value;
  const criteria: CriteriaAssessment = {
    kind: 'criteria',
    catalogVersion: cat.version,
    results,
    imageId: image?.id ?? null,
    measureVersion: mv,
    tissueVersion: tv,
    ...(image && area !== null ? { areaMethod: methodOfArea(image) } : {}),
    tissueCoverage: comp ? comp.coverage : null,
    symptomSource: draft.symptomSource ?? null,
    visibleToPatient: false,
    confirmedBy: by,
    confirmedAt: ctx.now,
    ...(draft.usage ? { usage: draft.usage } : {}),
    ...(image?.captureSetId ? { captureSetId: image.captureSetId } : {}),
  };
  const ev: Evaluation = {
    id: rec.evaluationId,
    woundId: wound.id,
    patientId: wound.patientId,
    ...(image ? { imageId: image.id } : {}),
    date: ctx.today,
    evaluatedAt: ctx.now,
    capturedAt: image?.capture?.capturedAt ?? image?.capturedAt ?? null,
    doctorId: by,
    areaCm2: area,
    characteristics: '',
    symptoms: '',
    instructions: '',
    symptomSource: draft.symptomSource
      ? SYMPTOM_SOURCES.find((s) => s.code === draft.symptomSource)!.label
      : 'Không ghi',
    // Ánh xạ một chiều để màn cũ (danh sách, bệnh nhân) đọc được; không suy mức độ.
    trend: PROGRESS_TO_TREND[pv],
    visibleToPatient: false,
    criteria,
    snapshot: snapshotOf(wound, image),
  };
  if (image?.visitId) ev.visitId = image.visitId;
  else if (rec.visitId) ev.visitId = rec.visitId;
  // Bộ ảnh có tối đa một phiếu chính thức đang hiệu lực. Đã có thì bản này là phiên bản mới của
  // phiếu đó (giữ mã, ngày khám, người tạo); bản trước vào lịch sử. Lưu phiếu và gắn bộ ảnh trong cùng một lần ghi.
  const set = setOf(d, image?.captureSetId);
  const active = set?.assessmentId
    ? d.evaluations.find((e) => e.id === set.assessmentId)
    : rec.revisionOf
      ? cur
      : undefined;
  let evaluations: Evaluation[];
  let revisions = d.evaluationRevisions ?? [];
  if (active) {
    const r0 = active.revision ?? 1;
    const old: EvaluationRevision = {
      ...active,
      revisionId: `${active.id}@${r0}`,
      supersededAt: ctx.now,
      supersededBy: by,
    };
    // Thống kê sử dụng giữ của lần hoàn thành đầu tiên: sửa phiếu không làm đổi thời gian hoàn thành, không đếm lại tiêu chí đã hiện.
    if (active.criteria?.usage && ev.criteria) ev.criteria = { ...ev.criteria, usage: active.criteria.usage };
    const next: Evaluation = {
      ...ev,
      id: active.id,
      date: active.date,
      doctorId: active.doctorId,
      revision: r0 + 1,
      previousRevisionId: old.revisionId,
      createdAt: active.createdAt ?? active.evaluatedAt ?? active.date,
      updatedAt: ctx.now,
      updatedBy: by,
      // Sửa phiếu không tự thu lại lời dặn đã công bố ở thẻ "Cho bệnh nhân xem". Ảnh đại diện mới vẫn phải duyệt riêng.
      instructions: active.instructions,
      visibleToPatient: active.visibleToPatient,
      criteria: { ...ev.criteria!, visibleToPatient: active.visibleToPatient },
    };
    evaluations = d.evaluations.map((e) => (e.id === active.id ? next : e));
    revisions = [...revisions, old];
    ev.id = active.id;
  } else {
    evaluations = [...d.evaluations, { ...ev, revision: 1, createdAt: ctx.now, updatedAt: ctx.now, updatedBy: by }];
  }
  let data: AppData = {
    ...d,
    evaluations,
    evaluationDrafts: rest,
    ...(revisions.length ? { evaluationRevisions: revisions } : {}),
  };
  if (set) {
    data = {
      ...data,
      captureSets: (data.captureSets ?? []).map((s) =>
        s.id === set.id ? { ...s, assessmentId: ev.id, updatedAt: ctx.now } : s,
      ),
    };
    data = applyRefreshReconfirm(data, set.id, ctx.now);
  }
  return { data, evaluationId: ev.id, duplicate: false };
}

/**
 * Mở phiếu chính thức để chỉnh sửa. Mục bác sĩ nhập (không liên kết ảnh) chép lại vào nháp;
 * giá trị liên kết (số đo, tỷ lệ mô) luôn đọc lại từ ảnh đại diện hiện hành. Dấu đã xem số đo, vùng mô giữ phiên bản lúc lưu:
 * ảnh đổi thì phiếu yêu cầu xác nhận lại.
 */
export function draftFromAssessment(a: CriteriaAssessment, cat?: CriteriaCatalog): CriteriaDraft {
  const entries: Record<string, DraftEntry> = {};
  for (const r of a.results) {
    if (r.status === 'empty') continue;
    const c = cat?.criteria.find((x) => x.id === r.criterionId);
    // Giá trị lấy từ số đo, vùng mô của ảnh được tính lại theo ảnh nguồn hiện tại. Ở tiêu chí liên kết, mục bác sĩ tự ghi
    // (ví dụ "Không thấy" mô hoại tử, "Không đánh giá được") vẫn giữ để lưu được phiên bản mới mà không phải nhập lại.
    if (r.source === 'measure_confirmed' || r.source === 'tissue_label' || r.source === 'geometry') continue;
    if (
      c?.kind === 'linked' &&
      r.source !== 'manual' &&
      r.status !== 'unable' &&
      r.status !== 'not_measured' &&
      !(c.link?.startsWith('tissue.') && (r.source === 'region_estimate' || r.source === 'estimate'))
    )
      continue;
    entries[r.criterionId] = {
      ...(r.reusedFrom ? { reusedFrom: r.reusedFrom } : {}),
      status: r.status,
      value: r.value,
      ...(r.source && r.source !== 'patient' ? { source: r.source } : {}),
    };
  }
  return {
    version: a.catalogVersion,
    step: 0,
    entries,
    ack: { measure: a.measureVersion, tissue: a.tissueVersion },
    ...(a.symptomSource ? { symptomSource: a.symptomSource } : {}),
    visibleToPatient: false,
  };
}

/** Các phiên bản của một phiếu (cũ trước), gồm bản đang hiệu lực ở cuối. */
export function revisionsOf(
  d: Pick<AppData, 'evaluations' | 'evaluationRevisions'>,
  evaluationId: string,
): Evaluation[] {
  const cur = d.evaluations.find((e) => e.id === evaluationId);
  const old = (d.evaluationRevisions ?? [])
    .filter((e) => e.id === evaluationId)
    .sort((a, b) => (a.revision ?? 1) - (b.revision ?? 1));
  return cur ? [...old, cur] : old;
}

// ---- Nháp và mốc lần trước ----
/** Các nháp phiếu 6 bước của một bác sĩ cho một vết, mới nhất trước. */
export function criteriaDraftsOf(
  d: Pick<AppData, 'evaluationDrafts'>,
  woundId: string,
  doctorId: string | undefined,
): EvaluationDraftRecord[] {
  return (d.evaluationDrafts ?? [])
    .filter((x) => x.woundId === woundId && x.doctorId === doctorId && !!x.criteria)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

type Visits = { id: string; code: string; startedAt: string }[];
/** Thời điểm của ảnh (chụp, hoặc giờ lần khám, hoặc ngày); null khi không biết. */
export function imageAt(im: WoundImage | undefined, visits: Visits): string | null {
  if (!im) return null;
  const w = imageWhen(im as never, visits);
  return w.iso ?? (w.date ? `${w.date}T12:00:00.000Z` : null);
}
const evaluationAt = (e: Evaluation) => e.capturedAt ?? e.evaluatedAt ?? `${e.date}T12:00:00.000Z`;

export interface PreviousBaseline {
  /** Phiếu đã xác nhận gần nhất TRƯỚC mốc ảnh đang đánh giá (khác ảnh, khác lần khám). */
  evaluation: Evaluation | undefined;
  /** Ảnh và diện tích lần trước, cùng một nguồn: chỉ dùng ảnh độc lập khi chưa có phiếu trước. */
  image: WoundImage | undefined;
  method?: string;
  area: number | null;
  at: string | null;
}
/**
 * Mốc "lần trước" cho phiếu đang đánh giá ảnh `image` (ảnh mới hay ảnh lịch sử).
 * Chỉ lấy dữ liệu cùng vết, có thời điểm TRƯỚC ảnh đang đánh giá; bỏ cùng ảnh và ảnh khác trong cùng lần khám; không dùng kết quả mới hơn.
 * Không có ảnh: mốc là thời điểm hiện tại.
 */
export function previousOf(
  d: Pick<AppData, 'evaluations' | 'images' | 'visits' | 'captureSets'> & Partial<Pick<AppData, 'wounds'>>,
  woundId: string,
  image: WoundImage | undefined,
  now: string,
  visitId?: string | null,
): PreviousBaseline {
  const visits = (d.visits ?? []) as Visits;
  const patient = image?.patientId ?? d.wounds?.find((w) => w.id === woundId)?.patientId;
  const visit = image?.visitId ?? visitId;
  const otherVisit = (vid?: string) => !visit || !vid || vid !== visit;
  const bySet = new Map<string, string>();
  const images = new Map<string, WoundImage>();
  for (const i of d.images) {
    if (
      i.woundId !== woundId ||
      (patient && i.patientId !== patient) ||
      i.replacedBy ||
      i.status === 'excluded' ||
      setOf(d, i.captureSetId)?.status === 'replaced'
    )
      continue;
    if (i.captureSetId) {
      const at = imageAt(i, visits);
      if (at && at < (bySet.get(i.captureSetId) ?? 'Z')) bySet.set(i.captureSetId, at);
    }
    if (i.setRole !== 'supporting') images.set(i.id, i);
  }
  const atImage = (i: WoundImage) => (i.captureSetId && bySet.get(i.captureSetId)) || imageAt(i, visits);
  const anchor = image ? (atImage(image) ?? now) : now;
  const other = (im: WoundImage) =>
    im.id !== image?.id && otherVisit(im.visitId) && (!image?.captureSetId || im.captureSetId !== image.captureSetId);
  // Chọn một phiếu trước, rồi lấy ảnh, số đo và phương pháp của chính phiếu đó.
  const candidates = d.evaluations
    .flatMap((e) => {
      if (e.woundId !== woundId || (patient && e.patientId && e.patientId !== patient) || !otherVisit(e.visitId))
        return [];
      const id = e.imageId ?? e.criteria?.imageId;
      const im = id ? images.get(id) : undefined;
      const setId = e.criteria?.captureSetId ?? im?.captureSetId;
      const set = setOf(d, setId);
      if (
        (setId && setId === image?.captureSetId) ||
        set?.status === 'replaced' ||
        set?.needsReconfirm ||
        (set?.assessmentId && set.assessmentId !== e.id)
      )
        return [];
      if (id && !im && d.images.some((i) => i.id === id)) return [];
      if (
        im &&
        (!other(im) ||
          (e.visitId && im.visitId && e.visitId !== im.visitId) ||
          (setId && im.captureSetId !== setId) ||
          (set && set.representativeImageId !== im.id))
      )
        return [];
      const at = (im && atImage(im)) ?? evaluationAt(e);
      return at < anchor ? [{ evaluation: e, image: im, at }] : [];
    })
    .sort(
      (a, b) =>
        b.at.localeCompare(a.at) || (b.evaluation.evaluatedAt ?? '').localeCompare(a.evaluation.evaluatedAt ?? ''),
    );
  const latest = candidates[0];
  if (latest) {
    const { evaluation: e, image: im } = latest;
    const measured = confirmedArea(im).value;
    // null là chưa đo. Chỉ phục hồi trường bị thiếu trong phiếu cũ.
    const unchanged = !e.criteria?.measureVersion || sameMeasure(e.criteria.measureVersion, im);
    const area = e.areaCm2 === undefined ? (unchanged ? measured : null) : e.areaCm2;
    const method =
      e.criteria?.areaMethod?.trim() ||
      (e.snapshot?.referenceAreaCm2 === area ? e.snapshot?.referenceMethod?.trim() : undefined) ||
      (im && area === measured && unchanged ? methodOfArea(im) : undefined);
    return { ...latest, area, method };
  }
  const older = [...images.values()]
    .filter((i) => {
      const set = setOf(d, i.captureSetId);
      return (
        other(i) &&
        !set?.needsReconfirm &&
        (!set || set.representativeImageId === i.id) &&
        confirmedArea(i).value !== null
      );
    })
    .map((i) => ({ i, at: atImage(i) }))
    .filter((x) => x.at && x.at < anchor)
    .sort((a, b) => b.at!.localeCompare(a.at!))[0];
  return {
    evaluation: undefined,
    image: older?.i,
    area: confirmedArea(older?.i).value,
    method: older ? methodOfArea(older.i) : undefined,
    at: older?.at ?? null,
  };
}

export function courseComparison(prev: PreviousBaseline, image: WoundImage | undefined, at: string | null) {
  const current = confirmedArea(image).value;
  const method = image && current !== null ? methodOfArea(image) : undefined;
  const base = prev.area;
  const valid =
    !!prev.image &&
    !!image &&
    !!at &&
    !!prev.at &&
    prev.at < at &&
    image.capture?.sourceDateKnown !== false &&
    prev.image.capture?.sourceDateKnown !== false &&
    base !== null &&
    Number.isFinite(base) &&
    base > 0 &&
    current !== null &&
    Number.isFinite(current) &&
    current >= 0;
  const warning = valid ? methodWarning(prev.method, method) : null;
  const percent = valid && !warning ? ((current - base) / base) * 100 : null;
  return { current, method, warning, percent };
}

/** Thay đổi diện tích so với lần trước: chỉ khi hai diện tích hợp lệ, diện tích trước lớn hơn 0 và biết hai thời điểm. */
export function areaChange(prev: PreviousBaseline, now: number | null, nowAt: string | null) {
  return prev.at && nowAt ? compareArea(now, prev.area) : compareArea(null, null);
}

// ---- Đọc phiếu đã lưu ----
/** Chữ hiển thị một giá trị. Tiêu chí lấy theo đúng phiên bản của phiếu. */
export function resultText(
  r: Pick<CriterionResult, 'status' | 'value' | 'unit'>,
  c: CatalogCriterion | undefined,
): string {
  if (r.status === 'unable' && c?.id === 'size-area') return 'Không thể đo';
  if (r.status !== 'assessed' && r.status !== 'no_sign') return STATUS_LABEL[r.status];
  const v = r.value;
  if (v === null) return STATUS_LABEL[r.status];
  if (typeof v === 'boolean')
    return v ? (c?.link?.startsWith('tissue.') ? 'Có · chưa ước lượng tỷ lệ' : 'Có') : 'Không';
  if (Array.isArray(v)) return v.map((x) => c?.options?.find((o) => o.code === x)?.label ?? x).join(', ');
  if (typeof v === 'string') return c?.options?.find((o) => o.code === v)?.label ?? v;
  if (inMm(c?.id) && r.unit === 'cm') return `${String(cmToMm(v)).replace('.', ',')} mm`;
  const n = String(v).replace('.', ',');
  if (c?.id === 'size-undermining-clock') return `${n} giờ`;
  if (c?.kind === 'scale') return `${n}/${c.max ?? 10}`;
  return r.unit ? (r.unit === '%' ? `${n}%` : `${n} ${r.unit}`) : n;
}
// So theo mã, bỏ qua thứ tự các lựa chọn. Không suy diễn thay đổi từ câu còn trống.
export function compareCriterion(
  c: CatalogCriterion,
  current: Pick<Effective, 'status' | 'value' | 'unit' | 'source'> & { auto?: Effective['auto'] },
  prior: CriterionResult | undefined,
  version: number,
) {
  if (
    !prior ||
    prior.criterionId !== c.id ||
    prior.catalogVersion !== version ||
    current.auto === 'condition' ||
    current.auto === 'first' ||
    current.unit !== prior.unit
  )
    return null;
  if (c.link?.startsWith('tissue.') && current.source !== prior.source) return null;
  const answered = (r: Pick<Effective, 'status' | 'value'>) =>
    r.status === 'no_sign' || (r.status === 'assessed' && r.value !== null);
  if (!answered(prior) || !answered(current)) return null;
  const normalize = (v: CriterionValue) => (Array.isArray(v) ? JSON.stringify([...v].sort()) : v);
  return current.status === prior.status && normalize(current.value) === normalize(prior.value) ? 'same' : 'changed';
}

/** Các mục khác nhau giữa hai phiếu đã lưu. null khi hai phiếu không cùng phiên bản tiêu chí nên không so được. Diện tích đã có dòng riêng; nhận định diễn biến chỉ đọc trong phiếu. */
export function changedResults(
  cat: { criteria: CatalogCriterion[] } | undefined,
  current: CriteriaAssessment,
  prior: CriteriaAssessment | undefined,
): { id: string; label: string; before: string; after: string }[] | null {
  if (!cat || !prior || prior.catalogVersion !== current.catalogVersion) return null;
  return current.results.flatMap((r) => {
    const c = cat.criteria.find((x) => x.id === r.criterionId);
    const old = prior.results.find((x) => x.criterionId === r.criterionId);
    if (
      !c ||
      c.id === 'size-area' ||
      c.id === 'course-progress' ||
      compareCriterion(c, r, old, current.catalogVersion) !== 'changed'
    )
      return [];
    const before = resultText(old!, c),
      after = resultText(r, c);
    // "Không" ghi bằng hai trạng thái khác nhau vẫn đọc như nhau thì không phải thay đổi.
    return before === after ? [] : [{ id: c.id, label: r.name || c.name, before, after }];
  });
}

const reusable = new Set([
  'size-edge',
  'size-undermining',
  'size-depth-class',
  'exu-amount',
  'exu-type',
  'peri-skin',
  'bed-necrotic-type',
  'bed-gran-quality',
]);
/** Chỉ gọi khi bác sĩ xác nhận từng mô tả. Không kế thừa phép đo, triệu chứng hay kết luận. */
export function reuseDescription(
  c: CatalogCriterion,
  prior: CriterionResult,
  version: number,
  evaluationId: string,
): DraftEntry | null {
  if (
    !evaluationId ||
    !reusable.has(c.id) ||
    c.id !== prior.criterionId ||
    !c.active ||
    c.link ||
    prior.catalogVersion !== version ||
    prior.source !== 'manual' ||
    !['single', 'multi'].includes(c.kind) ||
    !['assessed', 'no_sign'].includes(prior.status) ||
    valueProblem(c, prior)
  )
    return null;
  const codes = Array.isArray(prior.value) ? prior.value : [prior.value];
  if (codes.some((code) => !activeOptions(c).some((o) => o.code === code))) return null;
  const entry = entryFor(c, Array.isArray(prior.value) ? [...prior.value] : prior.value);
  return entry.status === prior.status ? { ...entry, reusedFrom: evaluationId } : null;
}

type ReportValue = Pick<CriterionResult, 'criterionId' | 'name' | 'status' | 'value' | 'unit' | 'source'>;
export interface ReportData {
  areaMethod?: string;
  tissueCoverage?: number | null;
  catalogVersion: number;
  results: ReportValue[];
}

/** Dùng chung phép tính trước và khi lưu. Bản xem lại chưa có thông tin xác nhận. */
export function reviewValues(cat: CriteriaCatalog, draft: CriteriaDraft, ctx: EvalContext): ReportValue[] {
  const patientSrc = draft.symptomSource === 'patient_app' || draft.symptomSource === 'caregiver';
  const measured = (c: CatalogCriterion) => !!c.derived && !!c.link && linkedValue(c.link, ctx.image).value !== null;
  return cat.criteria
    .filter((c) => onAssessmentForm(c) || measured(c))
    .map((c) => {
      const ef = effective(c, draft, ctx);
      return {
        criterionId: c.id,
        name: c.name,
        status: ef.status,
        unit: ef.unit,
        value: ef.status === 'assessed' || ef.status === 'no_sign' ? ef.value : null,
        source: c.group === 'symptom' && patientSrc && ef.source === 'manual' ? 'patient' : ef.source,
      };
    });
}

/** Kết quả nhóm theo 6 nhóm, theo đúng phiên bản danh mục của phiếu. */
export function savedGroups(d: Pick<AppData, 'criteriaCatalogs'>, a: ReportData) {
  const cat = catalogAt(d, a.catalogVersion);
  return CRITERIA_GROUPS.map((g) => ({
    group: g,
    rows: a.results
      .map((r) => ({ r, c: cat?.criteria.find((x) => x.id === r.criterionId) }))
      .filter((x) => (x.c?.group ?? null) === g.code),
  }));
}
/** Một dòng tóm tắt cho danh sách: "Danh mục chung v1 · 22/25 tiêu chí có kết quả". */
export function criteriaSummary(a: CriteriaAssessment, label?: string): string {
  const n = a.results.filter((r) => r.status !== 'empty').length;
  // Phiên bản có tên hiển thị (V1.0) thì ghi tên; phiếu gắn bộ ảnh của lần khám thì ghi "theo bộ ảnh".
  return `${label ? `Bộ tiêu chí ${label}` : `Danh mục chung (phiên bản ${a.catalogVersion})`} · ${n}/${a.results.length} tiêu chí có kết quả${a.captureSetId ? ' · theo bộ ảnh' : ''}`;
}
export { activeOptions, currentCatalog };
