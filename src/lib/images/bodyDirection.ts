/**
 * Hướng cơ thể trên ảnh: mốc hỏi bác sĩ theo vị trí vết, suy hướng cho các ảnh cùng bộ theo tem, tên góc chụp theo cơ thể.
 * Hàm thuần, chạy được bằng node. BẢNG MỐC LÀ GIÁ TRỊ TẠM, CHỜ BÁC SĨ XÁC NHẬN; sửa ở một chỗ duy nhất là referenceFor.
 */
import type { LocationCode, SiteCode } from '../assessment/clinicalCatalog.ts';
import { normDeg, type HeadMark, type HeadReference, type HeadSource, type Point } from './photoMarks.ts';

/** Tên mốc, dùng cho nhãn mũi tên và tệp xuất. */
export const HEAD_REFERENCE_LABEL: Record<HeadReference, string> = {
  head: 'Đầu',
  vertex: 'Đỉnh đầu',
  shoulder: 'Vai',
  elbow: 'Khuỷu tay',
  wrist: 'Cổ tay',
  hip: 'Hông',
  knee: 'Đầu gối',
  heel: 'Gót chân',
};
export const HEAD_SOURCE_LABEL: Record<HeadSource, string> = {
  doctor: 'Bác sĩ chọn',
  previous_confirmed: 'Bác sĩ xác nhận gợi ý từ ảnh trước',
  stamp: 'Suy từ chiều của tem, bác sĩ không chọn trên ảnh này',
};

const SITE_REFERENCE: Partial<Record<SiteCode, HeadReference>> = {
  // Vai, nách và mấu chuyển lớn nằm ở gốc chi, sát thân: theo phía đầu.
  shoulder: 'head',
  axilla: 'head',
  trochanter: 'head',
  forearm: 'elbow',
  wrist: 'elbow',
  hand: 'wrist',
  finger: 'wrist',
  hand_dorsum: 'wrist',
  palm: 'wrist',
  finger_web: 'wrist',
  lower_leg: 'knee',
  ankle: 'knee',
  heel: 'knee',
  foot: 'heel',
  toe: 'heel',
  foot_dorsum: 'heel',
  sole: 'heel',
  foot_medial: 'heel',
  foot_lateral: 'heel',
  toe_web: 'heel',
};

/** Mốc cho vị trí vết. Ở tay, chân là khớp kế tiếp về phía thân, vì chi đặt xoay hướng nào cũng được. */
export function referenceFor(loc: Pick<LocationCode, 'region' | 'site'> | null | undefined): HeadReference {
  if (!loc) return 'head';
  const own = SITE_REFERENCE[loc.site];
  if (own) return own;
  if (loc.region === 'head_neck') return 'vertex';
  if (loc.region === 'upper_limb') return 'shoulder';
  if (loc.region === 'lower_limb') return 'hip';
  return 'head';
}

/** Ảnh lưu trước 02/01/2027 chỉ hỏi phía đầu. */
export const headReference = (h: { reference?: HeadReference }): HeadReference => h.reference ?? 'head';
/** "phía đầu bệnh nhân", "phía cổ tay". */
export const towards = (r: HeadReference) =>
  r === 'head' ? 'phía đầu bệnh nhân' : `phía ${HEAD_REFERENCE_LABEL[r].toLowerCase()}`;

type Turned = {
  capture?: {
    width?: number;
    height?: number;
    framing?: { mode?: string; readings?: { centers: readonly (readonly number[])[] }[] };
  };
};

/** Chiều của tem trên ảnh (độ), đi từ hàng A sang hàng C. null khi không đúng một tem đọc được. */
export function stampTurn(im: Turned): number | null {
  const c = im.capture;
  const readings = c?.framing?.readings;
  // Nhiều tem thì không biết tem nào của ảnh này ứng với tem nào của ảnh kia.
  if (c?.framing?.mode !== 'standard' || readings?.length !== 1 || !c.width || !c.height) return null;
  const at = readings[0].centers;
  if (at.length !== 9) return null;
  const middle = (i: number) => [0, 1].map((k) => (at[i][k] + at[i + 1][k] + at[i + 2][k]) / 3);
  const [a, z] = [middle(0), middle(6)];
  const dx = (z[0] - a[0]) * c.width,
    dy = (z[1] - a[1]) * c.height;
  return Math.hypot(dx, dy) < 1 ? null : (Math.atan2(dx, -dy) * 180) / Math.PI;
}

/** Hướng của ảnh khác trong cùng bộ, suy từ ảnh bác sĩ đã chọn. Cùng một tem dán trên da nên tem xoay bao nhiêu thì hướng xoay bấy nhiêu. */
export function headByStamp(from: Turned & { head?: HeadMark }, to: Turned): HeadMark | undefined {
  const a = stampTurn(from),
    b = stampTurn(to);
  if (!from.head || a === null || b === null) return undefined;
  return { ...from.head, deg: normDeg(from.head.deg + b - a), source: 'stamp' };
}

const SIDE: Record<string, Point> = { 'Từ trên': [0, -1], 'Từ phải': [1, 0], 'Từ dưới': [0, 1], 'Từ trái': [-1, 0] };

/** Tên góc chụp theo cơ thể, ví dụ "Từ phía cổ tay". undefined với ảnh chính diện hoặc chưa có hướng. */
export function bodyView(view: string | undefined, head: HeadMark | undefined): string | undefined {
  const side = view ? SIDE[view] : undefined;
  if (!side || !head) return undefined;
  const turn = normDeg((Math.atan2(side[0], -side[1]) * 180) / Math.PI - head.deg);
  const mark = towards(headReference(head));
  if (turn <= 45 || turn >= 315) return `Từ ${mark}`;
  if (turn >= 135 && turn <= 225) return `Từ phía ngược với ${HEAD_REFERENCE_LABEL[headReference(head)].toLowerCase()}`;
  return `Từ bên ${turn < 180 ? 'phải' : 'trái'}, khi ${mark} ở trên`;
}
