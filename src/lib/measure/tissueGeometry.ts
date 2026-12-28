// Ghép các vùng mô để mỗi điểm ảnh chỉ có một nhãn: vùng mới cắt vùng cũ, vùng cùng loại chạm nhau thì nối.
import clip, { type MultiPolygon, type Polygon } from 'polygon-clipping';

import type { Point } from '../images/imageLabel';
import { bridge } from '../capture/tissueFill.ts';
import {
  inRegion,
  MIN_REGION_AREA,
  newRegionId,
  polygonArea,
  polygonProblem,
  regionArea,
  selfIntersects,
  type RegionSource,
  type TissueRegion,
} from './tissueRegions.ts';

type Shape = Pick<TissueRegion, 'polygon' | 'holes'>;
const geom = (r: Shape): Polygon => [r.polygon, ...(r.holes ?? [])];
/** Thư viện cắt có thể dừng khi hai bờ gần trùng nhau. Đặt lại các điểm lên lưới thưa dần rồi thử lại. */
function run(op: 'union' | 'difference', first: Polygon, ...others: Polygon[]): MultiPolygon {
  let problem: unknown;
  for (const grid of [10000, 5000, 2048, 1000, 500]) {
    const snap = (g: Polygon): Polygon =>
      g.map((ring) => ring.map(([x, y]) => [Math.round(x * grid) / grid, Math.round(y * grid) / grid]));
    try {
      return clip[op](snap(first), ...others.map(snap));
    } catch (e) {
      problem = e;
    }
  }
  throw problem;
}
const round = (v: number) => Math.min(1, Math.max(0, Math.round(v * 10000) / 10000));
const open = (ring: readonly (readonly [number, number])[]): Point[] => {
  const out: Point[] = [];
  for (const p of ring) {
    const q: Point = [round(p[0]), round(p[1])],
      last = out[out.length - 1];
    if (!last || last[0] !== q[0] || last[1] !== q[1]) out.push(q);
  }
  while (out.length > 1 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) out.pop();
  return out;
};

/** Đổi kết quả cắt về các vùng lưu được. Bỏ mảnh quá nhỏ. Làm tròn tọa độ có thể tạo cạnh cắt nhau nên cắt lại khi cần. */
function shapes(result: MultiPolygon, pass = 0): Shape[] {
  return result
    .flatMap((poly): Shape[] => {
      const [polygon, ...rest] = poly.map(open);
      const holes = rest.filter((h) => h.length >= 3 && polygonArea(h) >= MIN_REGION_AREA / 4);
      if (polygon.length < 3) return [];
      if (pass < 4 && (selfIntersects(polygon) || holes.some(selfIntersects)))
        return shapes(run('union', [polygon, ...holes]), pass + 1);
      const shape: Shape = holes.length ? { polygon, holes } : { polygon };
      return !polygonProblem(polygon) && regionArea(shape) >= MIN_REGION_AREA ? [shape] : [];
    })
    .sort((a, b) => regionArea(b) - regionArea(a));
}
const minus = (a: Shape, others: Shape[]) =>
  others.length ? shapes(run('difference', geom(a), ...others.map(geom))) : [a];

const mix = (a?: RegionSource, b?: RegionSource): RegionSource =>
  (a ?? 'draw') === (b ?? 'draw') ? (a ?? 'draw') : 'mixed';

/**
 * Cắt các vùng loại mô khác theo vùng mới. Vùng nhỏ nằm trọn trong nét mới được giữ lại thành lỗ, vì bác sĩ thường khoanh mô nền quanh vùng đã gán.
 * Nét mới chỉ rộng hơn vùng cũ một chút thì là vẽ lại, nên thay vùng cũ.
 * over: chỉ những vùng này bị cắt, các vùng khác được giữ nguyên và trừ khỏi vùng mới.
 */
export function cutRegion(
  saved: TissueRegion[],
  next: TissueRegion,
  over?: string[],
): { saved: TissueRegion[]; next: TissueRegion[] } {
  const others = saved.filter((r) => r.id !== next.id && r.tissue !== next.tissue);
  const cut = others.filter((r) =>
    over
      ? over.includes(r.id)
      : regionArea(r) > 0.6 * polygonArea(next.polygon) ||
        !r.polygon.every((p) => inRegion(p, { polygon: next.polygon })),
  );
  const { holes: _, ...base } = next;
  const own = minus(
    next,
    others.filter((r) => !cut.includes(r)),
  );
  const used = [...saved, next];
  const id = () => {
    const n = newRegionId(used);
    used.push({ ...next, id: n });
    return n;
  };
  const kept = saved.flatMap((r): TissueRegion[] => {
    if (!cut.includes(r)) return [r];
    const parts = minus(r, own);
    if (parts.length === 1 && Math.abs(regionArea(parts[0]) - regionArea(r)) < 1e-6) return [r];
    const { holes: _old, ...rest } = r;
    return parts.map((s, i) => ({ ...rest, ...s, id: i ? id() : r.id }));
  });
  return { saved: kept, next: own.map((s, i) => ({ ...base, ...s, id: i ? id() : next.id })) };
}

