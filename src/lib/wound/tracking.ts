/**
 * Kết thúc theo dõi một vết thương và lưu trữ hồ sơ bệnh nhân, có lý do, lịch sử và hoàn tác. Hàm thuần, chạy được bằng node.
 *
 * - Kết thúc theo dõi tác động MỘT vết: trạng thái 'closed', ngừng nhận lần ghi nhận mới; ảnh, số đo, lịch sử giữ nguyên.
 *   Vết khác của cùng bệnh nhân giữ trạng thái riêng. Vết còn phác đồ mở thì phải kết thúc phác đồ trước (quy trình phác đồ đã chốt).
 * - Lưu trữ tác động MỘT bệnh nhân: theo logic chốt H12, chặn khi bệnh nhân còn giữ máy (thu hồi theo quy trình hiện có);
 *   hồ sơ lưu trữ chỉ đọc (requireDoctor). Không đổi trạng thái vết nào, không đánh dấu đã lành, không sửa phác đồ.
 * - Mỗi thao tác ghi một TrackingEvent (chỉ thêm): người làm, thời điểm, lý do, ghi chú, trạng thái trước khi đổi.
 *   Hoàn tác, mở lại, khôi phục cũng là một sự kiện, trỏ về sự kiện bị đảo (undoOf).
 * - Khôi phục hồ sơ chỉ xóa dấu lưu trữ: vết nào đã kết thúc vẫn kết thúc, vết đang theo dõi vẫn đang theo dõi; không giao lại máy,
 *   không khởi động lại điều trị.
 */
import { canManagePatient } from '../access.ts';
import { isOpenStatus } from '../plan/planLifecycle.ts';
import type { Account, AppData, TrackingEvent, TreatmentPlan, Wound } from '../types.ts';

export class TrackingError extends Error {}

/** Gợi ý lý do (chưa có danh mục đã chốt trong dự án: bác sĩ vẫn nhập tự do; danh sách chờ duyệt). */
export const END_REASON_SUGGESTIONS = [
  'Đã liền, hết thời gian theo dõi',
  'Chuyển tuyến điều trị',
  'Bệnh nhân từ chối tiếp tục theo dõi',
  'Bệnh nhân tự chăm sóc tại nhà',
  'Vết thương tạo nhầm',
] as const;
export const ARCHIVE_REASON_SUGGESTIONS = [
  'Kết thúc điều trị tại cơ sở',
  'Chuyển cơ sở điều trị khác',
  'Bệnh nhân không tiếp tục theo dõi',
  'Bệnh nhân tử vong',
  'Hồ sơ tạo nhầm',
] as const;

export const TRACKING_KIND_LABEL: Record<TrackingEvent['kind'], string> = {
  wound_end: 'Kết thúc theo dõi vết',
  wound_reopen: 'Mở lại theo dõi vết',
  patient_archive: 'Lưu trữ hồ sơ',
  patient_restore: 'Khôi phục hồ sơ',
};

const cleanReason = (s: string | undefined) => (s ?? '').trim().replace(/\s+/g, ' ');

/** Sự kiện đã bị đảo (hoàn tác, mở lại, khôi phục) chưa. */
export const isReversed = (events: TrackingEvent[] | undefined, id: string) =>
  (events ?? []).some((e) => e.undoOf === id);

/** Sự kiện kết thúc theo dõi còn hiệu lực gần nhất của vết. */
export function activeEndEvent(events: TrackingEvent[] | undefined, woundId: string): TrackingEvent | undefined {
  return (events ?? [])
    .filter((e) => e.kind === 'wound_end' && e.woundId === woundId && !isReversed(events, e.id))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
}
export function activeArchiveEvent(events: TrackingEvent[] | undefined, patientId: string): TrackingEvent | undefined {
  return (events ?? [])
    .filter((e) => e.kind === 'patient_archive' && e.patientId === patientId && !isReversed(events, e.id))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
}

