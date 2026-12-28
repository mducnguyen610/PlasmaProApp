// Chạy: node src/lib/measure/tissueRegions.test.ts
// Vùng mô theo ảnh: kiểm tra đa giác, phiên bản, xác nhận lại sau khi sửa, chỉ dùng phiên bản đã xác nhận, dựng lại lớp vùng.
import assert from 'node:assert/strict';
import {
  applyTissue,
  newRegionId,
  polygonProblem,
  rasterize,
  regionProblems,
  REGION_TISSUES,
  segmentationRegions,
  selfIntersects,
  starterPolygon,
  tissueExport,
  tissueState,
  tissueSummary,
  type TissueRegion,
} from './tissueRegions.ts';

const r4 = (v: number) => Math.round(v * 10000) / 10000;
const sq = (x: number, y: number, s: number): [number, number][] =>
  [
    [x, y],
    [x + s, y],
    [x + s, y + s],
    [x, y + s],
  ].map(([a, b]) => [r4(a), r4(b)] as [number, number]);
const two: TissueRegion[] = [
  { id: 'R1', tissue: 'granulation', polygon: sq(0.1, 0.1, 0.2) },
  { id: 'R2', tissue: 'granulation', polygon: sq(0.5, 0.1, 0.2) },
  { id: 'R3', tissue: 'necrotic', polygon: sq(0.3, 0.5, 0.2) },
];

// Danh mục: dùng mã có sẵn, bỏ "Không xác định".
assert.deepEqual(
  REGION_TISSUES.map((t) => t.code),
  ['granulation', 'epithelial', 'slough', 'necrotic'],
);

// Kiểm tra đa giác.
assert.equal(polygonProblem(sq(0.1, 0.1, 0.2)), null);
assert.match(
  polygonProblem([
    [0.1, 0.1],
    [0.2, 0.2],
  ])!,
  /ít nhất 3/,
);
assert.match(
  polygonProblem([
    [0.1, 0.1],
    [1.2, 0.1],
    [0.5, 0.5],
  ])!,
  /ngoài ảnh/,
);
assert.equal(
  selfIntersects([
    [0, 0],
    [1, 1],
    [1, 0],
    [0, 1],
  ]),
  true,
);
assert.match(
  polygonProblem([
    [0.1, 0.1],
    [0.4, 0.4],
    [0.4, 0.1],
    [0.1, 0.4],
  ])!,
  /cắt nhau/,
);
assert.match(polygonProblem(sq(0.1, 0.1, 0.01))!, /quá nhỏ/);
assert.equal(polygonProblem(starterPolygon(0.99, 0.01)), null, 'vùng mặc định luôn nằm trong ảnh');
assert.deepEqual(regionProblems(two), []);
assert.equal(regionProblems([two[0], { ...two[1], id: 'R1' }]).length, 1, 'mã vùng trùng');
assert.equal(newRegionId(two), 'R4');

// Chưa gán: không tự tạo vùng (ảnh cũ chỉ có viền hoặc tính chất).
assert.equal(tissueState(undefined), 'none');
assert.equal(applyTissue(undefined, [], 'u', 't0'), undefined);

// Lưu nháp: 2 mô hạt + 1 mô hoại tử, phiên bản 1, chưa xác nhận.
const v1 = applyTissue(undefined, two, 'u-doc', '2026-12-09T02:00:00Z')!;
assert.equal(v1.version, 1);
assert.equal(tissueState(v1), 'draft');
assert.equal(tissueSummary(v1.regions), '2 Mô hạt · 1 Mô hoại tử');
assert.equal(segmentationRegions(v1), null, 'nháp không vào tập phân đoạn');
assert.equal(tissueExport(v1).tissue_regions, null);

// Lưu lại không đổi gì: không tăng phiên bản.
assert.equal(applyTissue(v1, two, 'u-doc', 't1'), v1);

// Xác nhận.
const c1 = applyTissue(v1, two, 'u-doc', '2026-12-09T02:05:00Z', true)!;
assert.equal(c1.version, 1);
assert.equal(tissueState(c1), 'confirmed');
assert.equal(segmentationRegions(c1)!.length, 3);
assert.equal(tissueExport(c1).tissue_regions!.length, 3);
assert.equal(tissueExport(c1).tissue_regions![2].tissue_code, 'necrotic');

// Sửa một vùng sau xác nhận: phiên bản 2, phải xác nhận lại; hai vùng còn lại giữ nguyên.
const edited = c1.regions.map((r) => (r.id === 'R2' ? { ...r, polygon: sq(0.55, 0.15, 0.2) } : r));
const v2 = applyTissue(c1, edited, 'u-doc', '2026-12-09T02:10:00Z')!;
assert.equal(v2.version, 2);
assert.equal(tissueState(v2), 'draft');
assert.equal(v2.confirmedVersion, 1, 'giữ dấu phiên bản đã xác nhận trước');
assert.equal(segmentationRegions(v2), null);
assert.deepEqual(v2.regions.find((r) => r.id === 'R1')!.polygon, two[0].polygon);
assert.deepEqual(v2.regions.find((r) => r.id === 'R3')!.polygon, two[2].polygon);
// Đổi loại mô cũng là sửa.
const v3 = applyTissue(
  c1,
  c1.regions.map((r) => (r.id === 'R3' ? { ...r, tissue: 'slough' as const } : r)),
  'u',
  't',
)!;
assert.equal(v3.version, 2);
assert.equal(tissueState(v3), 'draft');
// Lịch sử ghi người sửa, thời điểm, phiên bản.
assert.deepEqual(
  v2.history!.map((h) => [h.action, h.version]),
  [
    ['save', 1],
    ['confirm', 1],
    ['save', 2],
  ],
);

// Lưu đa giác lỗi bị chặn.
assert.throws(
  () =>
    applyTissue(
      v1,
      [
        {
          id: 'R1',
          tissue: 'granulation',
          polygon: [
            [0, 0],
            [1, 1],
            [1, 0],
            [0, 1],
          ],
        },
      ],
      'u',
      't',
    ),
  /cắt nhau/,
);

// Dựng lại lớp vùng từ dữ liệu xuất: ô trong vùng mô hạt mang mã 1, ô trong vùng hoại tử mang mã 4, nền 0.
const exp = tissueExport(c1).tissue_regions!;
const mask = rasterize(
  exp.map((r) => ({ id: r.region_id, tissue: r.tissue_code, polygon: r.polygon })),
  100,
  100,
);
assert.equal(mask[20 * 100 + 20], 1);
assert.equal(mask[20 * 100 + 60], 1);
assert.equal(mask[60 * 100 + 40], 4);
assert.equal(mask[90 * 100 + 90], 0);
let g = 0;
for (const v of mask) if (v === 1) g++;
assert.ok(Math.abs(g - 800) <= 40, `số ô mô hạt ${g} gần 2 x 0,04 x 10000`);

console.log('tissueRegions: đạt');
