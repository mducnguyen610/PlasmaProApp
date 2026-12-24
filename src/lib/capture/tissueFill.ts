// Gán vùng mô bằng một lần chạm: tô phần cùng màu quanh điểm chạm, chỉ trong viền vết. Bác sĩ chọn loại mô, ứng dụng không đoán loại mô.
import type { Point } from '../imageLabel';
// @ts-ignore TS5097: chạy kiểm thử trực tiếp bằng Node
import { pointInPolygon } from '../captureSteps.ts';
// @ts-ignore TS5097
import { polygonProblem, type RegionSource, type TissueRegion } from '../tissueRegions.ts';
// @ts-ignore TS5097
import { closeGaps, labPixels, smooth, traceMask } from './seedContour.ts';

export type Pixels = { data: ArrayLike<number>; width: number; height: number };
export type Crop = { x: number; y: number; width: number; height: number };

export const FILL_SIDE = 160;
/** Chọn trên 13 ảnh có nhãn mô (Kabir và cs., 2025). Thiếu thì chạm thêm được, nên ưu tiên tô thiếu hơn tô lan. */
const COLOR_LIMIT = 17;
const LIGHT_WEIGHT = 0.7;
const POINTS = 48;

/** Phần ảnh cần đọc: quanh viền vết, chừa mép để không cắt vào bờ. */
export function fillCrop(outline: Point[]): Crop {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const mx = 0.04 * (Math.max(...xs) - Math.min(...xs)), my = 0.04 * (Math.max(...ys) - Math.min(...ys));
  const x = Math.max(0, Math.min(...xs) - mx), y = Math.max(0, Math.min(...ys) - my);
  return { x, y, width: Math.min(1, Math.max(...xs) + mx) - x, height: Math.min(1, Math.max(...ys) + my) - y };
}

const paint = (polygon: Point[], crop: Crop, w: number, h: number, each: (i: number) => void) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (pointInPolygon([crop.x + ((x + 0.5) / w) * crop.width, crop.y + ((y + 0.5) / h) * crop.height], polygon)) each(y * w + x);
};

/** Giữ phần liên thông chứa ô start. */
function connected(mask: Uint8Array, w: number, start: number) {
  const out = new Uint8Array(mask.length), queue = [start];
  out[start] = 1;
  while (queue.length) {
    const i = queue.pop()!, x = i % w;
    for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
      if (mask[j] && !out[j]) { out[j] = 1; queue.push(j); }
  }
  return out;
}

function toPolygon(mask: Uint8Array, w: number, h: number, crop: Crop): Point[] | null {
  for (const limit of [POINTS, 2 * POINTS]) {
    const polygon = traceMask(mask, w, h, limit).map(([x, y]): Point => [
      Math.min(1, Math.max(0, crop.x + x * crop.width)), Math.min(1, Math.max(0, crop.y + y * crop.height))]);
    if (!polygonProblem(polygon)) return polygon;
  }
  return null;
}

/** pixels là phần ảnh cắt theo crop. others: vùng đã gán loại mô khác, không tô đè. */
export function fillTissue(pixels: Pixels, crop: Crop, tap: Point, outline: Point[], others: Point[][]): Point[] | null {
  const { data, width: w, height: h } = pixels, n = w * h;
  const sx = Math.floor(((tap[0] - crop.x) / crop.width) * w), sy = Math.floor(((tap[1] - crop.y) / crop.height) * h);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;
  const allowed = new Uint8Array(n);
  paint(outline, crop, w, h, (i) => { allowed[i] = 1; });
  for (const o of others) paint(o, crop, w, h, (i) => { allowed[i] = 0; });
  const channels = labPixels(data, n);
  for (const c of channels) smooth(c, w, h, 2);
  // Màu của điểm chạm: trung vị ô 7 x 7 để không dính một đốm lóa.
  const middle = channels.map((c) => {
    const v: number[] = [];
    for (let y = Math.max(0, sy - 3); y <= Math.min(h - 1, sy + 3); y++) for (let x = Math.max(0, sx - 3); x <= Math.min(w - 1, sx + 3); x++) v.push(c[y * w + x]);
    return v.sort((a, b) => a - b)[v.length >> 1];
  });
  const [L, A, B] = channels, mask = new Uint8Array(n), start = sy * w + sx;
  for (let i = 0; i < n; i++)
    mask[i] = allowed[i] && Math.hypot(LIGHT_WEIGHT * (L[i] - middle[0]), A[i] - middle[1], B[i] - middle[2]) < COLOR_LIMIT ? 1 : 0;
  if (!mask[start]) return null;
  const filled = connected(mask, w, start);
  closeGaps(filled, w, h, 2);
  for (let i = 0; i < n; i++) if (!allowed[i]) filled[i] = 0;
  return filled[start] ? toPolygon(connected(filled, w, start), w, h, crop) : null;
}

/** Nối vùng mới vào các vùng cùng loại mô mà nó chạm tới. Không chạm vùng nào thì thêm vùng riêng. */
export function joinRegion(saved: TissueRegion[], next: TissueRegion, ratio: number): TissueRegion[] {
  let merged = next;
  const joined = new Set<string>();
  for (const r of saved) {
    if (r.tissue !== next.tissue) continue;
    const polygon = union(r.polygon, merged.polygon, ratio);
    if (!polygon) continue;
    merged = { ...merged, polygon, source: mix(r.source, merged.source), ...(r.edited ? { edited: true } : {}) };
    joined.add(r.id);
  }
  if (!joined.size) return [...saved, next];
  // Giữ số thứ tự và mã của vùng đầu tiên được nối.
  const first = saved.find((r) => joined.has(r.id))!;
  return saved.flatMap((r) => r === first ? [{ ...merged, id: first.id }] : joined.has(r.id) ? [] : [r]);
}

const mix = (a: RegionSource | undefined, b: RegionSource | undefined): RegionSource => (a ?? 'draw') === (b ?? 'draw') ? a ?? 'draw' : 'mixed';

function union(a: Point[], b: Point[], ratio: number): Point[] | null {
  const box = fillCrop([...a, ...b]);
  const long = Math.max(box.width * ratio, box.height), side = 240;
  const w = Math.max(16, Math.round((side * box.width * ratio) / long)), h = Math.max(16, Math.round((side * box.height) / long));
  const mask = new Uint8Array(w * h);
  let start = -1, second = -1;
  paint(a, box, w, h, (i) => { mask[i] = 1; start = i; });
  paint(b, box, w, h, (i) => { mask[i] = 1; second = i; });
  if (start < 0 || second < 0) return null;
  closeGaps(mask, w, h, 2);
  const whole = connected(mask, w, start);
  return whole[second] ? toPolygon(whole, w, h, box) : null;
}
