// Chọn viền gợi ý khi bác sĩ đã chỉ vết bằng một lần chạm.
import type { RecognitionResult } from './result';
import { pointInPolygon, type Point } from '../capture/captureSteps.ts';
import { polygonArea } from '../measure/tissueRegions.ts';
import { V5_ID } from './v5.ts';

export const TAP_ID = 'tap_lab_v1';

/**
 * base: kết quả nhận diện cả ảnh. poly: viền tìm được quanh điểm chạm.
 * Mạng V5 chính xác hơn nên được ưu tiên khi vùng của nó chứa điểm chạm, trừ khi chỉ bắt được một đốm nhỏ trong vết.
 * Máy không có V5: không tìm được bờ quanh điểm chạm thì dùng vùng của bộ dò màu nếu vùng đó chứa điểm chạm.
 * Phiên bản ghi rõ nguồn này. Khi bác sĩ chưa chạm, viền của bộ dò màu vẫn chỉ để ngắm.
 * Trả null khi không có vùng nào chứa điểm chạm.
 */
export function chooseAtTap(
  base: RecognitionResult | null,
  poly: Point[] | null,
  target: Point,
): RecognitionResult | null {
  const area = poly ? polygonArea(poly) : 0;
  const hit =
    base?.modelId === V5_ID
      ? [base, ...(base.alternatives ?? [])].find((r) => r.found && pointInPolygon(target, r.hull))
      : null;
  if (hit && (hit.areaFraction ?? 0) >= 0.5 * area) return { ...hit, alternatives: undefined };
  if (!poly)
    return base?.found && base.modelId !== V5_ID && pointInPolygon(target, base.hull)
      ? { ...base, alternatives: undefined, modelId: TAP_ID, modelVersion: `1+${base.modelId}` }
      : null;
  const xs = poly.map((p) => p[0]),
    ys = poly.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    width = Math.max(...xs) - x,
    height = Math.max(...ys) - y;
  return {
    found: true,
    hull: poly,
    box: { x, y, width, height },
    center: { x: x + width / 2, y: y + height / 2 },
    areaFraction: area,
    areaCm2: null,
    contrast: null,
    confidence: null,
    modelId: TAP_ID,
    modelVersion: '1',
  };
}

/** Đã chỉ vết nhưng không có viền nào ở đó: không gợi ý viền của vùng khác. */
export const nothingAtTap = (base: RecognitionResult | null): RecognitionResult => ({
  found: false,
  box: null,
  hull: [],
  center: null,
  areaFraction: null,
  areaCm2: null,
  contrast: null,
  confidence: null,
  modelId: base?.modelId ?? TAP_ID,
  modelVersion: base?.modelVersion ?? '1',
});
