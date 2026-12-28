import type { Edge } from './ghostFrame';

const N = 50;
type Grid = Uint8Array;
// Zero-mean normalized cross-correlation. Flat areas carry no evidence.
function similarity(a: Grid, b: Grid, i: number, j: number, w: number, h: number, stride = 1) {
  let x = 0,
    y = 0,
    xx = 0,
    yy = 0,
    xy = 0,
    n = 0;
  for (let r = 0; r < h; r += stride)
    for (let c = 0; c < w; c += stride) {
      const k = r * N + c,
        u = a[i + k],
        v = b[j + k];
      n++;
      x += u;
      y += v;
      xx += u * u;
      yy += v * v;
      xy += u * v;
    }
  const vx = xx - (x * x) / n,
    vy = yy - (y * y) / n;
  if (Math.min(vx, vy) < n * 36) return null;
  return Math.min(1, Math.max(-1, (xy - (x * y) / n) / Math.sqrt(vx * vy)));
}

type Rejected = { status: 'weak' | 'ambiguous' | 'insufficient' };
type Candidate = { dx: number; dy: number; score: number };
function separated(best: Candidate, other: Candidate) {
  return Math.max(Math.abs(best.dx - other.dx), Math.abs(best.dy - other.dy)) > 1;
}

// A smooth photo gives one broad peak, so nearby shifts score almost as well as the best one.
// Only a second peak outside that hill, or a hill too wide to place, makes the shift ambiguous.
// Unrelated smooth skin can also form one hill, at a lower score. Below STRONG, any near tie is ambiguous.
const MARGIN = 0.05;
const MAX_SPREAD = 4;
const STRONG = 0.88;
// A strip narrower than the on-screen band matches unrelated skin by chance, so it needs a much higher score.
const NARROW = 0.24;
const NARROW_SCORE = 0.94;
function rivalPeak(candidates: Candidate[], best: Candidate) {
  const key = (dx: number, dy: number) => (dx + N) * 2 * N + dy + N;
  const high = new Map(candidates.filter((c) => c.score >= best.score - MARGIN).map((c) => [key(c.dx, c.dy), c]));
  if (best.score < STRONG) return [...high.values()].some((c) => separated(c, best));
  const hill = [best];
  high.delete(key(best.dx, best.dy));
  for (const { dx, dy } of hill)
    for (let y = dy - 1; y <= dy + 1; y++)
      for (let x = dx - 1; x <= dx + 1; x++) {
        const next = high.get(key(x, y));
        if (!next) continue;
        if (Math.max(Math.abs(x - best.dx), Math.abs(y - best.dy)) > MAX_SPREAD) return true;
        high.delete(key(x, y));
        hill.push(next);
      }
  return high.size > 0;
}

export type Overlap =
  | Rejected
  | { status: 'matched' | 'duplicate'; dx: number; dy: number; fraction: number; correlation: number; support: number };

// Search shifts along the selected edge, allowing up to 16% transverse drift.
// Positive dx/dy means the new frame starts to the right/below the old one.
export function estimateOverlap(a: Grid | null, b: Grid | null, edge: Edge): Overlap | null {
  if (a?.length !== N * N || b?.length !== N * N) return null;
  const vertical = edge % 2 === 1;
  const candidates: Candidate[] = [];
  let best: Candidate | undefined;
  for (let step = 0; step <= 42; step++)
    for (let cross = -8; cross <= 8; cross++) {
      const along = edge < 2 ? step : -step;
      const dx = vertical ? cross : along,
        dy = vertical ? along : cross;
      const i = Math.max(dx, 0) + N * Math.max(dy, 0),
        j = i - dx - N * dy;
      const score = similarity(a, b, i, j, N - Math.abs(dx), N - Math.abs(dy), 2);
      if (score === null) continue;
      const candidate = { dx, dy, score };
      if (!best || score > best.score) best = candidate;
      candidates.push(candidate);
    }
  if (!best) return { status: 'insufficient' };
  if (best.score < 0.68) return { status: 'weak' };
  const { dx, dy } = best;
  if (rivalPeak(candidates, best)) return { status: 'ambiguous' };
  const w = N - Math.abs(dx),
    h = N - Math.abs(dy);
  const i = Math.max(dx, 0) + N * Math.max(dy, 0),
    j = i - dx - N * dy;
  const correlation = similarity(a, b, i, j, w, h);
  if (correlation === null || correlation < ((w * h) / (N * N) < NARROW ? NARROW_SCORE : 0.68))
    return { status: 'weak' };
  // One matching marker or corner alone must not validate the entire strip.
  let support = 0;
  for (let part = 0; part < 3; part++) {
    const size = vertical ? w : h;
    const start = Math.floor((size * part) / 3),
      len = Math.floor((size * (part + 1)) / 3) - start;
    const offset = start * (vertical ? 1 : N);
    const local = similarity(a, b, i + offset, j + offset, vertical ? len : w, vertical ? h : len);
    if (local !== null && local >= 0.58) support++;
  }
  if (support < 2) return { status: 'insufficient' };
  return {
    status: Math.hypot(dx, dy) <= 1 ? 'duplicate' : 'matched',
    dx: dx / N,
    dy: dy / N,
    fraction: (w * h) / (N * N),
    correlation,
    support,
  };
}

