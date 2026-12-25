// Chạy: node src/lib/capture/aim.test.ts
import assert from 'node:assert/strict';
// @ts-ignore TS5097: kiểm thử bằng Node
import { followAim, startAim, type Aim } from './aim.ts';
// @ts-ignore TS5097
import { chooseAtTap, nothingAtTap, TAP_ID } from '../ai/tap.ts';
// @ts-ignore TS5097
import { V5_ID } from '../ai/v5.ts';
import type { RecognitionResult } from '../ai/result.ts';
import type { Point } from '../imageLabel.ts';

const N = 120;
/** Da phẳng, một vết đỏ tròn tại (cx, cy) bán kính r. */
function frame(cx: number, cy: number, r: number, channels = 4) {
  const data = new Uint8Array(N * N * channels).fill(255);
  for (let i = 0; i < N * N; i++) {
    const inside = Math.hypot((i % N) - cx, Math.floor(i / N) - cy) < r;
    (inside ? [165, 40, 42] : [210, 155, 138]).forEach((v, c) => { data[i * channels + c] = v; });
  }
  return { data, width: N, height: N, channels };
}
const blank = frame(0, 0, 0);

for (const channels of [3, 4]) {
  const step = followAim(startAim([0.45, 0.5], 0), frame(60, 60, 20, channels), [], 100);
  assert.ok(step.aim && step.detection?.found, `Khung ${channels} kênh`);
  assert.ok(Math.abs(step.detection.areaFraction - (Math.PI * 400) / (N * N)) < 0.02);
  assert.ok(Math.hypot(step.aim.point[0] - 0.5, step.aim.point[1] - 0.5) < 0.02, 'Điểm bám về tâm vết');
  assert.ok(step.detection.meanLuma! > 60 && step.detection.meanLuma! < 100 && step.detection.clippedFraction === 0);
}

// Vết trôi dần 40 điểm ảnh: điểm chạm ban đầu đã ra khỏi vết nhưng vẫn bám được.
let aim: Aim | null = startAim([0.3, 0.5], 0);
for (let k = 0; k <= 10; k++) {
  const step = followAim(aim!, frame(36 + 4 * k, 60, 16), [], 300 * k);
  assert.ok(step.detection, `Mất dấu ở khung ${k}`);
  aim = step.aim;
}
assert.ok(Math.abs(aim!.point[0] - 76 / N) < 0.02);

// Vết rời khung: giữ 2 giây rồi trả lại cho dò tự động.
let left: Aim | null = aim;
left = followAim(left!, blank, [], 3300).aim;
left = followAim(left!, blank, [], 3600).aim;
assert.ok(left && left.misses === 2);
assert.equal(followAim(left, blank, [], 5100).aim, null);
assert.equal(followAim(left, frame(76, 60, 16), [], 3900).aim?.misses, 0, 'Thấy lại thì bám tiếp');

// Chạm lên da: báo không có bờ sau 1,5 giây và ít nhất ba lần thử.
let skin: Aim | null = startAim([0.5, 0.5], 0);
skin = followAim(skin, blank, [], 1600).aim;
assert.ok(skin, 'Máy chậm vẫn được thử đủ ba lần');
skin = followAim(skin, blank, [], 1700).aim;
assert.equal(followAim(skin!, blank, [], 1800).aim, null);

// Chạm lên tem thì không coi ô đỏ của tem là vết.
const stamp: [Point, Point, Point, Point] = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]];
assert.equal(followAim(startAim([0.5, 0.5], 0), frame(60, 60, 20), [stamp], 100).detection, null);

const box = (a: number, b: number): Point[] => [[a, a], [b, a], [b, b], [a, b]];
const region = (a: number, b: number): RecognitionResult => ({ ...nothingAtTap(null), modelId: V5_ID, found: true, hull: box(a, b), areaFraction: (b - a) ** 2 });
const v5 = { ...region(0.6, 0.9), alternatives: [region(0.2, 0.4)] };
assert.deepEqual(chooseAtTap(v5, null, [0.3, 0.3])?.hull, box(0.2, 0.4), 'Chọn đúng vùng V5 được chạm');
assert.equal(chooseAtTap(v5, box(0.18, 0.42), [0.3, 0.3])?.modelId, V5_ID, 'Ưu tiên V5 khi hai viền gần bằng nhau');
assert.equal(chooseAtTap(v5, box(0.1, 0.5), [0.3, 0.3])?.modelId, TAP_ID, 'V5 chỉ bắt đốm nhỏ thì dùng viền từ điểm chạm');
assert.equal(chooseAtTap(v5, null, [0.5, 0.5]), null);
// Máy không có V5: chạm trong vùng màu thì dùng vùng đó và ghi rõ nguồn. Chạm ngoài vùng thì không gợi ý.
const color = { ...region(0.2, 0.4), modelId: 'color_mlp_v2' };
const fallback = chooseAtTap(color, null, [0.3, 0.3]);
assert.deepEqual([fallback?.modelId, fallback?.modelVersion, fallback?.hull], [TAP_ID, '1+color_mlp_v2', box(0.2, 0.4)]);
assert.equal(chooseAtTap(color, null, [0.5, 0.5]), null, 'Không đưa viền của bộ dò màu khi điểm chạm nằm ngoài');
assert.equal(chooseAtTap({ ...color, found: false }, null, [0.3, 0.3]), null);
assert.equal(chooseAtTap(color, box(0.25, 0.35), [0.3, 0.3])?.modelVersion, '1', 'Có bờ quanh điểm chạm thì ưu tiên bờ đó');
assert.equal(nothingAtTap(v5).found, false);
console.log('aim: đạt');
