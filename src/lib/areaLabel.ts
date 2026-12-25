/**
 * Nhãn cạnh diện tích ở mọi màn của bác sĩ. Hàm thuần, chỉ đổi chữ hiển thị.
 * Bác sĩ duyệt bờ và tem không làm phương pháp đo theo tem thành đã kiểm chứng (methodValidated luôn là false),
 * nên số đo theo tem luôn đi kèm trạng thái chưa kiểm chứng. Chuỗi phương pháp đã lưu giữ nguyên để so sánh giữa hai lần đo.
 */
export const STAMP_AREA_LABEL = 'Ước tính theo tem · Chưa kiểm chứng';

const STAMP_METHODS = new Set(['đo theo tem', 'đã xác nhận theo tem', 'ước tính theo tem được bác sĩ xác nhận', 'ước tính từ tem, chưa kiểm chứng']);
export const isStampMethod = (method?: string | null) => STAMP_METHODS.has((method ?? '').trim().toLowerCase());

/** Tên phương pháp để hiển thị. Không có phương pháp thì trả undefined, không suy ra đã kiểm chứng. */
export function areaMethodText(method?: string | null): string | undefined {
  const text = method?.trim();
  return text ? (isStampMethod(text) ? STAMP_AREA_LABEL : text) : undefined;
}

/** Diện tích kèm trạng thái, dùng khi màn không có dòng phương pháp riêng: "0,7 cm² · Ước tính theo tem · Chưa kiểm chứng". */
export const withAreaStatus = (area: string, method?: string | null) => (isStampMethod(method) ? `${area} · ${STAMP_AREA_LABEL}` : area);

/** Ô ảnh, chip và dòng ngắn: số đo theo tem thêm một chữ "Ước tính". Nhãn đầy đủ nằm ở chi tiết. */
export const shortAreaStatus = (area: string, method?: string | null) => (isStampMethod(method) ? `${area} · Ước tính` : area);
