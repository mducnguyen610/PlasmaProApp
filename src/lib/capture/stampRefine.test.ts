// Chạy: node src/lib/capture/stampRefine.test.ts
// Ảnh tem dựng từ bản vẽ 15 mm với phối cảnh, nhòe và ánh sáng lệch. Biết trước bốn góc và diện tích.
import assert from 'node:assert/strict';
import {
  applyHomography,
  buildStampCalibration,
  FIXED_STAMP,
  homographyFrom,
  polygonCm2ByStamp,
  type Quad,
} from '../measure/stampCalibration.ts';
import { colorGrids, inspectCharts } from './colorGrid.ts';
import { stampPreview } from './liveGuidance.ts';
import { LIVE_STAMP_SIDE, MIN_STAMP_SIDE } from './markerQuality.ts';
import { STAMP_SRGB } from './stampColor.ts';
import { refineCorners } from './stampRefine.ts';

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const rgb = (hex: string) => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));
const cells = STAMP_SRGB.map(rgb),
  white = rgb('#F6F6F6'),
  seam = rgb('#101010'),
  skin = rgb('#C68F6B');
type P = [number, number];

/** Mặt phẳng da tính bằng mm, tem ở gốc. Trả ảnh và ánh xạ mm → pixel. */
function photo(size: number, side: number, turn: number, perspective: number) {
  const map = (x: number, y: number): P => {
    const a = x - 7.5,
      b = y - 7.5,
      scale = side / 15;
    const u = (a * Math.cos(turn) - b * Math.sin(turn)) * scale,
      v = (a * Math.sin(turn) + b * Math.cos(turn)) * scale * (1 - 6 * perspective);
    const depth = 1 + (perspective * v) / (15 * scale);
    return [size * 0.7 + u / depth, size * 0.5 + v / depth];
  };
  const plane: P[] = [
    [0, 0],
    [15, 0],
    [15, 15],
    [0, 15],
  ];
  const corners = plane.map(([x, y]) => map(x, y));
  const inverse = homographyFrom(corners, plane)!;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      // Trung bình ánh sáng trên vùng 1,5 pixel như ống kính.
      for (let j = 0; j < 6; j++)
        for (let i = 0; i < 6; i++) {
          const [u, v] = applyHomography(inverse, [x + 0.5 + (i - 2.5) / 4, y + 0.5 + (j - 2.5) / 4]);
          const inside = Math.min(u, v) >= 0 && Math.max(u, v) < 15;
          const border = Math.min(u, v) < 1 || Math.max(u, v) >= 14;
          const color = !inside
            ? skin
            : border
              ? white
              : (u - 1) % 4.5 >= 4 || (v - 1) % 4.5 >= 4
                ? seam
                : cells[3 * Math.floor((v - 1) / 4.5) + Math.floor((u - 1) / 4.5)];
          for (let c = 0; c < 3; c++) sum[c] += color[c] / 36;
        }
      const light = 0.85 + (0.2 * x) / size;
      data.set([...sum.map((v, c) => 255 * encode(v * light * [1, 0.93, 0.82][c])), 255], 4 * (y * size + x));
    }
  return { image: { data, width: size, height: size }, corners, map };
}
const worst = (q: Quad, corners: P[], size: number) =>
  Math.max(...q.map(([x, y]) => Math.min(...corners.map(([u, v]) => Math.hypot(x * size - u, y * size - v)))));

let before = 0,
  after = 0;
const cases = [
  [0, 0],
  [0.3, 0.03],
  [0.8, 0.05],
  [2, 0.03],
  [3.9, 0.05],
];
for (const [turn, perspective] of cases) {
  const { image, corners, map } = photo(400, 62, turn, perspective);
  const [coarse] = colorGrids(image);
  const { stamps, readings } = inspectCharts(image, 400, 400);
  assert.equal(stamps.length, 1);
  assert.equal(readings[0].bad, false);
  const error = worst(stamps[0], corners, 400);
  assert.ok(error < 0.8, 'Góc tem lệch ' + error.toFixed(2) + ' pixel');
  // Hình tròn bán kính 12 mm, tâm cách tâm tem 30 mm.
  const circle = Array.from({ length: 72 }, (_, i): P => {
    const t = (i * Math.PI) / 36;
    const [x, y] = map(7.5 - 30 * Math.cos(turn) + 12 * Math.cos(t), 7.5 + 30 * Math.sin(turn) + 12 * Math.sin(t));
    return [x / 400, y / 400];
  });
  const truth = (36 * 144 * Math.sin(Math.PI / 36)) / 100;
  const area = (q: Quad) =>
    polygonCm2ByStamp(
      circle,
      buildStampCalibration({
        imageId: '',
        corners: q,
        size: FIXED_STAMP,
        imageWidth: 400,
        imageHeight: 400,
        by: '',
        at: '',
      }),
    )!;
  const relative = Math.abs(area(stamps[0]) / truth - 1);
  assert.ok(relative < 0.025, 'Diện tích lệch ' + (100 * relative).toFixed(1) + '%');
  before += Math.abs(area(coarse) / truth - 1) / cases.length;
  after += relative / cases.length;
}
assert.ok(after < before / 2, JSON.stringify({ before, after }));

// Không khớp được thì giữ góc cũ, không kéo góc sang vùng khác.
const flat = { data: new Uint8ClampedArray(400 * 400 * 4).fill(180), width: 400, height: 400 };
const somewhere: Quad = [
  [0.4, 0.4],
  [0.55, 0.4],
  [0.55, 0.55],
  [0.4, 0.55],
];
assert.equal(refineCorners(flat, somewhere), null);

// Khung xem trực tiếp ở khoảng 20 cm: tem khoảng 29 pixel. Chỉ dùng để hướng dẫn, ảnh lưu vẫn cần 36 pixel.
assert.ok(LIVE_STAMP_SIDE < 29 && MIN_STAMP_SIDE === 36);
for (const turn of [0, 0.4, 1.1]) {
  const { image, corners } = photo(384, 30, turn, 0);
  const live = colorGrids(image, LIVE_STAMP_SIDE);
  assert.equal(live.length, 1, 'Khung xem không thấy tem');
  assert.ok(worst(live[0], corners, 384) < 1.5);
  assert.deepEqual(stampPreview(live, [false], 0, image).markers[0].issues, []);
  assert.deepEqual(colorGrids(image), []);
  assert.deepEqual(inspectCharts(image, 384, 384).stamps, []);
}
console.log(
  `PASS tinh chỉnh góc tem: diện tích lệch trung bình ${(100 * before).toFixed(1)}% → ${(100 * after).toFixed(1)}%, tem nhỏ trên khung xem`,
);
