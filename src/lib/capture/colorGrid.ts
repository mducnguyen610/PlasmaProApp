import type { Point } from '../images/photoMarks';
import { applyHomography, homographyFrom, orderCorners, type Quad } from '../measure/stampCalibration.ts';
import { markerGeometry, MIN_STAMP_SIDE, edgeDepth, seamDepth, seamQuality, stampVeil } from './markerQuality.ts';
import { refineCorners } from './stampRefine.ts';
import { fitSamples, matchesChart, sample, STAMP_RGB, type Raster } from './stampColor.ts';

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
  // 25 điểm dò mỗi cạnh. Trên giấy trắng, cạnh có ô A1 chỉ còn 9 điểm dù tem rõ.
  if (best.length < 8) return null;
  const avg = (k: number) => best.reduce((s, p) => s + p[k], 0) / best.length;
  const x = avg(0),
    y = avg(1);
  const slope = best.reduce((s, [a, b]) => s + (a - x) * (b - y), 0) / best.reduce((s, [a]) => s + (a - x) ** 2, 0);
  return { slope, offset: y - slope * x };
}

/** Nửa khoảng so sáng khi dò mép (pixel). Mép nhòe trải qua vài pixel nên mức rộng chỉ thử sau khi mức hẹp trượt. */
const SHARP = 0.5,
  SOFT = 1.25;
/** Khe phải tối hơn hai ô bên cạnh ít nhất mức này. */
const SEAM_DROP = 15,
  SOFT_SEAM_DROP = 7;

function locate(
  image: Raster,
  cx: number,
  cy: number,
  radians: number,
  scale: number,
  minimum: number,
  reach: number,
  blurry: boolean,
  /** Lấy bước sáng đầu tiên tính từ trong tem ra, thay vì bước mạnh nhất. Dùng khi sát ngoài tem có nét tối như vết keo, nét bút. */
  inner = false,
): { quad: Quad; blurred: boolean } | null {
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
        half = Math.max(reach / scale, 0.13);
      const steps: [number, number][] = [];
      for (let d = 4.8; d <= 8.9; d += step) {
        const outer = read(d + half),
          diff = outer - read(d - half);
        steps.push([d, outer >= 135 ? diff : 0]);
        if (outer >= 135 && diff > Math.max(28, rise)) {
          rise = diff;
          at = d;
        }
      }
      if (inner && at) {
        const first = steps.findIndex(([, diff], i) => diff > 28 && !(steps[i + 1]?.[1] > diff));
        if (first >= 0) [at, rise] = steps[first];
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
  // Xác minh bốn khe tối để loại vùng vàng ngoài tem. Khung xem rung làm mất khe rộng 0,5 mm trước khi mất màu của ô.
  let blurred = false;
  for (const a of [5.25, 9.75])
    for (const vertical of [false, true]) {
      let hits = 0;
      for (const c of [3, 7.5, 12])
        for (const d of [-0.8, 0, 0.8]) {
          const at = (v: number) => light(vertical ? xy(a + v, c + d) : xy(c + d, a + v));
          if (
            Math.min(at(-0.12), at(0), at(0.12)) + (reach > SHARP ? SOFT_SEAM_DROP : SEAM_DROP) <
            (at(-1.3) + at(1.3)) / 2
          )
            hits++;
        }
      if (hits < 5) {
        if (!blurry || reach === SHARP) return null;
        blurred = true;
      }
    }
  const ordered = orderCorners(
    q.map(([x, y]) => [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]),
    w,
    h,
  );
  return matchesChart(image, ordered, minimum) ? { quad: ordered, blurred } : null;
}

export const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** B2 chỉ định vị sơ bộ. Tính hình học theo bốn cạnh đo được. */
export function colorGrids(image: Raster, minimum = MIN_STAMP_SIDE): Quad[] {
  return searchGrids(image, minimum, null, false).corners;
}

type Tables = [Uint8Array, Uint8Array, Uint8Array];
const identity = Uint8Array.from({ length: 256 }, (_, i) => i);

/** Vùng tìm quanh chỗ vừa thấy tem: mỗi phía rộng thêm một cạnh tem, đủ cho tay cầm máy bình thường. */
function nearBox(q: Quad, w: number, h: number) {
  const xs = q.map((p) => p[0] * w),
    ys = q.map((p) => p[1] * h);
  const reach = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  return [
    Math.max(0, Math.floor(Math.min(...xs) - reach)),
    Math.max(0, Math.floor(Math.min(...ys) - reach)),
    Math.min(w, Math.ceil(Math.max(...xs) + reach)),
    Math.min(h, Math.ceil(Math.max(...ys) + reach)),
  ];
}

/** near: chỉ tìm quanh các tem này. tables: bảng đổi màu từng kênh. Bản sao cả ảnh chỉ tạo khi đã có vùng vàng đủ lớn, vì đa số lượt tìm lại không có. */
function searchGrids(
  image: Raster,
  minimum: number,
  tables: Tables | null,
  blurry: boolean,
  near?: readonly Quad[],
): { corners: Quad[]; blurred: boolean[]; raster: Raster } {
  const { data, width: w, height: h } = image;
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    Math.min(w, h) < minimum ||
    w * h > 1024 * 1024 ||
    data.length !== 4 * w * h
  )
    return { corners: [], blurred: [], raster: image };
  let raster: Raster | null = tables ? null : image;
  const [red, green, blue] = tables ?? [identity, identity, identity];
  // Ô vàng rộng 4/15 cạnh tem. Chừa phần mép bị nhòe.
  const smallest = 0.6 * ((minimum * 4) / 15) ** 2;
  const mask = new Uint8Array(w * h),
    queue = new Int32Array(w * h),
    result: Quad[] = [],
    blurred: boolean[] = [];
  const boxes = near?.map((q) => nearBox(q, w, h)) ?? [[0, 0, w, h]];
  for (const [left, top, right, bottom] of boxes)
    for (let y = top; y < bottom; y++)
      for (let i = y * w + left; i < y * w + right; i++) {
        const j = i * 4,
          r = red[data[j]],
          g = green[data[j + 1]],
          b = blue[data[j + 2]];
        if (r >= 100 && g >= 72 && r > g * 0.89 && r < g * 1.95 && g - b > 32 && b < g * 0.67 && r - b > 54)
          mask[i] = 1;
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
    const at = [x + 0.5, y + 0.5, Math.atan2(-im, -re) / 4, Math.sqrt(n) / 4, minimum] as const;
    raster ??= recolor(image, [red, green, blue]);
    const q =
      locate(raster, ...at, SHARP, false) ??
      locate(raster, ...at, SHARP, false, true) ??
      locate(raster, ...at, SOFT, blurry);
    if (q) {
      result.push(q.quad);
      blurred.push(q.blurred);
    }
  }
  return { corners: result, blurred, raster: raster ?? image };
}

