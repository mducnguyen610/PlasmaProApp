/**
 * 15/12/2026 (chủ dự án chốt khi duyệt PR 98, mục 6): hiệu chuẩn bằng tem tham chiếu trong buồng chụp. Hàm thuần, chạy được bằng node.
 *
 * Ứng dụng dò tem và bác sĩ xác nhận vị trí trên ảnh gốc. Từ bốn cặp điểm (ảnh, pixel) ↔ (tem, mm) tính
 * phép biến đổi phối cảnh (homography 3×3) đưa một điểm trên mặt phẳng da chứa tem sang tọa độ mm. Nhờ đó đo được đoạn thẳng và
 * đa giác trên ảnh khi ảnh chụp nghiêng (không dùng một hệ số pixel/cm duy nhất).
 *
 * Khi chưa biết kích thước tem, chỉ lưu góc (pending_size), không tạo phép quy đổi.
 * Ba trạng thái đo:
 *  1. Chưa có dữ liệu hiệu chuẩn (không có bản ghi, hoặc ghi lý do không hiệu chuẩn).
 *  2. Đã xác định tem, kết quả quy đổi CHƯA KIỂM CHỨNG (stamp_unvalidated): mọi số đo ra từ đây là "ước tính từ tem".
 *  3. Phương pháp đo đã kiểm chứng theo quy trình nghiên cứu (method_validated). Chưa triển khai: không hàm nào đặt trạng thái này,
 *     và bác sĩ xác nhận vị trí tem KHÔNG làm phương pháp thành đã kiểm chứng.
 *
 * Giả định của phép đo (ghi để kiểm chứng sau): tem nằm cùng mặt phẳng với vết thương và mặt da gần phẳng trong vùng đo.
 * Vết trên bề mặt cong (gót, ngón) hoặc xa tem sẽ sai số lớn hơn; vì vậy kết quả chỉ là ước tính.
 *
 * Mọi tọa độ điểm lưu chuẩn hóa 0..1 theo ảnh gốc (như photoMarks.ts). Phép biến đổi tính trên pixel ảnh gốc (nhân kích thước ảnh)
 * để không méo khi ảnh không vuông.
 */
import type { Point, Segment } from '../images/photoMarks.ts';

/** Phiên bản thuật toán quy đổi (ghi vào bản ghi để tính lại khi thuật toán đổi). */
export const STAMP_ALGO_VERSION = 'tem-phoi-canh-1';

export const FIXED_STAMP = { kind: '15x15', widthMm: 15, heightMm: 15 } as const;
export const FIXED_STAMP_LABEL = `${FIXED_STAMP.widthMm} × ${FIXED_STAMP.heightMm} mm`;
export type StampKind = typeof FIXED_STAMP.kind | '10x10' | '20x20' | '25x25' | 'custom';
export const STAMP_PRESETS: { kind: Exclude<StampKind, 'custom'>; label: string; widthMm: number; heightMm: number }[] =
  [
    { ...FIXED_STAMP, label: FIXED_STAMP_LABEL },
    { kind: '10x10', label: '10 × 10 mm', widthMm: 10, heightMm: 10 },
    { kind: '20x20', label: '20 × 20 mm', widthMm: 20, heightMm: 20 },
    { kind: '25x25', label: '25 × 25 mm', widthMm: 25, heightMm: 25 },
  ];
export interface StampSize {
  kind: StampKind;
  widthMm: number;
  heightMm: number;
}

/** Bốn góc tem theo thứ tự chuẩn: trên trái, trên phải, dưới phải, dưới trái (theo ảnh gốc). */
export type Quad = [Point, Point, Point, Point];
export type Homography = [number, number, number, number, number, number, number, number, number];

/** Kết quả nhận diện tem từ mô-đun AI (chưa có mô-đun; giao diện để tích hợp sau, không giả lập). */
export interface StampDetection {
  stampKind: StampKind | null;
  widthMm: number | null;
  heightMm: number | null;
  corners: Quad;
  confidence: number;
  modelVersion: string;
  at: string;
}

export type NoStampReason = 'no_stamp' | 'unusable';
export const NO_STAMP_LABEL: Record<NoStampReason, string> = {
  no_stamp: 'Không có tem',
  unusable: 'Tem không sử dụng được',
};

