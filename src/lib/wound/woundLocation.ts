/**
 * Chọn vị trí thống nhất: vị trí vết dùng chung cho tạo vết, sửa vị trí và luồng chụp vết mới. Hàm thuần, chạy được bằng node.
 * - Danh mục giải phẫu là BODY_REGIONS, SIDES (clinicalCatalog.ts). Trái, phải luôn tính theo người bệnh.
 * - Mô tả thêm (không bắt buộc) để phân biệt hai vết cùng vị trí, ví dụ "mu bàn tay", "cách mắt cá 3 cm".
 * - Trùng vị trí với vết có sẵn của cùng hồ sơ: bác sĩ mở vết cũ, hoặc tạo mã vết mới (15/12/2026: không bắt buộc mô tả phân biệt).
 */
import { locationProblem, locationText, regionOf, type LocationCode } from '../assessment/clinicalCatalog.ts';
import { isOtherSite, naturalLocation } from './woundSites.ts';

type W = { id: string; patientId: string; code: string; location: string; status: string; locationCode?: LocationCode };

export const DETAIL_MAX = 60;

/** Câu vị trí lưu vào Wound.location: câu theo danh mục, thêm mô tả nếu có. */
export function woundLocationText(loc: LocationCode, detail?: string): string {
  const d = (detail ?? '').trim().replace(/\s+/g, ' ');
  return d ? `${locationText(loc)} · ${d}` : locationText(loc);
}

const norm = (s: string) => (s ?? '').trim().toLocaleLowerCase('vi').replace(/\s+/g, ' ');

/**
 * Vết của cùng hồ sơ trùng vùng, vị trí và bên (theo mã vị trí; vết cũ chỉ có chữ thì so câu vị trí theo danh mục).
 * Vị trí "Khác" (nhập tay) chỉ trùng khi cùng tên vị trí; mã vị trí không phải khóa định danh: trùng chỉ để cảnh báo.
 */
export function sameLocationWounds<T extends W>(
  wounds: T[],
  patientId: string,
  loc: LocationCode,
  excludeId?: string,
  detail?: string,
): T[] {
  // Vết cũ chỉ có chữ không ghi mặt, số ngón nên so câu vị trí không có hai phần này.
  const text = norm(locationText({ ...loc, surface: undefined, digit: undefined }));
  // Một bên chưa ghi mặt hoặc số ngón (vết cũ) thì vẫn coi là có thể trùng để cảnh báo.
  const same = (a?: string, b?: string) => !a || !b || a === b;
  const full = norm(woundLocationText(loc, detail));
  return wounds.filter(
    (w) =>
      w.patientId === patientId &&
      w.id !== excludeId &&
      (isOtherSite(loc.site)
        ? norm(w.location) === full
        : w.locationCode
          ? w.locationCode.region === loc.region &&
            w.locationCode.site === loc.site &&
            w.locationCode.side === loc.side &&
            same(w.locationCode.surface, loc.surface) &&
            same(w.locationCode.digit, loc.digit)
          : norm(w.location).startsWith(text)),
  );
}

/** Vết ĐANG THEO DÕI trùng vị trí (cảnh báo khi xác nhận vị trí vết mới); vết đã kết thúc theo dõi không tính. */
export function trackedSameLocation<T extends W>(
  wounds: T[],
  patientId: string,
  loc: LocationCode,
  detail?: string,
): T[] {
  return sameLocationWounds(wounds, patientId, loc, undefined, detail).filter((w) => w.status !== 'closed');
}

/**
 * Lỗi của lựa chọn vị trí trước khi lưu.
 * Trùng vị trí với vết có sẵn KHÔNG chặn tạo vết mới (mỗi vết có mã riêng VT01, VT02...); bác sĩ quyết định ở bảng cảnh báo.
 * dupes giữ trong chữ ký để tương thích nơi gọi cũ.
 */
export function woundLocationProblem<T extends W>(
  loc: Partial<LocationCode>,
  detail: string,
  _dupes?: T[],
): string | null {
  const p = locationProblem(loc);
  if (p) return p;
  if (isOtherSite(loc.site) && !detail.trim()) return 'Nhập tên vị trí.';
  if (detail.trim().length > DETAIL_MAX) return `Mô tả tối đa ${DETAIL_MAX} ký tự.`;
  return null;
}

/**
 * Tên vị trí ngắn để nhận diện vết, ví dụ "Gót chân trái". Lấy từ vị trí đã lưu:
 * có mã vị trí thì ghép vị trí cụ thể và bên (bỏ "Không áp dụng"), kèm mô tả phân biệt nếu có; vết cũ chỉ có chữ thì giữ nguyên câu đã lưu.
 */
export function woundShortName(w: { location: string; locationCode?: LocationCode }): string {
  const loc = w.locationCode;
  const location = typeof w.location === 'string' && w.location.trim() ? w.location : 'Chưa ghi vị trí';
  if (!loc) return location;
  const r = regionOf(loc.region);
  const s = r?.sites.find((x) => x.code === loc.site);
  if (!r || !s) return location;
  const full = locationText(loc);
  const detail = location.startsWith(full)
    ? location
        .slice(full.length)
        .replace(/^\s*·\s*/, '')
        .trim()
    : '';
  // Tên tự nhiên dùng chung với màn chọn vị trí (woundSites.naturalLocation); vị trí "Khác" lấy tên đã nhập.
  if (isOtherSite(loc.site)) return naturalLocation(loc, detail || s.label);
  const base = naturalLocation(loc);
  return detail ? `${base} · ${detail}` : base;
}

/**
 * Tên hiển thị của vết trong danh sách và đầu hồ sơ vết: "Gót chân trái"; khi cùng bệnh nhân có vết khác cùng vị trí và bên
 * thì thêm mã vết: "Gót chân trái · VT02".
 */
export function woundDisplayName<
  T extends { id: string; patientId: string; code: string; location: string; locationCode?: LocationCode },
>(w: T, wounds: T[]): string {
  const name = woundShortName(w);
  const dup = wounds.some((x) => x.id !== w.id && x.patientId === w.patientId && woundShortName(x) === name);
  return dup ? `${name} · ${w.code}` : name;
}

/** Tên vết đặt giữa câu của bệnh nhân: "cẳng chân trái". Bệnh nhân nhận ra vết theo vị trí, không theo mã. */
export function woundInline(w: { location: string; locationCode?: LocationCode }): string {
  const name = woundShortName(w);
  return name.charAt(0).toLocaleLowerCase('vi') + name.slice(1);
}
