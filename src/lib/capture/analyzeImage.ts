import type { Point } from '../imageLabel';
import { smallJpeg } from './smallJpeg';
import { seedContour, TAP_SIDE } from './seedContour';
import { discardTempPhoto } from './tempPhoto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { evaluateCandidates, unknownQuality, type CheckedQuality } from './quality';
import { detectWound, type WoundDetection } from './woundDetect';
import { correctPixels } from './stampColor';
import type { Framing, Roi } from './types';

export async function analyzeImage(uri: string, roi: Roi, alternatives: Roi[] = []): Promise<CheckedQuality> {
  try {
    const base64 = await smallJpeg(uri, 256, 0.9);
    if (!base64) return unknownQuality();
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const decoded = decode(bytes, { useTArray: true, maxResolutionInMP: 4, maxMemoryUsageInMB: 32 });
    return evaluateCandidates(decoded.data, decoded.width, decoded.height, roi, alternatives);
  } catch { return unknownQuality(); }
}


/** Khoanh vết thương trên ảnh đã chụp (thu về 160 px). */
export async function detectInPhoto(uri: string, framing?: Framing): Promise<WoundDetection | null> {
  try {
    const base64 = await smallJpeg(uri, 160, 0.9);
    if (!base64) return null;
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const decoded = decode(bytes, { useTArray: true, maxResolutionInMP: 4, maxMemoryUsageInMB: 32 });
    correctPixels(decoded.data, framing?.color);
    return detectWound(decoded.data, decoded.width, decoded.height, 4, framing?.stamps);
  } catch { return null; }
}

/** Chỉ chạy sau khi bác sĩ đã chạm chọn vết. */
export async function refineInPhoto(photo: { uri: string; width: number; height: number }, target: Point, cancelled: () => boolean): Promise<Point[] | null> {
  const context = ImageManipulator.manipulate(photo.uri);
  let temp: string | undefined;
  try {
    const longest = Math.min(TAP_SIDE, Math.max(photo.width, photo.height));
    context.resize(photo.width >= photo.height ? { width: longest } : { height: longest });
    const rendered = await context.renderAsync();
    try {
      if (cancelled()) return null;
      const small = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.94, base64: true });
      temp = small.uri;
      if (cancelled() || !small.base64) return null;
      const bytes = Uint8Array.from(atob(small.base64), c => c.charCodeAt(0));
      const decoded = decode(bytes, { useTArray: true, maxResolutionInMP: 1, maxMemoryUsageInMB: 32 });
      return seedContour(decoded.data, decoded.width, decoded.height, target);
    } finally { rendered.release(); }
  } finally {
    context.release();
    if (temp && temp !== photo.uri) void discardTempPhoto([temp]);
  }
}