/**
 * Bản ghi hiệu chuẩn của một ảnh (WoundImage.stamp). Một ảnh một bản ghi; ảnh thay thế có bản ghi riêng.
 * status 'none' kèm noStampReason khi bác sĩ chọn "Không có tem / Không sử dụng được".
 */
export interface StampCalibration {
  imageId: string;
  status: 'none' | 'pending_size' | 'stamp_unvalidated';
  /** Luôn false trong phạm vi hiện tại (trạng thái 3 chưa triển khai). */
  methodValidated: false;
  noStampReason?: NoStampReason;
  size?: StampSize;
  /** Góc tem đã xác nhận (chuẩn hóa 0..1 theo ảnh gốc, thứ tự chuẩn). */
  corners?: Quad;
  /** Kích thước ảnh gốc (pixel) lúc xác định tem. */
  imageWidth: number;
  imageHeight: number;
  /** automatic: bộ dò hình học, manual: đánh dấu thủ công, ai: chấp nhận đề xuất AI không sửa; ai_edited: đề xuất AI đã được bác sĩ sửa. */
  method?: 'manual' | 'ai' | 'ai_edited' | 'automatic';
  detector?: string;
  /** Đề xuất AI ban đầu, giữ nguyên để so với kết quả sau chỉnh sửa. */
  aiProposal?: StampDetection;
  /** Bác sĩ xác nhận vị trí tem (không phải kiểm chứng phương pháp đo). */
  confirmedBy: string;
  confirmedAt: string;
  /** Ma trận ảnh (pixel) → tem (mm), hàng trước. Có khi tính được. */
  homography?: Homography;
  algoVersion: string;
  /** Vô hiệu khi ảnh bị thay (Chụp lại): giữ để truy vết, không dùng để đo. */
  invalidatedAt?: string;
  invalidatedReason?: 'replaced';
}

/** Số đo ước tính từ tem (WoundImage.stampEstimate), lưu riêng, không ghi đè số đo thủ công hay AR. */
export interface StampEstimate {
  lengthCm: number | null;
  widthCm: number | null;
  areaCm2: number | null;
  algoVersion: string;
  computedAt: string;
  validated: false;
}

const okPt = (p: unknown): p is Point =>
  Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1);
const px = (p: Point, W: number, H: number): Point => [p[0] * W, p[1] * H];
const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Hai đoạn thẳng ab và cd cắt nhau thực sự (không tính chạm đầu mút). */
function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a),
    d2 = cross(c, d, b),
    d3 = cross(a, b, c),
    d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Tứ giác (theo thứ tự cho trước) tự giao nhau: cạnh 0-1 cắt 2-3 hoặc cạnh 1-2 cắt 3-0. */
export function selfIntersects(q: Point[], W = 1, H = 1): boolean {
  if (q.length !== 4) return false;
  const p = q.map((x) => px(x, W, H));
  return segmentsCross(p[0], p[1], p[2], p[3]) || segmentsCross(p[1], p[2], p[3], p[0]);
}

/**
 * Sắp bốn điểm theo thứ tự chuẩn trên trái, trên phải, dưới phải, dưới trái: xếp theo góc quanh trọng tâm (chiều kim đồng hồ trên ảnh),
 * rồi xoay vòng để điểm có x + y nhỏ nhất đứng đầu. Dùng sau khi bác sĩ chạm đủ bốn điểm theo thứ tự bất kỳ.
 */
export function orderCorners(q: Point[], W = 1, H = 1): Quad {
  const p = q.map((x) => px(x, W, H));
  const cx = p.reduce((s, v) => s + v[0], 0) / 4,
    cy = p.reduce((s, v) => s + v[1], 0) / 4;
  const idx = [0, 1, 2, 3].sort(
    (i, j) => Math.atan2(p[i][1] - cy, p[i][0] - cx) - Math.atan2(p[j][1] - cy, p[j][0] - cx),
  );
  let start = 0;
  idx.forEach((v, k) => {
    if (p[v][0] + p[v][1] < p[idx[start]][0] + p[idx[start]][1]) start = k;
  });
  const out = [0, 1, 2, 3].map((k) => q[idx[(start + k) % 4]]);
  return out as Quad;
}

