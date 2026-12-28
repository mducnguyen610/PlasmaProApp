// Chạy: node src/lib/measure/tissueGeometry.test.ts
import assert from 'node:assert/strict';
import { cutRegion, eraseRegions, placeRegion, restOf } from './tissueGeometry.ts';
import {
  applyTissue,
  inRegion,
  labelPoint,
  rasterize,
  regionArea,
  regionPath,
  regionProblems,
  tissueExport,
  type RegionTissue,
  type TissueRegion,
} from './tissueRegions.ts';
import { tissueComposition } from '../assessment/criteriaAssessment.ts';
import type { Point } from '../images/imageLabel.ts';

const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const region = (
  id: string,
  tissue: RegionTissue,
  polygon: Point[],
  more: Partial<TissueRegion> = {},
): TissueRegion => ({ id, tissue, polygon, ...more });
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.002, `${what}: ${a} so với ${b}`);
const outline = box(0.2, 0.2, 0.8, 0.8);

// Vùng mới cắt phần trùng của vùng cũ, tổng diện tích không cộng trùng.
const red = region('R1', 'granulation', box(0.2, 0.2, 0.6, 0.8));
const over = placeRegion([red], region('R2', 'slough', box(0.5, 0.2, 0.8, 0.8)), 1)!;
assert.deepEqual(
  over.map((r) => r.id),
  ['R1', 'R2'],
);
near(regionArea(over[0]), 0.3 * 0.6, 'Vùng cũ bị cắt');
near(regionArea(over[1]), 0.3 * 0.6, 'Vùng mới giữ nguyên');
assert.equal(tissueComposition(outline, over)!.overlap, 0);

// Vùng nhỏ chạm bên trong: vùng lớn có lỗ, tỷ lệ tính đúng, tệp xuất giữ lỗ.
const island = placeRegion([red], region('R2', 'slough', box(0.3, 0.4, 0.4, 0.5), { source: 'tap' }), 1, ['R1'])!;
assert.equal(island[0].holes?.length, 1);
near(regionArea(island[0]), 0.24 - 0.01, 'Vùng lớn trừ lỗ');
assert.ok(!inRegion([0.35, 0.45], island[0]) && inRegion([0.35, 0.45], island[1]));
const comp = tissueComposition(outline, island)!;
assert.equal(comp.overlap, 0);
assert.ok(Math.abs(comp.pct.slough! - (100 * 0.01) / 0.36) < 0.4);
assert.equal(regionPath(island[0]).split('Z').length - 1, 2, 'Bờ ngoài và một lỗ');
const saved = applyTissue(undefined, island, 'bs', '2026-12-24T00:00:00Z', true)!;
assert.equal(tissueExport(saved).tissue_regions![0].holes.length, 1);
assert.equal(
  applyTissue(saved, JSON.parse(JSON.stringify(saved.regions)), 'bs', '2')!.version,
  1,
  'Mở lại không đổi phiên bản',
);
assert.equal(rasterize(island, 100, 100)[45 * 100 + 35], 3);

const ring = placeRegion(
  [region('R1', 'slough', box(0.3, 0.3, 0.7, 0.7))],
  region('R2', 'granulation', box(0.2, 0.2, 0.8, 0.8)),
  1,
)![1];
assert.ok(inRegion(labelPoint(ring), ring), 'Số của vùng vành khăn nằm trong vùng');

