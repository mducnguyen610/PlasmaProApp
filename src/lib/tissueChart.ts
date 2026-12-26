/**
 * 26/12/2026: các lát của biểu đồ tròn tỷ lệ mô. Hàm thuần, chạy được bằng node.
 * Phần chưa khoanh là một lát riêng, không quy các loại đã khoanh thành 100%.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import type { CriterionResult, TissueComposition } from './criteriaAssessment.ts';
// @ts-ignore TS5097
import { REGION_CHOICES, TISSUE_COLOR, TISSUE_LABEL, type RegionTissue } from './tissueRegions.ts';

export type TissueSlice = { code: RegionTissue | 'rest'; label: string; color: string; pct: number };
const REST_COLOR = '#D5DCE4';
const round1 = (x: number) => Math.round(x * 10) / 10;

function build(pct: Partial<Record<RegionTissue, number | null>>, coverage: number): TissueSlice[] | null {
  const slices: TissueSlice[] = REGION_CHOICES.flatMap(({ code }) => (pct[code] ?? 0) > 0 ? [{ code, label: TISSUE_LABEL[code], color: TISSUE_COLOR[code], pct: pct[code]! }] : []);
  const sum = slices.reduce((t, s) => t + s.pct, 0);
  // Cộng quá 100% là các vùng chồng nhau: không vẽ, vì biểu đồ tròn sẽ sai.
  if (!slices.length || sum > 100.5) return null;
  const rest = round1(100 - Math.max(coverage, sum));
  return rest >= 0.5 ? [...slices, { code: 'rest', label: 'Chưa phân loại', color: REST_COLOR, pct: rest }] : slices;
}

/** Từ vùng mô đang vẽ trên ảnh. Vùng chồng nhau hoặc nằm ngoài bờ vết thì không vẽ, giống quy tắc ghi tỷ lệ của phiếu. */
export function slicesOfComposition(comp: TissueComposition | null | undefined): TissueSlice[] | null {
  return !comp || comp.overlap > 0 || comp.outside > 0 ? null : build(comp.pct, comp.coverage);
}

const SAVED: Record<string, RegionTissue> = { 'bed-gran-pct': 'granulation', 'bed-epi-pct': 'epithelial', 'bed-slough-pct': 'slough', 'bed-necrotic-pct': 'necrotic' };

/** Từ số đã ghi trong phiếu. Không đọc ảnh, vì vùng mô có thể đã sửa sau khi lưu phiếu. */
export function slicesOfSaved(results: readonly Pick<CriterionResult, 'criterionId' | 'status' | 'value'>[], coverage: number | null | undefined): TissueSlice[] | null {
  const pct: Partial<Record<RegionTissue, number>> = {};
  for (const r of results) if (SAVED[r.criterionId] && r.status === 'assessed' && typeof r.value === 'number') pct[SAVED[r.criterionId]] = r.value;
  const sum = Object.values(pct).reduce((t, x) => t + x, 0);
  // Phiếu không có câu riêng cho mô không xác định; phần đã khoanh còn lại chính là loại này.
  const unknown = coverage == null ? 0 : round1(coverage - sum);
  return build(unknown >= 0.5 ? { ...pct, tissue_unknown: unknown } : pct, coverage ?? sum);
}

export const pctLabel = (pct: number) => pct < 1 ? '< 1%' : `${Math.round(pct)}%`;
