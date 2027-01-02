import { LIVE_STAMP_SIDE, markerGeometry, seamQuality } from './markerQuality.ts';
import { stampTilt } from './protocol.ts';
import { lightAdvice } from './readiness.ts';
import type { Raster } from './stampColor';
import type { Quad } from '../measure/stampCalibration';

// Advisory only. Never authorize capture, measure area or replace checks on the original photo.
type Pixels = { data: Uint8Array | Uint8ClampedArray; width: number; height: number; channels: number };
export const qualityHints = {
  dark: lightAdvice('too_dark'),
  overexposed: lightAdvice('too_bright'),
  glare: lightAdvice('glare'),
  low_detail: 'Ảnh chưa rõ nét. Hãy giữ yên máy',
  insufficient: 'Chưa đủ vùng ảnh để kiểm tra.',
};
export type QualityCode = keyof typeof qualityHints;
export type GuideSample = {
  at: number;
  since: number;
  grid: Uint8Array;
  anchor: Uint8Array;
  hint?: string;
  quality: {
    code: QualityCode | null;
    darkFraction: number | null;
    whiteFraction: number | null;
    smoothTiles: number | null;
  };
};
export const markerHints = {
  near_edge: 'Tem sát mép khung. Hãy đưa tem vào trong',
  skew: 'Máy đang nghiêng. Hãy hướng thẳng vào vết thương',
  unclear: 'Ảnh chưa rõ nét. Hãy giữ yên máy',
  uneven: 'Màu tem chưa đều. Hãy tránh bóng và lóa',
};
export type MarkerCode = keyof typeof markerHints;
export type StampPreview = {
  at: number;
  count: number;
  corners: Quad[];
  markers: ReturnType<typeof markerEvidence>[];
  hint?: string;
  /** Tem vừa còn trong khung: lý do có thể đã làm mất tem. */
  lost?: LostReason;
};
export type LostReason = 'far' | 'edge' | 'unclear';
export interface SeenStamp {
  at: number;
  /** Cạnh ngắn nhất của tem chia chiều rộng khung. */
  side: number;
  margin: number;
}
/** Tem mất lâu hơn mức này thì coi như chưa có tem trong khung. */
const LOST_MS = 4000;
/** Ở 15-20 cm cạnh tem chiếm trên 7% chiều rộng khung. Dưới mức này là máy đang ở xa. */
const FAR_SIDE = 0.06;

/** Đoán lý do mất tem từ lần cuối còn thấy, để câu nhắc nêu đúng việc cần làm. */
export function lostReason(seen: SeenStamp | null, now: number): LostReason | undefined {
  if (!seen || now - seen.at > LOST_MS) return undefined;
  return seen.margin < 0.05 ? 'edge' : seen.side < FAR_SIDE ? 'far' : 'unclear';
}
export const seenStamp = (preview: StampPreview, width: number): SeenStamp | null =>
  preview.markers.length
    ? {
        at: preview.at,
        side: Math.max(...preview.markers.map((m) => m.minSide)) / width,
        margin: Math.min(...preview.markers.map((m) => m.margin)),
      }
    : null;
export const STAMP_TTL = 2600;
// A slow camera plus decoding can need over a second per frame, so the next chart can arrive two frames later.
// If the previous chart or frame expires first, the frame never counts as steady and auto capture restarts forever.
export const SCAN_INTERVAL = 500;
export const BAND = 0.24;
export const HOLD_WINDOW = 900;
/** Hai khung cách nhau quá mức này thì đếm lại. Sony XQ-AS52: một khung mỗi 1,2 giây, có lúc 1,8. */
export const MAX_GAP = 2600;

export function movement(split: boolean, index: number, edge: number) {
  if (index < 1 || index > 4) return null;
  // The previous image is on the edge opposite the suggested movement.
  return split
    ? (['phải', 'xuống', 'trái', 'lên'] as const)[edge]
    : (['trái', 'phải', 'lên', 'xuống'] as const)[index - 1];
}

// Normalized coordinates on the visible frame. Shape is a proxy, not a pose estimate.
export function markerEvidence(corners: Quad, uneven: boolean, image?: Raster) {
  const margin = Math.min(...corners.map(([x, y]) => Math.min(x, y, 1 - x, 1 - y)));
  const geometry = markerGeometry(corners, image?.width, image?.height);
  const seams = image ? seamQuality(image, corners, LIVE_STAMP_SIDE) : null;
  const issues: MarkerCode[] = [];
  if (margin < 0.018) issues.push('near_edge');
  if (geometry.skew) issues.push('skew');
  if (uneven) issues.push('uneven');
  if (image && (!seams || seams.unclear)) issues.push('unclear');
  return {
    corners,
    margin,
    ...geometry,
    tilt: image && geometry.valid ? stampTilt(corners, image.width, image.height) : null,
    seams,
    issues,
  };
}

export function stampPreview(corners: Quad[], uneven: boolean[], at: number, image?: Raster): StampPreview {
  const markers = corners.map((q, i) => markerEvidence(q, uneven[i], image));
  return { at, count: corners.length, corners, markers, hint: hintOf(markers) };
}

