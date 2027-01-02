import assert from 'node:assert/strict';
import type { Quad } from '../measure/stampCalibration.ts';
import {
  cameraRate,
  aimFrom,
  createViewAngle,
  focalFromExif,
  stampNormal,
  stampPoses,
  trustedPoses,
  viewOf,
  viewStatus,
  viewTarget,
  type Vec,
} from './viewAngle.ts';

const RAD = Math.PI / 180;
const near = (a: number, b: number, slack: number, note?: string) =>
  assert.ok(Math.abs(a - b) <= slack, `${note ?? ''} ${a} khác ${b}`);

/** Chụp tem 15 mm từ vị trí máy cho trước, luôn hướng ống kính vào điểm cạnh tem. Trục: x phải, y xuống, z vào da. */
function shoot(x: number, y: number, focal = 1, w = 384, h = 512): Quad {
  const back: Vec = [Math.tan(x * RAD), Math.tan(y * RAD), -1];
  const size = Math.hypot(...back);
  const eye = back.map((v) => (v / size) * 180) as Vec;
  const z = eye.map((v) => -v / 180) as Vec;
  const xl = Math.hypot(z[2], z[0]);
  const r: Vec = [z[2] / xl, 0, -z[0] / xl];
  const d: Vec = [z[1] * r[2] - z[2] * r[1], z[2] * r[0] - z[0] * r[2], z[0] * r[1] - z[1] * r[0]];
  const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return [
    [20, -30],
    [35, -30],
    [35, -15],
    [20, -15],
  ].map(([px, py]) => {
    const p: Vec = [px - eye[0], py - eye[1], -eye[2]];
    const depth = dot(p, z);
    return [0.5 + (focal * dot(p, r)) / depth, 0.5 + (focal * w * dot(p, d)) / depth / h];
  }) as Quad;
}
const normal = (x: number, y: number) => stampNormal(shoot(x, y), 384, 512, 1)!;
const seen = (x: number, y: number) => [{ normal: normal(x, y), error: 0 }];

// Đọc đúng góc và đúng phía ở cả bốn hướng.
for (const [x, y] of [
  [0, 0],
  [-20, 0],
  [20, 0],
  [0, -20],
  [0, 20],
  [-35, 0],
]) {
  const v = viewOf(normal(x, y));
  near(v.x, x, 0.1, 'x');
  near(v.y, y, 0.1, 'y');
}
// Góc tem đọc lệch nửa điểm ảnh trên khung 512 px: góc máy của ảnh nghiêng vẫn phải nằm trong vòng cho phép.
{
  let seed = 11;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 1;
  const errors = Array.from({ length: 200 }, (_, i) => {
    const at = [-20, 20][i % 2];
    const q = shoot(at, 0, 1, 512, 683).map(([x, y]) => [x + noise() / 512, y + noise() / 683]) as Quad;
    const v = viewOf(stampNormal(q, 512, 683, 1)!);
    return Math.hypot(v.x - at, v.y);
  }).sort((a, b) => a - b);
  assert.ok(errors[180] < 5, `sai góc p90 ${errors[180]}`);
}
assert.equal(
  stampNormal(
    [
      [0.5, 0.5],
      [0.5, 0.5],
      [0.5, 0.5],
      [0.5, 0.5],
    ],
    384,
    512,
    1,
  ),
  null,
);

