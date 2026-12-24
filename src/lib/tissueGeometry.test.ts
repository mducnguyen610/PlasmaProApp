// Chạy: node src/lib/tissueGeometry.test.ts
import assert from 'node:assert/strict';
// @ts-ignore TS5097: kiểm thử bằng Node
import { cutRegion, placeRegion, restOf } from './tissueGeometry.ts';
// @ts-ignore TS5097
import { applyTissue, inRegion, labelPoint, rasterize, regionArea, regionPath, regionProblems, tissueExport, type RegionTissue, type TissueRegion } from './tissueRegions.ts';
// @ts-ignore TS5097
import { tissueComposition } from './criteriaAssessment.ts';
import type { Point } from './imageLabel.ts';

const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const region = (id: string, tissue: RegionTissue, polygon: Point[], more: Partial<TissueRegion> = {}): TissueRegion => ({ id, tissue, polygon, ...more });
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.002, `${what}: ${a} so với ${b}`);
const outline = box(0.2, 0.2, 0.8, 0.8);

// Vùng mới cắt phần trùng của vùng cũ, tổng diện tích không cộng trùng.
const red = region('R1', 'granulation', box(0.2, 0.2, 0.6, 0.8));
const over = placeRegion([red], region('R2', 'slough', box(0.5, 0.2, 0.8, 0.8)), 1)!;
assert.deepEqual(over.map((r) => r.id), ['R1', 'R2']);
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
assert.ok(Math.abs(comp.pct.slough! - 100 * 0.01 / 0.36) < 0.4);
assert.equal(regionPath(island[0]).split('Z').length - 1, 2, 'Bờ ngoài và một lỗ');
const saved = applyTissue(undefined, island, 'bs', '2026-12-24T00:00:00Z', true)!;
assert.equal(tissueExport(saved).tissue_regions![0].holes.length, 1);
assert.equal(applyTissue(saved, JSON.parse(JSON.stringify(saved.regions)), 'bs', '2')!.version, 1, 'Mở lại không đổi phiên bản');
assert.equal(rasterize(island, 100, 100)[45 * 100 + 35], 3);

const ring = placeRegion([region('R1', 'slough', box(0.3, 0.3, 0.7, 0.7))], region('R2', 'granulation', box(0.2, 0.2, 0.8, 0.8)), 1)![1];
assert.ok(inRegion(labelPoint(ring), ring), 'Số của vùng vành khăn nằm trong vùng');

// Khoanh mô nền quanh vùng nhỏ đã gán: vùng nhỏ được giữ.
const around = placeRegion([region('R1', 'slough', box(0.3, 0.4, 0.4, 0.5))], region('R2', 'granulation', box(0.2, 0.2, 0.6, 0.8)), 1)!;
assert.deepEqual(around.map((r) => [r.tissue, r.holes?.length ?? 0]), [['slough', 0], ['granulation', 1]]);
// Vùng cũ bị cắt làm đôi: hai vùng, mã không trùng.
const split = placeRegion([red], region('R2', 'necrotic', box(0.1, 0.45, 0.7, 0.55)), 1)!;
assert.equal(split.filter((r) => r.tissue === 'granulation').length, 2);
assert.deepEqual(regionProblems(split), []);
// Vùng cũ bị phủ hết thì mất. Chạm không cho cắt thì vùng mới nhường.
assert.deepEqual(placeRegion([region('R1', 'slough', box(0.3, 0.3, 0.4, 0.6))], region('R2', 'necrotic', box(0.29, 0.29, 0.41, 0.61)), 1)!.map((r) => r.id), ['R2']);
assert.equal(placeRegion([red], region('R2', 'slough', box(0.3, 0.4, 0.4, 0.5)), 1, []), null);
// Nối cùng loại giữ lỗ của loại khác.
const joined = placeRegion(island, region('R3', 'granulation', box(0.55, 0.2, 0.7, 0.8)), 1)!;
assert.deepEqual(joined.map((r) => [r.id, r.holes?.length ?? 0]), [['R1', 1], ['R2', 0]]);
// Khe hẹp giữa hai lần chạm được lấp nhưng không lấn vùng loại khác.
const gap = placeRegion(island, region('R3', 'granulation', box(0.603, 0.2, 0.7, 0.8)), 1)!;
assert.equal(gap.length, 2); assert.equal(gap[0].holes?.length, 1); assert.equal(tissueComposition(outline, gap)!.overlap, 0);

// Tô phần còn lại.
const rest = restOf(outline, island);
near(rest.reduce((n, r) => n + regionArea(r), 0), 0.36 - 0.24, 'Phần còn lại');
assert.equal(restOf(outline, [region('R1', 'granulation', box(0.203, 0.203, 0.797, 0.797))]).length, 0, 'Bỏ dải mỏng quanh bờ');
// Phần không rõ được tính là đã xem nhưng không vào bốn loại mô.
const unknown = tissueComposition(outline, [red, region('R2', 'tissue_unknown', box(0.6, 0.2, 0.8, 0.8))])!;
assert.ok(unknown.coverage > 99 && unknown.pct.tissue_unknown! > 32 && unknown.pct.slough === null);
assert.equal(tissueExport(applyTissue(undefined, [{ ...red, blend: true }], 'bs', '1', true)).tissue_regions![0].mixed_tissue, true);

// Nhiều thao tác ngẫu nhiên: không chồng, không vùng hỏng, không trùng mã, lưu được.
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const kinds: RegionTissue[] = ['granulation', 'slough', 'necrotic', 'tissue_unknown'];
let steps = 0;
for (let run = 0; run < 15; run++) {
  let list: TissueRegion[] = [];
  for (let k = 0; k < 12; k++) {
    const cx = 0.2 + 0.6 * rnd(), cy = 0.2 + 0.6 * rnd(), r = 0.03 + 0.2 * rnd(), n = 8 + Math.floor(rnd() * 40);
    const polygon = Array.from({ length: n }, (_, i): Point => {
      const a = (i / n) * 2 * Math.PI, d = r * (0.6 + 0.4 * rnd());
      return [Math.min(1, Math.max(0, cx + d * Math.cos(a))), Math.min(1, Math.max(0, cy + d * Math.sin(a)))];
    });
    const next = placeRegion(list, { id: `N${k}`, tissue: kinds[Math.floor(rnd() * 4)], polygon }, 4 / 3);
    if (!next) continue;
    list = next; steps++;
    assert.deepEqual(regionProblems(list), []);
  }
  const c = tissueComposition(box(0, 0, 1, 1), list, 200)!;
  assert.ok(c.overlap <= 0.1, `Lượt ${run}: chồng ${c.overlap}%`);
  applyTissue(undefined, applyTissue(undefined, list, 'bs', '1')!.regions, 'bs', '2');
  if (list.length > 1) assert.ok(cutRegion(list, list[0]).next.length);
}
console.log(`tissueGeometry: đạt (${steps} thao tác ngẫu nhiên)`);
