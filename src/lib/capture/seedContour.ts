// @ts-ignore TS5097: kiểm thử trực tiếp bằng Node
import { traceOutline, type Point } from '../imageLabel.ts';
// @ts-ignore TS5097
import { pointInPolygon } from '../captureSteps.ts';
// @ts-ignore TS5097
import { polygonArea, selfIntersects } from '../tissueRegions.ts';

const linear = Float32Array.from({ length: 256 }, (_, i) =>
  i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
);
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const clamp = (t: number) => Math.max(0, Math.min(1, t));

// Làm trơn tách hai chiều, giữ nguyên kích thước ảnh.
function smooth(a: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(a.length);
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) sum += a[y * w + x + r];
      if (x > r) sum -= a[y * w + x - r - 1];
      if (x >= 0) tmp[y * w + x] = sum / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1);
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) sum += tmp[(y + r) * w + x];
      if (y > r) sum -= tmp[(y - r - 1) * w + x];
      if (y >= 0) a[y * w + x] = sum / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1);
    }
  }
}

// Theo mép ô từ ô trên cùng, luôn giữ phần trong ở bên phải. Bỏ lỗ bên trong.
export function traceMask(mask: Uint8Array, w: number, h: number): Point[] {
  const first = mask.indexOf(1),
    x0 = first % w,
    y0 = Math.floor(first / w);
  const dx = [1, 0, -1, 0],
    dy = [0, 1, 0, -1];
  let x = x0,
    y = y0,
    d = 0;
  const path: Point[] = [];
  do {
    path.push([x / w, y / h]);
    x += dx[d];
    y += dy[d];
    const cells = [y * w + x, y * w + x - 1, (y - 1) * w + x - 1, (y - 1) * w + x];
    if (!mask[cells[d]]) d = (d + 1) % 4;
    else if (mask[cells[(d + 3) % 4]]) d = (d + 3) % 4;
    if (path.length > 12 * (w + h)) return [];
  } while (x !== x0 || y !== y0);
  return traceOutline(path, w / h, 32);
}