// Hướng dịch máy, kể cả khi đi quá.
assert.deepEqual(viewStatus({ x: 0, y: 0 }, 1), { inside: false, toward: 'trái' });
assert.deepEqual(viewStatus({ x: -40, y: 0 }, 1), { inside: false, toward: 'phải' });
assert.equal(viewStatus({ x: 0, y: 0 }, 2).toward, 'phải');
assert.equal(viewStatus({ x: 0, y: 0 }, 3).toward, 'lên');
assert.equal(viewStatus({ x: 0, y: 0 }, 4).toward, 'xuống');
assert.equal(viewStatus({ x: 15, y: 0 }, 0).toward, 'trái');
for (let i = 0; i < 5; i++) assert.ok(viewStatus(viewTarget(i), i).inside);
// Ảnh chính diện đã chụp làm mốc cho bốn góc còn lại. Mốc lệch quá 20° thì chỉ tính tới 20°.
assert.deepEqual(aimFrom(0, { x: 8, y: 0 }), { x: 0, y: 0 });
assert.deepEqual(aimFrom(1, { x: 8, y: -3 }), { x: -12, y: -3 });
assert.deepEqual(aimFrom(2, null), { x: 20, y: 0 });
assert.deepEqual(aimFrom(3, { x: 0, y: -30 }), { x: 0, y: -40 });
assert.deepEqual(aimFrom(1, { x: 15, y: 0 }), { x: -5, y: 0 }, 'tem trên da nghiêng 15°');
assert.equal(viewStatus({ x: -4, y: 0 }, 1, false, undefined, { x: 8, y: 0 }).inside, true);
assert.equal(viewStatus({ x: -4, y: 0 }, 1).inside, false);
// Hai trục gần bằng nhau thì giữ hướng đang nhắc. Vòng rộng hơn một chút khi đã vào trong.
assert.equal(viewStatus({ x: 14, y: 16 }, 0, false, 'trái').toward, 'trái');
assert.equal(viewStatus({ x: 14, y: 16 }, 0).toward, 'lên');
assert.equal(viewStatus({ x: -9, y: 0 }, 1).inside, false);
assert.equal(viewStatus({ x: -9, y: 0 }, 1, true).inside, true);

// Tiêu cự: ống kính 26 mm trên cảm biến 4:3, và cùng ống kính đó khi ảnh bị cắt thành 16:9.
near(focalFromExif({ FocalLenIn35mmFilm: 26 }, 3024, 4032)!, 1, 0.01);
near(focalFromExif({ FocalLengthIn35mmFilm: '26' }, 4032, 3024)!, 1, 0.01);
near(focalFromExif({ FocalLengthIn35mmFilm: 26 }, 1080, 1920)!, 1.335, 0.01);
for (const exif of [null, undefined, {}, { FocalLenIn35mmFilm: 0 }, { FocalLenIn35mmFilm: 120 }])
  assert.equal(focalFromExif(exif, 3024, 4032), null);

// Cùng một chuyển động nhưng hai hệ máy đặt tên trục khác nhau.
const ios = cameraRate({ gamma: 10, beta: 20, alpha: 30 }, 'ios')!;
const android = cameraRate({ alpha: 10, beta: 20, gamma: 30 }, 'android')!;
assert.deepEqual(ios, android);
near(ios[0], 10 * RAD, 1e-9);
near(ios[1], -20 * RAD, 1e-9);
near(ios[2], -30 * RAD, 1e-9);
assert.equal(cameraRate({ alpha: NaN, beta: 0, gamma: 0 }, 'android'), null);

// Không có cảm biến: một lần đọc sai không kéo góc, và góc hết hạn khi mất tem.
const plain = createViewAngle();
plain.aim(1);
assert.equal(plain.status(0), null);
plain.observe([seen(-20, 0)], 0, 0);
plain.observe([seen(-35, 0)], 500, 500);
plain.observe([seen(-21, 0)], 1000, 1000);
near(plain.read(1000)!.x, -21, 0.2);
assert.equal(plain.status(1000)!.inside, true);
assert.equal(plain.read(4000), null);
// Đổi sang ảnh kế thì tính lại ngay theo góc vừa đọc.
plain.aim(2);
assert.deepEqual(plain.status(1000), { inside: false, toward: 'phải' });
plain.observe([], 1100, 1100);
near(plain.read(1100)!.x, -21, 0.2);
plain.reset();
assert.equal(plain.read(1100), null);

