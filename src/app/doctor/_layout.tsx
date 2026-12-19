import { RoleTabs } from '@/components/RoleTabs';
import { doctorTasks } from '@/lib/doctorTasks';
import { useStore } from '@/lib/store';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 3): Trang chủ không có thanh dưới. Vào một chức năng thì thanh dưới có bốn mục.
 * 02/12/2026 (dashboard và điều hướng bác sĩ): bốn mục là Hồ sơ, Hình ảnh, Đánh giá, Cài đặt, trùng bốn ô ở Trang chủ.
 * Dữ liệu không còn trên thanh: bộ lọc, trạng thái dữ liệu và số liệu ảnh đã gộp vào Hình ảnh; tuyến "dataset" giữ lại, chuyển sang Hình ảnh.
 * 05/12/2026: bốn mục là Hồ sơ bệnh nhân, Hình ảnh, Đánh giá, Thiết bị (trùng bốn ô Trang chủ). Cài đặt mở từ menu góc phải Trang chủ,
 * không nằm trên thanh. Tên tuyến "account", "dataset", "devices" giữ nguyên để liên kết cũ vẫn mở được.
 */
export default function DoctorTabs() {
  const { data, me } = useStore();
  const tasks = doctorTasks(data, me?.id);
  return (
    <RoleTabs
      role="doctor"
      tabs={[
        { name: 'index', title: 'Trang chủ', icon: 'home-outline', iconOn: 'home', hidden: true },
        { name: 'patients', title: 'Hồ sơ bệnh nhân', icon: 'people-outline', iconOn: 'people' },
        { name: 'images', title: 'Hình ảnh', icon: 'images-outline', iconOn: 'images' },
        { name: 'evaluations', title: 'Đánh giá', icon: 'assessment-list', iconOn: 'assessment-list' },
        { name: 'devices', title: 'Thiết bị', icon: 'plasma-device', iconOn: 'plasma-device', badge: tasks.faults.length },
        { name: 'account', title: 'Cài đặt', icon: 'settings-outline', iconOn: 'settings', hidden: true },
        { name: 'dataset', title: 'Dữ liệu', icon: 'server-outline', iconOn: 'server', hidden: true },
      ]}
    />
  );
}
