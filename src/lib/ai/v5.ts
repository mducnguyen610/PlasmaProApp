import type { RecognitionResult } from './result';
import { traceMask } from '../capture/seedContour.ts';
import { pointInPolygon, type Point } from '../capture/captureSteps.ts';
import { polygonArea, selfIntersects } from '../measure/tissueRegions.ts';

export const V5_ID = 'plasma_seg_v5';
export const V5_VERSION = '5-2d5674ae-512-p50-min002-s2';
// Áp dụng cùng ngưỡng cho vùng pixel và đa giác sau khi rút gọn.
const MIN_AREA_FRACTION = 0.0002; // 0,02% ảnh sau khi bỏ đệm.
const empty = (): RecognitionResult => ({
  modelId: V5_ID,
  modelVersion: V5_VERSION,
  found: false,
  box: null,
  hull: [],
  center: null,
  areaFraction: null,
  areaCm2: null,
  contrast: null,
  confidence: null,
});

/**
 * Tách các vùng liên thông 4 hướng. Không gộp nhiều vết vào cùng đường bao.
 * partial: ảnh chụp từng phần, khung cắt ngang vết nên giữ cả vùng chạm mép.
 */
export function fromV5(encoded: string, partial = false): RecognitionResult {
  const parts = encoded.split(':');
  const w = Number(parts[0]),
    h = Number(parts[1]),
    n = w * h;
  if (
    parts.length !== 3 ||
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    Math.min(w, h) <= 0 ||
    Math.max(w, h) !== 512 ||
    parts[2].length > 43700
  )
    throw new Error('Sai kích thước mặt nạ V5.');
  const bytes = atob(parts[2]);
  if (bytes.length !== Math.ceil(n / 8)) throw new Error('Thiếu dữ liệu mặt nạ V5.');
  const remaining = new Uint8Array(n),
    queue = new Int32Array(n),
    mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) remaining[i] = (bytes.charCodeAt(i >> 3) >> (i & 7)) & 1;
  const regions: RecognitionResult[] = [];
  for (let start = 0; start < n; start++) {
    if (!remaining[start]) continue;
    queue[0] = start;
    remaining[start] = 0;
    let count = 1,
      clipped = false;
    for (let j = 0; j < count; j++) {
      const i = queue[j],
        x = i % w;
      if (!x || x === w - 1 || i < w || i >= n - w) clipped = true;
      for (const k of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (remaining[k]) {
          remaining[k] = 0;
          queue[count++] = k;
        }
      }
    }
    // Ảnh toàn vết: vùng chạm mép là vết bị cắt mất một phần, cần xem lại thủ công.
    if ((clipped && !partial) || count < MIN_AREA_FRACTION * n || count >= 0.68 * n) continue;
    const hull = clipped
      ? traceClipped(queue.subarray(0, count), w, h)
      : traceRegion(mask, queue.subarray(0, count), w, h);
    if (hull.length < 3 || selfIntersects(hull)) continue;
    const areaFraction = polygonArea(hull);
    if (areaFraction < MIN_AREA_FRACTION || areaFraction >= 0.68) continue;
    const xs = hull.map((p) => p[0]),
      ys = hull.map((p) => p[1]);
    const x = Math.min(...xs),
      y = Math.min(...ys);
    const width = Math.max(...xs) - x,
      height = Math.max(...ys) - y;
    regions.push({
      ...empty(),
      found: true,
      hull,
      areaFraction,
      box: { x, y, width, height },
      center: { x: x + width / 2, y: y + height / 2 },
    });
  }
  regions.sort((a, b) => (b.areaFraction ?? 0) - (a.areaFraction ?? 0));
  return regions.length ? { ...regions[0], alternatives: regions.slice(1) } : empty();
}

/** V5 không biết vị trí tem. Bỏ vùng nằm phần lớn trên tem, ưu tiên vùng lớn nhất còn lại. */
export function offStamps(result: RecognitionResult, stamps: readonly Point[][]): RecognitionResult {
  if (result.modelId !== V5_ID || !result.found || !stamps.length) return result;
  const onStamp = ({ hull, box }: RecognitionResult) => {
    if (!box) return false;
    let inside = 0,
      covered = 0;
    for (let i = 0; i < 400; i++) {
      const p: Point = [
        box.x + (((i % 20) + 0.5) / 20) * box.width,
        box.y + ((Math.floor(i / 20) + 0.5) / 20) * box.height,
      ];
      if (!pointInPolygon(p, hull)) continue;
      inside++;
      if (stamps.some((q) => pointInPolygon(p, q))) covered++;
    }
    return covered > inside * 0.6;
  };
  const { alternatives = [], ...first } = result;
  const kept = [first as RecognitionResult, ...alternatives].filter((r) => !onStamp(r));
  return kept.length ? { ...kept[0], alternatives: kept.slice(1) } : empty();
}

export function forTarget(result: RecognitionResult | null, target: Point | null): RecognitionResult | null {
  if (!target || result?.modelId !== V5_ID || !result.found) return result;
  const matches = [result, ...(result.alternatives ?? [])].filter((r) => pointInPolygon(target, r.hull));
  return matches.length === 1 ? matches[0] : null;
}

function traceRegion(mask: Uint8Array, cells: Int32Array, w: number, h: number): Point[] {
  for (const i of cells) mask[i] = 1;
  const hull = traceMask(mask, w, h);
  for (const i of cells) mask[i] = 0;
  return hull;
}

/** traceMask cần một ô trống quanh vùng, nên thêm viền một ô rồi đổi lại tọa độ. */
function traceClipped(cells: Int32Array, w: number, h: number): Point[] {
  const W = w + 2,
    H = h + 2,
    mask = new Uint8Array(W * H);
  for (const i of cells) mask[(Math.floor(i / w) + 1) * W + (i % w) + 1] = 1;
  const back = (v: number, padded: number, size: number) => Math.max(0, Math.min(1, (v * padded - 1) / size));
  return traceMask(mask, W, H).map(([x, y]): Point => [back(x, W, w), back(y, H, h)]);
}

/** Kết quả rỗng hợp lệ vẫn thuộc V5. Chỉ dùng bộ dò màu khi thiếu mô-đun hoặc lỗi kỹ thuật. */
export async function recognizeV5(
  segment: () => Promise<string>,
  fallback: () => Promise<RecognitionResult>,
  partial = false,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('V5 timeout')), 12000);
    });
    return fromV5(await Promise.race([segment(), deadline]), partial);
  } catch {
    return fallback();
  } finally {
    clearTimeout(timer);
  }
}
