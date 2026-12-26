/**
 * Bản ghi điện thoại bệnh nhân tạo ra khi làm việc với máy: lần nạp phác đồ và phiên điều trị.
 * Dùng chung cho dữ liệu trên máy (store.tsx) và hồ sơ máy chủ (serverPatient.ts). Hàm thuần.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { deviceHolderAt, resolveSessionLink } from './patientSessions.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { runningStartAt } from './device/session-tracker.ts';
import type { Account, AppData, DeviceLinkLog, DeviceSession } from './types';

export type LinkEntry = Omit<DeviceLinkLog, 'id' | 'at' | 'by' | 'protocolId'>;
export interface SessionEntry {
  patientId: string; deviceId?: string; woundId?: string; linkId?: string; startedAt: string; endedAt?: string; durationSec: number;
  outcome: 'done' | 'stopped' | 'error' | 'unknown'; stopRequested?: boolean;
  /** Máy giả lập: phiên không được tính là phiên của máy thật. */
  simulated?: boolean;
}

export function buildDeviceLink(d: AppData, actor: Account | null | undefined, entry: LinkEntry, id: string, at: string): DeviceLinkLog {
  if (!actor || actor.locked) throw new Error('Chưa đăng nhập.');
  if (actor.role !== 'patient') throw new Error('Chỉ bệnh nhân nạp phác đồ xuống máy của mình. Bác sĩ không điều khiển thiết bị.');
  if (actor.patientId !== entry.patientId) throw new Error('Chỉ ghi được nhật ký cho hồ sơ của mình.');
  // Giai đoạn B (AU-04): chỉ ghi lần nạp của phiên bản bệnh nhân đã xác nhận đọc. Điều kiện "đang áp dụng" kiểm trước khi gửi
  // (loadBlockerNow); ở đây ghi đúng sự việc máy đã trả lời, kể cả khi bác sĩ vừa ban hành phiên bản mới trong lúc chờ ACK.
  const plan = d.plans.find((x) => x.id === entry.planId);
  if (!plan || plan.patientId !== entry.patientId || plan.version !== entry.planVersion) throw new Error('Phiên bản đợt điều trị không khớp hồ sơ.');
  if (entry.woundId && plan.woundId !== entry.woundId) throw new Error('Phiên bản đợt điều trị không thuộc vết thương này.');
  if (!plan.confirmed || !plan.patientAckAt) throw new Error('Phiên bản này chưa được bệnh nhân xác nhận đọc.');
  if (entry.deviceId && d.patients.find((x) => x.id === entry.patientId)?.deviceId !== entry.deviceId) throw new Error('Máy không phải máy được giao cho hồ sơ này.');
  return { ...entry, woundId: plan.woundId, protocolId: plan.protocolId, id, at, by: actor.id };
}

/** null: bệnh nhân không giữ máy đó lúc phiên bắt đầu nên không ghi. */
export function buildDeviceSession(d: AppData, actor: Account | null | undefined, entry: SessionEntry): DeviceSession | null {
  if (!actor || actor.locked) throw new Error('Chưa đăng nhập.');
  if (actor.role !== 'patient') throw new Error('Chỉ bệnh nhân ghi phiên điều trị từ máy của mình. Bác sĩ chỉ xem lịch sử phiên.');
  if (actor.patientId !== entry.patientId) throw new Error('Chỉ ghi được phiên cho hồ sơ của mình.');
  const unknown = entry.outcome === 'unknown';
  // 25/12/2026: màn theo dõi mở lại giữa phiên chỉ biết lúc mở lại. Lấy lúc bắt đầu thật để bản này nối vào bản "chưa đủ dữ liệu" trước đó.
  const startedAt = (unknown && runningStartAt(entry.startedAt)) || entry.startedAt;
  const durationSec = entry.durationSec + (new Date(entry.startedAt).getTime() - new Date(startedAt).getTime()) / 1000;
  // 30/11/2026 (FR8): máy của phiên là máy màn theo dõi đã kết nối lúc phiên bắt đầu, không phải máy hồ sơ giữ lúc ghi. Bác sĩ thu hồi
  // hoặc đổi máy trong lúc phiên chạy thì phiên vẫn thuộc máy đó; chỉ nhận khi bệnh nhân giữ máy đó lúc bắt đầu.
  const devId = entry.deviceId ?? d.patients.find((p) => p.id === entry.patientId)?.deviceId;
  const dev = d.devices.find((x) => x.id === devId);
  if (!dev) return null;
  const holder = deviceHolderAt(dev.id, startedAt, { devices: d.devices, deviceEvents: d.deviceEvents }) ?? dev.patientId;
  if (holder !== entry.patientId) return null;
  // Gói D: phiên chỉ gắn vết thương khi vết đó thuộc chính hồ sơ này. Không tự gán vết khi không rõ (woundId để trống).
  if (entry.woundId && d.wounds.find((w) => w.id === entry.woundId)?.patientId !== entry.patientId) throw new Error('Vết thương không thuộc hồ sơ này.');
  // 27/11/2026 (FR8): vết và phiên bản lấy từ lần nạp CHÍNH máy này đã nhận cho hồ sơ này trước lúc bắt đầu (resolveSessionLink),
  // không chọn lại phiên bản mới nhất. Không xác định được thì phiên vẫn được ghi, không gắn vết, kèm lý do để đối soát.
  const resolved = resolveSessionLink({ links: d.deviceLinks ?? [], plans: d.plans, patientId: entry.patientId, deviceId: dev.id, startedAt, woundId: entry.woundId, linkId: entry.linkId });
  // ICD chưa có mã phiên của máy: ghép mã thiết bị với mốc bắt đầu, sessionsOf bỏ bản ghi trùng theo mã này.
  return {
    sessionId: `${dev.code}-${new Date(startedAt).getTime()}`,
    deviceId: dev.id,
    patientId: entry.patientId,
    start: startedAt,
    durationMin: Math.round(durationSec / 6) / 10,
    energyWh: null,
    status: entry.outcome === 'done' ? 'completed' : unknown ? 'unknown' : 'interrupted',
    source: 'device',
    // Logic chốt 25/11 (M27, M28, M25): thời điểm máy báo kết thúc, trạng thái kết thúc, nguyên nhân dừng lưu riêng.
    ...(entry.endedAt && !unknown ? { endedAt: entry.endedAt } : {}),
    ...(unknown ? {} : { endState: entry.outcome as 'done' | 'stopped' | 'error' }),
    ...(entry.outcome === 'stopped' && entry.stopRequested ? { stopCause: 'patient_stop' as const } : {}),
    ...(resolved.link ?? {}),
    ...(resolved.issue ? { linkIssue: resolved.issue } : {}),
  };
}
