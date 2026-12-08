/**
 * 09/12/2026 (chọn vị trí thống nhất): thêm vết thương cho hồ sơ bằng sơ đồ cơ thể và danh sách giải phẫu (thay ô chữ tự do).
 * Trùng vị trí với vết có sẵn: mở vết cũ, hoặc tạo mã vết mới kèm mô tả phân biệt (bắt buộc). Chỉ bác sĩ phụ trách, hồ sơ chưa lưu trữ.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { BodyLocationPicker } from '@/components/BodyLocationPicker';
import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess, useCanManage } from '@/components/Guard';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { Button, Card, Header, Notice, Screen } from '@/components/ui';
import type { LocationCode } from '@/lib/clinicalCatalog';
import { notify } from '@/lib/dialog';
import { patientTitle } from '@/lib/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import { sameLocationWounds, woundLocationProblem, woundLocationText } from '@/lib/woundLocation';

export default function WoundNew() {
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  const { data, me, addWound } = useStore();
  const { patient } = useLookups();
  const p = patient(patientId);
  const canManage = useCanManage(p);
  const [loc, setLoc] = useState<Partial<LocationCode>>({});
  const [detail, setDetail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const allowLeave = useDiscardGuard((!!loc.region || !!detail.trim()) && !busy);
  if (!p) return <NoAccess notFound />;
  if (!canManage || me?.role !== 'doctor') return <NoAccess />;
  if (p.archivedAt) return <Screen header={<Header back title="Thêm vết thương" />}><Notice icon="archive-outline">Hồ sơ đã lưu trữ, chỉ xem được.</Notice></Screen>;
  const complete = !!loc.region && !!loc.site && !!loc.side;
  const dupes = complete ? sameLocationWounds(data.wounds, p.id, loc as LocationCode) : [];
  const save = async () => {
    if (saving.current) return;
    const why = woundLocationProblem(loc, detail, dupes);
    if (why) { setError(why); return; }
    saving.current = true; setBusy(true); setError(null);
    try {
      const w = await addWound(p.id, woundLocationText(loc as LocationCode, detail), undefined, loc as LocationCode);
      allowLeave();
      router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
    } catch (e) {
      notify('Chưa thêm được vết thương', e instanceof Error ? e.message : String(e));
    } finally { saving.current = false; setBusy(false); }
  };
  return (
    <Screen header={<Header back title="Thêm vết thương" subtitle={patientTitle(p)} />}
      footer={<Button label={dupes.length ? 'Tạo mã vết mới' : 'Thêm vết thương'} icon="add" loading={busy} onPress={() => void save()} />}>
      <ClinicalContext patient={p} wound={null} />
      <Card>
        <BodyLocationPicker value={loc} onChange={(v) => { setLoc(v); setError(null); }} detail={detail} onDetail={(v) => { setDetail(v); setError(null); }} error={error ?? undefined} duplicates={dupes} />
      </Card>
      {error ? <Notice>{error}</Notice> : null}
    </Screen>
  );
}
