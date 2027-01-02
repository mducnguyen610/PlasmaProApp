import { seamQuality, markerGeometry } from './markerQuality.ts';
import assert from 'node:assert/strict';
import { FIXED_STAMP, stampFromInput } from '../measure/stampCalibration.ts';
import { detectStamp, STAMP_DETECTOR } from './stampDetect.ts';
import { colorGrids, findStamps, inspectCharts, readCharts, stampCrop } from './colorGrid.ts';
import { fitSamples, calibrateColor, correctPixels, STAMP_SRGB } from './stampColor.ts';
import { detectWound } from './woundDetect.ts';

const W = 400,
  H = 260;
function scene() {
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < rgba.length; i += 4) rgba.set([205, 170, 150, 255], i);
  function draw(cx: number, cy: number, angle: number, side = 50, rect = false) {
    const a = (angle * Math.PI) / 180;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - cx,
          dy = y + 0.5 - cy;
        const u = dx * Math.cos(a) + dy * Math.sin(a),
          v = dy * Math.cos(a) - dx * Math.sin(a);
        if (Math.abs(u) < side / 2 && Math.abs(v) < side / (rect ? 4 : 2))
          rgba.set([244, 243, 242, 255], 4 * (y * W + x));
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
  const saved = stampFromInput(
    'image',
    {
      kind: 'stamp',
      size: FIXED_STAMP,
      detector: STAMP_DETECTOR,
      corners: result.corners,
      imageWidth: W,
      imageHeight: H,
    },
    'doctor',
    'now',
  );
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
for (const image of [
  scene().rgba,
  scene().draw(5, 50, 0),
  scene().draw(50, 50, 0, 8),
  scene().draw(60, 60, 0, 60, true),
]) {
  assert.equal(detectStamp(image, W, H).status, 'missing');
}
assert.equal(detectStamp(new Uint8Array(4), W, H).status, 'error');

// Tem sRGB PlasmaPro: ảnh nền giả lập, góc xoay, lật, phối cảnh và sai lệch kênh.
assert.deepEqual(STAMP_SRGB, [
  '#EFEFEF',
  '#858585',
  '#383838',
  '#BE4144',
  '#E4B138',
  '#428660',
  '#802F42',
  '#DB997D',
  '#406DA5',
]);
function chart() {
  const data = scene().rgba;
  function print(cx: number, angle: number, gains = [1, 1, 1], flip = false, scale = 6, tilt = 0) {
    const r = (angle * Math.PI) / 180;
    const cell = (v: number) => (v < 1 || v >= 14 ? -1 : (v - 1) % 4.5 >= 4 ? -2 : Math.floor((v - 1) / 4.5));
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const a = (x + 0.5 - cx) / scale,
          b = (y + 0.5 - 130) / scale;
        const u = 7.5 + ((flip ? -1 : 1) * (a * Math.cos(r) + b * Math.sin(r))) / (1 + tilt * a);
        const v = 7.5 + (b * Math.cos(r) - a * Math.sin(r)) / (1 + tilt * a);
        if (Math.min(u, v) < 0 || Math.max(u, v) >= 15) continue;
        const i = cell(u),
          j = cell(v);
        const hex = i === -1 || j === -1 ? '#FFFFFF' : i < 0 || j < 0 ? '#101010' : STAMP_SRGB[j * 3 + i];
        data.set(
          gains.map((g, k) => parseInt(hex.slice(1 + k * 2, 3 + k * 2), 16) * g),
          4 * (y * W + x),
        );
      }
  }
  return { data, width: W, height: H, print };
}
const cast = [0.96, 0.87, 0.8];
for (const angle of [0, 13, 30, 45, 60, 90, 135, 180, 270]) {
  const im = chart();
  im.print(100, angle, cast, angle === 90);
  const quads = colorGrids(im);
  assert.equal(quads.length, 1, 'Thiếu tem xoay ' + angle);
  for (const [x, y] of quads[0]) assert.ok(Math.abs(Math.hypot(x * W - 100, y * H - 130) - 45 * Math.SQRT2) < 2.5);
  const seams = seamQuality(im, quads[0]);
  assert.equal(seams?.unclear, false, JSON.stringify({ angle, seams }));
  assert.equal(markerGeometry(quads[0], W, H).skew, false);
  const color = calibrateColor(im, quads);
  assert.equal(color.status, 'estimated');
  if (color.status !== 'estimated') throw Error('Không hiệu chỉnh được màu');
  assert.equal(color.validated, false);
  assert.ok(color.rmse < 1);
  // Màu thử độc lập, không nằm trong 9 mẫu khớp.
  const probe = Uint8ClampedArray.of(170 * cast[0], 69 * cast[1], 61 * cast[2], 233);
  correctPixels(probe, JSON.parse(JSON.stringify(color)));
  assert.ok([170, 69, 61].every((v, k) => Math.abs(probe[k] - v) < 3));
  assert.equal(probe[3], 233);
}
const tilted = chart();
tilted.print(100, 15, cast, false, 6, 0.007);
assert.equal(calibrateColor(tilted, colorGrids(tilted)).status, 'estimated');
const two = chart();
two.print(100, 0, cast);
two.print(300, 90, cast);
const quads = colorGrids(two);
assert.equal(quads.length, 2);
assert.equal(calibrateColor(two, quads).status, 'estimated');
two.print(300, 90);
assert.equal(calibrateColor(two, quads).reason, 'inconsistent');
two.print(300, 90, cast);
for (let y = 97; y < 110; y++) for (let x = 67; x < 80; x++) two.data.set([255, 255, 255, 255], 4 * (y * W + x));
const clipped = calibrateColor(two, quads);
assert.equal(clipped.reason, 'quality');
const untouched = two.data.slice();
correctPixels(two.data, clipped);
assert.deepEqual(two.data, untouched);
assert.equal(calibrateColor(chart(), quads).status, 'unavailable');
assert.equal(calibrateColor(chart(), []).reason, 'missing');
assert.deepEqual(colorGrids(chart()), []);
const tiny = chart();
tiny.print(100, 0, cast, false, 2);
assert.deepEqual(colorGrids(tiny), []);
const noWound = chart();
noWound.print(100, 0);
assert.equal(detectWound(noWound.data, W, H, 4, colorGrids(noWound)).found, false);
const damaged = chart();
damaged.print(100, 0);
const goodCorners = colorGrids(damaged);
for (let y = 149; y < 167; y++) for (let x = 64; x < 83; x++) damaged.data.set([32, 148, 208, 255], 4 * (y * W + x));
assert.equal(calibrateColor(damaged, goodCorners).status, 'unavailable');
const cutOff = chart();
cutOff.print(30, 0);
assert.deepEqual(colorGrids(cutOff), []);

