import { traceOutline, type Point } from '../images/imageLabel.ts';
import { pointInPolygon } from './captureSteps.ts';
import { polygonArea, selfIntersects } from '../measure/tissueRegions.ts';
import { woundMap } from './woundDetect.ts';

const linear = Float32Array.from({ length: 256 }, (_, i) =>
  i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
);
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const clamp = (t: number) => Math.max(0, Math.min(1, t));

/** Đổi ảnh RGBA sang ba kênh CIELAB. */
export function labPixels(data: ArrayLike<number>, n: number) {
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
  return [L, A, B];
}

// Làm trơn tách hai chiều, giữ nguyên kích thước ảnh.
export function smooth(a: Float32Array, w: number, h: number, r: number) {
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

// Lấp khe hẹp và lỗ nhỏ: mô vàng hoặc đốm lóa trong vết khác màu mô đỏ nhưng vẫn thuộc vết.
export function closeGaps(mask: Uint8Array, w: number, h: number, r: number) {
  if (r < 1) return;
  // Đếm ô có giá trị v trong cửa sổ, chạy theo từng hàng rồi từng cột: nở ra r ô, rồi co lại r ô.
  const spread = (v: number) => {
    for (const [lines, length, line, step] of [
      [h, w, w, 1],
      [w, h, 1, w],
    ]) {
      const row = new Uint8Array(length);
      for (let k = 0; k < lines; k++) {
        for (let i = 0; i < length; i++) row[i] = mask[k * line + i * step];
        let count = 0;
        for (let i = -r; i < length; i++) {
          if (i + r < length && row[i + r] === v) count++;
          if (i > r && row[i - r - 1] === v) count--;
          if (i >= 0 && count) mask[k * line + i * step] = v;
        }
      }
    }
  };
  spread(1);
  spread(0);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) mask[y * w + x] = 0;
}

// Theo mép ô từ ô trên cùng, luôn giữ phần trong ở bên phải. Bỏ lỗ bên trong.
export function traceMask(mask: Uint8Array, w: number, h: number, limit = 32): Point[] {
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
  return traceOutline(path, w / h, limit);
}

// Vết trên ảnh to nhỏ khác nhau nên thử nhiều cỡ vùng nền quanh điểm chạm và nhiều ngưỡng màu, rồi giữ đường viền tốt nhất.
// Các số được chọn trên ảnh huấn luyện của scripts/cong-cu/do-vet, không chọn trên ảnh kiểm tra.
const REACH = [0.35, 0.6, 1, 1.5];
const CUT = [0.3, 0.42, 0.55];
const MIN_CLEAR = 0.15;
/** Bề rộng khe được lấp, so với cạnh ngắn của ảnh. */
const CLOSE = 0.04;
// Trọng số chọn viền, dò trên 672 ảnh huấn luyện FUSeg, mỗi ảnh 4 điểm chạm, cả khung vuông và 3:4.
const CLEAR_WEIGHT = 0.5;
const SIZE_WEIGHT = 0.8;
const MAP_WEIGHT = 4;
/** Ưu tiên viền mà nhiều lần thử cùng cho ra, để chạm lệch một chút không đổi hẳn viền. */
const SHARED_WEIGHT = 1;
/** Số ô theo cạnh ngắn khi so độ trùng giữa các viền. */
const SHARED_GRID = 40;
/** Cạnh dài của ảnh đã chụp khi tìm viền từ điểm chạm. */
export const TAP_SIDE = 160;

/** Cỡ vùng nền và ngưỡng màu đã cho đường viền tốt. Khung xem kế tiếp dùng lại để khỏi thử hết. */
export type SeedChoice = { reach: number; cut: number };
type Candidate = SeedChoice & { poly: Point[]; clear: number };

/** Gợi ý sau khi chọn điểm. Không có biên đủ rõ thì để bác sĩ khoanh. */
export function seedContour(data: ArrayLike<number>, w: number, h: number, seed: Point): Point[] | null {
  return findContour(data, w, h, seed)?.poly ?? null;
}

/** Độ trùng trung bình (phần chung trên phần gộp) của mỗi viền với các viền còn lại. */
export function sharedShare(polys: Point[][], w: number, h: number): number[] {
  if (polys.length < 2) return polys.map(() => 0);
  const cell = Math.min(w, h) / SHARED_GRID,
    W = Math.round(w / cell),
    H = Math.round(h / cell);
  const masks = polys.map((poly) =>
    Uint8Array.from({ length: W * H }, (_, i) =>
      pointInPolygon([((i % W) + 0.5) / W, (Math.floor(i / W) + 0.5) / H], poly) ? 1 : 0,
    ),
  );
  return masks.map((a, i) => {
    let sum = 0;
    masks.forEach((b, j) => {
      if (i === j) return;
      let both = 0,
        either = 0;
      for (let k = 0; k < a.length; k++) {
        both += a[k] & b[k];
        either += a[k] | b[k];
      }
      sum += either ? both / either : 0;
    });
    return sum / (masks.length - 1);
  });
}

