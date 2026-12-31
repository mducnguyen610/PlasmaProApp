/** Bố cục màn chụp và chỗ đặt các lớp chỉ dẫn trên ảnh. Chỉ tính hình học, không quyết định điều kiện chụp. */
import type { CameraGuidance } from './cameraGuidance';

export type Box = { x: number; y: number; width: number; height: number };
export type Direction = NonNullable<CameraGuidance['move']>;

/** Ô trong dải 5 ảnh: cao gần bằng rộng khi đủ chỗ, không nhỏ hơn vùng chạm 44. */
export const CELL = { min: 44, max: 66 } as const;
const MIN_FRAME = 138;

/**
 * Chia phần cao giữa đầu màn và chân màn cho khung camera và dải ảnh. Khung luôn giữ tỷ lệ.
 * Thiếu chỗ thì thu ô ảnh trước, sau đó mới thu khung. spare là phần còn dư, chia đều trên dưới nút chụp.
 */
export function stageLayout({
  width,
  available,
  ratio,
  gap,
}: {
  width: number;
  available: number;
  ratio: number;
  gap: number;
}) {
  const full = width / ratio;
  const cell = Math.round(Math.max(CELL.min, Math.min(CELL.max, available - full - gap)));
  const height = Math.max(MIN_FRAME, Math.min(full, available - gap - cell));
  return {
    frame: { width: Math.floor(height * ratio), height: Math.floor(height) },
    cell,
    spare: Math.max(0, Math.floor(available - height - gap - cell)),
  };
}

export const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Hộp bao của tem hoặc vết (tọa độ 0..1) đổi sang điểm ảnh trên khung, chừa thêm lề. */
export function pointsBox(points: readonly (readonly number[])[], width: number, height: number, margin = 0): Box {
  const xs = points.map((p) => p[0] * width),
    ys = points.map((p) => p[1] * height);
  const x = Math.min(...xs) - margin,
    y = Math.min(...ys) - margin;
  return { x, y, width: Math.max(...xs) + margin - x, height: Math.max(...ys) + margin - y };
}

const EDGE = 20,
  DISC = 44,
  DISC_GAP = 8;

/** Cung chỉ hướng sát cạnh cần đưa máy tới, mũi tên ở phía trong. Trượt dọc cạnh để tránh tem. */
export function arcSpot(width: number, height: number, side: Direction, avoid: Box[]) {
  const upright = side === 'trái' || side === 'phải';
  const along = upright ? height : width,
    across = upright ? width : height;
  const length = Math.min(240, along * 0.36),
    bulge = length * 0.13;
  const near = side === 'trái' || side === 'lên';
  // Khoảng cách tính từ cạnh: đỉnh cung, hai đầu cung, tâm mũi tên.
  const at = (distance: number) => (near ? distance : across - distance);
  const depth = EDGE + DISC_GAP + DISC;
  const place = (middle: number) => {
    const from = middle - length / 2,
      inner = near ? EDGE / 2 : across - depth;
    const box: Box = upright
      ? { x: inner, y: from, width: depth - EDGE / 2, height: length }
      : { x: from, y: inner, width: length, height: depth - EDGE / 2 };
    const p = (distance: number, t: number) => (upright ? `${at(distance)} ${t}` : `${t} ${at(distance)}`);
    const disc = at(EDGE + DISC_GAP + DISC / 2);
    return {
      box,
      path: `M${p(EDGE + bulge, from)} Q${p(EDGE - bulge, middle)} ${p(EDGE + bulge, from + length)}`,
      arrow: { x: upright ? disc : middle, y: upright ? middle : disc, diameter: DISC },
    };
  };
  const end = length / 2 + EDGE;
  const spots = [along / 2, end, along - end].map(place);
  return spots.find(({ box }) => !avoid.some((b) => overlaps(b, box))) ?? spots[0];
}

export type Place = 'bottom' | 'top';
type Size = { width: number; height: number };
export const messageBox = (place: Place, frame: Size, message: Size, inset: number): Box => ({
  x: (frame.width - message.width) / 2,
  y: place === 'top' ? inset : frame.height - inset - message.height,
  ...message,
});

/** Chỗ đặt đĩa góc: góc trên trái, dưới nút đèn, rồi hai góc dưới. null khi chỗ nào cũng che thứ khác. */
export function dialSpot(frame: Size, side: number, inset: number, torch: number, message: Box, avoid: Box[]) {
  const right = frame.width - inset - side,
    low = frame.height - inset - side;
  const spots = [
    [inset, inset],
    [right, 2 * inset + torch],
    [inset, low],
    [right, low],
  ].map(([x, y]): Box => ({ x, y, width: side, height: side }));
  return spots.find((spot) => ![message, ...avoid].some((b) => overlaps(b, spot))) ?? null;
}
/**
 * Mép đặt thông báo trên ảnh. hard: tem và cung chỉ hướng, soft: vết.
 * Chỉ đổi mép khi mép kia ít che hơn, để thông báo không nhảy qua lại.
 */
export function messagePlace(
  current: Place,
  frame: { width: number; height: number },
  message: { width: number; height: number },
  inset: number,
  hard: Box[],
  soft: Box[],
): Place {
  const cost = (place: Place) => {
    const box = messageBox(place, frame, message, inset);
    return hard.filter((b) => overlaps(b, box)).length * 10 + soft.filter((b) => overlaps(b, box)).length;
  };
  const other = current === 'bottom' ? 'top' : 'bottom';
  if (cost(other) < cost(current)) return other;
  return current === 'top' && cost('bottom') === 0 ? 'bottom' : current;
}
