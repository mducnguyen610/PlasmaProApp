import { RoleTabs } from '@/components/RoleTabs';
import { doctorTasks } from '@/lib/doctorTasks';
import { useStore } from '@/lib/store';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 3): Trang chủ không có thanh dưới. Vào một chức năng thì thanh dưới có bốn mục quản lý:
 * Hồ sơ bệnh nhân, Hình ảnh, Đánh giá, Dữ liệu. Thiết bị và Cài đặt vẫn mở được (menu ở Trang chủ), không nằm trên thanh.
 * Tên tuyến "account", "dataset", "devices" giữ nguyên để liên kết cũ vẫn mở được.
 */
export default function DoctorTabs() {
  const { data, me } = useStore();
  const tasks = doctorTasks(data, me?.id);
  return (
    <RoleTabs
      role="doctor"
      tabs={[
        { name: 'index', title: 'Trang chủ', icon: 'home-outline', iconOn: 'home', hidden: true },
        { name: 'patients', title: 'Hồ sơ', icon: 'people-outline', iconOn: 'people' },
        { name: 'images', title: 'Hình ảnh', icon: 'images-outline', iconOn: 'images' },
        { name: 'evaluations', title: 'Đánh giá', icon: 'clipboard-outline', iconOn: 'clipboard' },
        { name: 'dataset', title: 'Dữ liệu', icon: 'server-outline', iconOn: 'server' },
        { name: 'devices', title: 'Thiết bị', icon: 'plug-zap', iconOn: 'plug-zap', badge: tasks.faults.length, hidden: true },
        { name: 'account', title: 'Cài đặt', icon: 'settings-outline', iconOn: 'settings', hidden: true },
      ]}
    />
  );
}