function recolor(image: Raster, [red, green, blue]: Tables): Raster {
  const { data } = image,
    copy = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    copy[i] = red[data[i]];
    copy[i + 1] = green[data[i + 1]];
    copy[i + 2] = blue[data[i + 2]];
    copy[i + 3] = data[i + 3];
  }
  // Trên web ảnh là ImageData: width và height nằm ở prototype nên phép trải đối tượng làm mất hai số này.
  return { data: copy, width: image.width, height: image.height };
}

type RGB = [number, number, number];
/** Bản ảnh dùng để tìm tem. original đưa một màu đọc trên bản này về đúng màu của ảnh gốc. */
export interface StampSearch {
  corners: Quad[];
  /** Theo thứ tự corners. true: nhận theo màu dù không thấy khe, góc tem không đủ chính xác để đo. */
  blurred: boolean[];
  raster: Raster;
  original: (rgb: RGB) => RGB;
}

/** Mức trừ nền khi ảnh bạc màu: ô đen của tem trên máy thật lên tới 115-162 thay vì 56. */
const VEILS = [60, 110];

/**
 * Tìm tem trên khung xem hoặc ảnh đã chụp. Bộ tìm tem dựa vào ngưỡng sáng cố định, nên khi không thấy thì tìm lại trên bản sao
 * đã kéo giãn: ảnh tối thì làm sáng, ảnh bạc màu thì trừ lớp sáng phủ đều, đèn ám màu thì cân lại từng kênh.
 * blurry: nhận cả tem bị nhòe mất khe. Chỉ dùng để báo đã thấy tem trên khung xem, không dùng cho ảnh đã chụp.
 */
