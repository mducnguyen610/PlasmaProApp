import type { WoundImage } from './types';

/** Chuỗi ngắn ổn định đại diện cho dữ liệu đo của ảnh (đường bao, diện tích xác nhận, dài rộng, số đo độc lập). */
export function measureVersionOf(im: WoundImage | undefined): string | null {
  if (!im) return null;
  const src = JSON.stringify([im.label?.outline ?? null, im.verification?.referenceAreaCm2 ?? im.areaCm2 ?? null, im.dims ?? null, im.independentArea?.areaCm2 ?? null, im.frameFit ?? null]);
  let h = 5381;
  for (let i = 0; i < src.length; i++) h = ((h << 5) + h + src.charCodeAt(i)) | 0;
  return `m${(h >>> 0).toString(36)}`;
}
export const tissueVersionOf = (im: WoundImage | undefined): number | null => (im?.tissue ? im.tissue.version : null);

/** Diện tích đã xác nhận của ảnh (một nguồn): diện tích bác sĩ kiểm chứng; ảnh một phần dùng số đo độc lập toàn vết. */
export function confirmedArea(im: WoundImage | undefined): { value: number | null; note: string } {
  if (!im) return { value: null, note: 'Chưa có ảnh đánh giá' };
  if (im.frameFit === 'beyond') return im.independentArea ? { value: im.independentArea.areaCm2, note: `Đo độc lập toàn vết · ${im.independentArea.method}` } : { value: null, note: 'Ảnh một phần: chưa có số đo toàn vết' };
  if (im.frameFit === 'closed' || im.frameFit === 'skipped') return { value: null, note: 'Ảnh không dùng để đo' };
  const v = im.verification ? im.verification.referenceAreaCm2 : im.areaCm2;
  const m = im.verification ? im.verification.referenceMethod : im.measureMethod;
  return v !== null && v !== undefined ? { value: v, note: m ?? 'Bác sĩ xác nhận' } : { value: null, note: 'Chưa xác nhận diện tích' };
}
