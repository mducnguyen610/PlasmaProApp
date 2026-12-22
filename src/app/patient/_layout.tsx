import { Redirect } from 'expo-router';

import { RoleTabs } from '@/components/RoleTabs';
import { PendingCount } from '@/components/TabActions';
import { patientTasks } from '@/lib/patientTasks';
import { useStore } from '@/lib/store';

/** Bốn tab chính, cùng thanh điều hướng với bác sĩ. Cài đặt mở từ biểu tượng ba chấm hoặc từ cuối Trang chủ. */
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
          { name: 'schedule', title: 'Lịch điều trị', icon: 'calendar-outline', iconOn: 'calendar' },
          { name: 'history', title: 'Hồ sơ và lịch sử', short: 'Hồ sơ', icon: 'document-text-outline', iconOn: 'document-text' },
          { name: 'device', title: 'Thiết bị', icon: 'plasma-device', iconOn: 'plasma-device' },
          { name: 'account', title: 'Cài đặt', icon: 'settings-outline', iconOn: 'settings', hidden: true },
        ]}
      />
    </PendingCount.Provider>
  );
}
