import type { Point } from '../imageLabel';
import { seedContour, TAP_SIDE } from './seedContour';
import { evaluateCandidates, unknownQuality, type CheckedQuality } from './quality';
import { detectWound, type WoundDetection } from './woundDetect';
import { correctPixels } from './stampColor';
import type { Framing, Roi } from './types';

export async function analyzeImage(uri: string, roi: Roi, alternatives: Roi[] = []): Promise<CheckedQuality> {
  try {
    const image = new window.Image();
    image.src=uri;
    await image.decode();
    const canvas=document.createElement('canvas'); canvas.width=256; canvas.height=Math.max(4,Math.round(256*image.height/image.width));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx) return unknownQuality();
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return evaluateCandidates(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,roi,alternatives);
  } catch { return unknownQuality(); }
}


/** Khoanh vết thương trên ảnh đã chụp (thu về 160 px). */
export async function detectInPhoto(uri: string, framing?: Framing): Promise<WoundDetection | null> {
  try {
    const image = new window.Image();
    image.src = uri;
    await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = Math.max(4, Math.round(160 * image.height / image.width));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    correctPixels(data, framing?.color);
    return detectWound(data, canvas.width, canvas.height, 4, framing?.stamps);
  } catch { return null; }
}

/** Cùng bộ tìm đường viền với Android, đọc trực tiếp điểm ảnh trên web. */
export async function refineInPhoto(photo: { uri: string; width: number; height: number }, target: Point, cancelled: () => boolean): Promise<Point[] | null> {
  const image = new window.Image();
  image.src = photo.uri;
  await image.decode();
  if (cancelled() || !image.naturalWidth || !image.naturalHeight) return null;
  const ratio = Math.min(1, TAP_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  const w = canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  const h = canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, w, h);
  return seedContour(ctx.getImageData(0, 0, w, h).data, w, h, target);
}
