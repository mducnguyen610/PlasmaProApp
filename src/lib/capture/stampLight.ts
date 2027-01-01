// Đo sáng bằng ô trắng của tem trên khung xem. Chỉ để nhắc, không khóa nút chụp và không đổi ảnh đã chụp.
// Ô trắng có màu biết trước nên không lệch theo màu da hay màu vết, khác với đo độ sáng của chính vết thương.
import { luma, type StampSearch } from './colorGrid.ts';
import { sample, STAMP_SRGB, type Raster } from './stampColor.ts';
import type { LightIssue } from './readiness';

export interface StampLight {
  /** null: đủ sáng theo tem. */
  issue: LightIssue | null;
  /** Đọc được ô trắng. false: không có tem, chỉ biết khung bị cháy sáng. */
  read: boolean;
  /** Tem còn tối, tăng sáng một nấc vẫn chưa cháy. Dùng để trả lại độ sáng đã giảm, kể cả khi đang báo bóng che. */
  room?: boolean;
}

// Ngưỡng chọn trên cảnh giả lập, chưa hiệu chuẩn trên điện thoại.
const RED_WHITE = 100;
/** Sony XQ-AS52, tem in trên giấy trắng: ô trắng 125 đến 152 mà ảnh vẫn nét và đọc được tem, nên chưa nhắc tối. */
const AMBER_WHITE = 118;
const CLIPPED_WHITE = 250;
const BRIGHT_GREY = 180;
/** Ô đen của tem ở ảnh đúng sáng khoảng 56. Cao hơn hẳn là ảnh bị quá sáng, dù ô trắng chưa cháy hết. */
const WASHED_BLACK = 115;
const LOST_FRACTION = 0.1;
/** Tăng một nấc 0,7 EV thì mức này lên khoảng 218, còn cách mức cháy sáng. */
const ROOM_WHITE = 175;
/** Phần ngoài tem phản xạ hơn mức này so với ô trắng thì tem đang nằm trong bóng. */
const SHADED_STAMP = { p75: 0.8, p90: 1.1 };
/**
 * Bóng che tem thì che cả phần sát quanh tem. Giấy, ga quanh tem sáng như chỗ khác thì chỉ là nền trắng hơn ô trắng của tem in.
 * Chỉ so cùng loại nền: giấy với giấy, da với da, để tem dán trên da cạnh ga trắng không bị coi là trong bóng.
 * reach: bề rộng vành so với tem. dim: trung vị của vành tối hơn nền cùng loại quá mức này mới là bóng.
 */
const RING = { reach: 1.8, dim: 0.65 };
/** Ga, gạc trắng: ba kênh lệch nhau ít hơn mức này so với ô trắng, và không sáng hơn tem quá mức phản xạ của giấy. */
const CLOTH = { spread: 0.1, reflect: 1.2 };
/** Phần còn lại sau khi bỏ ga trắng phải đủ lớn mới dùng để kết luận bóng che. */
const MIN_REST = 0.1;
/** Giữa khung vừa tối so với tem vừa tối so với phần còn lại thì vết đang nằm trong bóng. */
const SHADED_WOUND = { toStamp: 0.1, toFrame: 0.25 };

/** Bước lấy mẫu khung xem, đủ dày cho phân vị mà không làm chậm khung trên điện thoại. */
const STEP = 6;

const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
const WHITE = parseInt(STAMP_SRGB[0].slice(1, 3), 16);

const percentile = (values: number[], p: number) =>
  values.length ? values[Math.min(values.length - 1, Math.floor(values.length * p))] : 0;

/** Kết luận ánh sáng từ tem. null: không đọc được tem và khung không cháy sáng, dùng cách đo theo vết. */
export function stampLight(raster: Raster, found: StampSearch, minimum: number): StampLight | null {
  const { data, width: w, height: h } = raster;
  const patches = found.corners
    .map((q) => sample(found.raster, q, minimum))
    .filter((s) => s !== null)
    .map(({ samples }) => samples.map(found.original))
    .map(([white, grey, black]) => ({
      color: white,
      white: luma(...white),
      grey: luma(...grey),
      black: luma(...black),
    }));
  const boxes = found.corners.map((q) => {
    const x = q.reduce((s, p) => s + p[0], 0) / 4,
      y = q.reduce((s, p) => s + p[1], 0) / 4;
    const reach = Math.max(...q.map((p) => Math.hypot((p[0] - x) * w, (p[1] - y) * h))) * 1.13;
    return [x * w, y * h, reach] as const;
  });
  const rings = boxes.map(() => ({ cloth: [] as number[], frame: [] as number[] }));
  // So màu theo ô trắng sáng nhất để không lệch theo màu đèn.
  const paper = patches.length ? patches.reduce((a, b) => (b.white > a.white ? b : a)) : null;
  const cloth: number[] = [];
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
      const tone = paper && [r / paper.color[0], g / paper.color[1], b / paper.color[2]];
      const plain = tone && Math.max(...tone) - Math.min(...tone) < CLOTH.spread * Math.max(...tone);
      (plain ? cloth : frame).push(light);
      boxes.forEach(([u, v, reach], i) => {
        if (Math.hypot(x - u, y - v) < reach * RING.reach) rings[i][plain ? 'cloth' : 'frame'].push(light);
      });
      if (Math.max(r, g, b) >= 250) lost++;
      if (Math.abs(x / w - 0.5) < 0.15 && Math.abs(y / h - 0.5) < 0.1) middle.push(light);
    }
  if (!patches.length) return lost > frame.length * LOST_FRACTION ? { issue: 'too_bright', read: false } : null;

  // Nhiều tem thì tin tem sáng nhất. Tem khác tối hẳn là ánh sáng chưa đều.
  const { white, grey, black } = paper!;
  const verdict = (issue: LightIssue | null): StampLight => ({ issue, read: true, room: white < ROOM_WHITE });
  if ((white >= CLIPPED_WHITE && grey >= BRIGHT_GREY) || black >= WASHED_BLACK) return verdict('too_bright');
  middle.sort((a, b) => a - b);
  const stamp = Math.min(1.2, (white / WHITE) ** 2.2);
  // Ga trắng sáng ngang tem là bình thường. Sáng hơn hẳn ô trắng thì tem đang nằm trong bóng.
  const total = frame.length + cloth.length;
  const ranked = (values: number[], p: number) =>
    percentile(
      [...values].sort((a, b) => a - b),
      p,
    );
  const shaded = rings.some((ring) => {
    const kind = ring.cloth.length > ring.frame.length ? 'cloth' : 'frame';
    const same = kind === 'cloth' ? cloth : frame;
    return ring[kind].length > 0 && ranked(ring[kind], 0.5) < RING.dim * ranked(same, 0.75);
  });
  frame.push(...cloth.filter((v) => v / stamp > CLOTH.reflect));
  const compare = frame.length > total * MIN_REST;
  frame.sort((a, b) => a - b);
  const upper = percentile(frame, 0.75);
  if (
    compare &&
    white < CLIPPED_WHITE &&
    shaded &&
    (upper / stamp > SHADED_STAMP.p75 || percentile(frame, 0.9) / stamp > SHADED_STAMP.p90)
  )
    return verdict('uneven');
  if (white < RED_WHITE) return verdict('too_dark');
  if (white < AMBER_WHITE) return verdict('dark');
  const wound = percentile(middle, 0.75);
  if (compare && wound / stamp < SHADED_WOUND.toStamp && wound / upper < SHADED_WOUND.toFrame) return verdict('uneven');
  if (patches.some((p) => p.white < RED_WHITE)) return verdict('uneven');
  return verdict(null);
}
