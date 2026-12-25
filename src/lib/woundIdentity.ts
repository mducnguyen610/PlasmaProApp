/**
 * Tên vết cho bác sĩ khi một hồ sơ có nhiều vết giống tên nhau. Hàm thuần, chạy được bằng node.
 * Thứ tự phân biệt: vị trí và mô tả, ngày bắt đầu của chính vết, rồi ngày của ảnh gần nhất.
 * Không trả về mã vết. Mã chỉ dùng để liên kết dữ liệu (woundDisplayName giữ cho vai trò khác).
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { woundShortName } from './woundLocation.ts';
// @ts-ignore TS5097
import { locationProblem, type LocationCode } from './clinicalCatalog.ts';
// @ts-ignore TS5097
import { isOtherSite } from './woundSites.ts';

type W = { id: string; patientId: string; location: string; locationCode?: LocationCode; startDate?: string };
type Located = { location?: string | null; locationCode?: LocationCode };

/** Vết đã có vị trí: có chữ đã lưu (gồm hồ sơ cũ nhập tay) hoặc mã vị trí hợp lệ. */
export function hasWoundLocation(w: Located): boolean {
  if (typeof w.location === 'string' && w.location.trim()) return true;
  return !!w.locationCode && !locationProblem(w.locationCode) && !isOtherSite(w.locationCode.site);
}

const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
export const startText = (w: Pick<W, 'startDate'>) => (w.startDate ? 'Bắt đầu ' + dmy(w.startDate) : 'Chưa ghi ngày bắt đầu');

type Photo = { woundId: string; captureDate: string; status?: string; replacedBy?: string };
export type WoundSource<T extends W = W> = { wounds: T[]; images?: Photo[] };

export interface WoundIdentity {
  /** Vị trí, bên và mô tả. */
  name: string;
  /** Phần cần thêm để phân biệt, null khi tên đã đủ. */
  mark: string | null;
  /** Các vết trùng cả tên lẫn ngày bắt đầu: cần đối chiếu ảnh hoặc bổ sung mô tả. */
  twins: string[];
}

const lastPhotoDate = (images: Photo[], id: string) => images.reduce((last, im) =>
  im.woundId === id && im.status !== 'excluded' && !im.replacedBy && im.captureDate > last ? im.captureDate : last, '');

/** So tên: hồ sơ nhập tay cũ có thể thừa khoảng trắng hoặc khác hoa thường. Chỉ dùng để so, không đổi chữ hiển thị. */
const sameKey = (name: string) => name.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi');

export function woundIdentity<T extends W>(w: T, { wounds, images }: WoundSource<T>): WoundIdentity {
  const name = woundShortName(w);
  const key = sameKey(name);
  const same = wounds.filter((x) => x.id !== w.id && x.patientId === w.patientId && sameKey(woundShortName(x)) === key);
  if (!same.length) return { name, mark: null, twins: [] };
  const day = (x: T) => (x.startDate ?? '').slice(0, 10);
  const twins = same.filter((x) => day(x) === day(w)).map((x) => x.id);
  if (!twins.length || !images) return { name, twins, mark: startText(w) };
  const last = lastPhotoDate(images, w.id);
  return { name, twins, mark: startText(w) + (last ? ' · Ảnh gần nhất ' + dmy(last) : ' · Chưa có ảnh') };
}

/** Một dòng: "Gót chân phải · Bắt đầu 17/12/2026". */
export function doctorWoundName<T extends W>(w: T, source: WoundSource<T>): string {
  const { name, mark } = woundIdentity(w, source);
  return mark ? `${name} · ${mark}` : name;
}
