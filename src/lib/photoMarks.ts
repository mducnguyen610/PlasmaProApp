/**
 * 08/12/2026: phân loại viền so với khung ảnh, hướng đầu bệnh nhân và hai đường đo dài, rộng. Hàm thuần, chạy được bằng node.
 * Mọi tọa độ chuẩn hóa 0..1 theo ảnh gốc đã lưu (không theo khung hiển thị), nên vẽ lại đúng chỗ khi xoay màn hình hoặc mở trên máy khác.
 */
export type Point = [number, number];

/**
 * within: vết nằm trọn trong khung (đo theo luồng hiện hành).
 * beyond: vết vượt khung, ảnh chỉ chứa một phần: ẩn diện tích AI/AR, chỉ nhập số đo thủ công; không đưa vào tập huấn luyện phân vùng.
 * closed: vết đã đóng: lưu ảnh và nhận xét; không tự ghi diện tích 0, không tự chấm revPWAT, không tự đổi trạng thái theo dõi.
 * skipped: bỏ qua đo (ảnh khó xác định viền), để không phải chọn nhầm "Vết đã đóng".
 */
export type FrameFit = 'within' | 'beyond' | 'closed' | 'skipped';
export const FRAME_FIT_LABEL: Record<FrameFit, string> = {
  within: 'Nằm trọn trong khung',
  beyond: 'Vượt khung',
  closed: 'Vết đã đóng',
  skipped: 'Bỏ qua đo (khó xác định viền)',
};
export const FRAME_FIT_HINT: Record<FrameFit, string> = {
  within: 'Toàn bộ bờ vết thấy trong ảnh. Xem viền AI, chỉnh viền rồi đo.',
  beyond: 'Một phần vết nằm ngoài ảnh. Diện tích AI/AR bị ẩn; chụp lại hoặc giữ ảnh để theo dõi và nhập số đo thủ công nếu có.',
  closed: 'Biểu mô đã phủ kín. Lưu ảnh và nhận xét; trạng thái theo dõi chỉ đổi khi bác sĩ xác nhận ở thao tác riêng.',
  skipped: 'Ảnh vẫn lưu, không đo.',
};
export const isFrameFit = (v: unknown): v is FrameFit => v === 'within' || v === 'beyond' || v === 'closed' || v === 'skipped';
/** Ảnh có được dùng số đo tự động AI/AR không. */
export const showsAutoArea = (fit: FrameFit | undefined) => fit === undefined || fit === 'within';
/** Có bước đo (viền, đường đo, diện tích) không. */
export const measurable = (fit: FrameFit | undefined) => fit === undefined || fit === 'within' || fit === 'beyond';

/** Góc hướng đầu, độ 0..359 theo ảnh gốc: 0 là phía trên ảnh, tăng theo chiều kim đồng hồ. */
export interface HeadMark { deg: number; source: 'doctor' | 'previous_confirmed'; at: string; by: string }
export const normDeg = (d: number) => ((Math.round(d) % 360) + 360) % 360;
/** Góc từ tâm ảnh tới điểm chạm (tọa độ chuẩn hóa, nhân tỉ lệ khung để góc đúng trên ảnh không vuông). */
export function angleFromPoint(p: Point, ratio: number): number {
  const dx = (p[0] - 0.5) * ratio;
  const dy = p[1] - 0.5;
  return normDeg((Math.atan2(dx, -dy) * 180) / Math.PI);
}
/** Góc xoay để ảnh B cùng chiều với ảnh A (cả hai đã có hướng đầu bác sĩ xác nhận). null khi thiếu. */
export function alignRotation(a: HeadMark | undefined, b: HeadMark | undefined): number | null {
  if (!a || !b) return null;
  return normDeg(a.deg - b.deg);
}

