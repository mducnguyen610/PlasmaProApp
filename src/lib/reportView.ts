/**
 * 09/12/2026 (tab Quản lý, Thông báo): cách gọi tên một báo cáo bất thường ở Thông báo và màn chi tiết báo cáo.
 * Chỉ dựng chữ từ dữ liệu đã có (loại, mức đau); không suy diễn "tăng" hay "giảm" vì báo cáo không lưu mức trước đó.
 */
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

/** Ngưỡng đau 7/10 giống màn báo cáo của bệnh nhân (report.tsx, đề xuất demo, chờ bác sĩ xác nhận). */
export const REPORT_HIGH_PAIN = 7;

export function reportTitle(r: Pick<SymptomReport, 'kind' | 'painLevel'>): string {
  if (r.kind === 'device') return 'Bệnh nhân báo sự cố thiết bị';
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
