/** edge: sát bờ vết; wound: vừa trọn vết; skin: lùi ra để thấy da quanh vết. */
export type PhotoReach = 'edge' | 'wound' | 'skin';
const SPARE: Record<PhotoReach, number> = { edge: 1.15, wound: 1.45, skin: 2.2 };

/**
 * Vị trí ảnh trong một khung nhỏ để vết nằm giữa và luôn thấy trọn. Không có đường viền thì hiện cả ảnh, không cắt.
 * outline: điểm 0..1 trên ảnh gốc. ratio: rộng chia cao của ảnh gốc.
 */
export function cropToWound(
  outline: readonly (readonly [number, number])[] | null | undefined,
  ratio: number,
  width: number,
  height: number,
  reach: PhotoReach,
): { left: number; top: number; width: number; height: number } {
  const whole = Math.min(width, height * ratio);
  let w = whole;
  let cx = 0.5;
  let cy = 0.5;
  if (outline && outline.length >= 3) {
    const xs = outline.map((p) => p[0]);
    const ys = outline.map((p) => p[1]);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys);
    cx = (x0 + x1) / 2;
    cy = (y0 + y1) / 2;
    const spare = SPARE[reach];
    // Bề rộng ảnh sao cho hộp bao vết, cộng phần chừa, vừa cả hai chiều của khung.
    w = Math.min(width / (Math.max(x1 - x0, 0.02) * spare), (height * ratio) / (Math.max(y1 - y0, 0.02) * spare));
    w = Math.min(Math.max(w, whole), whole * 6);
    // Phủ kín khung nếu vết vẫn thấy trọn, để không có dải đen hai bên.
    const cover = Math.max(width, height * ratio);
    if (cover * (x1 - x0) <= width && (cover / ratio) * (y1 - y0) <= height) w = Math.max(w, cover);
  }
  const h = w / ratio;
  // Ảnh lớn hơn khung thì không để hở mép; nhỏ hơn thì căn giữa.
  const place = (span: number, box: number, c: number) =>
    span <= box ? (box - span) / 2 : Math.min(0, Math.max(box - span, box / 2 - c * span));
  return { left: place(w, width, cx), top: place(h, height, cy), width: w, height: h };
}

/** Vùng giữa ảnh luôn giữ trong khung khi ảnh chưa có đường viền: lúc chụp, vết nằm giữa khung ngắm. */
const MIDDLE = [
  [0.25, 0.3],
  [0.75, 0.7],
] as const;

/**
 * Ảnh của bộ trải hết bề ngang thẻ, cắt bớt trên dưới. Đường viền, hoặc vùng giữa ảnh khi chưa có viền, cùng các tem
 * luôn thấy trọn: không vừa chiều cao thì thu ảnh lại.
 */
export function fillWidth(
  outline: readonly (readonly [number, number])[] | null | undefined,
  stamps: readonly (readonly (readonly [number, number])[])[] | undefined,
  ratio: number,
  width: number,
  height: number,
): { left: number; top: number; width: number; height: number } {
  const keep = [...(outline && outline.length >= 3 ? outline : MIDDLE), ...(stamps ?? []).flat()];
  const ys = keep.map((p) => Math.min(1, Math.max(0, p[1])));
  const y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const filled = width / ratio;
  // Phải thu ảnh thì chừa 8% mỗi phía để bờ vết không sát mép khung, nhưng không chừa ra ngoài ảnh.
  const h =
    (y1 - y0) * filled <= height ? filled : Math.max(height / Math.min(1, (y1 - y0) * 1.16), Math.min(height, filled));
  const w = h * ratio;
  const top = h <= height ? (height - h) / 2 : Math.min(0, Math.max(height - h, height / 2 - ((y0 + y1) / 2) * h));
  return { left: (width - w) / 2, top, width: w, height: h };
}
