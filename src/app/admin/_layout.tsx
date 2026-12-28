import { RoleTabs } from '@/components/roles/RoleTabs';
import { PendingCount } from '@/components/base/TabActions';
import { adminTasks } from '@/lib/roles/adminTasks';
import { useStore } from '@/lib/store';

/** Năm tab chính, cùng thanh điều hướng với bác sĩ. Cài đặt mở từ biểu tượng ba chấm. */
export default function AdminTabs() {
  const { data } = useStore();
  const tasks = adminTasks(data);
  return (
    <PendingCount.Provider value={tasks.total}>
      <RoleTabs
        role="admin"
        tabs={[
          { name: 'index', title: 'Trang chủ', icon: 'home-outline', iconOn: 'home' },
          { name: 'accounts', title: 'Tài khoản', icon: 'people-outline', iconOn: 'people' },
          { name: 'devices', title: 'Máy plasma', short: 'Máy', icon: 'plasma-device', iconOn: 'plasma-device' },
          { name: 'dataset', title: 'Dữ liệu', icon: 'layers-outline', iconOn: 'layers' },
          {
            name: 'logs',
            title: 'Lỗi đồng bộ',
            short: 'Lỗi',
            icon: 'warning-outline',
            iconOn: 'warning',
            badge: tasks.errors.length,
          },
          { name: 'account', title: 'Cài đặt', icon: 'settings-outline', iconOn: 'settings', hidden: true },
        ]}
      />
    </PendingCount.Provider>
  );
}
