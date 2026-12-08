/**
 * 09/12/2026 (chọn vị trí thống nhất): vị trí vết dùng chung cho tạo vết, sửa vị trí và luồng chụp vết mới. Hàm thuần, chạy được bằng node.
 * - Danh mục giải phẫu là BODY_REGIONS, SIDES (clinicalCatalog.ts). Trái, phải luôn tính theo người bệnh.
 * - Mô tả thêm (không bắt buộc) để phân biệt hai vết cùng vị trí, ví dụ "mu bàn tay", "cách mắt cá 3 cm".
 * - Trùng vị trí với vết có sẵn của cùng hồ sơ: bác sĩ mở vết cũ, hoặc tạo mã vết mới kèm mô tả phân biệt (bắt buộc khi trùng).
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { locationProblem, locationText, type LocationCode } from './clinicalCatalog.ts';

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
