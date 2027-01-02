import { Platform, Vibration } from 'react-native';

// Rung báo lúc chụp, để bác sĩ nhìn vết thay vì nhìn chữ. Lựa chọn bật tắt lưu ở capturePulse trong store.
/** ms. Ngắn để không làm rung khung ngắm và cảm biến xoay. */
const READY = 25;
const TAKEN = [0, 35, 90, 35];

/** Vừa đủ điều kiện, bấm được. iPhone không chỉnh được độ dài (luôn 0,4 giây) nên bỏ, tránh rung đúng lúc sắp chụp. */
export function pulseReady() {
  if (Platform.OS === 'android') Vibration.vibrate(READY);
}
/** Đã có ảnh, đổi góc được. */
export function pulseTaken() {
  if (Platform.OS === 'android') Vibration.vibrate(TAKEN);
  else if (Platform.OS === 'ios') Vibration.vibrate();
}
