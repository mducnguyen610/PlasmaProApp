import assert from 'node:assert/strict';

import { inspectPreview, trackingFrame } from './liveGuidance.ts';
import { assessCapture, lightAdvice, type LightIssue } from './readiness.ts';
import { sample, STAMP_SRGB } from './stampColor.ts';
import { findStamps, inspectCharts } from './colorGrid.ts';
import { evaluateCandidates, evaluatePixels, shrink, withStamps } from './quality.ts';
import { stampLight } from './stampLight.ts';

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
  assert.equal(at(0.25), null, `${name}: bằng mức Sony chụp trong phòng, ảnh vẫn nét`);
  assert.equal(at(0.2), 'dark', `${name}: hơi tối`);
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

// Ga, gạc trắng quanh vết không phải là bóng che. Bóng che thật trên nền trắng vẫn được báo.
const onCloth = (light: (x: number, y: number) => number) => {
  const raster = scene(SKIN, light);
  for (let y = 0; y < 400; y++)
    for (let x = 0; x < W; x++)
      if (Math.hypot(x - 240, y - 320) > 90)
        for (let c = 0; c < 3; c++) raster.data[4 * (y * W + x) + c] = Math.min(255, 235 * light(x, y) ** (1 / 2.2));
  return raster;
};
assert.equal(issue(onCloth(() => 0.8)), null, 'nền trắng không bị báo bóng che');
assert.equal(issue(onCloth(shade(97, 537, 90))), 'uneven', 'tem trong bóng cạnh nền trắng');

// Tem in trên giấy trắng sáng hơn ô trắng của tem, máy Sony: 34/34 khung bị báo bóng che dù không có bóng trên tem.
const onPaper = (light: (x: number, y: number) => number) => {
  const raster = scene([250, 240, 222], light);
  for (let y = 500; y < 500 + SIDE; y++)
    for (let x = 60; x < 60 + SIDE; x++) for (let c = 0; c < 3; c++) raster.data[4 * (y * W + x) + c] *= 0.78;
  return raster;
};
const paper = read(onPaper(() => 0.85));
assert.deepEqual([paper.count, paper.light?.issue], [1, null], 'giấy sáng hơn tem không phải bóng che');
assert.equal(
  issue(onPaper((x, y) => 1 - 0.8 * (1 - shade(97, 537, 110)(x, y)))),
  'uneven',
  'tem trong bóng trên giấy trắng',
);
// Tem dán trên da, cạnh đó là ga trắng sáng hơn ô trắng của tem.
const besideCloth = scene(SKIN, () => 0.6);
for (let k = 0; k < 400 * W * 4; k++) if (k % 4 < 3) besideCloth.data[k] = 250;
assert.notEqual(issue(besideCloth), 'uneven', 'da quanh tem sẫm hơn ga trắng không phải bóng che');
const edgeShadow = (x: number) => (x > 400 ? 0.3 : 0.85);
assert.equal(issue(onPaper(edgeShadow)), null, 'bóng ở mép giấy, không chạm tem');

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
assert.equal(read(scene(SKIN, () => 0.45)).light?.room, true, 'còn chỗ để tăng sáng');
assert.equal(read(scene(SKIN, () => 1)).light?.room, false);
const lit = { issue: null, read: true };
assert.deepEqual([check(25, 0, null), check(25, 0, lit), check(25, 0.15, lit)], ['too_dark', undefined, 'glare']);
assert.equal(check(140, 0, { issue: 'too_dark', read: true }), 'too_dark', 'tem cho mức sáng, không phải vết');
const dim = trackingFrame({ ...scene([20, 16, 14], () => 1), channels: 4 });
assert.equal(inspectPreview(dim, null, 0)?.quality.code, 'dark');
assert.notEqual(inspectPreview(dim, null, 0, [], true)?.quality.code, 'dark');
// Ảnh đã chụp: tem đọc được cả khi ảnh tối, màu lưu lại vẫn là màu của ảnh gốc.
type Scene = ReturnType<typeof scene>;
const inspect = (raster: Scene) => inspectCharts(raster, W, H);
const photoLit = inspect(scene(SKIN, () => 1)),
  photoDim = inspect(scene(DARK_SKIN, () => 0.1));
assert.equal(photoLit.stamps.length, 1);
assert.equal(photoDim.stamps.length, 1, 'ảnh tối vẫn đọc được tem');
assert.ok(
  photoDim.stamps[0].every(
    (p, i) => Math.hypot((p[0] - photoLit.stamps[0][i][0]) * W, (p[1] - photoLit.stamps[0][i][1]) * H) < 1.5,
  ),
);
assert.ok(Math.abs(photoDim.readings[0].samples[0][0] - 239 * 0.1 ** (1 / 2.2)) < 4, 'không lưu màu của bản làm sáng');
assert.equal(photoDim.color.status, 'unavailable', 'quá tối thì không hiệu chỉnh màu');

