/**
 * Giai đoạn B (AU-04, AU-05): quy tắc phiên bản phác đồ, không phụ thuộc React, chạy được bằng node để kiểm thử.
 *
 * - Phác đồ (protocolId) gồm nhiều phiên bản (TreatmentPlan, id là mã phiên bản). Sửa phác đồ đang có tạo phiên bản mới
 *   cùng protocolId; tạo phác đồ mới cho vết thương thì protocolId mới.
 * - Bệnh nhân phải xác nhận đã đọc phiên bản đang áp dụng (patientAckAt) trước khi nạp liệu trình hay ghi phiên.
 * - Mỗi phiên điều trị ghi kèm mã phiên bản và phác đồ đang áp dụng lúc ghi; phiên cũ không có thì để trống, không suy đoán.
 */
import { localDay } from './course.ts';
import { pendingExtension, runBlocker } from './planLifecycle.ts';
import { awaitsWrongWoundAnswer, WRONG_WOUND_WAITING } from '../wound/wrongWound.ts';
import type {
  DeviceLinkLog,
  DeviceSession,
  SessionChange,
  SymptomReport,
  TreatmentPlan,
  Wound,
  WoundImage,
} from '../types.ts';

/**
 * Phiên bản bác sĩ đã xác nhận, đang áp dụng, nhưng bệnh nhân chưa xác nhận đã đọc; hoặc (logic chốt 25/11, M32) đã gia hạn mà
 * bệnh nhân chưa xác nhận đọc ngày kết thúc mới.
 */
export function needsPatientAck(plan: TreatmentPlan | undefined | null): boolean {
  if (!plan || !plan.confirmed || (plan.status !== 'active' && plan.status !== 'paused')) return false;
  if (plan.status === 'active' && !plan.patientAckAt) return true;
  const last = plan.extensions?.[plan.extensions.length - 1];
  return !!last && !last.ackAt;
}

/** Chỉ phiên bản đang áp dụng, bác sĩ đã xác nhận và bệnh nhân đã xác nhận đọc mới được nạp xuống máy hay ghi phiên. */
export function canLoadPlan(plan: TreatmentPlan | undefined | null): boolean {
  return !!plan && plan.status === 'active' && plan.confirmed && !!plan.patientAckAt;
}

/**
 * Xếp bản mới trước: bản còn mở trước bản đã kết thúc, rồi ngày bắt đầu, số phiên bản, giờ sửa.
 * Không xếp chỉ theo số phiên bản vì trên máy chủ mỗi phác đồ mới đếm lại từ 1.
 */
export function newestPlanFirst(a: TreatmentPlan, b: TreatmentPlan): number {
  const open = (p: TreatmentPlan) => Number(p.status !== 'ended');
  return (
    open(b) - open(a) ||
    b.startDate.localeCompare(a.startDate) ||
    b.version - a.version ||
    (b.editedAt ?? '').localeCompare(a.editedAt ?? '')
  );
}

/** Phiên bản đang áp dụng (đã xác nhận) của một vết thương; phiên bản cao nhất nếu có nhiều. */
export function activeVersionOf(
  plans: TreatmentPlan[],
  patientId: string,
  woundId: string | undefined,
): TreatmentPlan | undefined {
  if (!woundId) return undefined;
  return plans
    .filter((p) => p.patientId === patientId && p.woundId === woundId && p.status === 'active' && p.confirmed)
    .sort((a, b) => b.version - a.version)[0];
}

/**
 * Liên kết phiên với phiên bản phác đồ máy đang giữ: lần nạp gần nhất máy đã nhận (kết quả acked) của hồ sơ, cho đúng vết thương.
 * Đây là liệu trình máy thực sự chạy, kể cả khi bác sĩ vừa tạo phiên bản mới mà bệnh nhân chưa nạp. Không có lần nạp nào thì
 * trả null: phiên vẫn được ghi (máy đã chạy thật) nhưng để trống phiên bản, không suy đoán.
 */
