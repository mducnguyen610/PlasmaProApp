import { PendingCount } from '@/components/base/TabActions';
import { RoleTabs } from '@/components/roles/RoleTabs';
import { doctorTasks } from '@/lib/roles/doctorTasks';
import { useStore } from '@/lib/store';
import { features } from '@/lib/variant';

/**
 * Ba tab theo việc. Bản thu thập có Dữ liệu thay cho Máy. Hình ảnh và Đánh giá là danh sách tra cứu, mở từ menu của Bệnh nhân
 * nên vẫn đánh dấu tab đó. Cài đặt mở riêng.
 */
export default function DoctorTabs() {
  const { data, me } = useStore();
  const tasks = doctorTasks(data, me?.id);
  return (
    <PendingCount.Provider value={tasks.total}>
      <RoleTabs
        role="doctor"
        tabs={[
          { name: 'index', title: 'Trang chủ', icon: 'home-outline', iconOn: 'home', badge: tasks.reports.length },
          { name: 'patients', title: 'Bệnh nhân', icon: 'people-outline', iconOn: 'people' },
          {
            name: 'images',
            title: 'Hình ảnh',
            icon: 'images-outline',
            iconOn: 'images',
            hidden: true,
            parent: 'patients',
          },
          {
            name: 'evaluations',
            title: 'Đánh giá',
            icon: 'assessment-list',
            iconOn: 'assessment-list',
            hidden: true,
            parent: 'patients',
          },
          {
            name: 'devices',
            title: 'Máy plasma',
            short: 'Máy plasma',
            icon: 'plasma-device',
            iconOn: 'plasma-device',
            badge: tasks.faults.length,
            hidden: !features.devices,
          },
          { name: 'account', title: 'Cài đặt', icon: 'settings-outline', iconOn: 'settings', hidden: true },
          {
            name: 'dataset',
            title: 'Dữ liệu',
            icon: 'server-outline',
            iconOn: 'server',
            hidden: !features.doctorExport,
          },
        ]}
      />
    </PendingCount.Provider>
  );
}
