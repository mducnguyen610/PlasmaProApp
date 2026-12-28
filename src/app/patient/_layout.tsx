import { Redirect } from 'expo-router';

import { RoleTabs } from '@/components/roles/RoleTabs';
import { PendingCount } from '@/components/base/TabActions';
import { patientTasks } from '@/lib/patient/patientTasks';
import { useStore } from '@/lib/store';

/** Bốn tab chính xếp theo thứ tự dùng trong ngày: xem việc hôm nay, xem lịch, dùng máy, tra hồ sơ. Cùng thanh điều hướng với bác sĩ. Cài đặt mở từ biểu tượng ba chấm hoặc từ cuối Trang chủ. */
export default function PatientTabs() {
  const { data, me } = useStore();
  // Lần đầu đăng nhập: xem hướng dẫn trước khi vào Trang chủ (có thể bỏ qua).
  if (me?.role === 'patient' && !me.onboardingDoneAt) return <Redirect href="/onboarding" />;
  return (
    <PendingCount.Provider value={patientTasks(data, me?.patientId).total}>
      <RoleTabs
        role="patient"
        tabs={[
          { name: 'index', title: 'Trang chủ', icon: 'home-outline', iconOn: 'home' },
          { name: 'schedule', title: 'Lịch', icon: 'calendar-outline', iconOn: 'calendar' },
          { name: 'device', title: 'Máy plasma', short: 'Máy plasma', icon: 'plasma-device', iconOn: 'plasma-device' },
          { name: 'history', title: 'Hồ sơ', short: 'Hồ sơ', icon: 'document-text-outline', iconOn: 'document-text' },
          { name: 'account', title: 'Cài đặt', icon: 'settings-outline', iconOn: 'settings', hidden: true },
        ]}
      />
    </PendingCount.Provider>
  );
}