/** Diện tích tứ giác (pixel²) theo công thức dây giày, theo thứ tự cho trước. */
const quadArea = (p: Point[]) =>
  Math.abs(
    p.reduce((s, v, i) => {
      const n = p[(i + 1) % p.length];
      return s + v[0] * n[1] - n[0] * v[1];
    }, 0),
  ) / 2;

/** Lỗi kích thước tem; null khi hợp lệ. Không mặc định kích thước khi chưa chọn. */
export function sizeProblem(s: StampSize | null | undefined): string | null {
  if (!s) return 'Thiếu kích thước tem.';
  const preset = STAMP_PRESETS.find((p) => p.kind === s.kind);
  if (preset && (s.widthMm !== preset.widthMm || s.heightMm !== preset.heightMm)) {
    return `Kích thước tem phải là ${preset.label}.`;
  }
  for (const [k, v] of [
    ['Chiều dài', s.widthMm],
    ['Chiều rộng', s.heightMm],
  ] as const) {
    if (!Number.isFinite(v) || v <= 0) return `${k} tem phải lớn hơn 0 mm.`;
    if (v > 200) return `${k} tem không quá 200 mm.`;
  }
  return null;
}

/**
 * Lỗi bốn góc tem theo thứ tự cho trước (kéo góc không tự sắp lại, nên kiểm đúng thứ tự đang vẽ); null khi hợp lệ.
 * Kiểm: đủ bốn điểm trong ảnh; không hai điểm trùng (cách nhau dưới 1% cạnh ngắn ảnh); không ba điểm thẳng hàng;
 * không tự giao nhau; tứ giác lồi và đủ lớn (từ 0,01% diện tích ảnh).
 */
export function quadProblem(q: Point[] | null | undefined, W: number, H: number): string | null {
  if (!q || q.length < 4) return `Đã chọn ${q?.length ?? 0}/4 góc tem.`;
  if (q.length > 4) return 'Tem chỉ có bốn góc.';
  if (!q.every(okPt)) return 'Góc tem phải nằm trong ảnh.';
  const p = q.map((x) => px(x, W, H));
  const minD = Math.min(W, H) * 0.01;
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++)
      if (Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]) < minD) return 'Có hai góc tem trùng nhau.';
  const area = quadArea(p);
  for (let i = 0; i < 4; i++) {
    const a = p[i],
      b = p[(i + 1) % 4],
      c = p[(i + 2) % 4];
    if (Math.abs(cross(a, b, c)) <= Math.max(area * 0.02, 1e-9)) return 'Ba góc tem thẳng hàng.';
  }
  if (selfIntersects(q, W, H)) return 'Các cạnh tem cắt nhau. Kéo các góc theo đúng thứ tự quanh tem.';
  const signs = [0, 1, 2, 3].map((i) => Math.sign(cross(p[i], p[(i + 1) % 4], p[(i + 2) % 4])));
  if (!signs.every((s) => s === signs[0])) return 'Bốn góc không tạo thành tứ giác lồi.';
  if (area < W * H * 0.0001) return 'Tem quá nhỏ trên ảnh để quy đổi.';
  return null;
}

/** Giải hệ tuyến tính n×n bằng khử Gauss có chọn trụ. null khi suy biến. */
export function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-12) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/**
 * Phép biến đổi phối cảnh đưa bốn điểm src lần lượt tới bốn điểm dst (DLT với h33 = 1). null khi suy biến.
 */
export function homographyFrom(src: Point[], dst: Point[]): Homography | null {
  const A: number[][] = [],
    b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i],
      [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve(A, b);
  return h && h.every(Number.isFinite) ? ([...h, 1] as Homography) : null;
}

export function applyHomography(h: Homography, p: Point): Point {
  const w = h[6] * p[0] + h[7] * p[1] + h[8];
  return [(h[0] * p[0] + h[1] * p[1] + h[2]) / w, (h[3] * p[0] + h[4] * p[1] + h[5]) / w];
}

