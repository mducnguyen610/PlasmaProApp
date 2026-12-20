import { RoleTabs } from '@/components/RoleTabs';
import { useStore } from '@/lib/store';

/**
 * 01/12/2026: điều hướng quản trị theo mẫu bác sĩ. Trang chủ (index) không có thanh dưới; vào một chức năng thì thanh dưới có 5 mục,
 * cùng thứ tự với các ô ở Trang chủ, mục đang mở được tô nền. Danh sách tài khoản chuyển từ /admin sang /admin/accounts.
 * Tên tuyến "account" giữ nguyên; tên hiển thị là Cài đặt như bác sĩ và bệnh nhân.
 */
export default function AdminTabs() {
  const { data } = useStore();
  const open = data.syncErrors.filter((e) => !e.resolved).length;
  return (
    <RoleTabs
      role="admin"
      tabs={[
        { name: 'index', title: 'Trang chủ', icon: 'home-outline', iconOn: 'home', hidden: true },
        { name: 'accounts', title: 'Tài khoản', icon: 'people-outline', iconOn: 'people' },
        { name: 'dataset', title: 'Dữ liệu', icon: 'layers-outline', iconOn: 'layers' },
        { name: 'devices', title: 'Thiết bị', icon: 'plasma-device', iconOn: 'plasma-device' },
        { name: 'logs', title: 'Lỗi', icon: 'warning-outline', iconOn: 'warning', badge: open },
        { name: 'account', title: 'Cài đặt', icon: 'settings-outline', iconOn: 'settings' },
      ]}
    />
  );
}
