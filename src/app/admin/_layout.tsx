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
          { name: 'index', title: 'Trang chủ', icon: 'home-outline' },
          { name: 'accounts', title: 'Tài khoản', icon: 'people-outline' },
          { name: 'devices', title: 'Máy plasma', short: 'Máy', icon: 'plasma-device' },
          { name: 'dataset', title: 'Dữ liệu', icon: 'server-outline' },
          {
            name: 'logs',
            title: 'Lỗi đồng bộ',
            short: 'Lỗi',
            icon: 'warning-outline',
            badge: tasks.errors.length,
          },
          { name: 'account', title: 'Cài đặt', icon: 'settings-outline', hidden: true },
        ]}
      />
    </PendingCount.Provider>
  );
}
