import type { CameraView } from 'expo-camera';
import { smallJpeg } from './smallJpeg';
import { discardTempPhoto } from './tempPhoto';
import { decode } from 'jpeg-js';
import { Platform } from 'react-native';
import { focalFromExif } from './viewAngle';
import { TRACE } from './stampTrace';

export interface SmallFrame {
  data: Uint8Array;
  width: number;
  height: number;
  channels: number;
  /** Tiêu cự chia chiều rộng khung 3:4. Thiếu thì dùng giá trị mặc định. */
  focal?: number;
  /** Chỉ có ở bản gỡ lỗi tem. */
  trace?: { jpeg: string; shotMs: number; grabMs: number; photo: [number, number] };
}

// Đọc một lần cho mỗi lần mở ứng dụng: luôn dùng cùng một camera sau.
let focal: number | null | undefined;

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/** Chính camera từ chối chụp, khác với ảnh đã có mà không đọc được. */
export class CameraRefused extends Error {}

// Expo Go không cho đọc khung camera trực tiếp: chụp im lặng một ảnh nhỏ rồi thu về 120 px.
export async function grabFrame(camera: CameraView | null, forChart = false): Promise<SmallFrame | null> {
  if (!camera) return null;
  const began = Date.now();
  const picture = await camera
    .takePictureAsync({
      quality: forChart ? 0.78 : 0.1,
      shutterSound: false,
      exif: focal === undefined,
      // Android: lấy thẳng JPEG của camera, bỏ bước giải nén, xoay và nén lại ảnh 12 MP. Hướng ảnh nằm trong EXIF, bước thu nhỏ tự xoay.
      // Khung đầu vẫn xử lý đủ vì cần đọc tiêu cự cùng kích thước ảnh.
      skipProcessing: Platform.OS === 'android' && focal !== undefined,
    })
    .catch((error: unknown) => {
      throw new CameraRefused(error instanceof Error ? error.message : 'Camera không trả khung xem.');
    });
  const shotMs = Date.now() - began;
  if (!picture?.uri) return null;
  if (focal === undefined) focal = focalFromExif(picture.exif, picture.width, picture.height);
  try {
    const base64 = await smallJpeg(picture.uri, forChart ? 512 : 120, forChart ? 0.93 : 0.8);
    if (!base64) return null;
    const decoded = decode(base64ToBytes(base64), {
      useTArray: true,
      maxResolutionInMP: 1,
      maxMemoryUsageInMB: forChart ? 48 : 16,
    });
    const trace =
      TRACE && forChart
        ? {
            jpeg: base64,
            shotMs,
            grabMs: Date.now() - began,
            photo: [picture.width, picture.height] as [number, number],
          }
        : undefined;
    return {
      data: decoded.data,
      width: decoded.width,
      height: decoded.height,
      channels: 4,
      focal: focal ?? undefined,
      trace,
    };
  } finally {
    await discardTempPhoto([picture.uri]);
  }
}

/** Chỉ trình duyệt mới lật gương khung xem. */
export const frameMirrored = () => false;