// Vết keo đen quanh tem, phía trên chỉ rộng 1 mm rồi tới giấy trắng: bước keo sang giấy mạnh hơn bước ô màu sang viền tem.
// Ô xám và ô đen nhạt như ảnh thật. Sony XQ-AS52 trượt 6 khung và 1 ảnh liền vì bắt nhầm mép keo.
for (const top of [0.6, 0.8, 1])
  for (const glue of [60, 35]) {
    const glued = scene([0, 0, 0], () => 1, [[200, 300]]);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const u = ((x - 200) * 15) / SIDE,
          v = ((y - 300) * 15) / SIDE;
        const stamp = Math.min(u, v) >= 0 && Math.max(u, v) < 15;
        const around = u >= -2.5 && u < 17.5 && v >= -top && v < 17.5;
        const k = 4 * (y * W + x);
        for (let c = 0; c < 3; c++)
          glued.data[k + c] = stamp
            ? [0.96, 0.88, 0.8][c] * (45 + glued.data[k + c] * 0.44)
            : around
              ? glue
              : [160, 152, 144][c];
      }
    const { corners, blurred } = findStamps(blur(glued, 1), 24);
    assert.equal(corners.length, 1, `keo ${glue}, rộng ${top} mm phía trên tem`);
    assert.equal(blurred[0], false);
    const off = Math.max(
      ...[0, 1, 2, 3].map((i) =>
        Math.hypot(corners[0][i][0] * W - 200 - (i % 3 ? SIDE : 0), corners[0][i][1] * H - 300 - (i > 1 ? SIDE : 0)),
      ),
    );
    assert.ok(off < 2.5, `góc tem lệch ${off} điểm`);
  }

// Đèn vàng, tem trong bóng của khung tối: bản làm sáng kịch trần kênh đỏ thì màu gốc vẫn phải đúng, không thành 255.
{
  const warm = scene([250, 240, 222], (x, y) => (Math.hypot(x - 97, y - 537) < 100 ? 0.064 : 0.16));
  for (let k = 0; k < warm.data.length; k += 4) {
    warm.data[k + 1] *= 0.8;
    warm.data[k + 2] *= 0.6;
  }
  const found = findStamps(warm, 24);
  assert.equal(found.corners.length, 1);
  const seen = sample(found.raster, found.corners[0], 24)!.samples.map(found.original)[0];
  assert.ok(Math.abs(seen[0] - 239 * 0.064 ** (1 / 2.2)) < 6, `ô trắng đọc thành ${seen}`);
}

/** Nhòe đều hai hướng, trung bình 2n + 1 điểm. */
function blur(image: Scene, n: number): Scene {
  let { data } = image;
  for (const step of [4, 4 * W]) {
    const next = data.slice();
    for (let i = n * step; i < data.length - n * step; i++) {
      let sum = 0;
      for (let k = -n; k <= n; k++) sum += data[i + k * step];
      next[i] = Math.round(sum / (2 * n + 1));
    }
    data = next;
  }
  return { ...image, data };
}
const roi = { x: 0.3, y: 0.3, width: 0.4, height: 0.3 };
const grade = (image: Scene) => {
  const small = shrink(image, 256);
  return withStamps(evaluateCandidates(small.data, small.width, small.height, roi, []), inspect(image).evidence);
};
for (const [name, skin, gain] of [
  ['da sáng', SKIN, 1],
  ['da sẫm', DARK_SKIN, 1],
  ['da sẫm, hơi tối', DARK_SKIN, 0.25],
] as const) {
  const image = scene(skin, () => gain);
  assert.ok(inspect(image).evidence[0].depth! > 0.9, `${name}: khe sâu khi ảnh nét`);
  assert.notEqual(grade(image).sharpness, 'fail', `${name}: không báo mờ nhầm`);
  const blurred = blur(image, 4);
  assert.ok(
    grade(blurred).sharpness === 'fail' || !inspect(blurred).stamps.length,
    `${name}: ảnh nhòe không được nhận`,
  );
}
assert.equal(
  grade(
    blur(
      scene(SKIN, () => 1),
      4,
    ),
  ).sharpness,
  'fail',
  'khe tem nhạt',
);
// Đèn phản trên mặt tem, ô đen bị ít hơn: khe nhạt như ảnh nhòe nhưng cạnh vẫn nét. Sony XQ-AS52 bắt chụp lại 4 ảnh nét vì lỗi này.
const shiny = (image: Scene): Scene => {
  const data = image.data.slice();
  for (let y = 440; y < H; y++)
    for (let x = 0; x < 200; x++) {
      const veil = x < 60 + 0.68 * SIDE || y > 500 + 0.4 * SIDE ? 0.13 : 0.06;
      for (let c = 0; c < 3; c++) {
        const k = 4 * (y * W + x) + c;
        data[k] = Math.round(255 * ((data[k] / 255) ** 2.2 * 0.3 + veil) ** (1 / 2.2));
      }
    }
  return { ...image, data };
};
{
  const sharp = scene(SKIN, () => 1);
  const { depth, edge } = inspect(shiny(sharp)).evidence[0];
  assert.ok(depth! < 0.65 && edge! > 0.9, `khe ${depth}, cạnh ${edge}`);
  const seen = grade(shiny(sharp));
  assert.notEqual(seen.sharpness, 'fail', 'tem lóa mà nét thì không bắt chụp lại');
  assert.ok(seen.warnings.some((w) => w.startsWith('Tem bị lóa')));
  assert.equal(grade(shiny(blur(sharp, 3))).sharpness, 'fail', 'vừa lóa vừa nhòe thì vẫn phải chụp lại');
  for (const n of [1, 2, 3, 4]) {
    const plain = inspect(blur(sharp, n)).evidence[0];
    assert.ok(plain.edge! <= plain.depth!, `nhòe ${n}: số đo theo cạnh không được dễ hơn theo khe`);
  }
}
assert.equal(grade(scene(SKIN, () => 0.08)).lighting, 'warn', 'ô trắng quá tối');
assert.equal(grade(scene(SKIN, () => 0.5)).lighting, 'unknown');