// Khoanh mô nền quanh vùng nhỏ đã gán: vùng nhỏ được giữ.
const around = placeRegion(
  [region('R1', 'slough', box(0.3, 0.4, 0.4, 0.5))],
  region('R2', 'granulation', box(0.2, 0.2, 0.6, 0.8)),
  1,
)!;
assert.deepEqual(
  around.map((r) => [r.tissue, r.holes?.length ?? 0]),
  [
    ['slough', 0],
    ['granulation', 1],
  ],
);
// Vùng cũ bị cắt làm đôi: hai vùng, mã không trùng.
const split = placeRegion([red], region('R2', 'necrotic', box(0.1, 0.45, 0.7, 0.55)), 1)!;
assert.equal(split.filter((r) => r.tissue === 'granulation').length, 2);
assert.deepEqual(regionProblems(split), []);
// Vùng cũ bị phủ hết thì mất. Chạm không cho cắt thì vùng mới nhường.
assert.deepEqual(
  placeRegion(
    [region('R1', 'slough', box(0.3, 0.3, 0.4, 0.6))],
    region('R2', 'necrotic', box(0.29, 0.29, 0.41, 0.61)),
    1,
  )!.map((r) => r.id),
  ['R2'],
);
assert.equal(placeRegion([red], region('R2', 'slough', box(0.3, 0.4, 0.4, 0.5)), 1, []), null);
// Nối cùng loại giữ lỗ của loại khác.
const joined = placeRegion(island, region('R3', 'granulation', box(0.55, 0.2, 0.7, 0.8)), 1)!;
assert.deepEqual(
  joined.map((r) => [r.id, r.holes?.length ?? 0]),
  [
    ['R1', 1],
    ['R2', 0],
  ],
);
// Khe hẹp giữa hai lần chạm được lấp nhưng không lấn vùng loại khác.
const gap = placeRegion(island, region('R3', 'granulation', box(0.603, 0.2, 0.7, 0.8)), 1)!;
assert.equal(gap.length, 2);
assert.equal(gap[0].holes?.length, 1);
assert.equal(tissueComposition(outline, gap)!.overlap, 0);

// Tô phần còn lại.
const rest = restOf(outline, island);
near(
  rest.reduce((n, r) => n + regionArea(r), 0),
  0.36 - 0.24,
  'Phần còn lại',
);
assert.equal(
  restOf(outline, [region('R1', 'granulation', box(0.203, 0.203, 0.797, 0.797))]).length,
  0,
  'Bỏ dải mỏng quanh bờ',
);
// Phần không rõ được tính là đã xem nhưng không vào bốn loại mô.
const unknown = tissueComposition(outline, [red, region('R2', 'tissue_unknown', box(0.6, 0.2, 0.8, 0.8))])!;
assert.ok(unknown.coverage > 99 && unknown.pct.tissue_unknown! > 32 && unknown.pct.slough === null);
assert.equal(
  tissueExport(applyTissue(undefined, [{ ...red, blend: true }], 'bs', '1', true)).tissue_regions![0].mixed_tissue,
  true,
);

