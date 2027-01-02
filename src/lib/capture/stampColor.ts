import {
  applyHomography,
  homographyFrom,
  orderCorners,
  quadProblem,
  solve,
  type Quad,
} from '../measure/stampCalibration.ts';
import { MIN_STAMP_SIDE } from './markerQuality.ts';

// Mã thiết kế sRGB, không lấy RGB từ WebP đã nén. Thứ tự hàng A, B, C.
export const STAMP_SRGB = [
  '#EFEFEF',
  '#858585',
  '#383838',
  '#BE4144',
  '#E4B138',
  '#428660',
  '#802F42',
  '#DB997D',
  '#406DA5',
] as const;
type RGB = [number, number, number];
const reference = STAMP_SRGB.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB);
export const STAMP_RGB: readonly RGB[] = reference;
const version = 'plasma15-srgb-1';
export type StampColor =
  | {
      version: typeof version;
      status: 'estimated';
      validated: false;
      /** Mỗi hàng [r,g,b,hằng số], đầu vào và đầu ra sRGB 0..1. */
      matrix: number[][];
      samples: RGB[][];
      rmse: number;
    }
  | { version: typeof version; status: 'unavailable'; reason: 'missing' | 'quality' | 'inconsistent' | 'error' };

export function noColor(reason: Extract<StampColor, { status: 'unavailable' }>['reason']): StampColor {
  return { version, status: 'unavailable', reason };
}
export interface Raster {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
}
const square: Quad = [
  [0, 0],
  [15, 0],
  [15, 15],
  [0, 15],
];
const distance = (a: RGB, b: RGB) => Math.max(...a.map((v, k) => Math.abs(v - b[k])));

/** Lệch màu cho phép khi so thẳng, và khi đã bù độ sáng. Bù rồi thì so chặt hơn, vì phép bù cũng kéo vật khác lại gần tem. */
const RAW_LIMIT = 76,
  EVEN_LIMIT = 40,
  /** Tem dưới đèn vàng trên Sony XQ-AS52 lệch 20 đến 24. */
  TINTED_LIMIT = 30;

/**
 * Độ lệch sau khi bù sáng từng kênh (nhân và cộng). Ảnh quá sáng nâng cả ô đen lẫn ô màu nên so thẳng thì tem rõ vẫn bị loại.
 * Phép bù chỉ dùng để nhận dạng tem, không đổi màu được lưu.
 */
function evenedLoss(patches: RGB[]) {
  const fits = [0, 1, 2].map((c) => {
    const x = patches.map((p) => p[c]),
      y = reference.map((p) => p[c]);
    const mx = x.reduce((a, b) => a + b, 0) / 9,
      my = y.reduce((a, b) => a + b, 0) / 9;
    const gain =
      x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) /
      Math.max(
        1,
        x.reduce((s, v) => s + (v - mx) ** 2, 0),
      );
    return { gain, offset: my - gain * mx };
  });
  // Tương phản quá thấp hoặc ngược chiều thì không phải bảng màu bị sáng.
  if (fits.some(({ gain }) => gain < 0.6 || gain > 3)) return Infinity;
  return patches.reduce(
    (s, p, i) => s + distance(p.map((v, c) => v * fits[c].gain + fits[c].offset) as RGB, reference[i]) ** 2,
    0,
  );
}

/** Ô trắng, xám, đen tách nhau ở cả ba kênh. Thiếu sáng thì ô xám và ô đen sát nhau: trên máy thật còn chênh 18 mức dù tem vẫn rõ. */
const stepped = ([light, mid, dark]: RGB[]) => light.every((v, k) => v > mid[k] + 25 && mid[k] > dark[k] + 10);
/** Ô đỏ, vàng, lục, lam đúng sắc. */
const hued = ([, , , red, yellow, green, , , blue]: RGB[], greener = 10) =>
  red[0] >= red[1] + 30 && yellow[1] >= yellow[2] + 24 && green[1] >= green[0] + greener && blue[2] >= blue[0] + 20;