/** Lý do chưa kết thúc theo dõi được (null là được). */
export function endWoundBlocker(
  w: Pick<Wound, 'id' | 'status'>,
  plans: Pick<TreatmentPlan, 'woundId' | 'status' | 'patientId'>[],
): string | null {
  if (w.status === 'closed') return 'Vết thương đã kết thúc theo dõi.';
  if (plans.some((p) => p.woundId === w.id && isOpenStatus(p.status)))
    return 'Vết đang có phác đồ chưa kết thúc. Mở phác đồ để kết thúc trước, rồi kết thúc theo dõi.';
  return null;
}

function guard(d: AppData, patientId: string, actor: Account | null, allowArchived = false) {
  const patient = d.patients.find((p) => p.id === patientId);
  if (!patient) throw new TrackingError('Không tìm thấy hồ sơ bệnh nhân.');
  if (!canManagePatient(actor, patient)) throw new TrackingError('Chỉ bác sĩ phụ trách được thực hiện thao tác này.');
  if (!allowArchived && patient.archivedAt)
    throw new TrackingError('Hồ sơ đã lưu trữ, chỉ xem được. Khôi phục hồ sơ trước.');
  return patient;
}

export function applyEndWound(
  d: AppData,
  input: { woundId: string; reason: string; note?: string },
  ctx: { actor: Account | null; now: string; id: string },
): AppData {
  const w = d.wounds.find((x) => x.id === input.woundId);
  if (!w) throw new TrackingError('Không tìm thấy vết thương.');
  guard(d, w.patientId, ctx.actor);
  const why = endWoundBlocker(w, d.plans);
  if (why) throw new TrackingError(why);
  const reason = cleanReason(input.reason);
  if (reason.length < 3) throw new TrackingError('Nhập lý do kết thúc theo dõi.');
  const note = cleanReason(input.note);
  const ev: TrackingEvent = {
    id: ctx.id,
    kind: 'wound_end',
    patientId: w.patientId,
    woundId: w.id,
    at: ctx.now,
    by: ctx.actor!.id,
    reason,
    ...(note ? { note } : {}),
    before: { woundStatus: w.status },
  };
  return {
    ...d,
    wounds: d.wounds.map((x) => (x.id === w.id ? { ...x, status: 'closed', updatedAt: ctx.now } : x)),
    trackingEvents: [...(d.trackingEvents ?? []), ev],
  };
}

/**
 * Mở lại theo dõi (cũng là Hoàn tác ngay sau khi kết thúc): trả vết về đúng trạng thái trước khi kết thúc.
 * Vết đóng theo cách cũ (không có sự kiện) thì về "Đang theo dõi sau điều trị" nếu đã có ngày liền, ngược lại về đang điều trị.
 */
export function applyReopenWound(
  d: AppData,
  input: { woundId: string; reason: string },
  ctx: { actor: Account | null; now: string; id: string },
): AppData {
  const w = d.wounds.find((x) => x.id === input.woundId);
  if (!w) throw new TrackingError('Không tìm thấy vết thương.');
  guard(d, w.patientId, ctx.actor);
  if (w.status !== 'closed') throw new TrackingError('Vết thương đang được theo dõi.');
  const reason = cleanReason(input.reason);
  if (reason.length < 3) throw new TrackingError('Nhập lý do mở lại theo dõi.');
  const end = activeEndEvent(d.trackingEvents, w.id);
  const status = end?.before.woundStatus ?? (w.followUpFrom ? 'follow_up' : 'active');
  const ev: TrackingEvent = {
    id: ctx.id,
    kind: 'wound_reopen',
    patientId: w.patientId,
    woundId: w.id,
    at: ctx.now,
    by: ctx.actor!.id,
    reason,
    before: { woundStatus: w.status },
    ...(end ? { undoOf: end.id } : {}),
  };
  return {
    ...d,
    wounds: d.wounds.map((x) => (x.id === w.id ? { ...x, status, updatedAt: ctx.now } : x)),
    trackingEvents: [...(d.trackingEvents ?? []), ev],
  };
}

/** Lý do chưa lưu trữ được (logic chốt H12: còn giữ máy thì thu hồi trước). */
export function archiveBlockerOf(d: Pick<AppData, 'patients' | 'devices'>, patientId: string): string | null {
  const p = d.patients.find((x) => x.id === patientId);
  if (!p) return 'Không tìm thấy hồ sơ.';
  if (p.archivedAt) return 'Hồ sơ đã được lưu trữ.';
  const dev = d.devices.find((x) => x.patientId === p.id || x.id === p.deviceId);
  if (dev) return `Bệnh nhân đang giữ máy ${dev.code}. Thu hồi máy trước khi lưu trữ hồ sơ.`;
  return null;
}

