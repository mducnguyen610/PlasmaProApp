import {
  applyCaptureRecord,
  applyPhotosRecord,
  previewRecord,
  independentAreaProblem,
  type CaptureRecordInput,
  type CaptureRecordResult,
} from './captureRecord.ts';
import { applyDropCaptureDraft, canAccessCaptureDraft, measureBlocker } from './captureSet.ts';
import { applyFinalizeCriteria, applySaveCriteriaDraft } from '../assessment/criteriaAssessment.ts';
import { parseArea } from '../naming.ts';
import type { CriteriaDraft } from '../assessment/criteriaAssessment.ts';
import type { Account, AppData, CaptureSetDraft } from '../types.ts';

export function readIndependent(draft: CriteriaDraft['independent'], accepting = false) {
  if (!draft) return { value: null, error: null };
  const area = parseArea(draft.areaText);
  if (!area.ok) return { value: null, error: area.error };
  const value = { areaCm2: area.value, method: draft.method, confirmed: accepting || !!draft.confirmedAt };
  const error = independentAreaProblem(value, 'beyond');
  return { value: error ? null : value, error };
}

export type DraftRef = Pick<CaptureSetDraft, 'id' | 'updatedAt'>;

export interface CaptureSaveIds {
  woundId: string;
  setId: string;
  evaluationId: string;
  visitId: string;
  imageIds: string[];
}
/** Mã các bản ghi của một lần lưu lên máy chủ, suy ra từ mã nháp (uuid). null khi mã nháp không có uuid. */
export function captureSaveIds(draftId: string): CaptureSaveIds | null {
  const base = /[0-9a-f]{8}-[0-9a-f-]{27}$/i.exec(draftId)?.[0];
  if (!base) return null;
  const id = (n: number) =>
    base.slice(0, -4) + ((parseInt(base.slice(-4), 16) + n) % 0x10000).toString(16).padStart(4, '0');
  return { woundId: id(1), setId: id(2), evaluationId: id(3), visitId: id(4), imageIds: [5, 6, 7, 8, 9].map(id) };
}
/**
 * Máy chủ nhận bộ ảnh rồi mới nhận phiếu. Mất mạng ở giữa thì bộ ảnh của nháp này đã có nhưng thiếu phiếu.
 * Bỏ bộ đó khỏi dữ liệu tính toán để nháp mở lại và lưu tiếp được. Bộ của nháp khác và bộ đã có phiếu giữ nguyên.
 */
export function withoutHalfSaved(d: AppData, ids: CaptureSaveIds | null): AppData {
  if (!ids || !d.captureSets?.some((s) => s.id === ids.setId && !s.assessmentId)) return d;
  return {
    ...d,
    captureSets: d.captureSets.filter((s) => s.id !== ids.setId),
    images: d.images.filter((i) => i.captureSetId !== ids.setId),
    wounds: d.wounds.filter((w) => w.id !== ids.woundId),
    visits: d.visits?.filter((v) => v.id !== ids.visitId),
  };
}

/** Dựng đúng số đo, nhãn và ảnh tham khảo cho phiếu. Không ghi mã tạm vào kho. */
export function previewCapture(d: AppData, input: CaptureRecordInput, actor: Account, now: string, today: string) {
  if (!input.set) throw new Error('Chưa đủ bộ ảnh.');
  const set = {
    ...input.set,
    id: 'pending-set',
    supporting: input.set.supporting.map((s, i) => ({ ...s, id: 'pending-' + i })),
  };
  const ids = {
    patientId: 'pending-patient',
    researchCode: 'pending',
    woundId: 'pending-wound',
    imageId: 'pending-image',
    evaluationId: 'pending-eval',
  };
  const result = previewRecord(d, { ...input, set }, { actor, now, today, ids });
  if (result.duplicate) throw new Error('Bộ ảnh này đã được lưu.');
  return result;
}

