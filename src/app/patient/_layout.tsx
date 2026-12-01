import { Redirect } from 'expo-router';

import { RoleTabs } from '@/components/RoleTabs';
import { useStore } from '@/lib/store';

/**
 * 30/11/2026: điều hướng bệnh nhân theo mẫu bác sĩ (logic chốt 25/11, TC-1..TC-4). Trang chủ không có thanh dưới; vào một chức năng thì
 * thanh dưới có 4 mục cố định, cùng thứ tự với 4 ô ở Trang chủ: Lịch điều trị, Hồ sơ và lịch sử, Thiết bị, Cài đặt; mục đang mở được tô nền.
 * Bỏ nút giữa mở Lịch trình vì đã có mục Lịch điều trị. Tên tuyến history, device, account giữ nguyên để liên kết cũ vẫn mở được.
 */
export default function PatientTabs() {
  const { me } = useStore();
  // Lần đầu đăng nhập: xem hướng dẫn 4 màn trước khi vào trang chủ (có thể bỏ qua).
  if (me?.role === 'patient' && !me.onboardingDoneAt) return <Redirect href="/onboarding" />;
  return (
    <RoleTabs
      role="patient"
      tabs={[
        { name: 'index', title: 'Trang chủ', icon: 'home-outline', iconOn: 'home', hidden: true },
        { name: 'schedule', title: 'Lịch điều trị', icon: 'calendar-outline', iconOn: 'calendar' },
        { name: 'history', title: 'Hồ sơ và lịch sử', icon: 'document-text-outline', iconOn: 'document-text' },
        { name: 'device', title: 'Thiết bị', icon: 'hardware-chip-outline', iconOn: 'hardware-chip' },
        { name: 'account', title: 'Cài đặt', icon: 'settings-outline', iconOn: 'settings' },
      ]}
    />
  );
}
