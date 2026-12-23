import type { WoundImage } from './types';

/** Chuỗi ngắn ổn định đại diện cho dữ liệu đo của ảnh (đường bao, diện tích xác nhận, dài rộng, số đo độc lập). */
export function measureVersionOf(im: WoundImage | undefined): string | null {
  if (!im) return null;
  const src = JSON.stringify([im.label?.outline ?? null, im.verification?.referenceAreaCm2 ?? im.areaCm2 ?? null, im.dims ?? null, im.independentArea?.areaCm2 ?? null, im.frameFit ?? null,
    ...(im.stampReview ? [im.stampReview.accepted, im.stampReview.version, im.stampReview.areaCm2,
      im.stampReview.secondaryCm2, im.stampReview.segment, im.stampReview.distanceCm,
      im.stamp?.corners, im.stamp?.invalidatedAt, im.capture?.framing] : [])]);
  let h = 5381;
  for (let i = 0; i < src.length; i++) h = ((h << 5) + h + src.charCodeAt(i)) | 0;
  return `m${(h >>> 0).toString(36)}`;
}
export const tissueVersionOf = (im: WoundImage | undefined): number | null => (im?.tissue ? im.tissue.version : null);

/** Diện tích đã xác nhận của ảnh (một nguồn): diện tích bác sĩ kiểm chứng; ảnh một phần dùng số đo độc lập toàn vết. */
export function confirmedArea(im: WoundImage | undefined): { value: number | null; note: string } {
  if (!im) return { value: null, note: 'Chưa có ảnh đánh giá' };
  if (im.unavailableAreaReason) return { value: null, note: 'Chưa đo được · ' + im.unavailableAreaReason };
  if (im.frameFit === 'beyond') return im.independentArea ? { value: im.independentArea.areaCm2, note: `Đo độc lập toàn vết · ${im.independentArea.method}` } : { value: null, note: 'Ảnh một phần: chưa có số đo toàn vết' };
  if (im.frameFit === 'closed' || im.frameFit === 'skipped') return { value: null, note: 'Ảnh không dùng để đo' };
  if (im.stampReview?.accepted && im.status !== 'excluded' && !im.stamp?.invalidatedAt && im.stampEstimate?.areaCm2 === im.stampReview.areaCm2)
    return { value: im.stampReview.areaCm2, note: 'Ước tính theo tem được bác sĩ xác nhận' };
  const v = im.verification ? im.verification.referenceAreaCm2 : im.areaCm2;
  const m = im.verification ? im.verification.referenceMethod : im.measureMethod;
  return v !== null && v !== undefined ? { value: v, note: m ?? 'Bác sĩ xác nhận' } : { value: null, note: 'Chưa xác nhận diện tích' };
}

/** Chỉ dùng khi chưa có số đo xác nhận. Không thay đổi kết quả lưu. */
export function missingMeasure(im: WoundImage | undefined, link = 'measure.area') {
  if (!im) return 'Chưa gắn ảnh';
  if (link === 'measure.area' && im.unavailableAreaReason) return 'Chưa đo được · ' + im.unavailableAreaReason;
  if (im.setRole === 'supporting') return 'Ảnh bổ sung';
  if (im.frameFit === 'closed' || im.frameFit === 'skipped') return 'Ảnh không dùng để đo';
  const stamp = im.stamp?.invalidatedAt ? undefined : im.stampEstimate;
  if (link === 'measure.area') {
    if (im.frameFit === 'beyond') return 'Chưa đo toàn vết';
    if (im.areaCm2 != null || im.capture?.automaticMeasurement?.areaCm2 != null || stamp?.areaCm2 != null) return 'Chờ xác nhận';
  } else {
    const length = link === 'measure.length';
    if ((length ? stamp?.lengthCm : stamp?.widthCm) != null) return 'Chờ xác nhận';
    if (length ? im.lines?.length : im.lines?.width) return 'Chưa hiệu chuẩn';
  }
  return 'Chưa đo';
}
