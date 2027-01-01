import { applyHomography, homographyFrom, type Quad } from '../measure/stampCalibration.ts';
import type { Raster } from './stampColor';

/** Cạnh tem nhỏ nhất (pixel) để đo và lấy mẫu màu trên ảnh đã lưu. */
export const MIN_STAMP_SIDE = 36;
/**
 * Khung xem trực tiếp chỉ có cạnh ngắn 384 pixel. Ở cách 20 cm, tem 15 mm còn khoảng 29 pixel.
 * Chỉ dùng để hướng dẫn. Ảnh đã lưu vẫn phải đạt MIN_STAMP_SIDE.
 */
export const LIVE_STAMP_SIDE = 24;

// Use pixel distances even for a non-square raster. All corners must follow the perimeter.
export function markerGeometry(corners: Quad, width = 1, height = 1) {
  const points = corners.map(([x, y]) => [x * width, y * height]);
  const sides = points.map(([x, y], i) => [points[(i + 1) % 4][0] - x, points[(i + 1) % 4][1] - y]);
  const lengths = sides.map(([x, y]) => Math.hypot(x, y));
  const minSide = Math.min(...lengths);
  const sideRatio = minSide / Math.max(...lengths, Number.EPSILON);
  const turns = sides.map(([x, y], i) => {
    const [u, v] = sides[(i + 1) % 4];
    return (Math.atan2(x * v - y * u, x * u + y * v) * 180) / Math.PI;
  });
  const valid =
    minSide > 0 &&
    turns.every((t) => Number.isFinite(t) && Math.abs(t) < 179.99 && Math.sign(t) === Math.sign(turns[0]) && t !== 0);
  const maxAngleErrorDeg = valid ? Math.max(...turns.map((t) => Math.abs(90 - Math.abs(t)))) : null;
  const diagonal = (i: number) => Math.hypot(points[i][0] - points[i + 2][0], points[i][1] - points[i + 2][1]);
  const diagonalRatio = Math.min(diagonal(0), diagonal(1)) / Math.max(diagonal(0), diagonal(1), Number.EPSILON);
  return {
    valid,
    minSide,
    sideRatio,
    diagonalRatio,
    maxAngleErrorDeg,
    skew: !valid || sideRatio < 0.72 || diagonalRatio < 0.78 || (maxAngleErrorDeg ?? 90) > 20,
  };
}

// Check the four observed interior seams independently of the fitted outer corners.
// Distances in the rectified 15 mm design are for alignment only.
export function seamQuality(image: Raster, corners: Quad, minimum = MIN_STAMP_SIDE) {
  const { width: w, height: h, data } = image;
  const { valid, minSide } = markerGeometry(corners, w, h);
  if (!valid || minSide < minimum || data.length !== 4 * w * h) return null;
  const map = homographyFrom(
    [
      [0, 0],
      [15, 0],
      [15, 15],
      [0, 15],
    ],
    corners.map(([x, y]) => [x * w, y * h]),
  );
  if (!map) return null;
  const light = (x: number, y: number) => {
    const [u, v] = applyHomography(map, [x, y]);
    if (!(u >= 0 && u < w && v >= 0 && v < h)) return NaN;
    const j = 4 * (Math.floor(v) * w + Math.floor(u));
    return (data[j] + 2 * data[j + 1] + data[j + 2]) / 4;
  };
  let resolved = 0,
    minSupport = 9;
  const contrasts: number[] = [];
  for (const vertical of [true, false])
    for (const a of [5.25, 9.75]) {
      let support = 0;
      for (const b of [3, 7.5, 12])
        for (const off of [-0.8, 0, 0.8]) {
          const read = (d: number) => (vertical ? light(a + d, b + off) : light(b + off, a + d));
          // Compare the dark line with the darker adjacent cell to discount mere colour transitions.
          const contrast = Math.min(read(-1.1), read(1.1)) - Math.min(read(-0.2), read(0), read(0.2));
          if (!Number.isFinite(contrast)) return null;
          contrasts.push(contrast);
          if (contrast >= 18) support++;
        }
      resolved += support;
      minSupport = Math.min(minSupport, support);
    }
  contrasts.sort((a, b) => a - b);
  return {
    support: resolved / 36,
    weakest: minSupport / 9,
    medianContrast: (contrasts[17] + contrasts[18]) / 2,
    unclear: resolved <= 18 || minSupport < 3,
  };
}

/** Độ sáng tuyến tính, để tỷ lệ khe trên ô không đổi khi ảnh tối hơn hay sáng hơn. */
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);

/**
 * Lớp sáng phủ đều lên ảnh, suy từ ô trắng và ô đen của tem vì hai màu in đã biết. Hai ô rộng 4 mm nên số này gần như không
 * đổi khi ảnh nhòe, khác với khe rộng 0,5 mm.
 */
export function stampVeil(white: number[], black: number[], printed: { white: number[]; black: number[] }) {
  const light = ([r, g, b]: number[]) =>
    0.2126 * LINEAR[Math.round(r)] + 0.7152 * LINEAR[Math.round(g)] + 0.0722 * LINEAR[Math.round(b)];
  const high = light(printed.white),
    low = light(printed.black);
  const gain = (light(white) - light(black)) / (high - low);
  return Math.max(0, light(black) - gain * low);
}

