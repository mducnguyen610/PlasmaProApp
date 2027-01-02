import type { Point } from '../images/photoMarks';

/**
 * Phép tính chung cho mọi màn phóng ảnh. zoom: mức phóng. center: điểm ảnh (0..1) đang nằm giữa khung.
 * Ảnh và khung cùng tỷ lệ nên mọi vị trí tính theo phần của khung, không phụ thuộc cỡ màn hình.
 */
export interface ZoomView {
  zoom: number;
  center: Point;
}

export const ZOOM_MAX = 4;
export const FIT: ZoomView = { zoom: 1, center: [0.5, 0.5] };

/** edge: tâm khung được ra tới mép ảnh, dùng khi phải đưa tem sát mép vào giữa khung chọn. */
export interface ZoomLimit {
  max?: number;
  edge?: boolean;
}

const between = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

export function clampView({ zoom, center }: ZoomView, { max = ZOOM_MAX, edge }: ZoomLimit = {}): ZoomView {
  const z = between(zoom, 1, max);
  const gap = edge ? 0 : 0.5 / z;
  return { zoom: z, center: center.map((v) => between(v, gap, 1 - gap)) as Point };
}

/** Phần ảnh đang thấy trong khung, tính theo 0..1 của ảnh. */
export const visiblePart = ({ zoom, center }: ZoomView) => ({
  left: center[0] - 0.5 / zoom,
  top: center[1] - 0.5 / zoom,
  side: 1 / zoom,
});

/** Điểm ảnh nằm dưới một vị trí của khung (0..1 theo khung). */
export const pointUnder = ({ zoom, center }: ZoomView, at: Point): Point =>
  at.map((v, i) => center[i] + (v - 0.5) / zoom) as Point;

/** Đặt mức phóng sao cho điểm ảnh `point` nằm đúng dưới vị trí `at` của khung. */
export const placeUnder = (point: Point, at: Point, zoom: number, limit: ZoomLimit = {}): ZoomView => {
  const z = between(zoom, 1, limit.max ?? ZOOM_MAX);
  return clampView({ zoom: z, center: point.map((v, i) => v - (at[i] - 0.5) / z) as Point }, limit);
};

/** Mức kế tiếp của nút phóng: 1×, 2×, 4× rồi về 1×. Mức lẻ sau khi chụm hai ngón thì lên nấc gần nhất phía trên. */
export const nextZoom = (zoom: number): 1 | 2 | 4 => (zoom < 1.95 ? 2 : zoom < 3.9 ? 4 : 1);

export const zoomText = (zoom: number) => `${String(Math.round(zoom * 10) / 10).replace('.', ',')}×`;

/** Nút phóng cao 48, rộng tối đa 64, cách mép 8; chừa thêm 4 để không sát tem. */
const BUTTON = { w: 76, h: 60 },
  EDGE = 8;

/**
 * Góc đặt nút phóng để không che các tem ở mức 1×. Ưu tiên dưới phải như mọi màn, rồi dưới trái, trên phải, trên trái.
 * Góc nào cũng có tem thì giữ dưới phải.
 */
export function freeCorner(
  { width, height }: { width: number; height: number },
  quads: readonly (readonly Point[])[] = [],
): { left?: number; top?: number } {
  const covers = (onLeft: boolean, onTop: boolean) =>
    quads.some((q) => {
      const xs = q.map((p) => p[0] * width),
        ys = q.map((p) => p[1] * height);
      return (
        (onLeft ? Math.min(...xs) < BUTTON.w : Math.max(...xs) > width - BUTTON.w) &&
        (onTop ? Math.min(...ys) < BUTTON.h : Math.max(...ys) > height - BUTTON.h)
      );
    });
  const corners = [
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ] as const;
  const [onLeft, onTop] = corners.find(([l, t]) => !covers(l, t)) ?? corners[0];
  return { ...(onLeft ? { left: EDGE } : {}), ...(onTop ? { top: EDGE } : {}) };
}
