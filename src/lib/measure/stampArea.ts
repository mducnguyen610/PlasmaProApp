/**
 * Số đo theo tem đã được bác sĩ xác nhận lưu riêng ở stampReview, areaCm2 vẫn trống (captureRecord.applyStamp).
 * Nơi chỉ đọc areaCm2 (biểu đồ, phác đồ, lịch sử, báo cáo) phải đi qua tệp này, nếu không sẽ coi ảnh là chưa đo.
 * Chỉ dùng để đọc và hiển thị. Không lưu bản trả về vào kho.
 */
export const STAMP_METHOD = 'Đo theo tem';

type StampImg = {
  status?: string;
  frameFit?: string;
  stamp?: { invalidatedAt?: string | null };
  stampEstimate?: { areaCm2?: number | null };
  stampReview?: { accepted: boolean; areaCm2: number };
};

export function stampArea(im: StampImg): number | null {
  const r = im.stampReview;
  if (!r?.accepted || im.status === 'excluded' || im.stamp?.invalidatedAt || (im.frameFit && im.frameFit !== 'within'))
    return null;
  return im.stampEstimate?.areaCm2 === r.areaCm2 && Number.isFinite(r.areaCm2) ? r.areaCm2 : null;
}

/** Ảnh có số đo theo tem thì trả bản đọc có areaCm2, phương pháp và trạng thái đã đo. Ảnh khác trả nguyên. */
export function withStampArea<T extends object>(im: T): T {
  const area = stampArea(im as StampImg);
  return area === null ? im : { ...im, areaCm2: area, status: 'labeled', measureMethod: STAMP_METHOD };
}

export const withStampAreas = <T extends object>(images: T[]): T[] => images.map(withStampArea);
