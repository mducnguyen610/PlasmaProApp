import assert from 'node:assert/strict';
import { holdProgress, inspectPreview, markerHint, movement, outlinePath } from './liveGuidance.ts';
import type { Quad } from '../stampCalibration';

assert.deepEqual(
  [0, 1, 2, 3, 4].map((i) => movement(false, i, 0)),
  [null, 'trái', 'phải', 'lên', 'xuống'],
);
assert.deepEqual(
  [0, 1, 2, 3].map((e) => movement(true, 1, e)),
  ['phải', 'xuống', 'trái', 'lên'],
);
assert.equal(movement(true, 0, 0), null);

const marker: Quad = [
  [0.3, 0.3],
  [0.7, 0.3],
  [0.7, 0.7],
  [0.3, 0.7],
];
assert.equal(markerHint([marker], false), undefined);
assert.match(markerHint([marker], true)!, /lóa/);
assert.match(markerHint([[[0, 0.3], ...marker.slice(1)] as Quad], false)!, /mép/);
assert.match(
  markerHint(
    [
      [
        [0.3, 0.3],
        [0.7, 0.3],
        [0.7, 0.5],
        [0.3, 0.5],
      ],
    ],
    false,
  )!,
  /méo/,
);

function frame(pixel: (x: number, y: number) => number, channels = 4) {
  const data = new Uint8Array(96 * 96 * channels);
  for (let i = 0; i < 96 * 96; i++) {
    const value = pixel(i % 96, Math.floor(i / 96));
    data.fill(value, i * channels, (i + 1) * channels);
  }
  return { data, width: 96, height: 96, channels };
}
const texture = frame((x, y) => (((x >> 2) + (y >> 2)) % 2 ? 80 : 160));
const first = inspectPreview(texture, null, 100)!;
const next = inspectPreview(texture, first, 600)!;
const quiet = inspectPreview(texture, next, 1100)!;
assert.equal(holdProgress(null, 1100), 0);
assert.equal(holdProgress(first, 100), 0);
assert.ok(holdProgress(next, 600) > 0 && holdProgress(next, 600) < 1);
assert.equal(holdProgress(quiet, 1100), 1);
assert.equal(holdProgress(quiet, 2000), 0);
assert.equal(holdProgress(inspectPreview(texture, quiet, 2000), 2000), 0);
assert.equal(
  inspectPreview(
    frame((x, y) => (x > 48 ? 60 : 140)),
    quiet,
    1500,
  )?.since,
  1500,
);
assert.equal(inspectPreview({ ...texture, channels: 3 }, null, 0), null);
assert.match(
  inspectPreview(
    frame(() => 8, 3),
    null,
    0,
  )!.hint!,
  /tối/,
);
assert.match(
  inspectPreview(
    frame(() => 251),
    null,
    0,
  )!.hint!,
  /quá sáng/,
);
assert.match(
  inspectPreview(
    frame(() => 100),
    null,
    0,
  )!.hint!,
  /lấy nét/,
);
const glare = frame((x, y) => (x > 36 && x < 60 && y > 36 && y < 60 ? 246 : 120));
assert.match(inspectPreview(glare, null, 0)!.hint!, /lóa/);
assert.doesNotMatch(inspectPreview(glare, null, 0, [marker])!.hint ?? '', /lóa/);
assert.equal(outlinePath(frame(() => 90)), '');
const original = glare.data.slice();
assert.match(outlinePath(glare), /^M/);
assert.deepEqual(glare.data, original);
console.log('PASS hướng máy, mất tín hiệu, độ ổn định, ánh sáng, tem và lớp viền');
