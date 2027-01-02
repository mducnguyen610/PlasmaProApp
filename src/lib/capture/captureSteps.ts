/**
 * Luồng chụp và đánh dấu từng bước của bác sĩ. Hàm thuần, chạy được bằng node.
 * Chụp đủ bộ → Kiểm tra tem → Đường viền → Xác nhận diện tích → Gán mô → Phiếu đánh giá.
 * Tọa độ đều chuẩn hóa 0..1 theo ảnh gốc (không theo khung hiển thị), nên mở lại hoặc xoay màn vẫn khớp.
 */
import type { FrameFit } from '../images/photoMarks.ts';

export type Point = [number, number];

export type StepName =
  | 'capture'
  | 'set'
  | 'fit'
  | 'calib'
  | 'head'
  | 'outline'
  | 'tissue'
  | 'verify'
  | 'assess'
  | 'patient'
  | 'wound'
  | 'review';

export const STEP_LABEL: Record<StepName, string> = {
  capture: 'Chụp ảnh',
  set: 'Chọn ảnh đại diện',
  fit: 'Kiểm tra ảnh',
  calib: 'Hiệu chuẩn',
  head: 'Hướng trên ảnh',
  outline: 'Đường viền',
  tissue: 'Gán vùng mô',
  verify: 'Xác nhận diện tích',
  assess: 'Đánh giá',
  patient: 'Bệnh nhân',
  wound: 'Vết thương',
  review: 'Xem lại',
};

/**
 * Bộ chụp từng phần dùng số đo độc lập toàn vết. Các nhánh khác ngoài ảnh toàn vết phục vụ ảnh lịch sử.
 */
export function captureSteps(
  _flow: 'A' | 'B',
  fit: FrameFit | null,
  partialKept: boolean,
  partialMarking = false,
  sections = false,
): StepName[] {
  if (sections) return ['capture', 'fit', 'verify', 'assess'];
  if (fit === null || fit === 'within') return ['capture', 'fit', 'outline', 'verify', 'head', 'tissue', 'assess'];
  const after: StepName[] = ['review'];
  if (fit === 'beyond') {
    if (!partialKept) return ['capture', 'fit', 'verify', ...after];
    return ['capture', 'fit', ...(partialMarking ? (['head'] as StepName[]) : []), 'verify', ...after];
  }
  return ['capture', 'fit', ...after];
}

/**
 * Gán hoặc chỉnh nhãn một ẢNH ĐÃ CÓ (mở từ tab Ảnh của hồ sơ vết, "Gán nhãn" hoặc "Chỉnh sửa nhãn").
 * Cùng các bước đánh dấu với luồng chụp mới, bắt đầu ở Kiểm tra ảnh; không Chụp ảnh, không Đánh giá, không chọn Bệnh nhân hay Vết thương.
 * Sau Kiểm chứng đi thẳng Xem lại (Lưu nhãn). Giữ nhánh vượt khung, đã đóng, chỉ ghi nhận ảnh của luồng chụp.
 */
export function labelEditSteps(
  fit: FrameFit | null,
  partialKept: boolean,
  partialMarking = false,
  framed = false,
  sections = false,
): StepName[] {
  const steps = captureSteps('B', fit, partialKept, partialMarking, sections)
    .filter((s) => s !== 'capture')
    .map((s): StepName => (s === 'assess' ? 'review' : s));
  // Ảnh không có tem ghi lúc chụp: đặt hướng trước khi khoanh viền như trước nay.
  if (framed || !steps.includes('outline')) return steps;
  const rest: StepName[] = steps.filter((s) => s !== 'head');
  rest.splice(rest.indexOf('outline'), 0, 'head');
  return rest;
}

/**
 * Bộ ảnh 1 đến 5 ảnh: khi có nhiều ảnh, thêm bước "Chọn ảnh đại diện" (chọn ảnh đại diện) ngay sau Chụp ảnh. Các bước đánh dấu sau đó chỉ áp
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
    const [xi, yi] = poly[i],
      [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Kiểm tra đường viền trước khi hiển thị hoặc xác nhận, kể cả khi đổi điểm chọn.
 */
export type SuggestionFit = 'none' | 'contains_target' | 'other_region';
export function suggestionFit(
  hull: readonly (readonly [number, number])[] | null | undefined,
  target: Point | null,
): SuggestionFit {
  if (!hull || hull.length < 3) return 'none';
  if (!target) return 'contains_target';
  return pointInPolygon(target, hull) ? 'contains_target' : 'other_region';
}

/** Đổi điểm chọn vết thì cần kiểm tra lại đường viền. */
export function staleMarks(m: { targetVersion: number; outlineFor: number | null }): 'outline'[] {
  return m.outlineFor !== null && m.outlineFor !== m.targetVersion ? ['outline'] : [];
}

/** Nháp của phiên bản cũ có thể dừng ở một trong hai bước đo đã bỏ. */
export function resumeMarkStep(steps: StepName[], saved: string): StepName {
  if (!steps.includes('outline') && steps.includes('assess') && saved !== 'fit') return 'verify';
  if (saved === 'target' && steps.includes('outline')) return 'outline';
  if ((saved === 'review' || saved === 'assess') && steps.includes('assess')) return 'tissue';
  if ((saved === 'length' || saved === 'width') && steps.includes('tissue')) return 'tissue';
  return steps.find((s) => s === saved) ?? 'fit';
}

/** Nhãn đích lưu trên nút Lưu: "Lưu vào VT01 · LK02". */
export function saveTargetLabel(woundCode: string, visitCode: string | null): string {
  return visitCode ? `Lưu vào ${woundCode} · ${visitCode}` : `Lưu vào ${woundCode}`;
}

/** Tên trạng thái ảnh theo phân loại, dùng chung ở Xem lại, trang ảnh và album. */
export function photoKindText(fit: FrameFit | undefined, mode?: string): string | null {
  if (fit === 'beyond' && mode === 'planes') return 'Vết trên hai mặt';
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
export function snapToOutline(
  p: Point,
  poly: readonly Point[] | null | undefined,
  size: { w: number; h: number },
  radius = 12,
): Point {
  if (!poly || poly.length < 3 || !size.w || !size.h) return p;
  let best = radius,
    result = p;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const dx = (b[0] - a[0]) * size.w,
      dy = (b[1] - a[1]) * size.h;
    const x = (p[0] - a[0]) * size.w,
      y = (p[1] - a[1]) * size.h;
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
