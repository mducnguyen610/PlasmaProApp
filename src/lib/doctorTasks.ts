/**
 * Logic chốt 25/11/2026 (TC-7, TC-10): việc chờ của bác sĩ cho chuông thông báo ở Trang chủ. Chuông luôn báo đủ bốn loại,
 * không tùy chỉnh: ảnh chưa đủ nhãn, ảnh cần chụp lại, phác đồ chờ bệnh nhân xác nhận, máy báo lỗi. Chỉ hồ sơ mình phụ trách,
 * đang theo dõi (không tính hồ sơ đã lưu trữ); máy chưa giao báo lỗi cũng tính.
 * 09/12/2026 (tab Quản lý): thêm loại thứ năm, báo cáo bất thường chưa xử lý (triệu chứng, sự cố máy) của hồ sơ mình phụ trách,
 * vì nhóm báo cáo đã rời tab Quản lý. Tính cả hồ sơ đã lưu trữ: bệnh nhân của hồ sơ đó vẫn gửi được báo cáo, không để sót.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { needsLabel } from './imageLabel.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { needsPatientAck } from './planVersion.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { heldFor } from './heldView.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { openReportsFor } from './reportView.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { awaitsWrongWoundAnswer } from './wrongWound.ts';
import type { AppData, Device, HeldChange, SymptomReport, TreatmentPlan, WoundImage } from './types';

export interface DoctorTasks {
  unlabeled: WoundImage[];
  retakes: WoundImage[];
  awaitingAck: TreatmentPlan[];
  faults: Device[];
  /** Báo cáo chưa xử lý, mới trước. */
  reports: SymptomReport[];
  /** Bản ghi máy chủ giữ lại chờ bác sĩ xem, mới trước. */
  held: HeldChange[];
  total: number;
}

export function doctorTasks(data: Pick<AppData, 'patients' | 'images' | 'plans' | 'devices'> & { reports?: SymptomReport[]; heldChanges?: HeldChange[] }, doctorId: string | undefined): DoctorTasks {
  const ids = new Set(data.patients.filter((p) => p.doctorId === doctorId && !p.archivedAt).map((p) => p.id));
  const mine = data.images.filter((i) => ids.has(i.patientId));
  const unlabeled = mine.filter((i) => needsLabel(i));
  const retakes = mine.filter((i) => !!i.retakeRequested && !i.replacedBy);
  // Bệnh nhân đã báo sai vết thì việc đang chờ là bác sĩ trả lời, nằm ở reports.
  const awaitingAck = data.plans.filter((p) => ids.has(p.patientId) && needsPatientAck(p) && !awaitsWrongWoundAnswer(data.reports, p));
  const faults = data.devices.filter((d) => d.fault && (!d.patientId || ids.has(d.patientId)));
  const reports = openReportsFor(data, doctorId);
  const held = heldFor(data, doctorId);
  return { unlabeled, retakes, awaitingAck, faults, reports, held, total: unlabeled.length + retakes.length + awaitingAck.length + faults.length + reports.length + held.length };
}
