// Chạy: node src/lib/ai/result.test.ts
import { forTarget, fromV5, offStamps, recognizeV5, V5_ID } from './v5.ts';
import { automaticMeasurement, otherRois, roiFrom } from '../capture/recognition.ts';
import { evaluateCandidates, evaluatePixels } from '../capture/quality.ts';
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import type { WoundDetection } from '../capture/woundDetect.ts';
import { fromColorDetection } from './result.ts';

const none = fromColorDetection(null, 'm', '1');
assert.deepEqual(none, {
  found: false,
  box: null,
  hull: [],
  center: null,
  areaFraction: null,
  areaCm2: null,
  contrast: null,
  confidence: null,
  modelId: 'm',
  modelVersion: '1',
});

const base: WoundDetection = {
  found: false,
  box: null,
  hull: [],
  center: null,
  areaFraction: 0,
  contrast: 0,
  meanLuma: null,
  clippedFraction: 0,
  width: 100,
  height: 100,
};
const miss = fromColorDetection(base, 'm', '1');
assert.equal(miss.found, false);
assert.equal(miss.box, null);
assert.equal(miss.areaFraction, null);

const hit: WoundDetection = {
  ...base,
  found: true,
  box: { x: 0.2, y: 0.3, width: 0.4, height: 0.2 },
  hull: [
    [0.2, 0.3],
    [0.6, 0.3],
    [0.6, 0.5],
  ],
  center: { x: 0.4, y: 0.4 },
  areaFraction: 0.05,
  contrast: 12.5,
};
const r = fromColorDetection(hit, 'color_lab_otsu_v1', '1');
assert.equal(r.found, true);
assert.deepEqual(r.box, hit.box);
assert.deepEqual(r.hull, hit.hull);
assert.deepEqual(r.center, hit.center);
assert.equal(r.areaFraction, 0.05);
assert.equal(r.contrast, 12.5);
assert.equal(r.confidence, null);
assert.equal(r.modelId, 'color_lab_otsu_v1');
assert.equal(r.modelVersion, '1');
// Không có thước đo: areaCm2 null, không suy từ areaFraction. Có diện tích một điểm ảnh: 0,05 x 100 x 100 x 0,01 = 5 cm².
assert.equal(r.areaCm2, null);
assert.equal(fromColorDetection(hit, 'm', '1', 0.01).areaCm2, 5);
assert.equal(fromColorDetection(hit, 'm', '1', 0).areaCm2, null);
// Mặt nạ sau khi loại phần đệm trên ảnh ngang, có hai vết tách biệt.
function packed(w: number, h: number, boxes: number[][]) {
  const bits = Buffer.alloc(Math.ceil((w * h) / 8));
  for (const [x, y, width, height] of boxes) {
    for (let j = y; j < y + height; j++)
      for (let i = x; i < x + width; i++) {
        const k = j * w + i;
        bits[k >> 3] |= 1 << (k & 7);
      }
  }
  return `${w}:${h}:${bits.toString('base64')}`;
}
const mask = packed(512, 256, [
  [32, 32, 128, 64],
  [352, 128, 64, 32],
]);
const result = fromV5(mask);
assert.equal(result.modelId, V5_ID);
assert.equal(result.areaFraction, 0.0625);
assert.equal(result.areaCm2, null);
assert.equal(result.confidence, null);
assert.equal(forTarget(result, [0.2, 0.2])?.areaFraction, 0.0625);
assert.equal(forTarget(result, [0.75, 0.55])?.areaFraction, 0.015625);
assert.equal(forTarget(result, [0.5, 0.5]), null);
assert.equal(forTarget(r, [0, 0]), r);
assert.equal(fromV5(packed(256, 512, [[32, 64, 64, 128]])).areaFraction, 0.0625);
assert.equal(fromV5(packed(512, 512, [[0, 2, 150, 150]])).found, false);
// Vùng nằm trên tem không phải vết. Vùng khác, kể cả vùng lớn chứa tem, vẫn giữ.
{
  const quad = (x: number, y: number, side: number): [number, number][] =>
    [
      [x, y],
      [x + side, y],
      [x + side, y + side],
      [x, y + side],
    ].map(([u, v]) => [u / 512, v / 512]);
  const two = fromV5(
    packed(512, 512, [
      [100, 100, 60, 60],
      [300, 300, 40, 40],
    ]),
  );
  const left = offStamps(two, [quad(95, 95, 75)]);
  assert.ok(left.found && Math.abs(left.center!.x - 320 / 512) < 0.01);
  assert.equal(left.alternatives?.length, 0);
  assert.equal(offStamps(two, [quad(95, 95, 75), quad(290, 290, 60)]).found, false);
  assert.equal(offStamps(two, []), two);
  const wide = fromV5(packed(512, 512, [[100, 100, 200, 200]]));
  assert.equal(offStamps(wide, [quad(120, 120, 60)]).found, true);
}
assert.equal(fromV5(packed(512, 512, [[20, 30, 2, 2]])).found, false);
// 512² × 0,02% = 52,4288 pixel. Không loại nhầm vùng nhỏ khi có vùng lớn.
const small = fromV5(
  packed(512, 512, [
    [32, 32, 128, 64],
    [320, 320, 8, 8],
    [400, 400, 13, 4],
  ]),
);
// 54 pixel nhưng chỉ còn 47 sau rút gọn, dưới ngưỡng đa giác.
assert.equal(fromV5(packed(512, 512, [[100, 100, 9, 6]])).found, false);
assert.equal(small.alternatives?.length, 1);
assert.equal(forTarget(small, [324 / 512, 323 / 512])?.areaFraction, 64 / (512 * 512));
assert.equal(forTarget(small, [405 / 512, 402 / 512]), null);
assert.equal(forTarget(small, [0.5, 0.5]), null);
assert.equal(forTarget({ ...small, alternatives: [small] }, [0.15, 0.1]), null);
assert.equal(fromV5(packed(512, 256, [[100, 100, 6, 5]])).found, true);
assert.equal(fromV5(packed(512, 512, [[0, 40, 10, 10]])).found, false);
// Chụp từng phần: khung cắt ngang vết nên giữ vùng chạm mép, đúng diện tích, tọa độ trong ảnh. Vùng bên trong không đổi.
for (const [at, x, y] of [
  [[0, 100, 150, 150], 0, 100],
  [[362, 100, 150, 150], 362, 100],
  [[100, 0, 150, 150], 100, 0],
  [[100, 362, 150, 150], 100, 362],
  [[0, 0, 150, 150], 0, 0],
  [[362, 362, 150, 150], 362, 362],
] as [number[], number, number][]) {
  const cut = packed(512, 512, [at]);
  assert.equal(fromV5(cut).found, false);
  const part = fromV5(cut, true),
    side = 150 / 512;
  assert.ok(part.found && part.hull.every((p) => p.every((v) => v >= 0 && v <= 1)));
  assert.ok(Math.abs(part.areaFraction! - side * side) < 0.001);
  assert.ok(Math.abs(part.box!.x - x / 512) < 0.003 && Math.abs(part.box!.y - y / 512) < 0.003);
}
assert.deepEqual(fromV5(mask, true), result);
assert.equal(fromV5(packed(512, 512, [[0, 0, 512, 512]]), true).found, false);
assert.throws(() => fromV5('512:512:AA=='));
// Hai vết có độ nét khác nhau. Đổi điểm qua lại phải đổi cả vùng kiểm tra lẫn kết quả.
const pixels = new Uint8Array(256 * 128 * 4);
for (let y = 0; y < 128; y++)
  for (let x = 0; x < 256; x++) {
    const offset = (y * 256 + x) * 4;
    pixels.fill(x < 128 && x % 2 ? 190 : 90, offset, offset + 3);
  }
