import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
// @ts-ignore TS5097
import { seedContour, adjustContour, sharedShare } from './seedContour.ts';
// @ts-ignore TS5097
import { pointInPolygon, type Point } from '../captureSteps.ts';
// @ts-ignore TS5097
import { polygonArea, selfIntersects } from '../tissueRegions.ts';

const pixels = new Uint8Array(240 * 180 * 4);
function rect(x: number, y: number, w: number, h: number, rgb: number[]) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) pixels.set([...rgb, 255], 4 * (240 * j + i));
}
const seed: Point = [0.4, 0.5];
rect(0, 0, 240, 180, [210, 155, 138]);
assert.equal(seedContour(pixels, 240, 180, seed), null);
assert.equal(seedContour(pixels, 240, 180, [NaN, 0.3]), null);
assert.equal(seedContour(pixels, 480, 360, seed), null);
rect(58, 41, 104, 95, [218, 142, 140]);
rect(75, 55, 40, 70, [165, 30, 35]);
rect(115, 95, 32, 30, [165, 30, 35]);
rect(178, 50, 40, 60, [165, 30, 35]);
const poly = seedContour(pixels, 240, 180, seed);
assert.ok(poly && poly.length <= 32 && !selfIntersects(poly));
assert.ok(pointInPolygon(seed, poly) && pointInPolygon([0.56, 0.61], poly));
assert.ok(!pointInPolygon([0.55, 0.4], poly), 'Giữ chỗ lõm');
assert.ok(!pointInPolygon([0.27, 0.5], poly), 'Bỏ quầng hồng');
assert.ok(!pointInPolygon([0.8, 0.5], poly), 'Bỏ vùng rời');
rect(0, 65, 80, 40, [165, 30, 35]);
assert.equal(seedContour(pixels, 240, 180, seed), null, 'Vùng chạm mép ảnh');

const square: Point[] = [
  [0.2, 0.2],
  [0.8, 0.2],
  [0.8, 0.8],
  [0.2, 0.8],
];
for (const op of ['add', 'remove'] as const) {
  const tap: Point = [op === 'add' ? 0.85 : 0.75, 0.5];
  const fixed = adjustContour(square, tap, op, 1.3, seed);
  assert.ok(fixed && !selfIntersects(fixed));
  assert.equal(pointInPolygon(tap, fixed), op === 'add');
  assert.equal(polygonArea(fixed) > polygonArea(square), op === 'add');
  assert.ok(pointInPolygon(seed, fixed));
  assert.equal(adjustContour(square, tap, op === 'add' ? 'remove' : 'add', 1.3, seed), null);
}
assert.equal(adjustContour(square, [0.72, 0.5], 'remove', 1, [0.76, 0.5]), null);
assert.equal(square.length, 4, 'Không sửa mảng dùng để hoàn tác');

// Kiểm tra hồi quy trên ảnh minh họa gót chân, không phải nhãn chuẩn lâm sàng.
const heel = jpeg.decode(readFileSync(new URL('../../../assets/public-wounds/wound_main-1219.jpg', import.meta.url)));
const contour = seedContour(heel.data, heel.width, heel.height, [0.49, 0.51]);
assert.ok(contour && pointInPolygon([0.49, 0.51], contour));
assert.ok(!pointInPolygon([0.27, 0.71], contour) && !pointInPolygon([0.72, 0.52], contour));
// Viền được nhiều lần thử cùng cho ra có độ trùng cao hơn viền lạc.
const box = (a: number, b: number): Point[] => [[a, a], [b, a], [b, b], [a, b]];
const share = sharedShare([box(0.2, 0.8), box(0.22, 0.8), box(0.2, 0.4)], 120, 160);
assert.ok(share[0] > share[2] && share[1] > share[2]);
assert.deepEqual(sharedShare([box(0.2, 0.8)], 160, 160), [0]);
console.log('seedContour: đạt');