// Nhiều thao tác ngẫu nhiên: không chồng, không vùng hỏng, không trùng mã, lưu được.
// Hai bờ gần trùng nhau từng làm thư viện cắt dừng với lỗi "Unable to complete output ring".
const [hard, ...walls] = [
  [
    [0.4753, 0.2737],
    [0.4886, 0.2302],
    [0.5241, 0.2457],
    [0.5564, 0.25],
    [0.5815, 0.2772],
    [0.6059, 0.2934],
    [0.6587, 0.2686],
    [0.6759, 0.3021],
    [0.6796, 0.341],
    [0.6942, 0.3673],
    [0.7465, 0.3817],
    [0.7597, 0.4166],
    [0.7533, 0.454],
    [0.7519, 0.4591],
    [0.7381, 0.4553],
    [0.7382, 0.4529],
    [0.7262, 0.4377],
    [0.7323, 0.4537],
    [0.7087, 0.4472],
    [0.6941, 0.4209],
    [0.694, 0.4199],
    [0.7172, 0.4263],
    [0.714, 0.4222],
    [0.7111, 0.4219],
    [0.7118, 0.4199],
    [0.6931, 0.4101],
    [0.6905, 0.382],
    [0.6733, 0.3485],
    [0.6533, 0.3579],
    [0.6527, 0.3568],
    [0.6528, 0.3581],
    [0.6204, 0.3733],
    [0.596, 0.3571],
    [0.5763, 0.3357],
    [0.5818, 0.3394],
    [0.6334, 0.3153],
    [0.6302, 0.3083],
    [0.619, 0.3162],
    [0.5717, 0.3307],
    [0.5709, 0.3299],
    [0.5695, 0.3297],
    [0.5667, 0.3269],
    [0.5249, 0.288],
    [0.5022, 0.2877],
    [0.4865, 0.271],
  ],
  [
    [0.7294, 0.5],
    [0.72, 0.5349],
    [0.6529, 0.5497],
    [0.6415, 0.5721],
    [0.6486, 0.608],
    [0.65, 0.65],
    [0.5923, 0.6271],
    [0.5705, 0.6386],
    [0.5673, 0.7071],
    [0.5297, 0.6872],
    [0.4999, 0.663],
    [0.4727, 0.6723],
    [0.4235, 0.7351],
    [0.4236, 0.65],
    [0.3562, 0.6978],
    [0.3718, 0.6283],
    [0.3636, 0.5991],
    [0.3278, 0.5877],
    [0.2951, 0.5665],
    [0.3435, 0.5248],
    [0.2604, 0.5],
    [0.2845, 0.466],
    [0.2838, 0.4297],
    [0.3561, 0.4266],
    [0.3445, 0.387],
    [0.368, 0.3681],
    [0.364, 0.3129],
    [0.4198, 0.3426],
    [0.4466, 0.3355],
    [0.4645, 0.2762],
    [0.5, 0.2918],
    [0.5324, 0.2961],
    [0.5575, 0.3233],
    [0.5818, 0.3395],
    [0.6346, 0.3146],
    [0.6517, 0.3482],
    [0.6555, 0.3869],
    [0.6701, 0.4132],
    [0.7224, 0.4277],
    [0.7357, 0.4627],
  ],
] as Point[][];
const cutHard = placeRegion(
  walls.map((polygon, i) => region(`H${i}`, 'slough', polygon)),
  region('N', 'granulation', hard),
  1,
  [],
);
assert.deepEqual(regionProblems(cutHard ?? []), []);

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const kinds: RegionTissue[] = ['granulation', 'slough', 'necrotic', 'tissue_unknown'];
let steps = 0;
for (let run = 0; run < 15; run++) {
  let list: TissueRegion[] = [];
  for (let k = 0; k < 12; k++) {
    const cx = 0.2 + 0.6 * rnd(),
      cy = 0.2 + 0.6 * rnd(),
      r = 0.03 + 0.2 * rnd(),
      n = 8 + Math.floor(rnd() * 40);
    const polygon = Array.from({ length: n }, (_, i): Point => {
      const a = (i / n) * 2 * Math.PI,
        d = r * (0.6 + 0.4 * rnd());
      return [Math.min(1, Math.max(0, cx + d * Math.cos(a))), Math.min(1, Math.max(0, cy + d * Math.sin(a)))];
    });
    const next = placeRegion(list, { id: `N${k}`, tissue: kinds[Math.floor(rnd() * 4)], polygon }, 4 / 3);
    if (!next) continue;
    list = next;
    steps++;
    assert.deepEqual(regionProblems(list), []);
  }
  const c = tissueComposition(box(0, 0, 1, 1), list, 200)!;
  assert.ok(c.overlap <= 0.1, `Lượt ${run}: chồng ${c.overlap}%`);
  applyTissue(undefined, applyTissue(undefined, list, 'bs', '1')!.regions, 'bs', '2');
  if (list.length > 1) assert.ok(cutRegion(list, list[0]).next.length);
}
// Tẩy kiểu xoa cọ.
{
  const base = [region('a', 'granulation', box(0.2, 0.2, 0.8, 0.8)), region('b', 'slough', box(0.82, 0.2, 0.95, 0.35))];
  const dot = eraseRegions(base, [[0.5, 0.5]], 0.03, 0.03);
  assert.equal(dot[0].holes?.length, 1, 'chạm giữa vùng chỉ khoét một chấm');
  assert.equal(dot[0].edited, true);
  assert.equal(dot[1], base[1], 'vùng không chạm tới giữ nguyên');
  const edge = eraseRegions(
    base,
    [
      [0.8, 0.3],
      [0.8, 0.7],
    ],
    0.05,
    0.05,
  );
  assert.ok(regionArea(edge[0]) < regionArea(base[0]) - 0.015, 'xoa dọc mép thì bớt mép');
  const split = eraseRegions(
    base,
    [
      [0.5, 0.1],
      [0.5, 0.9],
    ],
    0.04,
    0.04,
  );
  assert.equal(split.filter((r) => r.tissue === 'granulation').length, 2, 'xoa ngang qua thì tách hai vùng');
  assert.equal(new Set(split.map((r) => r.id)).size, split.length, 'mã vùng không trùng');
  assert.equal(eraseRegions(base, [[0.5, 0.5]], 0.6, 0.6).length, 0, 'tẩy hết thì không còn vùng');
}

console.log(`tissueGeometry: đạt (${steps} thao tác ngẫu nhiên)`);