// Có cảm biến: máy đi từ chính diện sang trái 20 độ trong 1 giây. Máy quay sang phải quanh trục dọc của điện thoại.
for (const [index, rate, x, y] of [
  [1, [0, 20 * RAD, 0], -20, 0],
  [2, [0, -20 * RAD, 0], 20, 0],
  [3, [-20 * RAD, 0, 0], 0, -20],
  [4, [20 * RAD, 0, 0], 0, 20],
] as [number, Vec, number, number][]) {
  const view = createViewAngle();
  view.aim(index);
  view.rotate([0, 0, 0], 0);
  view.observe([seen(0, 0)], 0, 0);
  for (let at = 50; at <= 1000; at += 50) view.rotate(rate, at);
  const got = view.read(1000)!;
  near(got.x, x, 0.6, `ảnh ${index} x`);
  near(got.y, y, 0.6, `ảnh ${index} y`);
  assert.equal(view.status(1000)!.inside, true);
  // Khung chụp lúc 500 ms nhưng đọc xong lúc 1000 ms vẫn khớp với tư thế hiện tại.
  view.observe([seen(x / 2, y / 2)], 500, 1000);
  near(view.read(1000)!.x, x, 0.6);
  near(view.read(1000)!.y, y, 0.6);
  // Cảm biến mất tín hiệu lâu vẫn giữ lần đọc mới nhất, không tắt đĩa.
  view.rotate([0, 0, 0], 2900);
  assert.ok(view.read(2900));
}
// Trên điện thoại, luồng JS bận 450 ms sau mỗi khung nên tín hiệu cảm biến ngắt quãng. Đĩa vẫn phải có chấm suốt.
{
  const view = createViewAngle();
  view.aim(1);
  let time = 0;
  for (let frame = 0; frame < 20; frame++) {
    for (let i = 0; i < 8; i++) {
      time += 50;
      view.rotate([0, 0, 0], time);
      if (frame) near(view.read(time)!.x, -20, 0.2, 'chấm mất giữa hai khung');
    }
    time += 450;
    view.observe([seen(-20, 0)], time - 650, time);
    // Cảm biến không gửi bù các nhịp đã lỡ.
  }
}
{
  const angle = createViewAngle();
  assert.equal(angle.due(0), true);
  for (const t of [100, 600, 1100]) angle.observe([[{ normal: [0, 0, 1], error: 0 }]], t, t);
  assert.equal(angle.due(1200), true, 'không có cảm biến xoay thì đọc mọi khung');
  const sensed = createViewAngle();
  sensed.rotate([0, 0, 0], 0);
  for (let t = 50; t <= 1200; t += 50) {
    sensed.rotate([0, 0, 0], t);
    if (t % 400 === 0) {
      assert.equal(sensed.due(t), true);
      sensed.observe([[{ normal: [0, 0, 1], error: 0 }]], t, t);
    }
  }
  assert.equal(sensed.due(1300), false, 'đủ ba lần đọc thì dùng cảm biến');
  for (let t = 1250; t <= 3050; t += 50) sensed.rotate([0, 0, 0], t);
  assert.equal(sensed.due(3050), true, 'đọc lại để sửa độ trôi');
}
console.log('viewAngle: đạt');

// Máy đọc một khung mỗi 1,9 giây và một khung hỏng: có cảm biến thì góc còn dùng được, vẫn theo máy, rồi mới hết hạn.
{
  const view = createViewAngle();
  view.rotate([0, 0, 0], 0);
  view.observe([seen(0, 0)], 0, 0);
  for (let at = 100; at <= 3800; at += 100) view.rotate(at <= 1000 ? [0, 20 * RAD, 0] : [0, 0, 0], at);
  near(view.read(3800)!.x, -20, 1);
  for (let at = 3900; at <= 5000; at += 100) view.rotate([0, 0, 0], at);
  assert.equal(view.read(5000), null);
}

