import assert from 'node:assert/strict';
import { squareCrop, squareFrame, squareIntrinsics } from './square.ts';

assert.deepEqual(squareCrop(4032, 3024), { originX: 504, originY: 0, width: 3024, height: 3024 });
assert.deepEqual(squareCrop(900, 1601), { originX: 0, originY: 350, width: 900, height: 900 });
assert.throws(() => squareCrop(0, 512));
assert.throws(() => squareCrop(512, NaN));
const k = { width: 400, height: 300, fx: 360, fy: 350, cx: 205, cy: 149 };
assert.deepEqual(squareIntrinsics(k, 800, 600), { width: 600, height: 600, fx: 720, fy: 700, cx: 310, cy: 298 });
const data = Uint8Array.from({ length: 24 }, (_, i) => i);
assert.deepEqual([...squareFrame({ width: 4, height: 2, data, channels: 3 }).data], [3,4,5,6,7,8,15,16,17,18,19,20]);
assert.deepEqual(squareFrame({ width: 2, height: 4, data, channels: 3 }).data, data.slice(6,18));
const frame = { width: 2, height: 2, data: data.slice(0,12), channels: 3 };
assert.equal(squareFrame(frame), frame);
