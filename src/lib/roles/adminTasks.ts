/**
 * Việc của quản trị viên, dùng cho Trang chủ, Thông báo và dấu chấm trên chuông.
 * Cảnh báo gồm lỗi đồng bộ, máy báo lỗi và sự cố máy do bệnh nhân báo. Việc chờ gồm tài khoản chờ duyệt và hồ sơ chưa có bác sĩ.
 * `total` chỉ đếm việc quản trị viên tự xử lý được; lỗi máy và báo cáo sự cố do bác sĩ phụ trách xử lý nên chỉ để theo dõi.
 */
import type { Account, AppData, Device, Patient, SymptomReport, SyncError } from '../types.ts';

export interface AdminTasks {
  errors: SyncError[];
  faults: Device[];
  reports: SymptomReport[];
  pending: Account[];
  unassigned: Patient[];
  total: number;
}

type Source = Pick<AppData, 'accounts' | 'patients' | 'devices' | 'syncErrors' | 'reports'>;

export function adminTasks(data: Source): AdminTasks {
  const errors = data.syncErrors.filter((e) => !e.resolved).sort((a, b) => b.at.localeCompare(a.at));
  const faults = data.devices.filter((d) => !!d.fault).sort((a, b) => b.fault!.at.localeCompare(a.fault!.at));
  const reports = data.reports
    .filter((r) => r.kind === 'device' && !r.handled)
    .sort((a, b) => b.date.localeCompare(a.date));
  const pending = data.accounts.filter((a) => a.pendingApproval);
  const unassigned = data.patients.filter((p) => !p.doctorId && !p.archivedAt);
  return { errors, faults, reports, pending, unassigned, total: errors.length + pending.length + unassigned.length };
}