// Tem dán trên tay: tay và máy cùng xoay nên cảm biến đoán sai. Sony XQ-AS52 hiện −78° khi tem đo được −22°.
{
  const view = createViewAngle();
  view.rotate([0, 0, 0], 0);
  for (const at of [100, 600, 1100]) view.observe([seen(-20, -18)], at, at);
  // Máy xoay 50° trong một giây, tay xoay theo nên góc nhìn tem gần như không đổi.
  for (let at = 1150; at <= 2150; at += 50) view.rotate([0, 50 * RAD, 0], at);
  for (let at = 2200; at <= 2400; at += 50) view.rotate([0, 0, 0], at);
  view.observe([seen(-22, -16)], 2400, 2400);
  assert.equal(view.read(2400), null, 'chưa biết số nào đúng thì không hiện góc');
  assert.equal(view.due(2450), true);
  view.observe([seen(-26, -12)], 2900, 2900);
  near(view.read(2900)!.x, -24, 3);
  near(view.read(2900)!.y, -14, 4);
}
// Một lần đọc sai không làm mất các lần đúng.
{
  const view = createViewAngle();
  view.rotate([0, 0, 0], 0);
  for (const at of [100, 600, 1100]) view.observe([seen(20, 0)], at, at);
  view.observe([seen(-20, 0)], 1600, 1600);
  assert.equal(view.read(1600), null);
  view.observe([seen(21, 0)], 2100, 2100);
  near(view.read(2100)!.x, 20, 1.5);
}
// Sony XQ-AS52: tem đo −32° nhưng app hiện 19°, lệch 51°. Dựng lại theo giả thuyết lần đọc liền trước nằm giữa số cũ và số mới, nên che mất chỗ lệch.
{
  const view = createViewAngle();
  view.rotate([0, 0, 0], 0);
  for (const [at, y] of [
    [100, 19],
    [600, 20],
    [1100, -5],
    [1600, -32],
  ])
    view.observe([seen(5, y)], at, at);
  assert.ok(Math.abs(view.read(1600)!.y + 32) < 32, 'số hiện không lệch quá xa lần đọc mới nhất');
  assert.equal(view.due(1650), true, 'phải đọc lại ngay');
  assert.equal(view.detail(1600).reads.length, 4);
  view.observe([seen(5, -31)], 2100, 2100);
  near(view.read(2100)!.y, -31, 1.5);
}
// Bốn góc tem thật của Sony XQ-AS52 (khung 5): hai hướng nghiêng đối nhau khớp gần như nhau, nên phải trả cả hai.
{
  const poses = stampPoses(
    [
      [0.3506, 0.1822],
      [0.4904, 0.2145],
      [0.4667, 0.3204],
      [0.3347, 0.2934],
    ],
    512,
    683,
    1,
  );
  assert.equal(poses.length, 2);
  assert.ok(poses[0].error <= poses[1].error);
  const [a, b] = poses.map((p) => viewOf(p.normal)).sort((p, q) => p.x - q.x);
  near(a.x, -25.6, 2);
  near(b.x, 18.8, 2);
}
// Máy đi từ −20° sang 20°, tem nằm yên. Ở hai khung cuối nghiệm sai khớp tốt hơn, cảm biến vẫn giữ đúng hướng.
{
  const view = createViewAngle();
  view.rotate([0, 0, 0], 0);
  const pair = (x: number, wrongFirst: boolean) => {
    const right = { normal: normal(x, 0), error: wrongFirst ? 0.014 : 0.01 };
    const wrong = { normal: normal(8 - x, -30), error: wrongFirst ? 0.01 : 0.014 };
    return [wrongFirst ? [wrong, right] : [right, wrong]];
  };
  view.observe(pair(-20, false), 0, 0);
  for (let step = 1; step <= 4; step++) {
    const from = (step - 1) * 1000;
    for (let at = from + 50; at <= from + 1000; at += 50) view.rotate([0, -10 * RAD, 0], at);
    view.observe(pair(-20 + step * 10, step > 2), from + 1000, from + 1000);
    near(view.read(from + 1000)!.x, -20 + step * 10, 4, `bước ${step}`);
    near(view.read(from + 1000)!.y, 0, 4, `bước ${step}`);
  }
  assert.equal(view.due(4050), true, 'khung chưa phân biệt được thì đọc tiếp');
}
// Hai tem trong một khung: lấy cặp nghiệm gần nhau nhất.
{
  const view = createViewAngle();
  const two = (x: number, other: number) => [
    { normal: normal(x, 0), error: 0.01 },
    { normal: normal(other, 0), error: 0.011 },
  ];
  view.observe([two(20, -22), two(20, -25)], 0, 0);
  near(view.read(0)!.x, 20, 1);
}
// Giữa hai ảnh máy bận vài giây nhưng cảm biến vẫn chạy: khung đầu sau khi chụp có nghiệm sai đứng đầu thì vẫn giữ đúng hướng.
{
  const view = createViewAngle();
  view.rotate([0, 0, 0], 0);
  const right = { normal: normal(10, -8), error: 0.009 };
  const wrong = { normal: normal(-21, -7), error: 0.008 };
  const clean = { normal: normal(10, -8), error: 0.004 };
  for (const at of [0, 1000, 2000]) {
    for (let t = at + 50; t <= at + 1000; t += 50) view.rotate([0, 0, 0], t);
    view.observe([[clean]], at + 1000, at + 1000);
  }
  for (let t = 3050; t <= 9000; t += 50) view.rotate([0, 0, 0], t);
  view.aim(2);
  view.observe([[wrong, right]], 9000, 9000);
  near(view.read(9000)!.x, 10, 2);
  // Khung nhòe khớp rất kém thì bỏ qua khi còn số đo tốt.
  view.observe([[{ normal: normal(-35, -17), error: 0.04 }]], 9500, 9500);
  near(view.read(9500)!.x, 10, 2);
}
// Sony XQ-AS52, khung 85 đến 89: máy dịch ngang nên nghiệm sai trông đứng yên hơn, nhưng nghiệm đúng khớp góc tem tốt hơn ở mọi khung.
{
  const view = createViewAngle();
  view.rotate([0, 0, 0], 0);
  const frames = [
    [10.4, 0.004, -11.2, 0.006],
    [9.7, 0.004, -12.2, 0.005],
    [10.1, 0.003, -13, 0.007],
    [14.5, 0.004, -13.9, 0.008],
    [13.1, 0.003, -13.6, 0.008],
  ];
  frames.forEach(([right, good, wrong, poor], i) => {
    const at = i * 1000;
    for (let t = at - 950; i && t <= at; t += 50) view.rotate([0, 0, 0], t);
    view.observe(
      [
        [
          { normal: normal(right, 0), error: good },
          { normal: normal(wrong, 2), error: poor },
        ],
      ],
      at,
      at,
    );
    near(view.read(at)!.x, 11, 4, `khung ${i}`);
  });
}
// Còn đúng một lần đọc quá cũ thì không kéo nghiệm: tay và máy đã cùng xoay trong lúc đó (Sony XQ-AS52, khung 69).
{
  const view = createViewAngle();
  view.rotate([0, 0, 0], 0);
  view.observe([[{ normal: normal(-15, -22), error: 0.006 }]], 0, 0);
  for (let t = 50; t <= 7400; t += 50) view.rotate([0, 0, 0], t);
  view.observe(
    [
      [
        { normal: normal(12, -4), error: 0.0055 },
        { normal: normal(-11, -22), error: 0.0106 },
      ],
    ],
    7400,
    7400,
  );
  near(view.read(7400)!.x, 12, 1);
}
// Tay xoay cùng máy nên cảm biến không biết: hai khung mới là góc hiện đã theo kịp, không bị ba lần đọc cũ giữ lại.
{
  const view = createViewAngle();
  view.rotate([0, 0, 0], 0);
  [15, 15, 14, 6, 5].forEach((x, i) => {
    const at = i * 1000;
    for (let t = at - 950; i && t <= at; t += 50) view.rotate([0, 0, 0], t);
    view.observe([[{ normal: normal(x, 0), error: 0.004 }]], at, at);
  });
  near(view.read(4000)!.x, 6, 1);
}
// Sony XQ-AS52, khung 153 và 154: số gộp còn 26° nhưng khung mới nhất chỉ 4° thì chưa được báo đúng góc.
{
  const view = createViewAngle();
  view.aim(2);
  view.rotate([0, 0, 0], 0);
  [26, 26, 4].forEach((x, i) => {
    const at = i * 900;
    for (let t = at - 850; i && t <= at; t += 50) view.rotate([0, 0, 0], t);
    view.observe([[{ normal: normal(x, 0), error: 0.004 }]], at, at);
    assert.equal(view.status(at)?.inside, i < 2, `khung ${i}`);
  });
}

