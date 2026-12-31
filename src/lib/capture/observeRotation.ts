import { DeviceMotion } from 'expo-sensors';
import { Platform } from 'react-native';
import { cameraRate, type Vec } from './viewAngle';

/** Theo dõi tốc độ xoay của máy. Không cần hỏi quyền ở cả hai hệ máy. Máy thiếu cảm biến thì không báo gì. */
export function observeRotation(onRate: (rate: Vec, at: number) => void): () => void {
  if (Platform.OS === 'web') return () => {};
  let cancelled = false;
  let subscription: { remove(): void } | undefined;
  void DeviceMotion.isAvailableAsync()
    .then((available) => {
      if (cancelled || !available) return;
      DeviceMotion.setUpdateInterval(50);
      subscription = DeviceMotion.addListener(({ rotationRate }) => {
        const rate = rotationRate && cameraRate(rotationRate, Platform.OS);
        if (rate && !cancelled) onRate(rate, Date.now());
      });
    })
    .catch(() => undefined);
  return () => {
    cancelled = true;
    subscription?.remove();
  };
}
