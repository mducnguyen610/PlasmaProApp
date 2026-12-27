/**
 * 27/12/2026: nhận ra bệnh nhân bằng giới tính, tuổi và chính vết thương, không dùng mã nội bộ. Hàm thuần, chạy được bằng node.
 *
 * - similarRecords: các hồ sơ dễ nhầm với một hồ sơ, để nhắc bác sĩ so ảnh. Chỉ nhắc, không gộp và không tự kết luận trùng người.
 * - recordLabel: một dòng cho chỗ không có sẵn vị trí vết (danh sách máy, nhật ký).
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { patientAge, patientSex, patientTitle } from './patientIdentity.ts';
// @ts-ignore TS5097
import { locationProblem } from './clinicalCatalog.ts';
// @ts-ignore TS5097
import { isOtherSite } from './woundSites.ts';
// @ts-ignore TS5097
import { woundShortName } from './woundLocation.ts';
import type { AppData, Patient, Wound } from './types.ts';

/** Chênh tuổi tối đa để coi là dễ nhầm. Ngưỡng đề xuất, chưa có căn cứ lâm sàng. */
export const SIMILAR_AGE_GAP = 10;
/** Ghi chú nhận diện do bác sĩ đặt. */
export const CUE_MAX = 60;

type Data = Pick<AppData, 'patients' | 'wounds'>;

/** Vùng, vị trí và bên của vết. Vết cũ chưa có mã vị trí thì so theo chữ. */
function placeKey(w: Pick<Wound, 'location' | 'locationCode'>): string {
  const c = w.locationCode;
  if (c && !locationProblem(c) && !isOtherSite(c.site)) return [c.region, c.site, c.side].join('|');
  return woundShortName(w).normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi');
}

const openWounds = (d: Data, patientId: string) => d.wounds.filter((w) => w.patientId === patientId && w.status !== 'closed');

export interface SimilarRecord { patient: Patient; wound: Wound; /** Vết của hồ sơ đang xem trùng vị trí với `wound`. */ own: Wound }

/**
 * Hồ sơ khác của cùng bác sĩ, chưa lưu trữ, có vết đang theo dõi ở cùng vị trí, không khác giới và không chênh tuổi quá SIMILAR_AGE_GAP.
 * Thiếu giới hoặc tuổi thì vẫn coi là dễ nhầm. Truyền `woundId` để chỉ so một vết.
 */
export function similarRecords(d: Data, p: Patient, today: string, woundId?: string): SimilarRecord[] {
  const mine = openWounds(d, p.id).filter((w) => !woundId || w.id === woundId);
  if (!mine.length) return [];
  const places = new Map(mine.map((w) => [placeKey(w), w]));
  const [sex, age] = [patientSex(p), patientAge(p, today)];
  const others = new Map(d.patients.filter((x) => x.id !== p.id && x.doctorId === p.doctorId && !x.archivedAt).map((x) => [x.id, x]));
  const found = new Map<string, SimilarRecord>();
  for (const w of d.wounds) {
    const x = others.get(w.patientId);
    const own = places.get(placeKey(w));
    if (!x || !own || w.status === 'closed' || found.has(x.id)) continue;
    const [xSex, xAge] = [patientSex(x), patientAge(x, today)];
    if (sex && xSex && sex !== xSex) continue;
    if (age !== undefined && xAge !== undefined && Math.abs(age - xAge) > SIMILAR_AGE_GAP) continue;
    found.set(x.id, { patient: x, wound: w, own });
  }
  return [...found.values()];
}

/** "Nam, 68 tuổi · Gót chân trái", nhiều vết thì thêm số vết còn lại. */
export function recordLabel(d: Data, p: Patient | undefined): string {
  if (!p) return patientTitle(p);
  const [first, ...rest] = openWounds(d, p.id);
  return [patientTitle(p), first && woundShortName(first) + (rest.length ? ` và ${rest.length} vết khác` : '')].filter(Boolean).join(' · ');
}

/** Chuẩn hóa ghi chú nhận diện trước khi lưu. */
export function cleanCue(text: string): string {
  const cue = text.trim().replace(/\s+/g, ' ');
  if (cue.length > CUE_MAX) throw new Error(`Ghi chú tối đa ${CUE_MAX} ký tự.`);
  if (/\d{8,}/.test(cue.replace(/[\s.-]/g, ''))) throw new Error('Không ghi số điện thoại hoặc số giấy tờ.');
  return cue;
}
