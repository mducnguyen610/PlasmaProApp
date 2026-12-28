import { coverImage } from '@/lib/images/woundImages';
import { Onset } from '@/components/wound/Onset';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { space } from '@/theme';

import { NoAccess, useCanManage } from '@/components/roles/Guard';
import { CausePicker, type CauseDraft } from '@/components/assessment/AssessmentForm';

import { SiteChooser, DuplicateSheet, SiteProgress } from '@/components/wound/WoundSitePicker';
import { BottomActionBar, Button, Field, Header, Notice, Screen } from '@/components/base/ui';
import { causeProblem } from '@/lib/assessment/clinicalCatalog';
import { notify } from '@/lib/dialog';
import { todayIso, useLookups, useStore } from '@/lib/store';
import type { Wound } from '@/lib/types';
import { DETAIL_MAX, trackedSameLocation, woundLocationText, woundShortName } from '@/lib/wound/woundLocation';
import { isOtherSite, draftToLocation, readOnset, siteDraftProblem, type SiteDraft } from '@/lib/wound/woundSites';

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
  const [unknown, setUnknown] = useState(false);
  const [onset, setOnset] = useState('');
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [draft, setDraft] = useState<SiteDraft>({});
  const [dupes, setDupes] = useState<Wound[] | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const backToAreas = () => {
    setStep(1);
    setDupes(null);
  };
  const back = () => {
    backToAreas();
  };
  useEffect(() => {
    if (step === 1) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (me?.role !== 'doctor') return <NoAccess />;
  if (isNew) return <Redirect href="/patients/new?from=capture" />;
  if (!p) return <NoAccess notFound />;
  if (!canManage) return <NoAccess />;
  if (p?.archivedAt)
    return (
      <Screen header={<Header back title="Vị trí vết thương" />}>
        <Notice tone="gray" icon="archive-outline">
          Hồ sơ đã lưu trữ, chỉ xem được.
        </Notice>
      </Screen>
    );

  const problem = siteDraftProblem(draft);
  const on = readOnset(onset, todayIso(), unknown);
  const cProblem = causeProblem(cause) ?? on.error;
  const lastImage = (woundId: string) => coverImage(imagesOf(woundId), woundId, data.visits);

  const selected = draftToLocation(draft);
  const site = selected && { ...selected, detail: selected.detail || note.trim().replace(/\s+/g, ' ') };
  const proceed = () => {
    if (!site) return;
    setDupes(null);
    if (!capture) {
      setStep(3);
      return;
    }
    const { loc, detail } = site;
    router.push({
      pathname: '/guided-capture',
      params: {
        luong: 'moi',
        bn: p.id,
        vung: loc.area!,
        kv: loc.region,
        vt: loc.site,
        ben: loc.side,
        ...(loc.surface ? { mat: loc.surface } : {}),
        ...(loc.digit ? { ngon: loc.digit } : {}),
        ...(detail ? { mt: detail } : {}),
      },
    });
  };
  const finish = async () => {
    const r = site;
    if (!r || saving.current || capture || cProblem) return;
    const c = { group: cause.group!, subtype: cause.subtype ?? null };
    saving.current = true;
    setBusy(true);
    try {
      const w = await addWound(p!.id, woundLocationText(r.loc, r.detail), undefined, r.loc, {
        cause: c,
        ...(on.value ? { onsetDate: on.value } : { onsetUnknown: true }),
      });
      router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
    } catch (e) {
      notify('Chưa thêm được vết thương', e instanceof Error ? e.message : String(e));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const confirmSite = () => {
    const r = site;
    if (!r) return;
    const same = trackedSameLocation(data.wounds, p.id, r.loc, r.detail);
    if (same.length) {
      setDupes(same);
      return;
    }
    proceed();
  };
  const continueExisting = (w: Wound) => {
    setDupes(null);
    if (capture) router.replace({ pathname: '/guided-capture', params: { woundId: w.id } });
    else router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
  };

  return (
    <Screen
      header={
        <Header
          help="location"
          back
          title="Thêm vết thương"
          identity={{
            patient: p,
            location:
              step === 3 && site
                ? woundShortName({ location: woundLocationText(site.loc, site.detail), locationCode: site.loc })
                : undefined,
          }}
          onBack={step > 1 ? back : undefined}
        />
      }
      footer={
        step === 1 && draft.area ? (
          <Button
            label="Xác nhận vị trí"
            icon="checkmark"
            disabled={!!problem}
            reason={problem ?? undefined}
            onPress={confirmSite}
          />
        ) : step === 3 ? (
          <BottomActionBar>
            <Button label="Bước trước" icon="chevron-back" variant="ghost" onPress={back} disabled={busy} />
            <Button label="Tạo vết thương" loading={busy} disabled={!!cProblem} onPress={() => void finish()} />
          </BottomActionBar>
        ) : undefined
      }
    >
      {!capture && <SiteProgress step={step === 1 ? 1 : 2} total={2} />}
      {step === 1 ? (
        <>
          <SiteChooser
            draft={draft}
            onChange={(next) => {
              setDraft(next);
              setNote('');
              setNoteOpen(false);
            }}
          />
          {site && !isOtherSite(site.loc.site) && !noteOpen && (
            <View style={{ marginTop: -space.m }}>
              <Button label="Thêm mô tả phân biệt" icon="add" variant="ghost" onPress={() => setNoteOpen(true)} />
            </View>
          )}
          {site && !isOtherSite(site.loc.site) && noteOpen && (
            <Field
              label="Mô tả phân biệt"
              optional
              value={note}
              onChangeText={setNote}
              placeholder="Ví dụ cách mắt cá 3 cm"
              maxLength={DETAIL_MAX}
            />
          )}
        </>
      ) : (
        <View style={{ gap: space.m }}>
          <CausePicker value={cause} onChange={setCause} />
          <Onset
            onset={onset}
            unknown={unknown}
            setOnset={(v, u) => {
              setOnset(v);
              setUnknown(u);
            }}
          />
        </View>
      )}
      <DuplicateSheet
        visible={!!dupes}
        wounds={dupes ?? []}
        lastImage={lastImage}
        busy={busy}
        onContinue={continueExisting}
        onCreate={() => void proceed()}
        onClose={() => setDupes(null)}
      />
    </Screen>
  );
}
