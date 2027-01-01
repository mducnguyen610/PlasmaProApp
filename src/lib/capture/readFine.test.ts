// node src/lib/capture/readFine.test.ts
// Ảnh gốc 1800 × 2400, tem rộng khoảng 9% khung như khi chụp cách 15-20 cm.
import assert from 'node:assert/strict';
import { applyHomography, homographyFrom, type Quad } from '../measure/stampCalibration.ts';
import { findStamps, inspectCharts, type Crop } from './colorGrid.ts';
import { readFine } from './readFine.ts';
import { STAMP_RGB, type Raster } from './stampColor.ts';

const W = 1800,
  H = 2400;
const paper = [205, 203, 198];
function photo(stamps: { x: number; y: number; side: number; turn: number }[]): Raster {
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] = paper[c];
  for (const { x, y, side, turn } of stamps) {
    const corner = (u: number, v: number): [number, number] => [
      x + side * (u * Math.cos(turn) - v * Math.sin(turn)),
      y + side * (u * Math.sin(turn) + v * Math.cos(turn)),
    ];
    const quad = [corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5)];
    const inverse = homographyFrom(quad, [
      [0, 0],
      [15, 0],
      [15, 15],
      [0, 15],
    ])!;
    for (let py = Math.floor(y - side); py < y + side; py++)
      for (let px = Math.floor(x - side); px < x + side; px++) {
        const [u, v] = applyHomography(inverse, [px + 0.5, py + 0.5]);
        if (Math.min(u, v) < 0 || Math.max(u, v) >= 15) continue;
        const border = Math.min(u, v) < 1 || Math.max(u, v) >= 14;
        const seam = (u - 1) % 4.5 >= 4 || (v - 1) % 4.5 >= 4;
        const rgb = border
          ? [238, 238, 236]
          : seam
            ? [25, 25, 25]
            : STAMP_RGB[3 * Math.floor((v - 1) / 4.5) + Math.floor((u - 1) / 4.5)];
        for (let c = 0; c < 3; c++) data[4 * (py * W + px) + c] = rgb[c];
      }
  }
  return { data, width: W, height: H };
}

/** Cắt và thu nhỏ bằng trung bình vùng. soft: làm nhòe thêm khi đọc cả ảnh, giống bản thu nhỏ trên máy thật. */
const opener = (source: Raster, log: number[]) => async (longest: number, region?: Crop) => {
  log.push(longest);
  const box = region ?? { originX: 0, originY: 0, width: W, height: H };
  const scale = Math.min(1, longest / Math.max(box.width, box.height));
  const width = Math.round(box.width * scale),
    height = Math.round(box.height * scale);
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const reach = region ? 0.5 : 1.8;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0];
      let n = 0;
      for (let j = -3; j <= 3; j++)
        for (let i = -3; i <= 3; i++) {
          const sx = Math.floor(box.originX + (x + 0.5 + (i / 3) * reach) / scale),
            sy = Math.floor(box.originY + (y + 0.5 + (j / 3) * reach) / scale);
          if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
          for (let c = 0; c < 3; c++) sum[c] += source.data[4 * (sy * W + sx) + c];
          n++;
        }
      for (let c = 0; c < 3; c++) data[4 * (y * width + x) + c] = sum[c] / Math.max(1, n);
    }
  return { data, width, height } as Raster;
};
const middle = (q: Quad) => [0, 1].map((k) => q.reduce((s, p) => s + p[k], 0) / 4);

{
  const log: number[] = [];
  const open = opener(photo([{ x: 700, y: 1500, side: 110, turn: 0.2 }]), log);
  assert.equal(inspectCharts(await open(800), W, H).readings.length, 0, 'bản thu nhỏ không đủ nét để đọc');
  const read = await readFine(open, W, H);
  assert.equal(read.readings.length, 1, 'bản thu nhỏ mất khe tem vẫn đọc được trên vùng cắt');
  const [x, y] = middle(read.stamps[0]);
  assert.ok(Math.hypot(x * W - 700, y * H - 1500) < 2, 'tọa độ quy về ảnh gốc');
  assert.ok(read.evidence[0].depth! > 0.75, 'độ rõ khe ' + read.evidence[0].depth);
  assert.equal(read.readings[0].method, 'automatic');
  assert.equal(read.whole.width, 600);
  assert.ok(log.includes(480));
}
{
  // Mức 0,49 đến 0,64 đo trên máy Sony: đọc được tem nhưng ảnh nét bị báo là mờ (ngưỡng 0,65).
  const open = opener(photo([{ x: 700, y: 1500, side: 130, turn: 0.2 }]), []);
  assert.ok(inspectCharts(await open(800), W, H).evidence[0].depth! < 0.65);
  assert.ok((await readFine(open, W, H)).evidence[0].depth! > 0.9);
}
{
  const two = [
    { x: 500, y: 800, side: 170, turn: 0 },
    { x: 1250, y: 1700, side: 170, turn: -0.3 },
  ];
  const read = await readFine(opener(photo(two), []), W, H);
  assert.equal(read.readings.length, 2, 'hai tem đọc đủ, không lặp');
  assert.equal(read.evidence.length, 2);
}
{
  // Khung xem: tìm quanh chỗ cũ cho cùng kết quả với tìm cả khung, tem nhảy ra xa thì tìm lại cả khung.
  const at = async (x: number, y: number) => opener(photo([{ x, y, side: 170, turn: 0.1 }]), [])(800);
  const first = await at(700, 1500);
  const known = findStamps(first, 24, true).corners;
  assert.equal(known.length, 1);
  assert.deepEqual(findStamps(first, 24, true, known).corners, known);
  for (const [x, y] of [
    [800, 1420],
    [1400, 500],
  ]) {
    const next = await at(x, y);
    assert.deepEqual(findStamps(next, 24, true, known).corners, findStamps(next, 24, true).corners);
  }
  const clock = (near?: typeof known) => {
    const began = performance.now();
    for (let i = 0; i < 20; i++) findStamps(first, 24, true, near);
    return (performance.now() - began) / 20;
  };
  clock();
  console.log(`tìm cả khung ${clock().toFixed(1)} ms, quanh chỗ cũ ${clock(known).toFixed(1)} ms`);
}
{
  const log: number[] = [];
  const read = await readFine(opener(photo([]), log), W, H);
  assert.equal(read.readings.length, 0);
  assert.deepEqual(log, [800, 1180], 'không thấy tem thì thử thêm đúng một lượt');
}
console.log('PASS đọc tem trên vùng cắt từ ảnh gốc');
