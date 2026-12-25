import { Redirect } from 'expo-router';

import DoctorDevices from '@/app/devices/index';
import { features } from '@/lib/variant';

export default function DoctorDevicesTab() {
  if (!features.devices) return <Redirect href="/doctor" />;
  return <DoctorDevices tab />;
}
