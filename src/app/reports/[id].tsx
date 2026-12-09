import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Header, InfoRow, LinkRow, ListCard, Muted, Screen, SectionTitle } from '@/components/ui';
import { canHandleReport, reportsVisibleTo } from '@/lib/access';
import { notify } from '@/lib/dialog';
import { fmtDateTime } from '@/lib/format';
import { reportTitle } from '@/lib/reportView';
import { useLookups, useStore } from '@/lib/store';
import { woundShortName } from '@/lib/woundLocation';
import { C, T } from '@/theme';

/**
 * 09/12/2026 (tab Quản lý): một báo cáo bất thường của bệnh nhân (triệu chứng hoặc sự cố máy). Bác sĩ mở từ Thông báo hoặc từ dải
 * "báo cáo cần xử lý" ở đầu hồ sơ; nhóm báo cáo đã rời tab Quản lý. Màn nêu mã bệnh nhân, vết thương hoặc thiết bị liên quan (mỗi mục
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
    try { await setReportHandled(r.id); } catch (e) { notify('Chưa đánh dấu được', e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  return (
    <Screen header={<Header back title="Báo cáo bất thường" subtitle={p ? `Hồ sơ ${p.code}` : undefined} />}>
      <Card testID={`bao-cao-${r.id}`} style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label={r.kind === 'device' ? 'Sự cố thiết bị' : 'Triệu chứng'} tone={r.kind === 'device' ? 'teal' : 'red'} />
          {r.painLevel !== undefined && <Chip label={`Mức đau ${r.painLevel}/10`} tone="gray" />}
          <Chip label={r.handled ? 'Đã xử lý' : 'Chưa xử lý'} tone={r.handled ? 'green' : 'amber'} icon={r.handled ? 'checkmark' : 'time-outline'} />
        </View>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{reportTitle(r)}</Text>
        <Text style={{ color: C.text }}>{r.content}</Text>
        <InfoRow label="Thời điểm báo" value={fmtDateTime(r.date)} />
        {/* 30/11/2026 (FR15, FR18): máy lưu lúc báo; báo cáo sự cố cũ không có mã máy ghi "chưa xác định". */}
        {r.kind === 'device' && !r.deviceId ? <InfoRow label="Máy" value="Chưa xác định" /> : null}
        {canHandle && !r.handled ? <Button label="Đánh dấu đã xử lý" icon="checkmark-done-outline" loading={busy} onPress={() => void handle()} /> : null}
        {!canHandle && !r.handled ? <Muted>Chỉ bác sĩ phụ trách đánh dấu đã xử lý.</Muted> : null}
      </Card>

      <SectionTitle>Liên quan</SectionTitle>
      <ListCard>
        {p ? <LinkRow testID="mo-ho-so-benh-nhan" icon="person-outline" tone="teal" title={`Hồ sơ ${p.code}`} sub="Mở hồ sơ bệnh nhân"
          onPress={() => router.push({ pathname: '/patients/[id]', params: { id: p.id } })} /> : null}
        {w ? <LinkRow testID="mo-vet-thuong" icon="bandage-outline" tone="teal" title={`${woundShortName(w)} · ${w.code}`} sub="Mở hồ sơ vết thương"
          onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: w.id } })} /> : null}
        {d ? <LinkRow testID="mo-thiet-bi" icon="plug-zap" tone="teal" title={d.code} sub="Mở thiết bị và lịch sử điều trị"
          onPress={() => router.push({ pathname: '/devices/[id]', params: { id: d.id } })} /> : null}
      </ListCard>

      {others.length > 0 && <>
        <SectionTitle>{`Báo cáo khác của ${p?.code ?? 'hồ sơ'} (${others.length})`}</SectionTitle>
        <ListCard>
          {others.map((x) => (
            <LinkRow key={x.id} testID={`bao-cao-khac-${x.id}`} icon={x.kind === 'device' ? 'plug-zap' : 'chatbubble-ellipses-outline'} tone={x.handled ? 'gray' : 'amber'}
              title={reportTitle(x)} sub={`${fmtDateTime(x.date)} · ${x.handled ? 'Đã xử lý' : 'Chưa xử lý'}`}
              onPress={() => router.push({ pathname: '/reports/[id]', params: { id: x.id } })} />
          ))}
        </ListCard>
      </>}
    </Screen>
  );
}
