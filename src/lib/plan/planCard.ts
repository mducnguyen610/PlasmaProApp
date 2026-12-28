/**
 * Hồ sơ vết, phác đồ một chạm: trạng thái thẻ phác đồ đặt trên thẻ vết thương và đầu hồ sơ vết. Hàm thuần, chạy được bằng node.
 *
 * Thứ tự ưu tiên của một vết:
 * 1. Có phiên bản đang có hiệu lực (đang áp dụng, tạm dừng, hết hạn): hiện phiên bản đó, buổi kế tiếp và ngày bắt đầu của bản chờ áp dụng.
 * 2. Chỉ có bản chờ áp dụng (chưa tới ngày): hiện ngày bắt đầu áp dụng.
 * 3. Có bản nháp biểu mẫu của bác sĩ (planDrafts) hoặc phiên bản nháp cũ (status 'draft'): "Tiếp tục bản nháp".
 * 4. Không có gì: "Tạo phác đồ".
 * Phác đồ đã kết thúc không còn là phác đồ đang dùng: vết về trạng thái 4 (thẻ ghi phác đồ gần nhất đã kết thúc).
 *
 * Bệnh nhân chỉ thấy phiên bản bác sĩ đã xác nhận (không nháp, không bản chờ), không có nút tạo. Nháp chỉ bác sĩ phụ trách thấy.
 * Hồ sơ lưu trữ hoặc bác sĩ không phụ trách: chỉ xem, không tạo, không tiếp tục nháp.
 */
import { protocolsOfWound } from './planLifecycle.ts';
import { inEffectVersion } from './planVersion.ts';
import type { AppData, PlanDraftRecord, PlanStatus, TreatmentPlan } from '../types.ts';

export type PlanCardState =
  | {
      kind: 'active';
      protocolId: string;
      title: string;
      version: TreatmentPlan;
      status: PlanStatus;
      startDate: string;
      endDate: string;
      next: { date: string; time?: string } | null;
      pendingFrom?: string;
      ackNeeded: boolean;
    }
  | { kind: 'scheduled'; protocolId: string; title: string; version: TreatmentPlan; startsOn: string }
  | { kind: 'draft'; draftId?: string; legacyPlanId?: string; updatedAt: string }
  | { kind: 'none'; endedTitle?: string };

export interface PlanCardOpts {
  viewer: 'doctor_owner' | 'doctor_other' | 'patient';
  doctorId?: string;
  archived?: boolean;
  /** Ngày phiên kế tiếp (đã tính từ lịch phiên), nếu có. */
  nextSlotDate?: string | null;
}

export function planDraftOf(
  d: Pick<AppData, 'planDrafts'>,
  woundId: string,
  doctorId: string | undefined,
): PlanDraftRecord | undefined {
  return (d.planDrafts ?? []).find((x) => x.woundId === woundId && x.doctorId === doctorId);
}

export function planCardState(
  d: Pick<AppData, 'plans' | 'planDrafts'>,
  patientId: string,
  woundId: string,
  o: PlanCardOpts,
): PlanCardState {
  const patientView = o.viewer === 'patient';
  const views = protocolsOfWound(d.plans, patientId, woundId);
  const open = views.find((v) => v.open);
  const eff = inEffectVersion(d.plans, patientId, woundId, { patientView });
  if (open && eff && eff.protocolId === open.protocolId && eff.status !== 'ended') {
    return {
      kind: 'active',
      protocolId: open.protocolId,
      title: open.title,
      version: eff,
      status: eff.status,
      startDate: open.startDate,
      endDate: eff.endDate,
      next: o.nextSlotDate
        ? { date: o.nextSlotDate, ...(eff.timeWindow?.from ? { time: eff.timeWindow.from } : {}) }
        : null,
      ...(open.pending && !patientView ? { pendingFrom: open.pending.effectiveFrom ?? open.pending.startDate } : {}),
      ackNeeded: !!eff.confirmed && !eff.patientAckAt,
    };
  }
  if (open?.pending && !patientView) {
    return {
      kind: 'scheduled',
      protocolId: open.protocolId,
      title: open.title,
      version: open.pending,
      startsOn: open.pending.effectiveFrom ?? open.pending.startDate,
    };
  }
  if (o.viewer === 'doctor_owner' && !o.archived) {
    const draft = planDraftOf(d, woundId, o.doctorId);
    if (draft) return { kind: 'draft', draftId: draft.id, updatedAt: draft.updatedAt };
    const legacy = d.plans
      .filter((p) => p.patientId === patientId && p.woundId === woundId && p.status === 'draft')
      .sort((a, b) => b.version - a.version)[0];
    if (legacy) return { kind: 'draft', legacyPlanId: legacy.id, updatedAt: legacy.editedAt };
  }
  const ended = views.find((v) => !v.open);
  return { kind: 'none', ...(ended ? { endedTitle: ended.title } : {}) };
}

