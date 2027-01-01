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

/** rad/s. Ở 1/50 giây, xoay nhanh hơn mức này thì khe tem 0,5 mm nhòe mất. */
const FAST_RATE = 0.3;
const RATE_TTL_MS = 250;

/** Máy đang xoay nhanh hay đứng yên, theo cảm biến. Không có tín hiệu thì cả hai đều false. */
export function createMotion() {
  let speed = 0;
  let at = -Infinity;
  let calmSince: number | null = null;
  return {
    rotate(rate: Vec, now: number) {
      const next = Math.hypot(...rate);
      // Lấy trung bình ngắn để một cú giật đơn lẻ không làm bỏ khung.
      speed = now - at < RATE_TTL_MS ? 0.6 * speed + 0.4 * next : next;
      at = now;
      if (speed >= FAST_RATE / 3) calmSince = null;
      else calmSince ??= now;
    },
    fast: (now: number) => now - at < RATE_TTL_MS && speed > FAST_RATE,
    /** Đã yên liên tục ít nhất ms. */
    calm: (now: number, ms: number) => now - at < RATE_TTL_MS && calmSince !== null && now - calmSince >= ms,
  };
}
export type Motion = ReturnType<typeof createMotion>;
