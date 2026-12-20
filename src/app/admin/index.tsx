import { HomeBar, HomeGreeting, HomeTiles, type HomeTile } from '@/components/HomeShell';
import { NoAccess } from '@/components/Guard';
import { Screen } from '@/components/ui';
import { useStore } from '@/lib/store';

/**
 * 01/12/2026: Trang chủ quản trị theo mẫu Trang chủ bác sĩ (khung HomeShell): thanh navy, phần chào, ô chức năng bằng nhau, không có
 * thanh dưới và không có số liệu. Năm ô cùng thứ tự với thanh dưới (admin/_layout.tsx). Quản trị không có mục Thông báo nên thanh trên
 * không có chuông; số lỗi chưa xử lý vẫn hiện ở mục Lỗi của thanh dưới. Quyền và các màn chức năng giữ nguyên.
 */
const TILES: HomeTile[] = [
  { key: 'accounts', title: 'Tài khoản', icon: 'people-outline', href: '/admin/accounts' },
  { key: 'dataset', title: 'Dữ liệu', icon: 'layers-outline', href: '/admin/dataset' },
  { key: 'devices', title: 'Thiết bị', icon: 'plasma-device', href: '/admin/devices' },
  // 14/12/2026: danh mục tiêu chí đánh giá dùng chung (màn ngoài thanh dưới, mở từ Trang chủ).
  { key: 'criteria', title: 'Tiêu chí đánh giá', icon: 'clipboard-outline', href: '/admin-criteria' },
  // 16/12/2026: khảo sát bộ tiêu chí (đợt, kết quả, thống kê sử dụng).
  { key: 'survey', title: 'Khảo sát và góp ý', icon: 'chatbox-ellipses-outline', href: '/admin-survey' },
  { key: 'logs', title: 'Lỗi đồng bộ', icon: 'warning-outline', href: '/admin/logs' },
  { key: 'settings', title: 'Cài đặt', icon: 'settings-outline', href: '/admin/account' },
];

export default function AdminHome() {
  const { me } = useStore();
  if (!me || me.role !== 'admin') return <NoAccess />;
  return (
    <Screen header={<HomeBar />}>
      <HomeGreeting hello="Xin chào, quản trị viên" name={me.name} />
      <HomeTiles tiles={TILES} />
    </Screen>
  );
}