// Đổi sang góc kế mà số cũ tình cờ khớp: chưa đọc lại tem thì chưa báo xanh. Sony XQ-AS52 từng xanh 0,4 giây trước số đo mới.
{
  const view = createViewAngle();
  view.aim(1);
  view.observe([seen(20, 0)], 0, 0);
  view.aim(2);
  assert.equal(view.status(100)?.inside, false, 'số cũ không đủ để báo xanh');
  view.observe([seen(20, 0)], 200, 200);
  assert.equal(view.status(200)?.inside, true, 'đọc lại tem thì báo xanh');
}

// Sony XQ-AS52, ảnh bên phải, khung 33 đến 44: góc khớp lại sai khoảng 11° suốt 5 giây, rồi lần đọc tốt bị các lần đọc
// của hai ảnh trước kéo sang nghiệm gương, làm mất góc đúng lúc bấm chụp.
{
  const fine = [{ normal: normal(33.1, 8.9), error: 0.0238 }];
  const coarse = [{ normal: normal(18.2, 7.4), error: 0.0074 }];
  assert.equal(
    trustedPoses(fine, () => coarse),
    coarse,
  );
  assert.equal(
    trustedPoses(fine, () => [{ ...coarse[0], error: 0.0156 }]),
    fine,
    'góc thô cũng kém thì giữ nguyên',
  );
  assert.equal(
    trustedPoses(coarse, () => assert.fail('góc khớp lại tốt thì không tính góc thô')),
    coarse,
  );

  // [ms, góc máy theo cảm biến, các nghiệm x, y, sai số]
  type Frame = [number, [number, number], [number, number, number][]];
  const replay = (frames: Frame[]) => {
    const view = createViewAngle();
    view.from({ x: -5, y: -0.4 });
    view.aim(2);
    view.rotate([0, 0, 0], 0);
    let [at, [x, y]] = [0, frames[0][1]];
    return frames.map(([next, [nx, ny], poses]) => {
      const steps = Math.ceil((next - at) / 50);
      const rate = [(ny - y) * RAD, -(nx - x) * RAD, 0].map((v) => (v * 1000) / Math.max(1, next - at));
      for (let k = 1; k <= steps; k++) view.rotate(rate as Vec, at + ((next - at) * k) / steps);
      [at, x, y] = [next, nx, ny];
      view.observe([poses.map(([px, py, error]) => ({ normal: normal(px, py), error }))], next, next);
      return { view: view.read(next), inside: view.status(next)?.inside };
    });
  };
  const before: Frame[] = [
    [0, [-9.8, -3.5], [[-9.8, -3.5, 0.0023]]],
    [4500, [-5.1, 2.6], [[-5.1, 2.6, 0.0017]]],
    [5600, [-5.3, 0.4], [[-5.3, 0.4, 0.0022]]],
  ];
  const last: Frame = [
    15400,
    [-0.1, -5.2],
    [
      [11.8, 1.3, 0.0053],
      [-9.9, -8.6, 0.015],
    ],
  ];
  const broken = replay([...before, [11100, [10.4, 0.8], [[33.1, 8.9, 0.0238]]], last]);
  assert.equal(broken[3].inside, false, 'lần đọc hỏng không báo xanh');
  near(broken[4].view!.x, 11.8, 1);
  assert.equal(broken[4].inside, true);
  const mended = replay([
    ...before,
    [11100, [10.4, 0.8], [[18.2, 7.4, 0.0074]]],
    [13300, [11.4, -0.2], [[22, 7.6, 0.0072]]],
    [14400, [2.3, -4.1], [[14.6, 6.1, 0.0054]]],
    last,
  ]);
  assert.ok(mended.slice(3).every((f) => f.view));
  assert.ok(mended[5].inside && mended[6].inside);
}

