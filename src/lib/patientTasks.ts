/**
 * Việc đang chờ bệnh nhân, dùng cho Trang chủ, Thông báo và dấu chấm trên chuông.
 * Chỉ đọc dữ liệu đã có của chính bệnh nhân: phác đồ chưa xác nhận đã đọc và ảnh bác sĩ yêu cầu chụp lại.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node; Metro và tsc vẫn phân giải đúng tệp.
import { needsPatientAck } from './planVersion.ts';
// @ts-ignore TS5097
import { awaitsWrongWoundAnswer } from './wrongWound.ts';
import type { AppData, Device, TreatmentPlan, WoundImage } from './types.ts';

export interface PatientTasks {
  plans: TreatmentPlan[];
  retakes: WoundImage[];
  /** Máy đang giữ đang báo lỗi. Là cảnh báo, không tính vào số việc vì bệnh nhân không tự xử lý lỗi. */
  fault: Device | null;
  total: number;
}

type Source = Pick<AppData, 'patients' | 'plans' | 'images' | 'devices'> & Partial<Pick<AppData, 'reports'>>;

export function patientTasks(data: Source, patientId: string | undefined): PatientTasks {
  const p = data.patients.find((x) => x.id === patientId);
  if (!p) return { plans: [], retakes: [], fault: null, total: 0 };
  const plans = data.plans.filter((x) => x.patientId === p.id && needsPatientAck(x) && !awaitsWrongWoundAnswer(data.reports, x));
  const retakes = data.images.filter((i) => i.patientId === p.id && !!i.retakeRequested && !i.replacedBy);
  const fault = data.devices.find((d) => d.patientId === p.id && !!d.fault) ?? null;
  return { plans, retakes, fault, total: plans.length + retakes.length };
}
