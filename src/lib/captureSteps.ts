/**
 * 09/12/2026: luồng chụp và đánh dấu từng bước của bác sĩ. Hàm thuần, chạy được bằng node.
 * Mỗi màn một nhiệm vụ: Chụp → Phân loại → Chọn vết → Hướng đầu → Đường viền → Chiều dài → Chiều rộng → Gán vùng mô → Kiểm chứng → Xem lại.
 * Tọa độ đều chuẩn hóa 0..1 theo ảnh gốc (không theo khung hiển thị), nên mở lại hoặc xoay màn vẫn khớp.
 */
import type { FrameFit } from './photoMarks.ts';

export type Point = [number, number];

export type StepName = 'capture' | 'set' | 'fit' | 'calib' | 'target' | 'head' | 'outline' | 'length' | 'width' | 'tissue' | 'verify' | 'assess' | 'patient' | 'wound' | 'review';

export const STEP_LABEL: Record<StepName, string> = {
  capture: 'Chụp ảnh',
  set: 'Chọn ảnh đại diện',
  fit: 'Kiểm tra ảnh',
  calib: 'Hiệu chuẩn',
  target: 'Chọn điểm trên vết',
  head: 'Xác định hướng đầu',
  outline: 'Đường viền',
  tissue: 'Gán vùng mô',
  length: 'Chiều dài',
  width: 'Chiều rộng',
  verify: 'Kiểm chứng',
  assess: 'Đánh giá',
  patient: 'Bệnh nhân',
  wound: 'Vết thương',
  review: 'Xem lại',
};

/**
 * Các màn theo phân loại khung hình (09/12/2026, giữ nghiệp vụ luồng B của bản thuyết trình, tách đánh dấu thành từng màn).
 * - 15/12/2026 (PR 98, mục 6.1): Hiệu chuẩn (bốn góc tem tham chiếu, stampCalibration.ts) sau Kiểm tra ảnh, trước Chọn vết, chỉ ở nhánh
 *   nằm trọn khung (nhánh có đo từ ảnh). Bỏ qua được bằng "Không có tem / Không sử dụng được".
 * - Nằm trọn khung: Chọn vết → Hướng đầu → Đường viền → Chiều dài → Chiều rộng → Gán vùng mô → Kiểm chứng.
 *   Gán vùng mô chỉ có ở nhánh nằm trọn khung: ảnh một phần, đã đóng, chỉ ghi nhận không có vùng mô.
 * - Vết thương quá lớn, "Lưu ảnh": đi thẳng Kiểm chứng; chọn "Đánh dấu trên ảnh" thì thêm Chọn vết, Hướng đầu (bỏ qua được).
 *   Không có Đường viền, Chiều dài, Chiều rộng (không đo toàn vết từ ảnh này).
 * - Vết thương quá lớn chưa quyết định: dừng ở Phân loại (Chụp lại hoặc Lưu ảnh).
 * - Vết đã đóng, Chỉ ghi nhận ảnh: bỏ đánh dấu, đo và Kiểm chứng.
 * Sau đó: Xem lại (15/12/2026: luồng A không còn bước Bệnh nhân, Vết thương sau khi chụp). Lưu ảnh xong mở phiếu đánh giá 6 bước (14/12/2026),
 * hoặc chỉ lưu ảnh.
 */
export function captureSteps(_flow: 'A' | 'B', fit: FrameFit | null, partialKept: boolean, partialMarking = false): StepName[] {
  // 14/12/2026: phiếu đánh giá tách khỏi luồng chụp: lưu ảnh và dấu xong mới mở phiếu 6 bước của đúng ảnh (evaluate/[woundId]).
  // 15/12/2026 (chọn vị trí trước khi chụp): luồng A đã chọn bệnh nhân và vị trí trước khi mở camera, nên hai luồng dùng chung một chuỗi bước
  // từ Chụp ảnh tới Xem lại. Tham số flow giữ để tương thích nơi gọi. Bước Hiệu chuẩn (PR 98) nằm sau Kiểm tra ảnh ở cả hai luồng.
  const after: StepName[] = ['review'];
  const marks: StepName[] = ['target', 'head', 'outline', 'length', 'width', 'tissue'];
  if (fit === null || fit === 'within') return ['capture', 'fit', 'calib', ...marks, 'verify', ...after];
  if (fit === 'beyond') {
    if (!partialKept) return ['capture', 'fit', 'verify', ...after];
    return ['capture', 'fit', ...(partialMarking ? (['target', 'head'] as StepName[]) : []), 'verify', ...after];
  }
  return ['capture', 'fit', ...after];
}

/**
 * 09/12/2026: gán hoặc chỉnh nhãn một ẢNH ĐÃ CÓ (mở từ tab Ảnh của hồ sơ vết, "Gán nhãn" hoặc "Chỉnh sửa nhãn").
 * Cùng các bước đánh dấu với luồng chụp mới, bắt đầu ở Kiểm tra ảnh; không Chụp ảnh, không Đánh giá, không chọn Bệnh nhân hay Vết thương.
 * Sau Kiểm chứng đi thẳng Xem lại (Lưu nhãn). Giữ nhánh vượt khung, đã đóng, chỉ ghi nhận ảnh của luồng chụp.
 */
export function labelEditSteps(fit: FrameFit | null, partialKept: boolean, partialMarking = false): StepName[] {
  return captureSteps('B', fit, partialKept, partialMarking).filter((s) => s !== 'capture' && s !== 'assess');
}

/**
 * 16/12/2026 (bộ ảnh 3 đến 5 ảnh): thêm bước "Chọn ảnh đại diện" (chọn ảnh đại diện) ngay sau Chụp ảnh. Các bước đánh dấu sau đó chỉ áp
 * dụng cho ảnh đại diện. Luồng chỉnh nhãn ảnh đã có không có bước này.
 */
export function withSetReview(steps: StepName[]): StepName[] {
  const i = steps.indexOf('capture');
  return i < 0 || steps.includes('set') ? steps : [...steps.slice(0, i + 1), 'set', ...steps.slice(i + 1)];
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
  if (fit === 'beyond') return 'Vết thương quá lớn';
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

/** Chiếu điểm chạm vào cạnh gần nhất theo kích thước ảnh đang hiển thị (đã zoom).
 * Chỉ áp dụng lúc chạm. Kéo tay nắm được tinh chỉnh tự do. */
export function snapToOutline(p: Point, poly: readonly Point[] | null | undefined, size: { w: number; h: number }, radius = 12): Point {
  if (!poly || poly.length < 3 || !size.w || !size.h) return p;
  let best = radius, result = p;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = (b[0] - a[0]) * size.w, dy = (b[1] - a[1]) * size.h;
    const x = (p[0] - a[0]) * size.w, y = (p[1] - a[1]) * size.h;
    const len2 = dx * dx + dy * dy;
    if (!len2) continue;
    const t = Math.min(1, Math.max(0, (x * dx + y * dy) / len2));
    const d = Math.hypot(x - t * dx, y - t * dy);
    if (d <= best) {
      best = d;
      result = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    }
  }
  return result;
}
