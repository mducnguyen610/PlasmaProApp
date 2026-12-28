import { useState } from 'react';
import { Button, InfoRow, Muted, Notice, SectionTitle } from '@/components/base/ui';
import type { ServerWound } from '@/lib/server/serverApi';
import { care, PLAN_STATUS, SESSION_STATUS, type CareDevice, type CarePlan, type CareReport, type CareSession } from '@/lib/server/serverCare';

const at = (iso: string) => new Date(iso).toLocaleString('vi-VN');

interface Data { wounds: ServerWound[]; plans: Record<string, CarePlan[]>; sessions: CareSession[]; reports: CareReport[]; devices: CareDevice[] }

/** Bác sĩ theo dõi một hồ sơ trên máy chủ: xem phác đồ, giao máy, xem phiên và báo cáo. */
export function DoctorCare({ patientId, canEdit, loadWounds, busy, run }: {
  patientId: string; canEdit: boolean; loadWounds: () => Promise<ServerWound[]>; busy: boolean; run: (work: () => Promise<void>) => void;
}) {
  const [data, setData] = useState<Data | null>(null);

  const load = async () => {
    const wounds = await loadWounds();
    const [plans, sessions, reports, devices] = await Promise.all([
      Promise.all(wounds.map((w) => care.plans(w.id))), care.sessions(patientId), care.reports(), care.devices(),
    ]);
    setData({ wounds, sessions, devices, reports: reports.filter((r) => r.patientId === patientId), plans: Object.fromEntries(wounds.map((w, i) => [w.id, plans[i]])) });
  };

  if (!data) return <Button label="Theo dõi điều trị" variant="secondary" icon="pulse-outline" disabled={busy} onPress={() => run(load)} />;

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
      <Muted>Lập và đổi phác đồ ở màn Phác đồ của vết thương, sau khi mở hồ sơ trên máy chủ.</Muted>
      <SectionTitle>Máy</SectionTitle>
      {held ? <InfoRow label="Đang giữ" value={held.code} />
        : canEdit && free ? <Button label={`Giao máy ${free.code}`} variant="secondary" disabled={busy} onPress={() => run(async () => { await care.assign(free.id, patientId); await load(); })} />
        : <Muted>Chưa giao máy.</Muted>}
      <SectionTitle>Phiên điều trị</SectionTitle>
      {data.sessions.length ? data.sessions.map((s) => <InfoRow key={s.id} label={at(s.startedAt)} value={SESSION_STATUS[s.status] ?? s.status} />) : <Muted>Chưa đủ dữ liệu.</Muted>}
      <SectionTitle>Báo cáo</SectionTitle>
      {data.reports.length ? data.reports.map((r) => (
        <Notice key={r.id} tone={r.handledAt ? undefined : 'amber'}>
          {`${r.kind === 'device' ? 'Sự cố máy' : r.kind === 'wrong_wound' ? 'Phác đồ sai vết' : 'Triệu chứng'}: ${r.content}${r.painLevel === null ? '' : ` (đau ${r.painLevel}/10)`}${r.handledAt ? ', đã xử lý' : ''}`}
        </Notice>
      )) : <Muted>Chưa có báo cáo.</Muted>}
      {canEdit && data.reports.some((r) => !r.handledAt && r.kind === 'wrong_wound') && <Muted>Trả lời báo cáo phác đồ sai vết ở Việc cần làm, sau khi mở hồ sơ trên máy chủ.</Muted>}
      {canEdit && data.reports.some((r) => !r.handledAt && r.kind !== 'wrong_wound') && <Button label="Đánh dấu đã xử lý tất cả" variant="ghost" disabled={busy}
        onPress={() => run(async () => { for (const r of data.reports.filter((x) => !x.handledAt && x.kind !== 'wrong_wound')) await care.handleReport(r.id); await load(); })} />}
    </>
  );
}
