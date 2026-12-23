import type { Quad } from '../stampCalibration';

// Advisory only. Never authorize capture, measure area or replace checks on the original photo.
type Pixels = { data: Uint8Array | Uint8ClampedArray; width: number; height: number; channels: number };
export type GuideSample = { at: number; since: number; grid: Uint8Array; hint?: string };
export type StampPreview = { at: number; count: number; corners: Quad[]; hint?: string };
export const BAND = 0.24;
export const HOLD_WINDOW = 900;
export const MAX_GAP = 800;

export function movement(split: boolean, index: number, edge: number) {
  if (index < 1 || index > 4) return null;
  // The previous image is on the edge opposite the suggested movement.
  return split
    ? (['phải', 'xuống', 'trái', 'lên'] as const)[edge]
    : (['trái', 'phải', 'lên', 'xuống'] as const)[index - 1];
}

export function markerHint(corners: Quad[], uneven: boolean) {
  for (const q of corners) {
    if (q.some(([x, y]) => Math.min(x, y, 1 - x, 1 - y) < 0.018)) return 'Tem sát mép. Đưa cả tem vào khung.';
    const lengths = q.map(([x, y], i) => Math.hypot(q[(i + 1) % 4][0] - x, q[(i + 1) % 4][1] - y));
    if (Math.min(...lengths) < 0.72 * Math.max(...lengths)) return 'Tem có vẻ méo. Kiểm tra góc máy và mặt tem.';
  }
  if (uneven) return 'Màu tem chưa rõ. Kiểm tra bóng và lóa.';
}

// Compare the central field on a fixed grid. Exclude known white borders from light checks.
export function inspectPreview(
  frame: Pixels,
  previous: GuideSample | null,
  at: number,
  stamps: Quad[] = [],
): GuideSample | null {
  const { width: w, height: h, channels: c, data } = frame;
  if (w !== h || w < 48 || (c !== 3 && c !== 4) || data.length !== w * h * c) return null;
  const boxes = stamps.map((q) => {
    const xs = q.map((p) => p[0]),
      ys = q.map((p) => p[1]);
    return [Math.min(...xs) - 0.01, Math.min(...ys) - 0.01, Math.max(...xs) + 0.01, Math.max(...ys) + 0.01];
  });
  const grid = new Uint8Array(24 * 24);
  let diff = 0,
    changed = 0,
    dark = 0,
    white = 0,
    count = 0;
  const sameRun = previous && at > previous.at && at - previous.at <= MAX_GAP;
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const i = y * 24 + x,
        u = 0.125 + (x + 0.5) / 32,
        v = 0.125 + (y + 0.5) / 32;
      const skip = boxes.some(([l, t, r, b]) => u >= l && u <= r && v >= t && v <= b);
      let total = 0;
      for (const dy of [-1, 1])
        for (const dx of [-1, 1]) {
          const j = c * (Math.floor((v + dy / 128) * w) * w + Math.floor((u + dx / 128) * w));
          const r = data[j],
            g = data[j + 1],
            b = data[j + 2],
            lum = (r + 2 * g + b) / 4;
          total += lum;
          if (skip) continue;
          count++;
          if (lum < 25) dark++;
          if (Math.min(r, g, b) > 235 && Math.max(r, g, b) - Math.min(r, g, b) < 18) white++;
        }
      grid[i] = Math.round(total / 4);
      if (sameRun && previous) {
        const delta = Math.abs(grid[i] - previous.grid[i]);
        diff += delta;
        if (delta > 16) changed++;
      }
    }
  const still = sameRun && diff / grid.length < 5 && changed / grid.length < 0.06;
  let hint: string | undefined;
  if (count > 1000) {
    if (dark / count > 0.55) hint = 'Ảnh tối. Bổ sung ánh sáng.';
    else if (white / count > 0.24) hint = 'Vùng giữa quá sáng. Giảm ánh sáng.';
    else if (white / count > 0.035) hint = 'Có thể bị lóa. Đổi hướng ánh sáng.';
    else {
      // Local detail, not a blur diagnosis. Ignore isolated smooth patches.
      let smooth = 0;
      for (let t = 0; t < 4; t++)
        for (let s = 0; s < 4; s++) {
          let energy = 0;
          for (let y = t * 6 + 1; y < t * 6 + 5; y++)
            for (let x = s * 6 + 1; x < s * 6 + 5; x++) {
              const k = y * 24 + x;
              energy += (4 * grid[k] - grid[k - 1] - grid[k + 1] - grid[k - 24] - grid[k + 24]) ** 2;
            }
          if (energy / 16 < 36) smooth++;
        }
      if (smooth >= 13) hint = 'Ít chi tiết. Kiểm tra lấy nét.';
    }
  }
  return { at, grid, hint, since: still && previous ? previous.since : at };
}

export function holdProgress(sample: GuideSample | null, now: number) {
  if (!sample || now - sample.at > MAX_GAP || sample.at > now || sample.hint) return 0;
  return Math.min(1, (sample.at - sample.since) / HOLD_WINDOW);
}

// One path at thumbnail resolution. No filtering or writing to the source image.
export function outlinePath(frame: Pixels) {
  const { data, width: w, height: h, channels: c } = frame;
  if (w !== h || w < 8 || w > 256 || c !== 4 || data.length !== w * h * c) return '';
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4] + 2 * data[i * 4 + 1] + data[i * 4 + 2]) >> 2;
  const contrast = new Uint16Array(w * h);
  const hist = new Uint32Array(511);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const m = Math.abs(gray[i + 1] - gray[i - 1]) + Math.abs(gray[i + w] - gray[i - w]);
      contrast[i] = m;
      hist[m]++;
    }
  let threshold = 510,
    n = 0;
  while (threshold > 30 && (n += hist[threshold]) < w * h * 0.075) threshold--;
  let d = '';
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1;) {
      if (contrast[y * w + x] < threshold) {
        x++;
        continue;
      }
      const start = x;
      while (x < w - 1 && contrast[y * w + x] >= threshold) x++;
      d += 'M' + start + ' ' + y + 'h' + (x - start);
    }
  return d;
}
