import { Redirect, useLocalSearchParams } from 'expo-router';

import { NoAccess, useCanManage } from '@/components/roles/Guard';
import { useLookups, useStore } from '@/lib/store';

/**
 * Bỏ màn chọn thang (PUSH 3.0, revPWAT, Mẫu của khoa). Mọi phiếu mới dùng danh mục tiêu chí dùng chung,
 * nên "Thêm đánh giá mới" mở thẳng phiếu 6 bước của đúng vết, giữ lượt khám và ảnh truyền vào. Đường dẫn cũ vẫn dùng được.
 */
export default function NewEvaluation() {
  const { woundId, visitId, imageId } = useLocalSearchParams<{ woundId: string; visitId?: string; imageId?: string }>();
  const { me } = useStore();
  const { wound, patient } = useLookups();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canManage = useCanManage(p);
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage) return <NoAccess />;
  return (
    <Redirect
      href={{
        pathname: '/evaluate/[woundId]',
        params: { woundId: w.id, ...(visitId ? { visitId } : {}), ...(imageId ? { imageId } : {}) },
      }}
    />
  );
}
