/**
 * Nhãn cạnh diện tích ở mọi màn của bác sĩ. Hàm thuần, chỉ đổi chữ hiển thị.
 * Bác sĩ duyệt bờ và tem không làm phương pháp đo theo tem thành đã kiểm chứng (methodValidated luôn là false),
 * nên số đo theo tem luôn đi kèm chữ "Ước tính". Phần sau cho biết bác sĩ đã duyệt viền hay chưa.
 * Chuỗi phương pháp đã lưu giữ nguyên để so sánh giữa hai lần đo.
 */
export const STAMP_AREA_LABEL = 'Ước tính theo tem · Chưa kiểm chứng';
/** Sau khi bác sĩ bấm "Đúng" trên màn viền. */
export const STAMP_REVIEWED_LABEL = 'Ước tính theo tem · Bác sĩ đã duyệt viền';

const key = (method?: string | null) => (method ?? '').trim().toLowerCase();
/** Ba phương pháp này chỉ được ghi khi bác sĩ đã duyệt viền. */
const REVIEWED = new Set(['đo theo tem', 'đã xác nhận theo tem', 'ước tính theo tem được bác sĩ xác nhận']);
export const isStampMethod = (method?: string | null) =>
  REVIEWED.has(key(method)) || key(method) === 'ước tính từ tem, chưa kiểm chứng';
export const stampLabel = (method?: string | null) =>
  REVIEWED.has(key(method)) ? STAMP_REVIEWED_LABEL : STAMP_AREA_LABEL;

/** Tên phương pháp để hiển thị. Không có phương pháp thì trả undefined, không suy ra đã kiểm chứng. */
export function areaMethodText(method?: string | null): string | undefined {
  const text = method?.trim();
  return text ? (isStampMethod(text) ? stampLabel(text) : text) : undefined;
}

/** Diện tích kèm trạng thái, dùng khi màn không có dòng phương pháp riêng: "0,7 cm² · Ước tính theo tem · Bác sĩ đã duyệt viền". */
export const withAreaStatus = (area: string, method?: string | null) =>
  isStampMethod(method) ? `${area} · ${stampLabel(method)}` : area;

/** Ô ảnh, chip và dòng ngắn: số đo theo tem thêm một chữ "Ước tính". Nhãn đầy đủ nằm ở chi tiết. */
export const shortAreaStatus = (area: string, method?: string | null) =>
  isStampMethod(method) ? `${area} · Ước tính` : area;
