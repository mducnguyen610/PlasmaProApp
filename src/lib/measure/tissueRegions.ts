/**
 * Gán nhãn TỪNG VÙNG MÔ trên một ảnh (mô hạt, mô hoại tử...), để huấn luyện mô-đun phân đoạn mô.
 * Hàm thuần, không phụ thuộc React, chạy được bằng node để kiểm thử (src/lib/measure/tissueRegions.test.ts).
 *
 * Quy ước:
 * - Vùng mô thuộc ẢNH (WoundImage.tissue), không thuộc phiếu đánh giá. Điểm số lâm sàng ở phiếu; nối với nhau qua imageId, woundId, visitId.
 * - Mã mô dùng lại danh mục có sẵn TISSUE_TYPES (clinicalCatalog.ts, mục 9.3), không thêm mã mới. "tissue_unknown" dùng cho
 *   phần bác sĩ đã xem nhưng không xếp được vào bốn loại (gân, xương, dị vật, không rõ), khác với phần chưa gán. Không tính vào tỷ lệ bốn loại mô.
 *   Dịch tiết, dấu hiệu nhiễm trùng ở phiếu, không là vùng.
 * - Mỗi điểm ảnh chỉ thuộc một vùng: vùng gán sau cắt phần trùng của vùng trước (tissueGeometry.ts). Nhãn cũ có thể còn chồng nhau.
 * - Tọa độ chuẩn hóa 0..1 theo ẢNH GỐC (giống đường viền vết, imageLabel.ts), nên phóng to, đổi cỡ màn, mở lại vẫn khớp.
 * - Ba trạng thái: none (chưa gán vùng mô, kể cả ảnh cũ chỉ có viền hoặc tính chất; không tự tạo vùng), draft (đã lưu, chưa xác nhận),
 *   confirmed (bác sĩ xác nhận đúng phiên bản hiện tại). Sửa đa giác hoặc loại mô tăng phiên bản và bỏ xác nhận.
 * - Tập huấn luyện phân đoạn chỉ nhận phiên bản đã xác nhận (segmentationRegions).
 * - Không có AI đoán loại mô. Bác sĩ chọn loại mô rồi vẽ, hoặc chạm để ứng dụng tô phần cùng màu trong viền vết (capture/tissueFill.ts).
 *   source và edited ghi lại cách tạo vùng để lọc khi huấn luyện. Vùng cũ không có source là vẽ tay.
 */
import { TISSUE_TYPES, type TissueCode } from '../assessment/clinicalCatalog.ts';
import type { Point } from '../images/imageLabel.ts';

export type RegionTissue = TissueCode;
/** Bốn loại mô có tỷ lệ trong phiếu đánh giá. Thứ tự hiển thị theo danh mục. */
export const REGION_TISSUES = TISSUE_TYPES.filter((t) => t.code !== 'tissue_unknown') as readonly {
  code: Exclude<TissueCode, 'tissue_unknown'>;
  label: string;
}[];
/** Mọi lựa chọn khi gán vùng: bốn loại mô và phần không xếp được. */
export const REGION_CHOICES: readonly { code: RegionTissue; label: string }[] = [
  ...REGION_TISSUES,
  { code: 'tissue_unknown', label: 'Khác / không rõ' },
];
export const TISSUE_LABEL: Record<RegionTissue, string> = Object.fromEntries(
  REGION_CHOICES.map((t) => [t.code, t.label]),
) as Record<RegionTissue, string>;
/** Màu vẽ từng loại mô trên ảnh (đủ tương phản trên nền da và giường vết; không dùng làm nghĩa lâm sàng). */
export const TISSUE_COLOR: Record<RegionTissue, string> = {
  granulation: '#CF3434',
  epithelial: '#F4B7BE',
  slough: '#EAC459',
  necrotic: '#38251F',
  tissue_unknown: '#7F8DA6',
};

