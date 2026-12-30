import type { Point } from '../images/photoMarks';
import { applyHomography, homographyFrom, orderCorners, type Quad } from '../measure/stampCalibration.ts';
import { markerGeometry, MIN_STAMP_SIDE, seamDepth, seamQuality } from './markerQuality.ts';
import { refineCorners } from './stampRefine.ts';
import { fitSamples, matchesChart, sample, type Raster } from './stampColor.ts';

type Edge = { slope: number; offset: number };

// Khớp đường thẳng bền vững ở biên cụm 13 mm. Ô A1 gần trắng nên có thể mất 1/3 cạnh.
function edge(points: Point[], tolerance: number): Edge | null {
  let best: Point[] = [];
  for (const [x, y] of points)
    for (const [u, v] of points) {
      if (u - x < 4) continue;
      const m = (v - y) / (u - x);
      if (Math.abs(m) > 0.45) continue;
      const good = points.filter(([a, b]) => Math.abs(b - y - m * (a - x)) <= tolerance);
      if (good.length > best.length) best = good;
    }
  if (best.length < 10) return null;
  const avg = (k: number) => best.reduce((s, p) => s + p[k], 0) / best.length;
  const x = avg(0),
    y = avg(1);
  const slope = best.reduce((s, [a, b]) => s + (a - x) * (b - y), 0) / best.reduce((s, [a]) => s + (a - x) ** 2, 0);
  return { slope, offset: y - slope * x };
}

function locate(image: Raster, cx: number, cy: number, radians: number, scale: number, minimum: number): Quad | null {
  const { data, width: w, height: h } = image;
  const cos = Math.cos(radians) * scale,
    sin = Math.sin(radians) * scale;
  const project = (x: number, y: number): Point => [cx + x * cos - y * sin, cy + x * sin + y * cos];
  function light([a, b]: Point) {
    if (a < 0 || b < 0 || a >= w || b >= h) return NaN;
    const j = 4 * (Math.floor(b) * w + Math.floor(a));
    return (data[j] + data[j + 1] + data[j + 2]) / 3;
  }
  const sides: Edge[] = [];
  for (let side = 0; side < 4; side++) {
    const sign = side < 2 ? -1 : 1,
      points: Point[] = [];
    for (let k = -12; k <= 12; k++) {
      const t = k * 0.46;
      const read = (d: number) => light(side % 2 ? project(t, d * sign) : project(d * sign, t));
      let rise = 0,
        at = 0;
      // Tìm bước chuyển sang viền trắng phía ngoài.
      const step = 0.5 / scale,
        half = Math.max(step, 0.13);
      for (let d = 4.8; d <= 8.9; d += step) {
        const outer = read(d + half),
          diff = outer - read(d - half);
        if (outer >= 135 && diff > Math.max(28, rise)) {
          rise = diff;
          at = d;
        }
      }
      if (at) {
        let sum = 0,
          weight = 0;
        for (let d = at - 2 * half; d <= at + 2 * half; d += step) {
          const diff = read(d + half) - read(d - half);
          if (diff > rise * 0.35) {
            sum += d * diff;
            weight += diff;
          }
        }
        if (weight) points.push([t, (sign * sum) / weight]);
      }
    }
    const line = edge(points, Math.max(0.08, 0.88 / scale));
    if (!line) return null;
    sides.push(line);
  }
  const cross = (a: Edge, b: Edge) => {
    const x = (a.offset + a.slope * b.offset) / (1 - a.slope * b.slope);
    return project(x, b.offset + b.slope * x);
  };
  const [l, t, r, b] = sides;
  const map = homographyFrom(
    [
      [1, 1],
      [14, 1],
      [14, 14],
      [1, 14],
    ],
    [cross(l, t), cross(r, t), cross(r, b), cross(l, b)],
  );
  if (!map) return null;
  const xy = (x: number, y: number) => applyHomography(map, [x, y]);
  const q = [xy(0, 0), xy(15, 0), xy(15, 15), xy(0, 15)].map(([x, y]): Point => [x / w, y / h]);
  const slack = 1.5 / Math.min(w, h);
  if (q.some((p) => p.some((v) => !Number.isFinite(v) || v < -slack || v > 1 + slack))) return null;
  // Xác minh bốn khe tối để loại vùng vàng ngoài tem.
  for (const a of [5.25, 9.75])
    for (const vertical of [false, true]) {
      let hits = 0;
      for (const c of [3, 7.5, 12])
        for (const d of [-0.8, 0, 0.8]) {
          const at = (v: number) => light(vertical ? xy(a + v, c + d) : xy(c + d, a + v));
          if (Math.min(at(-0.12), at(0), at(0.12)) + 15 < (at(-1.3) + at(1.3)) / 2) hits++;
        }
      if (hits < 5) return null;
    }
  const ordered = orderCorners(
    q.map(([x, y]) => [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]),
    w,
    h,
  );
  return matchesChart(image, ordered, minimum) ? ordered : null;
}

