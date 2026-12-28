// Hàm thuần cho khu vực quản trị (Stage 6): lọc, tìm, nhóm theo ngày. Chỉ đọc dữ liệu, không đổi quyền hay dữ liệu.
import { deviceHistory, type DeviceHistoryRow } from '../equipment/deviceState.ts';
import type { Account, AppData, Role, SyncError } from '../types';

/** Ngày theo giờ Việt Nam (UTC+7), cùng mốc với localDay trong course.ts; viết lại ở đây để tệp chạy được bằng node khi kiểm thử. */
const vnDay = (iso: string) => new Date(new Date(iso).getTime() + 420 * 60000).toISOString().slice(0, 10);

export const ROLE_LABEL: Record<Role, string> = { doctor: 'Bác sĩ', patient: 'Bệnh nhân', admin: 'Quản trị viên' };

export type AccountStatus = 'pending' | 'locked' | 'active';
export const ACCOUNT_STATUS: Record<AccountStatus, { label: string; tone: 'amber' | 'red' | 'green' }> = {
  pending: { label: 'Chờ duyệt', tone: 'amber' },
  locked: { label: 'Đã khóa', tone: 'red' },
  active: { label: 'Hoạt động', tone: 'green' },
};

/** Cùng thứ tự ưu tiên với Q01 cũ: chờ duyệt, rồi đã khóa, rồi hoạt động. */
export function accountStatus(a: Account): AccountStatus {
  return a.pendingApproval ? 'pending' : a.locked ? 'locked' : 'active';
}

/** Tên hiển thị như Q01 cũ: bệnh nhân hiện mã hồ sơ, không hiện họ tên. */
export function accountDisplayName(data: AppData, a: Account): string {
  return a.role === 'patient' ? (data.patients.find((p) => p.id === a.patientId)?.code ?? a.name) : a.name;
}

const fold = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

/** Tìm theo tên hiển thị hoặc tên đăng nhập, không phân biệt dấu và hoa thường; lọc theo trạng thái và vai trò. Giữ thứ tự dữ liệu. */
export function filterAccounts(
  data: AppData,
  query: string,
  status: AccountStatus | 'all',
  role: Role | 'all',
): Account[] {
  const q = fold(query.replace(/^@/, ''));
  return data.accounts.filter(
    (a) =>
      (status === 'all' || accountStatus(a) === status) &&
      (role === 'all' || a.role === role) &&
      (!q || fold(accountDisplayName(data, a)).includes(q) || fold(a.username).includes(q)),
  );
}

/** Nhật ký lỗi: mới nhất trước (như Q04 cũ), nhóm theo ngày giờ Việt Nam. Không bỏ bản ghi nào. */
export function groupErrorsByDay(
  list: SyncError[],
  status: 'open' | 'resolved' | 'all',
): { day: string; items: SyncError[] }[] {
  const shown = [...list]
    .filter((e) => status === 'all' || (status === 'open' ? !e.resolved : e.resolved))
    .sort((a, b) => b.at.localeCompare(a.at));
  const groups: { day: string; items: SyncError[] }[] = [];
  for (const e of shown) {
    const day = vnDay(e.at);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(e);
    else groups.push({ day, items: [e] });
  }
  return groups;
}

/**
 * Mô tả quyền theo vai trò, chỉ để đọc. Viết theo các kiểm tra quyền đang có trong src/lib/store.tsx và src/lib/access.ts;
 * vai trò gắn cố định với tài khoản, ứng dụng không có thao tác đổi vai trò.
 */
export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  doctor: [
    'Xem và quản lý hồ sơ bệnh nhân mình phụ trách: vết thương, ảnh, số đo, đánh giá, phác đồ.',
    'Giao và thu hồi máy cho bệnh nhân mình phụ trách.',
    'Xuất dữ liệu nghiên cứu khi được quản trị viên cấp quyền.',
  ],
  patient: [
    'Xem hồ sơ và phác đồ của chính mình.',
    'Nạp phác đồ vào máy được giao, báo bất thường, chọn cho phép dùng ảnh nghiên cứu.',
  ],
  admin: [
    'Duyệt và khóa tài khoản, cấp quyền xuất dữ liệu, đổi bác sĩ phụ trách.',
    'Đăng ký máy, xem lỗi đồng bộ, kiểm tra kết nối.',
    'Chỉ thấy mã hồ sơ, không mở được hồ sơ lâm sàng.',
  ],
};

export interface AdminActivity {
  key: string;
  at: string;
  deviceId?: string;
  kind: DeviceHistoryRow['kind'] | 'sync';
}

/**
 * Hoạt động gần đây ở Trang chủ quản trị: sự kiện máy và lỗi đồng bộ, mới trước.
 * Chỉ lấy nguồn mà quản trị viên đã xem được ở nhật ký máy và danh sách lỗi; không lấy nhật ký thao tác lâm sàng.
 */
export function recentAdminActivity(
  data: Pick<AppData, 'devices' | 'deviceEvents' | 'sessions' | 'deviceLinks' | 'syncErrors'>,
  limit: number,
): AdminActivity[] {
  return [
    ...data.devices.flatMap((d) =>
      deviceHistory(d.id, data.deviceEvents ?? [], data.sessions, data.deviceLinks ?? [])
        .slice(0, limit)
        .map((r) => ({ key: r.key, at: r.at, deviceId: d.id, kind: r.kind })),
    ),
    ...data.syncErrors.map((e) => ({ key: `e-${e.id}`, at: e.at, deviceId: e.deviceId, kind: 'sync' as const })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}
