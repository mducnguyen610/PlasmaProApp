// @ts-ignore TS5097
import { applyCaptureRecord, previewRecord, independentAreaProblem, type CaptureRecordInput } from './captureRecord.ts';
// @ts-ignore TS5097
import { applyDropCaptureDraft, canAccessCaptureDraft, measureBlocker } from './captureSet.ts';
// @ts-ignore TS5097
import { applyFinalizeCriteria, applySaveCriteriaDraft } from './criteriaAssessment.ts';
// @ts-ignore TS5097
import { parseArea } from './naming.ts';
import type { CriteriaDraft } from './criteriaAssessment.ts';
import type { Account, AppData, CaptureSetDraft } from './types.ts';

export function readIndependent(draft: CriteriaDraft['independent'], accepting = false) {
  if (!draft) return { value: null, error: null };
  const area = parseArea(draft.areaText);
  if (!area.ok) return { value: null, error: area.error };
  const value = { areaCm2: area.value, method: draft.method, confirmed: accepting || !!draft.confirmedAt };
  const error = independentAreaProblem(value, 'beyond');
  return { value: error ? null : value, error };
}

export type DraftRef = Pick<CaptureSetDraft, 'id' | 'updatedAt'>;

/** Dựng đúng số đo, nhãn và ảnh tham khảo cho phiếu. Không ghi mã tạm vào kho. */
export function previewCapture(d: AppData, input: CaptureRecordInput, actor: Account, now: string, today: string) {
  if (!input.set) throw new Error('Chưa đủ bộ ảnh.');
  const set = { ...input.set, id: 'pending-set', supporting: input.set.supporting.map((s, i) => ({ ...s, id: 'pending-' + i })) };
  const ids = { patientId: 'pending-patient', researchCode: 'pending', woundId: 'pending-wound', imageId: 'pending-image', evaluationId: 'pending-eval' };
  const result = previewRecord(d, { ...input, set }, { actor, now, today, ids });
  if (result.duplicate) throw new Error('Bộ ảnh này đã được lưu.');
  return result;
}

/** Chỉ trả về trạng thái có cả bộ ảnh và phiếu chính thức. Nếu lỗi, nháp gốc vẫn còn. */
export function applyCompletedCapture(d: AppData, input: CaptureRecordInput, ctx: Parameters<typeof applyCaptureRecord>[2], ref: DraftRef) {
  if (!input.set || input.labels) throw new Error('Cần đánh giá trên bộ ảnh đại diện.');
  const result = applyCaptureRecord(d, input, ctx);
  if (result.duplicate) {
    const set = d.captureSets?.find(s => s.representativeImageId === result.imageId);
    const existing = d.evaluations.find(e => e.id === set?.assessmentId && e.imageId === result.imageId && e.criteria);
    if (!existing) throw new Error('Ảnh đã được lưu trước đó. Kiểm tra lại hồ sơ.');
    return { ...result, evaluationId: existing.id };
  }
  const dr = d.captureDrafts?.find(x => x.id === ref.id && x.updatedAt === ref.updatedAt);
  const rep = input.photo.capture.captureId;
  if (!dr || !canAccessCaptureDraft(d, dr, ctx.actor) || measureBlocker(dr) ||
      dr.patientId !== result.patientId || dr.woundId !== (input.wound.kind === 'existing' ? result.woundId : null) ||
      dr.shots[input.set.repSeq - 1]?.key !== dr.representativeKey ||
      dr.shots[input.set.repSeq - 1]?.capture.captureId !== rep || dr.annotation?.captureId !== rep ||
      input.set.supporting.some(s => dr.shots[s.seq - 1]?.capture.captureId !== s.photo.capture.captureId)) {
    throw new Error('Bộ ảnh đã thay đổi. Kiểm tra lại ảnh đại diện và phiếu.');
  }
  const criteria = dr.annotation?.criteria;
  if (!criteria) throw new Error('Điền phiếu đánh giá trước khi lưu.');
  const tmp = applySaveCriteriaDraft(result.data, {
    woundId: result.woundId, imageId: result.imageId, visitId: null, criteria,
  }, { ...ctx, ids: { draftId: 'dr-' + ctx.ids.evaluationId, evaluationId: ctx.ids.evaluationId } });
  const done = applyFinalizeCriteria(tmp.data, tmp.draftId, ctx);
  return { ...result, data: applyDropCaptureDraft(done.data, dr.id, ctx.actor), evaluationId: done.evaluationId };
}
