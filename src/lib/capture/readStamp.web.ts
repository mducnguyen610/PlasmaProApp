import { readCharts, type Crop } from "./colorGrid";
import { fitSamples } from "./stampColor";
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

export async function readColorStamps(uri:string,w:number,h:number,region?:Crop) {
  const image = new window.Image();
  image.src = uri;
  await image.decode();
  if (image.naturalWidth !== w || image.naturalHeight !== h) throw Error('Sai kích thước ảnh.');
  const box=region ?? {originX:0,originY:0,width:w,height:h};
  const scale=Math.min(1,800/Math.max(box.width,box.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(box.width*scale);
  canvas.height=Math.round(box.height*scale);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx) throw Error('Không đọc được ảnh tem.');
  ctx.drawImage(image,box.originX,box.originY,box.width,box.height,0,0,canvas.width,canvas.height);
  const readings=readCharts(ctx.getImageData(0,0,canvas.width,canvas.height),w,h,region);
  return {readings,stamps:readings.map(r=>r.corners),color:fitSamples(readings)};
}
