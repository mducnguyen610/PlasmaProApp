import type { Point } from '../images/photoMarks';

/** Ngón tay xê dịch trong khoảng này vẫn là chạm, không phải nét vẽ. */
export const TAP_SLOP = 8;
/** Đặt tay cách điểm cuối của nét dở trong khoảng này thì vẽ tiếp nét đó. */
export const RESUME_REACH = 36;

type Size = { w: number; h: number };
type Id = string | number | undefined;
interface TouchAt {
  identifier?: Id;
  locationX: number;
  locationY: number;
}

const apart = (a: Point, b: Point, { w, h }: Size) => Math.hypot((a[0] - b[0]) * w, (a[1] - b[1]) * h);

/** Nét đã thành hình. Từ lúc này ngón thứ hai hoặc lòng bàn tay chạm thêm không được đổi sang phóng ảnh. */
export const isDrawn = (line: Point[], size: Size) => line.some((p) => apart(p, line[0], size) > TAP_SLOP);

/** Vị trí của đúng ngón đang vẽ. null khi sự kiện chỉ thuộc ngón khác. */
export function drawingTouch<T extends TouchAt>(event: T & { touches?: readonly TouchAt[] }, id: Id): TouchAt | null {
  const same = (t: TouchAt) => id === undefined || t.identifier === undefined || String(t.identifier) === String(id);
  return event.touches?.find(same) ?? (same(event) ? event : null);
}

/** Chạm gần điểm cuối của nét dở thì vẽ tiếp, chạm chỗ khác thì vẽ lại từ đầu. */
export const continues = (line: Point[], p: Point, size: Size) =>
  isDrawn(line, size) && apart(line[line.length - 1], p, size) <= RESUME_REACH;
