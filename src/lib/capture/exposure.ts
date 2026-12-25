/** Thông số phơi sáng máy ghi cho một ảnh camera thường. Trường nào máy không cung cấp thì để null. */
export interface Exposure {
  timeS: number | null;
  iso: number | null;
  fNumber: number | null;
  biasEv: number | null;
  whiteBalance: 'auto' | 'manual' | null;
}

type Exif = Record<string, unknown> | null | undefined;

// iPhone trả ISO dạng mảng, Android trả một số.
function number(value: unknown): number | null {
  const v = Array.isArray(value) ? value[0] : value;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
const positive = (...values: unknown[]) => values.map(number).find((v) => v !== null && v > 0) ?? null;

/** Chỉ lấy các trường phơi sáng. Thời điểm chụp, vị trí và mã máy trong EXIF không được chép vào hồ sơ. */
export function readExposure(exif: Exif): Exposure | undefined {
  if (!exif) return undefined;
  const wb = number(exif.WhiteBalance);
  const out: Exposure = {
    timeS: positive(exif.ExposureTime),
    iso: positive(exif.PhotographicSensitivity, exif.ISOSpeedRatings),
    fNumber: positive(exif.FNumber),
    biasEv: number(exif.ExposureBiasValue),
    whiteBalance: wb === 0 ? 'auto' : wb === 1 ? 'manual' : null,
  };
  // Riêng bù sáng hoặc cân bằng trắng không đủ để biết ảnh được phơi sáng thế nào.
  return out.timeS === null && out.iso === null ? undefined : out;
}

/**
 * Khi bật EXIF, expo-camera trên Android không xoay điểm ảnh: ảnh giữ chiều cảm biến kèm thẻ hướng, và width, height là
 * kích thước chưa xoay. Bộ xử lý ảnh đọc thẻ hướng, nên cần kích thước sau khi xoay để cắt đúng khung vuông.
 * iPhone đã trả kích thước sau khi xoay.
 */
export function uprightSize(width: number, height: number, exif: Exif, platform: string) {
  const orientation = platform === 'android' ? number(exif?.Orientation) ?? 1 : 1;
  const turned = orientation >= 5 && orientation <= 8;
  return { width: turned ? height : width, height: turned ? width : height, tagged: orientation > 1 };
}