const sharpness = (x: number, y: number) =>
  evaluatePixels(pixels, 256, 128, roiFrom(forTarget(result, [x, y]))).sharpness;
const reversed = { ...result.alternatives![0], alternatives: [result] };
const candidate = evaluateCandidates(pixels, 256, 128, roiFrom(reversed), otherRois(reversed));
assert.deepEqual(candidate.checkedRoi, roiFrom(result));
assert.notEqual(candidate.sharpness, 'warn');
assert.notEqual(sharpness(0.2, 0.2), 'warn');
assert.equal(sharpness(0.75, 0.55), 'warn');
assert.notEqual(sharpness(0.2, 0.2), 'warn');

// AR kèm V5, bộ dò màu dự phòng và ảnh không có AR phải phân biệt được khi xuất.
const ar = { areaCm2: 4.2, depthM: 0.2, cosTilt: 1 };
const v5 = automaticMeasurement(result, ar, true, true);
assert.equal(v5.method, 'ar_pinhole_v5_mask');
assert.equal(v5.status, 'estimated_unvalidated');
assert.ok(!v5.reasonCodes.includes('COLOR_SEGMENTATION_HEURISTIC'));
assert.ok(v5.reasonCodes.includes('V5_SEGMENTATION'));
assert.equal(automaticMeasurement(r, ar, true, true).method, 'ar_pinhole_color_mask');
assert.equal(automaticMeasurement(result, null, false, true).method, null);

async function checkFallback() {
  const fallback = async () => r;
  assert.equal(
    await recognizeV5(async () => {
      throw Error('runtime');
    }, fallback),
    r,
  );
  assert.equal(await recognizeV5(async () => 'bad', fallback), r);
  const blank = await recognizeV5(async () => packed(512, 512, []), fallback);
  assert.equal(blank.found, false);
  assert.equal(blank.modelId, V5_ID);
  assert.equal((await recognizeV5(async () => mask, fallback)).modelId, V5_ID);
  const cut = packed(512, 512, [[0, 100, 150, 150]]);
  assert.equal((await recognizeV5(async () => cut, fallback)).found, false);
  assert.equal((await recognizeV5(async () => cut, fallback, true)).found, true);
  // V5 treo: tới 12 giây thì dùng bộ dò màu, kết quả V5 đến muộn bị bỏ.
  mock.timers.enable({ apis: ['setTimeout'] });
  let answer!: (mask: string) => void,
    calls = 0,
    settled = false;
  const slow = recognizeV5(
    () =>
      new Promise<string>((resolve) => {
        answer = resolve;
      }),
    async () => {
      calls++;
      return r;
    },
  );
  void slow.then(() => {
    settled = true;
  });
  const flush = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  mock.timers.tick(11999);
  await flush();
  assert.equal(settled, false);
  mock.timers.tick(1);
  await flush();
  assert.equal(settled, true);
  answer(mask);
  await flush();
  assert.equal(await slow, r);
  assert.equal(calls, 1);
  mock.timers.reset();
  // V5 chạy được nhưng không thấy vết: không thay bằng bộ dò màu.
  await recognizeV5(
    async () => packed(512, 512, []),
    async () => {
      calls++;
      return r;
    },
  );
  assert.equal(calls, 1);
  // Cả hai cùng lỗi: báo lỗi cho màn chụp để mở đường khoanh tay.
  await assert.rejects(
    recognizeV5(
      async () => {
        throw Error('v5');
      },
      async () => {
        throw Error('color');
      },
    ),
    /color/,
  );
  console.log('ai/result.test: ok');
}
void checkFallback().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
