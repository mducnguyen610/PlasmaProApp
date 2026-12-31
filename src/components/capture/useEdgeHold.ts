import { requireOptionalNativeModule } from 'expo';
import { useEffect, type RefObject } from 'react';
import { Platform, type HostInstance } from 'react-native';

/** Android chỉ nhường tối đa 200 dp ở mỗi mép màn. */
const BAND = 200;
const native =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<{ holdEdges: (top: number, bottom: number) => Promise<void> }>('PlasmaGesture')
    : null;

/**
 * Android, điều hướng cử chỉ: vuốt vào từ mép trái hoặc phải là quay lại. Khi đang vẽ hoặc kéo ảnh phóng to, xin hệ thống
 * nhường dải giữa ảnh ở hai mép. Ngoài dải đó vẫn quay lại được, và màn hỏi trước khi bỏ phần đang làm.
 */
export function useEdgeHold(frame: RefObject<HostInstance | null>, active: boolean, height: number) {
  useEffect(() => {
    const box = active && height > 0 ? frame.current?.getBoundingClientRect() : null;
    if (!native || !box) return;
    const middle = box.y + box.height / 2,
      half = Math.min(BAND, box.height) / 2;
    native.holdEdges(middle - half, middle + half).catch(() => undefined);
    return () => {
      native.holdEdges(0, 0).catch(() => undefined);
    };
  }, [frame, active, height]);
}