/** Nút của thẻ: chỉ bác sĩ phụ trách, hồ sơ chưa lưu trữ, được tạo hoặc tiếp tục nháp. */
export function planCardAction(
  s: PlanCardState,
  o: Pick<PlanCardOpts, 'viewer' | 'archived'>,
): 'view' | 'create' | 'resume' | null {
  if (s.kind === 'active' || s.kind === 'scheduled') return 'view';
  const canEdit = o.viewer === 'doctor_owner' && !o.archived;
  if (s.kind === 'draft') return canEdit ? 'resume' : null;
  return canEdit ? 'create' : null;
}

export class PlanDraftError extends Error {}

/** Lưu (tạo hoặc ghi đè) bản nháp biểu mẫu phác đồ của bác sĩ cho một vết. Không tạo phiên bản, không đổi vòng đời phác đồ. */
export function applySavePlanDraft(
  d: AppData,
  input: { patientId: string; woundId: string; form: Record<string, unknown> },
  ctx: { actor: { id: string; role: string } | null; now: string; id: string },
): { data: AppData; draftId: string } {
  const fail = (m: string): never => {
    throw new PlanDraftError(m);
  };
  const p = d.patients.find((x) => x.id === input.patientId) ?? fail('Không tìm thấy hồ sơ.');
  const w = d.wounds.find((x) => x.id === input.woundId);
  if (!w || w.patientId !== p.id) fail('Vết thương không thuộc hồ sơ này.');
  if (!ctx.actor || ctx.actor.role !== 'doctor' || p.doctorId !== ctx.actor.id)
    fail('Chỉ bác sĩ phụ trách được lưu nháp phác đồ.');
  if (p.archivedAt) fail('Hồ sơ đã lưu trữ, chỉ xem được.');
  const list = d.planDrafts ?? [];
  const prev = list.find((x) => x.woundId === input.woundId && x.doctorId === ctx.actor!.id);
  const rec: PlanDraftRecord = prev
    ? { ...prev, form: input.form, updatedAt: ctx.now }
    : {
        id: ctx.id,
        patientId: p.id,
        woundId: input.woundId,
        doctorId: ctx.actor!.id,
        createdAt: ctx.now,
        updatedAt: ctx.now,
        form: input.form,
      };
  return {
    data: { ...d, planDrafts: prev ? list.map((x) => (x.id === prev.id ? rec : x)) : [...list, rec] },
    draftId: rec.id,
  };
}

/** Bỏ bản nháp (sau khi lưu phác đồ thật, hoặc bác sĩ bỏ nháp). Chỉ chủ bản nháp. */
export function applyDiscardPlanDraft(d: AppData, woundId: string, actorId: string | undefined): AppData {
  const list = d.planDrafts ?? [];
  if (!list.some((x) => x.woundId === woundId && x.doctorId === actorId)) return d;
  return { ...d, planDrafts: list.filter((x) => !(x.woundId === woundId && x.doctorId === actorId)) };
}