assert.equal(grade(scene(SKIN, () => 0.00001, [])).sharpness, 'warn', 'ảnh gần như đen không được coi là nét');
const flat = evaluatePixels(new Uint8Array(64 * 64 * 4).fill(120), 64, 64, roi);
assert.equal(flat.sharpness, 'warn');
assert.equal(withStamps(flat, [{ depth: 0.95, white: 200 }]).sharpness, 'warn', 'tem nét thì vết trơn chỉ là lời nhắc');
assert.equal(withStamps(flat, [{ depth: 0.4, white: 200 }]).sharpness, 'fail');
assert.notEqual(
  withStamps(flat, [
    { depth: 0.4, white: 200 },
    { depth: 0.9, white: 200 },
  ]).sharpness,
  'fail',
  'một tem nét là đủ',
);
assert.equal(withStamps({ ...flat, sharpness: 'unknown' }, [{ depth: 0.8, edge: 0.55, white: 200 }]).sharpness, 'warn');
assert.deepEqual(withStamps(flat, []), flat, 'không có tem thì giữ nguyên');

console.log('đo sáng bằng tem: đạt');

// Ảnh cháy sáng kèm lớp mờ trắng: ô đen lên khoảng 150 như ảnh thật trên Galaxy A54. Vẫn nhận tem và báo quá sáng.
{
  const washed = (cell: (i: number) => number[]) => {
    const raster = scene(SKIN, () => 1);
    for (let y = 500; y < 500 + SIDE; y++)
      for (let x = 60; x < 60 + SIDE; x++) {
        const u = ((x - 60) * 15) / SIDE - 1,
          v = ((y - 500) * 15) / SIDE - 1;
        const i = Math.floor(u / 4.5),
          j = Math.floor(v / 4.5);
        if (Math.min(u, v) >= 0 && Math.max(u, v) < 13 && u - i * 4.5 < 4 && v - j * 4.5 < 4)
          raster.data.set(cell(j * 3 + i), 4 * (y * W + x));
      }
    for (let k = 0; k < raster.data.length; k++)
      if (k % 4 < 3) {
        const x = (raster.data[k] / 255) ** 2.2 * 2 + 0.25;
        const y = x < 0.7 ? x : 0.7 + 0.3 * (1 - Math.exp(-(x - 0.7) / 0.3));
        raster.data[k] = Math.round(255 * y ** (1 / 2.2));
      }
    return raster;
  };
  const seen = read(washed((i) => cells[i]));
  assert.equal(seen.count, 1, 'tem cháy sáng vẫn được nhận');
  assert.equal(seen.light?.issue, 'too_bright', 'tem cháy sáng thì báo quá sáng');
  // Ô vuông có tâm vàng nhưng màu khác tem thì không được nhận dù cháy sáng.
  const other = [4, 2, 0, 1, 4, 5, 3, 0, 2].map((i) => cells[i]);
  assert.equal(read(washed((i) => other[i])).count, 0, 'hình có tâm vàng nhưng sai màu');
}

// ImageData của trình duyệt để width và height ở prototype. Lượt tìm trên bản làm sáng vẫn phải giữ đủ kích thước.
const darkShot = scene(SKIN, () => 0.1);
const browserImage = Object.create({ width: W, height: H }, { data: { value: darkShot.data, enumerable: true } });
assert.equal(findStamps(browserImage, 24).corners.length, 1, 'ảnh tối trên web vẫn tìm được tem');
assert.equal(findStamps(browserImage, 24).raster.width, W);