const hintOf = (markers: StampPreview['markers']) => {
  const code = (['near_edge', 'skew', 'uneven', 'unclear'] as const).find((key) =>
    markers.some((m) => m.issues.includes(key)),
  );
  return code ? markerHints[code] : undefined;
};

export const withoutSkew = (preview: StampPreview) => without(preview, 'skew');
/** Màu tem chưa đều chỉ ảnh hưởng hiệu chỉnh màu, được kiểm lại trên ảnh đã chụp. Không giữ viền cam vì lý do này. */
export const withoutUneven = (preview: StampPreview) => without(preview, 'uneven');
function without(preview: StampPreview, code: MarkerCode): StampPreview {
  const markers = preview.markers.map((m) => ({ ...m, issues: m.issues.filter((x) => x !== code) }));
  return { ...preview, markers, hint: hintOf(markers) };
}

/** Vùng cắt nét gấp đôi đã thấy rõ khe tem, nên kết luận chưa rõ trên khung nhỏ không còn đúng. */
export function withClear(preview: StampPreview, clear: readonly boolean[]): StampPreview {
  const markers = preview.markers.map((m, i) =>
    clear[i] ? { ...m, issues: m.issues.filter((x) => x !== 'unclear') } : m,
  );
  return { ...preview, markers, hint: hintOf(markers) };
}

export function markerHint(corners: Quad[], uneven: boolean) {
  return stampPreview(
    corners,
    corners.map(() => uneven),
    0,
  ).hint;
}

// Compare the central field on a fixed grid. Exclude known white borders from light checks.
export function inspectPreview(
  frame: Pixels,
  previous: GuideSample | null,
  at: number,
  stamps: Quad[] = [],
  /** Tem cho biết mức sáng rồi thì không kết luận tối theo màu của da và vết. */
  metered = false,
  /** Vừa thấy rõ khe tem: khung đang nét. Giấy hoặc da trơn ít chi tiết là bình thường. */
  sharp = false,
): GuideSample | null {
  const { width: w, height: h, channels: c, data } = frame;
  if (Math.min(w, h) < 48 || (c !== 3 && c !== 4) || data.length !== w * h * c) return null;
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
  if (!Number.isFinite(at)) return null;
  const sameRun = previous && at > previous.at && at - previous.at <= MAX_GAP;
  let drift = 0;
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const i = y * 24 + x,
        u = 0.125 + (x + 0.5) / 32,
        v = 0.125 + (y + 0.5) / 32;
      const skip = boxes.some(([l, t, r, b]) => u >= l && u <= r && v >= t && v <= b);
      let total = 0;
      for (const dy of [-1, 1])
        for (const dx of [-1, 1]) {
          const j = c * (Math.floor((v + dy / 128) * h) * w + Math.floor((u + dx / 128) * w));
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
        drift += Math.abs(grid[i] - previous.anchor[i]);
        if (delta > 16) changed++;
      }
    }
  const still = sameRun && drift / grid.length < 9 && diff / grid.length < 5 && changed / grid.length < 0.06;
  let code: QualityCode | null = null;
  let smoothTiles: number | null = null;
  if (count > 1000) {
    if (!metered && dark / count > 0.55) code = 'dark';
    else if (white / count > 0.24) code = 'overexposed';
    else if (white / count > 0.035) code = 'glare';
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
      smoothTiles = smooth;
      if (!sharp && smooth >= 13) code = 'low_detail';
    }
  } else code = 'insufficient';
  // Compare with both the last sample and the start of the hold to detect slow drift.
  const keep = still && previous && !previous.hint && !code ? previous : null;
  return {
    at,
    grid,
    anchor: keep?.anchor ?? grid,
    since: keep?.since ?? at,
    hint: code ? qualityHints[code] : undefined,
    quality: {
      code,
      darkFraction: count ? dark / count : null,
      whiteFraction: count ? white / count : null,
      smoothTiles,
    },
  };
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

// Compare detail and motion on the same pixel grid across small tracking frames
// and periodic high-resolution marker frames. Never resample the saved photo.
export function trackingFrame<T extends Pixels>(frame: T) {
  const { width, height, data, channels } = frame;
  const side = 120;
  if (
    width > height ||
    width <= side ||
    (channels !== 3 && channels !== 4) ||
    data.length !== width * height * channels
  )
    return frame;
  const rows = Math.round((height * side) / width);
  const pixels = new Uint8Array(side * rows * 4);
  const scale = width / side,
    down = height / rows;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < side; x++) {
      const x0 = Math.round(x * scale),
        x1 = Math.round((x + 1) * scale);
      const y0 = Math.round(y * down),
        y1 = Math.round((y + 1) * down);
      let r = 0,
        g = 0,
        b = 0;
      for (let j = y0; j < y1; j++)
        for (let i = x0; i < x1; i++) {
          const offset = (j * width + i) * channels;
          r += data[offset];
          g += data[offset + 1];
          b += data[offset + 2];
        }
      const n = (x1 - x0) * (y1 - y0),
        dest = (y * side + x) * 4;
      pixels[dest] = Math.round(r / n);
      pixels[dest + 1] = Math.round(g / n);
      pixels[dest + 2] = Math.round(b / n);
      pixels[dest + 3] = 255;
    }
  return { data: pixels, width: side, height: rows, channels: 4 };
}
