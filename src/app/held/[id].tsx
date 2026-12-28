import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NoAccess } from '@/components/roles/Guard';
import { LeadBlock } from '@/components/base/Lead';
import { ReasonSheet } from '@/components/wound/RecordParts';
import { Button, Card, Header, InfoRow, LinkRow, ListCard, Muted, Screen, Section } from '@/components/base/ui';
import { canHandleReport } from '@/lib/access';
import { notify, success } from '@/lib/dialog';
import { fmtDateTime } from '@/lib/format';
import { heldFor, heldRows, heldTitle } from '@/lib/assessment/heldView';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import { space } from '@/theme';

/** Một bản ghi điện thoại bệnh nhân gửi mà máy chủ chưa đưa vào hồ sơ. Bác sĩ phụ trách nhận vào hồ sơ, hoặc ghi lý do không dùng. */
export default function HeldRecord() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me, resolveHeld } = useStore();
  const { patient } = useLookups();
  const [busy, setBusy] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const h = data.heldChanges?.find((x) => x.id === id);
  if (!h) return <NoAccess notFound />;
  const p = patient(h.patientId);
  if (
    !canHandleReport(
      data.accounts.find((a) => a.id === me?.id),
      p,
    )
  )
    return <NoAccess />;
  const others = heldFor(data, me?.id).filter((x) => x.patientId === h.patientId && x.id !== h.id);
  const rows = heldRows(h, data);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/notifications'));
  const accept = async () => {
    setBusy(true);
    try {
      await resolveHeld(h.id, 'accept');
      success('Đã đưa vào hồ sơ');
      leave();
    } catch (e) {
      notify('Chưa đưa vào hồ sơ được', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const drop = (
    <Button label="Không dùng bản ghi này" variant="secondary" disabled={busy} onPress={() => setDismissing(true)} />
  );
  return (
    <Screen
      header={<Header back title="Bản ghi chờ xem" identity={p ? { patient: p } : undefined} />}
      footer={
        h.acceptable ? (
          <View style={{ gap: space.s }}>
            <Button label="Đưa vào hồ sơ" icon="checkmark-done-outline" loading={busy} onPress={() => void accept()} />
            {drop}
          </View>
        ) : (
          drop
        )
      }
    >
      <LeadBlock
        testID={`ban-ghi-${h.id}`}
        long
        tone="attention"
        eyebrow="Chưa tính vào hồ sơ"
        title={heldTitle(h)}
        lines={[h.message, `Nhận lúc: ${fmtDateTime(h.receivedAt)}`]}
      />
      <Section title="Nội dung điện thoại gửi">
        {rows.length ? (
          <Card>
            {rows.map((r) => (
              <InfoRow key={r.label} label={r.label} value={r.value} />
            ))}
          </Card>
        ) : (
          <Muted>Không đọc được nội dung.</Muted>
        )}
      </Section>
      <Muted>
        {h.acceptable
          ? 'Hỏi bệnh nhân trước khi đưa vào hồ sơ. Bản ghi được nhận sẽ tính như các bản ghi khác.'
          : 'Nội dung này không đưa vào hồ sơ được. Hãy hỏi bệnh nhân, rồi ghi lý do không dùng. Bản gốc vẫn được giữ trên máy chủ.'}
      </Muted>
      {others.length > 0 && (
        <Section title={`Bản ghi khác của bệnh nhân này (${others.length})`}>
          <ListCard>
            {others.map((x) => (
              <LinkRow
                key={x.id}
                icon="time-outline"
                tone="amber"
                title={heldTitle(x)}
                sub={fmtDateTime(x.receivedAt)}
                onPress={() => router.push({ pathname: '/held/[id]', params: { id: x.id } })}
              />
            ))}
          </ListCard>
        </Section>
      )}
      <ReasonSheet
        visible={dismissing}
        testID="bang-khong-dung"
        title="Không dùng bản ghi này"
        target={[patientTitle(p), heldTitle(h)].filter(Boolean).join(' · ')}
        consequence="Bản ghi không vào hồ sơ và không tính vào tiến độ. Bản gốc và lý do được giữ trên máy chủ."
        confirmLabel="Lưu lý do"
        onClose={() => setDismissing(false)}
        onConfirm={async (reason) => {
          await resolveHeld(h.id, 'dismiss', reason);
          success('Đã lưu lý do');
          leave();
        }}
      />
    </Screen>
  );
}