export interface Segment { a: Point; b: Point }
export interface MeasureLines { length: Segment | null; width: Segment | null; at: string; by: string }
const okPt = (p: unknown): p is Point => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1);
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export function segmentProblem(s: Segment | null): string | null {
  if (s === null) return null;
  if (!okPt(s.a) || !okPt(s.b)) return 'Đầu mút đường đo phải nằm trong ảnh.';
  if (Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) < 0.01) return 'Hai đầu mút đường đo trùng nhau.';
  return null;
}
/** Hai đường mặc định: dài nằm ngang, rộng nằm dọc, cắt nhau ở tâm. */
export function defaultLines(): { length: Segment; width: Segment } {
  return { length: { a: [0.3, 0.5], b: [0.7, 0.5] }, width: { a: [0.5, 0.35], b: [0.5, 0.65] } };
}

/**
 * Căn cứ hiệu chuẩn để đổi độ dài trên ảnh sang cm. Hiện chưa có căn cứ hợp lệ nào: phép đo AR trong ứng dụng là ước lượng
 * chưa kiểm chứng (estimated_unvalidated) và chưa có thước tham chiếu. Vì vậy hàm luôn trả null và giao diện hiện
 * "Chưa có thước tham chiếu – chỉ nhập số đo thủ công". Khi có hồ sơ hiệu chuẩn đã kiểm chứng, đặt calibration.validated = true.
 */
export function calibrationOf(capture: { calibration?: { cmPerUnitX: number; cmPerUnitY: number; validated: boolean } } | undefined): { cmPerUnitX: number; cmPerUnitY: number } | null {
  const c = capture?.calibration;
  return c && c.validated && c.cmPerUnitX > 0 && c.cmPerUnitY > 0 ? { cmPerUnitX: c.cmPerUnitX, cmPerUnitY: c.cmPerUnitY } : null;
}
export function segmentCm(s: Segment, cal: { cmPerUnitX: number; cmPerUnitY: number }): number {
  return Math.hypot((s.a[0] - s.b[0]) * cal.cmPerUnitX, (s.a[1] - s.b[1]) * cal.cmPerUnitY);
}
export const NO_CALIBRATION_TEXT = 'Chưa có thước tham chiếu – chỉ nhập số đo thủ công';

/** Số đo dài, rộng bác sĩ nhập tay (cm). Không suy diện tích từ dài × rộng. */
export interface ManualDims { lengthCm: number | null; widthCm: number | null }
export function dimsProblem(d: ManualDims | null | undefined): string | null {
  if (!d) return null;
  for (const [k, v] of [['Chiều dài', d.lengthCm], ['Chiều rộng', d.widthCm]] as const) {
    if (v !== null && (!Number.isFinite(v) || v <= 0 || v > 100)) return `${k} phải lớn hơn 0 và không quá 100 cm, hoặc để trống.`;
  }
  return null;
}

/** Kiểm dữ liệu đánh dấu ảnh ở tầng lưu. */
export function marksProblem(m: { frameFit?: unknown; head?: { deg: unknown } | null; lines?: { length: Segment | null; width: Segment | null } | null; dims?: ManualDims | null; aiArea?: number | null; refArea?: number | null }): string | null {
  if (m.frameFit !== undefined && !isFrameFit(m.frameFit)) return 'Chọn vết nằm trọn khung, vượt khung, vết đã đóng hoặc bỏ qua đo.';
  if (m.head && !(typeof m.head.deg === 'number' && Number.isInteger(m.head.deg) && m.head.deg >= 0 && m.head.deg <= 359)) return 'Góc hướng đầu phải từ 0 đến 359 độ.';
  if (m.lines) { const e = segmentProblem(m.lines.length) ?? segmentProblem(m.lines.width); if (e) return e; }
  const e = dimsProblem(m.dims); if (e) return e;
  const fit = m.frameFit as FrameFit | undefined;
  if (fit && !measurable(fit) && (m.lines?.length || m.lines?.width || m.dims?.lengthCm != null || m.dims?.widthCm != null || m.refArea != null)) {
    return fit === 'closed' ? 'Vết đã đóng: không ghi đường đo hay số đo (diện tích không tự ghi bằng 0).' : 'Đã chọn bỏ qua đo nên không ghi số đo.';
  }
  return null;
}
