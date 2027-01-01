import { inspectCharts, type Crop } from './colorGrid';
import { shrink } from './quality';
import { readFine, WHOLE_SIDE } from './readFine';
import { detectStamp, type StampResult } from './stampDetect';

export async function readStamp(uri: string, _w: number, _h: number): Promise<StampResult> {
  const image = new window.Image();
  image.src = uri;
  await image.decode();
  const scale = Math.min(1, 800 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  const w = (canvas.width = Math.round(image.naturalWidth * scale));
  const h = (canvas.height = Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !w || !h) return { status: 'error' };
  ctx.drawImage(image, 0, 0, w, h);
  return detectStamp(ctx.getImageData(0, 0, w, h).data, w, h);
}

async function chartRaster(uri: string, w: number, h: number, region?: Crop, longest = WHOLE_SIDE) {
  const image = new window.Image();
  image.src = uri;
  await image.decode();
  if (image.naturalWidth !== w || image.naturalHeight !== h) throw Error('Sai kích thước ảnh.');
  const box = region ?? { originX: 0, originY: 0, width: w, height: h };
  const scale = Math.min(1, longest / Math.max(box.width, box.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(box.width * scale);
  canvas.height = Math.round(box.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('Không đọc được ảnh tem.');
  ctx.drawImage(image, box.originX, box.originY, box.width, box.height, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export async function readShot(uri: string, w: number, h: number) {
  const { whole, ...read } = await readFine((longest, region) => chartRaster(uri, w, h, region, longest), w, h);
  return { ...read, small: shrink(whole, 256) };
}

export async function readColorStamps(uri: string, w: number, h: number, region?: Crop) {
  return inspectCharts(await chartRaster(uri, w, h, region), w, h, region);
}
