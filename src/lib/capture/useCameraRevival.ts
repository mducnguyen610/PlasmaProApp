import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cameraGate, CLOSE_WAIT_MS, OPEN_WAIT_MS } from './cameraGate';
import { canReopen, openTimeout, REST_MS } from './cameraRevival';

/**
 * Đóng, mở và tự mở lại camera. Dùng chung cho mọi màn có CameraView.
 * on: màn đang cần camera. waiting: camera đã gắn nhưng chưa báo sẵn sàng.
 * mounted: có gắn CameraView không. shown: đã gắn và màn đang dùng tới; false trong lúc chờ ảnh dở để đóng.
 */
export function useCameraRevival(
  on: boolean,
  waiting: boolean,
  handlers: { onReopen: () => void; onDead: () => void },
) {
  const failures = useRef(0);
  const [resting, setResting] = useState(false);
  const [mounted, setMounted] = useState(false);
  // Đã bắt đầu đóng thì phải đóng hẳn, kể cả khi màn cần lại camera ngay: camera chỉ báo sẵn sàng một lần cho mỗi lần gắn.
  const [closing, setClosing] = useState(false);
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  const want = on && !resting;
  if (mounted && !want && !closing) setClosing(true);
  const shown = want && mounted && !closing;
  useEffect(() => {
    if (!closing) return;
    let alive = true;
    cameraGate.hold();
    void cameraGate.idle(CLOSE_WAIT_MS).then(() => {
      if (!alive) return;
      setMounted(false);
      setClosing(false);
    });
    return () => {
      alive = false;
    };
  }, [closing]);
  useEffect(() => {
    if (!want || mounted) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void cameraGate.idle(OPEN_WAIT_MS).then(() => {
      if (!alive) return;
      timer = setTimeout(() => setMounted(true), cameraGate.restLeft(REST_MS));
    });
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [want, mounted]);
  useLayoutEffect(() => {
    if (!mounted) return;
    cameraGate.opened();
    return () => cameraGate.closed();
  }, [mounted]);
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
  return { mounted, shown, rest, healthy, revive };
}