/** Ma trận ảnh (pixel gốc) → mặt phẳng tem (mm) từ bốn góc đã sắp thứ tự chuẩn và kích thước tem. */
export function stampHomography(corners: Quad, size: StampSize, W: number, H: number): Homography | null {
  if (quadProblem(corners, W, H) || sizeProblem(size)) return null;
  const dst: Point[] = [
    [0, 0],
    [size.widthMm, 0],
    [size.widthMm, size.heightMm],
    [0, size.heightMm],
  ];
  return homographyFrom(
    corners.map((c) => px(c, W, H)),
    dst,
  );
}

/** Bản ghi còn dùng để đo được không (đã xác định tem, chưa bị vô hiệu, có ma trận). */
export function usableStamp(
  c: StampCalibration | undefined | null,
): c is StampCalibration & { homography: Homography } {
  return !!c && c.status === 'stamp_unvalidated' && !c.invalidatedAt && !!c.homography;
}

/** Độ dài đoạn thẳng (0..1 theo ảnh gốc) quy đổi sang cm qua tem. null khi không có hiệu chuẩn dùng được. */
export function segmentCmByStamp(s: Segment | null | undefined, c: StampCalibration | undefined | null): number | null {
  if (!s || !usableStamp(c)) return null;
  const a = applyHomography(c.homography, px(s.a, c.imageWidth, c.imageHeight));
  const b = applyHomography(c.homography, px(s.b, c.imageWidth, c.imageHeight));
  const mm = Math.hypot(a[0] - b[0], a[1] - b[1]);
  return Number.isFinite(mm) ? mm / 10 : null;
}

/** Diện tích đa giác đường viền (0..1 theo ảnh gốc) quy đổi sang cm² qua tem; không dùng dài × rộng. */
export function polygonCm2ByStamp(
  poly: readonly Point[] | null | undefined,
  c: StampCalibration | undefined | null,
): number | null {
  if (!poly || poly.length < 3 || !usableStamp(c)) return null;
  const m = poly.map((p) => applyHomography(c.homography, px(p as Point, c.imageWidth, c.imageHeight)));
  if (!m.every((p) => p.every(Number.isFinite))) return null;
  const mm2 = quadArea(m);
  return mm2 / 100;
}

/** Chiều dài lớn nhất của đường viền và bề rộng lớn nhất theo phương vuông góc, trên mặt phẳng tem, làm tròn 0,1 cm. */
export function outlineSizeByStamp(
  poly: readonly Point[] | null | undefined,
  c: StampCalibration | undefined | null,
): { lengthCm: number; widthCm: number } | null {
  if (!poly || poly.length < 3 || !usableStamp(c)) return null;
  const m = poly.map((p) => applyHomography(c.homography, px(p, c.imageWidth, c.imageHeight)));
  if (!m.every((p) => p.every(Number.isFinite))) return null;
  let length = 0,
    axis: Point = [1, 0];
  for (let i = 0; i < m.length; i++)
    for (let j = i + 1; j < m.length; j++) {
      const d = Math.hypot(m[j][0] - m[i][0], m[j][1] - m[i][1]);
      if (d > length) {
        length = d;
        axis = [(m[j][0] - m[i][0]) / d, (m[j][1] - m[i][1]) / d];
      }
    }
  if (!length) return null;
  const across = m.map((p) => p[1] * axis[0] - p[0] * axis[1]);
  const width = Math.max(...across) - Math.min(...across);
  return { lengthCm: Math.round(length) / 10, widthCm: Math.round(width) / 10 };
}

const round1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);
const round2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

/** Tính lại số đo ước tính từ tem cho các dấu hiện có. null khi không có hiệu chuẩn dùng được (không ghi 0). */
export function stampEstimate(
  c: StampCalibration | undefined | null,
  marks: { length?: Segment | null; width?: Segment | null; outline?: readonly Point[] | null },
  now: string,
): StampEstimate | null {
  if (!usableStamp(c)) return null;
  const lengthCm = round1(segmentCmByStamp(marks.length, c));
  const widthCm = round1(segmentCmByStamp(marks.width, c));
  const areaCm2 = round2(polygonCm2ByStamp(marks.outline, c));
  if (lengthCm === null && widthCm === null && areaCm2 === null) return null;
  return { lengthCm, widthCm, areaCm2, algoVersion: c.algoVersion, computedAt: now, validated: false };
}

