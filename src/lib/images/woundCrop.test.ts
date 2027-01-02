// Chạy: node src/lib/images/woundCrop.test.ts
// Khung ảnh nhỏ của phiếu: vết luôn thấy trọn, không có viền thì hiện cả ảnh.
import assert from 'node:assert/strict';

import { cropToWound, fillWidth } from './woundCrop.ts';

const box = (x0: number, y0: number, x1: number, y1: number) =>
  [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ] as [number, number][];

// Không có viền: hiện cả ảnh, căn giữa.
const plain = cropToWound(null, 0.75, 128, 138, 'edge');
assert.ok(plain.width <= 128 && plain.height <= 138 + 1e-9 && plain.left >= 0 && plain.top >= 0);

// Có viền: hộp bao vết luôn nằm trọn trong khung ở mọi vị trí và mọi vùng nhìn.
for (const o of [box(0.3, 0.3, 0.6, 0.7), box(0, 0, 0.2, 0.1), box(0.8, 0.85, 1, 1), box(0, 0, 1, 1)])
  for (const ratio of [0.75, 4 / 3])
    for (const reach of ['edge', 'wound', 'skin'] as const)
      for (const [w, h] of [
        [128, 138],
        [96, 116],
        [358, 280],
      ]) {
        const at = cropToWound(o, ratio, w, h, reach);
        assert.ok(Math.abs(at.width / at.height - ratio) < 1e-9);
        assert.ok(at.left + o[0][0] * at.width >= -1e-6 && at.left + o[2][0] * at.width <= w + 1e-6);
        assert.ok(at.top + o[0][1] * at.height >= -1e-6 && at.top + o[2][1] * at.height <= h + 1e-6);
      }

// Hỏi về bờ thì gần hơn, hỏi về da quanh vết thì xa hơn.
const o = box(0.4, 0.4, 0.6, 0.6);
const width = (r: 'edge' | 'wound' | 'skin') => cropToWound(o, 0.75, 128, 138, r).width;
assert.ok(width('edge') > width('wound') && width('wound') > width('skin'));
console.log('woundCrop: đạt');

// Ảnh tràn thẻ: viền và tem luôn thấy trọn, trải hết bề ngang khi vừa chiều cao.
for (const o of [
  box(0.45, 0.45, 0.75, 0.75),
  box(0, 0, 0.2, 0.1),
  box(0.3, 0.85, 1, 1),
  box(0.4, 0.05, 0.6, 0.95),
  null,
])
  for (const tem of [[], [box(0.7, 0.7, 0.9, 0.85)], [box(0.1, 0.05, 0.2, 0.12), box(0.8, 0.9, 0.95, 1)]])
    for (const ratio of [0.75, 4 / 3])
      for (const [w, h] of [
        [358, 268],
        [288, 188],
      ]) {
        const at = fillWidth(o, tem, ratio, w, h);
        assert.ok(Math.abs(at.width / at.height - ratio) < 1e-9 && at.width <= w + 1e-6);
        for (const [x, y] of [...(o ?? box(0.25, 0.3, 0.75, 0.7)), ...tem.flat()]) {
          assert.ok(at.left + x * at.width >= -1e-6 && at.left + x * at.width <= w + 1e-6);
          assert.ok(at.top + y * at.height >= -1e-6 && at.top + y * at.height <= h + 1e-6);
        }
      }
assert.equal(fillWidth(box(0.45, 0.45, 0.75, 0.75), [], 0.75, 358, 268).width, 358);