/** Gợi ý sau khi chọn điểm. Không có biên đủ rõ thì để bác sĩ khoanh. */
export function seedContour(data: ArrayLike<number>, w: number, h: number, seed: Point): Point[] | null {
  const n = w * h,
    s = Math.min(w, h);
  if (s < 48 || n > 768 * 768 || data.length < n * 4 || !seed.every((v) => v > 0 && v < 1)) return null;
  const sx = Math.floor(seed[0] * w),
    sy = Math.floor(seed[1] * h),
    origin = sy * w + sx;
  const L = new Float32Array(n),
    A = new Float32Array(n),
    B = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = linear[data[4 * i]],
      g = linear[data[4 * i + 1]],
      b = linear[data[4 * i + 2]];
    const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
    L[i] = 116 * y - 16;
    A[i] = 500 * (f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047) - y);
    B[i] = 200 * (y - f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883));
  }
  for (const a of [L, A, B]) smooth(a, w, h, Math.max(1, Math.round(0.013 * s)));
  // So màu vùng chọn với nền cục bộ. Giảm trọng số độ sáng để hạn chế bóng đổ.
  const inner: number[] = [],
    ring: number[] = [];
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2) {
      const d = ((x - sx) ** 2 + (y - sy) ** 2) / (s * s);
      if (d < 0.035 ** 2) inner.push(y * w + x);
      if (d > 0.23 ** 2 && d < 0.37 ** 2) ring.push(y * w + x);
    }
  const median = (a: Float32Array, ids: number[]) => ids.map((i) => a[i]).sort((x, y) => x - y)[ids.length >> 1];
  const delta = (a: Float32Array) => median(a, inner) - median(a, ring);
  const da = delta(A),
    db = delta(B),
    dl = 0.35 * delta(L);
  const contrast = Math.hypot(da, db, dl);
  if (contrast < 6 || Math.hypot(da, db) < 4) return null;
  const score = new Float32Array(n);
  for (let i = 0; i < n; i++)
    score[i] = (0.58 * (da * A[i] + db * B[i] + dl * 0.35 * L[i])) / contrast + 0.42 * Math.hypot(A[i], B[i]);
  const background = median(score, ring);
  const gap = median(score, inner) - background;
  if (gap < 5) return null;
  const threshold = background + 0.42 * gap;
  if (score[origin] < threshold) return null;
  const mask = new Uint8Array(n),
    queue = new Int32Array(n);
  mask[origin] = 1;
  queue[0] = origin;
  let count = 1;
  const offsets = [-1, 1, -w, w];
  for (let k = 0; k < count; k++) {
    const i = queue[k];
    if (i % w < 2 || i % w >= w - 2 || i < 2 * w || i >= n - 2 * w || count > 0.65 * n) return null;
    for (const off of offsets) {
      const j = i + off;
      if (!mask[j] && score[j] >= threshold) {
        mask[j] = 1;
        queue[count++] = j;
      }
    }
  }
  if (count < Math.max(30, 0.001 * n)) return null;
  let poly = traceMask(mask, w, h);
  const valid = (p: Point[]) =>
    p.length >= 3 && !selfIntersects(p) && pointInPolygon(seed, p) && polygonArea(p) < 0.68 && polygonArea(p) >= 0.0008;
  if (!valid(poly)) return null;
  // Contour actif discret. Rechercher le gradient sortant sur la normale
  // et pénaliser les déplacements et les pointes entre deux voisins.
  const radius = Math.max(1, Math.round(0.005 * s));
  for (let pass = 0; pass < 2; pass++) {
    const moved = poly.map(([x, y], i): Point => {
      const a = poly[(i + poly.length - 1) % poly.length],
        b = poly[(i + 1) % poly.length];
      const dx = (b[0] - a[0]) * w,
        dy = (b[1] - a[1]) * h,
        len = Math.hypot(dx, dy) || 1;
      const nx = dy / len,
        ny = -dx / len;
      const sample = (t: number) => score[Math.floor(y * h + ny * t) * w + Math.floor(x * w + nx * t)];
      let best = -Infinity,
        shift = 0;
      for (let t = -radius; t <= radius; t++) {
        const u = x * w + nx * t,
          v = y * h + ny * t;
        if (Math.min(u, v, w - u, h - v) <= radius) continue;
        const bend = Math.hypot(u - ((a[0] + b[0]) * w) / 2, v - ((a[1] + b[1]) * h) / 2);
        const gain = sample(t - radius) - sample(t + radius) - (0.15 * contrast * (Math.abs(t) + bend * 0.35)) / radius;
        if (gain > best) {
          best = gain;
          shift = t;
        }
      }
      return [x + (nx * shift) / w, y + (ny * shift) / h];
    });
    if (!valid(moved)) break;
    poly = moved;
  }
  return poly;
}

// Chỉ dịch một đoạn cạnh gần chỗ chạm. Không thay đổi các điểm còn lại.
export function adjustContour(
  poly: Point[],
  tap: Point,
  op: 'add' | 'remove',
  ratio: number,
  target?: Point | null,
): Point[] | null {
  if (poly.length < 3 || pointInPolygon(tap, poly) !== (op === 'remove')) return null;
  let at = 0,
    best = Infinity,
    t = 0,
    span = 0;
  poly.forEach(([x, y], i) => {
    const b = poly[(i + 1) % poly.length],
      dx = (b[0] - x) * ratio,
      dy = b[1] - y;
    const u = (tap[0] - x) * ratio,
      v = tap[1] - y;
    const p = clamp((u * dx + v * dy) / (dx * dx + dy * dy || 1));
    const d = Math.hypot(u - p * dx, v - p * dy);
    if (d < best) {
      best = d;
      at = i;
      t = p;
      span = Math.hypot(dx, dy);
    }
  });
  if (best > 0.18 * Math.min(1, ratio) || !best || !span) return null;
  const a = poly[at],
    b = poly[(at + 1) % poly.length];
  const along = (u: number): Point => [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])];
  const foot = along(t),
    width = Math.max(0.025, best) / span;
  const peak: Point = [clamp(tap[0] + 0.1 * (tap[0] - foot[0])), clamp(tap[1] + 0.1 * (tap[1] - foot[1]))];
  const insert: Point[] = [peak];
  if (t - width > 0.01) insert.unshift(along(t - width));
  if (t + width < 0.99) insert.push(along(t + width));
  const next = [...poly.slice(0, at + 1), ...insert, ...poly.slice(at + 1)];
  if (
    selfIntersects(next) ||
    pointInPolygon(tap, next) !== (op === 'add') ||
    (target && !pointInPolygon(target, next)) ||
    (polygonArea(next) - polygonArea(poly)) * (op === 'add' ? 1 : -1) <= 0
  )
    return null;
  return next;
}