export function findContour(
  data: ArrayLike<number>,
  w: number,
  h: number,
  seed: Point,
  prior?: SeedChoice | null,
): Candidate | null {
  const n = w * h,
    s = Math.min(w, h);
  if (s < 48 || n > 768 * 768 || data.length < n * 4 || !seed.every((v) => v > 0 && v < 1)) return null;
  const sx = Math.floor(seed[0] * w),
    sy = Math.floor(seed[1] * h),
    origin = sy * w + sx;
  const [L, A, B] = labPixels(data, n);
  for (const a of [L, A, B]) smooth(a, w, h, Math.max(1, Math.round(0.013 * s)));
  const attempt = ({ reach, cut }: SeedChoice): Candidate | null => {
    // So màu vùng chọn với nền cục bộ. Giảm trọng số độ sáng để hạn chế bóng đổ.
    const inner: number[] = [],
      ring: number[] = [];
    for (let y = 0; y < h; y += 2)
      for (let x = 0; x < w; x += 2) {
        const d = ((x - sx) ** 2 + (y - sy) ** 2) / (s * s);
        if (d < Math.max(0.018, 0.035 * Math.min(1, reach)) ** 2) inner.push(y * w + x);
        if (d > (0.23 * reach) ** 2 && d < (0.37 * reach) ** 2) ring.push(y * w + x);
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
    const threshold = background + cut * gap;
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
    closeGaps(mask, w, h, Math.round(CLOSE * s));
    let poly = traceMask(mask, w, h);
    const valid = (p: Point[]) =>
      p.length >= 3 &&
      !selfIntersects(p) &&
      pointInPolygon(seed, p) &&
      polygonArea(p) < 0.68 &&
      polygonArea(p) >= 0.0008;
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
          const gain =
            sample(t - radius) - sample(t + radius) - (0.15 * contrast * (Math.abs(t) + bend * 0.35)) / radius;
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
    // Độ rõ của bờ: màu giảm bao nhiêu khi đi từ trong ra ngoài, tính trên phần rõ và phần mờ của chu vi.
    const step = Math.max(2, 0.02 * s);
    const drops = poly
      .map(([x, y], i) => {
        const a = poly[(i + poly.length - 1) % poly.length],
          b = poly[(i + 1) % poly.length];
        const dx = (b[0] - a[0]) * w,
          dy = (b[1] - a[1]) * h,
          len = Math.hypot(dx, dy) || 1;
        const at = (t: number) => {
          const u = Math.max(0, Math.min(w - 1, Math.floor(x * w + (dy / len) * t)));
          const v = Math.max(0, Math.min(h - 1, Math.floor(y * h - (dx / len) * t)));
          return score[v * w + u];
        };
        return (at(-step) - at(step)) / contrast;
      })
      .sort((x, y) => x - y);
    const clear = (drops[drops.length >> 2] + drops[drops.length >> 1]) / 2;
    return clear >= MIN_CLEAR ? { poly, clear, reach, cut } : null;
  };
  if (prior) return attempt(prior);
  const found = REACH.flatMap((reach) => CUT.map((cut) => attempt({ reach, cut }))).filter((c) => c !== null);
  if (found.length < 2) return found[0] ?? null;
  const map = woundMap(data, w, h);
  // Bên trong giống vết hơn vành ngoài bao nhiêu, theo mạng màu của khung xem.
  const agreement = (poly: Point[]) => {
    const xs = poly.map((p) => p[0]),
      ys = poly.map((p) => p[1]);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys);
    const m = 0.25 * Math.max(x1 - x0, y1 - y0);
    const sum = [0, 0],
      count = [0, 0];
    const skip = Math.max(1, Math.floor((Math.min(x1 - x0, y1 - y0) * Math.min(map.W, map.H)) / 12));
    for (let y = 0; y < map.H; y += skip)
      for (let x = 0; x < map.W; x += skip) {
        const u = (x + 0.5) / map.W,
          v = (y + 0.5) / map.H;
        if (u < x0 - m || u > x1 + m || v < y0 - m || v > y1 + m) continue;
        const k = pointInPolygon([u, v], poly) ? 0 : 1;
        sum[k] += map.score[y * map.W + x];
        count[k]++;
      }
    return count[0] && count[1] ? sum[0] / count[0] - sum[1] / count[1] : 0;
  };
  const shared = sharedShare(
    found.map((c) => c.poly),
    w,
    h,
  );
  const rank = (c: Candidate, i: number) =>
    CLEAR_WEIGHT * c.clear +
    SIZE_WEIGHT * Math.log10(polygonArea(c.poly)) +
    MAP_WEIGHT * agreement(c.poly) +
    SHARED_WEIGHT * shared[i];
  return found.map((c, i) => ({ c, r: rank(c, i) })).reduce((a, b) => (b.r > a.r ? b : a)).c;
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
