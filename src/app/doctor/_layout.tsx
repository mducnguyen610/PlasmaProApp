import { PendingCount } from '@/components/TabActions';
import { RoleTabs } from '@/components/RoleTabs';
import { doctorTasks } from '@/lib/doctorTasks';
import { useStore } from '@/lib/store';
import { features } from '@/lib/variant';

/** Năm tab chính. Bản thu thập có Dữ liệu thay cho Thiết bị. Cài đặt vẫn mở riêng. */
export default function DoctorTabs() {
  const { data, me, server } = useStore();
  const tasks = doctorTasks(data, me?.id);
  return (
    <PendingCount.Provider value={tasks.total}>
      <RoleTabs
        role="doctor"
        tabs={[
          { name: 'index', title: 'Trang chủ', icon: 'home-outline', iconOn: 'home' },
          { name: 'patients', title: 'Bệnh nhân', icon: 'people-outline', iconOn: 'people' },
          { name: 'images', title: 'Hình ảnh', icon: 'images-outline', iconOn: 'images', hidden: !!server },
          { name: 'evaluations', title: 'Đánh giá', icon: 'assessment-list', iconOn: 'assessment-list', hidden: !!server },
          { name: 'devices', title: 'Thiết bị', icon: 'plasma-device', iconOn: 'plasma-device', badge: tasks.faults.length, hidden: !features.devices || !!server },
          { name: 'account', title: 'Cài đặt', icon: 'settings-outline', iconOn: 'settings', hidden: true },
          { name: 'dataset', title: 'Dữ liệu', icon: 'server-outline', iconOn: 'server', hidden: !features.doctorExport },
        ]}
      />
    </PendingCount.Provider>
  );
}
