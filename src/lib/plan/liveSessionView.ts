import type { SessionState } from '../device/spec.ts';
import type { SessionView } from './sessionDisplay.ts';

/**
 * Màn "Đang điều trị" của bệnh nhân (theo ảnh mẫu Plasma Pro): vòng đếm ngược, dòng trạng thái và cung tiến độ.
 * Hàm thuần, chỉ đọc dữ liệu đã nhận từ máy (bản tin STA) và thông số đợt; không gửi lệnh, không đổi ngưỡng.
 * - Bố cục này chỉ dùng khi bản tin cuối của máy là "running" (kể cả khi bản tin đã cũ hoặc mất kết nối giữa phiên).
 *   Máy báo kết thúc (done, stopped, error) thì màn trở về bố cục kết quả hiện có.
 * - Thứ tự ưu tiên của dòng trạng thái: mất kết nối, chưa nhận trạng thái, đang yêu cầu dừng, đang điều trị.
 *   Đồng hồ về 00:00 không đổi trạng thái: chỉ bản tin kết thúc của máy mới đổi.
 * - Bản tin cũ hoặc mất kết nối: không đếm ngược theo số cũ (P0 DV-01), đồng hồ hiện "--:--".
 */
export type LiveTone = 'running' | 'stopping' | 'stopWait' | 'stale' | 'lost';

export interface LiveSessionInput {
  state: SessionState | null;
  view: SessionView;
  remainingSec: number | null;
  /** Thời lượng của phiên (thông số đợt đã nạp); null thì lấy số giây còn lại lớn nhất đã thấy. */
  totalSec: number | null;
  /** Số giây đã chờ xác nhận dừng; null khi chưa bấm Dừng hoặc máy đã xác nhận. */
  stopWaitSec: number | null;
  /** Ngưỡng coi là chưa nhận xác nhận dừng (giây), cùng ngưỡng bản tin cũ của màn theo dõi. */
  stopWarnAfterSec: number;
  /** Số giây kể từ bản tin cuối. */
  ageSec: number | null;
}

export interface LiveSessionOut {
  /** Dùng bố cục "Đang điều trị". */
  show: boolean;
  tone: LiveTone;
  /** Dòng trạng thái dưới vòng tròn. */
  status: string;
  /** Chữ nhỏ trong vòng, trên đồng hồ. */
  caption: string;
  /** Đồng hồ phút:giây ("02:18"), "--:--" khi không rõ. */
  clock: string;
  /** Phần đã trôi của phiên (0..1); null khi không rõ. */
  progress: number | null;
  /** Đang chờ máy xác nhận dừng: khóa nút Dừng để không gửi lặp. */
  stopLocked: boolean;
}

export function mmss(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec < 0) return '--:--';
  const s = Math.round(sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function liveSessionView(x: LiveSessionInput): LiveSessionOut {
  const show = x.state === 'running';
  const unknown = x.view === 'stale' || x.view === 'lost';
  const stopLocked = x.stopWaitSec !== null;
  const tone: LiveTone =
    x.view === 'lost'
      ? 'lost'
      : x.view === 'stale'
        ? 'stale'
        : stopLocked
          ? x.stopWaitSec! > x.stopWarnAfterSec
            ? 'stopWait'
            : 'stopping'
          : 'running';
  const status = {
    lost: 'Mất kết nối với máy',
    stale: `Chưa nhận được tin từ máy${x.ageSec != null ? ` ${x.ageSec} giây` : ''}`,
    stopping: 'Đang yêu cầu dừng',
    stopWait: 'Máy chưa báo đã dừng',
    running: 'Đang điều trị',
  }[tone];
  const total = x.totalSec && x.totalSec > 0 ? x.totalSec : null;
  const progress =
    unknown || x.remainingSec == null || !total ? null : Math.min(1, Math.max(0, 1 - x.remainingSec / total));
  return {
    show,
    tone,
    status,
    caption: unknown ? 'Không rõ thời gian còn lại' : 'Còn lại',
    clock: unknown ? '--:--' : mmss(x.remainingSec),
    progress,
    stopLocked,
  };
}

/** Cỡ khung vòng tròn (gồm quầng sáng): tối thiểu, tối đa. */
export const ORB_MIN = 140;
export const ORB_MAX = 380;

/** Chặn cỡ khung vòng tròn theo phần chiều cao còn trống và bề rộng cửa sổ. */
export function clampOrb(availableHeight: number, windowWidth: number): number {
  return Math.round(Math.max(ORB_MIN, Math.min(ORB_MAX, availableHeight, windowWidth - 16)));
}

/**
 * Ước lượng cỡ vòng tròn trước khi đo được bố cục thật: phần còn lại sau đầu màn, trạng thái, thẻ thông số và chân màn có nút Dừng.
 * Màn thấp thì vòng nhỏ lại (tối thiểu ORB_MIN) để nút Dừng luôn thấy mà không cần cuộn.
 */
export function orbSize(windowHeight: number, windowWidth: number, extraBody = 0): number {
  const reserved =
    76 /* đầu màn */ +
    56 /* trạng thái */ +
    104 /* thẻ thông số */ +
    104 /* chân màn */ +
    72 /* khoảng cách */ +
    extraBody;
  return clampOrb(windowHeight - reserved, windowWidth);
}