/** draw: vẽ tay. tap: tô từ điểm chạm. rest: tô phần còn lại trong viền vết. mixed: nối từ nhiều cách. */
export type RegionSource = 'draw' | 'tap' | 'rest' | 'mixed';
export interface TissueRegion {
  id: string;
  tissue: RegionTissue;
  polygon: Point[];
  /** Lỗ bên trong vùng, thường là chỗ của loại mô khác. */
  holes?: Point[][];
  source?: RegionSource;
  /** Đã kéo, thêm hoặc xóa điểm sau khi tạo. */
  edited?: boolean;
  /** Mô lẫn lấm tấm, gán theo loại chiếm phần lớn. */
  blend?: boolean;
}
export interface TissueEvent {
  at: string;
  by: string;
  action: 'save' | 'confirm';
  version: number;
  detail: string;
}
/** Nhãn vùng mô của một ảnh. version tăng mỗi lần đổi vùng; confirmedVersion === version nghĩa là phiên bản hiện tại đã xác nhận. */
export interface TissueLabel {
  regions: TissueRegion[];
  version: number;
  updatedAt: string;
  updatedBy: string;
  confirmedVersion?: number;
  confirmedAt?: string;
  confirmedBy?: string;
  history?: TissueEvent[];
}

export type TissueState = 'none' | 'draft' | 'confirmed';

export function tissueState(t: TissueLabel | undefined): TissueState {
  if (!t || t.regions.length === 0) return 'none';
  return t.confirmedVersion === t.version ? 'confirmed' : 'draft';
}

/** Tóm tắt "2 Mô hạt · 1 Mô hoại tử" theo thứ tự danh mục. */
export function tissueSummary(regions: TissueRegion[]): string {
  return REGION_CHOICES.map((t) => ({ t, n: regions.filter((r) => r.tissue === t.code).length }))
    .filter((x) => x.n > 0)
    .map((x) => `${x.n} ${x.t.label}`)
    .join(' · ');
}

const round4 = (x: number) => Math.round(x * 10000) / 10000;

/** Diện tích (tỷ lệ của khung ảnh, 0..1) bằng công thức shoelace. */
export function polygonArea(pts: Point[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const o = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a),
    d2 = o(c, d, b),
    d3 = o(a, b, c),
    d4 = o(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Đa giác tự cắt (hai cạnh không kề nhau cắt nhau). */
export function selfIntersects(pts: Point[]): boolean {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
    }
  }
  return false;
}

/** Diện tích tối thiểu của một vùng: 0,05% khung ảnh (tránh vùng vô tình chạm). */
export const MIN_REGION_AREA = 0.0005;

/** Lỗi của một đa giác, null nếu hợp lệ. */
export function polygonProblem(pts: Point[] | undefined): string | null {
  if (!pts || pts.length < 3) return 'Vùng cần ít nhất 3 điểm.';
  if (pts.some((p) => !Array.isArray(p) || p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])))
    return 'Điểm của vùng không hợp lệ.';
  if (pts.some(([x, y]) => x < 0 || x > 1 || y < 0 || y > 1)) return 'Điểm của vùng nằm ngoài ảnh.';
  if (selfIntersects(pts)) return 'Các cạnh của vùng cắt nhau. Kéo lại điểm để vùng không tự cắt.';
  if (polygonArea(pts) < MIN_REGION_AREA) return 'Vùng quá nhỏ.';
  return null;
}

/** Lỗi của danh sách vùng trước khi lưu; mảng rỗng nghĩa là lưu được. */
export function regionProblems(regions: TissueRegion[]): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  regions.forEach((r, i) => {
    const name = `Vùng ${i + 1}${TISSUE_LABEL[r.tissue] ? ` (${TISSUE_LABEL[r.tissue]})` : ''}`;
    if (!TISSUE_LABEL[r.tissue]) out.push(`${name}: chưa chọn loại mô.`);
    if (!r.id || ids.has(r.id)) out.push(`${name}: mã vùng trùng.`);
    ids.add(r.id);
    const p = polygonProblem(r.polygon);
    if (p) out.push(`${name}: ${p}`);
    else if (r.holes?.some((h) => h.length < 3 || h.some((q) => q.length !== 2 || !q.every((v) => v >= 0 && v <= 1))))
      out.push(`${name}: Lỗ trong vùng không hợp lệ.`);
  });
  return out;
}

