/**
 * 15/12/2026 (chọn vị trí trước khi chụp): "Vị trí vết thương" hai bước, thay sơ đồ cơ thể.
 * Bước 1 chọn vùng cơ thể (tự sang Bước 2), Bước 2 chọn vị trí cụ thể và bên, Xác nhận.
 * - ?chup=1 (luồng chụp, vết thương mới): Xác nhận mở thẳng camera; CHƯA tạo vết thương (vị trí đi theo tham số, vết chỉ tạo khi lưu ảnh),
 *   nên hủy chụp không để lại hồ sơ vết rỗng. patientId = 'moi': hồ sơ mới theo mã, tạo khi lưu ảnh.
 * - Không có ?chup (Hồ sơ bệnh nhân → Thêm vết thương): Xác nhận tạo vết thương rồi mở hồ sơ vết.
 * - Trùng vị trí với vết đang theo dõi của cùng bệnh nhân: bảng "Đã có vết thương tại vị trí này" (tiếp tục vết cũ, tạo vết mới, quay lại).
 *   Không tự gộp, không chặn tạo thêm vết cùng vị trí; mỗi vết có mã riêng.
 * Nút quay lại (thanh tiêu đề, phím Back Android) ở Bước 2 về Bước 1, giữ vùng đã chọn để đổi.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { NoAccess, useCanManage } from '@/components/Guard';
import { Text } from '@/components/Text';
import { AreaGrid, DuplicateSheet, SitePanel, SiteProgress } from '@/components/WoundSitePicker';
import { Button, Header, Notice, Screen } from '@/components/ui';
import { nextPatientCode } from '@/lib/captureRecord';
import { notify } from '@/lib/dialog';
import { useLookups, useStore } from '@/lib/store';
import type { Wound } from '@/lib/types';
import { trackedSameLocation, woundLocationText } from '@/lib/woundLocation';
import { draftToLocation, siteDraftProblem, type SiteDraft } from '@/lib/woundSites';
import { C, T } from '@/theme';

export default function WoundLocationScreen() {
  const { patientId, chup, visitId } = useLocalSearchParams<{ patientId: string; chup?: string; visitId?: string }>();
  const { data, me, addWound } = useStore();
  const { patient, imagesOf } = useLookups();
  const capture = chup === '1';
  const isNew = capture && patientId === 'moi';
  const p = isNew ? undefined : patient(patientId);
  const canManage = useCanManage(p);
  const [step, setStep] = useState<1 | 2>(1);
  const [draft, setDraft] = useState<SiteDraft>({});
  const [dupes, setDupes] = useState<Wound[] | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const backToAreas = () => { setStep(1); setDupes(null); };
  useEffect(() => {
    if (step !== 2) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { backToAreas(); return true; });
    return () => sub.remove();
  }, [step]);

  if (me?.role !== 'doctor') return <NoAccess />;
  if (!isNew && !p) return <NoAccess notFound />;
  if (p && !canManage) return <NoAccess />;
  if (p?.archivedAt) return <Screen header={<Header back title="Vị trí vết thương" />}><Notice icon="archive-outline">Hồ sơ đã lưu trữ, chỉ xem được.</Notice></Screen>;

  const who = p ? p.code : `${nextPatientCode(data.patients, data.counters.patient).code} (hồ sơ mới)`;
  const problem = siteDraftProblem(draft);
  const pickArea = (code: string) => {
    // Đổi vùng thì bỏ vị trí, bên đã chọn của vùng cũ.
    setDraft((d) => (d.area === code ? d : { area: code }));
    setTimeout(() => setStep(2), 120);
  };
  const lastImage = (woundId: string) => imagesOf(woundId).filter((i) => i.status !== 'excluded').sort((a, b) => b.captureDate.localeCompare(a.captureDate))[0];

  // Đi tiếp với vị trí đã xác nhận (đã qua bảng trùng nếu có).
  const proceed = async () => {
    const r = draftToLocation(draft);
    if (!r || saving.current) return;
    setDupes(null);
    if (capture) {
      router.push({ pathname: '/guided-capture', params: { luong: 'moi', bn: isNew ? 'moi' : p!.id, vung: r.loc.area!, kv: r.loc.region, vt: r.loc.site, ben: r.loc.side, ...(r.detail ? { mt: r.detail } : {}), ...(visitId ? { visitId } : {}) } });
      return;
    }
    saving.current = true; setBusy(true);
    try {
      const w = await addWound(p!.id, woundLocationText(r.loc, r.detail), undefined, r.loc);
      router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
    } catch (e) {
      notify('Chưa thêm được vết thương', e instanceof Error ? e.message : String(e));
    } finally { saving.current = false; setBusy(false); }
  };
  const confirmSite = () => {
    const r = draftToLocation(draft);
    if (!r) return;
    const same = p ? trackedSameLocation(data.wounds, p.id, r.loc, r.detail) : [];
    if (same.length) { setDupes(same); return; }
    void proceed();
  };
  const continueExisting = (w: Wound) => {
    setDupes(null);
    if (capture) router.replace({ pathname: '/guided-capture', params: { woundId: w.id, ...(visitId ? { visitId } : {}) } });
    else router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
  };

  return (
    <Screen header={<Header back title="Vị trí vết thương" subtitle={who} onBack={step === 2 ? backToAreas : undefined} />}
      footer={step === 2 ? <Button label="Xác nhận" icon="checkmark" loading={busy} disabled={!!problem} reason={problem ?? undefined} onPress={confirmSite} /> : undefined}>
      <SiteProgress step={step} />
      {step === 1
        ? <AreaGrid value={draft.area} onPick={pickArea} />
        : <SitePanel draft={draft} onChange={setDraft} />}
      {step === 2 ? <View style={{ alignItems: 'center' }}>
        <Text testID="doi-vung" accessibilityRole="button" onPress={backToAreas} style={{ color: C.primary, fontWeight: '600', fontSize: T.small, paddingVertical: 8 }}>Đổi vùng cơ thể</Text>
      </View> : null}
      <DuplicateSheet visible={!!dupes} wounds={dupes ?? []} lastImage={lastImage} busy={busy}
        onContinue={continueExisting} onCreate={() => void proceed()} onClose={() => setDupes(null)} />
    </Screen>
  );
}
