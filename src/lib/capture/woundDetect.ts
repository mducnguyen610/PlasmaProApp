// Dò vùng vết thương trên khung xem trực tiếp và làm dự phòng khi không có V5.
// Bộ phân loại nhỏ theo màu của từng điểm so với da xung quanh. Chỉ gợi ý vị trí, bác sĩ khoanh hoặc xác nhận viền.
import { HIDDEN, HIDDEN_BIAS, OUTPUT, OUTPUT_BIAS } from './woundWeights.ts';

export const DETECTOR_ID = 'color_mlp_v2';

export interface WoundDetection {
  found: boolean;
  /** Hộp bao, chuẩn hóa 0–1 theo ảnh được phân tích. */
  box: { x: number; y: number; width: number; height: number } | null;
  /** Đa giác bao lồi của vùng, chuẩn hóa 0–1. */
  hull: [number, number][];
  center: { x: number; y: number } | null;
  /** Tỉ lệ điểm ảnh thuộc vết thương trên toàn ảnh (đã lấp lỗ). */
  areaFraction: number;
  /** Chênh lệch a* trung bình giữa vết thương và nền. */
  contrast: number;
  /** Độ sáng trung bình trong vùng vết thương hoặc toàn khung khi không tìm thấy vết (0–255). */
  meanLuma: number | null;
  /** Tỉ lệ điểm ảnh cháy sáng trong vùng vết thương hoặc toàn khung khi không tìm thấy vết. */
  clippedFraction: number;
  width: number;
  height: number;
  reason?: 'no_region' | 'too_small' | 'too_large' | 'low_confidence' | 'empty';
}

const LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
const labF = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

const empty = (width: number, height: number, reason: WoundDetection['reason']): WoundDetection => ({
  found: false,
  box: null,
  hull: [],
  center: null,
  areaFraction: 0,
  contrast: 0,
  meanLuma: null,
  clippedFraction: 0,
  width,
  height,
  reason,
});

/** Cạnh dài của lưới phân tích. Bán kính lọc bên dưới và trọng số chỉ đúng với lưới này. */
const SIDE = 80;
const PIXEL_CUT = 0.5;
const NEARBY_CUT = 0.35;
/** Xác suất trung bình của vùng. Dưới mức này coi như không thấy vết để không vẽ viền sai. */
const REGION_CUT = 0.7;
/** Tem trên khung xem ở 15 đến 20 cm rộng tối đa chừng này so với cạnh ngắn. */
const STAMP_REACH = 0.35;

/** Thu ảnh bằng trung bình theo diện tích. Không phóng to ảnh nhỏ. */
function shrink(pixels: ArrayLike<number>, w: number, h: number, channels: number) {
  const scale = Math.min(1, SIDE / Math.max(w, h));
  const W = Math.max(1, Math.round(w * scale)),
    H = Math.max(1, Math.round(h * scale));
  const rgb = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    const y0 = (y * h) / H,
      y1 = ((y + 1) * h) / H;
    for (let x = 0; x < W; x++) {
      const x0 = (x * w) / W,
        x1 = ((x + 1) * w) / W;
      let r = 0,
        g = 0,
        b = 0,
        sum = 0;
      for (let v = Math.floor(y0); v < y1; v++) {
        const wy = Math.min(v + 1, y1) - Math.max(v, y0);
        if (wy <= 1e-6) continue;
        for (let u = Math.floor(x0); u < x1; u++) {
          const k = wy * (Math.min(u + 1, x1) - Math.max(u, x0)),
            p = (v * w + u) * channels;
          if (k <= 1e-6) continue;
          r += k * pixels[p];
          g += k * pixels[p + 1];
          b += k * pixels[p + 2];
          sum += k;
        }
      }
      const i = (y * W + x) * 3;
      rgb[i] = r / sum;
      rgb[i + 1] = g / sum;
      rgb[i + 2] = b / sum;
    }
  }
  return { rgb, W, H };
}

/** Hai lượt lọc trung bình (2r+1) theo hai chiều, lặp lại điểm ở biên. */
function blur(source: Float32Array, w: number, h: number, r: number) {
  let from: Float32Array = source,
    to: Float32Array = new Float32Array(source.length);
  const size = 2 * r + 1;
  const pass = (count: number, length: number, step: number, stride: number) => {
    for (let line = 0; line < count; line++) {
      const start = line * stride,
        first = from[start],
        last = from[start + (length - 1) * step];
      let sum = first * (r + 1);
      for (let k = 1; k <= r; k++) sum += k < length ? from[start + k * step] : last;
      for (let k = 0, i = start; k < length; k++, i += step) {
        to[i] = sum / size;
        sum += (k + r + 1 < length ? from[i + (r + 1) * step] : last) - (k >= r ? from[i - r * step] : first);
      }
    }
    const next = from === source ? new Float32Array(source.length) : from;
    from = to;
    to = next;
  };
  for (let k = 0; k < 2; k++) {
    pass(h, w, 1, w);
    pass(w, h, w, 1);
  }
  return from;
}

