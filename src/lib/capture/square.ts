import type { ARIntrinsics } from './ar';

export function squareCrop(width: number, height: number) {
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error('Kích thước ảnh không hợp lệ.');
  const side = Math.min(width, height);
  return { originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side };
}

export function squareIntrinsics(k: ARIntrinsics, width: number, height: number) {
  const crop = squareCrop(width, height);
  const sx = width / k.width, sy = height / k.height;
  return { width: crop.width, height: crop.height, fx: k.fx * sx, fy: k.fy * sy,
    cx: k.cx * sx - crop.originX, cy: k.cy * sy - crop.originY };
}

// Bộ dò chỉ xét phần khung hình người chụp nhìn thấy.
export function squareFrame(frame: { data: Uint8Array; width: number; height: number; channels: number }) {
  const { data, width, height, channels } = frame;
  const crop = squareCrop(width, height);
  if (width === height) return frame;
  const stride = crop.width * channels;
  const pixels = new Uint8Array(stride * crop.height);
  for (let row = 0; row < crop.height; row++) {
    const start = ((row + crop.originY) * width + crop.originX) * channels;
    pixels.set(data.subarray(start, start + stride), row * stride);
  }
  return { data: pixels, width: crop.width, height: crop.height, channels };
}