const normRegions = (rs: TissueRegion[]) =>
  rs.map((r) => ({
    id: r.id,
    tissue: r.tissue,
    polygon: r.polygon.map(([x, y]) => [round4(x), round4(y)] as Point),
    ...(r.holes?.length ? { holes: r.holes.map((h) => h.map(([x, y]) => [round4(x), round4(y)] as Point)) } : {}),
    ...(r.blend ? { blend: true } : {}),
    ...(r.source ? { source: r.source } : {}),
    ...(r.edited ? { edited: true } : {}),
  }));
/** Hai danh sách vùng giống nhau sau khi làm tròn tọa độ (mở lại rồi không đổi gì thì không coi là thay đổi). */
export const sameRegions = (a: TissueRegion[], b: TissueRegion[]) =>
  JSON.stringify(normRegions(a)) === JSON.stringify(normRegions(b));

/**
 * Áp danh sách vùng mới lên nhãn cũ. Không đổi gì thì trả lại nhãn cũ (không tăng phiên bản).
 * Có đổi thì phiên bản +1 và bỏ xác nhận (phải xác nhận lại mới dùng cho huấn luyện).
 * confirm = true: xác nhận luôn phiên bản vừa lưu (bác sĩ tick "Xác nhận vùng mô" ở Xem lại).
 * Danh sách rỗng mà chưa từng có nhãn: trả undefined (vẫn là "chưa gán vùng mô").
 */
export function applyTissue(
  prev: TissueLabel | undefined,
  regions: TissueRegion[],
  by: string,
  at: string,
  confirm = false,
): TissueLabel | undefined {
  const problems = regionProblems(regions);
  if (problems.length) throw new Error(problems[0]);
  const clean = normRegions(regions);
  if (!prev && clean.length === 0) return undefined;
  const changed = !prev || !sameRegions(prev.regions, clean);
  // Phiên bản mới giữ dấu phiên bản đã xác nhận trước đó (để biết "đã xác nhận phiên bản N"), nhưng chưa xác nhận phiên bản mới.
  let next: TissueLabel =
    prev && !changed
      ? prev
      : {
          ...(prev?.confirmedVersion
            ? { confirmedVersion: prev.confirmedVersion, confirmedAt: prev.confirmedAt, confirmedBy: prev.confirmedBy }
            : {}),
          regions: clean,
          version: (prev?.version ?? 0) + 1,
          updatedAt: at,
          updatedBy: by,
          history: [
            ...(prev?.history ?? []),
            {
              at,
              by,
              action: 'save',
              version: (prev?.version ?? 0) + 1,
              detail: tissueSummary(clean) || 'Bỏ hết vùng mô',
            },
          ],
        };
  if (confirm && next.regions.length > 0 && next.confirmedVersion !== next.version) {
    next = {
      ...next,
      confirmedVersion: next.version,
      confirmedAt: at,
      confirmedBy: by,
      history: [
        ...(next.history ?? []),
        { at, by, action: 'confirm', version: next.version, detail: tissueSummary(next.regions) },
      ],
    };
  }
  return next;
}

/** Vùng dùng cho tập huấn luyện phân đoạn: chỉ khi phiên bản hiện tại đã xác nhận. */
export function segmentationRegions(t: TissueLabel | undefined): TissueRegion[] | null {
  return tissueState(t) === 'confirmed' ? t!.regions : null;
}

/** Mã vùng mới, không trùng trong ảnh. */
export function newRegionId(existing: TissueRegion[]): string {
  let n = existing.length + 1;
  const ids = new Set(existing.map((r) => r.id));
  while (ids.has(`R${n}`)) n++;
  return `R${n}`;
}

/** Hình vùng mặc định khi bắt đầu vẽ: lục giác nhỏ quanh tâm (cx, cy), nằm trong ảnh. */
export function starterPolygon(cx = 0.5, cy = 0.5, r = 0.08): Point[] {
  const c = (v: number) => Math.min(1 - r, Math.max(r, v));
  const x0 = c(cx),
    y0 = c(cy);
  return Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return [round4(x0 + r * Math.cos(a)), round4(y0 + r * Math.sin(a))] as Point;
  });
}

