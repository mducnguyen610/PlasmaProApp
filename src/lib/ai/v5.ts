import type { RecognitionResult } from './result';
// @ts-ignore TS5097: chạy kiểm thử trực tiếp bằng Node
import { traceMask } from '../capture/seedContour.ts';
// @ts-ignore TS5097
import { pointInPolygon, type Point } from '../captureSteps.ts';
// @ts-ignore TS5097
import { polygonArea, selfIntersects } from '../tissueRegions.ts';

export const V5_ID = 'plasma_seg_v5';
export const V5_VERSION = '5-2d5674ae-512-p50-min002';
// Áp dụng cùng ngưỡng cho vùng pixel và đa giác sau khi rút gọn.
const MIN_AREA_FRACTION = 0.0002; // 0,02% ảnh sau khi bỏ đệm.
const empty = (): RecognitionResult => ({
  modelId: V5_ID, modelVersion: V5_VERSION, found: false, box: null, hull: [], center: null,
  areaFraction: null, areaCm2: null, contrast: null, confidence: null,
});

/** Tách các vùng liên thông 4 hướng. Không gộp nhiều vết vào cùng đường bao. */
export function fromV5(encoded: string): RecognitionResult {
  const parts = encoded.split(':');
  const w = Number(parts[0]), h = Number(parts[1]), n = w * h;
  if (parts.length !== 3 || !Number.isInteger(w) || !Number.isInteger(h) ||
      Math.min(w, h) <= 0 || Math.max(w, h) !== 512 || parts[2].length > 43700)
    throw new Error('Sai kích thước mặt nạ V5.');
  const bytes = atob(parts[2]);
  if (bytes.length !== Math.ceil(n / 8)) throw new Error('Thiếu dữ liệu mặt nạ V5.');
  const remaining = new Uint8Array(n), queue = new Int32Array(n), mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) remaining[i] = (bytes.charCodeAt(i >> 3) >> (i & 7)) & 1;
  const regions: RecognitionResult[] = [];
  for (let start = 0; start < n; start++) {
    if (!remaining[start]) continue;
    queue[0] = start;
    remaining[start] = 0;
    let count = 1, clipped = false;
    for (let j = 0; j < count; j++) {
      const i = queue[j], x = i % w;
      if (!x || x === w - 1 || i < w || i >= n - w) clipped = true;
      for (const k of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (remaining[k]) {
          remaining[k] = 0;
          queue[count++] = k;
        }
      }
    }
    // Vùng chạm mép cần xem lại thủ công.
    if (clipped || count < MIN_AREA_FRACTION * n || count >= 0.68 * n) continue;
    for (let i = 0; i < count; i++) mask[queue[i]] = 1;
    const hull = traceMask(mask, w, h);
    for (let i = 0; i < count; i++) mask[queue[i]] = 0;
    if (hull.length < 3 || selfIntersects(hull)) continue;
    const areaFraction = polygonArea(hull);
    if (areaFraction < MIN_AREA_FRACTION || areaFraction >= 0.68) continue;
    const xs = hull.map(p => p[0]), ys = hull.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    const width = Math.max(...xs) - x, height = Math.max(...ys) - y;
    regions.push({ ...empty(), found: true, hull, areaFraction, box: { x, y, width, height },
      center: { x: x + width / 2, y: y + height / 2 } });
  }
  regions.sort((a, b) => (b.areaFraction ?? 0) - (a.areaFraction ?? 0));
  return regions.length ? { ...regions[0], alternatives: regions.slice(1) } : empty();
}

export function forTarget(result: RecognitionResult | null, target: Point | null): RecognitionResult | null {
  if (!target || result?.modelId !== V5_ID || !result.found) return result;
  const matches = [result, ...(result.alternatives ?? [])].filter(r => pointInPolygon(target, r.hull));
  return matches.length === 1 ? matches[0] : null;
}

/** Kết quả rỗng hợp lệ vẫn thuộc V5. Chỉ dùng bộ dò màu khi thiếu mô-đun hoặc lỗi kỹ thuật. */
export async function recognizeV5(segment: () => Promise<string>, fallback: () => Promise<RecognitionResult>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('V5 timeout')), 12000);
    });
    return fromV5(await Promise.race([segment(), deadline]));
  } catch {
    return fallback();
  } finally {
    clearTimeout(timer);
  }
}
