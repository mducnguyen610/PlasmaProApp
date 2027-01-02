import type { Vec } from './viewAngle.ts';

/** rad/s. Chụp 1/30 giây cách 18 cm, xoay chậm hơn mức này thì ảnh nhòe chưa tới nửa khe tem 0,5 mm. */
const STEADY_RATE = 0.04;
/** Phải yên liên tục chừng này. */
const STEADY_MS = 150;
/** Máy không có cảm biến xoay thì không chờ lâu. */
const SILENT_MS = 400;
/** Tay run liên tục thì vẫn chụp, bước kiểm độ nét sẽ báo nếu ảnh mờ. */
const LIMIT_MS = 1200;
/** Lấy nét lâu hơn hạn trên thì vẫn cho tay thêm chừng này để yên lại. */
const AFTER_FOCUS_MS = 400;

export function createSteadyHand(startedAt: number, ready = true) {
  let heard = false;
  let readyAt = ready ? startedAt : null;
  let since: number | null = null;
  return {
    rotate(rate: Vec, now: number) {
      heard = true;
      if (Math.hypot(...rate) > STEADY_RATE) since = null;
      else since ??= now;
    },
    /** Lấy nét xong. Trước lúc này tay có yên cũng chưa chụp, vì còn có thể cử động lại. */
    ready(now: number) {
      readyAt ??= now;
    },
    done: (now: number) =>
      (readyAt !== null &&
        (heard
          ? now >= Math.max(startedAt + LIMIT_MS, ready ? 0 : readyAt + AFTER_FOCUS_MS)
          : now >= startedAt + SILENT_MS)) ||
      (readyAt !== null && since !== null && now - since >= STEADY_MS),
  };
}

/** rad/s. Ở 1/50 giây, xoay nhanh hơn mức này thì khe tem 0,5 mm nhòe mất. */
const FAST_RATE = 0.3;
const RATE_TTL_MS = 250;
/** rad/s. Tay cầm bình thường rung khoảng 2 đến 5 độ/giây trên Sony XQ-AS52. Lúc bấm chụp, createSteadyHand còn chờ yên hơn. */
const QUIET_RATE = 0.12;
const QUIET_MS = 300;
/** Một khung xem bận tới hơn một giây, khi đó tín hiệu cảm biến chưa tới. */
const QUIET_GAP_MS = 1500;

/** Máy đang xoay nhanh hay đứng yên, theo cảm biến. Không có tín hiệu thì cả hai đều false. */
export function createMotion() {
  let speed = 0;
  let at = -Infinity;
  let calmSince: number | null = null;
  // Theo giờ đo của cảm biến: luồng JS bận xử lý khung thì tín hiệu đến dồn, giờ nhận không nói lên máy đã yên bao lâu.
  let measuredAt = -Infinity;
  let quietSince: number | null = null;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    rotate(rate: Vec, now: number, measured = now) {
      const next = Math.hypot(...rate);
      // Lấy trung bình ngắn để một cú giật đơn lẻ không làm bỏ khung.
      speed = now - at < RATE_TTL_MS ? 0.6 * speed + 0.4 * next : next;
      at = now;
      if (speed >= FAST_RATE / 3) calmSince = null;
      else calmSince ??= now;
      if (speed >= QUIET_RATE || measured - measuredAt > QUIET_GAP_MS) quietSince = null;
      else quietSince ??= measured;
      measuredAt = measured;
      listeners.forEach((tell) => tell());
    },
    /** Tay đã đủ yên để tự chụp chưa. null: máy không có cảm biến, phải so hai khung hình. */
    quiet: (now: number): boolean | null =>
      now - measuredAt > QUIET_GAP_MS ? null : quietSince !== null && measuredAt - quietSince >= QUIET_MS,
    fast: (now: number) => now - at < RATE_TTL_MS && speed > FAST_RATE,
    /** Đã yên liên tục ít nhất ms. */
    calm: (now: number, ms: number) => now - at < RATE_TTL_MS && calmSince !== null && now - calmSince >= ms,
  };
}
export type Motion = ReturnType<typeof createMotion>;
