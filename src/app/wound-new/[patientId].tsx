import { coverImage } from '@/lib/woundImages';
import { Onset } from '@/components/Onset';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { NoAccess, useCanManage } from '@/components/Guard';
import { CausePicker, type CauseDraft } from '@/components/assessment/AssessmentForm';

import { SiteChooser, DuplicateSheet, SiteProgress } from '@/components/WoundSitePicker';
import { BottomActionBar, Button, Header, Notice, Screen } from '@/components/ui';
import { causeProblem } from '@/lib/clinicalCatalog';
import { notify } from '@/lib/dialog';
import { todayIso, useLookups, useStore } from '@/lib/store';
import type { Wound } from '@/lib/types';
import { trackedSameLocation, woundLocationText } from '@/lib/woundLocation';
import { draftSummary, locationToDraft, draftToLocation, parseOnset, siteDraftProblem, type SiteDraft } from '@/lib/woundSites';


export default function WoundLocationScreen() {
  const { patientId, chup } = useLocalSearchParams<{ patientId: string; chup?: string }>();
  const { data, me, addWound } = useStore();
  const { patient, imagesOf } = useLookups();
  const capture = chup === '1';
  const isNew = capture && patientId === 'moi';
  const p = isNew ? undefined : patient(patientId);
  const canManage = useCanManage(p);
  const [step, setStep] = useState<1 | 3>(1);
  const [cause, setCause] = useState<CauseDraft>({});
  const [onset, setOnset] = useState('');
  const [draft, setDraft] = useState<SiteDraft>({});
  const [dupes, setDupes] = useState<Wound[] | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const backToAreas = () => { setStep(1); setDupes(null); };
  const back = () => { backToAreas(); };
  useEffect(() => {
    if (step === 1) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (me?.role !== 'doctor') return <NoAccess />;
  if (isNew) return <Redirect href="/patients/new?from=capture" />;
  if (!p) return <NoAccess notFound />;
  if (!canManage) return <NoAccess />;
  if (p?.archivedAt) return <Screen header={<Header back title="Vị trí vết thương" />}><Notice icon="archive-outline">Hồ sơ đã lưu trữ, chỉ xem được.</Notice></Screen>;

  const who = p.code;
  // Chỉ gợi ý vị trí chuẩn của hồ sơ bác sĩ đang quản lý, không lấy ghi chú tự do.
  const mine = new Set(data.patients.filter(x => x.doctorId === me?.id && !x.archivedAt).map(x=>x.id));
  const recent = data.wounds.filter(w=>mine.has(w.patientId) && !!w.locationCode)
    .sort((a,b)=>(b.updatedAt ?? b.startDate).localeCompare(a.updatedAt ?? a.startDate))
    .map(w=>locationToDraft(w.locationCode))
    .filter((d,i,all)=>draftSummary(d) && !siteDraftProblem(d) && all.findIndex(x=>draftSummary(x)===draftSummary(d))===i).slice(0,3);
  const problem = siteDraftProblem(draft);
  const on = parseOnset(onset, todayIso());
  const cProblem = causeProblem(cause) ?? on.error;
  const lastImage = (woundId: string) => coverImage(imagesOf(woundId), woundId, data.visits);

  // Vị trí đã xác nhận (đã qua bảng trùng nếu có): sang Bước 3 Nguyên nhân.
  const proceed = () => { setDupes(null); setStep(3); };
  // Đi tiếp với vị trí và nguyên nhân đã khai báo.
  const finish = async (later = false) => {
    const r = draftToLocation(draft);
    if (!r || saving.current || (later ? !capture || !!cause.group || !!onset : !!cProblem)) return;
    const c = { group: cause.group!, subtype: cause.subtype ?? null, confirmation: cause.confirmation! };
    if (capture) {
      router.push({ pathname: '/guided-capture', params: {
        luong: 'moi', bn: p.id, vung: r.loc.area!, kv: r.loc.region, vt: r.loc.site, ben: r.loc.side, ...(r.detail ? { mt: r.detail } : {}),
        ...(later ? {} : {ng: c.group, ...(c.subtype ? { ngc: c.subtype } : {}), xn: c.confirmation}), ...(on.value ? { kp: on.value } : {}),
      } });
      return;
    }
    saving.current = true; setBusy(true);
    try {
      const w = await addWound(p!.id, woundLocationText(r.loc, r.detail), undefined, r.loc, { cause: c, ...(on.value ? { onsetDate: on.value } : {}) });
      router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
    } catch (e) {
      notify('Chưa thêm được vết thương', e instanceof Error ? e.message : String(e));
    } finally { saving.current = false; setBusy(false); }
  };
  const confirmSite = () => {
    const r = draftToLocation(draft);
    if (!r) return;
    const same = trackedSameLocation(data.wounds, p.id, r.loc, r.detail);
    if (same.length) { setDupes(same); return; }
    proceed();
  };
  const continueExisting = (w: Wound) => {
    setDupes(null);
    if (capture) router.replace({ pathname: '/guided-capture', params: { woundId: w.id } });
    else router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
  };

  const site = step === 3 ? draftToLocation(draft) : undefined;
  return (
    <Screen header={<Header help="location" back title="Thêm vết thương"
      identity={{ patient: who, location: site ? woundLocationText(site.loc, site.detail) : undefined }} onBack={step > 1 ? back : undefined} />}
      footer={step === 1 ? <Button label="Xác nhận vị trí" icon="checkmark" disabled={!!problem} reason={problem ?? undefined} onPress={confirmSite} />
        : step === 3 ? <BottomActionBar>
          <Button label="Bước trước" icon="chevron-back" variant="ghost" onPress={back} disabled={busy} />
          <Button label={capture ? 'Tiếp tục chụp' : 'Tạo vết thương'} loading={busy} disabled={!!cProblem} onPress={() => void finish()} />
        </BottomActionBar> : undefined}>
      <SiteProgress step={step === 1 ? 1 : 2} total={2} />
      {step === 1 ? <SiteChooser recent={recent} draft={draft} onChange={setDraft} /> : <View style={{ gap: 14 }}>
        {capture && !cause.group && !onset && <Button label="Chụp trước, bổ sung trong phiếu"
          variant="secondary" onPress={() => void finish(true)} />}
        <CausePicker value={cause} onChange={setCause} />
        <Onset onset={onset} setOnset={setOnset} />
      </View>}
      <DuplicateSheet visible={!!dupes} wounds={dupes ?? []} lastImage={lastImage} busy={busy}
        onContinue={continueExisting} onCreate={() => void proceed()} onClose={() => setDupes(null)} />
    </Screen>
  );
}
