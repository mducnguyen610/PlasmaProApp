/**
 * 16/12/2026 (buổi làm việc với bệnh viện 15/12/2026, mục IV, V, IX): bộ ảnh 3 đến 5 ảnh của một vết trong một lần khám.
 * Hàm thuần, chạy được bằng node.
 *
 * - Một bộ: 3 đến 5 ảnh hợp lệ, đúng một ảnh đại diện; các ảnh còn lại là ảnh hỗ trợ.
 * - Chỉ ảnh đại diện được hiệu chuẩn, đo và gán nhãn. Không chép tọa độ, viền, vùng mô, hiệu chuẩn sang ảnh hỗ trợ.
 * - Bộ chưa đủ 3 ảnh là nháp: không vào hồ sơ, biểu đồ, phiếu đánh giá. Nháp tự lưu sau mỗi ảnh hợp lệ, mở lại đúng ngữ cảnh.
 * - Đổi ảnh đại diện sau khi đã đo: kết quả cũ ở lại với ảnh cũ (lịch sử), ảnh mới không thừa kế; phải xác nhận lại.
 */
import type { Account, AppData, CaptureSet, CaptureSetDraft, CaptureShot, ShotEvent, WoundImage } from './types.ts';

export const SET_MIN = 3;
export const SET_MAX = 5;

export class CaptureSetError extends Error {}
const fail = (m: string): never => { throw new CaptureSetError(m); };

export type SetStage = 'empty' | 'incomplete' | 'ready' | 'full';
/** 0: chưa chụp; 1..2: chưa đủ (chỉ lưu nháp); 3..4: được Hoàn tất hoặc Chụp thêm; 5: đủ, sang Xem lại bộ ảnh. */
export function setStage(n: number): SetStage {
  if (n <= 0) return 'empty';
  if (n < SET_MIN) return 'incomplete';
  if (n < SET_MAX) return 'ready';
  return 'full';
}
export const counterText = (n: number) => `${n}/${SET_MAX} ảnh`;
export const canFinish = (n: number) => n >= SET_MIN;

/** Thêm ảnh hợp lệ. Không có ảnh thứ 6. */
export function addShot(dr: CaptureSetDraft, shot: CaptureShot, now: string): CaptureSetDraft {
  if (dr.shots.length >= SET_MAX) fail(`Bộ ảnh đã đủ ${SET_MAX} ảnh. Chụp lại hoặc xóa một ảnh để thay.`);
  if (dr.shots.some((s) => s.key === shot.key)) return dr;
  return { ...dr, shots: [...dr.shots, shot], history: [...dr.history, { at: now, action: 'add', key: shot.key }], updatedAt: now };
}

/** Chụp lại: chỉ thay ảnh đã chọn, và chỉ gọi khi ảnh mới đã hợp lệ. Ảnh cũ giữ trong lịch sử. Ảnh đại diện được thay thì phải chọn lại. */
export function replaceShot(dr: CaptureSetDraft, key: string, shot: CaptureShot, now: string): CaptureSetDraft {
  const i = dr.shots.findIndex((s) => s.key === key);
  if (i < 0) fail('Không tìm thấy ảnh cần chụp lại.');
  const old = dr.shots[i];
  const shots = dr.shots.slice();
  shots[i] = shot;
  const ev: ShotEvent = { at: now, action: 'replace', key: shot.key, oldKey: old.key, oldUri: old.uri };
  return { ...dr, shots, representativeKey: dr.representativeKey === key ? null : dr.representativeKey, history: [...dr.history, ev], updatedAt: now };
}

/** Xóa một ảnh. Xuống dưới 3 thì bộ chưa hoàn tất; xóa ảnh đại diện thì phải chọn lại. */
export function removeShot(dr: CaptureSetDraft, key: string, now: string): CaptureSetDraft {
  const old = dr.shots.find((s) => s.key === key) ?? fail('Không tìm thấy ảnh cần xóa.');
  return {
    ...dr, shots: dr.shots.filter((s) => s.key !== key), representativeKey: dr.representativeKey === key ? null : dr.representativeKey,
    history: [...dr.history, { at: now, action: 'remove', key, oldUri: old.uri }], updatedAt: now,
  };
}

