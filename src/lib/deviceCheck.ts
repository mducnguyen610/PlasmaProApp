/**
 * 08/12/2026: kiểm tra pin và dung lượng trống của điện thoại trước khi chụp. Hàm thuần, chạy được bằng node.
 * Dự án chưa có ngưỡng riêng của Plasma Pro, nên dùng mức tham khảo của tài liệu Minuteful for Wound (tr. 6): pin từ 20% trở xuống,
 * dung lượng trống dưới 200 MB. Đặt tập trung ở đây để điều chỉnh.
 * Không đọc được giá trị (nền tảng không hỗ trợ) thì không cảnh báo, không hiện số giả và không chặn camera.
 * Cảnh báo "sắp hết dung lượng" chỉ là nhắc trước; lỗi lưu ảnh thực tế là mã save_failed của bảng lỗi (errorCatalog.ts).
 */
export const DEVICE_THRESHOLDS = { batteryLowFraction: 0.2, storageLowBytes: 200 * 1024 * 1024 } as const;

export interface DeviceReading {
  /** 0..1, null khi không đọc được. */
  batteryLevel: number | null;
  /** Đang sạc; null khi không rõ. */
  charging: boolean | null;
  /** Byte trống, null khi không đọc được. */
  freeBytes: number | null;
}
export type DeviceWarning = 'battery_low' | 'storage_low';

export function deviceWarnings(r: DeviceReading, t = DEVICE_THRESHOLDS): DeviceWarning[] {
  const out: DeviceWarning[] = [];
  const lvl = r.batteryLevel;
  if (lvl !== null && Number.isFinite(lvl) && lvl >= 0 && lvl <= t.batteryLowFraction && r.charging !== true) out.push('battery_low');
  const free = r.freeBytes;
  if (free !== null && Number.isFinite(free) && free > 0 && free < t.storageLowBytes) out.push('storage_low');
  return out;
}

/** Số hiển thị kèm cảnh báo; chỉ dùng khi đã đọc được giá trị. */
export function readingText(r: DeviceReading): { battery: string | null; storage: string | null } {
  return {
    battery: r.batteryLevel !== null && r.batteryLevel >= 0 ? `${Math.round(r.batteryLevel * 100)}%` : null,
    storage: r.freeBytes !== null && r.freeBytes > 0 ? `${Math.round(r.freeBytes / (1024 * 1024))} MB` : null,
  };
}
