/**
 * 09/12/2026 (tab Quản lý, Thông báo): cách gọi tên một báo cáo bất thường ở Thông báo và màn chi tiết báo cáo.
 * Chỉ dựng chữ từ dữ liệu đã có (loại, mức đau); không suy diễn "tăng" hay "giảm" vì báo cáo không lưu mức trước đó.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { fmtDateTime } from './format.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { CLOCK_SKEW_MS, EARLIEST, reportTimeFlags } from './recordRules.ts';
import type { Patient, SymptomReport, Wound } from './types';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { woundShortName } from './woundLocation.ts';

/** Chỉ đổi mã độc lập khớp đúng hồ sơ trong bản hiển thị, không sửa báo cáo gốc. */
export function doctorReportText(r: Pick<SymptomReport, 'patientId' | 'woundId' | 'content'>,
  wounds: readonly Pick<Wound, 'id' | 'patientId' | 'code' | 'location' | 'locationCode'>[]): string {
  const linked = wounds.find(w => w.id === r.woundId && w.patientId === r.patientId);
  if (linked && r.content === `Vết thương ${linked.code} (${linked.location}) có dấu hiệu mở lại.`) {
    return `Vết thương ${woundShortName(linked)} có dấu hiệu mở lại.`;
  }
  return r.content.replace(/\bVT\d+\b/g, code => {
    const w = wounds.find(item => item.patientId === r.patientId && item.code === code);
    return w ? woundShortName(w) : code;
  });
}

/** Các dòng giờ của một báo cáo cho người xử lý. server: date là giờ máy chủ nhận, không thì là giờ lưu trên máy. */
export function reportTimeLines(r: Pick<SymptomReport, 'date' | 'occurredAt' | 'recordedAt' | 'clockSkewSec'>, server: boolean): string[] {
  // Lưu lúc mất mạng thì tới máy chủ muộn: nêu thêm giờ lưu.
  const late = server && r.recordedAt && Date.parse(r.date) - Date.parse(r.recordedAt) > CLOCK_SKEW_MS;
  return [
    r.occurredAt ? `Xảy ra lúc: ${fmtDateTime(r.occurredAt)}` : 'Không rõ giờ xảy ra',
    ...(late ? [`Bệnh nhân lưu lúc: ${fmtDateTime(r.recordedAt)}`] : []),
    `${server ? 'Nhận' : 'Lưu'} lúc: ${fmtDateTime(r.date)}`,
    ...reportTimeFlags({ occurredAt: r.occurredAt, recordedAt: r.recordedAt, receivedAt: r.date, clockSkewSec: r.clockSkewSec }),
  ];
}

/** Ngày dd/mm/yyyy và giờ hh:mm bệnh nhân nhập, theo giờ Việt Nam. */
export function occurredInput(day: string, time: string, now = Date.now()): { at: string } | { field: 'day' | 'time'; error: string } {
  const [, d, m, y] = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(day.trim()) ?? [];
  const iso = `${y}-${m}-${d}`;
  const midnight = Date.parse(`${iso}T00:00:00Z`);
  if (!y || !Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== iso) return { field: 'day', error: 'Nhập ngày theo dạng dd/mm/yyyy.' };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time.trim())) return { field: 'time', error: 'Nhập giờ theo dạng hh:mm, ví dụ 07:30.' };
  const at = new Date(`${iso}T${time.trim()}:00+07:00`);
  if (at.getTime() > now) return { field: 'time', error: 'Giờ này chưa tới. Kiểm tra lại ngày và giờ.' };
  if (at.getTime() < Date.parse(EARLIEST)) return { field: 'day', error: 'Ngày này quá xa. Kiểm tra lại năm.' };
  return { at: at.toISOString() };
}

/** Ngưỡng đau 7/10 giống màn báo cáo của bệnh nhân (report.tsx, đề xuất demo, chờ bác sĩ xác nhận). */
export const REPORT_HIGH_PAIN = 7;

export function reportTitle(r: Pick<SymptomReport, 'kind' | 'painLevel'>): string {
  if (r.kind === 'device') return 'Bệnh nhân báo sự cố máy';
  if (r.kind === 'wrong_wound') return 'Bệnh nhân báo phác đồ sai vết';
  if (r.painLevel !== undefined && r.painLevel >= REPORT_HIGH_PAIN) return `Bệnh nhân báo đau nhiều (${r.painLevel}/10)`;
  if (r.painLevel !== undefined) return `Bệnh nhân báo triệu chứng, đau ${r.painLevel}/10`;
  return 'Bệnh nhân báo triệu chứng';
}

/**
 * Báo cáo chưa xử lý của các hồ sơ bác sĩ phụ trách, mới trước (loại thứ năm của Thông báo). Tính cả hồ sơ đã lưu trữ:
 * bệnh nhân của hồ sơ đó vẫn gửi được báo cáo, không để sót. Không có mã bác sĩ thì rỗng.
 */
export function openReportsFor(data: { patients: Pick<Patient, 'id' | 'doctorId'>[]; reports?: SymptomReport[] }, doctorId: string | undefined): SymptomReport[] {
  if (!doctorId) return [];
  const owned = new Set(data.patients.filter((p) => p.doctorId === doctorId).map((p) => p.id));
  return (data.reports ?? []).filter((r) => !r.handled && owned.has(r.patientId)).sort((a, b) => b.date.localeCompare(a.date));
}
