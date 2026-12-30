import assert from 'node:assert/strict';
import { centerCrop, cropFrame, SQUARE_RATIO, WHOLE_RATIO } from './square.ts';

assert.deepEqual(centerCrop(4032, 3024, SQUARE_RATIO), { originX: 504, originY: 0, width: 3024, height: 3024 });
assert.deepEqual(centerCrop(900, 1601, SQUARE_RATIO), { originX: 0, originY: 350, width: 900, height: 900 });
assert.throws(() => centerCrop(0, 512, SQUARE_RATIO));
assert.throws(() => centerCrop(512, NaN, WHOLE_RATIO));
// Ảnh cảm biến 4:3 cầm dọc giữ nguyên mọi điểm ảnh, ảnh 16:9 chỉ cắt hai đầu.
assert.deepEqual(centerCrop(3024, 4032, WHOLE_RATIO), { originX: 0, originY: 0, width: 3024, height: 4032 });
assert.deepEqual(centerCrop(512, 683, WHOLE_RATIO), { originX: 0, originY: 0, width: 512, height: 683 });
assert.deepEqual(centerCrop(1080, 1920, WHOLE_RATIO), { originX: 0, originY: 240, width: 1080, height: 1440 });
assert.deepEqual(centerCrop(900, 900, WHOLE_RATIO), { originX: 112, originY: 0, width: 675, height: 900 });
const data = Uint8Array.from({ length: 24 }, (_, i) => i);
assert.deepEqual(
  [...cropFrame({ width: 4, height: 2, data, channels: 3 }, SQUARE_RATIO).data],
  [3, 4, 5, 6, 7, 8, 15, 16, 17, 18, 19, 20],
);
assert.deepEqual(cropFrame({ width: 2, height: 4, data, channels: 3 }, SQUARE_RATIO).data, data.slice(6, 18));
const frame = { width: 2, height: 2, data: data.slice(0, 12), channels: 3 };
assert.equal(cropFrame(frame, SQUARE_RATIO), frame);
