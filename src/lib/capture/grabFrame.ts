import type { CameraView } from 'expo-camera';
import { smallJpeg } from './smallJpeg';
import { discardTempPhoto } from './tempPhoto';
import { decode } from 'jpeg-js';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { findNodeHandle, Platform } from 'react-native';
import { focalFromExif } from './viewAngle';
import type { Raster } from './stampColor';
import { TRACE } from './stampTrace';

export interface SmallFrame {
  data: Uint8Array;
  width: number;
  height: number;
  channels: number;
  /** Tiêu cự chia chiều rộng khung 3:4. Thiếu thì dùng giá trị mặc định. */
  focal?: number;
  /** Cắt một vùng (tọa độ 0..1) từ khung xem gốc. Chỉ có trong bản cài riêng. */
  patch?: (x: number, y: number, width: number, height: number) => Promise<Raster | null>;
  /** Chỉ có ở bản gỡ lỗi tem. */
  trace?: { jpeg: string; shotMs: number; grabMs: number; photo: [number, number] };
}

/** Chỉ có trong bản cài riêng (APK, iPhone). Lấy bản sao của khung xem, không chụp ảnh, nên nhanh và không làm camera quá tải. */
const viewfinder =
  Platform.OS !== 'web'
    ? requireOptionalNativeModule<{
        frame?: (tag: number, width: number, quality: number) => Promise<string | null>;
        /** Vùng của khung vừa lấy, giữ độ phân giải của khung xem. Tọa độ 0..1. */
        patch?: (x: number, y: number, width: number, height: number, quality: number) => Promise<string | null>;
      }>('PlasmaMetering')
    : null;

// Đọc một lần cho mỗi lần mở ứng dụng: luôn dùng cùng một camera sau.
let focal: number | null | undefined;
/** iPhone không trả hình từ luồng camera ngần này lần liền thì dùng lại cách chụp ảnh nhỏ, để không chờ vô ích ở mỗi khung. */
const SILENT_LIMIT = 3;
let silent = 0;

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/** Chính camera từ chối chụp, khác với ảnh đã có mà không đọc được. */
export class CameraRefused extends Error {}

// Expo Go không cho đọc khung camera trực tiếp: chụp im lặng một ảnh nhỏ rồi thu về 120 px.
export async function grabFrame(
  camera: CameraView | null,
  forChart = false,
  /** Chờ tới lúc được chụp ảnh tĩnh. false: camera đang đóng, không chụp nữa. */
  beforeStill?: () => Promise<boolean>,
): Promise<SmallFrame | null> {
  if (!camera) return null;
  const began = Date.now();
  // Khung đầu vẫn chụp một ảnh để đọc tiêu cự.
  const tag = focal !== undefined && viewfinder?.frame && silent < SILENT_LIMIT ? findNodeHandle(camera) : null;
  if (tag != null) {
    const base64 = await viewfinder!.frame!(tag, forChart ? 512 : 120, forChart ? 93 : 80).catch(() => null);
    // Android trả rỗng khi khung xem chưa lên hình, chỉ nhất thời. iPhone trả rỗng sau khi đã chờ 1,5 giây.
    silent = base64 || Platform.OS !== 'ios' ? 0 : silent + 1;
    if (base64) return { ...unpack(base64, forChart, began, Date.now() - began, [0, 0]), patch };
  }
  if (beforeStill && !(await beforeStill())) return null;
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
    return unpack(base64, forChart, began, shotMs, [picture.width, picture.height]);
  } finally {
    await discardTempPhoto([picture.uri]);
  }
}

/** Tem trong khung 512 điểm ảnh chỉ rộng 45-60 điểm. Cắt từ khung xem gốc thì nét gấp đôi mà không phải giải nén cả khung. */
async function patch(x: number, y: number, width: number, height: number): Promise<Raster | null> {
  const base64 = await viewfinder?.patch?.(x, y, width, height, 93).catch(() => null);
  return base64
    ? decode(base64ToBytes(base64), { useTArray: true, maxResolutionInMP: 1, maxMemoryUsageInMB: 32 })
    : null;
}

function unpack(base64: string, forChart: boolean, began: number, shotMs: number, photo: [number, number]): SmallFrame {
  const { data, width, height } = decode(base64ToBytes(base64), {
    useTArray: true,
    maxResolutionInMP: 1,
    maxMemoryUsageInMB: forChart ? 48 : 16,
  });
  const trace = TRACE && forChart ? { jpeg: base64, shotMs, grabMs: Date.now() - began, photo } : undefined;
  return { data, width, height, channels: 4, focal: focal ?? undefined, trace };
}

/** Chỉ trình duyệt mới lật gương khung xem. */
export const frameMirrored = () => false;
