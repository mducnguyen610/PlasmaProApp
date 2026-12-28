import * as Crypto from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Button, Card, Empty, Field, InfoRow, Muted, Notice, SectionTitle, Segmented } from '@/components/base/ui';
import { care, PLAN_STATUS, queueFor, simulatedSession, TODAY_STATUS, type CareDevice, type CarePlan, type TodayItem } from '@/lib/server/serverCare';
import { queueStorage } from '@/lib/store';
import { problemText, type ChangeType } from '@/lib/server/syncQueue';
import { space } from '@/theme';

interface Data { items: TodayItem[]; plans: CarePlan[]; device?: CareDevice }

/** Bệnh nhân: lịch hôm nay, xác nhận đọc phác đồ, ghi phiên mô phỏng và gửi báo cáo. Ghi được cả khi mất mạng. */
export function PatientCare({ url, username, busy, run }: { url: string; username: string; busy: boolean; run: (work: () => Promise<void>) => void }) {
  const queue = useMemo(() => queueFor(queueStorage, url, username), [url, username]);
  const [data, setData] = useState<Data | null>(null);
  const [pending, setPending] = useState(0);
  const [note, setNote] = useState('');
  const [kind, setKind] = useState<'symptom' | 'device'>('symptom');
  const [content, setContent] = useState('');
  // Phiên vừa ghi còn chờ gửi: không cho bấm ghi lần nữa thành hai phiên.
  const [waiting, setWaiting] = useState<string[]>([]);

  const load = useCallback(async () => {
    const [today, devices] = await Promise.all([care.today(), care.devices()]);
    const plans = (await Promise.all(today.items.map((i) => care.plans(i.woundId)))).flat();
    setData({ items: today.items, plans, device: devices[0] });
  }, []);
  /** Gửi hàng đợi rồi tải lại. Mất mạng thì giữ hàng đợi, giữ dữ liệu đang xem. */
  const sync = useCallback(async () => {
    try {
      const result = await queue.flush();
      setNote(result.problems.map(problemText).join('\n'));
      await load();
      setWaiting([]);
    } finally {
      setPending(await queue.pending());
    }
  }, [queue, load]);
  useFocusEffect(useCallback(() => { run(sync); }, [run, sync]));

  const send = (type: ChangeType, body: Record<string, unknown>) => run(async () => {
    await queue.add({ changeId: Crypto.randomUUID(), type, data: body });
    setPending(await queue.pending());
    await sync();
  });

  return (
    <>
      {pending ? <Notice tone="amber" icon="cloud-upload-outline">{`Còn ${pending} mục chưa gửi cho bác sĩ.`}</Notice> : null}
      {note ? <Notice tone="red">{note}</Notice> : null}
      <Button label="Gửi và tải lại" variant="secondary" icon="refresh" disabled={busy} onPress={() => run(sync)} />
      {data && !data.items.length ? <Empty text="Chưa có phác đồ đang áp dụng." /> : null}
      {data?.items.map((item) => {
        const plan = data.plans.find((p) => p.id === item.planId)!;
        return (
          <Card key={item.planId} style={{ gap: space.s }} testID="phac-do-hom-nay">
            <InfoRow label="Phác đồ" value={`Phiên bản ${plan.version}, ${PLAN_STATUS[plan.status]}`} />
            <InfoRow label="Lịch" value={`${plan.sessionsPerDay ?? '?'} lần mỗi ngày, tới ${plan.endDate}`} />
            <InfoRow label="Hôm nay" value={TODAY_STATUS[item.status] ?? item.status} />
            {!plan.patientAckAt
              ? <Button label="Tôi đã đọc phác đồ" disabled={busy} onPress={() => send('plan.ack', { planId: plan.id })} />
              : data.device
                ? plan.status === 'active' && item.completed < (plan.sessionsPerDay ?? Infinity) && !waiting.includes(plan.id) && <Button label="Ghi lần điều trị mô phỏng" icon="checkmark" disabled={busy}
                    onPress={() => { setWaiting((all) => [...all, plan.id]); send('session.create', simulatedSession(plan, data.device!)); }} />
                : <Muted>Bạn chưa được giao máy nên chưa ghi được lần điều trị.</Muted>}
          </Card>
        );
      })}
      <Card flat style={{ gap: space.m }}>
        <SectionTitle>Gửi báo cáo</SectionTitle>
        <Segmented value={kind} options={[{ value: 'symptom', label: 'Triệu chứng' }, { value: 'device', label: 'Sự cố máy' }]} onChange={setKind} />
        <Field label="Nội dung" value={content} onChangeText={setContent} multiline />
        <Button label="Gửi báo cáo" icon="send-outline" disabled={busy || !content.trim()}
          onPress={() => { send('report.create', { id: Crypto.randomUUID(), kind, content: content.trim(), recordedAt: new Date().toISOString() }); setContent(''); }} />
      </Card>
    </>
  );
}
