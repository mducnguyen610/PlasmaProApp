import { router, useLocalSearchParams } from 'expo-router';

import { ScalePicker } from '@/components/assessment/DeptTemplate';
import { useDept } from '@/components/assessment/useDept';
import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Header, Screen } from '@/components/ui';
import { useLookups, useStore } from '@/lib/store';

/**
 * 08/12/2026 (mẫu theo khoa): "Thêm đánh giá mới" mở từ hồ sơ một vết thương. Chọn thang; mã bệnh nhân và mã vết thương giữ sẵn,
 * không chọn lại. revPWAT dùng lại biểu mẫu hiện có; Mẫu của khoa mở danh sách mẫu kèm đúng vết thương này.
 */
export default function NewEvaluation() {
  const { woundId, visitId, imageId } = useLocalSearchParams<{ woundId: string; visitId?: string; imageId?: string }>();
  const { me } = useStore();
  const { wound, patient } = useLookups();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canManage = useCanManage(p);
  const dept = useDept();
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage) return <NoAccess />;
  return (
    <Screen header={<Header back title="Thêm đánh giá mới" subtitle={`${p.code} · ${w.code}`} />}>
      <ClinicalContext patient={p} wound={w} />
      <ScalePicker deptSub={dept.code ? `${dept.name} · ${dept.templates.length} mẫu` : 'Tài khoản chưa gắn khoa'}
        onPick={(s) => s === 'dept'
          ? router.push({ pathname: '/dept-templates', params: { woundId: w.id } })
          : router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, ...(visitId ? { visitId } : {}), ...(imageId ? { imageId } : {}) } })} />
    </Screen>
  );
}