type Match = { x: number; y: number; u: number; v: number };
function match(a: Grid, b: Grid, x: number, y: number): Match | null {
  const i = (y - 3) * N + x - 3;
  let best: Candidate | undefined;
  const scores: Candidate[] = [];
  for (let dy = -10; dy <= 10; dy++)
    for (let dx = -10; dx <= 10; dx++) {
      if (x + dx < 3 || x + dx >= N - 3 || y + dy < 3 || y + dy >= N - 3) continue;
      const score = similarity(a, b, i, i + dy * N + dx, 7, 7);
      if (score === null || score < 0.6) continue;
      const c = { dx, dy, score };
      if (!best || best.score < score) best = c;
      scores.push(c);
    }
  if (!best || best.score < 0.69 || scores.some((c) => separated(c, best) && c.score >= best.score - 0.07)) return null;
  return { x, y, u: x + best.dx, v: y + best.dy };
}

// Least squares fit of a scaled rotation and translation between image coordinates.
function fit(points: Match[]) {
  const mean = (k: keyof Match) => points.reduce((s, p) => s + p[k], 0) / points.length;
  const x = mean('x'),
    y = mean('y'),
    u = mean('u'),
    v = mean('v');
  let dot = 0,
    cross = 0,
    spread = 0;
  for (const p of points) {
    const X = p.x - x,
      Y = p.y - y,
      U = p.u - u,
      V = p.v - v;
    dot += X * U + Y * V;
    cross += X * V - Y * U;
    spread += X * X + Y * Y;
  }
  if (spread < 45) return null;
  const a = dot / spread,
    b = cross / spread,
    scale = Math.hypot(a, b);
  if (scale < 0.75 || scale > 1.3) return null;
  return { a, b, scale, tx: u - a * x + b * y, ty: v - b * x - a * y };
}
export type ImageMotion =
  | Rejected
  | { status: 'tracked'; source: 'image'; dx: number; dy: number; rotationDeg: number; scale: number; inliers: number };

// Track the scene, not the phone. No physical distance or out-of-plane angle from RGB.
export function imageMotion(first: Grid | null, current: Grid | null): ImageMotion | null {
  if (first?.length !== N * N || current?.length !== N * N) return null;
  const points: Match[] = [];
  for (let y = 8; y <= 40; y += 8)
    for (let x = 8; x <= 40; x += 8) {
      const point = match(first, current, x, y);
      if (point) points.push(point);
    }
  if (points.length < 5) return { status: 'insufficient' };
  let consensus: Match[] = [];
  for (let i = 0; i < points.length; i++)
    for (let j = 0; j < i; j++) {
      const t = fit([points[i], points[j]]);
      if (!t) continue;
      const group = points.filter(
        ({ x, y, u, v }) => (t.a * x - t.b * y + t.tx - u) ** 2 + (t.b * x + t.a * y + t.ty - v) ** 2 <= 1.5 ** 2,
      );
      if (group.length > consensus.length) consensus = group;
    }
  if (consensus.length < Math.max(5, points.length * 0.65)) return { status: 'ambiguous' };
  for (const axis of ['x', 'y'] as const) {
    const coords = consensus.map((p) => p[axis]);
    if (Math.max(...coords) - Math.min(...coords) < 16) return { status: 'insufficient' };
  }
  const t = fit(consensus);
  if (!t) return { status: 'weak' };
  const center = (N - 1) / 2;
  return {
    status: 'tracked',
    source: 'image',
    dx: ((t.a - t.b - 1) * center + t.tx) / N,
    dy: ((t.a + t.b - 1) * center + t.ty) / N,
    rotationDeg: (Math.atan2(t.b, t.a) * 180) / Math.PI,
    scale: t.scale,
    inliers: consensus.length,
  };
}
