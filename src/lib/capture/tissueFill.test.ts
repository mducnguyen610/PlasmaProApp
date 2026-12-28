// Chạy: node src/lib/capture/tissueFill.test.ts
import assert from 'node:assert/strict';
import { fillCrop, fillTissue } from './tissueFill.ts';
import { joinRegion } from '../measure/tissueGeometry.ts';
import {
  applyTissue,
  polygonArea,
  polygonProblem,
  sameRegions,
  tissueExport,
  type TissueRegion,
} from '../measure/tissueRegions.ts';
import { pointInPolygon } from './captureSteps.ts';
import type { Point } from '../images/imageLabel.ts';

const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const outline = box(0.2, 0.2, 0.8, 0.8),
  crop = fillCrop(outline);
assert.ok(crop.x < 0.2 && crop.x + crop.width > 0.8);
assert.deepEqual(fillCrop(box(0, 0, 1, 1)), { x: 0, y: 0, width: 1, height: 1 }, 'Không đọc ra ngoài ảnh');

// Nửa trái đỏ, nửa phải vàng. Ngoài viền cũng đỏ để thấy được nếu tô lan.
const N = 160,
  data = new Uint8Array(N * N * 4).fill(255);
for (let i = 0; i < N * N; i++) {
  const x = crop.x + (((i % N) + 0.5) / N) * crop.width;
  (x < 0.5 ? [170, 45, 45] : [214, 190, 110]).forEach((v, c) => {
    data[i * 4 + c] = v;
  });
}
const pixels = { data, width: N, height: N };
const red = fillTissue(pixels, crop, [0.35, 0.5], outline, [])!;
assert.equal(polygonProblem(red), null);
assert.ok(Math.abs(polygonArea(red) - 0.3 * 0.6) < 0.012, 'Đúng nửa trái, dừng ở viền vết');
assert.ok(!pointInPolygon([0.6, 0.5], red) && !pointInPolygon([0.19, 0.5], red));
const half = fillTissue(pixels, crop, [0.35, 0.3], outline, [[box(0.2, 0.5, 0.8, 0.8)]])!;
assert.ok(Math.abs(polygonArea(half) - 0.3 * 0.3) < 0.012, 'Không tô đè vùng đã gán loại mô khác');
assert.equal(fillTissue(pixels, crop, [0.1, 0.5], outline, []), null, 'Chạm ngoài phần ảnh đã đọc');
assert.equal(
  fillTissue(pixels, crop, [0.35, 0.6], outline, [[box(0.2, 0.5, 0.8, 0.8)]]),
  null,
  'Chạm vào vùng của mô khác',
);

// Vạch chặn giữa vùng cùng màu: chỉ tô phía có điểm chạm, dù hai đầu vạch chưa chạm hẳn bờ.
const walled = fillTissue(
  pixels,
  crop,
  [0.35, 0.3],
  outline,
  [],
  [
    [
      [0.215, 0.5],
      [0.35, 0.5],
      [0.495, 0.5],
    ],
  ],
)!;
assert.ok(Math.abs(polygonArea(walled) - 0.3 * 0.3) < 0.012, 'Dừng ở vạch chặn');
assert.ok(
  polygonArea(
    fillTissue(
      pixels,
      crop,
      [0.35, 0.3],
      outline,
      [],
      [
        [
          [0.3, 0.5],
          [0.35, 0.5],
        ],
      ],
    )!,
  ) > 0.16,
  'Vạch hở thì vẫn tô qua',
);

const region = (id: string, polygon: Point[], more: Partial<TissueRegion> = {}): TissueRegion => ({
  id,
  tissue: 'granulation',
  polygon,
  source: 'tap',
  ...more,
});
const a = region('R1', box(0.2, 0.2, 0.4, 0.4)),
  far = region('R2', box(0.6, 0.6, 0.7, 0.7)),
  other = region('R3', box(0.3, 0.3, 0.5, 0.5), { tissue: 'slough' });
assert.equal(joinRegion([a], far, 1).length, 2, 'Cách xa thì là vùng riêng');
assert.deepEqual(joinRegion([other], a, 1), [other, a], 'Không nối hai loại mô khác nhau');
const joined = joinRegion([a, other], region('R4', box(0.35, 0.2, 0.55, 0.4), { source: 'draw' }), 1);
assert.deepEqual(
  joined.map((r) => r.id),
  ['R1', 'R3'],
  'Giữ số và mã của vùng cũ',
);
assert.equal(joined[0].source, 'mixed');
assert.ok(Math.abs(polygonArea(joined[0].polygon) - 0.35 * 0.2) < 0.004);
const bridge = joinRegion([a, other, far], region('R5', box(0.35, 0.35, 0.65, 0.65)), 1.5);
assert.deepEqual(
  bridge.map((r) => r.id),
  ['R1', 'R3'],
  'Một vùng nối hai vùng cũ thành một',
);
assert.equal(joinRegion([{ ...a, edited: true }], region('R6', box(0.3, 0.3, 0.5, 0.5)), 1)[0].edited, true);

// Nguồn của vùng đi theo tới tệp xuất. Nhãn cũ không có nguồn vẫn đọc như trước.
const label = applyTissue(undefined, joined, 'bs', '2026-12-24T00:00:00Z', true)!;
assert.deepEqual(
  tissueExport(label).tissue_regions!.map((r) => [r.source, r.edited]),
  [
    ['mixed', false],
    ['tap', false],
  ],
);
const old = { id: 'R1', tissue: 'granulation' as const, polygon: a.polygon };
assert.equal(applyTissue(applyTissue(undefined, [old], 'bs', '1'), [old], 'bs', '2')!.version, 1);
assert.equal(tissueExport(applyTissue(undefined, [old], 'bs', '1', true)).tissue_regions![0].source, 'draw');
assert.ok(sameRegions([old], [old]));
console.log('tissueFill: đạt');