export function loadedPlanLink(
  links: DeviceLinkLog[],
  plans: TreatmentPlan[],
  patientId: string,
  woundId: string | undefined,
): Pick<DeviceSession, 'planId' | 'planVersion' | 'protocolId'> | null {
  const hit = links
    .filter((l) => l.patientId === patientId && l.result === 'acked')
    .map((l) => ({ l, plan: plans.find((p) => p.id === l.planId) }))
    .filter((x) => !!x.plan && x.plan.patientId === patientId && (!woundId || x.plan.woundId === woundId))
    .sort((a, b) => b.l.at.localeCompare(a.l.at))[0];
  if (!hit) return null;
  return { planId: hit.plan!.id, planVersion: hit.plan!.version, protocolId: hit.plan!.protocolId };
}

/**
 * Mã phác đồ cho phiên bản sắp lưu. newProtocol: bác sĩ chọn tạo phác đồ mới. Không thì nối tiếp phác đồ của phiên bản
 * mới nhất cùng vết thương; vết chưa có phác đồ thì dùng mã mới (makeId).
 */
export function protocolIdFor(
  plans: TreatmentPlan[],
  patientId: string,
  woundId: string | undefined,
  newProtocol: boolean,
  makeId: () => string,
): string {
  if (newProtocol) return makeId();
  const prev = plans
    .filter((p) => p.patientId === patientId && (p.woundId ?? null) === (woundId ?? null))
    .sort((a, b) => b.version - a.version)[0];
  return openProtocolId(plans, patientId, woundId) ?? prev?.protocolId ?? makeId();
}

/**
 * Chuyển đổi dữ liệu cũ khi đọc từ bộ nhớ máy. Xác định, chạy nhiều lần cho cùng kết quả, không xóa bản ghi nào.
 * - Phiên bản không có woundId: gán vết thương mở sớm nhất của bệnh nhân (ngày bắt đầu rồi mã vết), không theo vị trí trong mảng.
 *   Bệnh nhân không có vết thương thì giữ nguyên.
 * - Phiên bản không có protocolId: mỗi (bệnh nhân, vết thương) cũ là một phác đồ, mã dựng từ hai mã đó.
 * - Bác sĩ đã xác nhận ở bản cũ không có bước bệnh nhân xác nhận: để trống patientAckAt, bệnh nhân xác nhận một lần.
 */
export function migratePlans(plans: TreatmentPlan[], wounds: Wound[]): TreatmentPlan[] {
  const firstWound = (patientId: string) =>
    wounds
      .filter((w) => w.patientId === patientId)
      .sort(
        (a, b) => a.startDate.localeCompare(b.startDate) || a.code.localeCompare(b.code) || a.id.localeCompare(b.id),
      )[0]?.id;
  return plans.map((p) => {
    const woundId = p.woundId ?? firstWound(p.patientId);
    const protocolId = p.protocolId ?? `pr-cu-${p.patientId}-${woundId ?? 'khong-vet'}`;
    if (woundId === p.woundId && protocolId === p.protocolId) return p;
    return { ...p, woundId, protocolId };
  });
}

/**
 * Giai đoạn B (CN3 P2, P7): phác đồ đang mở của một vết, tức phác đồ của phiên bản mới nhất khi phiên bản đó chưa kết thúc
 * (nháp, đang áp dụng hoặc tạm dừng). Không có thì lần lưu kế tiếp là phác đồ mới cho đợt khác.
 */
export function openProtocolId(
  plans: TreatmentPlan[],
  patientId: string,
  woundId: string | undefined,
): string | undefined {
  // Xét phiên bản cao nhất của từng phác đồ: trên máy chủ mỗi phác đồ mới đếm lại phiên bản từ 1.
  const latest = new Map<string | undefined, TreatmentPlan>();
  for (const p of plans) {
    if (p.patientId !== patientId || (p.woundId ?? null) !== (woundId ?? null)) continue;
    if (p.version > (latest.get(p.protocolId)?.version ?? 0)) latest.set(p.protocolId, p);
  }
  return [...latest.values()].filter((p) => p.status !== 'ended').sort(newestPlanFirst)[0]?.protocolId;
}