function inRing([px, py]: Point, ring: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i],
      [xj, yj] = ring[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Điểm thuộc vùng, không tính các lỗ. */
export const inRegion = (p: Point, r: Pick<TissueRegion, 'polygon' | 'holes'>) =>
  inRing(p, r.polygon) && !r.holes?.some((h) => inRing(p, h));
export const regionArea = (r: Pick<TissueRegion, 'polygon' | 'holes'>) =>
  polygonArea(r.polygon) - (r.holes ?? []).reduce((n, h) => n + polygonArea(h), 0);
/** Đường vẽ SVG của vùng, dùng với fillRule="evenodd" để chừa lỗ. */
export const regionPath = (r: Pick<TissueRegion, 'polygon' | 'holes'>) =>
  [r.polygon, ...(r.holes ?? [])].map((ring) => `M${ring.map(([x, y]) => `${x},${y}`).join('L')}Z`).join('');

/** Trọng tâm (để đặt tên vùng). */
export function centroid(pts: Point[]): Point {
  const n = pts.length || 1;
  return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
}

/** Chỗ đặt số của vùng: trọng tâm, hoặc điểm sâu nhất bên trong khi trọng tâm rơi vào lỗ hay ra ngoài vùng. */
export function labelPoint(r: Pick<TissueRegion, 'polygon' | 'holes'>): Point {
  const middle = centroid(r.polygon);
  if (r.polygon.length < 3 || inRegion(middle, r)) return middle;
  const xs = r.polygon.map((p) => p[0]),
    ys = r.polygon.map((p) => p[1]);
  const x0 = Math.min(...xs),
    y0 = Math.min(...ys),
    w = Math.max(...xs) - x0,
    h = Math.max(...ys) - y0,
    edge = [r.polygon, ...(r.holes ?? [])].flat();
  let best = middle,
    far = 0;
  for (let i = 0; i < 24 * 24; i++) {
    const p: Point = [x0 + (((i % 24) + 0.5) / 24) * w, y0 + ((Math.floor(i / 24) + 0.5) / 24) * h];
    if (!inRegion(p, r)) continue;
    const d = Math.min(...edge.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1])));
    if (d > far) {
      far = d;
      best = p;
    }
  }
  return best;
}

/**
 * Lớp vùng mô (mask) dựng lại từ đa giác: lưới w x h, mỗi ô là chỉ số mã mô (0 = nền) theo thứ tự REGION_CHOICES (+1).
 * Vùng sau đè vùng trước. Dùng để kiểm tra dữ liệu xuất dựng lại được lớp vùng và khớp vị trí.
 */
export function rasterize(regions: TissueRegion[], w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const codeIndex = (c: RegionTissue) => REGION_CHOICES.findIndex((t) => t.code === c) + 1;
  for (const r of regions) {
    const v = codeIndex(r.tissue);
    for (let y = 0; y < h; y++) {
      const py = (y + 0.5) / h;
      for (let x = 0; x < w; x++) {
        const px = (x + 0.5) / w;
        if (inRegion([px, py], r)) out[y * w + x] = v;
      }
    }
  }
  return out;
}

/** Dữ liệu vùng mô trong tệp xuất nghiên cứu (labels.json). Tọa độ vẫn chuẩn hóa; nhân với image_width, image_height ra điểm ảnh gốc. */
export function tissueExport(t: TissueLabel | undefined) {
  const state = tissueState(t);
  const regions = segmentationRegions(t);
  return {
    tissue_state: state,
    tissue_label_version: t?.version ?? null,
    tissue_confirmed_version: t?.confirmedVersion ?? null,
    tissue_regions: regions
      ? regions.map((r) => ({
          region_id: r.id,
          tissue_code: r.tissue,
          polygon: r.polygon,
          holes: r.holes ?? [],
          source: r.source ?? 'draw',
          edited: !!r.edited,
          mixed_tissue: !!r.blend,
        }))
      : null,
  };
}
