/**
 * Phiếu đánh giá nháp và điền sẵn từ lần khám trước. Hàm thuần, chạy được bằng node.
 *
 * - Nháp nằm ở AppData.evaluationDrafts, tách khỏi evaluations: không tính là lần khám, không đổi ngày khám gần nhất,
 *   không vào biểu đồ hay diễn tiến. Lưu bền cùng dữ liệu nên mở lại được sau khi đóng ứng dụng.
 * - Mỗi bác sĩ có tối đa một nháp cho một vết thương: lưu lại thì cập nhật đúng nháp đó.
 * - Hoàn tất dùng mã đánh giá cấp sẵn khi tạo nháp (evaluationId): bấm hai lần hay thử lại chỉ có một bản ghi chính thức.
 *   Nháp chỉ bị xóa trong cùng lần ghi tạo bản chính thức; lưu lỗi thì nháp còn nguyên.
 * - Điền sẵn chỉ lấy các trường được phép kế thừa (INHERITABLE_FIELDS) của phiếu revPWAT đã xác nhận gần nhất của đúng vết,
 *   khi giá trị còn thuộc danh mục hiện hành. Điểm revPWAT, dịch tiết, nhiễm trùng, đau, tiến triển, ngày tái đánh giá,
 *   ảnh, số đo, ngày khám, người xác nhận luôn thuộc lần hiện tại.
 */
import { canManagePatient } from '../access.ts';
import { assessmentSourceProblem } from '../capture/captureSet.ts';
import { applyLabeledEvaluation } from '../capture/captureRecord.ts';
import {
  CATALOG_VERSION,
  FOLLOW_UP_PLANS,
  isPwatLabels,
  SYMPTOM_SOURCES,
  type AssessmentDraft,
  type AssessmentField,
  type AssessmentLabels,
} from './clinicalCatalog.ts';
import type { Account, AppData, Evaluation, EvaluationDraftRecord } from '../types.ts';

/** Trường được kế thừa từ lần trước: thông tin kế hoạch, ít đổi giữa hai lần khám. Danh sách chờ nhóm chuyên môn duyệt. */
export const INHERITABLE_FIELDS = [
  'symptomSource',
  'followUp',
  'visibleToPatient',
] as const satisfies readonly AssessmentField[];
type Inheritable = (typeof INHERITABLE_FIELDS)[number];

export class DraftError extends Error {}

/** Phiếu chính thức gần nhất của vết (theo thời điểm đánh giá). */
export function lastConfirmed(evaluations: Evaluation[], woundId: string): Evaluation | undefined {
  return evaluations
    .filter((e) => e.woundId === woundId)
    .sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date))[0];
}

const valid: Record<Inheritable, (v: unknown) => boolean> = {
  symptomSource: (v) => SYMPTOM_SOURCES.some((o) => o.code === v),
  followUp: (v) => FOLLOW_UP_PLANS.some((o) => o.code === v),
  visibleToPatient: (v) => typeof v === 'boolean',
};

export interface Prefill {
  fromEvaluationId: string;
  fromDate: string;
  fields: AssessmentField[];
}

/**
 * Giá trị điền sẵn. null khi chưa có phiếu phù hợp (chưa có phiếu, phiếu cũ theo danh mục trước revPWAT, phiếu theo mẫu của khoa):
 * khi đó mở phiếu trống.
 */
export function prefillFrom(
  evaluations: Evaluation[],
  woundId: string,
): { draft: AssessmentDraft; prefill: Prefill } | null {
  const last = lastConfirmed(evaluations, woundId);
  const l: AssessmentLabels | undefined = last?.labels;
  if (!last || last.custom || !isPwatLabels(l)) return null;
  const draft: AssessmentDraft = {};
  const fields: AssessmentField[] = [];
  for (const f of INHERITABLE_FIELDS) {
    const v = (l as unknown as Record<string, unknown>)[f];
    if (valid[f](v)) {
      (draft as Record<string, unknown>)[f] = v;
      fields.push(f);
    }
  }
  return fields.length ? { draft, prefill: { fromEvaluationId: last.id, fromDate: last.date, fields } } : null;
}

