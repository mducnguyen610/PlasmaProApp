/**
 * 16/12/2026 (buổi làm việc với bệnh viện 15/12/2026, mục IV, V, IX): bộ ảnh của một vết trong một lần khám.
 * Hàm thuần, chạy được bằng node.
 *
 * - Mỗi bộ có đúng 5 ảnh hợp lệ, đúng một ảnh đại diện; các ảnh còn lại là ảnh hỗ trợ.
 * - Chỉ ảnh đại diện được hiệu chuẩn, đo và gán nhãn. Không chép tọa độ, viền, vùng mô, hiệu chuẩn sang ảnh hỗ trợ.
 * - Bộ chưa xác nhận lưu vẫn là nháp, không vào hồ sơ, biểu đồ, phiếu đánh giá. Nháp tự lưu sau mỗi ảnh hợp lệ, mở lại đúng ngữ cảnh.
 * - Đổi ảnh đại diện sau khi đã đo: kết quả cũ ở lại với ảnh cũ (lịch sử), ảnh mới không thừa kế; phải xác nhận lại.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { canManagePatient } from './access.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { confirmedArea, indepArea } from './visits.ts';
import type { Account, AppData, CaptureSet, CaptureSetDraft, CaptureShot, ShotEvent, WoundImage } from './types.ts';

// Không chuyển các kết quả lấy từ ảnh sang ảnh mới. Giữ thông tin vết và quan sát nhập tay.
export function retainClinicalEntries(criteria: NonNullable<CaptureSetDraft['retainedCriteria']>) {
  const entries = { ...criteria.entries };
  for (const [id, entry] of Object.entries(entries)) {
    if (['size-area', 'size-length', 'size-width'].includes(id) ||
        (entry.source && ['region_estimate', 'measure_confirmed', 'geometry', 'tissue_label', 'ai_suggested'].includes(entry.source))) {
      delete entries[id];
    }
  }
  return { ...criteria, entries, independent: undefined, ack: undefined, tissueReason: undefined,
    reviewAfterRetake: criteria.step > 0 || criteria.reviewAfterRetake, step: 0 };
}

export function matchingCoverage(draft: CaptureSetDraft) {
  const value = draft.coverage;
  return value && draft.shots.length === SET_MAX && value.captureIds.length === SET_MAX &&
    draft.shots.every((s,i) => s.capture.captureId === value.captureIds[i]) ? value : undefined;
}

export const SET_MIN = 5;
export const SET_RECOMMENDED = 5;
export const SET_MAX = 5;

export class CaptureSetError extends Error {}
const fail = (m: string): never => { throw new CaptureSetError(m); };

export type SetStage = 'empty' | 'ready' | 'full';
/** 0: chưa chụp; 1..4: lưu nháp hoặc chụp thêm; 5: đủ, sang Xem lại bộ ảnh. */
export function setStage(n: number): SetStage {
  if (n <= 0) return 'empty';
  if (n < SET_MAX) return 'ready';
  return 'full';
}
export const counterText = (n: number) => `${n}/${SET_MAX} ảnh`;
export const canFinish = (n: number) => Number.isInteger(n) && n >= SET_MIN && n <= SET_MAX;

/** Thêm ảnh hợp lệ. Không có ảnh thứ 6. */
export function addShot(dr: CaptureSetDraft, shot: CaptureShot, now: string): CaptureSetDraft {
  if (dr.shots.length >= SET_MAX) fail(`Bộ ảnh đã đủ ${SET_MAX} ảnh. Chụp lại hoặc xóa một ảnh để thay.`);
  if (dr.shots.some((s) => s.key === shot.key)) return dr;
  return { ...dr, coverage: undefined, shots: [...dr.shots, shot], history: [...dr.history, { at: now, action: 'add', key: shot.key }], updatedAt: now };
}