/** Nối vùng mới vào các vùng cùng loại mô mà nó chạm tới. Không chạm vùng nào thì thêm vùng riêng. */
export function joinRegion(saved: TissueRegion[], next: TissueRegion, ratio: number): TissueRegion[] {
  let merged = next;
  const joined = new Set<string>();
  const others = saved.filter((r) => r.tissue !== next.tissue);
  for (const r of saved) {
    if (r.tissue !== next.tissue) continue;
    let parts = shapes(run('union', geom(r), geom(merged)));
    if (parts.length !== 1) {
      // Hai lần chạm cạnh nhau hay chừa một khe hẹp. Lấp khe nhưng giữ các lỗ cũ và chỗ của loại mô khác.
      const outer = bridge(r.polygon, merged.polygon, ratio);
      if (!outer) continue;
      const holes = [...(r.holes ?? []), ...(merged.holes ?? [])].map((polygon) => ({ polygon }));
      parts = minus({ polygon: outer }, [...others, ...holes]);
      if (parts.length !== 1) continue;
    }
    const { holes: _, ...rest } = merged;
    merged = {
      ...rest,
      ...parts[0],
      source: mix(r.source, merged.source),
      ...(r.edited ? { edited: true } : {}),
      ...(r.blend ? { blend: true } : {}),
    };
    joined.add(r.id);
  }
  if (!joined.size) return [...saved, next];
  // Giữ số thứ tự và mã của vùng đầu tiên được nối.
  const first = saved.find((r) => joined.has(r.id))!;
  return saved.flatMap((r) => (r === first ? [{ ...merged, id: first.id }] : joined.has(r.id) ? [] : [r]));
}

/** Thêm một vùng vào danh sách: cắt loại mô khác rồi nối cùng loại. Trả null khi phần còn lại của vùng quá nhỏ. */
export function placeRegion(
  saved: TissueRegion[],
  next: TissueRegion,
  ratio: number,
  over?: string[],
): TissueRegion[] | null {
  const cut = cutRegion(saved, next, over);
  if (!cut.next.length) return null;
  return cut.next.reduce((list, r) => joinRegion(list, r, ratio), cut.saved);
}

/** Phần trong viền vết chưa thuộc vùng nào. Bỏ các dải mỏng nằm giữa hai bờ vẽ lệch nhau. */
export function restOf(outline: Point[], saved: TissueRegion[]): Shape[] {
  return minus({ polygon: outline }, saved).filter((s) => {
    const edge = geom(s).reduce(
      (n, ring) =>
        n +
        ring.reduce(
          (m, p, i) => m + Math.hypot(p[0] - ring[(i + 1) % ring.length][0], p[1] - ring[(i + 1) % ring.length][1]),
          0,
        ),
      0,
    );
    return regionArea(s) / edge > 0.005;
  });
}

type Ring = [number, number][];
/** Bao lồi (monotone chain) của hai đầu vệt tẩy. */
function hull(points: Ring): Ring {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Ring) => {
    const out: Ring = [];
    for (const q of list) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half([...p].reverse())];
}

/**
 * Tẩy theo vệt tay: bỏ khỏi mọi vùng phần nằm dưới cọ. Cọ tròn trên màn hình nên trên tọa độ chuẩn hóa là elip (rx, ry).
 * Vùng bị cắt rời thành nhiều vùng, mảnh quá nhỏ bị bỏ. Vùng không chạm tới được giữ nguyên.
 */
export function eraseRegions(saved: TissueRegion[], path: Point[], rx: number, ry: number): TissueRegion[] {
  if (!path.length || !(rx > 0) || !(ry > 0)) return saved;
  const line = path.filter(
    (p, i) =>
      !i || i === path.length - 1 || Math.hypot((p[0] - path[i - 1][0]) / rx, (p[1] - path[i - 1][1]) / ry) > 0.2,
  );
  const dot = ([x, y]: Point): Ring =>
    Array.from({ length: 16 }, (_, i): [number, number] => [
      x + rx * Math.cos((i * Math.PI) / 8),
      y + ry * Math.sin((i * Math.PI) / 8),
    ]);
  const brush: Polygon[] =
    line.length === 1 ? [[dot(line[0])]] : line.slice(1).map((p, i) => [hull([...dot(line[i]), ...dot(p)])]);
  const used = [...saved];
  return saved.flatMap((r): TissueRegion[] => {
    const parts = shapes(run('difference', geom(r), ...brush));
    if (parts.length === 1 && Math.abs(regionArea(parts[0]) - regionArea(r)) < 1e-6) return [r];
    const { holes: _, ...rest } = r;
    return parts.map((s, i) => {
      const id = i ? newRegionId(used) : r.id;
      if (i) used.push({ ...r, id });
      return { ...rest, ...s, id, edited: true };
    });
  });
}
