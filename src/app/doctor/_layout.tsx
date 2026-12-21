import { PendingCount } from '@/components/DoctorTabActions';
import { RoleTabs } from '@/components/RoleTabs';
import { doctorTasks } from '@/lib/doctorTasks';
import { useStore } from '@/lib/store';

/** Năm tab chính. Cài đặt và tuyến dữ liệu cũ vẫn mở riêng. */
export default function DoctorTabs() {
  const { data, me } = useStore();
  const tasks = doctorTasks(data, me?.id);
  return (
    <PendingCount.Provider value={tasks.total}>
      <RoleTabs
        role="doctor"
        tabs={[
          { name: 'index', title: 'Trang chủ', icon: 'home-outline', iconOn: 'home' },
          { name: 'patients', title: 'Bệnh nhân', icon: 'people-outline', iconOn: 'people' },
          { name: 'images', title: 'Hình ảnh', icon: 'images-outline', iconOn: 'images' },
          { name: 'evaluations', title: 'Đánh giá', icon: 'assessment-list', iconOn: 'assessment-list' },
          { name: 'devices', title: 'Thiết bị', icon: 'plasma-device', iconOn: 'plasma-device', badge: tasks.faults.length },
          { name: 'account', title: 'Cài đặt', icon: 'settings-outline', iconOn: 'settings', hidden: true },
          { name: 'dataset', title: 'Dữ liệu', icon: 'server-outline', iconOn: 'server', hidden: true },
        ]}
      />
    </PendingCount.Provider>
  );
}