/** Xác suất từng điểm thuộc vết. Đặc trưng là chênh lệch logarit màu so với vùng lân cận nên ít phụ thuộc độ sáng. */
function probabilities(rgb: Float32Array, w: number, h: number): Float32Array {
  const n = w * h;
  const light = new Float32Array(n),
    redGreen = new Float32Array(n),
    greenBlue = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = Math.log(rgb[i * 3] / 255 + 0.04),
      g = Math.log(rgb[i * 3 + 1] / 255 + 0.04),
      b = Math.log(rgb[i * 3 + 2] / 255 + 0.04);
    light[i] = (r + g + b) / 3;
    redGreen[i] = r - g;
    greenBlue[i] = g - b;
  }
  const channels = [light, redGreen, greenBlue].map((c) => {
    let mean = 0;
    for (let i = 0; i < n; i++) mean += c[i] / n;
    return { c, near: blur(c, w, h, 2), mid: blur(c, w, h, 5), far: blur(c, w, h, 12), mean };
  });
  const fine = blur(light, w, h, 1),
    square = blur(
      light.map((v) => v * v),
      w,
      h,
      1,
    );
  const out = new Float32Array(n),
    done = new Uint8Array(n),
    f = new Float64Array(17);
  const nodes = HIDDEN.length;
  const evaluate = (i: number) => {
    if (done[i]) return;
    done[i] = 1;
    for (let q = 0, k = 0; q < 3; q++, k += 5) {
      const { c, near, mid, far, mean } = channels[q];
      const v = c[i],
        s = near[i],
        m = mid[i];
      f[k] = v;
      f[k + 1] = v - s;
      f[k + 2] = s - m;
      f[k + 3] = m - far[i];
      f[k + 4] = v - mean;
    }
    f[15] = Math.sqrt(Math.max(0, square[i] - fine[i] * fine[i]));
    f[16] = Math.hypot(((i % w) + 0.5) / w - 0.5, (Math.floor(i / w) + 0.5) / h - 0.5);
    let z = OUTPUT_BIAS;
    for (let j = 0; j < nodes; j++) {
      const row = HIDDEN[j];
      let v = HIDDEN_BIAS[j];
      for (let m = 0; m < 17; m++) v += row[m] * f[m];
      if (v > 0) z += v * OUTPUT[j];
    }
    out[i] = 1 / (1 + Math.exp(-z));
  };
  // Xét trước một phần tư số điểm. Chỉ tính đủ quanh nơi có khả năng là vết để máy yếu không bị chậm khung xem.
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2) {
      evaluate(y * w + x);
      if (out[y * w + x] < NEARBY_CUT) continue;
      for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v++)
        for (let u = Math.max(0, x - 2); u <= Math.min(w - 1, x + 2); u++) evaluate(v * w + u);
    }
  return out;
}

