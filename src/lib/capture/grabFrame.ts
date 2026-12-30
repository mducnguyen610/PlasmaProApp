import type { CameraView } from 'expo-camera';
import { smallJpeg } from './smallJpeg';
import { discardTempPhoto } from './tempPhoto';
import { decode } from 'jpeg-js';

export interface SmallFrame {
  data: Uint8Array;
  width: number;
  height: number;
  channels: number;
}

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
  const picture = await camera
    .takePictureAsync({ quality: forChart ? 0.78 : 0.1, shutterSound: false, exif: false })
    .catch((error: unknown) => {
      throw new CameraRefused(error instanceof Error ? error.message : 'Camera không trả khung xem.');
    });
  if (!picture?.uri) return null;
  try {
    const base64 = await smallJpeg(picture.uri, forChart ? 512 : 120, forChart ? 0.93 : 0.8);
    if (!base64) return null;
    const decoded = decode(base64ToBytes(base64), {
      useTArray: true,
      maxResolutionInMP: 1,
      maxMemoryUsageInMB: forChart ? 48 : 16,
    });
    return { data: decoded.data, width: decoded.width, height: decoded.height, channels: 4 };
  } finally {
    await discardTempPhoto([picture.uri]);
  }
}

/** Chỉ trình duyệt mới lật gương khung xem. */
export const frameMirrored = () => false;