export function chooseRepresentative(dr: CaptureSetDraft, key: string, now: string): CaptureSetDraft {
  if (!dr.shots.some((s) => s.key === key)) fail('Ảnh không thuộc bộ ảnh.');
  if (dr.representativeKey === key) return dr;
  return { ...dr, representativeKey: key, history: [...dr.history, { at: now, action: 'representative', key }], updatedAt: now };
}

/** Lý do chưa sang bước Đo và gán nhãn; null là được. */
export function measureBlocker(dr: Pick<CaptureSetDraft, 'shots' | 'representativeKey'>): string | null {
  if (dr.shots.length < SET_MIN) return `Cần tối thiểu ${SET_MIN} ảnh hợp lệ (hiện có ${dr.shots.length}).`;
  if (dr.shots.length > SET_MAX) return `Tối đa ${SET_MAX} ảnh.`;
  if (!dr.representativeKey || !dr.shots.some((s) => s.key === dr.representativeKey)) return 'Chọn một ảnh đại diện.';
  return null;
}

/** Thứ tự trong bộ (1..5) của một ảnh. */
export const seqOf = (dr: Pick<CaptureSetDraft, 'shots'>, key: string) => dr.shots.findIndex((s) => s.key === key) + 1;

export function newDraft(args: { id: string; by: string; scope: string; params: Record<string, string>; patientId: string | null; woundId: string | null; visitId: string | null; now: string }): CaptureSetDraft {
  return { id: args.id, by: args.by, scope: args.scope, params: args.params, patientId: args.patientId, woundId: args.woundId, visitId: args.visitId, shots: [], representativeKey: null, history: [], createdAt: args.now, updatedAt: args.now };
}

/** Khóa ngữ cảnh: bác sĩ, luồng, bệnh nhân, vết (hoặc vị trí, bên của vết mới), lần khám. */
export function draftScope(by: string, p: Record<string, string | undefined>): string {
  const keys = ['luong', 'bn', 'vet', 'vung', 'kv', 'vt', 'ben', 'mt', 'lk', 'thay'];
  return [by, ...keys.map((k) => `${k}=${p[k] ?? ''}`)].join('|');
}

export const draftOf = (d: Pick<AppData, 'captureDrafts'>, scope: string) => (d.captureDrafts ?? []).find((x) => x.scope === scope);
export const draftsBy = (d: Pick<AppData, 'captureDrafts'>, by: string | undefined) => (d.captureDrafts ?? []).filter((x) => x.by === by);

/** Tự lưu nháp: thay nháp cùng ngữ cảnh (không tạo bản trùng). Nháp rỗng thì xóa. */
export function applySaveCaptureDraft(d: AppData, dr: CaptureSetDraft, actor: Account | null): AppData {
  if (!actor || actor.role !== 'doctor' || actor.id !== dr.by) fail('Chỉ bác sĩ đang chụp được lưu nháp bộ ảnh.');
  const rest = (d.captureDrafts ?? []).filter((x) => x.id !== dr.id && x.scope !== dr.scope);
  return { ...d, captureDrafts: dr.shots.length ? [...rest, dr] : rest };
}

/** Bỏ nháp (sau khi bác sĩ xác nhận, hoặc sau khi lưu bộ ảnh). */
export function applyDropCaptureDraft(d: AppData, id: string): AppData {
  const list = d.captureDrafts ?? [];
  if (!list.some((x) => x.id === id)) return d;
  return { ...d, captureDrafts: list.filter((x) => x.id !== id) };
}

// ---- Bộ ảnh đã lưu ----
export const setOf = (d: Pick<AppData, 'captureSets'>, id: string | undefined | null) => (id ? (d.captureSets ?? []).find((s) => s.id === id) : undefined);
export const setOfImage = (d: Pick<AppData, 'captureSets' | 'images'>, imageId: string) => {
  const im = d.images.find((i) => i.id === imageId);
  return im?.captureSetId ? setOf(d, im.captureSetId) : undefined;
};
/** Bộ ảnh đang dùng của vết trong lần khám (bộ đã thay không tính). */
export const visitSet = (d: Pick<AppData, 'captureSets'>, woundId: string, visitId: string | null | undefined) =>
  visitId ? (d.captureSets ?? []).find((s) => s.woundId === woundId && s.visitId === visitId && s.status === 'complete') : undefined;