const redness = (r8: number, g8: number, b8: number) => {
  const linear = (v: number) => LINEAR[Math.max(0, Math.min(255, Math.round(v)))];
  const r = linear(r8),
    g = linear(g8),
    b = linear(b8);
  return 500 * (labF((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047) - labF(0.2126 * r + 0.7152 * g + 0.0722 * b));
};

/**
 * Vùng nghi là vết có phải tem bị trượt khung không. Ô đỏ và cam của tem dễ bị coi là vết, nhưng sát ngay đó luôn có ô lam và
 * ô lục, hai màu không có trên da hay vết. Chỉ xét vùng nhỏ cỡ tem, để khăn màu quanh vết lớn không làm mất gợi ý.
 */
function isStampColors(rgb: Float32Array, W: number, H: number, box: [number, number, number, number]) {
  const [x0, y0, x1, y1] = box;
  const side = Math.max(x1 - x0, y1 - y0) + 1;
  if (side > STAMP_REACH * Math.min(W, H)) return false;
  const pad = Math.max(4, Math.round(side * 0.8));
  let blue = 0,
    green = 0,
    total = 0;
  for (let y = Math.max(0, y0 - pad); y <= Math.min(H - 1, y1 + pad); y++)
    for (let x = Math.max(0, x0 - pad); x <= Math.min(W - 1, x1 + pad); x++) {
      const i = (y * W + x) * 3,
        r = rgb[i],
        g = rgb[i + 1],
        b = rgb[i + 2];
      total++;
      if (b > r * 1.15 && b > g * 1.1) blue++;
      else if (g > r * 1.04 && g > b * 1.04) green++;
    }
  // Mỗi ô màu của tem chỉ còn vài điểm trên lưới này.
  const few = Math.max(2, total * 0.004),
    many = total * 0.35;
  return blue >= few && green >= few && blue < many && green < many;
}

export function detectWound(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  channels = 4,
  stamps: import('../measure/stampCalibration').Quad[] = [],
  /** Tem vừa thấy ở khung trước mà khung này trượt. Tay có thể đã dịch nên chỉ bỏ vùng nghi có tâm nằm quanh đó. */
  recent: import('../measure/stampCalibration').Quad[] = [],
): WoundDetection {
  if (width < 8 || height < 8 || pixels.length < width * height * channels) return empty(width, height, 'empty');
  const { rgb, W, H } = shrink(pixels, width, height, channels);
  const n = W * H;

  // Loại các ô màu của tem. Thay bằng màu trung bình của phần còn lại để không kéo lệch vùng lân cận.
  const skip = new Uint8Array(n);
  for (const q of stamps) {
    for (let i = 0; i < n; i++) {
      const x = ((i % W) + 0.5) / W,
        y = (Math.floor(i / W) + 0.5) / H;
      // Nới nửa điểm ảnh vì điểm ở mép tem đã trộn màu tem khi thu ảnh.
      if (
        q.every(([u, v], k) => {
          const [s, t] = q[(k + 1) % 4];
          return ((s - u) * (y - v) - (t - v) * (x - u)) / (Math.hypot(s - u, t - v) || 1) >= -0.75 / Math.min(W, H);
        })
      )
        skip[i] = 1;
    }
  }
  const mean = [0, 0, 0];
  let usable = 0,
    totalLight = 0,
    highlights = 0;
  const luma = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (skip[i]) continue;
    const r = rgb[i * 3],
      g = rgb[i * 3 + 1],
      b = rgb[i * 3 + 2];
    usable++;
    mean[0] += r;
    mean[1] += g;
    mean[2] += b;
    luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    totalLight += luma[i];
    if (luma[i] >= 249.5) highlights++;
  }
  if (!usable) return empty(width, height, 'empty');
  for (let i = 0; i < n; i++) if (skip[i]) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = mean[c] / usable;
  const unlocated = (reason: WoundDetection['reason']) => ({
    ...empty(width, height, reason),
    meanLuma: totalLight / usable,
    clippedFraction: highlights / usable,
  });

  const score = probabilities(rgb, W, H);
  const centers = recent.map((q) => {
    const x = q.reduce((t, p) => t + p[0], 0) / 4,
      y = q.reduce((t, p) => t + p[1], 0) / 4;
    return [x * W, y * H, 1.6 * Math.max(...q.map((p) => Math.hypot((p[0] - x) * W, (p[1] - y) * H)))];
  });
  const onRecent = ([x0, y0, x1, y1]: [number, number, number, number]) =>
    centers.some(
      ([x, y, reach]) =>
        Math.max(x1 - x0, y1 - y0) < 2 * reach && Math.hypot((x0 + x1 + 1) / 2 - x, (y0 + y1 + 1) / 2 - y) < reach,
    );
  const label = new Int32Array(n).fill(-1),
    stack = new Int32Array(n);
  let bestScore = 0,
    best: { id: number; count: number; sum: number } | null = null,
    regions = 0;
  for (let start = 0; start < n; start++) {
    if (skip[start] || score[start] <= PIXEL_CUT || label[start] >= 0) continue;
    const id = regions++;
    let top = 0,
      count = 0,
      sum = 0;
    const box: [number, number, number, number] = [W, H, 0, 0];
    const visit = (i: number) => {
      if (!skip[i] && score[i] > PIXEL_CUT && label[i] < 0) {
        label[i] = id;
        stack[top++] = i;
      }
    };
    visit(start);
    while (top) {
      const i = stack[--top],
        x = i % W;
      count++;
      sum += score[i];
      const y = (i - x) / W;
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
      if (x > 0) visit(i - 1);
      if (x < W - 1) visit(i + 1);
      if (i >= W) visit(i - W);
      if (i < n - W) visit(i + W);
    }
    const value = sum - (count * PIXEL_CUT) / 2;
    if (count >= n * 0.001 && value > bestScore && !onRecent(box) && !isStampColors(rgb, W, H, box)) {
      bestScore = value;
      best = { id, count, sum };
    }
  }
  if (!best) return unlocated(regions ? 'too_small' : 'no_region');
  if (best.count > n * 0.65) return unlocated('too_large');
  if (best.sum / best.count < REGION_CUT) return unlocated('low_confidence');

  // Lấp lỗ: điểm không thuộc vùng và không nối được ra mép ảnh.
  const bestId = best.id,
    outside = new Uint8Array(n);
  let top = 0;
  const pushOutside = (i: number) => {
    if (label[i] !== bestId && !outside[i]) {
      outside[i] = 1;
      stack[top++] = i;
    }
  };
  for (let x = 0; x < W; x++) {
    pushOutside(x);
    pushOutside((H - 1) * W + x);
  }
  for (let y = 0; y < H; y++) {
    pushOutside(y * W);
    pushOutside(y * W + W - 1);
  }
  while (top) {
    const i = stack[--top],
      x = i % W;
    if (x > 0) pushOutside(i - 1);
    if (x < W - 1) pushOutside(i + 1);
    if (i >= W) pushOutside(i - W);
    if (i < n - W) pushOutside(i + W);
  }

  let count = 0,
    red = 0,
    redAround = 0,
    around = 0,
    sumLuma = 0,
    clipped = 0;
  let minX = W,
    minY = H,
    maxX = 0,
    maxY = 0;
  const corners: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (skip[i]) continue;
    const a = redness(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
    if (outside[i]) {
      redAround += a;
      around++;
      continue;
    }
    const x = i % W,
      y = Math.floor(i / W);
    count++;
    red += a;
    sumLuma += luma[i];
    if (luma[i] >= 249.5) clipped++;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    if (
      x === 0 ||
      y === 0 ||
      x === W - 1 ||
      y === H - 1 ||
      outside[i - 1] ||
      outside[i + 1] ||
      outside[i - W] ||
      outside[i + W]
    )
      corners.push([x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]);
  }
  return {
    found: true,
    box: { x: minX / W, y: minY / H, width: (maxX - minX + 1) / W, height: (maxY - minY + 1) / H },
    hull: convexHull(corners).map(([x, y]) => [x / W, y / H] as [number, number]),
    center: { x: (minX + maxX + 1) / 2 / W, y: (minY + maxY + 1) / 2 / H },
    areaFraction: count / n,
    contrast: red / count - (around ? redAround / around : 0),
    meanLuma: sumLuma / count,
    clippedFraction: clipped / count,
    width,
    height,
  };
}