export function findStamps(
  raster: Raster,
  minimum: number,
  blurry = false,
  /** Khung xem: tem vừa thấy ở khung trước. Chỉ tìm quanh đó, mất một tem thì tìm lại cả khung. */
  near?: readonly Quad[],
): StampSearch {
  if (near?.length) {
    const close = searchGrids(raster, minimum, null, blurry, near);
    if (close.corners.length >= near.length) return { ...close, original: (rgb) => rgb };
  }
  const plain: StampSearch = { ...searchGrids(raster, minimum, null, blurry), original: (rgb) => rgb };
  if (plain.corners.length) return plain;
  const { data } = raster;
  const counts = [0, 1, 2, 3].map(() => new Uint32Array(256));
  let total = 0;
  for (let i = 0; i + 2 < data.length; i += 28) {
    for (let c = 0; c < 3; c++) counts[c][data[i + c]]++;
    counts[3][Math.max(data[i], data[i + 1], data[i + 2])]++;
    total++;
  }
  const tops = counts.map((count) => {
    let top = 255;
    for (let seen = count[255]; top > 8 && seen < total * 0.005; seen += count[top]) top--;
    return top;
  });
  const top = tops[3],
    base = 240 / top;
  const passes: { floor: number; gains: RGB }[] = [];
  // Lượt sáng hơn dành cho tem nằm trong bóng của một ảnh vốn đủ sáng.
  for (const gain of [base, base * 1.8]) if (gain >= 1.08) passes.push({ floor: 0, gains: [gain, gain, gain] });
  for (const floor of VEILS) {
    const gain = 240 / (top - floor);
    if (top >= 200) passes.push({ floor, gains: [gain, gain, gain] });
  }
  if (Math.min(...tops) < top * 0.88) passes.push({ floor: 0, gains: [240 / tops[0], 240 / tops[1], 240 / tops[2]] });
  for (const { floor, gains } of passes) {
    // Điểm cháy sáng giữ nguyên 255 để bước đọc màu vẫn biết ô đó đã mất màu.
    // Điểm chỉ kịch trần do được làm sáng thì dừng ở 254, nếu không ô trắng của tem trong bóng bị đọc thành cháy sáng.
    const tables = gains.map((gain) =>
      Uint8Array.from({ length: 256 }, (_, i) =>
        i >= 253 ? 255 : Math.max(0, Math.min(254, Math.round((i - floor) * gain))),
      ),
    );
    const { corners, blurred, raster: copy } = searchGrids(raster, minimum, tables as Tables, blurry);
    if (corners.length)
      return {
        corners,
        blurred,
        raster: copy,
        original: (rgb) => rgb.map((v, c) => (v === 255 ? 255 : v / gains[c] + floor)) as RGB,
      };
  }
  return plain;
}

const PRINTED = { white: STAMP_RGB[0], black: STAMP_RGB[2] };

export type Crop = { originX: number; originY: number; width: number; height: number };
export type StampReading = NonNullable<ReturnType<typeof sample>> & {
  method: 'automatic' | 'assisted';
  corners: Quad;
  crop: Crop;
  rasterSize: [number, number];
  detector: 'plasma-grid-v1';
};

/** Phần đọc thêm quanh khung chọn, tính theo cạnh khung. Người dùng canh tem sát khung nên góc tem hay lệch ra ngoài vài điểm ảnh. */
const CROP_MARGIN = 0.15;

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
  const box = (reach: number): Crop => {
    const originX = Math.max(0, Math.floor(x - reach)),
      originY = Math.max(0, Math.floor(y - reach));
    return {
      originX,
      originY,
      width: Math.min(w, Math.ceil(x + reach)) - originX,
      height: Math.min(h, Math.ceil(y + reach)) - originY,
    };
  };
  const chosen = box(half);
  return chosen.width >= 36 && chosen.height >= 36 ? box(half * (1 + 2 * CROP_MARGIN)) : null;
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
    data.samples = data.samples.map((rgb) => search.original(rgb).map(Math.round) as typeof rgb);
    evidence.push({
      geometry: markerGeometry(quad, image.width, image.height),
      seams: seamQuality(lifted, quad),
      depth: seamDepth(image, quad, stampVeil(data.samples[0], data.samples[2], PRINTED)),
      edge: edgeDepth(image, quad),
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