export const woundSets = (d: Pick<AppData, 'captureSets'>, woundId: string) => (d.captureSets ?? []).filter((s) => s.woundId === woundId && s.status === 'complete');

/** Ảnh của bộ theo thứ tự chụp, kèm vai trò. */
export function setImages(d: Pick<AppData, 'images'>, set: CaptureSet): { image: WoundImage; seq: number; representative: boolean }[] {
  return set.imageIds.map((id, i) => ({ id, i })).flatMap(({ id, i }) => {
    const image = d.images.find((x) => x.id === id);
    return image ? [{ image, seq: image.setSeq ?? i + 1, representative: id === set.representativeImageId }] : [];
  });
}

/** Ảnh hỗ trợ: không cần nhãn, không tính là ảnh thiếu nhãn, không vào tập dữ liệu có nhãn. */
export const isSupporting = (im: Pick<WoundImage, 'setRole'>) => im.setRole === 'supporting';

/** Ảnh đã có dữ liệu hình học (đo, viền, vùng mô, hiệu chuẩn) do bác sĩ nhập. */
export function hasGeometry(im: WoundImage): boolean {
  return !!(im.label?.outline || im.lines || im.tissue || im.stamp || im.dims || im.verification || im.areaCm2 !== null || im.target || im.head);
}

/**
 * Đổi ảnh đại diện của bộ đã lưu. Kết quả đo, gán nhãn của ảnh cũ ở lại với ảnh cũ (lịch sử); ảnh mới không thừa kế hình học.
 * Thông tin lâm sàng không phụ thuộc ảnh (phiếu đánh giá) giữ nguyên nhưng bộ được đánh dấu cần xác nhận lại.
 * Không mất ảnh nào.
 */
export function applyChangeRepresentative(d: AppData, setId: string, imageId: string, ctx: { actor: Account | null; now: string }): AppData {
  const { actor, now } = ctx;
  if (!actor || actor.role !== 'doctor' || actor.locked) fail('Chỉ bác sĩ được đổi ảnh đại diện.');
  const set = setOf(d, setId) ?? fail('Không tìm thấy bộ ảnh.');
  if (set.status !== 'complete') fail('Bộ ảnh đã được thay, chỉ xem được.');
  if (!set.imageIds.includes(imageId)) fail('Ảnh không thuộc bộ ảnh này.');
  if (set.representativeImageId === imageId) return d;
  const from = set.representativeImageId;
  const fromImg = d.images.find((i) => i.id === from);
  const measured = !!fromImg && hasGeometry(fromImg);
  const next: CaptureSet = {
    ...set, representativeImageId: imageId, updatedAt: now,
    repHistory: [...(set.repHistory ?? []), { at: now, by: actor!.id, from, to: imageId }],
    ...(measured || set.assessmentId ? { needsReconfirm: true } : {}),
  };
  return {
    ...d,
    captureSets: (d.captureSets ?? []).map((s) => (s.id === setId ? next : s)),
    images: d.images.map((i) => {
      if (i.id === imageId) return { ...i, setRole: 'representative' as const };
      // Ảnh đại diện cũ: giữ nguyên số đo, nhãn làm lịch sử; không còn là nguồn số đo của lần khám.
      if (i.id === from) return { ...i, setRole: 'supporting' as const, researchReady: false };
      return i;
    }),
  };
}

/** Bỏ cờ cần xác nhận lại khi ảnh đại diện mới đã được đo hoặc bác sĩ xác nhận. */
export function applyReconfirmSet(d: AppData, setId: string, now: string): AppData {
  return { ...d, captureSets: (d.captureSets ?? []).map((s) => (s.id === setId && s.needsReconfirm ? { ...s, needsReconfirm: false, updatedAt: now } : s)) };
}

/** Gắn phiếu đánh giá chính thức vào bộ ảnh của lần khám (mỗi vết mỗi lần khám một phiếu có hiệu lực). */
export function applyLinkAssessment(d: AppData, setId: string | undefined | null, evaluationId: string, now: string): AppData {
  if (!setId || !setOf(d, setId)) return d;
  return { ...d, captureSets: (d.captureSets ?? []).map((s) => (s.id === setId ? { ...s, assessmentId: evaluationId, updatedAt: now } : s)) };
}