/** Cân theo ô trắng để bỏ sắc của đèn. Chỉ dùng để nhận dạng, không đổi màu được lưu. */
const whitened = (samples: RGB[]) =>
  samples.map((p) => p.map((v, k) => (v * reference[0][k]) / Math.max(1, samples[0][k])) as RGB);
/** Sau khi cân, ô lục ở khung tối nhất trên Sony XQ-AS52 chỉ còn lục hơn đỏ 13 mức. Phép khớp đã chặt nên nới được. */
const TINTED_GREENER = 5;

// Tâm ô 4 mm cách nhau 4,5 mm, viền ngoài 1 mm. Chiếu theo đúng bốn góc tem.
export function sample(image: Raster, corners: Quad, minimum = MIN_STAMP_SIDE) {
  const { data, width: w, height: h } = image;
  if (corners.length !== 4 || data.length !== 4 * w * h) return null;
  const q = orderCorners(corners, w, h);
  if (
    quadProblem(q, w, h) ||
    q.some(([x, y], i) => Math.hypot((q[(i + 1) % 4][0] - x) * w, (q[(i + 1) % 4][1] - y) * h) < minimum)
  )
    return null;
  const map = homographyFrom(
    square,
    q.map(([x, y]) => [x * w, y * h]),
  );
  if (!map) return null;
  const centers: [number, number][] = [];
  const patches: RGB[] = [];
  let bad = false;
  for (let i = 0; i < 9; i++) {
    const values: RGB[] = [];
    const x = 3 + 4.5 * (i % 3),
      y = 3 + 4.5 * Math.floor(i / 3);
    for (let v = -2; v <= 2; v++)
      for (let u = -2; u <= 2; u++) {
        const [a, b] = applyHomography(map, [x + u * 0.44, y + v * 0.44]);
        const j = 4 * (Math.floor(b) * w + Math.floor(a));
        if (data[j + 3] !== 255) return null;
        values.push([data[j], data[j + 1], data[j + 2]]);
      }
    const median = [0, 1, 2].map((k) => values.map((p) => p[k]).sort((a, b) => a - b)[12]) as RGB;
    // Ô cháy kênh, lóa cục bộ hoặc có nhiều điểm khác hẳn màu nền.
    if (values.filter((p) => distance(p, median) > 22 || p.some((c) => c <= 2 || c >= 253)).length > 4) bad = true;
    const [cx, cy] = applyHomography(map, [x, y]);
    centers.push([cx / w, cy / h]);
    patches.push(median);
  }
  // Thử cả 4 hướng và ảnh đối xứng, xếp lại A1..C3 trước khi khớp màu.
  let best = Infinity,
    evened = Infinity,
    samples: RGB[] = [],
    evenedSamples: RGB[] = [];
  for (const direction of [1, -1])
    for (let turn = 0; turn < 4; turn++) {
      const ordered = patches.map((_, i) => {
        let x = ((i % 3) - 1) * direction,
          y = Math.floor(i / 3) - 1;
        for (let n = 0; n < turn; n++) [x, y] = [-y, x];
        return patches[4 + 3 * y + x];
      });
      const loss = ordered.reduce((s, p, i) => s + distance(p, reference[i]) ** 2, 0);
      if (loss < best) {
        best = loss;
        samples = ordered;
      }
      const even = evenedLoss(ordered);
      if (even < evened) {
        evened = even;
        evenedSamples = ordered;
      }
    }
  if (best > 9 * RAW_LIMIT ** 2) {
    if (evened > 9 * EVEN_LIMIT ** 2) return null;
    samples = evenedSamples;
  }
  // Nhận dạng bảng màu độc lập với phép khớp, kể cả khi ô trắng cháy sáng.
  if (!stepped(samples) || !hued(samples)) {
    // Đèn vàng làm ô lục và ô lam mất sắc dù tem rõ: Sony XQ-AS52, ô trắng 180/152/105, ô lam hơn đỏ có 1 mức, mất tem 9 giây.
    // Khi đó chỉ nhận nếu phép khớp đã bù sáng rất sát.
    if (evened > 9 * TINTED_LIMIT ** 2 || !stepped(evenedSamples) || !hued(whitened(evenedSamples), TINTED_GREENER))
      return null;
    samples = evenedSamples;
  }
  return { samples, bad, centers: samples.map((rgb) => centers[patches.indexOf(rgb)]) };
}

