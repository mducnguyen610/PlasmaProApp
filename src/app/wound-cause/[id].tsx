import { Onset } from '@/components/Onset';
import { parseOnset, onsetText } from '@/lib/woundSites';
import { router, useLocalSearchParams } from 'expo-router';
import { notify, success } from '@/lib/dialog';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { CausePicker, type CauseDraft } from '@/components/assessment/AssessmentForm';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, InfoRow, Muted, Screen, SectionTitle } from '@/components/ui';
import { causeProblem, causeText } from '@/lib/clinicalCatalog';
import { fmtDateTime } from '@/lib/format';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { C } from '@/theme';

/** 01/12/2026 (mục 10): ghi hoặc sửa nguyên nhân của vết thương. Nguyên nhân cũ giữ trong lịch sử; đánh giá cũ giữ nguyên nguyên nhân lúc đánh giá. */
export default function WoundCauseEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me, setWoundCause } = useStore();
  const { wound, patient, account } = useLookups();
  const w = wound(id);
  const p = patient(w?.patientId);
  const canManage = useCanManage(p);
  const [cause, setCause] = useState<CauseDraft>(w?.cause ? { group: w.cause.group, subtype: w.cause.subtype, confirmation: w.cause.confirmation } : {});
  const [onset, setOnset] = useState(w?.onsetDate?.split('-').reverse().join('/') ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage) return <NoAccess />;
  const save = async () => {
    const parsed = parseOnset(onset, todayIso());
    const e = causeProblem(cause) ?? parsed.error;
    if (e) { setError(e); return; }
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await setWoundCause(w.id, { group: cause.group!, subtype: cause.subtype ?? null, confirmation: cause.confirmation! }, parsed.value); success('Đã lưu nguyên nhân vết thương'); router.back(); }
    catch (x) { lock.current = false; notify('Chưa lưu được nguyên nhân', x instanceof Error ? x.message : undefined, save); }
    finally { setBusy(false); }
  };
  return (
    <Screen header={<Header back identity={{ patient: p.code, wound: w.code, location: w.location }} title="Nguyên nhân vết thương" />}
      footer={<View style={{ gap: 8 }}>{error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
        <Button label="Lưu nguyên nhân" icon="save-outline" loading={busy} onPress={() => void save()} /></View>}>
      <Card><CausePicker value={cause} onChange={(v) => { setCause(v); setError(''); }} /></Card>
      <Card><Onset onset={onset} setOnset={setOnset} />
        {w.onsetHistory?.map(h => <InfoRow key={h.at} label={fmtDateTime(h.at)} value={onsetText(h.before) + ' → ' + onsetText(h.after)} />)}
      </Card>
      {w.causeHistory?.length || w.cause ? <Card>
        <SectionTitle>Lịch sử nguyên nhân</SectionTitle>
        {w.cause ? <InfoRow label={`Hiện tại · ${fmtDateTime(w.cause.at)}`} value={`${causeText(w.cause)} · ${account(w.cause.by)?.name ?? ''}`} /> : null}
        {[...(w.causeHistory ?? [])].reverse().map((c) => <InfoRow key={c.at} label={fmtDateTime(c.at)} value={`${causeText(c)} · ${account(c.by)?.name ?? ''}`} />)}
        <Muted>Đánh giá cũ giữ nguyên nguyên nhân ghi lúc đánh giá.</Muted>
      </Card> : null}
    </Screen>
  );
}