// Vùng chỉ định được cắt trước khi thu nhỏ. Cả góc và tâm ô phải về ảnh đã lưu.
for (const angle of [0, 45, 90, 180, 270]) {
  const im = chart();
  im.print(100, angle, cast, angle === 90);
  const [auto] = readCharts(im, W, H);
  const check = inspectCharts(im, 1600, 1040, { originX: 500, originY: 260, width: 800, height: 520 });
  const [assisted] = check.readings;
  assert.equal(check.evidence.length, 1);
  assert.equal(check.evidence[0].geometry.skew, false);
  assert.equal(check.evidence[0].seams?.unclear, false);
  assert.equal('evidence' in assisted, false);
  assert.deepEqual(check.color, calibrateColor(im, [auto.corners]));
  assert.equal(auto.method, 'automatic');
  assert.equal(assisted.method, 'assisted');
  assert.deepEqual(assisted.samples, auto.samples);
  assert.equal(auto.centers.length, 9);
  for (const key of ['corners', 'centers'] as const)
    auto[key].forEach(([x, y], i) => {
      const [u, v] = assisted[key][i];
      assert.ok(Math.abs(u * 1600 - (500 + x * 800)) < 0.001 && Math.abs(v * 1040 - (260 + y * 520)) < 0.001);
    });
  auto.centers.forEach(([x, y], i) => {
    const j = 4 * (Math.floor(y * H) * W + Math.floor(x * W));
    assert.deepEqual([...im.data.slice(j, j + 3)], auto.samples[i]);
  });
  const copy = JSON.parse(JSON.stringify(assisted));
  assert.deepEqual(fitSamples([copy]), calibrateColor(im, [auto.corners]));
}
assert.deepEqual(stampCrop(1600, 1600, 200, { x: 0, y: 0, scale: 2 }), {
  originX: 540,
  originY: 540,
  width: 520,
  height: 520,
});
assert.deepEqual(stampCrop(1600, 1600, 200, { x: 200, y: 200, scale: 2 }), {
  originX: 0,
  originY: 0,
  width: 260,
  height: 260,
});
assert.equal(stampCrop(1600, 400, 200, { x: 0, y: 200, scale: 2 }), null);
const different = chart();
different.print(100, 0, cast);
different.print(300, 90);
const saved = readCharts(different, W, H);
assert.equal(saved.length, 2);
assert.equal(fitSamples(saved).reason, 'inconsistent');
assert.ok(saved.every((r) => r.samples.length === 9));
console.log('PASS giữ 9 ô theo chiều bảng màu, quy đổi vùng chọn, lưu cả hai tem lệch màu');

