import { DeviceMotion } from 'expo-sensors';
import { Platform } from 'react-native';
import { createSteadyHand } from './steadyHand';
import { cameraRate, type Vec } from './viewAngle';

/** Theo dõi tốc độ xoay của máy. Không cần hỏi quyền ở cả hai hệ máy. Máy thiếu cảm biến thì không báo gì. */
export function observeRotation(onRate: (rate: Vec, at: number) => void): () => void {
  if (Platform.OS === 'web') return () => {};
  let cancelled = false;
  let subscription: { remove(): void } | undefined;
  // Tín hiệu đến dồn sau khi luồng JS bận, nên lấy giờ đo của cảm biến rồi quy về giờ của máy.
  let offset = Infinity;
  void DeviceMotion.isAvailableAsync()
    .then((available) => {
      if (cancelled || !available) return;
      DeviceMotion.setUpdateInterval(50);
      subscription = DeviceMotion.addListener(({ rotationRate }) => {
        const rate = rotationRate && cameraRate(rotationRate, Platform.OS);
        if (!rate || cancelled) return;
        const now = Date.now();
        const measured = rotationRate.timestamp * 1000;
        if (!Number.isFinite(measured)) return onRate(rate, now);
        offset = Math.min(offset, now - measured);
        onRate(rate, measured + offset);
      });
    })
    .catch(() => undefined);
  return () => {
    cancelled = true;
    subscription?.remove();
  };
}

/**
 * Chờ tay yên rồi mới chụp, vì cú chạm nút cũng làm máy rung. Quá hạn thì vẫn chụp.
 * Theo dõi tay ngay từ lúc bấm, song song với lấy nét, nhưng chỉ xong khi tay đang yên ở lúc lấy nét xong.
 */
export async function waitSteady(focusing: Promise<void>): Promise<void> {
  if (Platform.OS === 'web') return focusing;
  await new Promise<void>((resolve, reject) => {
    const hand = createSteadyHand(Date.now(), false);
    let stop = () => {};
    const timer = setInterval(() => {
      if (!hand.done(Date.now())) return;
      clearInterval(timer);
      stop();
      resolve();
    }, 30);
    stop = observeRotation((rate) => hand.rotate(rate, Date.now()));
    focusing.then(
      () => hand.ready(Date.now()),
      (error) => {
        clearInterval(timer);
        stop();
        reject(error);
      },
    );
  });
}