export function matchesChart(image: Raster, corners: Quad, minimum = MIN_STAMP_SIDE) {
  return !!sample(image, corners, minimum);
}

function transform(m: number[], r: number, g: number, b: number) {
  return m[0] * r + m[1] * g + m[2] * b + m[3] * 255;
}

// Bình phương tối thiểu có điều chuẩn về ma trận đơn vị để hạn chế khuếch đại nhiễu.
function fit(samples: RGB[], omit = -1) {
  const x = samples.map((p) => [...p.map((v) => v / 255), 1]);
  const dot = (i: number, y: number[]) => x.reduce((s, row, k) => (k === omit ? s : s + row[i] * y[k]), 0);
  const a = x[0].map((_, i) =>
    x[0].map(
      (_, j) =>
        dot(
          i,
          x.map((row) => row[j]),
        ) + (i === j ? 0.005 : 0),
    ),
  );
  return [0, 1, 2].map((c) =>
    solve(
      a,
      x[0].map(
        (_, i) =>
          dot(
            i,
            reference.map((p) => p[c] / 255),
          ) + (i === c ? 0.005 : 0),
      ),
    )!,
  );
}

export function calibrateColor(image: Raster, corners: Quad[]): StampColor {
  if (!corners.length) return noColor('missing');
  return fitSamples(corners.map((q) => sample(image, q)));
}

export function fitSamples(
  readings: (Pick<NonNullable<ReturnType<typeof sample>>, 'samples' | 'bad'> | null)[],
): StampColor {
  if (!readings.length) return noColor('missing');
  const samples: RGB[][] = [];
  for (const s of readings) {
    if (!s || s.bad) return noColor('quality');
    if (samples.some((other) => other.some((p, i) => distance(p, s.samples[i]) > 18))) return noColor('inconsistent');
    samples.push(s.samples);
  }
  const mean = reference.map(
    (p, i) => p.map((_, k) => samples.reduce((v, s) => v + s[i][k], 0) / samples.length) as RGB,
  );
  const matrix = fit(mean);
  if (
    matrix.some((row, i) =>
      row.some(
        (v, k) => !Number.isFinite(v) || (k === i ? v < 0.55 || v > 1.85 : Math.abs(v) > (k === 3 ? 0.22 : 0.4)),
      ),
    )
  )
    return noColor('quality');
  let squared = 0;
  // Kiểm tra chéo từng ô chưa tham gia khớp. Ngưỡng kỹ thuật thử nghiệm theo mức sRGB 8 bit.
  for (const [i, p] of mean.entries()) {
    const holdout = fit(mean, i);
    for (let k = 0; k < 3; k++) {
      if (Math.abs(transform(holdout[k], ...p) - reference[i][k]) > 26) return noColor('quality');
      squared += (transform(matrix[k], ...p) - reference[i][k]) ** 2;
    }
  }
  const rmse = Math.sqrt(squared / 27);
  return rmse > 9 ? noColor('quality') : { version, status: 'estimated', validated: false, matrix, samples, rmse };
}

/** Chỉ áp dụng lên vùng nhớ RGBA tạm đã giải mã, không sửa tệp ảnh. */
export function correctPixels(data: Raster['data'], color?: StampColor) {
  if (color?.status !== 'estimated' || color.version !== version) return;
  const [mr, mg, mb] = color.matrix;
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  for (let j = 0; j < data.length; j += 4) {
    const r = data[j],
      g = data[j + 1],
      b = data[j + 2];
    data[j] = byte(transform(mr, r, g, b));
    data[j + 1] = byte(transform(mg, r, g, b));
    data[j + 2] = byte(transform(mb, r, g, b));
  }
}
