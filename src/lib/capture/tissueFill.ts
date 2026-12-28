// Gán vùng mô bằng một lần chạm: tô phần cùng màu quanh điểm chạm, chỉ trong viền vết. Bác sĩ chọn loại mô, ứng dụng không đoán loại mô.
import type { Point } from '../images/imageLabel';
import { polygonProblem } from '../measure/tissueRegions.ts';
import { closeGaps, labPixels, smooth, traceMask } from './seedContour.ts';

export type Pixels = { data: ArrayLike<number>; width: number; height: number };
export type Crop = { x: number; y: number; width: number; height: number };

/**
 * Độ kỹ khi tô theo mức phóng. side: cạnh dài của phần ảnh được đọc. limit: độ lệch màu cho phép.
 * Ngưỡng 17 chọn trên 13 ảnh có nhãn mô (Kabir và cs., 2025). Khi phóng to, bác sĩ đang nhắm vùng nhỏ nên siết ngưỡng để không tô lan:
 * đo trên 177 vùng dưới 3% diện tích vết của LUTSeg (Sanchez và cs., 2026), Dice 0,07 khi chưa phóng và 0,40 ở mức 3.
 */
export const fillDetail = (zoom: number) =>
  [
    { side: 160, limit: 17 },
    { side: 320, limit: 12 },
    { side: 480, limit: 8 },
  ][Math.min(3, Math.max(1, Math.round(zoom))) - 1];
const LIGHT_WEIGHT = 0.7;
const POINTS = 48;

/** Phần ảnh cần đọc: quanh viền vết, chừa mép để không cắt vào bờ. */
export function fillCrop(outline: Point[]): Crop {
  const xs = outline.map((p) => p[0]),
    ys = outline.map((p) => p[1]);
  const mx = 0.04 * (Math.max(...xs) - Math.min(...xs)),
    my = 0.04 * (Math.max(...ys) - Math.min(...ys));
  const x = Math.max(0, Math.min(...xs) - mx),
    y = Math.max(0, Math.min(...ys) - my);
  return { x, y, width: Math.min(1, Math.max(...xs) + mx) - x, height: Math.min(1, Math.max(...ys) + my) - y };
}

/** Duyệt các ô có tâm nằm trong vùng. rings: bờ ngoài và các lỗ. */
const paint = (rings: Point[][], crop: Crop, w: number, h: number, each: (i: number) => void) => {
  for (let y = 0; y < h; y++) {
    const py = crop.y + ((y + 0.5) / h) * crop.height,
      cuts: number[] = [];
    for (const ring of rings)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i],
          [xj, yj] = ring[j];
        if (yi > py !== yj > py) cuts.push(((xj - xi) * (py - yi)) / (yj - yi) + xi);
      }
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const to = Math.min(w, Math.ceil(((cuts[k + 1] - crop.x) / crop.width) * w - 0.5));
      for (let x = Math.max(0, Math.ceil(((cuts[k] - crop.x) / crop.width) * w - 0.5)); x < to; x++) each(y * w + x);
    }
  }
};

/** Các ô nằm trên vạch chặn. Kéo dài hai đầu vạch một chút để không hở ở bờ. */
function wall(line: Point[], crop: Crop, w: number, h: number, each: (i: number) => void) {
  const cells = line.map(([x, y]): Point => [((x - crop.x) / crop.width) * w, ((y - crop.y) / crop.height) * h]);
  const past = (from: Point, to: Point): Point => {
    const d = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1,
      k = (0.03 * Math.max(w, h)) / d;
    return [to[0] + (to[0] - from[0]) * k, to[1] + (to[1] - from[1]) * k];
  };
  const n = cells.length,
    back = Math.min(n - 1, 4);
  const all = [past(cells[back], cells[0]), ...cells, past(cells[n - 1 - back], cells[n - 1])];
  for (let i = 1; i < all.length; i++) {
    const [a, b] = [all[i - 1], all[i]],
      steps = Math.ceil(2 * Math.hypot(b[0] - a[0], b[1] - a[1])) || 1;
    for (let k = 0; k <= steps; k++) {
      const x = Math.floor(a[0] + ((b[0] - a[0]) * k) / steps),
        y = Math.floor(a[1] + ((b[1] - a[1]) * k) / steps);
      if (x >= 0 && y >= 0 && x < w && y < h) each(y * w + x);
    }
  }
}

