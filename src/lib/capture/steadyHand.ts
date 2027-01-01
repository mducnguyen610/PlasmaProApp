import type { Vec } from './viewAngle.ts';

/** rad/s. Chụp 1/30 giây cách 18 cm, xoay chậm hơn mức này thì ảnh nhòe chưa tới nửa khe tem 0,5 mm. */
const STEADY_RATE = 0.04;
/** Phải yên liên tục chừng này. */
const STEADY_MS = 150;
/** Máy không có cảm biến xoay thì không chờ lâu. */
const SILENT_MS = 400;
/** Tay run liên tục thì vẫn chụp, bước kiểm độ nét sẽ báo nếu ảnh mờ. */
const LIMIT_MS = 1200;

export function createSteadyHand(startedAt: number) {
  let heard = false;
  let since: number | null = null;
  return {
    rotate(rate: Vec, now: number) {
      heard = true;
      if (Math.hypot(...rate) > STEADY_RATE) since = null;
      else since ??= now;
    },
    done: (now: number) =>
      now - startedAt >= (heard ? LIMIT_MS : SILENT_MS) || (since !== null && now - since >= STEADY_MS),
  };
}