export const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** B2 chỉ định vị sơ bộ. Tính hình học theo bốn cạnh đo được. */
export function colorGrids(image: Raster, minimum = MIN_STAMP_SIDE): Quad[] {
  const { data, width: w, height: h } = image;
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    Math.min(w, h) < minimum ||
    w * h > 1024 * 1024 ||
    data.length !== 4 * w * h
  )
    return [];
  // Ô vàng rộng 4/15 cạnh tem. Chừa phần mép bị nhòe.
  const smallest = 0.6 * ((minimum * 4) / 15) ** 2;
  const mask = new Uint8Array(w * h),
    queue = new Int32Array(w * h),
    result: Quad[] = [];
  for (let i = 0; i < mask.length; i++) {
    const j = i * 4,
      r = data[j],
      g = data[j + 1],
      b = data[j + 2];
    if (r >= 100 && g >= 72 && r > g * 0.89 && r < g * 1.95 && g - b > 32 && b < g * 0.67 && r - b > 54) mask[i] = 1;
  }
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    mask[i] = 0;
    queue[0] = i;
    let n = 1,
      sx = 0,
      sy = 0;
    for (let k = 0; k < n; k++) {
      const p = queue[k],
        x = p % w;
      sx += x;
      sy += Math.floor(p / w);
      for (const j of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (mask[j]) {
          queue[n++] = j;
          mask[j] = 0;
        }
      }
    }
    if (n < smallest || n > w * h * 0.1) continue;
    // Mômen bậc bốn cho biết góc xoay của hình vuông theo chu kỳ 90 độ.
    const x = sx / n,
      y = sy / n;
    let re = 0,
      im = 0,
      inertia = 0;
    for (let k = 0; k < n; k++) {
      const u = (queue[k] % w) - x,
        v = Math.floor(queue[k] / w) - y;
      inertia += u * u + v * v;
      re += u ** 4 - 6 * u * u * v * v + v ** 4;
      im += 4 * u * v * (u * u - v * v);
    }
    if (inertia > n * n * 0.24) continue;
    const q = locate(image, x + 0.5, y + 0.5, Math.atan2(-im, -re) / 4, Math.sqrt(n) / 4, minimum);
    if (q) result.push(q);
  }
  return result;
}

/** Bản ảnh dùng để tìm tem. gain là số lần đã nhân sáng so với ảnh gốc. */
export interface StampSearch {
  corners: Quad[];
  raster: Raster;
  gain: number;
}