/** Đọc độ sáng tuyến tính tại một điểm trên tem, tọa độ tính bằng mm. null: bốn góc không dựng được. */
function stampLightAt(image: Raster, corners: Quad): ((x: number, y: number) => number) | null {
  const { width: w, height: h, data } = image;
  const map = homographyFrom(
    [
      [0, 0],
      [15, 0],
      [15, 15],
      [0, 15],
    ],
    corners.map(([x, y]) => [x * w, y * h]),
  );
  if (!map) return null;
  const pixel = (x: number, y: number) => {
    const j = 4 * (y * w + x);
    return 0.2126 * LINEAR[data[j]] + 0.7152 * LINEAR[data[j + 1]] + 0.0722 * LINEAR[data[j + 2]];
  };
  return (x, y) => {
    const [u, v] = applyHomography(map, [x, y]);
    const i = Math.floor(u - 0.5),
      j = Math.floor(v - 0.5);
    if (!(i >= 0 && j >= 0 && i < w - 1 && j < h - 1)) return NaN;
    const a = u - 0.5 - i,
      b = v - 0.5 - j;
    return (
      (pixel(i, j) * (1 - a) + pixel(i + 1, j) * a) * (1 - b) +
      (pixel(i, j + 1) * (1 - a) + pixel(i + 1, j + 1) * a) * b
    );
  };
}

/**
 * Độ sâu của khe đen trên tem, 1 là đen hẳn so với hai ô bên cạnh. Khe luôn rộng 0,5 mm nên ảnh nhòe hoặc rung làm khe nhạt đi,
 * không phụ thuộc màu da hay loại vết. Lấy hướng nhạt hơn vì ảnh rung chỉ nhòe theo một hướng.
 * veil: lớp sáng phủ đều lên ảnh (stampVeil). Không trừ lớp này thì ảnh bạc màu mà nét bị coi là ảnh nhòe.
 */
export function seamDepth(image: Raster, corners: Quad, veil = 0): number | null {
  const light = stampLightAt(image, corners);
  if (!light) return null;
  const directions = [true, false].map((vertical) => {
    const depths: number[] = [];
    for (const seam of [5.25, 9.75])
      for (const cell of [3, 7.5, 12])
        for (let k = -4; k <= 4; k++) {
          const along = cell + k * 0.35;
          const read = (d: number) => (vertical ? light(seam + d, along) : light(along, seam + d));
          const beside = (read(-1.6) + read(1.6)) / 2 - veil;
          const line = Math.max(0, Math.min(...[-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3].map(read)) - veil);
          if (beside > 0) depths.push(1 - line / beside);
        }
    depths.sort((a, b) => a - b);
    return depths.length ? depths[depths.length >> 1] : NaN;
  });
  const depth = Math.min(...directions);
  return Number.isFinite(depth) ? depth : null;
}

/** Hàm sai số, xấp xỉ Abramowitz và Stegun 7.1.25, lệch dưới 0,001 ở x không âm. */
const erf = (x: number) => 1 - 1 / (1 + 0.278393 * x + 0.230389 * x ** 2 + 0.000972 * x ** 3 + 0.078108 * x ** 4) ** 4;

/**
 * Độ sâu khe mà riêng độ nhòe của ảnh cho phép, suy từ bề rộng cạnh giữa viền trắng và các ô màu.
 * Đèn phản trên mặt tem làm khe nhạt đi không đều nên seamDepth thấp dù ảnh nét. Bề rộng cạnh thì không đổi khi có lóa.
 * Lấy hướng nhòe hơn, và trong mỗi hướng lấy mức 70% để vài cạnh đọc lệch không làm ảnh nhòe thành nét. null: không đủ cạnh tương phản để đo.
 */
export function edgeDepth(image: Raster, corners: Quad): number | null {
  const light = stampLightAt(image, corners);
  if (!light) return null;
  const STEP = 0.05;
  const widths = [true, false].map((vertical) => {
    const found: number[] = [];
    for (const far of [false, true])
      for (const cell of [3, 7.5, 12])
        for (let k = -3; k <= 3; k++) {
          // d âm: viền trắng. d dương: trong ô màu.
          const read = (d: number) => {
            let sum = 0;
            for (let m = -2; m <= 2; m++) {
              const across = far ? 14 - d : 1 + d,
                along = cell + k * 0.45 + m * 0.08;
              sum += vertical ? light(across, along) : light(along, across);
            }
            return sum / 5;
          };
          const border = (read(-0.7) + read(-0.55)) / 2,
            inside = (read(0.8) + read(1) + read(1.2)) / 3;
          if (!(border > 0) || !(border - inside > 0.35 * border)) continue;
          const cross = (level: number) => {
            let before = read(-0.7);
            for (let d = -0.7 + STEP; d <= 1; d += STEP) {
              const value = read(d);
              if (value <= level) return d - STEP * ((level - value) / Math.max(1e-9, before - value));
              before = value;
            }
            return NaN;
          };
          const drop = border - inside;
          const width = cross(border - 0.8 * drop) - cross(border - 0.2 * drop);
          if (width >= 0) found.push(width);
        }
    found.sort((a, b) => a - b);
    return found.length >= 8 ? found[Math.floor(found.length * 0.7)] : NaN;
  });
  const width = Math.max(...widths);
  if (!Number.isFinite(width)) return null;
  // Cạnh nhòe Gauss có bề rộng 20-80% bằng 1,683 sigma. Khe rộng 0,5 mm nhòe cùng mức đó còn sâu erf(0,25 / (sigma căn 2)).
  return erf(0.25 / (Math.SQRT2 * Math.max(1e-6, width / 1.683)));
}