// Sony XQ-AS52, bản d7a4b4d, khung 246 và 229: khung đầu sau khi chụp đọc 7° và -27°, nhưng số từ trước khi chụp kéo góc hiện
// thành 19° và -19°. Ảnh dưới vì thế xanh sớm và chụp lệch 10°.
for (const [index, old, fresh] of [
  [4, 18.9, 7],
  [3, -18.7, -26.5],
] as const) {
  const view = createViewAngle();
  view.aim(index);
  view.rotate([0, 0, 0], 0);
  view.observe([seen(-5, old)], 0, 0);
  for (let t = 50; t <= 4400; t += 50) view.rotate([0, 0, 0], t);
  view.observe([seen(-5, fresh)], 4400, 4400);
  near(view.read(4400)!.y, fresh, 1);
  assert.equal(view.status(4400)!.inside, index === 3);
}
// Hai lần đọc gần nhau thì lấy trung bình, không nghiêng về số lớn hơn.
{
  const view = createViewAngle();
  view.rotate([0, 0, 0], 0);
  view.observe([seen(-8, 0)], 0, 0);
  for (let t = 50; t <= 1000; t += 50) view.rotate([0, 0, 0], t);
  view.observe([seen(-4, 0)], 1000, 1000);
  near(view.read(1000)!.x, -6, 0.5);
}