/** Tìm tem trên khung xem hoặc ảnh đã chụp. Ảnh tối thì tìm lại trên bản sao làm sáng, vì bộ tìm tem dựa vào ngưỡng sáng cố định. */
export function findStamps(raster: Raster, minimum: number): StampSearch {
  const plain = { corners: colorGrids(raster, minimum), raster, gain: 1 };
  if (plain.corners.length) return plain;
  const { data } = raster;
  const counts = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i + 2 < data.length; i += 28) {
    counts[Math.max(data[i], data[i + 1], data[i + 2])]++;
    total++;
  }
  let top = 255;
  for (let seen = counts[255]; top > 8 && seen < total * 0.005; seen += counts[top]) top--;
  const base = 240 / top;
  // Lượt sáng hơn dành cho tem nằm trong bóng của một ảnh vốn đủ sáng.
  for (const gain of [base, base * 1.8]) {
    if (gain < 1.08) continue;
    const table = Uint8Array.from({ length: 256 }, (_, i) => Math.min(255, Math.round(i * gain)));
    const lifted = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i += 4) {
      lifted[i] = table[data[i]];
      lifted[i + 1] = table[data[i + 1]];
      lifted[i + 2] = table[data[i + 2]];
      lifted[i + 3] = data[i + 3];
    }
    const copy = { ...raster, data: lifted };
    const corners = colorGrids(copy, minimum);
    if (corners.length) return { corners, raster: copy, gain };
  }
  return plain;
}

export type Crop = { originX: number; originY: number; width: number; height: number };
export type StampReading = NonNullable<ReturnType<typeof sample>> & {
  method: 'automatic' | 'assisted';
  corners: Quad;
  crop: Crop;
  rasterSize: [number, number];
  detector: 'plasma-grid-v1';
};

// Phóng và kéo ảnh nằm trong khung vuông. Khung chọn chiếm nửa chiều rộng.
export function stampCrop(
  w: number,
  h: number,
  side: number,
  view: { x: number; y: number; scale: number },
): Crop | null {
  const unit = Math.max(w, h) / (side * view.scale);
  const half = (side * unit) / 4;
  const x = w / 2 - view.x * unit,
    y = h / 2 - view.y * unit;
  const originX = Math.max(0, Math.floor(x - half)),
    originY = Math.max(0, Math.floor(y - half));
  const width = Math.min(w, Math.ceil(x + half)) - originX,
    height = Math.min(h, Math.ceil(y + half)) - originY;
  return width >= 36 && height >= 36 ? { originX, originY, width, height } : null;
}

export function readCharts(image: Raster, w: number, h: number, region?: Crop): StampReading[] {
  return inspectCharts(image, w, h, region).readings;
}

// Keep diagnostics alongside the readings, outside the persisted framing record.
// Use corners in the local raster for seams, including when a subregion is enlarged.
export function inspectCharts(image: Raster, w: number, h: number, region?: Crop) {
  const evidence = [];
  const crop = region ?? { originX: 0, originY: 0, width: w, height: h };
  const original = ([x, y]: Point): Point => [
    (crop.originX + x * crop.width) / w,
    (crop.originY + y * crop.height) / h,
  ];
  const result: StampReading[] = [];
  // Ảnh tối thì tìm và khớp góc trên bản làm sáng, rồi chia lại để lưu đúng màu của ảnh gốc.
  const search = findStamps(image, MIN_STAMP_SIDE),
    lifted = search.raster;
  for (const found of search.corners) {
    // Diện tích tính từ bốn góc này, nên khớp lại với toàn bộ bản vẽ tem. Khung xem trực tiếp không cần bước này.
    const refined = refineCorners(lifted, found);
    const quad = refined && matchesChart(lifted, refined) ? refined : found;
    const data = sample(lifted, quad);
    if (!data) continue;
    if (search.gain > 1)
      data.samples = data.samples.map((rgb) => rgb.map((v) => Math.round(v / search.gain)) as typeof rgb);
    evidence.push({
      geometry: markerGeometry(quad, image.width, image.height),
      seams: seamQuality(lifted, quad),
      depth: seamDepth(image, quad),
      white: luma(...data.samples[0]),
      uneven: data.bad,
    });
    result.push({
      ...data,
      detector: 'plasma-grid-v1',
      method: region ? 'assisted' : 'automatic',
      crop,
      rasterSize: [image.width, image.height],
      corners: quad.map(original) as Quad,
      centers: data.centers.map(original),
    });
  }
  return { readings: result, stamps: result.map((r) => r.corners), color: fitSamples(result), evidence };
}
