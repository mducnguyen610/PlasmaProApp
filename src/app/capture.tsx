import { Redirect, useLocalSearchParams } from 'expo-router';

import { NoAccess } from '@/components/roles/Guard';
import { canScanPatient } from '@/lib/patient/barcodeVault';
import { useStore } from '@/lib/store';

/** Chọn vết để chụp nằm ngay trong hồ sơ (CaptureWoundSheet). Đường dẫn cũ mở hồ sơ kèm bảng chọn, chưa có bệnh nhân thì quét hoặc chọn trước. */
export default function PickCaptureTarget() {
  const { bn } = useLocalSearchParams<{ bn?: string }>();
  const { data, me } = useStore();
  if (me?.role !== 'doctor') return <NoAccess />;
  const chosen = data.patients.find((p) => p.id === bn && p.doctorId === me.id && !p.archivedAt);
  if (!chosen) return <Redirect href={canScanPatient ? '/patients/new?from=capture' : '/doctor/patients'} />;
  return <Redirect href={{ pathname: '/patients/[id]', params: { id: chosen.id, chup: '1' } }} />;
}
