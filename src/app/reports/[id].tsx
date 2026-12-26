import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Section, Button, Card, Chip, Header, InfoRow, LinkRow, ListCard, Muted, Screen } from '@/components/ui';
import { canHandleReport, reportsVisibleTo } from '@/lib/access';
import { notify, success } from '@/lib/dialog';
import { fmtDateTime } from '@/lib/format';
import { doctorReportText, reportTitle } from '@/lib/reportView';
import { useLookups, useStore } from '@/lib/store';
import { woundShortName } from '@/lib/woundLocation';
import { doctorWoundName } from '@/lib/woundIdentity';
import { C, T, space } from '@/theme';

/**
 * 09/12/2026 (tab Quản lý): một báo cáo bất thường của bệnh nhân (triệu chứng hoặc sự cố máy). Bác sĩ mở từ Thông báo hoặc từ dải
 * "báo cáo cần xử lý" ở đầu hồ sơ; nhóm báo cáo đã rời tab Quản lý. Màn nêu hồ sơ, vết thương hoặc thiết bị liên quan (mỗi mục
 * mở được), nút đánh dấu đã xử lý (chỉ bác sĩ phụ trách, quy tắc giữ như cũ) và các báo cáo khác của cùng hồ sơ, kể cả đã xử lý.
 * Quyền xem theo reportsVisibleTo: bác sĩ phụ trách thấy mọi báo cáo của hồ sơ; bác sĩ khác không thấy; quản trị chỉ thấy sự cố máy.
 */
export default function ReportDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me, setReportHandled } = useStore();
  const { patient, wound, device } = useLookups();
  const [busy, setBusy] = useState(false);
  const visible = reportsVisibleTo(me, data);
  const r = data.reports.find((x) => x.id === id);
  if (!r) return <NoAccess notFound />;
  if (!visible.some((x) => x.id === r.id)) return <NoAccess />;
  const p = patient(r.patientId);
  const w = r.woundId ? wound(r.woundId) : undefined;
  const d = r.deviceId ? device(r.deviceId) : undefined;
  const canHandle = canHandleReport(data.accounts.find((a) => a.id === me?.id), data.patients.find((x) => x.id === r.patientId));
  const others = visible.filter((x) => x.patientId === r.patientId && x.id !== r.id)
    .sort((a, b) => Number(a.handled) - Number(b.handled) || b.date.localeCompare(a.date));
  const handle = async () => {
    setBusy(true);
    try { await setReportHandled(r.id); success('Đã xử lý báo cáo'); } catch (e) { notify('Chưa đánh dấu được', e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const doctor = me?.role === 'doctor';
  const site = w && w.patientId === r.patientId ? me?.role === 'doctor' ? doctorWoundName(w, data) : woundShortName(w) : undefined;
  const identity = p ? {
    patient: p, wound: !doctor && w?.patientId === p.id ? w.code : undefined,
    location: doctor ? site : me?.role === 'admin' && d ? `Máy ${d.code}` : undefined,
  } : undefined;
  const content = doctor ? doctorReportText(r, data.wounds) : r.content;
  return (
    <Screen header={<Header back title="Báo cáo bất thường" identity={identity} />}
      footer={canHandle && !r.handled ? <Button label="Đánh dấu đã xử lý" icon="checkmark-done-outline" loading={busy} onPress={() => void handle()} /> : null}>
      <Card testID={`bao-cao-${r.id}`} style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          <Chip label={r.kind === 'device' ? 'Sự cố máy' : 'Triệu chứng'} tone={r.kind === 'device' ? 'teal' : 'red'} />
          <Chip label={r.handled ? 'Đã xử lý' : 'Chưa xử lý'} tone={r.handled ? 'green' : 'amber'} icon={r.handled ? 'checkmark' : 'time-outline'} />
        </View>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{reportTitle(r)}</Text>
        <Text style={{ color: C.text }}>{content}</Text>
        <InfoRow label="Thời điểm báo" value={fmtDateTime(r.date)} />
        {/* 30/11/2026 (FR15, FR18): máy lưu lúc báo; báo cáo sự cố cũ không có mã máy ghi "chưa xác định". */}
        {r.kind === 'device' && <InfoRow label="Máy" value={d?.code ?? 'Chưa xác định'} />}
        {w && w.patientId === r.patientId && <InfoRow label="Vết thương" value={me?.role === 'doctor' ? doctorWoundName(w, data) : `${w.code} · ${w.location}`} />}
        {!canHandle && !r.handled ? <Muted>Chỉ bác sĩ phụ trách đánh dấu được là đã xử lý.</Muted> : null}
      </Card>

      {(me?.role === 'doctor' || (me?.role === 'admin' ? !!d : !!w)) && <>
      <Section title="Liên quan">
      <ListCard flat>
        {p && me?.role === 'doctor' ? <LinkRow testID="mo-ho-so-benh-nhan" icon="person-outline" tone="teal" title="Mở hồ sơ bệnh nhân"
          onPress={() => router.push({ pathname: '/patients/[id]', params: { id: p.id } })} /> : null}
        {w && me?.role !== 'admin' ? <LinkRow testID="mo-vet-thuong" icon="bandage-outline" tone="teal" title={me?.role === 'doctor' ? doctorWoundName(w, data) : `${woundShortName(w)} · ${w.code}`}
          onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: w.id } })} /> : null}
        {d && me?.role !== 'patient' ? <LinkRow testID="mo-thiet-bi" icon="plasma-device" tone="teal" title={d.code}
          onPress={() => router.push({ pathname: '/devices/[id]', params: { id: d.id } })} /> : null}
      </ListCard>
      </Section>
      </>}

      {others.length > 0 && <>
        <Section title={`Báo cáo khác của ${doctor ? 'bệnh nhân này' : p?.code ?? 'hồ sơ'} (${others.length})`}>
        <ListCard flat>
          {others.map((x) => (
            <LinkRow key={x.id} testID={`bao-cao-khac-${x.id}`} icon={x.kind === 'device' ? 'plasma-device' : 'chatbubble-ellipses-outline'} tone={x.handled ? 'gray' : 'amber'}
              title={reportTitle(x)} sub={`${fmtDateTime(x.date)} · ${x.handled ? 'Đã xử lý' : 'Chưa xử lý'}`}
              onPress={() => router.push({ pathname: '/reports/[id]', params: { id: x.id } })} />
          ))}
        </ListCard>
        </Section>
      </>}
    </Screen>
  );
}
