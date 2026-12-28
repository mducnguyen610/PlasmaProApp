/** Nhật ký và tình trạng sao lưu của máy chủ cho màn quản trị. Chạy được bằng node để kiểm thử. */
export interface LogRow {
  seq: number;
  at: string;
  actor: string | null;
  action: string;
  targetName: string | null;
  patientCode: string | null;
  detail: string | null;
}
export interface BackupRun {
  at: string;
  name: string;
  ok: boolean;
  detail: string | null;
}
export type LogGroup = 'login' | 'view' | 'change';

export const LOG_GROUPS: { value: LogGroup; label: string }[] = [
  { value: 'login', label: 'Đăng nhập' },
  { value: 'view', label: 'Xem hồ sơ' },
  { value: 'change', label: 'Thay đổi' },
];
const ACTION: Record<string, string> = {
  login: 'Đăng nhập',
  login_failed: 'Sai mật khẩu',
  login_blocked: 'Bị chặn do đang khóa tạm',
  record_list: 'Mở danh sách hồ sơ',
  record_view: 'Mở hồ sơ',
  image_view: 'Xem ảnh gốc',
  thumbnail_view: 'Xem ảnh thu nhỏ',
  account_create: 'Tạo tài khoản',
  account_update: 'Sửa tài khoản',
  account_activate: 'Kích hoạt tài khoản',
  activation_issue: 'Cấp mã kích hoạt',
  password_change: 'Đổi mật khẩu',
  password_reset_issue: 'Cấp mã đặt lại mật khẩu',
  patient_create: 'Tạo hồ sơ',
  patient_update: 'Sửa hồ sơ',
  patient_erase: 'Xóa dữ liệu bệnh nhân',
  patient_demographic: 'Ghi tuổi, giới',
  patient_doctor_change: 'Đổi bác sĩ phụ trách',
  patient_photo_create: 'Bệnh nhân gửi ảnh',
  wound_create: 'Tạo vết thương',
  capture_set_create: 'Lưu bộ ảnh',
  image_marks: 'Sửa dấu trên ảnh',
  image_share: 'Cho bệnh nhân xem ảnh',
  image_unshare: 'Thôi cho bệnh nhân xem ảnh',
  evaluation_create: 'Lưu phiếu đánh giá',
  evaluation_update: 'Sửa phiếu đánh giá',
  clinical_form_create: 'Lưu câu hỏi lâm sàng',
  plan_create: 'Lưu phác đồ',
  plan_ack: 'Bệnh nhân đã đọc phác đồ',
  session_create: 'Ghi phiên điều trị',
  session_complete: 'Kết thúc phiên',
  session_note: 'Ghi chú sau phiên',
  report_create: 'Bệnh nhân gửi báo cáo',
  report_handled: 'Đánh dấu báo cáo đã xử lý',
  device_register: 'Đăng ký máy',
  device_assign: 'Giao máy',
  device_return: 'Thu hồi máy',
  dataset_create: 'Tạo bộ dữ liệu',
  dataset_export: 'Xuất bộ dữ liệu',
};
/** Việc chưa có tên tiếng Việt thì hiện mã, không giấu dòng. */
export const actionText = (action: string) => ACTION[action] ?? action;
export const logTarget = (r: LogRow) =>
  [
    r.actor ?? r.targetName ?? (r.action.startsWith('login') ? 'Tên không có trong hệ thống' : 'Máy chủ'),
    r.patientCode,
    r.actor && r.targetName !== r.actor ? r.targetName : null,
    r.detail,
  ]
    .filter(Boolean)
    .join(' · ');

/** Lịch chạy mỗi ngày một lần. Quá 26 giờ không có bản mới là lịch đã dừng hoặc chưa bật. */
const LATE_MS = 26 * 3600_000;
export function backupState(runs: BackupRun[], now: number): { ok: boolean; text: string } {
  const last = runs[0],
    good = runs.find((r) => r.ok);
  if (!last) return { ok: false, text: 'Chưa có bản sao lưu nào.' };
  if (!last.ok) return { ok: false, text: `Lần sao lưu gần nhất bị lỗi. ${last.detail ?? ''}`.trim() };
  if (now - Date.parse(good!.at) > LATE_MS)
    return { ok: false, text: 'Hơn một ngày chưa có bản sao lưu mới. Kiểm tra lịch sao lưu trên máy chủ.' };
  return { ok: true, text: last.detail ?? 'Đã sao lưu.' };
}