/** Phác đồ còn mở của bệnh nhân (hiện trong hộp thoại lưu trữ: sẽ bị khóa chỉnh sửa cùng hồ sơ, không tự chạy lại khi khôi phục). */
export function openPlansOf(d: Pick<AppData, 'plans'>, patientId: string) {
  return d.plans.filter((p) => p.patientId === patientId && isOpenStatus(p.status));
}

export function applyArchive(
  d: AppData,
  input: { patientId: string; reason: string; effectiveDate: string; confirmed: boolean },
  ctx: { actor: Account | null; now: string; today: string; id: string },
): AppData {
  const p = guard(d, input.patientId, ctx.actor);
  const why = archiveBlockerOf(d, p.id);
  if (why) throw new TrackingError(why);
  const reason = cleanReason(input.reason);
  if (reason.length < 3) throw new TrackingError('Nhập lý do lưu trữ hồ sơ.');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveDate) ||
    input.effectiveDate > ctx.today ||
    input.effectiveDate < p.createdAt.slice(0, 10)
  ) {
    throw new TrackingError('Ngày hiệu lực phải từ ngày tạo hồ sơ đến hôm nay.');
  }
  if (!input.confirmed) throw new TrackingError('Hãy đánh dấu ô đồng ý lưu trữ.');
  const ev: TrackingEvent = {
    id: ctx.id,
    kind: 'patient_archive',
    patientId: p.id,
    at: ctx.now,
    by: ctx.actor!.id,
    reason,
    effectiveDate: input.effectiveDate,
    before: { archived: false },
  };
  return {
    ...d,
    patients: d.patients.map((x) =>
      x.id === p.id
        ? {
            ...x,
            archivedAt: ctx.now,
            archivedBy: ctx.actor!.id,
            archiveReason: reason,
            archiveEffectiveDate: input.effectiveDate,
          }
        : x,
    ),
    trackingEvents: [...(d.trackingEvents ?? []), ev],
  };
}

/** Khôi phục (cũng là Hoàn tác ngay sau lưu trữ). Chỉ xóa dấu lưu trữ; vết, phác đồ, máy giữ nguyên. */
export function applyRestore(
  d: AppData,
  input: { patientId: string; reason: string },
  ctx: { actor: Account | null; now: string; id: string },
): AppData {
  const p = guard(d, input.patientId, ctx.actor, true);
  if (!p.archivedAt) throw new TrackingError('Hồ sơ đang theo dõi, không cần khôi phục.');
  const reason = cleanReason(input.reason);
  if (reason.length < 3) throw new TrackingError('Nhập lý do khôi phục hồ sơ.');
  const arch = activeArchiveEvent(d.trackingEvents, p.id);
  const ev: TrackingEvent = {
    id: ctx.id,
    kind: 'patient_restore',
    patientId: p.id,
    at: ctx.now,
    by: ctx.actor!.id,
    reason,
    before: { archived: true, archivedAt: p.archivedAt, ...(p.archivedBy ? { archivedBy: p.archivedBy } : {}) },
    ...(arch ? { undoOf: arch.id } : {}),
  };
  return {
    ...d,
    patients: d.patients.map((x) =>
      x.id === p.id
        ? {
            ...x,
            archivedAt: undefined,
            archivedBy: undefined,
            archiveReason: undefined,
            archiveEffectiveDate: undefined,
          }
        : x,
    ),
    trackingEvents: [...(d.trackingEvents ?? []), ev],
  };
}

/** Lịch sử của một bệnh nhân (mới trước), gồm cả sự kiện của các vết. */
export function trackingHistory(events: TrackingEvent[] | undefined, patientId: string): TrackingEvent[] {
  const all = events ?? [];
  return all
    .filter((e) => e.patientId === patientId)
    .sort((a, b) => b.at.localeCompare(a.at) || all.indexOf(b) - all.indexOf(a));
}
