import type { LightIssue } from './readiness';

type Point = { x: number; y: number };
export type Metering = Point & { at: number };

/**
 * Lệnh lấy nét và đo sáng theo điểm, chỉ khi người dùng chạm vào khung hoặc tem mờ kéo dài. Tọa độ trong khung xem.
 * Không tự đo sáng theo vết: lệnh tự hết hạn sau 4 giây rồi camera đo lại cả khung, nên độ sáng nhảy qua lại và khung xem nháy.
 * Lúc không có lệnh, camera tự lấy nét và đo sáng liên tục, giống iPhone.
 */
export function nextMetering(point: Point | null, last: Metering | null, at: number): Metering | null {
  if (!point || !(point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1)) return null;
  return last && at - last.at < 700 ? null : { ...point, at };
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

/**
 * Bù sáng của camera, tính bằng EV. Chỉ giảm khi tem cho thấy ảnh quá sáng, không bao giờ tăng quá mức tự động.
 * want, run: hướng muốn đổi và số khung liền cùng hướng. raised: mức hiện tại là do vừa tăng lại.
 * wait: phải chờ bao lâu mới được tăng lại.
 */
export type Bias = { ev: number; at: number; want: number; run: number; raised: boolean; wait: number };
const BIAS_STEP = 0.7;
const BIAS_MIN = -2.8;
/** Camera cần vài khung để đổi độ sáng. Khung chụp sớm hơn mức này còn theo độ sáng cũ. */
const BIAS_SETTLE_MS = 600;
/** Một khung lóa lẻ không đổi độ sáng. */
const BIAS_RUN = 2;
const RAISE_MS = 4000;
/** Vừa tăng lại đã quá sáng thì chờ lâu, để khung xem không sáng tối qua lại. */
const BOUNCED_MS = 30000;
export const NO_BIAS: Bias = { ev: 0, at: -Infinity, want: 0, run: 0, raised: false, wait: RAISE_MS };

/**
 * takenAt: lúc chụp khung vừa đọc. issue: kết luận ánh sáng của khung đó.
 * room: tem còn tối nên trả dần độ sáng đã giảm, nếu không một lần lóa sẽ làm ảnh tối tới hết buổi chụp.
 */
export function nextBias(issue: LightIssue | null, last: Bias, takenAt: number, now: number, room = false): Bias {
  if (takenAt - last.at < BIAS_SETTLE_MS) return last;
  const want = issue === 'too_bright' ? -1 : issue === 'dark' || issue === 'too_dark' || room ? 1 : 0;
  const run = want && want === last.want ? last.run + 1 : 1;
  const ev = Math.min(0, Math.max(BIAS_MIN, Math.round((last.ev + want * BIAS_STEP) * 10) / 10));
  if (ev === last.ev || run < BIAS_RUN || (want > 0 && now - last.at < last.wait)) return { ...last, want, run };
  const wait = want > 0 ? last.wait : last.raised ? BOUNCED_MS : RAISE_MS;
  return { ev, at: now, want: 0, run: 0, raised: want > 0, wait };
}