function convexHull(points: [number, number][]): [number, number][] {
  if (points.length < 3) return points.slice();
  const sorted = points.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o: [number, number], p: [number, number], q: [number, number]) =>
    (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const lower: [number, number][] = [],
    upper: [number, number][] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** Làm mượt vị trí giữa các lần dò để khung bám theo vết thương không bị giật. */
export function smoothDetection(previous: WoundDetection | null, next: WoundDetection, alpha = 0.55): WoundDetection {
  if (!previous?.found || !next.found || !previous.box || !next.box || !previous.center || !next.center) return next;
  const mix = (p: number, q: number) => p + (q - p) * alpha;
  // Vết thương khác hẳn (nhảy xa) thì không trộn.
  if (Math.hypot(previous.center.x - next.center.x, previous.center.y - next.center.y) > 0.25) return next;
  const box = {
    x: mix(previous.box.x, next.box.x),
    y: mix(previous.box.y, next.box.y),
    width: mix(previous.box.width, next.box.width),
    height: mix(previous.box.height, next.box.height),
  };
  return { ...next, box, center: { x: box.x + box.width / 2, y: box.y + box.height / 2 } };
}

/** Ảnh nguồn hiển thị kiểu "cover" trong khung xem; đổi tọa độ chuẩn hóa của ảnh sang tọa độ khung xem. */
export function coverMap(imageW: number, imageH: number, viewW: number, viewH: number) {
  const s = Math.max(viewW / imageW, viewH / imageH);
  const ox = (viewW - imageW * s) / 2,
    oy = (viewH - imageH * s) / 2;
  return {
    toView: (nx: number, ny: number) => ({ x: ox + nx * imageW * s, y: oy + ny * imageH * s }),
    toViewNormalized: (nx: number, ny: number) => ({
      x: (ox + nx * imageW * s) / viewW,
      y: (oy + ny * imageH * s) / viewH,
    }),
  };
}

/** Bản đồ xác suất vết thương (0 đến 1), dùng để chọn giữa các đường viền quanh điểm chạm. */
export function woundMap(px: ArrayLike<number>, w: number, h: number) {
  const { rgb, W, H } = shrink(px, w, h, 4);
  return { score: probabilities(rgb, W, H), W, H };
}
