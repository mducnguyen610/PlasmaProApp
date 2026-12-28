import { Redirect, useLocalSearchParams } from 'expo-router';

import { DeviceList } from '@/components/equipment/DeviceList';
import { NoAccess } from '@/components/roles/Guard';
import { useStore } from '@/lib/store';

export default function DoctorDevices({ tab }: { tab?: boolean } = {}) {
  const { loc, request } = useLocalSearchParams<{ loc?: string; request?: string }>();
  const { me } = useStore();
  if (me?.role === 'admin') return <Redirect href="/admin/devices" />;
  if (me?.role !== 'doctor') return <NoAccess />;
  return <DeviceList key={request ?? loc} tab={tab} initial={loc === 'fault' ? 'fault' : 'all'} />;
}