/** Cạnh ngang (trên trái → trên phải) nhận widthMm. Tem không vuông: đổi chỗ nếu cặp cạnh ngang ngắn hơn cặp cạnh dọc trên ảnh. */
export function orientSize(corners: Quad, size: StampSize, W: number, H: number): StampSize {
  if (size.widthMm === size.heightMm) return size;
  const p = corners.map((x) => px(x, W, H));
  const d = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const across = d(p[0], p[1]) + d(p[3], p[2]),
    down = d(p[1], p[2]) + d(p[0], p[3]);
  const wantWide = across >= down;
  return wantWide === size.widthMm >= size.heightMm
    ? size
    : { ...size, widthMm: size.heightMm, heightMm: size.widthMm };
}

/** Lập bản ghi hiệu chuẩn sau khi bác sĩ xác nhận tem. Ném lỗi (chuỗi) khi dữ liệu không hợp lệ. */
export function buildStampCalibration(input: {
  imageId: string;
  corners: Point[];
  size: StampSize | null;
  imageWidth: number;
  imageHeight: number;
  by: string;
  at: string;
  detector?: string;
  aiProposal?: StampDetection;
}): StampCalibration {
  const W = input.imageWidth,
    H = input.imageHeight;
  if (!(W > 0 && H > 0)) throw new Error('Thiếu kích thước ảnh gốc.');
  const e = sizeProblem(input.size);
  if (e) throw new Error(e);
  if (input.corners.length !== 4) throw new Error(quadProblem(input.corners, W, H) ?? 'Cần bốn góc tem.');
  // Bác sĩ chạm theo thứ tự bất kỳ: sắp thứ tự chuẩn rồi mới kiểm (trùng, thẳng hàng, lồi).
  const corners = orderCorners(input.corners, W, H);
  const q = quadProblem(corners, W, H);
  if (q) throw new Error(q);
  // Tem chữ nhật (khác cạnh): bác sĩ nhập "dài × rộng" không biết cạnh nào nằm ngang trên ảnh. Gán cạnh dài hơn (mm) cho cặp cạnh
  // dài hơn trên ảnh (pixel). Ảnh nghiêng quá mạnh có thể gán sai: kết quả vẫn là ước tính chưa kiểm chứng.
  const size = orientSize(corners, input.size!, W, H);
  const homography = stampHomography(corners, size, W, H);
  if (!homography) throw new Error('Không tính được phép biến đổi từ bốn góc tem.');
  const same =
    input.aiProposal &&
    input.aiProposal.corners.every((p, i) => Math.hypot(p[0] - corners[i][0], p[1] - corners[i][1]) < 1e-6);
  return {
    imageId: input.imageId,
    status: 'stamp_unvalidated',
    methodValidated: false,
    size,
    corners,
    imageWidth: W,
    imageHeight: H,
    method: input.aiProposal ? (same ? 'ai' : 'ai_edited') : input.detector ? 'automatic' : 'manual',
    ...(input.aiProposal ? { aiProposal: input.aiProposal } : input.detector ? { detector: input.detector } : {}),
    confirmedBy: input.by,
    confirmedAt: input.at,
    homography,
    algoVersion: STAMP_ALGO_VERSION,
  };
}

/** Bản ghi "không hiệu chuẩn" kèm lý do. */
export function noStampCalibration(input: {
  imageId: string;
  reason: NoStampReason;
  imageWidth: number;
  imageHeight: number;
  by: string;
  at: string;
}): StampCalibration {
  return {
    imageId: input.imageId,
    status: 'none',
    methodValidated: false,
    noStampReason: input.reason,
    imageWidth: input.imageWidth,
    imageHeight: input.imageHeight,
    confirmedBy: input.by,
    confirmedAt: input.at,
    algoVersion: STAMP_ALGO_VERSION,
  };
}

/** Vô hiệu bản ghi khi ảnh bị thay (giữ để truy vết). */
export function invalidateStamp(c: StampCalibration | undefined, at: string): StampCalibration | undefined {
  return c && !c.invalidatedAt ? { ...c, invalidatedAt: at, invalidatedReason: 'replaced' } : c;
}

