/** Lưu một phiên bản phác đồ vào dữ liệu ứng dụng. Kho trên máy và hồ sơ máy chủ dùng chung. Người gọi kiểm quyền trước. */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { CAPABILITIES, SIM_MODEL, capabilitiesFor } from './device/capabilities.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { isOpenStatus } from './planLifecycle.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { openProtocolId, planPhotoCandidates, protocolIdFor } from './planVersion.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { reusableChecks } from './planChecks.ts';
import type { AppData, TreatmentPlan } from './types';

export type PlanInput = Omit<TreatmentPlan, 'id' | 'version' | 'editedAt' | 'editedBy'>;
export function applySavePlan(d: AppData, p: PlanInput, ctx: { planId: string; freshProtocol: string; by: string; now: string; today: string }): AppData {
  // Gói D: đợt điều trị chỉ gắn với vết thương của chính bệnh nhân này.
  if (!p.woundId || d.wounds.find((w) => w.id === p.woundId)?.patientId !== p.patientId) throw new Error('Vết thương không thuộc hồ sơ này.');
  // Giai đoạn B (AU-01): mức năng lượng phải thuộc bảng mức của dòng máy, kể cả khi chưa giao máy. Kiểm cả ở kho, không chỉ ở màn.
  const model = d.devices.find((x) => x.id === d.patients.find((q) => q.id === p.patientId)?.deviceId)?.model;
  const caps = capabilitiesFor(model) ?? CAPABILITIES[SIM_MODEL];
  if (p.doseLevel != null && !caps.energyLevels.includes(p.doseLevel)) throw new Error(`Mức năng lượng phải là một trong ${caps.energyLevels.join(', ')}.`);
  if (p.treatmentMode && !caps.treatmentModes.some((m) => m.value === p.treatmentMode)) throw new Error('Chế độ điều trị không thuộc danh sách của dòng máy.');
  // Đợt điều trị gắn với vết thương: phiên bản đánh số riêng cho từng vết.
  const sameWound = (x: TreatmentPlan) => x.patientId === p.patientId && (x.woundId ?? null) === (p.woundId ?? null);
  const prev = d.plans.filter(sameWound);
  const version = prev.reduce((m, x) => Math.max(m, x.version), 0) + 1;
  if (!p.reason?.trim()) throw new Error('Nhập lý do thay đổi để lưu phiên bản.');
  // CN3 P2, P7: còn phác đồ mở thì nối tiếp phiên bản; không còn thì là phác đồ mới cho đợt khác.
  const open = openProtocolId(d.plans, p.patientId, p.woundId);
  const isNew = !open;
  // Dùng lại câu trả lời trước khi kê chỉ khi liều và tần suất không đổi. Kiểm cả ở kho, không chỉ ở màn.
  if (p.checksFrom !== undefined && reusableChecks(p, d.plans, open, d.wounds.find((w) => w.id === p.woundId), ctx.today)?.version !== p.checksFrom) {
    throw new Error('Liều hoặc tần suất đã đổi. Trả lời lại các câu trước khi kê.');
  }
  let basis: Pick<TreatmentPlan, 'basisImageId' | 'suggestedBasisImageId'> = {};
  if (isNew) {
    // CN3 P1, P3 (AU-06): phác đồ mới cần ảnh của vết chụp hôm nay, chất lượng Đạt, không "Không sử dụng". Không cần AI.
    const candidates = planPhotoCandidates(d.images, p.woundId, ctx.today);
    if (!candidates.length) throw new Error('Chưa tạo được phác đồ mới. Cần ít nhất một ảnh vết thương chụp hôm nay, chất lượng Đạt.');
    if (!p.basisImageId || !candidates.some((c) => c.id === p.basisImageId)) throw new Error('Hãy chọn một ảnh đạt của vết thương, chụp hôm nay.');
    basis = { suggestedBasisImageId: candidates[0].id, basisImageId: p.basisImageId };
  } else {
    // Phiên bản tiếp theo giữ ảnh căn cứ của phác đồ.
    const first = d.plans.filter((x) => x.protocolId === open).sort((a, b) => a.version - b.version)[0];
    basis = { suggestedBasisImageId: first?.suggestedBasisImageId, basisImageId: first?.basisImageId };
  }
  const protocolId = protocolIdFor(d.plans, p.patientId, p.woundId, isNew, () => ctx.freshProtocol);
  // Logic chốt 25/11 (M24): phiên bản mới của phác đồ đang mở có ngày bắt đầu áp dụng. Chưa tới ngày thì chờ (scheduled),
  // phiên bản cũ còn hiệu lực tới ngày đó. Phác đồ mới áp dụng từ ngày bắt đầu.
  const today = ctx.today;
  const effectiveFrom = isNew ? p.startDate : (p.effectiveFrom ?? today);
  if (!isNew && effectiveFrom < today) throw new Error('Ngày bắt đầu áp dụng không được trước hôm nay.');
  if (!isNew && effectiveFrom > p.endDate) throw new Error('Ngày bắt đầu áp dụng phải trong thời gian của phác đồ.');
  const waits = !isNew && p.status === 'active' && effectiveFrom > today;
  // Phiên bản mới luôn chờ bệnh nhân xác nhận đọc lại (AU-04).
  const plan: TreatmentPlan = {
    ...p, ...basis, id: ctx.planId, version, protocolId, patientAckAt: undefined, editedBy: ctx.by, editedAt: ctx.now,
    effectiveFrom, status: waits ? 'scheduled' : p.status, extensions: undefined, statusLog: undefined, supersededBy: undefined,
  };
  // Lưu phiên bản mới, giữ các phiên bản cũ để truy vết (đặc tả 7.1). Áp dụng ngay: phiên bản cũ đang áp dụng, tạm dừng
  // chuyển Kết thúc kèm supersededBy. Chờ áp dụng: chỉ bản chờ cũ (chưa từng áp dụng) bị thay.
  const plans = d.plans.map((x) => {
    if (!sameWound(x) || x.protocolId !== protocolId) {
      return sameWound(x) && isOpenStatus(x.status) && plan.status === 'active' && isNew ? { ...x, status: 'ended' as const } : x;
    }
    if (x.status === 'scheduled') return { ...x, status: 'ended' as const, supersededBy: ctx.planId };
    if (!waits && isOpenStatus(x.status) && (plan.status === 'active' || plan.status === 'paused')) return { ...x, status: 'ended' as const, supersededBy: ctx.planId };
    return x;
  });
  return { ...d, plans: [...plans, plan] };
}
