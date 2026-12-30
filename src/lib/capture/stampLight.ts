// Đo sáng bằng ô trắng của tem trên khung xem. Chỉ để nhắc, không khóa nút chụp và không đổi ảnh đã chụp.
// Ô trắng có màu biết trước nên không lệch theo màu da hay màu vết, khác với đo độ sáng của chính vết thương.
import type { Quad } from '../measure/stampCalibration';
import { colorGrids } from './colorGrid.ts';
import { sample, STAMP_SRGB, type Raster } from './stampColor.ts';
import type { LightIssue } from './readiness';

export interface StampLight {
  /** null: đủ sáng theo tem. */
  issue: LightIssue | null;
  /** Đọc được ô trắng. false: không có tem, chỉ biết khung bị cháy sáng. */
  read: boolean;
}

// Ngưỡng chọn trên cảnh giả lập, chưa hiệu chuẩn trên điện thoại.
const RED_WHITE = 100;
const AMBER_WHITE = 150;
const CLIPPED_WHITE = 250;
const BRIGHT_GREY = 180;
const LOST_FRACTION = 0.1;
/** Phần ngoài tem phản xạ hơn mức này so với ô trắng thì tem đang nằm trong bóng. */
const SHADED_STAMP = { p75: 0.8, p90: 1.1 };
/** Giữa khung vừa tối so với tem vừa tối so với phần còn lại thì vết đang nằm trong bóng. */
const SHADED_WOUND = { toStamp: 0.1, toFrame: 0.25 };

/** Bước lấy mẫu khung xem, đủ dày cho phân vị mà không làm chậm khung trên điện thoại. */
const STEP = 6;

const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const WHITE = parseInt(STAMP_SRGB[0].slice(1, 3), 16);

/** Bản khung xem dùng để tìm tem. gain là số lần đã nhân sáng so với khung gốc. */
export interface StampSearch {
  corners: Quad[];
  raster: Raster;
  gain: number;
}

/** Tìm tem. Khung tối thì tìm lại trên bản sao làm sáng, vì bộ tìm tem dựa vào ngưỡng sáng cố định. */
export function findStamps(raster: Raster, minimum: number): StampSearch {
  const plain = { corners: colorGrids(raster, minimum), raster, gain: 1 };
  if (plain.corners.length) return plain;
  const { data } = raster;
  const counts = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i + 2 < data.length; i += 28) {
    counts[Math.max(data[i], data[i + 1], data[i + 2])]++;
    total++;
  }
  let top = 255;
  for (let seen = counts[255]; top > 8 && seen < total * 0.005; seen += counts[top]) top--;
  const base = 240 / top;
  // Lượt sáng hơn dành cho tem nằm trong bóng của một khung vốn đủ sáng.
  for (const gain of [base, base * 1.8]) {
    if (gain < 1.08) continue;
    const table = Uint8Array.from({ length: 256 }, (_, i) => Math.min(255, Math.round(i * gain)));
    const lifted = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i += 4) {
      lifted[i] = table[data[i]];
      lifted[i + 1] = table[data[i + 1]];
      lifted[i + 2] = table[data[i + 2]];
      lifted[i + 3] = data[i + 3];
    }
    const copy = { ...raster, data: lifted };
    const corners = colorGrids(copy, minimum);
    if (corners.length) return { corners, raster: copy, gain };
  }
  return plain;
}

const percentile = (values: number[], p: number) =>
  values.length ? values[Math.min(values.length - 1, Math.floor(values.length * p))] : 0;

/** Kết luận ánh sáng từ tem. null: không đọc được tem và khung không cháy sáng, dùng cách đo theo vết. */
export function stampLight(raster: Raster, found: StampSearch, minimum: number): StampLight | null {
  const { data, width: w, height: h } = raster;
  const patches = found.corners
    .map((q) => sample(found.raster, q, minimum))
    .filter((s) => s !== null)
    .map(({ samples: [white, grey] }) => ({
      white: luma(...white) / found.gain,
      grey: luma(...grey) / found.gain,
    }));
  const boxes = found.corners.map((q) => {
    const x = q.reduce((s, p) => s + p[0], 0) / 4,
      y = q.reduce((s, p) => s + p[1], 0) / 4;
    const reach = Math.max(...q.map((p) => Math.hypot((p[0] - x) * w, (p[1] - y) * h))) * 1.13;
    return [x * w, y * h, reach] as const;
  });
  const frame: number[] = [],
    middle: number[] = [];
  let lost = 0;
  for (let y = 0; y < h; y += STEP)
    for (let x = 0; x < w; x += STEP) {
      if (boxes.some(([u, v, reach]) => Math.hypot(x - u, y - v) < reach)) continue;
      const j = 4 * (y * w + x),
        r = data[j],
        g = data[j + 1],
        b = data[j + 2];
      const light = luma(linear[r], linear[g], linear[b]);
      frame.push(light);
      if (Math.max(r, g, b) >= 250) lost++;
      if (Math.abs(x / w - 0.5) < 0.15 && Math.abs(y / h - 0.5) < 0.1) middle.push(light);
    }
  if (!patches.length) return lost > frame.length * LOST_FRACTION ? { issue: 'too_bright', read: false } : null;

  // Nhiều tem thì tin tem sáng nhất. Tem khác tối hẳn là ánh sáng chưa đều.
  const { white, grey } = patches.reduce((a, b) => (b.white > a.white ? b : a));
  const verdict = (issue: LightIssue | null): StampLight => ({ issue, read: true });
  if (white >= CLIPPED_WHITE && grey >= BRIGHT_GREY) return verdict('too_bright');
  frame.sort((a, b) => a - b);
  middle.sort((a, b) => a - b);
  const stamp = Math.min(1.2, (white / WHITE) ** 2.2);
  const upper = percentile(frame, 0.75);
  if (white < CLIPPED_WHITE && (upper / stamp > SHADED_STAMP.p75 || percentile(frame, 0.9) / stamp > SHADED_STAMP.p90))
    return verdict('uneven');
  if (white < RED_WHITE) return verdict('too_dark');
  if (white < AMBER_WHITE) return verdict('dark');
  const wound = percentile(middle, 0.75);
  if (wound / stamp < SHADED_WOUND.toStamp && wound / upper < SHADED_WOUND.toFrame) return verdict('uneven');
  if (patches.some((p) => p.white < RED_WHITE)) return verdict('uneven');
  return verdict(null);
}
