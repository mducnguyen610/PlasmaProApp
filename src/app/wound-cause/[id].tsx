import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { Onset } from '@/components/wound/Onset';
import { readOnset, onsetText } from '@/lib/wound/woundSites';
import { router, useLocalSearchParams } from 'expo-router';
import { notify, success } from '@/lib/dialog';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { CausePicker, type CauseDraft } from '@/components/assessment/AssessmentForm';
import { NoAccess, useCanManage } from '@/components/roles/Guard';
import { Text } from '@/components/base/Text';
import { Button, Card, Header, InfoRow, Muted, Notice, Screen, SectionTitle } from '@/components/base/ui';
import { causeProblem, causeText } from '@/lib/assessment/clinicalCatalog';
import { fmtDateTime } from '@/lib/format';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { C, space } from '@/theme';

/** Ghi hoặc sửa nguyên nhân của vết thương. Nguyên nhân cũ giữ trong lịch sử; phiếu cũ vẫn ghi nguyên nhân tại thời điểm đánh giá. */
export default function WoundCauseEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me, setWoundCause } = useStore();
  const { wound, patient, account } = useLookups();
  const w = wound(id);
  const p = patient(w?.patientId);
  const canManage = useCanManage(p);
  const [cause, setCause] = useState<CauseDraft>(w?.cause ? { group: w.cause.group, subtype: w.cause.subtype } : {});
  const [unknown, setUnknown] = useState(!!w?.onsetUnknown);
  const legacy = w?.onsetDate?.length === 7 ? w.onsetDate.split('-').reverse().join('/') : undefined;
  const [onset, setOnset] = useState(w?.onsetDate?.split('-').reverse().join('/') ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage) return <NoAccess />;
  const save = async () => {
    const parsed =
      legacy && onset === legacy ? { value: undefined, error: null } : readOnset(onset, todayIso(), unknown);
    const e = causeProblem(cause) ?? parsed.error;
    if (e) {
      setError(e);
      return;
    }
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await setWoundCause(w.id, { group: cause.group!, subtype: cause.subtype ?? null }, parsed.value);
      success('Đã lưu nguyên nhân vết thương');
      router.back();
    } catch (x) {
      lock.current = false;
      notify('Chưa lưu được nguyên nhân', x instanceof Error ? x.message : undefined, save);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen
      header={<Header back identity={{ patient: p, location: doctorWoundName(w, data) }} title="Nguyên nhân" />}
      footer={
        <View style={{ gap: space.s }}>
          {error ? (
            <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>
              {error}
            </Text>
          ) : null}
          <Button label="Lưu nguyên nhân" icon="save-outline" loading={busy} onPress={() => void save()} />
        </View>
      }
    >
      {w.group && !w.cause ? (
        <Notice
          tone="blue"
          icon="information-circle-outline"
        >{`Hồ sơ đang ghi nhóm “${w.group}”. Chọn nguyên nhân tương ứng để lưu theo danh mục.`}</Notice>
      ) : null}
      <Card flat>
        <CausePicker
          value={cause}
          onChange={(v) => {
            setCause(v);
            setError('');
          }}
        />
      </Card>
      <Card flat>
        <Onset
          onset={onset}
          legacy={legacy}
          unknown={unknown}
          setOnset={(v, u) => {
            setOnset(v);
            setUnknown(u);
            setError('');
          }}
        />
        {w.onsetHistory?.map((h) => (
          <InfoRow key={h.at} label={fmtDateTime(h.at)} value={onsetText(h.before) + ' → ' + onsetText(h.after)} />
        ))}
      </Card>
      {w.causeHistory?.length || w.cause ? (
        <Card flat>
          <SectionTitle>Lịch sử nguyên nhân</SectionTitle>
          {w.cause ? (
            <InfoRow
              label={`Hiện tại · ${fmtDateTime(w.cause.at)}`}
              value={`${causeText(w.cause)} · ${account(w.cause.by)?.name ?? ''}`}
            />
          ) : null}
          {[...(w.causeHistory ?? [])].reverse().map((c) => (
            <InfoRow key={c.at} label={fmtDateTime(c.at)} value={`${causeText(c)} · ${account(c.by)?.name ?? ''}`} />
          ))}
          <Muted>Phiếu đánh giá cũ vẫn ghi nguyên nhân tại thời điểm đánh giá.</Muted>
        </Card>
      ) : null}
    </Screen>
  );
}
