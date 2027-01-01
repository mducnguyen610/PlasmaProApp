import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { detectStamp, type StampResult } from './stampDetect';
import { inspectCharts, type Crop } from './colorGrid';
import { shrink } from './quality';
import { readFine, WHOLE_SIDE } from './readFine';
import type { Raster } from './stampColor';
import { discardTempPhoto } from './tempPhoto';
import { TRACE, traceStamp } from './stampTrace';

async function withRaster<T>(
  uri: string,
  w: number,
  h: number,
  processRaster: (raster: Raster) => T,
  region?: Crop,
  longest = WHOLE_SIDE,
): Promise<T> {
  // Đọc cả ảnh thì giới hạn cỡ ngay lúc giải nén: mở trọn 12 MP rồi mới thu nhỏ mất 2 giây trên Sony XQ-AS52.
  // Gấp đôi cỡ cần để bước thu nhỏ vẫn mịn. Vùng cắt tính theo điểm ảnh gốc nên vẫn mở trọn.
  const context = ImageManipulator.manipulate(
    uri,
    region ? undefined : { maxWidth: longest * 2, maxHeight: longest * 2 },
  );
  try {
    if (region) {
      context.crop(region);
      w = region.width;
      h = region.height;
    }
    if (Math.max(w, h) > longest) context.resize(w >= h ? { width: longest } : { height: longest });
    const image = await context.renderAsync();
    try {
      const tmp = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.95, base64: true });
      try {
        if (!tmp.base64) throw new Error('Không đọc được ảnh tem.');
        const bytes = Uint8Array.from(atob(tmp.base64), (c) => c.charCodeAt(0));
        const decoded = decode(bytes, { useTArray: true, maxResolutionInMP: 1.1, maxMemoryUsageInMB: 64 });
        if (TRACE) traceStamp('photo', tmp.base64, { photo: [w, h], region });
        return processRaster(decoded);
      } finally {
        if (tmp.uri !== uri) await discardTempPhoto([tmp.uri]);
      }
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/** Ảnh cũ dùng tem trắng. Không dùng bộ dò đó cho ảnh mới vì có thể nhầm riêng ô A1 với cả tem. */
export function readStamp(uri: string, w: number, h: number): Promise<StampResult> {
  return withRaster(uri, w, h, (image) => detectStamp(image.data, image.width, image.height));
}

/** Đọc ảnh vừa chụp một lần cho cả tem, độ sáng và độ nét. small dùng cho evaluateCandidates. */
export async function readShot(uri: string, w: number, h: number) {
  const began = Date.now();
  const { whole, ...read } = await readFine(
    (longest, region) => withRaster(uri, w, h, (image) => image as Raster, region, longest),
    w,
    h,
  );
  if (TRACE) traceStamp('read', undefined, { photo: [w, h], readMs: Date.now() - began, result: read });
  return { ...read, small: shrink(whole, 256) };
}

export function readColorStamps(uri: string, w: number, h: number, region?: Crop) {
  return withRaster(uri, w, h, (image) => inspectCharts(image, w, h, region), region);
}
