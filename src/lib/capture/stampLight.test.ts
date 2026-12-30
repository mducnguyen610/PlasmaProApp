import assert from 'node:assert/strict';

import { inspectPreview, trackingFrame } from './liveGuidance.ts';
import { assessCapture, lightAdvice, type LightIssue } from './readiness.ts';
import { STAMP_SRGB } from './stampColor.ts';
import { findStamps, stampLight } from './stampLight.ts';

const W = 480,
  H = 640,
  SIDE = 75;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const cells = STAMP_SRGB.map(rgb);
const SKIN = [205, 150, 125],
  DARK_SKIN = [105, 68, 52];
type Stamp = [number, number];

/** Khung xem giả lập: da một màu, tem 15 × 15 mm, ánh sáng nhân theo từng điểm. */
function scene(skin: number[], light: (x: number, y: number) => number, stamps: Stamp[] = [[60, 500]]) {
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let color = skin.map((v) => v + ((((x >> 2) + (y >> 2)) % 2) * 12 - 6));
      const at = stamps.find(([l, t]) => x >= l && x < l + SIDE && y >= t && y < t + SIDE);
      if (at) {
        const u = ((x - at[0]) * 15) / SIDE,
          v = ((y - at[1]) * 15) / SIDE;
        const i = Math.floor((u - 1) / 4.5),
          j = Math.floor((v - 1) / 4.5);
        if (Math.min(u, v) < 1 || Math.max(u, v) >= 14) color = [255, 255, 255];
        else color = u - 1 - i * 4.5 < 4 && v - 1 - j * 4.5 < 4 ? cells[j * 3 + i] : [16, 16, 16];
      }
      const gain = light(x, y) ** (1 / 2.2);
      const k = 4 * (y * W + x);
      for (let c = 0; c < 3; c++) data[k + c] = Math.min(255, Math.round(color[c] * gain));
      data[k + 3] = 255;
    }
  return { data, width: W, height: H };
}
const read = (raster: ReturnType<typeof scene>) => {
  const found = findStamps(raster, 24);
  return { count: found.corners.length, light: stampLight(raster, found, 24) };
};
const issue = (raster: ReturnType<typeof scene>): LightIssue | null | undefined => read(raster).light?.issue;

for (const [name, skin] of [
  ['da sáng', SKIN],
  ['da sẫm', DARK_SKIN],
] as const) {
  const at = (gain: number) => issue(scene(skin, () => gain));
  assert.equal(at(1), null, `${name}: đủ sáng`);
  assert.equal(at(0.5), null, `${name}: giảm nửa ánh sáng vẫn đủ`);
  assert.equal(at(0.25), 'dark', `${name}: hơi tối`);
  assert.equal(at(0.08), 'too_dark', `${name}: quá tối`);
}
assert.equal(issue(scene(DARK_SKIN, () => 3)), 'too_bright', 'ô trắng và ô xám cùng quá sáng');

// Tem nằm trong bóng, rồi vết nằm trong bóng.
const shade = (cx: number, cy: number, r: number) => (x: number, y: number) =>
  1 - 0.95 * Math.exp(-((Math.hypot(x - cx, y - cy) / r) ** 2));
const shadedStamp = read(scene(SKIN, shade(97, 537, 90)));
assert.deepEqual([shadedStamp.count, shadedStamp.light?.issue], [1, 'uneven'], 'tem trong bóng vẫn tìm được');
assert.equal(issue(scene(SKIN, shade(240, 320, 170))), 'uneven', 'vết trong bóng');
assert.match(lightAdvice('uneven'), /^Tem hoặc vết bị bóng che/);

// Hai tem, một tem trong bóng.
const two: Stamp[] = [
  [60, 500],
  [340, 60],
];
assert.equal(issue(scene(SKIN, () => 1, two)), null);
assert.equal(read(scene(SKIN, () => 0.1, two)).count, 2, 'khung tối vẫn tìm đủ hai tem');

// Không có tem: chỉ kết luận khi khung cháy sáng.
assert.equal(read(scene(SKIN, () => 0.1, [])).light, null);
assert.deepEqual(read(scene(SKIN, () => 6, [])).light, { issue: 'too_bright', read: false });
assert.equal(read(scene(SKIN, () => 1, [])).count, 0);

// Vết tối màu không còn bị coi là thiếu sáng khi tem cho thấy đủ sáng. Chói tại vết vẫn được báo.
const check = (meanLuma: number, clippedFraction: number, stamp: ReturnType<typeof read>['light']) =>
  assessCapture({ wound: { found: true, meanLuma, clippedFraction }, woundAt: 0, now: 10, stamp }).find(
    (c) => c.key === 'light',
  )?.issue;
const lit = { issue: null, read: true };
assert.deepEqual([check(25, 0, null), check(25, 0, lit), check(25, 0.15, lit)], ['too_dark', undefined, 'glare']);
assert.equal(check(140, 0, { issue: 'too_dark', read: true }), 'too_dark', 'tem cho mức sáng, không phải vết');
const dim = trackingFrame({ ...scene([20, 16, 14], () => 1), channels: 4 });
assert.equal(inspectPreview(dim, null, 0)?.quality.code, 'dark');
assert.notEqual(inspectPreview(dim, null, 0, [], true)?.quality.code, 'dark');
console.log('đo sáng bằng tem: đạt');
