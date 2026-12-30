import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { canReopen, openTimeout, REST_MS } from './cameraRevival';

/**
 * Tự mở lại camera khi camera im lặng. Dùng chung cho mọi màn có CameraView, chỉ gắn CameraView khi `shown`.
 * on: màn đang cần camera. waiting: camera đã gắn nhưng chưa báo sẵn sàng.
 */
export function useCameraRevival(
  on: boolean,
  waiting: boolean,
  handlers: { onReopen: () => void; onDead: () => void },
) {
  const failures = useRef(0);
  const [resting, setResting] = useState(false);
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  const shown = on && !resting;
  /** Đóng, nghỉ rồi mở lại theo yêu cầu, không tính là hỏng. */
  const rest = useCallback(() => setResting(true), []);
  /** Có hình hoặc người dùng chủ động mở lại: tính lại từ đầu. */
  const healthy = useCallback(() => {
    failures.current = 0;
  }, []);
  const revive = useCallback(() => {
    if (!canReopen(failures.current)) {
      latest.current.onDead();
      return;
    }
    failures.current++;
    setResting(true);
    latest.current.onReopen();
  }, []);
  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => setResting(false), REST_MS);
    return () => clearTimeout(timer);
  }, [resting]);
  // Camera gốc có thể không báo mở xong mà cũng không báo lỗi.
  useEffect(() => {
    if (!shown || !waiting) return;
    const timer = setTimeout(revive, openTimeout(failures.current));
    return () => clearTimeout(timer);
  }, [shown, waiting, revive]);
  return { shown, rest, healthy, revive };
}