// Independently damage the interior of a chart whose corners are still known.
{
  const im = chart();
  im.print(100, 0);
  const [q] = colorGrids(im);
  const before = im.data.slice();
  assert.equal(seamQuality(im, q)?.unclear, false);
  assert.deepEqual(im.data, before);
  for (let y = 91; y < 169; y++) for (let x = 83; x <= 90; x++) im.data.fill(175, 4 * (y * W + x), 4 * (y * W + x) + 3);
  assert.equal(seamQuality(im, q)?.unclear, true);
  assert.equal(seamQuality({ ...im, data: new Uint8Array(0) }, q), null);
  assert.equal(
    seamQuality(im, [
      [0, 0],
      [0.02, 0],
      [0.02, 0.02],
      [0, 0.02],
    ]),
    null,
  );
}
console.log('PASS kiểm tra khe màu, xoay, lật, sai lệch kênh và mất chi tiết');

// Màu tem đo trên video Galaxy A54 ngày 31/12/2026, những lần app báo không thấy tem.
{
  const patch = (text: string) => text.split('|').map((p) => p.split(' ').map(Number));
  const washed = patch(
    '241 246 254|195 206 220|133 145 160|223 154 165|252 236 160|157 207 195|184 149 164|246 217 208|126 173 235',
  );
  const design = STAMP_SRGB.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
  const scene = (cells: number[][], { side = 52, blur = 0, border = 250, seam = 105, skin = [238, 208, 196] } = {}) => {
    const w = 260,
      h = 200,
      s = 3;
    // Vẽ gấp 3 rồi thu lại để mép có pixel lẫn màu như ảnh chụp.
    const rgb = new Float64Array(w * h * 3),
      a = (17 * Math.PI) / 180;
    for (let y = 0; y < h * s; y++)
      for (let x = 0; x < w * s; x++) {
        const dx = (x + 0.5) / s - 130,
          dy = (y + 0.5) / s - 100;
        const u = ((dx * Math.cos(a) + dy * Math.sin(a)) * 15) / side + 7.5,
          v = ((dy * Math.cos(a) - dx * Math.sin(a)) * 15) / side + 7.5;
        let c = skin;
        if (Math.min(u, v) >= 0 && Math.max(u, v) < 15) {
          c = [border, border, border];
          if (Math.min(u, v) >= 1 && Math.max(u, v) < 14) {
            const i = Math.floor((u - 1) / 4.5),
              j = Math.floor((v - 1) / 4.5);
            c = u - 1 - i * 4.5 < 4 && v - 1 - j * 4.5 < 4 ? cells[j * 3 + i] : [seam, seam, seam];
          }
        }
        const at = 3 * (Math.floor(y / s) * w + Math.floor(x / s));
        for (let k = 0; k < 3; k++) rgb[at + k] += c[k] / (s * s);
      }
    const reach = Math.ceil(blur * 3),
      kernel = Array.from({ length: 2 * reach + 1 }, (_, i) =>
        blur ? Math.exp(-((i - reach) ** 2) / (2 * blur ** 2)) : 1,
      );
    const sum = kernel.reduce((p, q) => p + q);
    const smooth = (from: Float64Array, stepX: number, stepY: number) =>
      from.map((_, i) => {
        const k = i % 3,
          x = Math.floor(i / 3) % w,
          y = Math.floor(i / 3 / w);
        return kernel.reduce((t, g, n) => {
          const px = Math.max(0, Math.min(w - 1, x + (n - reach) * stepX)),
            py = Math.max(0, Math.min(h - 1, y + (n - reach) * stepY));
          return t + (g / sum) * from[3 * (py * w + px) + k];
        }, 0);
      });
    const soft = blur ? smooth(smooth(rgb, 1, 0), 0, 1) : rgb;
    const data = new Uint8Array(w * h * 4).fill(255);
    for (let i = 0; i < w * h; i++)
      for (let k = 0; k < 3; k++) data[4 * i + k] = Math.round(Math.min(255, soft[3 * i + k]));
    return { data, width: w, height: h };
  };
  const area = (q: number[][]) =>
    Math.abs(q.reduce((t, [x, y], i) => t + x * q[(i + 1) % 4][1] - y * q[(i + 1) % 4][0], 0)) / 2;
  const measured = (raster: ReturnType<typeof scene>) => {
    const { readings, evidence } = inspectCharts(raster, raster.width, raster.height);
    assert.equal(readings.length, 1);
    return {
      reading: readings[0],
      evidence: evidence[0],
      pixels: area(readings[0].corners) * raster.width * raster.height,
    };
  };

  const faded = measured(scene(washed));
  assert.ok(Math.abs(faded.pixels / 52 ** 2 - 1) < 0.03);
  // Màu lưu lại phải là màu của ảnh gốc, không phải của bản đã kéo giãn.
  faded.reading.samples.forEach((p, i) => p.forEach((v, k) => assert.ok(Math.abs(v - washed[i][k]) <= 3)));
  measured(scene(washed, { blur: 1.4 }));

  const blurred = measured(scene(design, { blur: 1.7, seam: 16 }));
  assert.ok(blurred.evidence.seams?.unclear, 'Ảnh nhòe vẫn phải bị báo chưa rõ nét');
  measured(
    scene(
      design.map(([r, g, b]) => [Math.min(255, r * 1.1), g, b * 0.72]),
      { seam: 16, skin: [226, 165, 100] },
    ),
  );

  // Lớp sáng phủ đều: cộng một lượng ánh sáng như nhau. Độ nét đo được không được giảm theo.
  const hazed = (v: number) => 255 * Math.min(1, 0.75 * (v / 255) ** 2.2 + 0.2) ** (1 / 2.2);
  const [clear, haze, hazeBlur] = [
    scene(design, { seam: 16 }),
    scene(
      design.map((p) => p.map(hazed)),
      { seam: hazed(16), border: hazed(250), skin: [238, 208, 196].map(hazed) },
    ),
    scene(
      design.map((p) => p.map(hazed)),
      { seam: hazed(16), border: hazed(250), skin: [238, 208, 196].map(hazed), blur: 1.7 },
    ),
  ].map((im) => measured(im).evidence.depth!);
  assert.ok(Math.abs(haze - clear) < 0.06, `độ nét ${clear} và ${haze}`);
  assert.ok(hazeBlur < haze - 0.2, 'Ảnh vừa bạc màu vừa nhòe vẫn phải thấp hơn hẳn');

  // Cùng các màu đó nhưng sai chỗ thì không phải tem, kể cả sau các lượt kéo giãn.
  for (const cells of [washed, design]) {
    const order = [3, 0, 7, 8, 4, 1, 2, 5, 6];
    const wrong = scene(
      order.map((i) => cells[i]),
      { seam: 60 },
    );
    assert.equal(inspectCharts(wrong, wrong.width, wrong.height).readings.length, 0);
  }
  console.log('PASS nhận tem bạc màu, nhòe nhẹ, đèn vàng; giữ màu gốc và không nhận lưới sai thứ tự');
}

