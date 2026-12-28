// Chạm vào vết trên khung xem, giống chạm lấy nét của camera điện thoại: giữ điểm chạm, tìm viền quanh điểm đó và bám theo vết.
import type { Point } from '../images/imageLabel';
import { pointInPolygon } from './captureSteps.ts';
import type { Quad } from '../measure/stampCalibration';
import { polygonArea } from '../measure/tissueRegions.ts';
import { findContour, type SeedChoice } from './seedContour.ts';
import type { WoundDetection } from './woundDetect';

export interface Aim {
  /** Điểm chạm, sau đó đi theo tâm vết. Tọa độ 0..1 của khung xem vuông. */
  point: Point;
  since: number;
  /** Lần gần nhất tìm được viền. null khi chưa tìm được lần nào. */
  seen: number | null;
  misses: number;
  choice: SeedChoice | null;
  area: number;
  center: Point;
}

/** Chưa ra viền lần nào thì báo sau 1,5 giây; đã bám được thì chờ 2 giây rồi trả lại cho dò tự động. */
const MISS_MS = 1500,
  LOST_MS = 2000,
  MIN_TRIES = 3;

export const startAim = (point: Point, now: number): Aim => ({
  point,
  since: now,
  seen: null,
  misses: 0,
  choice: null,
  area: 0,
  center: point,
});

export const onStamp = (point: Point, stamps: Quad[]) => stamps.some((q) => pointInPolygon(point, q));

export function followAim(
  aim: Aim,
  frame: { data: ArrayLike<number>; width: number; height: number; channels: number },
  stamps: Quad[],
  now: number,
): { aim: Aim | null; detection: WoundDetection | null } {
  const { width, height } = frame;
  const data = rgba(frame);
  let hit = null;
  if (!onStamp(aim.point, stamps)) {
    if (aim.choice) {
      hit = findContour(data, width, height, aim.point, aim.choice);
      const ratio = hit ? polygonArea(hit.poly) / aim.area : 0;
      if (ratio < 0.5 || ratio > 2) hit = null;
    }
    hit ??= findContour(data, width, height, aim.point);
  }
  if (!hit) {
    const misses = aim.misses + 1;
    const lost = misses >= MIN_TRIES && now - (aim.seen ?? aim.since) >= (aim.seen === null ? MISS_MS : LOST_MS);
    return { aim: lost ? null : { ...aim, misses }, detection: null };
  }
  const { poly, reach, cut } = hit;
  const detection = measure(data, width, height, poly);
  const c: Point = [detection.center!.x, detection.center!.y];
  const moved: Point = [aim.point[0] + c[0] - aim.center[0], aim.point[1] + c[1] - aim.center[1]];
  // Vết hình lưỡi liềm có tâm nằm ngoài vết: khi đó dời điểm cũ theo độ dịch của tâm.
  const point = pointInPolygon(c, poly) ? c : aim.seen !== null && pointInPolygon(moved, poly) ? moved : aim.point;
  return {
    aim: { ...aim, point, seen: now, misses: 0, choice: { reach, cut }, area: polygonArea(poly), center: c },
    detection,
  };
}

function rgba({
  data,
  width,
  height,
  channels,
}: {
  data: ArrayLike<number>;
  width: number;
  height: number;
  channels: number;
}) {
  if (channels === 4) return data;
  const out = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) out[i * 4 + c] = data[i * channels + c];
  return out;
}

/** Cùng dạng kết quả với bộ dò tự động để kiểm tra sáng, chói trong vùng vết dùng chung một cách. */
function measure(data: ArrayLike<number>, width: number, height: number, poly: Point[]): WoundDetection {
  const xs = poly.map((p) => p[0]),
    ys = poly.map((p) => p[1]);
  const x0 = Math.min(...xs),
    y0 = Math.min(...ys),
    x1 = Math.max(...xs),
    y1 = Math.max(...ys);
  let count = 0,
    light = 0,
    clipped = 0;
  for (let y = Math.floor(y0 * height); y < y1 * height; y++)
    for (let x = Math.floor(x0 * width); x < x1 * width; x++) {
      if (!pointInPolygon([(x + 0.5) / width, (y + 0.5) / height], poly)) continue;
      const i = (y * width + x) * 4,
        luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      count++;
      light += luma;
      if (luma >= 249.5) clipped++;
    }
  return {
    found: true,
    hull: poly,
    box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
    center: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 },
    areaFraction: polygonArea(poly),
    contrast: 0,
    meanLuma: count ? light / count : null,
    clippedFraction: count ? clipped / count : 0,
    width,
    height,
  };
}
