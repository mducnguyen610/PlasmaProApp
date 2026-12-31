/** Phát hiện camera không phản hồi. Camera gốc có thể im lặng: không mở xong, không trả ảnh và cũng không báo lỗi. */

/** Lần đầu chờ ngắn. Lần mở lại chờ lâu hơn cho máy chậm. */
export const OPEN_TIMEOUT_MS = [5000, 8000] as const;
/** Một khung xem không về sau chừng này thì coi như camera đã dừng. */
export const FRAME_TIMEOUT_MS = 8000;
/** Ảnh thật nặng hơn khung xem, máy cũ cần nhiều thời gian hơn. */
export const SHOT_TIMEOUT_MS = 15000;
/** Nghỉ giữa lúc đóng và mở: đóng khung cũ sẽ tắt mọi camera đang chạy, kể cả camera vừa mở. */
export const REST_MS = 400;

export const openTimeout = (failures: number) => OPEN_TIMEOUT_MS[Math.min(failures, OPEN_TIMEOUT_MS.length - 1)];
/** Tự mở lại một lần. Vẫn hỏng thì báo để người dùng xử lý. */
export const canReopen = (failures: number) => failures < 1;

export type ShotResult<T> = { kind: 'done'; value: T } | { kind: 'timeout' } | { kind: 'interrupted' };

/** Chờ ảnh có thời hạn và ngắt được. Ảnh về sau khi đã thôi chờ được chuyển cho late để xóa. */
export function awaitShot<T>(
  task: Promise<T>,
  ms: number,
  onInterrupt: (interrupt: () => void) => void,
  late: (value: T) => void,
): Promise<ShotResult<T>> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (act: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      act();
    };
    const timer = setTimeout(() => finish(() => resolve({ kind: 'timeout' })), ms);
    onInterrupt(() => finish(() => resolve({ kind: 'interrupted' })));
    task.then(
      (value) => (settled ? late(value) : finish(() => resolve({ kind: 'done', value }))),
      (error) => finish(() => reject(error)),
    );
  });
}