// Khung xem rung: khe 0,5 mm mất nhưng màu ô còn. Chỉ nhận khi được yêu cầu, và phải báo là tem nhòe.
{
  const sharp = chart();
  sharp.print(200, 0, cast, false, 4);
  const smeared = { ...sharp, data: new Uint8ClampedArray(sharp.data) };
  const span = 5;
  for (let y = span; y < H - span; y++)
    for (let x = span; x < W - span; x++)
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let d = -span; d <= span; d++) sum += sharp.data[4 * ((y + d) * W + x + d) + c];
        smeared.data[4 * (y * W + x) + c] = sum / (2 * span + 1);
      }
  assert.equal(findStamps(smeared, 24).corners.length, 0);
  assert.deepEqual(findStamps(smeared, 24, true).blurred, [true]);
  assert.deepEqual(findStamps(sharp, 24, true).blurred, [false]);
}

// Sony XQ-AS52, tay để ngang dưới đèn vàng: số đo thật của 9 ô. Ô lục và ô lam mất sắc xanh nên tem từng bị loại 9 giây liền.
const paint = (colors: readonly (readonly number[])[], border: readonly number[]) => {
  const side = 200,
    data = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const u = (x + 0.5 - 55) / 6,
        v = (y + 0.5 - 55) / 6;
      const cell = (t: number) => {
        if (t < 1 || t >= 14) return -1;
        const k = Math.floor((t - 1) / 4.5);
        return t - 1 - 4.5 * k < 4 ? k : -2;
      };
      const [i, j] = [cell(u), cell(v)];
      // Nền da ngoài tem, có một dải sáng trắng để lượt cân theo mức sáng nhất của khung không cứu được.
      const skin = y < 12 ? [252, 252, 252] : [150, 105, 75];
      const inside = Math.min(u, v) >= 0 && Math.max(u, v) < 15;
      const rgb = !inside ? skin : i === -1 || j === -1 ? border : i < 0 || j < 0 ? [25, 18, 12] : colors[j * 3 + i];
      data.set([...rgb, 255], 4 * (y * side + x));
    }
  return { data, width: side, height: side };
};
const lamplit = [
  [
    [174, 153, 110],
    [95, 71, 49],
    [59, 45, 27],
    [164, 55, 42],
    [169, 107, 20],
    [72, 72, 43],
    [118, 54, 40],
    [167, 93, 45],
    [57, 55, 63],
  ],
  [
    [180, 152, 105],
    [101, 68, 46],
    [59, 42, 28],
    [169, 56, 43],
    [174, 106, 18],
    [70, 74, 36],
    [121, 53, 39],
    [171, 92, 42],
    [58, 53, 59],
  ],
  [
    [198, 175, 131],
    [123, 95, 64],
    [80, 60, 37],
    [186, 75, 54],
    [201, 133, 21],
    [92, 100, 54],
    [144, 72, 53],
    [194, 118, 58],
    [76, 71, 82],
  ],
];
for (const colors of lamplit) {
  const im = paint(colors, colors[0]);
  const { corners, original } = findStamps(im, 36);
  assert.equal(corners.length, 1, 'tem dưới đèn vàng');
  for (const [k, v] of readCharts(im, 200, 200)[0].samples[0].entries()) assert.ok(Math.abs(v - colors[0][k]) <= 2);
  assert.equal(typeof original, 'function');
  // Cùng ánh đèn đó mà ô lục hoặc ô lam là màu khác thì không phải tem.
  for (const [cell, wrong] of [
    [5, 3],
    [8, 7],
    [8, 2],
  ]) {
    const fake = colors.map((c, i) => (i === cell ? colors[wrong] : c));
    assert.equal(findStamps(paint(fake, colors[0]), 36).corners.length, 0, `ô ${cell} sai màu`);
  }
}
