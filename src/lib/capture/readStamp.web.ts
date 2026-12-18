import { detectStamp, type StampResult } from './stampDetect';

export async function readStamp(uri: string, _w: number, _h: number): Promise<StampResult> {
  const image = new window.Image();
  image.src = uri;
  await image.decode();
  const scale = Math.min(1, 800 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  const w = canvas.width = Math.round(image.naturalWidth * scale);
  const h = canvas.height = Math.round(image.naturalHeight * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !w || !h) return { status: 'error' };
  ctx.drawImage(image, 0, 0, w, h);
  return detectStamp(ctx.getImageData(0, 0, w, h).data, w, h);
}
