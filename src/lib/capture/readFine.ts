import type { Point } from '../images/photoMarks';
import { findStamps, inspectCharts, type Crop } from './colorGrid.ts';
import { LIVE_STAMP_SIDE } from './markerQuality.ts';
import type { Quad } from '../measure/stampCalibration.ts';
import { fitSamples, type Raster } from './stampColor.ts';

/** Cạnh dài khi đọc cả ảnh. */
export const WHOLE_SIDE = 800;
/** Chỉ dùng khi lượt đầu không thấy tem nào. Gần mức lớn nhất mà bộ tìm tem nhận (1024 × 1024 điểm ảnh). */
const RETRY_SIDE = 1180;
/** Vùng quanh một tem. Tem chiếm gần nửa cạnh, khe 0,5 mm rộng khoảng 7 điểm ảnh. */
const DETAIL_SIDE = 480;
/** Cạnh vùng cắt so với cạnh dài nhất của hộp bao tem. Chừa chỗ cho góc thô bị lệch. */
const ROOM = 1.9;

const centre = (q: Quad): Point => [q.reduce((s, p) => s + p[0], 0) / 4, q.reduce((s, p) => s + p[1], 0) / 4];

/** Vùng vuông quanh tem, tính bằng điểm ảnh của ảnh w × h. */
export function stampRegion(quad: Quad, w: number, h: number): Crop {
  const xs = quad.map((p) => p[0] * w),
    ys = quad.map((p) => p[1] * h);
  const [x, y] = centre(quad);
  const half = (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * ROOM) / 2;
  const originX = Math.max(0, Math.floor(x * w - half)),
    originY = Math.max(0, Math.floor(y * h - half));
  return {
    originX,
    originY,
    width: Math.min(w, Math.ceil(x * w + half)) - originX,
    height: Math.min(h, Math.ceil(y * h + half)) - originY,
  };
}

type Charts = ReturnType<typeof inspectCharts>;

/** Hai kết quả chỉ vào cùng một tem. */
function same(a: Quad, b: Quad, w: number, h: number) {
  const [p, q] = [centre(a), centre(b)];
  return (
    Math.hypot((p[0] - q[0]) * w, (p[1] - q[1]) * h) < Math.hypot((b[0][0] - b[2][0]) * w, (b[0][1] - b[2][1]) * h) / 3
  );
}

/**
 * Chụp cách 15-20 cm thì trên bản thu nhỏ 800 điểm ảnh tem chỉ còn 50-60 điểm, khe đen chưa tới 2 điểm: ảnh nét vẫn bị
 * loại vì không thấy khe. Nên chỉ tìm chỗ có tem trên bản thu nhỏ, rồi cắt vùng đó từ ảnh gốc để đọc và chấm độ nét.
 */
export async function readFine(
  open: (longest: number, region?: Crop) => Promise<Raster>,
  w: number,
  h: number,
): Promise<Charts & { whole: Raster }> {
  const whole = await open(WHOLE_SIDE);
  let source = whole;
  const find = () => findStamps(source, LIVE_STAMP_SIDE, true).corners;
  let places = find();
  if (!places.length && Math.max(w, h) > WHOLE_SIDE) {
    source = await open(Math.min(RETRY_SIDE, Math.floor(Math.sqrt((1024 * 1024 * Math.max(w, h)) / Math.min(w, h)))));
    places = find();
  }
  const readings: Charts['readings'] = [],
    evidence: Charts['evidence'] = [];
  const keep = (from: Charts, place: Quad) =>
    from.readings.some((r, i) => {
      if (!same(r.corners, place, w, h) || readings.some((old) => same(old.corners, r.corners, w, h))) return false;
      readings.push({ ...r, method: 'automatic' });
      evidence.push(from.evidence[i]);
      return true;
    });
  let missed = false;
  for (const place of places) {
    const region = stampRegion(place, w, h);
    const close = await open(DETAIL_SIDE, region)
      .then((raster) => inspectCharts(raster, w, h, region))
      .catch(() => null);
    if (!close || !keep(close, place)) missed = true;
  }
  // Đọc trên bản thu nhỏ tốn nửa giây trên máy thật nên chỉ làm khi vùng cắt không đọc được.
  if (missed) {
    const coarse = inspectCharts(source, w, h);
    for (const place of coarse.stamps) keep(coarse, place);
  }
  return { readings, evidence, stamps: readings.map((r) => r.corners), color: fitSamples(readings), whole };
}
