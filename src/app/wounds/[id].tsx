import { Redirect, useLocalSearchParams } from 'expo-router';

import { DoctorWound } from '@/components/wound/DoctorWound';
import { NoAccess, useCanView } from '@/components/roles/Guard';
import { PatientWoundDashboard } from '@/components/patient/PatientWoundDashboard';
import { useLookups, useStore } from '@/lib/store';
import { features } from '@/lib/variant';
import { woundVisits } from '@/lib/wound/visits';

// BS04 Chi tiết vết thương. Bệnh nhân: tổng quan theo tác vụ (N05). Bác sĩ: một trang.
export default function WoundDetail() {
  const { id, the, anh, moi } = useLocalSearchParams<{ id: string; the?: string; anh?: string; moi?: string }>();
  const { data, me } = useStore();
  const { wound, patient, imagesOf } = useLookups();
  const w = wound(id);
  const p = patient(w?.patientId);
  const canView = useCanView(p);
  if (!w || !p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;

  const isDoctor = me?.role === 'doctor';
  // N05 (vai trò khác bác sĩ, tức bệnh nhân): trang tổng quan theo tác vụ, các phần chuyên sâu mở màn riêng (PatientWoundDashboard).
  if (!isDoctor) {
    return <PatientWoundDashboard patient={p} wound={w} />;
  }
  // Trang vết thương của bác sĩ là một trang (DoctorWound). Đường dẫn cũ vẫn mở đúng chỗ: ?the=phac-do sang màn Phác đồ,
  // ?anh= hoặc ?moi= sang lần khám có ảnh đó; giá trị khác thì mở trang vết thương.
  if (the === 'phac-do' && features.plan)
    return <Redirect href={{ pathname: '/wound-plan/[woundId]', params: { woundId: w.id } }} />;
  const photo = anh ?? moi;
  const visit = photo
    ? woundVisits(w.id, imagesOf(w.id), data.evaluations, data.visits ?? []).find((v) => v.imageIds.includes(photo))
    : undefined;
  if (visit)
    return (
      <Redirect
        href={{
          pathname: '/visits/[visitKey]',
          params: { visitKey: visit.key, patientId: p.id, woundId: w.id, anh: photo! },
        }}
      />
    );
  return <DoctorWound patient={p} wound={w} />;
}