/**
 * Giai đoạn B (CN3 P1, P3; AU-06): ảnh căn cứ để tạo phác đồ mới: ảnh của chính vết đó, chụp trong ngày hôm nay (ngày giờ Việt Nam,
 * today do nơi gọi truyền từ localDay), đã lưu, chất lượng Đạt, không "Không sử dụng", ngày chụp xác định. Không cần kết quả AI.
 * Thứ tự: mới nhất trước (ảnh đầu tiên là ảnh đề xuất).
 */
export function planPhotoCandidates<
  T extends Pick<WoundImage, 'id' | 'woundId' | 'captureDate' | 'uploadDate' | 'status' | 'capture' | 'label'>,
>(images: T[], woundId: string | undefined, today: string): T[] {
  if (!woundId) return [];
  return images
    .filter(
      (im) =>
        im.woundId === woundId &&
        im.captureDate === today &&
        im.status !== 'excluded' &&
        im.label?.quality === 'pass' &&
        im.capture?.sourceDateKnown !== false,
    )
    .sort(
      (a, b) =>
        (b.capture?.capturedAt ?? b.uploadDate).localeCompare(a.capture?.capturedAt ?? a.uploadDate) ||
        b.id.localeCompare(a.id),
    );
}

/**
 * Giai đoạn B (CN3 P9; AU-09): xóa phác đồ chỉ khi chưa có phiên. Phác đồ (mọi phiên bản cùng protocolId) bị chặn khi:
 * có phiên gắn một phiên bản của nó; đã nạp xuống máy (DeviceLinkLog); hoặc có phiên cũ chưa gắn phiên bản của cùng vết
 * trong khoảng ngày của phác đồ (không biết phiên đó theo phác đồ nào nên không xóa). Trả lý do chặn, hoặc null.
 */
export function planDeleteBlocker(
  plans: TreatmentPlan[],
  sessions: Pick<DeviceSession, 'planId' | 'protocolId' | 'woundId' | 'start'>[],
  links: Pick<DeviceLinkLog, 'planId'>[],
  protocolId: string,
): string | null {
  const versions = plans.filter((p) => p.protocolId === protocolId);
  if (!versions.length) return 'Không tìm thấy phác đồ.';
  const ids = new Set(versions.map((p) => p.id));
  const linked = sessions.filter((s) => s.protocolId === protocolId || (s.planId && ids.has(s.planId))).length;
  if (linked) return `Phác đồ đã có ${linked} phiên điều trị nên không xóa được. Có thể kết thúc phác đồ.`;
  if (links.some((l) => ids.has(l.planId)))
    return 'Phác đồ đã nạp vào máy nên không xóa được. Có thể kết thúc phác đồ.';
  const woundId = versions[0].woundId;
  const from = versions.reduce((m, p) => (p.startDate < m ? p.startDate : m), versions[0].startDate);
  const to = versions.reduce((m, p) => (p.endDate > m ? p.endDate : m), versions[0].endDate);
  const legacy = sessions.filter(
    (s) => !s.planId && s.woundId === woundId && s.start.slice(0, 10) >= from && s.start.slice(0, 10) <= to,
  ).length;
  if (legacy)
    return `Có ${legacy} phiên cũ của vết này trong thời gian phác đồ nên không xóa được. Có thể kết thúc phác đồ.`;
  return null;
}

