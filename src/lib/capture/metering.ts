import type { LightIssue } from './readiness';

type Point = { x: number; y: number };
export type Metering = Point & { at: number; focus: boolean };

// Tọa độ trong khung xem. Không kẹp tâm nằm ngoài ảnh vào mép khung.
/**
 * Camera tự lấy nét liên tục. focus: chỉ khi người dùng chạm vào khung hoặc tem mờ kéo dài, vì mỗi lệnh lấy nét tắt
 * lấy nét liên tục trong vài giây. Các lần khác chỉ đo sáng, và lệnh đo sáng cũng trả camera về lấy nét liên tục.
 */
export function nextMetering(point: Point | null, last: Metering | null, at: number, focus = false): Metering | null {
  const target = point && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1 ? point : { x: 0.5, y: 0.5 };
  if (last) {
    const elapsed = at - last.at;
    if (elapsed < 700) return null;
    const moved = !last.focus && Math.hypot(target.x - last.x, target.y - last.y) >= 0.1;
    // Làm mới AE trước khi CameraX tự hủy.
    if (!focus && !moved && elapsed < 3000) return null;
  }
  return { ...target, at, focus };
}

/** Dịch vụ camera Sony không trả ảnh khi lệnh chụp tới trong 0,1 giây sau lệnh lấy nét, rồi sập ở lần gắn lại camera. */
const FOCUS_SETTLE_MS = 600;
/** Còn phải chờ bao lâu mới được chụp. Lệnh chỉ đo sáng không cần chờ. */
export const focusWait = (focusedAt: number, now: number) =>
  Math.max(0, Math.min(FOCUS_SETTLE_MS, focusedAt + FOCUS_SETTLE_MS - now));

export async function bounded<T>(task: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Bù sáng của camera, tính bằng EV. Chỉ giảm khi tem cho thấy ảnh quá sáng, không bao giờ tăng quá mức tự động. */
export type Bias = { ev: number; at: number };
export const NO_BIAS: Bias = { ev: 0, at: -Infinity };
const BIAS_STEP = 0.7;
const BIAS_MIN = -2.8;
/** Camera cần vài khung để đổi độ sáng. Khung chụp sớm hơn mức này còn theo độ sáng cũ. */
const BIAS_SETTLE_MS = 600;

/** room: tem còn tối nên trả dần độ sáng đã giảm, nếu không một khung lóa sẽ làm ảnh tối tới hết buổi chụp. takenAt: lúc chụp khung vừa đọc. issue: kết luận ánh sáng của khung đó. null: giữ nguyên mức đang dùng. */
export function nextBias(
  issue: LightIssue | null,
  last: Bias,
  takenAt: number,
  now: number,
  room = false,
): Bias | null {
  if (takenAt - last.at < BIAS_SETTLE_MS) return null;
  const raise = issue === 'dark' || issue === 'too_dark' || room;
  const step = issue === 'too_bright' ? -BIAS_STEP : raise ? BIAS_STEP : 0;
  const ev = Math.min(0, Math.max(BIAS_MIN, Math.round((last.ev + step) * 10) / 10));
  return ev === last.ev ? null : { ev, at: now };
}