/** Giữ phần liên thông chứa ô start. */
function connected(mask: Uint8Array, w: number, start: number) {
  const out = new Uint8Array(mask.length),
    queue = [start];
  out[start] = 1;
  while (queue.length) {
    const i = queue.pop()!,
      x = i % w;
    for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
      if (mask[j] && !out[j]) {
        out[j] = 1;
        queue.push(j);
      }
  }
  return out;
}

function toPolygon(mask: Uint8Array, w: number, h: number, crop: Crop): Point[] | null {
  for (const limit of [POINTS, 2 * POINTS]) {
    const polygon = traceMask(mask, w, h, limit).map(([x, y]): Point => [
      Math.min(1, Math.max(0, crop.x + x * crop.width)),
      Math.min(1, Math.max(0, crop.y + y * crop.height)),
    ]);
    if (!polygonProblem(polygon)) return polygon;
  }
  return null;
}

/** pixels là phần ảnh cắt theo crop. others: vùng đã gán (bờ và lỗ) không được tô đè. walls: vạch chặn của bác sĩ. */
export function fillTissue(
  pixels: Pixels,
  crop: Crop,
  tap: Point,
  outline: Point[],
  others: Point[][][],
  walls: Point[][] = [],
  limit = fillDetail(1).limit,
): Point[] | null {
  const { data, width: w, height: h } = pixels,
    n = w * h;
  const sx = Math.floor(((tap[0] - crop.x) / crop.width) * w),
    sy = Math.floor(((tap[1] - crop.y) / crop.height) * h);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;
  const allowed = new Uint8Array(n);
  paint([outline], crop, w, h, (i) => {
    allowed[i] = 1;
  });
  for (const o of others)
    paint(o, crop, w, h, (i) => {
      allowed[i] = 0;
    });
  for (const line of walls)
    if (line.length > 1)
      wall(line, crop, w, h, (i) => {
        allowed[i] = 0;
      });
  const channels = labPixels(data, n);
  for (const c of channels) smooth(c, w, h, 2);
  // Màu của điểm chạm: trung vị ô 7 x 7 để không dính một đốm lóa.
  const middle = channels.map((c) => {
    const v: number[] = [];
    for (let y = Math.max(0, sy - 3); y <= Math.min(h - 1, sy + 3); y++)
      for (let x = Math.max(0, sx - 3); x <= Math.min(w - 1, sx + 3); x++) v.push(c[y * w + x]);
    return v.sort((a, b) => a - b)[v.length >> 1];
  });
  const [L, A, B] = channels,
    mask = new Uint8Array(n),
    start = sy * w + sx;
  for (let i = 0; i < n; i++)
    mask[i] =
      allowed[i] && Math.hypot(LIGHT_WEIGHT * (L[i] - middle[0]), A[i] - middle[1], B[i] - middle[2]) < limit ? 1 : 0;
  if (!mask[start]) return null;
  const filled = connected(mask, w, start);
  closeGaps(filled, w, h, 2);
  for (let i = 0; i < n; i++) if (!allowed[i]) filled[i] = 0;
  return filled[start] ? toPolygon(connected(filled, w, start), w, h, crop) : null;
}

/** Bờ chung của hai vùng cách nhau một khe hẹp. Trả null khi hai vùng tách rời. */
export function bridge(a: Point[], b: Point[], ratio: number): Point[] | null {
  const box = fillCrop([...a, ...b]);
  const long = Math.max(box.width * ratio, box.height),
    side = 240;
  const w = Math.max(16, Math.round((side * box.width * ratio) / long)),
    h = Math.max(16, Math.round((side * box.height) / long));
  const mask = new Uint8Array(w * h);
  let start = -1,
    second = -1;
  paint([a], box, w, h, (i) => {
    mask[i] = 1;
    start = i;
  });
  paint([b], box, w, h, (i) => {
    mask[i] = 1;
    second = i;
  });
  if (start < 0 || second < 0) return null;
  closeGaps(mask, w, h, 2);
  const whole = connected(mask, w, start);
  return whole[second] ? toPolygon(whole, w, h, box) : null;
}