/** Nháp còn đúng bộ ảnh và đúng vết đang lưu. */
function sameShots(
  d: AppData,
  input: CaptureRecordInput,
  result: CaptureRecordResult,
  ref: DraftRef,
  actor: Account | null,
) {
  const dr = d.captureDrafts?.find((x) => x.id === ref.id && x.updatedAt === ref.updatedAt);
  const set = input.set!;
  return dr &&
    canAccessCaptureDraft(d, dr, actor) &&
    dr.patientId === result.patientId &&
    dr.woundId === (input.wound.kind === 'existing' ? result.woundId : null) &&
    dr.shots[set.repSeq - 1]?.capture.captureId === input.photo.capture.captureId &&
    set.supporting.every((s) => dr.shots[s.seq - 1]?.capture.captureId === s.photo.capture.captureId)
    ? dr
    : undefined;
}

/**
 * Lưu bộ ảnh khi chưa điền xong phiếu. Bộ ảnh vào hồ sơ ở trạng thái "Chưa đánh giá", không tạo phiếu chính thức.
 * Phần phiếu đã điền dở chuyển thành phiếu nháp của bộ ảnh này. Nếu lỗi, nháp gốc vẫn còn.
 */
export function applyPhotosOnly(
  d: AppData,
  input: CaptureRecordInput,
  ctx: Parameters<typeof applyCaptureRecord>[2],
  ref: DraftRef,
) {
  if (!input.set || input.labels) throw new Error('Cần đủ bộ ảnh.');
  const result = applyPhotosRecord(d, input, ctx);
  if (result.duplicate) return result;
  const dr = sameShots(d, input, result, ref, ctx.actor);
  if (!dr || dr.shots.length !== input.set.supporting.length + 1)
    throw new Error('Bộ ảnh đã thay đổi. Kiểm tra lại các ảnh.');
  const note = dr.annotation?.captureId === input.photo.capture.captureId ? dr.annotation.criteria : undefined;
  const criteria = note ?? dr.retainedCriteria;
  // Mục diện tích tự ghi theo số đo, không tính là bác sĩ đã trả lời.
  const started = criteria && Object.keys(criteria.entries).some((id) => id !== 'size-area');
  const data = started
    ? applySaveCriteriaDraft(
        result.data,
        { woundId: result.woundId, imageId: result.imageId, visitId: null, criteria },
        { ...ctx, ids: { draftId: 'dr-' + ctx.ids.evaluationId, evaluationId: ctx.ids.evaluationId } },
      ).data
    : result.data;
  return { ...result, data: applyDropCaptureDraft(data, dr.id, ctx.actor) };
}

/** Chỉ trả về trạng thái có cả bộ ảnh và phiếu chính thức. Nếu lỗi, nháp gốc vẫn còn. */
export function applyCompletedCapture(
  d: AppData,
  input: CaptureRecordInput,
  ctx: Parameters<typeof applyCaptureRecord>[2],
  ref: DraftRef,
) {
  if (!input.set || input.labels) throw new Error('Cần đánh giá trên bộ ảnh đại diện.');
  const result = applyCaptureRecord(d, input, ctx);
  if (result.duplicate) {
    const set = d.captureSets?.find((s) => s.representativeImageId === result.imageId);
    const existing = d.evaluations.find(
      (e) => e.id === set?.assessmentId && e.imageId === result.imageId && e.criteria,
    );
    if (!existing) throw new Error('Ảnh đã được lưu trước đó. Kiểm tra lại hồ sơ.');
    return { ...result, evaluationId: existing.id };
  }
  const dr = sameShots(d, input, result, ref, ctx.actor);
  if (
    !dr ||
    measureBlocker(dr) ||
    dr.shots[input.set.repSeq - 1].key !== dr.representativeKey ||
    dr.annotation?.captureId !== input.photo.capture.captureId
  ) {
    throw new Error('Bộ ảnh đã thay đổi. Kiểm tra lại ảnh đại diện và phiếu.');
  }
  const criteria = dr.annotation?.criteria;
  if (!criteria) throw new Error('Điền phiếu đánh giá trước khi lưu.');
  const tmp = applySaveCriteriaDraft(
    result.data,
    {
      woundId: result.woundId,
      imageId: result.imageId,
      visitId: null,
      criteria,
    },
    { ...ctx, ids: { draftId: 'dr-' + ctx.ids.evaluationId, evaluationId: ctx.ids.evaluationId } },
  );
  const done = applyFinalizeCriteria(tmp.data, tmp.draftId, ctx);
  return { ...result, data: applyDropCaptureDraft(done.data, dr.id, ctx.actor), evaluationId: done.evaluationId };
}