/** Chụp lại: chỉ thay ảnh đã chọn, và chỉ gọi khi ảnh mới đã hợp lệ. Ảnh cũ giữ trong lịch sử. Ảnh đại diện được thay thì phải chọn lại. */
export function replaceShot(dr: CaptureSetDraft, key: string, shot: CaptureShot, now: string): CaptureSetDraft {
  const i = dr.shots.findIndex((s) => s.key === key);
  if (i < 0) fail('Không tìm thấy ảnh cần chụp lại.');
  const old = dr.shots[i];
  const shots = dr.shots.slice();
  shots[i] = shot;
  const ev: ShotEvent = { at: now, action: 'replace', key: shot.key, oldKey: old.key, oldUri: old.uri };
  return { ...dr, coverage: undefined, shots, coverKey: dr.coverKey === key ? shot.key : dr.coverKey, representativeKey: dr.representativeKey === key ? null : dr.representativeKey, history: [...dr.history, ev], updatedAt: now };
}

/** Xóa một ảnh. Xóa ảnh đại diện thì phải chọn lại. */
export function removeShot(dr: CaptureSetDraft, key: string, now: string): CaptureSetDraft {
  const old = dr.shots.find((s) => s.key === key) ?? fail('Không tìm thấy ảnh cần xóa.');
  return {
    ...dr, coverage: undefined, coverKey: dr.coverKey === key ? undefined : dr.coverKey, shots: dr.shots.filter((s) => s.key !== key), representativeKey: dr.representativeKey === key ? null : dr.representativeKey,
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

// Các bản cũ chỉ lưu lần khám chọn tại buồng chụp trong lkChon.
export const captureDraftVisit = (dr: Pick<CaptureSetDraft, 'visitId' | 'params'>) =>
  dr.visitId || dr.params.visitId || dr.params.lkChon || 'new';

export function canAccessCaptureDraft(d: Pick<AppData, 'patients' | 'wounds' | 'visits' | 'captureDrafts'>, dr: CaptureSetDraft, actor: Account | null) {
  if (!actor || actor.role !== 'doctor' || actor.id !== dr.by || actor.locked || actor.pendingApproval) return false;
  const visit = captureDraftVisit(dr);
  if ((dr.params.lkChon && dr.params.lkChon !== visit) || (dr.params.lanKham === 'moi' && visit !== 'new')) return false;
  if (d.captureDrafts?.some(x => (x.id === dr.id || x.scope === dr.scope) &&
    (x.by !== dr.by || x.patientId !== dr.patientId || x.woundId !== dr.woundId || captureDraftVisit(x) !== visit))) return false;
  if (!dr.patientId) return !dr.woundId && visit === 'new' && dr.params.bn === 'moi';
  const p = d.patients.find(x => x.id === dr.patientId);
  if (!p || !canManagePatient(actor, p) || p.archivedAt) return false;
  if (dr.woundId && !d.wounds.some(w => w.id === dr.woundId && w.patientId === p.id && w.status !== 'closed')) return false;
  if (visit !== 'new' && !d.visits?.some(v => v.id === visit && v.patientId === p.id)) return false;
  return (!dr.params.bn || dr.params.bn === p.id) && (!dr.params.woundId || dr.params.woundId === dr.woundId) &&
    (!dr.params.visitId || dr.params.visitId === dr.visitId);
}

/** Tự lưu nháp: thay nháp cùng ngữ cảnh (không tạo bản trùng). Nháp rỗng thì xóa. */
export function applySaveCaptureDraft(d: AppData, dr: CaptureSetDraft, actor: Account | null): AppData {
  if (!actor || actor.role !== 'doctor' || actor.id !== dr.by || actor.locked || actor.pendingApproval) fail('Chỉ bác sĩ đang chụp được lưu nháp bộ ảnh.');
  if (!canAccessCaptureDraft(d, dr, actor)) fail('Không có quyền lưu nháp trong hồ sơ hoặc lần khám này.');
  const rest = (d.captureDrafts ?? []).filter((x) => x.id !== dr.id && x.scope !== dr.scope);
  return { ...d, captureDrafts: dr.shots.length ? [...rest, dr] : rest };
}

/** Bỏ nháp (sau khi bác sĩ xác nhận, hoặc sau khi lưu bộ ảnh). */
export function applyDropCaptureDraft(d: AppData, id: string, actor?: Account | null): AppData {
  const list = d.captureDrafts ?? [];
  const dr = list.find((x) => x.id === id);
  if (!dr) return d;
  // 16/12/2026 (review PR 101, VII): chỉ bác sĩ tạo nháp được bỏ nháp (khi có người thực hiện; dọn sau khi lưu bộ ảnh do chính luồng chụp gọi).
  if (actor !== undefined && !canAccessCaptureDraft(d, dr, actor)) fail('Chỉ bác sĩ tạo nháp được bỏ nháp bộ ảnh này.');
  return { ...d, captureDrafts: list.filter((x) => x.id !== id) };
}

// ---- Bộ ảnh đã lưu ----
export const setOf = (d: Pick<AppData, 'captureSets'>, id: string | undefined | null) => (id ? (d.captureSets ?? []).find((s) => s.id === id) : undefined);
export const setOfImage = (d: Pick<AppData, 'captureSets' | 'images'>, imageId: string) => {
  const im = d.images.find((i) => i.id === imageId);
  return im?.captureSetId ? setOf(d, im.captureSetId) : undefined;
};
// Phiếu của bộ đã thay chỉ được xem lại. Đổi đại diện trong cùng bộ vẫn cho phép xác nhận lại.
export function isHistoricalSource(d: Pick<AppData, 'images' | 'captureSets'>, source: { imageId?: string | null; captureSetId?: string | null }) {
  const image = source.imageId ? d.images.find(i => i.id === source.imageId) : undefined;
  return !!image?.replacedBy || image?.status === 'excluded' || setOf(d, source.captureSetId ?? image?.captureSetId)?.status === 'replaced';
}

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
 * Không mất ảnh nào. 16/12/2026 (review PR 101, VII): chỉ bác sĩ phụ trách hồ sơ (không khóa, không chờ duyệt) được đổi.
 */
function editableSet(d: AppData, setId: string, imageId: string, actor: Account | null) {
  const set = setOf(d, setId) ?? fail('Không tìm thấy bộ ảnh.');
  const patient = d.patients.find((p) => p.id === set.patientId);
  if (!canManagePatient(actor, patient)) fail('Chỉ bác sĩ phụ trách hồ sơ được đổi ảnh đại diện.');
  if (patient?.archivedAt) fail('Hồ sơ đã lưu trữ, chỉ xem được.');
  if (set.status !== 'complete') fail('Bộ ảnh đã được thay, chỉ xem được.');
  if (!set.imageIds.includes(imageId)) fail('Ảnh không thuộc bộ ảnh này.');
  const target = d.images.find((i) => i.id === imageId);
  if (!target || !usable(target)) fail('Ảnh đã bị loại hoặc thay thế, không dùng làm ảnh đại diện.');
  if (!target || target.captureSetId !== set.id || target.patientId !== set.patientId || target.woundId !== set.woundId ||
    target.visitId !== set.visitId || !d.wounds.some(w => w.id === set.woundId && w.patientId === set.patientId) ||
    d.visits?.some(v => v.id === set.visitId && v.patientId !== set.patientId)) fail('Ảnh không khớp hồ sơ, vết thương hoặc lần khám.');
  return set;
}

/** Chỉ thay ảnh bìa. Giữ nguyên nguồn đo, lịch sử và phiếu của bộ. */
export function applyDisplayCover(d: AppData, setId: string, imageId: string, actor: Account | null): AppData {
  const set = editableSet(d, setId, imageId, actor);
  return { ...d, images: d.images.map(i => i.captureSetId === set.id && set.imageIds.includes(i.id)
    ? { ...i, displayCover: i.id === imageId } : i) };
}

export function applyChangeRepresentative(d: AppData, setId: string, imageId: string, ctx: { actor: Account | null; now: string }): AppData {
  const { actor, now } = ctx;
  const set = editableSet(d, setId, imageId, actor);
  if (set.representativeImageId === imageId) return d;
  if (d.images.find(i=>i.id===imageId)?.capture?.referenceOnly) fail('Ảnh tham khảo thiếu tem không dùng để đo.');
  const from = set.representativeImageId;
  const fromImg = d.images.find((i) => i.id === from);
  const measured = !!fromImg && hasGeometry(fromImg);
  const next: CaptureSet = {
    ...set, representativeImageId: imageId, updatedAt: now,
    repHistory: [...(set.repHistory ?? []), { at: now, by: actor!.id, from, to: imageId }],
    ...(measured || set.assessmentId ? { needsReconfirm: true } : {}),
  };
  const out: AppData = {
    ...d,
    captureSets: (d.captureSets ?? []).map((s) => (s.id === setId ? next : s)),
    images: d.images.map((i) => {
      if (i.id === imageId) return { ...i, setRole: 'representative' as const };
      // Ảnh đại diện cũ: giữ nguyên số đo, nhãn làm lịch sử; không còn là nguồn số đo của lần khám.
      if (i.id === from) return { ...i, setRole: 'supporting' as const, researchReady: false };
      return i;
    }),
  };
  return applyRefreshReconfirm(out, setId, now);
}

/** Ảnh còn dùng được trong bộ: chưa bị loại (Không sử dụng), chưa bị thay bằng ảnh chụp lại. */
const usable = (im: Pick<WoundImage, 'status' | 'replacedBy'>) => im.status !== 'excluded' && !im.replacedBy;

/** Số đo hợp lệ của ảnh: diện tích bác sĩ xác nhận (ảnh nằm trọn khung) hoặc số đo độc lập (ảnh một phần). */
export const hasConfirmedMeasure = (im: WoundImage | undefined) => !!im && (confirmedArea(im) !== null || indepArea(im) !== null);

/**
 * 16/12/2026 (review PR 101, P0-01): những gì còn phải xác nhận lại sau khi đổi ảnh đại diện.
 * - 'measure': ảnh đại diện trước đó có số đo hợp lệ mà ảnh đại diện hiện hành chưa có (tem, đường viền, hướng ảnh chưa đủ);
 *   hoặc ảnh trước đó đã đánh dấu (đường viền, vùng mô, chưa có số đo) mà ảnh hiện hành chưa đánh dấu.
 * - 'assessment': bộ có phiếu chính thức mà phiếu còn gắn ảnh khác ảnh đại diện hiện hành.
 * Rỗng là đã xác nhận đủ.
 */
export function reconfirmReasons(d: Pick<AppData, 'images' | 'evaluations'>, set: CaptureSet): ('measure' | 'assessment')[] {
  const out: ('measure' | 'assessment')[] = [];
  const rep = d.images.find((i) => i.id === set.representativeImageId);
  // Ảnh đại diện trước có số đo hợp lệ: ảnh hiện hành phải có số đo hợp lệ. Ảnh trước chỉ có đường viền, vùng mô (chưa có số đo):
  // ảnh hiện hành phải được đánh dấu lại (có đường viền hoặc vùng mô).
  const prev = (set.repHistory ?? []).map((h) => d.images.find((i) => i.id === h.from));
  if (prev.some(hasConfirmedMeasure) ? !hasConfirmedMeasure(rep) : prev.some((i) => !!i && hasGeometry(i)) && !(rep && hasGeometry(rep))) out.push('measure');
  if (set.assessmentId) {
    const ev = d.evaluations.find((e) => e.id === set.assessmentId);
    if (!ev || ev.imageId !== set.representativeImageId) out.push('assessment');
  }
  return out;
}

/** Đặt lại cờ cần xác nhận lại theo đúng lý do còn lại (không xóa chỉ vì ảnh mới có dữ liệu hình học). */
export function applyRefreshReconfirm(d: AppData, setId: string, now: string): AppData {
  const set = setOf(d, setId);
  if (!set || !set.needsReconfirm) return d;
  if (reconfirmReasons(d, set).length) return d;
  return { ...d, captureSets: (d.captureSets ?? []).map((s) => (s.id === setId ? { ...s, needsReconfirm: false, updatedAt: now } : s)) };
}
/** Giữ tên cũ cho chỗ gọi trước đây: chỉ bỏ cờ khi không còn lý do. */
export const applyReconfirmSet = applyRefreshReconfirm;

/**
 * 16/12/2026 (review PR 101, P0-02): kiểm tra tập trung nguồn ảnh của phiếu đánh giá (nháp, lưu nháp, hoàn tất).
 * Ảnh thuộc bộ ảnh phải là ảnh đại diện HIỆN HÀNH của bộ đang dùng, đúng bệnh nhân, vết thương, lần khám, bộ đủ 1 đến 5 ảnh hợp lệ.
 * Ảnh bổ sung chỉ để xem tham khảo. Ảnh cũ chưa có bộ ảnh (dữ liệu trước 16/12/2026) giữ logic cũ.
 * Trả về lý do từ chối, hoặc null.
 */
export function assessmentSourceProblem(d: Pick<AppData, 'images' | 'captureSets' | 'wounds'>, x: { woundId: string; imageId: string; visitId?: string | null }): string | null {
  const im = d.images.find((i) => i.id === x.imageId);
  if (!im) return 'Không tìm thấy ảnh.';
  if (im.woundId !== x.woundId) return 'Ảnh được chọn không thuộc vết thương này.';
  if (d.wounds.some(w => w.id === x.woundId && w.patientId !== im.patientId)) return 'Ảnh không khớp bệnh nhân của vết thương.';
  if (x.visitId && im.visitId && im.visitId !== x.visitId) return 'Ảnh thuộc lần khám khác.';
  if (!usable(im)) return 'Ảnh đã bị loại hoặc đã được thay, không dùng để đánh giá.';
  if (!im.captureSetId && !im.setRole) return null;
  if (im.setRole === 'supporting') return 'Ảnh bổ sung chỉ để xem tham khảo. Muốn dùng ảnh này để đo và đánh giá, đổi ảnh đại diện của bộ ảnh trước.';
  const set = setOf(d, im.captureSetId) ?? null;
  if (!set) return 'Không tìm thấy bộ ảnh của ảnh này.';
  const wound = d.wounds.find((w) => w.id === x.woundId);
  if (set.status !== 'complete') return 'Bộ ảnh đã được thay bằng bộ chụp lại, chỉ xem được.';
  if (set.woundId !== x.woundId || (wound && set.patientId !== wound.patientId)) return 'Bộ ảnh không thuộc vết thương này.';
  if (x.visitId && set.visitId !== x.visitId) return 'Ảnh thuộc lần khám khác.';
  if (set.visitId !== im.visitId || im.patientId !== set.patientId) return 'Ảnh không khớp bệnh nhân hoặc lần khám của bộ ảnh.';
  if (new Set(set.imageIds).size !== set.imageIds.length) return 'Bộ ảnh có mã ảnh trùng nhau.';
  if (set.imageIds.some(id => {
    const member = d.images.find(i => i.id === id);
    return member && (member.patientId !== set.patientId || member.woundId !== set.woundId ||
      member.visitId !== set.visitId || member.captureSetId !== set.id);
  })) return 'Bộ ảnh có ảnh không khớp hồ sơ, vết thương hoặc lần khám.';
  const valid = set.imageIds.filter((id) => { const i = d.images.find((y) => y.id === id); return !!i && usable(i) && i.captureSetId === set.id; });
  const minimum = im.capture?.framing ? SET_MIN : 1; // Bộ ảnh trước 22/12 vẫn đọc và đánh giá được.
  if (valid.length < minimum || valid.length > SET_MAX) return `Bộ ảnh cần ${minimum === SET_MAX ? SET_MAX : '1 đến 5'} ảnh hợp lệ (hiện có ${valid.length}).`;
  if (!set.imageIds.includes(im.id)) return 'Ảnh không thuộc bộ ảnh.';
  if (set.representativeImageId !== im.id || im.setRole !== 'representative') return 'Ảnh đại diện của bộ đã đổi. Cập nhật nguồn ảnh sang ảnh đại diện hiện hành trước khi tiếp tục.';
  return null;
}

/** Đo, hiệu chuẩn, gán nhãn: chỉ ảnh đại diện hiện hành của bộ; ảnh cũ chưa có bộ giữ như trước. */
export function markSourceProblem(d: Pick<AppData, 'images' | 'captureSets' | 'wounds'>, imageId: string): string | null {
  const im = d.images.find((i) => i.id === imageId);
  if (!im) return 'Không tìm thấy ảnh.';
  if (!im.captureSetId && !im.setRole) return null;
  if (im.setRole === 'supporting') return 'Ảnh bổ sung không đo, không gán nhãn. Muốn dùng ảnh này, đổi ảnh đại diện của bộ ảnh trước.';
  return assessmentSourceProblem(d, { woundId: im.woundId, imageId });
}

/** Ảnh đại diện hiện hành của bộ (nguồn đo, gán nhãn, đánh giá). */
export const representativeOf = (d: Pick<AppData, 'images'>, set: CaptureSet) => d.images.find((i) => i.id === set.representativeImageId);

/** Phiếu chính thức đang có hiệu lực của bộ. */
export const activeAssessment = (d: Pick<AppData, 'evaluations'>, set: CaptureSet) => (set.assessmentId ? d.evaluations.find((e) => e.id === set.assessmentId) : undefined);

/** Nháp phiếu đang tiếp tục của bộ (tối đa một). */
export const setDraft = (d: Pick<AppData, 'evaluationDrafts' | 'images'>, set: CaptureSet) =>
  (d.evaluationDrafts ?? []).find((x) => !!x.criteria && (x.captureSetId === set.id || (!!x.imageId && set.imageIds.includes(x.imageId))));

export type SetAssessmentState = 'none' | 'draft' | 'done' | 'reconfirm';
/** 16/12/2026 (review PR 101, P0-03): nút của bộ ảnh: Đánh giá vết thương, Tiếp tục đánh giá, Xem/Chỉnh sửa đánh giá, Cần xác nhận lại. */
export function setAssessmentState(d: Pick<AppData, 'evaluations' | 'evaluationDrafts' | 'images'>, set: CaptureSet, doctorId?: string): SetAssessmentState {
  if (set.needsReconfirm && set.assessmentId) return 'reconfirm';
  const dr = setDraft(d, set);
  if (dr && (!doctorId || dr.doctorId === doctorId)) return 'draft';
  if (set.assessmentId) return set.needsReconfirm ? 'reconfirm' : 'done';
  return 'none';
}

/** Gắn phiếu đánh giá chính thức vào bộ ảnh của lần khám (mỗi bộ một phiếu có hiệu lực), rồi tính lại cờ xác nhận lại. */
export function applyLinkAssessment(d: AppData, setId: string | undefined | null, evaluationId: string, now: string): AppData {
  const set = setOf(d, setId);
  if (!set) return d;
  if (set.assessmentId && set.assessmentId !== evaluationId) fail('Bộ ảnh đã có phiếu đánh giá đang có hiệu lực.');
  const linked = { ...d, captureSets: (d.captureSets ?? []).map((s) => (s.id === set.id ? { ...s, assessmentId: evaluationId, updatedAt: now } : s)) };
  return applyRefreshReconfirm(linked, set.id, now);
}
