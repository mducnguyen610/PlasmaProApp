// Mô phỏng số sai số quy đổi diện tích bằng tem. Chạy từ thư mục gốc kho mã: node scripts/cong-cu/mo-phong/mo-phong-sai-so-tem.mts
// @ts-ignore
import { buildStampCalibration, polygonCm2ByStamp, FIXED_STAMP } from '../../../src/lib/stampCalibration.ts';
let s = 20261223;
const rnd = () => {
  s = (s * 1664525 + 1013904223) >>> 0;
  return s / 4294967296;
};
const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
type V = [number, number];
const N = 800,
  F = 867,
  D = 175,
  S = 15,
  OFF: V = [-28, -28];
const wound: V[] = Array.from({ length: 64 }, (_, k) => {
  const t = (k * Math.PI) / 32,
    r = 1 + 0.06 * Math.sin(3 * t) + 0.04 * Math.cos(5 * t);
  return [15 * r * Math.cos(t), 11 * r * Math.sin(t)];
});
const shoelace = (p: V[]) =>
  Math.abs(
    p.reduce((a, v, i) => {
      const n = p[(i + 1) % p.length];
      return a + v[0] * n[1] - n[0] * v[1];
    }, 0),
  ) / 2;
const TRUE = shoelace(wound) / 100;
const stamp: V[] = [
  [-S / 2, -S / 2],
  [S / 2, -S / 2],
  [S / 2, S / 2],
  [-S / 2, S / 2],
].map(([x, y]) => [x + OFF[0], y + OFF[1]]);
// Điểm trên da (mm): phẳng, hoặc trải trên trụ bán kính R (độ dài cung giữ nguyên nên diện tích thật không đổi).
const lift = ([x, y]: V, R: number) => (R ? [R * Math.sin(x / R), y, R * (1 - Math.cos(x / R))] : [x, y, 0]);
const proj = (p: V, tilt: number, R: number): V => {
  const [x, y, z] = lift(p, R),
    c = Math.cos(tilt),
    q = Math.sin(tilt);
  const X = x * c + z * q,
    Z = D - x * q + z * c;
  return [(N / 2 + (F * X) / Z) / N, (N / 2 + (F * y) / Z) / N];
};
export function run(tiltDeg: number, noise: number, R = 0, trials = 2000) {
  const t = (tiltDeg * Math.PI) / 180,
    errs: number[] = [],
    raw: number[] = [];
  const poly = wound.map((p) => proj(p, t, R));
  for (let i = 0; i < (noise ? trials : 1); i++) {
    const c = stamp.map((p) => proj(p, t, R)).map(([x, y]) => [x + (noise * g()) / N, y + (noise * g()) / N] as V);
    const cal = buildStampCalibration({
      imageId: 'x',
      corners: c,
      size: { ...FIXED_STAMP },
      imageWidth: N,
      imageHeight: N,
      by: 'sim',
      at: '',
    } as any);
    const a = polygonCm2ByStamp(poly, cal)!;
    errs.push(((a - TRUE) / TRUE) * 100);
    // So sánh: chỉ dùng một hệ số tỉ lệ, suy từ diện tích ảnh của tem.
    const px = (q: V[]) => shoelace(q.map(([x, y]) => [x * N, y * N]));
    raw.push((((px(poly) / px(c)) * 2.25 - TRUE) / TRUE) * 100);
  }
  const st = (e: number[]) => {
    const a = e.map(Math.abs).sort((x, y) => x - y);
    return {
      mae: a.reduce((x, y) => x + y, 0) / a.length,
      p95: a[Math.min(a.length - 1, Math.floor(a.length * 0.95))],
    };
  };
  return { h: st(errs), k: st(raw) };
}
const f = (v: number) => v.toFixed(1);
console.log('Dien tich that', TRUE.toFixed(3), 'cm2; tem', f((15 * F) / D), 'px canh');
for (const R of [0, 50])
  for (const n of [0, 0.25, 0.5, 1])
    for (const a of [0, 15, 30]) {
      const r = run(a, n, R);
      console.log(
        `R=${R || 'phang'} nhieu=${n}px nghieng=${a} | phoi canh MAE ${f(r.h.mae)} P95 ${f(r.h.p95)} | mot he so MAE ${f(r.k.mae)} P95 ${f(r.k.p95)}`,
      );
    }
