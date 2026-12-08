/**
 * 09/12/2026: luồng chụp và đánh dấu từng bước của bác sĩ. Hàm thuần, chạy được bằng node.
 * Mỗi màn một nhiệm vụ: Chụp → Phân loại → Chọn vết → Hướng đầu → Đường viền → Chiều dài → Chiều rộng → Xem lại.
 * Tọa độ đều chuẩn hóa 0..1 theo ảnh gốc (không theo khung hiển thị), nên mở lại hoặc xoay màn vẫn khớp.
 */
import type { FrameFit } from './photoMarks.ts';

export type Point = [number, number];

export type StepName = 'capture' | 'fit' | 'target' | 'head' | 'outline' | 'length' | 'width' | 'assess' | 'patient' | 'wound' | 'review';

export const STEP_LABEL: Record<StepName, string> = {
  capture: 'Chụp ảnh',
  fit: 'Phân loại',
  target: 'Chọn vết',
  head: 'Hướng đầu',
  outline: 'Đường viền',
  length: 'Chiều dài',
  width: 'Chiều rộng',
  assess: 'Đánh giá',
  patient: 'Bệnh nhân',
  wound: 'Vết thương',
  review: 'Xem lại',
};

/**
 * Các màn theo phân loại khung hình.
 * - Nằm trọn khung: đủ các bước đánh dấu và đo.
 * - Vượt khung, đã chọn "Giữ ảnh một phần": chọn vết và hướng đầu, bỏ các bước đo toàn vết (viền, dài, rộng).
 * - Vượt khung chưa quyết định: dừng ở Phân loại (chụp lại hoặc giữ ảnh một phần).
 * - Vết đã đóng, Chỉ ghi nhận ảnh: bỏ đánh dấu và đo, đi thẳng tới Xem lại.
 * Luồng A (vết mới, chưa gắn hồ sơ) giữ cách làm hiện có: thêm Đánh giá, Bệnh nhân, Vết thương trước Xem lại.
 * Luồng B (vết có sẵn) lưu ảnh rồi mới mở phiếu đánh giá của đúng vết và lần khám.
 */
export function captureSteps(flow: 'A' | 'B', fit: FrameFit | null, partialKept: boolean): StepName[] {
  const tail: StepName[] = flow === 'A' ? ['assess', 'patient', 'wound', 'review'] : ['review'];
  if (fit === null) return ['capture', 'fit', 'target', 'head', 'outline', 'length', 'width', ...tail];
  if (fit === 'within') return ['capture', 'fit', 'target', 'head', 'outline', 'length', 'width', ...tail];
  if (fit === 'beyond') return partialKept ? ['capture', 'fit', 'target', 'head', ...tail] : ['capture', 'fit', ...tail];
  return ['capture', 'fit', ...tail];
}

/** Điểm nằm trong đa giác (tia ngang). Đa giác dưới 3 điểm: false. */
export function pointInPolygon(p: Point, poly: readonly (readonly [number, number])[] | null | undefined): boolean {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Viền gợi ý của mô-đun có dùng được cho vết bác sĩ đã chọn không. Mô-đun hiện tại không nhận điểm mục tiêu,
 * nên ứng dụng chỉ kiểm điểm chọn có nằm trong viền gợi ý không; không báo AI đã xử lý theo điểm đó.
 */
export type SuggestionFit = 'none' | 'contains_target' | 'other_region';
export function suggestionFit(hull: readonly (readonly [number, number])[] | null | undefined, target: Point | null): SuggestionFit {
  if (!hull || hull.length < 3) return 'none';
  if (!target) return 'contains_target';
  return pointInPolygon(target, hull) ? 'contains_target' : 'other_region';
}

/**
 * Dấu phụ thuộc điểm mục tiêu: đường viền và hai đường đo ghi lại phiên bản điểm mục tiêu lúc bác sĩ quyết định.
 * Đổi điểm mục tiêu sau đó thì các dấu này phải kiểm lại, để không lưu đường đo của vết bên cạnh.
 */
export interface DependentMarks { targetVersion: number; outlineFor: number | null; lengthFor: number | null; widthFor: number | null }
export function staleMarks(m: DependentMarks): ('outline' | 'length' | 'width')[] {
  const out: ('outline' | 'length' | 'width')[] = [];
  if (m.outlineFor !== null && m.outlineFor !== m.targetVersion) out.push('outline');
  if (m.lengthFor !== null && m.lengthFor !== m.targetVersion) out.push('length');
  if (m.widthFor !== null && m.widthFor !== m.targetVersion) out.push('width');
  return out;
}

/** Nhãn đích lưu trên nút Lưu: "Lưu vào VT01 · LK02". */
export function saveTargetLabel(woundCode: string, visitCode: string | null): string {
  return visitCode ? `Lưu vào ${woundCode} · ${visitCode}` : `Lưu vào ${woundCode}`;
}

/** Tên trạng thái ảnh theo phân loại, dùng chung ở Xem lại, trang ảnh và album. */
export function photoKindText(fit: FrameFit | undefined): string | null {
  if (fit === 'beyond') return 'Ảnh một phần';
  if (fit === 'closed') return 'Vết đã đóng';
  if (fit === 'skipped') return 'Chỉ ghi nhận ảnh';
  return null;
}
/** Trạng thái số đo của ảnh không có số đo toàn vết. */
export function photoMeasureText(fit: FrameFit | undefined): string | null {
  if (fit === 'beyond') return 'Chưa có số đo toàn vết';
  if (fit === 'closed' || fit === 'skipped') return 'Không đo';
  return null;
}
