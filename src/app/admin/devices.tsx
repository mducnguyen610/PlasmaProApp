import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DeviceForm } from '@/components/equipment/DeviceForm';
import { DeviceList } from '@/components/equipment/DeviceList';
import { NoAccess } from '@/components/roles/Guard';
import { Muted, SimBadge } from '@/components/base/ui';
import { useStore } from '@/lib/store';

/** Danh mục máy của quản trị viên. Giao, thu hồi, khử khuẩn và xử lý lỗi do bác sĩ làm; quản trị viên đăng ký và sửa thông tin máy. */
export default function AdminDevices() {
  const { me } = useStore();
  const { loc, request } = useLocalSearchParams<{ loc?: string; request?: string }>();
  const [adding, setAdding] = useState(false);
  if (me?.role !== 'admin') return <NoAccess />;
  return (
    <>
      <DeviceList
        key={request ?? loc}
        tab
        initial={loc === 'fault' ? 'fault' : 'all'}
        actions={[
          {
            label: 'Đăng ký máy',
            icon: 'add-circle-outline',
            testID: 'dang-ky-thiet-bi',
            onPress: () => setAdding(true),
          },
          {
            label: 'Kiểm tra kết nối',
            icon: 'pulse-outline',
            testID: 'chan-doan-ket-noi',
            onPress: () => router.push('/device-diagnostics'),
          },
        ]}
      >
        <Muted>Bác sĩ là người giao, thu hồi, khử khuẩn và xử lý lỗi máy.</Muted>
        <SimBadge />
      </DeviceList>
      <DeviceForm visible={adding} onClose={() => setAdding(false)} />
    </>
  );
}
