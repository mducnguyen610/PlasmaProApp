/**
 * 09/12/2026 (chọn vị trí thống nhất): vị trí vết dùng chung cho tạo vết, sửa vị trí và luồng chụp vết mới. Hàm thuần, chạy được bằng node.
 * - Danh mục giải phẫu là BODY_REGIONS, SIDES (clinicalCatalog.ts). Trái, phải luôn tính theo người bệnh.
 * - Mô tả thêm (không bắt buộc) để phân biệt hai vết cùng vị trí, ví dụ "mu bàn tay", "cách mắt cá 3 cm".
 * - Trùng vị trí với vết có sẵn của cùng hồ sơ: bác sĩ mở vết cũ, hoặc tạo mã vết mới kèm mô tả phân biệt (bắt buộc khi trùng).
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { locationProblem, locationText, regionOf, type LocationCode } from './clinicalCatalog.ts';

type W = { id: string; patientId: string; code: string; location: string; status: string; locationCode?: LocationCode };

export const DETAIL_MAX = 60;

/** Câu vị trí lưu vào Wound.location: câu theo danh mục, thêm mô tả nếu có. */
export function woundLocationText(loc: LocationCode, detail?: string): string {
  const d = (detail ?? '').trim().replace(/\s+/g, ' ');
  return d ? `${locationText(loc)} · ${d}` : locationText(loc);
}

const norm = (s: string) => s.trim().toLocaleLowerCase('vi').replace(/\s+/g, ' ');

/** Vết của cùng hồ sơ trùng vùng, vị trí và bên (theo mã vị trí; vết cũ chỉ có chữ thì so câu vị trí theo danh mục). */
export function sameLocationWounds<T extends W>(wounds: T[], patientId: string, loc: LocationCode, excludeId?: string): T[] {
  const text = norm(locationText(loc));
  return wounds.filter((w) => w.patientId === patientId && w.id !== excludeId && (w.locationCode
    ? w.locationCode.region === loc.region && w.locationCode.site === loc.site && w.locationCode.side === loc.side
    : norm(w.location).startsWith(text)));
}

/** Lỗi của lựa chọn vị trí trước khi lưu; trùng vị trí thì cần mô tả phân biệt khác mô tả của vết trùng. */
export function woundLocationProblem<T extends W>(loc: Partial<LocationCode>, detail: string, dupes: T[]): string | null {
  const p = locationProblem(loc);
  if (p) return p;
  const d = detail.trim();
  if (d.length > DETAIL_MAX) return `Mô tả tối đa ${DETAIL_MAX} ký tự.`;
  if (dupes.length) {
    if (!d) return `Vị trí này đã có ${dupes.map((w) => w.code).join(', ')}. Mở vết cũ, hoặc nhập mô tả để phân biệt vết mới.`;
    const text = norm(woundLocationText(loc as LocationCode, d));
    if (dupes.some((w) => norm(w.location) === text)) return 'Mô tả trùng với vết đã có. Nhập mô tả khác để phân biệt.';
  }
  return null;
}

/**
 * 08/12/2026 (chỉnh UI ba nhóm): tên vị trí ngắn để nhận diện vết, ví dụ "Gót chân trái". Lấy từ vị trí đã lưu:
 * có mã vị trí thì ghép vị trí cụ thể và bên (bỏ "Không áp dụng"), kèm mô tả phân biệt nếu có; vết cũ chỉ có chữ thì giữ nguyên câu đã lưu.
 */
export function woundShortName(w: { location: string; locationCode?: LocationCode }): string {
  const loc = w.locationCode;
  if (!loc) return w.location;
  const r = regionOf(loc.region);
  const s = r?.sites.find((x) => x.code === loc.site);
  if (!r || !s) return w.location;
  const side = loc.side === 'left' ? 'trái' : loc.side === 'right' ? 'phải' : loc.side === 'midline' ? 'đường giữa' : '';
  const base = side ? `${s.label} ${side}` : s.label;
  const full = locationText(loc);
  const detail = w.location.startsWith(full) ? w.location.slice(full.length).replace(/^\s*·\s*/, '').trim() : '';
  return detail ? `${base} · ${detail}` : base;
}

/**
 * 09/12/2026: tên hiển thị của vết trong danh sách và đầu hồ sơ vết: "Gót chân trái"; khi cùng bệnh nhân có vết khác cùng vị trí và bên
 * thì thêm mã vết: "Gót chân trái · VT02".
 */
export function woundDisplayName<T extends { id: string; patientId: string; code: string; location: string; locationCode?: LocationCode }>(w: T, wounds: T[]): string {
  const name = woundShortName(w);
  const dup = wounds.some((x) => x.id !== w.id && x.patientId === w.patientId && woundShortName(x) === name);
  return dup ? `${name} · ${w.code}` : name;
}