/**
 * FR7, UR2: kiểm lại ngay trước khi gửi liệu trình xuống máy, trên dữ liệu mới nhất (không dựa vào lúc vẽ màn).
 * Đủ cả: bệnh nhân đang đăng nhập là chủ hồ sơ; vết thuộc hồ sơ; phiên bản thuộc đúng vết và là phiên bản đang áp dụng của vết đó;
 * bác sĩ đã xác nhận và bệnh nhân đã xác nhận đọc CHÍNH phiên bản này; máy gửi tới đang được giao cho đúng hồ sơ.
 * Trả câu lý do chặn (tiếng Việt, cho bệnh nhân) hoặc null.
 */
export function loadBlocker(
  d: {
    plans: TreatmentPlan[];
    wounds: Pick<Wound, 'id' | 'patientId'>[];
    patients: { id: string; deviceId?: string }[];
    devices: { id: string; patientId?: string }[];
    reports?: SymptomReport[];
  },
  actor: { role: string; locked: boolean; patientId?: string } | null | undefined,
  input: {
    patientId: string;
    woundId: string;
    planId: string;
    deviceId: string;
    today?: string;
    changes?: SessionChange[];
  },
): string | null {
  if (!actor || actor.locked || actor.role !== 'patient' || actor.patientId !== input.patientId)
    return 'Chỉ bệnh nhân của hồ sơ nạp được phác đồ.';
  const wound = d.wounds.find((w) => w.id === input.woundId);
  if (!wound || wound.patientId !== input.patientId) return 'Vết thương không thuộc hồ sơ của bạn.';
  const plan = d.plans.find((p) => p.id === input.planId);
  if (!plan || plan.patientId !== input.patientId || plan.woundId !== input.woundId)
    return 'Phác đồ này không thuộc vết thương đang chọn.';
  const current = activeVersionOf(d.plans, input.patientId, input.woundId);
  if (!current) return 'Vết thương này không còn phác đồ đang áp dụng.';
  if (current.id !== plan.id) return `Bác sĩ đã đổi phác đồ. Hãy đọc và xác nhận phác đồ mới trước khi nạp.`;
  if (awaitsWrongWoundAnswer(d.reports, plan)) return WRONG_WOUND_WAITING;
  if (!canLoadPlan(plan)) return `Bạn chưa xác nhận đã đọc phác đồ này.`;
  // FR7, M32: gia hạn chưa xác nhận đọc thì chặn sau ngày kết thúc cũ; phiên bác sĩ đã hủy, hoãn hôm nay thì chặn.
  const today = input.today ?? localDay();
  const ext = pendingExtension(plan);
  if (ext && today > ext.fromEnd)
    return `Bác sĩ đã gia hạn đến ${ext.toEnd.split('-').reverse().join('/')}. Hãy xác nhận đã đọc ngày kết thúc mới trước khi nạp.`;
  const run = runBlocker(plan, input.changes ?? [], today);
  if (run && !/chưa xác nhận đã đọc/.test(run)) return run;
  const patient = d.patients.find((p) => p.id === input.patientId);
  const dev = d.devices.find((x) => x.id === input.deviceId);
  if (!patient || patient.deviceId !== input.deviceId || !dev || dev.patientId !== input.patientId)
    return 'Máy đang kết nối không phải máy bác sĩ giao cho hồ sơ này.';
  return null;
}

/**
 * Phiên bản đang có hiệu lực của một vết cho bệnh nhân xem: phiên bản cao nhất bác sĩ đã xác nhận, không tính nháp và bản chờ áp dụng
 * (scheduled). Trước 27/11/2026 bản chờ áp dụng có số phiên bản cao hơn nên bị chọn, làm trang chủ mất đợt đang chạy.
 */
export function inEffectVersion(
  plans: TreatmentPlan[],
  patientId: string,
  woundId: string,
  opts?: { patientView?: boolean },
): TreatmentPlan | undefined {
  return plans
    .filter(
      (p) =>
        p.patientId === patientId &&
        p.woundId === woundId &&
        p.status !== 'draft' &&
        p.status !== 'scheduled' &&
        (!opts?.patientView || p.confirmed),
    )
    .sort(newestPlanFirst)[0];
}
