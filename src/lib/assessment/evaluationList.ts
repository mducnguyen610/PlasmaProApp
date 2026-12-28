import type { AppData, Patient, Wound } from '../types';
import {
  isHistoricalSource,
  assessmentSourceProblem,
  reconfirmReasons,
  setAssessmentState,
  setDraft,
} from '../capture/captureSet.ts';
import { localDay } from '../plan/course.ts';
import { areaChange, previousOf } from './criteriaAssessment.ts';
import { methodOfArea, methodWarning } from '../wound/visits.ts';

export type EvaluationRow = {
  key: string;
  patient: Patient;
  wound: Wound;
  date: string;
  at: string;
  activityAt: string;
  visit?: string;
  state: 'none' | 'draft' | 'reconfirm' | 'done';
  imageId?: string;
  action:
    | { kind: 'read'; id: string }
    | { kind: 'measure'; imageId: string }
    | { kind: 'form'; imageId?: string; visitId?: string; nhap?: string; sua?: string };
};

/** Một việc cho mỗi bộ đang dùng. Phiếu lưu và nháp chỉnh sửa là hai bản khác nhau. */
export function evaluationList(data: AppData, doctorId?: string) {
  const rows: EvaluationRow[] = [];
  if (!doctorId) return rows;
  const patients = new Map(data.patients.filter((p) => p.doctorId === doctorId && !p.archivedAt).map((p) => [p.id, p]));
  const wounds = new Map(data.wounds.map((w) => [w.id, w]));
  const visits = new Map(data.visits?.map((v) => [v.id, v]));
  const images = new Map(data.images.map((im) => [im.id, im]));
  const context = (id: string, owner?: string, visitId?: string) => {
    const wound = wounds.get(id);
    const patient = wound && patients.get(wound.patientId);
    const visit = visitId ? visits.get(visitId) : undefined;
    if (!wound || !patient || (owner && owner !== patient.id) || (visit && visit.patientId !== patient.id)) return;
    return { patient, wound, visit: visit?.code, at: visit?.startedAt };
  };
  const sets = new Map(data.captureSets?.map((s) => [s.id, s]));
  const pending = new Set<string>();
  const bound = new Set<string>();
  for (const set of data.captureSets ?? []) {
    const { woundId, visitId, representativeImageId: imageId } = set;
    const ctx = context(woundId, set.patientId, visitId);
    if (!ctx || ctx.wound.status === 'closed' || set.status !== 'complete') continue;
    const image = images.get(imageId);
    if (
      !image ||
      image.patientId !== set.patientId ||
      image.captureSetId !== set.id ||
      assessmentSourceProblem(data, { woundId, visitId, imageId })
    )
      continue;
    const draft = setDraft(data, set);
    if (draft && (draft.doctorId !== doctorId || draft.woundId !== woundId || draft.patientId !== set.patientId))
      continue;
    if (draft) bound.add(draft.id);
    const state = set.needsReconfirm ? 'reconfirm' : setAssessmentState(data, set, doctorId);
    if (state === 'done') continue;
    if (state === 'reconfirm' && set.assessmentId) pending.add(set.assessmentId);
    const at = set.capturedAt ?? ctx.at ?? image.capturedAt ?? set.createdAt;
    rows.push({
      ...ctx,
      key: 'bo-' + set.id,
      state,
      at,
      imageId,
      activityAt: draft?.updatedAt ?? set.updatedAt ?? set.createdAt,
      date: set.capturedAt || ctx.at ? localDay(at) : image.captureDate,
      action:
        state === 'reconfirm' && reconfirmReasons(data, set).includes('measure')
          ? { kind: 'measure', imageId }
          : { kind: 'form', imageId, visitId, nhap: draft?.id, sua: set.assessmentId },
    });
  }
  // Giữ nháp từ luồng đánh giá trực tiếp hoặc ảnh cũ, không tạo thêm việc từ từng ảnh lẻ.
  for (const d of data.evaluationDrafts ?? []) {
    if (d.doctorId !== doctorId || bound.has(d.id) || d.captureSetId || isHistoricalSource(data, d)) continue;
    const im = d.imageId ? images.get(d.imageId) : undefined;
    if (im?.captureSetId || (im && (im.patientId !== d.patientId || im.woundId !== d.woundId))) continue;
    const ctx = context(d.woundId, d.patientId, d.visitId ?? im?.visitId);
    if (!ctx || ctx.wound.status === 'closed') continue;
    const at = ctx.at ?? d.updatedAt;
    rows.push({
      ...ctx,
      key: 'nhap-' + d.id,
      state: 'draft',
      at,
      imageId: d.imageId,
      activityAt: d.updatedAt,
      date: localDay(at),
      action: { kind: 'form', nhap: d.id },
    });
  }
  for (const e of data.evaluations) {
    const ctx = context(e.woundId, e.patientId, e.visitId);
    if (!ctx || pending.has(e.id)) continue;
    const set = sets.get(e.criteria?.captureSetId ?? images.get(e.imageId ?? '')?.captureSetId ?? '');
    const at = (set?.patientId === ctx.patient.id && set.woundId === e.woundId ? set.capturedAt : undefined) ?? ctx.at;
    rows.push({
      ...ctx,
      key: e.id,
      state: 'done',
      imageId: e.imageId ?? e.criteria?.imageId ?? undefined,
      activityAt: e.updatedAt ?? e.evaluatedAt ?? e.createdAt ?? e.date,
      at: at ?? e.evaluatedAt ?? e.date,
      date: at ? localDay(at) : e.date,
      action: { kind: 'read', id: e.id },
    });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
}

/**
 * Số đo của một phiếu đã lưu cho danh sách: diện tích và mức thay đổi so với lần trước. Chỉ là số, không kết luận tiến triển.
 * first: chưa có lần trước. change rỗng khi thiếu số đo hoặc hai lần dùng phương pháp đo khác nhau.
 */
export function savedArea(data: AppData, id: string, at: string) {
  const e = data.evaluations.find((x) => x.id === id);
  const area = e?.areaCm2 ?? null;
  if (!e || area === null) return { area: null, change: '', first: false };
  const image = data.images.find((x) => x.id === (e.imageId ?? e.criteria?.imageId));
  const prev = previousOf(data, e.woundId, image, at, e.visitId);
  const method = e.criteria?.areaMethod?.trim() || (image ? methodOfArea(image) : undefined);
  const line = areaChange(prev, area, at);
  const change =
    (line.kind === 'down' || line.kind === 'up') && !methodWarning(prev.method, method)
      ? `${line.kind === 'down' ? '↓' : '↑'} ${line.under1 ? 'dưới 1' : line.pct}%`
      : '';
  return { area, change, first: !prev.at };
}