/** Nháp hiện có của bác sĩ cho vết thương. */
export function draftOf(
  d: Pick<AppData, 'evaluationDrafts'>,
  woundId: string,
  doctorId: string | undefined,
): EvaluationDraftRecord | undefined {
  // Một vết có thể có nhiều nháp (mỗi nháp một ảnh, một lần khám): lấy nháp mới nhất.
  return draftsOf(d, woundId, doctorId)[0];
}
/** Mọi nháp của một bác sĩ cho một vết, mới nhất trước. */
export function draftsOf(
  d: Pick<AppData, 'evaluationDrafts'>,
  woundId: string,
  doctorId: string | undefined,
): EvaluationDraftRecord[] {
  return (d.evaluationDrafts ?? [])
    .filter((x) => x.woundId === woundId && x.doctorId === doctorId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function guard(d: AppData, woundId: string, actor: Account | null) {
  const fail = (m: string): never => {
    throw new DraftError(m);
  };
  const wound = d.wounds.find((w) => w.id === woundId) ?? fail('Không tìm thấy vết thương.');
  const patient = d.patients.find((p) => p.id === wound.patientId);
  if (!canManagePatient(actor, patient)) fail('Chỉ bác sĩ phụ trách được lưu phiếu đánh giá.');
  if (patient!.archivedAt) fail('Hồ sơ đã lưu trữ, chỉ xem được.');
  if (wound.status === 'closed') fail('Vết thương đã kết thúc theo dõi. Mở lại theo dõi trước khi ghi phiếu mới.');
  return { wound, patient: patient! };
}

/**
 * Lưu nháp (cho phép thiếu trường). Có nháp của bác sĩ cho vết này thì cập nhật đúng nháp đó (giữ mã, mã đánh giá, phần điền sẵn).
 * Chỉ lưu các trường của biểu mẫu; giá trị bác sĩ đã sửa không bị bước điền sẵn ghi đè vì điền sẵn chỉ chạy khi tạo nháp mới.
 */
export function applySaveDraft(
  d: AppData,
  input: {
    woundId: string;
    draft: AssessmentDraft;
    imageId?: string | null;
    visitId?: string | null;
    prefill: Prefill | null;
  },
  ctx: { actor: Account | null; now: string; ids: { draftId: string; evaluationId: string } },
): { data: AppData; draftId: string } {
  const { wound, patient } = guard(d, input.woundId, ctx.actor);
  if (input.imageId && !d.images.some((i) => i.id === input.imageId && i.woundId === wound.id))
    throw new DraftError('Ảnh tham chiếu không thuộc vết thương này.');
  // Ảnh bổ sung của bộ ảnh không làm nguồn đánh giá.
  const srcErr = input.imageId ? assessmentSourceProblem(d, { woundId: wound.id, imageId: input.imageId }) : null;
  if (srcErr) throw new DraftError(srcErr);
  // Lượt khám của phiếu phải thuộc hồ sơ của vết; ảnh đã gắn lượt thì lượt của phiếu theo ảnh.
  if (input.visitId && !(d.visits ?? []).some((v) => v.id === input.visitId && v.patientId === patient.id))
    throw new DraftError('Lần khám không thuộc hồ sơ này.');
  const prev = draftOf(d, wound.id, ctx.actor!.id);
  const rec: EvaluationDraftRecord = prev
    ? {
        ...prev,
        draft: { ...input.draft },
        updatedAt: ctx.now,
        ...(input.imageId !== undefined ? { imageId: input.imageId ?? undefined } : {}),
        ...(input.visitId !== undefined ? { visitId: input.visitId ?? undefined } : {}),
      }
    : {
        id: ctx.ids.draftId,
        evaluationId: ctx.ids.evaluationId,
        woundId: wound.id,
        patientId: patient.id,
        doctorId: ctx.actor!.id,
        createdAt: ctx.now,
        updatedAt: ctx.now,
        draft: { ...input.draft },
        prefill: input.prefill,
        catalogVersion: CATALOG_VERSION,
        ...(input.imageId ? { imageId: input.imageId } : {}),
        ...(input.visitId ? { visitId: input.visitId } : {}),
      };
  if (rec.imageId === undefined) delete rec.imageId;
  if (rec.visitId === undefined) delete rec.visitId;
  const list = d.evaluationDrafts ?? [];
  return {
    data: { ...d, evaluationDrafts: prev ? list.map((x) => (x.id === prev.id ? rec : x)) : [...list, rec] },
    draftId: rec.id,
  };
}

/** Bỏ nháp (giao diện hỏi xác nhận trước). Chỉ người tạo nháp bỏ được. */
export function applyDiscardDraft(d: AppData, draftId: string, actor: Account | null): AppData {
  const rec = (d.evaluationDrafts ?? []).find((x) => x.id === draftId);
  if (!rec) return d;
  if (!actor || rec.doctorId !== actor.id) throw new DraftError('Chỉ bác sĩ tạo nháp được bỏ nháp.');
  return { ...d, evaluationDrafts: (d.evaluationDrafts ?? []).filter((x) => x.id !== draftId) };
}

/**
 * Hoàn tất: kiểm đủ trường bắt buộc (applyLabeledEvaluation kiểm lại), tạo đúng một phiếu chính thức với mã cấp sẵn, xóa nháp.
 * Đã có phiếu cùng mã (bấm lần hai, gửi lại) thì chỉ xóa nháp còn sót, không tạo thêm.
 */
export function applyFinalizeDraft(
  d: AppData,
  draftId: string,
  input: { labels: AssessmentLabels; imageId?: string },
  ctx: { actor: Account | null; now: string; today: string },
): { data: AppData; evaluationId: string; duplicate: boolean } {
  const rec =
    (d.evaluationDrafts ?? []).find((x) => x.id === draftId) ??
    (() => {
      throw new DraftError('Không tìm thấy phiếu nháp.');
    })();
  if (!ctx.actor || rec.doctorId !== ctx.actor.id) throw new DraftError('Chỉ bác sĩ tạo nháp được hoàn tất.');
  const rest = (d.evaluationDrafts ?? []).filter((x) => x.id !== draftId);
  if (d.evaluations.some((e) => e.id === rec.evaluationId))
    return { data: { ...d, evaluationDrafts: rest }, evaluationId: rec.evaluationId, duplicate: true };
  guard(d, rec.woundId, ctx.actor);
  const next = applyLabeledEvaluation(
    d,
    {
      woundId: rec.woundId,
      ...(input.imageId ? { imageId: input.imageId } : {}),
      ...(rec.visitId ? { visitId: rec.visitId } : {}),
      labels: input.labels,
    },
    { ...ctx, id: rec.evaluationId },
  );
  return { data: { ...next, evaluationDrafts: rest }, evaluationId: rec.evaluationId, duplicate: false };
}
