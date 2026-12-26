import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { Button, Field, InfoRow, Muted, Notice, SectionTitle } from '@/components/ui';
import { addDays } from '@/lib/course';
import type { ServerWound } from '@/lib/serverApi';
import { care, PLAN_STATUS, SESSION_STATUS, type CareDevice, type CarePlan, type CareReport, type CareSession } from '@/lib/serverCare';
import { todayIso } from '@/lib/store';

const at = (iso: string) => new Date(iso).toLocaleString('vi-VN');
const OPEN = ['active', 'paused', 'scheduled'];

interface Data { wounds: ServerWound[]; plans: Record<string, CarePlan[]>; sessions: CareSession[]; reports: CareReport[]; devices: CareDevice[] }

/** Bác sĩ theo dõi một hồ sơ trên máy chủ: ban hành phác đồ, giao máy, xem phiên và báo cáo. */
export function DoctorCare({ patientId, canEdit, loadWounds, busy, run }: {
  patientId: string; canEdit: boolean; loadWounds: () => Promise<ServerWound[]>; busy: boolean; run: (work: () => Promise<void>) => void;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [perDay, setPerDay] = useState('1');
  const [seconds, setSeconds] = useState('180');
  const [days, setDays] = useState('14');
  const [reason, setReason] = useState('');
  // Giữ nguyên mã khi bấm lại, để máy chủ không tạo hai phiên bản.
  const [planId, setPlanId] = useState(() => Crypto.randomUUID());

  const load = async () => {
    const wounds = await loadWounds();
    const [plans, sessions, reports, devices] = await Promise.all([
      Promise.all(wounds.map((w) => care.plans(w.id))), care.sessions(patientId), care.reports(), care.devices(),
    ]);
    setData({ wounds, sessions, devices, reports: reports.filter((r) => r.patientId === patientId), plans: Object.fromEntries(wounds.map((w, i) => [w.id, plans[i]])) });
  };

  if (!data) return <Button label="Theo dõi điều trị" variant="secondary" icon="pulse-outline" disabled={busy} onPress={() => run(load)} />;

  const issue = (woundId: string) => run(async () => {
    const count = Number(days);
    if (!reason.trim() || !(count >= 1 && count <= 365)) throw new Error('Nhập lý do và số ngày từ 1 đến 365.');
    const open = data.plans[woundId].filter((p) => OPEN.includes(p.status)).sort((a, b) => b.version - a.version)[0];
    const today = todayIso();
    await care.createPlan({
      id: planId, woundId, startDate: open?.startDate ?? today, endDate: addDays(today, count - 1), sessionsPerDay: Number(perDay), durationSec: Number(seconds),
      reason: reason.trim(), ...(open ? { planKey: open.planKey, baseVersion: open.version } : {}),
    });
    setPlanId(Crypto.randomUUID());
    setReason('');
    await load();
  });
  const held = data.devices.find((d) => d.patientId === patientId);
  const free = data.devices.find((d) => d.lifecycle === 'ready');

  return (
    <>
      <Button label="Tải lại theo dõi" variant="ghost" icon="refresh" disabled={busy} onPress={() => run(load)} />
      {data.wounds.map((w) => (
        <Muted key={w.id}>
          {w.code} {w.location}: {data.plans[w.id].length
            ? data.plans[w.id].map((p) => `Phiên bản ${p.version}, ${PLAN_STATUS[p.status]}, ${p.sessionsPerDay ?? '?'} lần/ngày tới ${p.endDate}${p.patientAckAt ? ', bệnh nhân đã đọc' : ''}`).join('; ')
            : 'chưa có phác đồ'}
        </Muted>
      ))}
      {canEdit && data.wounds.length > 0 && <>
        <SectionTitle>Ban hành phác đồ</SectionTitle>
        <Field label="Số lần mỗi ngày" value={perDay} onChangeText={setPerDay} inputMode="numeric" />
        <Field label="Thời gian mỗi lần (giây)" value={seconds} onChangeText={setSeconds} inputMode="numeric" />
        <Field label="Số ngày tính từ hôm nay" value={days} onChangeText={setDays} inputMode="numeric" />
        <Field label="Lý do" value={reason} onChangeText={setReason} />
        {data.wounds.map((w) => <Button key={w.id} label={`Ban hành cho ${w.code}`} icon="send-outline" disabled={busy} onPress={() => issue(w.id)} />)}
      </>}
      <SectionTitle>Máy</SectionTitle>
      {held ? <InfoRow label="Đang giữ" value={held.code} />
        : canEdit && free ? <Button label={`Giao máy ${free.code}`} variant="secondary" disabled={busy} onPress={() => run(async () => { await care.assign(free.id, patientId); await load(); })} />
        : <Muted>Chưa giao máy.</Muted>}
      <SectionTitle>Phiên điều trị</SectionTitle>
      {data.sessions.length ? data.sessions.map((s) => <InfoRow key={s.id} label={at(s.startedAt)} value={SESSION_STATUS[s.status] ?? s.status} />) : <Muted>Chưa đủ dữ liệu.</Muted>}
      <SectionTitle>Báo cáo</SectionTitle>
      {data.reports.length ? data.reports.map((r) => (
        <Notice key={r.id} tone={r.handledAt ? undefined : 'amber'}>
          {`${r.kind === 'device' ? 'Sự cố máy' : 'Triệu chứng'}: ${r.content}${r.painLevel === null ? '' : ` (đau ${r.painLevel}/10)`}${r.handledAt ? ', đã xử lý' : ''}`}
        </Notice>
      )) : <Muted>Chưa có báo cáo.</Muted>}
      {canEdit && data.reports.some((r) => !r.handledAt) && <Button label="Đánh dấu đã xử lý tất cả" variant="ghost" disabled={busy}
        onPress={() => run(async () => { for (const r of data.reports.filter((x) => !x.handledAt)) await care.handleReport(r.id); await load(); })} />}
    </>
  );
}
