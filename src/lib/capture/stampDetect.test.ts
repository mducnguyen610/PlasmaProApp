import assert from 'node:assert/strict';
import { FIXED_STAMP, stampFromInput } from '../stampCalibration.ts';
import { detectStamp, STAMP_DETECTOR } from './stampDetect.ts';

const W = 400, H = 260;
function scene() {
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < rgba.length; i += 4) rgba.set([205, 170, 150, 255], i);
  function draw(cx: number, cy: number, angle: number, side = 50, rect = false) {
    const a = angle * Math.PI / 180;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const u = dx * Math.cos(a) + dy * Math.sin(a), v = dy * Math.cos(a) - dx * Math.sin(a);
      if (Math.abs(u) < side / 2 && Math.abs(v) < side / (rect ? 4 : 2)) rgba.set([244, 243, 242, 255], 4 * (y * W + x));
    }
    return rgba;
  }
  return { draw, rgba };
}
for (const angle of [0, 20, 45, 75, 90]) {
  // Tem 15 mm chiếm 30 px nếu tem 25 mm chiếm 50 px ở cùng khoảng cách.
  assert.equal(detectStamp(scene().draw(300, 100, angle, 30), W, H).status, 'found');
  const result = detectStamp(scene().draw(300, 100, angle), W, H);
  assert.equal(result.status, 'found');
  if (result.status !== 'found') throw Error('Thiếu tem');
  for (const [x, y] of result.corners) assert.ok(Math.abs(Math.hypot(x * W - 300, y * H - 100) - 25 * Math.SQRT2) < 2);
  const saved = stampFromInput('image', { kind: 'stamp', size: FIXED_STAMP, detector: STAMP_DETECTOR, corners: result.corners, imageWidth: W, imageHeight: H }, 'doctor', 'now');
  assert.equal(saved.method, 'automatic');
  assert.equal(saved.detector, STAMP_DETECTOR);
  assert.equal(saved.size?.kind, '15x15');
  assert.ok(saved.homography);
  assert.equal(saved.status, 'stamp_unvalidated');
  assert.equal(saved.methodValidated, false);
}
const pair = scene();
pair.draw(80, 100, 10);
const multi = detectStamp(pair.draw(300, 100, 20), W, H);
assert.equal(multi.status, 'multiple');
assert.equal(multi.candidates.length, 2);
for (const image of [scene().rgba, scene().draw(5, 50, 0), scene().draw(50, 50, 0, 8), scene().draw(60, 60, 0, 60, true)]) {
  assert.equal(detectStamp(image, W, H).status, 'missing');
}
assert.equal(detectStamp(new Uint8Array(4), W, H).status, 'error');