/** Hai bản ghi tem giống nhau về dữ liệu đo (để biết có phải tính lại kết quả phụ thuộc không). */
export function sameStamp(a: StampCalibration | undefined | null, b: StampCalibration | undefined | null): boolean {
  if (!a || !b) return !a && !b;
  return (
    a.status === b.status &&
    a.noStampReason === b.noStampReason &&
    JSON.stringify(a.size) === JSON.stringify(b.size) &&
    JSON.stringify(a.corners) === JSON.stringify(b.corners)
  );
}

/** Trạng thái hiển thị. */
export function stampStateText(c: StampCalibration | undefined | null): string {
  if (!c) return 'Chưa hiệu chuẩn';
  if (c.invalidatedAt) return 'Hiệu chuẩn không còn hiệu lực (ảnh đã thay)';
  if (c.status === 'none') return `Chưa hiệu chuẩn · ${NO_STAMP_LABEL[c.noStampReason ?? 'no_stamp']}`;
  if (c.status === 'pending_size') return 'Đã xác nhận tem · Chờ kích thước tem';
  return `Đã xác định tem ${c.size!.widthMm} × ${c.size!.heightMm} mm · quy đổi chưa kiểm chứng`;
}
export const STAMP_ESTIMATE_NOTE = 'Ước tính từ tem, chưa kiểm chứng';

/**
 * Dữ liệu tem từ màn Hiệu chuẩn gửi vào lúc lưu (captureRecord.ts). 'stamp': bác sĩ xác nhận bốn góc và kích thước; 'none': không có tem
 * hoặc tem không dùng được. Không gửi (undefined) khi ảnh không qua bước Hiệu chuẩn (ảnh một phần, vết đã đóng) hoặc ảnh cũ chưa mở bước này.
 */
export type StampInput =
  | { kind: 'pending_size'; detector?: string; corners: Point[]; imageWidth: number; imageHeight: number }
  | {
      kind: 'stamp';
      detector?: string;
      corners: Point[];
      size: StampSize | null;
      imageWidth: number;
      imageHeight: number;
      aiProposal?: StampDetection;
    }
  | { kind: 'none'; reason: NoStampReason; imageWidth: number; imageHeight: number };

/** Lập bản ghi từ dữ liệu màn Hiệu chuẩn. Giữ nguyên người và thời điểm xác nhận cũ khi dữ liệu tem không đổi (prev). */
export function stampFromInput(
  imageId: string,
  input: StampInput,
  by: string,
  at: string,
  prev?: StampCalibration,
): StampCalibration {
  if (input.kind === 'pending_size') {
    const { corners, imageWidth, imageHeight } = input;
    if (!(imageWidth > 0 && imageHeight > 0)) throw new Error('Thiếu kích thước ảnh gốc.');
    const problem = quadProblem(corners, imageWidth, imageHeight);
    if (problem) throw new Error(problem);
    const marked: StampCalibration = {
      imageId,
      status: 'pending_size',
      methodValidated: false,
      imageWidth,
      imageHeight,
      corners: orderCorners(corners, imageWidth, imageHeight),
      method: input.detector ? 'automatic' : 'manual',
      ...(input.detector ? { detector: input.detector } : {}),
      confirmedBy: by,
      confirmedAt: at,
      algoVersion: STAMP_ALGO_VERSION,
    };
    return prev && !prev.invalidatedAt && prev.imageId === imageId && sameStamp(prev, marked) ? prev : marked;
  }
  const next =
    input.kind === 'none'
      ? noStampCalibration({
          imageId,
          reason: input.reason,
          imageWidth: input.imageWidth,
          imageHeight: input.imageHeight,
          by,
          at,
        })
      : buildStampCalibration({
          imageId,
          corners: input.corners,
          size: input.size,
          imageWidth: input.imageWidth,
          imageHeight: input.imageHeight,
          by,
          at,
          detector: input.detector,
          aiProposal: input.aiProposal,
        });
  return prev && !prev.invalidatedAt && prev.imageId === imageId && sameStamp(prev, next) ? prev : next;
}
