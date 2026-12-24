// @ts-ignore TS5097: Node runs tests directly on TypeScript.
import { applyHomography, homographyFrom, type Quad } from '../stampCalibration.ts';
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
