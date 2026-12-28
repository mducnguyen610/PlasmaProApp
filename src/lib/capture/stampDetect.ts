import type { Point } from '../images/photoMarks';
import type { Quad } from '../measure/stampCalibration';

export const STAMP_DETECTOR = 'bright-square-v2';
export type StampResult =
  { status: 'found'; corners: Quad } | { status: 'multiple'; candidates: Quad[] } | { status: 'missing' | 'error' };

/** Ứng viên tem vuông có nền sáng và viền ngoài tương phản. Không suy ra kích thước vật lý. */
export function detectStamp(data: Uint8Array | Uint8ClampedArray, w: number, h: number): StampResult {
  const n = w * h;
  if (!Number.isInteger(w) || !Number.isInteger(h) || Math.min(w, h) < 24 || n > 1024 * 1024 || data.length !== n * 4)
    return { status: 'error' };
  const mask = new Uint8Array(n);
  const queue = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const j = 4 * i,
      r = data[j],
      g = data[j + 1],
      b = data[j + 2];
    const low = Math.min(r, g, b);
    if (data[j + 3] >= 240 && low >= 172 && Math.max(r, g, b) - low <= 36) mask[i] = 1;
  }
  const point = (i: number): Point => [(i % w) + 0.5, Math.floor(i / w) + 0.5];
  const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const light = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return NaN;
    const j = 4 * (Math.floor(y) * w + Math.floor(x));
    return (data[j] + data[j + 1] + data[j + 2]) / 3;
  };
  const found: Quad[] = [];
  for (let start = 0; start < n; start++) {
    if (!mask[start]) continue;
    let count = 1,
      sx = 0,
      sy = 0,
      clipped = false;
    queue[0] = start;
    mask[start] = 0;
    for (let k = 0; k < count; k++) {
      const i = queue[k],
        x = i % w,
        y = Math.floor(i / w);
      sx += x;
      sy += y;
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1) clipped = true;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (mask[j]) {
          mask[j] = 0;
          queue[count++] = j;
        }
      }
    }
    if (clipped || count < 160 || count > n * 0.2) continue;
    // Hai đầu đường chéo, rồi hai điểm xa nhất ở hai phía của đường chéo.
    const far = (score: (p: Point) => number) => {
      let best = -Infinity,
        at = start;
      for (let j = 0; j < count; j++) {
        const v = score(point(queue[j]));
        if (v > best) {
          best = v;
          at = queue[j];
        }
      }
      return point(at);
    };
    const center: Point = [sx / count + 0.5, sy / count + 0.5];
    const a = far((p) => distance(p, center)),
      c = far((p) => distance(p, a));
    const side = (p: Point) => (p[0] - a[0]) * (c[1] - a[1]) - (p[1] - a[1]) * (c[0] - a[0]);
    const b = far(side),
      d = far((p) => -side(p));
    const q: Quad = [a, b, c, d];
    const lengths = q.map((p, i) => distance(p, q[(i + 1) % 4]));
    const min = Math.min(...lengths);
    if (min < 14 || Math.max(...lengths) > min * 1.28) continue;
    const area = (side(b) - side(d)) / 2;
    if (count < area * 0.52 || count > area * 1.18 || area < min * min * 0.9) continue;
    const offset = Math.max(2, min * 0.055);
    const fits = q.every(([x, y], i) => {
      const [u, v] = q[(i + 1) % 4],
        [px, py] = q[(i + 3) % 4];
      const dx = u - x,
        dy = v - y;
      if (Math.abs(dx * (px - x) + dy * (py - y)) > 0.29 * lengths[i] * lengths[(i + 3) % 4]) return false;
      const nx = (-dy * offset) / lengths[i],
        ny = (dx * offset) / lengths[i];
      let votes = 0;
      for (let k = 1; k <= 9; k++) {
        const xx = x + (dx * k) / 10,
          yy = y + (dy * k) / 10;
        if (light(xx + nx, yy + ny) - light(xx - nx, yy - ny) >= 26) votes++;
      }
      return votes >= 7;
    });
    if (!fits) continue;
    found.push(q.map(([x, y]) => [x / w, y / h]) as Quad);
  }
  return found.length > 1
    ? { status: 'multiple', candidates: found }
    : found.length
      ? { status: 'found', corners: found[0] }
      : { status: 'missing' };
}
