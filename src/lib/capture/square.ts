import type { ARIntrinsics } from './ar';

/** Tỷ lệ rộng trên cao của khung ngắm và ảnh lưu khi chụp toàn vết, bằng tỷ lệ cảm biến của điện thoại cầm dọc. */
export const WHOLE_RATIO = 3 / 4;
/** Chụp từng phần đối chiếu vùng chung trên khung vuông. */
export const SQUARE_RATIO = 1;

/** Vùng giữa ảnh theo tỷ lệ rộng trên cao. Ảnh lệch dưới 1,5 px giữ nguyên để không phải nén lại. */
export function centerCrop(width: number, height: number, ratio: number) {
  if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0)) throw new Error('Kích thước ảnh không hợp lệ.');
  if (Math.abs(width - height * ratio) < 1.5) return { originX: 0, originY: 0, width, height };
  const w = Math.min(width, Math.floor(height * ratio)),
    h = Math.min(height, Math.floor(width / ratio));
  return { originX: Math.floor((width - w) / 2), originY: Math.floor((height - h) / 2), width: w, height: h };
}

export function cropIntrinsics(k: ARIntrinsics, width: number, height: number, ratio: number) {
  const crop = centerCrop(width, height, ratio);
  const sx = width / k.width,
    sy = height / k.height;
  return {
    width: crop.width,
    height: crop.height,
    fx: k.fx * sx,
    fy: k.fy * sy,
    cx: k.cx * sx - crop.originX,
    cy: k.cy * sy - crop.originY,
  };
}

// Bộ dò chỉ xét phần khung hình người chụp nhìn thấy.
export function cropFrame<
  T extends { data: Uint8Array | Uint8ClampedArray; width: number; height: number; channels: number },
>(frame: T, ratio: number) {
  const { data, width, height, channels } = frame;
  const crop = centerCrop(width, height, ratio);
  if (crop.width === width && crop.height === height) return frame;
  const stride = crop.width * channels;
  const pixels = new Uint8Array(stride * crop.height);
  for (let row = 0; row < crop.height; row++) {
    const start = ((row + crop.originY) * width + crop.originX) * channels;
    pixels.set(data.subarray(start, start + stride), row * stride);
  }
  return { data: pixels, width: crop.width, height: crop.height, channels };
}
