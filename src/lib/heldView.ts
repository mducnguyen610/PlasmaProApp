/** Bản ghi máy chủ giữ lại chờ bác sĩ: tên và các dòng nội dung. data là nội dung gốc điện thoại gửi, trường nào cũng có thể thiếu hoặc sai kiểu. */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { fmtDuration } from './course.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { fmtDateTime } from './format.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { doctorWoundName } from './woundIdentity.ts';
import type { AppData, HeldChange, Patient } from './types';

const TITLE: Record<string, string> = {
  'session.create': 'Lần điều trị', 'report.create': 'Báo cáo của bệnh nhân', 'link.create': 'Lần nạp phác đồ', 'session.note': 'Cảm giác sau điều trị',
};
export const heldTitle = (h: Pick<HeldChange, 'type'>) => TITLE[h.type] ?? 'Bản ghi';

const STATUS: Record<string, string> = { completed: 'Hoàn thành', interrupted: 'Bị gián đoạn', over_limit: 'Máy không chạy', unknown: 'Chưa đủ dữ liệu' };
const LINK: Record<string, string> = { acked: 'Máy đã nhận' };
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
const time = (v: unknown) => (text(v) === undefined ? undefined : Number.isFinite(Date.parse(v as string)) ? fmtDateTime(v as string) : v as string);

export function heldRows(h: HeldChange, data: Pick<AppData, 'devices' | 'wounds' | 'plans' | 'patients'>): { label: string; value: string }[] {
  const d = h.data;
  const plan = data.plans.find((p) => p.id === d.planId);
  const wound = data.wounds.find((w) => w.id === (d.woundId ?? plan?.woundId) && w.patientId === h.patientId);
  const row = (label: string, value: string | undefined) => (value === undefined ? [] : [{ label, value }]);
  return [
    ...row('Nội dung', text(d.content)),
    ...row('Mức đau', typeof d.painLevel === 'number' ? `${d.painLevel}/10` : undefined),
    ...row('Xảy ra lúc', time(d.occurredAt)),
    ...row('Bắt đầu', time(d.startedAt)),
    ...row('Kết thúc', time(d.endedAt)),
    ...row('Thời lượng', typeof d.durationSec === 'number' ? fmtDuration(d.durationSec) : undefined),
    ...row('Trạng thái', text(d.status) && (STATUS[d.status as string] ?? d.status as string)),
    ...row('Nạp lúc', time(d.at)),
    ...row('Kết quả nạp', text(d.result) && (LINK[d.result as string] ?? 'Máy chưa nhận')),
    ...row('Vết thương', wound && doctorWoundName(wound, data)),
    ...row('Phiên bản phác đồ', plan && String(plan.version)),
    ...row('Máy', text(d.deviceId) && (data.devices.find((x) => x.id === d.deviceId)?.code ?? 'Không rõ mã')),
  ];
}

/** Bản ghi chờ xem của các hồ sơ bác sĩ phụ trách, mới trước. Tính cả hồ sơ đã lưu trữ, như báo cáo bất thường. */
export function heldFor(data: { patients: Pick<Patient, 'id' | 'doctorId'>[]; heldChanges?: HeldChange[] }, doctorId: string | undefined): HeldChange[] {
  if (!doctorId) return [];
  const owned = new Set(data.patients.filter((p) => p.doctorId === doctorId).map((p) => p.id));
  return (data.heldChanges ?? []).filter((h) => owned.has(h.patientId)).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}
