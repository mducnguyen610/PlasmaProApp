import type { Point } from '../imageLabel';
import { seedContour } from './seedContour';
import { discardTempPhoto } from './tempPhoto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { evaluatePixels, unknownQuality } from './quality';
import { detectWound, type WoundDetection } from './woundDetect';
import type { CaptureQuality, Roi } from './types';

export async function analyzeImage(uri: string, roi: Roi): Promise<CaptureQuality> {
  try {
    const context = ImageManipulator.manipulate(uri);
    context.resize({ width: 256 });
    const rendered = await context.renderAsync();
    const small = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
    const binary = atob(small.base64!);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const decoded = decode(bytes, { useTArray: true, maxResolutionInMP: 4, maxMemoryUsageInMB: 32 });
    return evaluatePixels(decoded.data, decoded.width, decoded.height, roi);
  } catch { return unknownQuality(); }
}


/** Khoanh vết thương trên ảnh đã chụp (thu về 160 px). */
export async function detectInPhoto(uri: string): Promise<WoundDetection | null> {
  try {
    const context = ImageManipulator.manipulate(uri);
    context.resize({ width: 160 });
    const rendered = await context.renderAsync();
    const small = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
    const binary = atob(small.base64!);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const decoded = decode(bytes, { useTArray: true, maxResolutionInMP: 4, maxMemoryUsageInMB: 32 });
    return detectWound(decoded.data, decoded.width, decoded.height);
  } catch { return null; }
}

/** Chỉ chạy trên ảnh đại diện, sau khi đã chọn vết. */
export async function refineInPhoto(photo: { uri: string; width: number; height: number }, target: Point, cancelled: () => boolean): Promise<Point[] | null> {
  const context = ImageManipulator.manipulate(photo.uri);
  let temp: string | undefined;
  try {
    const longest = Math.min(512, Math.max(photo.width, photo.height));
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
