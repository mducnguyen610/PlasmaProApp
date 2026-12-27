/**
 * 30/11/2026 (FR7, FR8): điều kiện bắt đầu một phiên trên máy giả lập (thay cho thao tác bấm trên máy). Hàm thuần, chạy được bằng node.
 * Kiểm lại ngay trước lúc bắt đầu, kể cả khi máy còn giữ cấu hình của lần nạp trước:
 * - Cấu hình máy đang giữ phải là lần nạp đã ACK gần nhất trên chính máy này, của chính hồ sơ này, không có lần gửi mới hơn chưa xác nhận
 *   (resolveSessionLink).
 * - Phiên bản máy đang giữ phải là phiên bản đang áp dụng của đúng vết, đã đọc, gia hạn đã đọc nếu đã qua ngày kết thúc cũ,
 *   không bị bác sĩ hủy hay hoãn hôm nay, đúng máy được giao (loadBlocker).
 * Không thêm quy tắc lâm sàng mới (khung giờ, số lần, liều): các quy tắc đó vẫn do máy và phác đồ của bác sĩ quyết định.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node; Metro và tsc vẫn phân giải đúng tệp.
import { localDay } from './course.ts';
// @ts-ignore TS5097
import { LINK_ISSUE_TEXT, resolveSessionLink } from './patientSessions.ts';
// @ts-ignore TS5097
import { activeVersionOf, loadBlocker } from './planVersion.ts';
import type { DeviceLinkLog, SessionChange, SymptomReport, TreatmentPlan, Wound } from './types.ts';

export interface StartCheckData {
  plans: TreatmentPlan[];
  wounds: Pick<Wound, 'id' | 'patientId'>[];
  patients: { id: string; deviceId?: string }[];
  devices: { id: string; patientId?: string }[];
  deviceLinks?: DeviceLinkLog[];
  sessionChanges?: SessionChange[];
  reports?: SymptomReport[];
}

export function startBlocker(
  d: StartCheckData,
  actor: { role: string; locked: boolean; patientId?: string } | null | undefined,
  input: { patientId: string; woundId?: string; deviceId: string; now: string },
): string | null {
  if (!input.woundId) return 'Chưa chọn vết thương. Hãy chọn buổi điều trị ở “Trang chủ” rồi nạp phác đồ.';
  const r = resolveSessionLink({ links: d.deviceLinks ?? [], plans: d.plans, patientId: input.patientId, deviceId: input.deviceId, startedAt: input.now, woundId: input.woundId });
  if (!r.link) return `${LINK_ISSUE_TEXT[r.issue ?? 'no_load']}. Hãy nạp phác đồ trước khi bắt đầu.`;
  const why = loadBlocker(d, actor, { patientId: input.patientId, woundId: input.woundId, planId: r.link.planId!, deviceId: input.deviceId, today: localDay(input.now), changes: d.sessionChanges });
  if (!why) return null;
  // Nói "phác đồ cũ" thay cho số phiên bản; chỉ khi máy thật sự giữ bản không còn áp dụng.
  return activeVersionOf(d.plans, input.patientId, input.woundId)?.id === r.link.planId ? why : `Máy đang giữ phác đồ cũ. ${why}`;
}

/**
 * 30/11/2026 (FR10, FR15, FR18): trường gắn kèm một báo cáo lúc gửi. Sự cố thiết bị lưu mã máy bệnh nhân đang giữ lúc báo; đã bị thu
 * hồi máy (không giữ máy nào) thì để trống, hiện là "chưa xác định", không gán cho máy đã giao người khác. Bất thường vết chỉ nhận vết
 * thuộc hồ sơ. Báo cáo cũ không có mã máy vẫn đọc được (chưa xác định).
 */
export function reportTarget(
  d: { patients: { id: string; deviceId?: string }[]; wounds: Pick<Wound, 'id' | 'patientId'>[]; plans?: TreatmentPlan[] },
  r: { patientId: string; kind: SymptomReport['kind']; woundId?: string; planId?: string },
): Pick<SymptomReport, 'deviceId' | 'woundId' | 'planId' | 'protocolId'> {
  if (r.kind === 'wrong_wound') {
    const plan = d.plans?.find((p) => p.id === r.planId);
    if (!plan || plan.patientId !== r.patientId) throw new Error('Không tìm thấy phác đồ này trong hồ sơ của bạn.');
    return { woundId: plan.woundId, planId: plan.id, protocolId: plan.protocolId };
  }
  if (r.woundId && d.wounds.find((w) => w.id === r.woundId)?.patientId !== r.patientId) throw new Error('Vết thương không thuộc hồ sơ này.');
  const held = d.patients.find((p) => p.id === r.patientId)?.deviceId;
  return { deviceId: r.kind === 'device' ? held : undefined, woundId: r.kind === 'symptom' ? r.woundId : undefined };
}
