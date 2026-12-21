import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DeviceView } from '@/components/DeviceView';
import { NoAccess } from '@/components/Guard';
import { Card, Header, InfoRow, Screen, SectionTitle, Segmented } from '@/components/ui';
import { reportsVisibleTo } from '@/lib/access';
import { fmtDateTime } from '@/lib/format';
import { useLookups, useStore } from '@/lib/store';

// BS07 – Lịch sử thiết bị: phiên sử dụng, thời gian, thông số thiết bị cung cấp.
export default function DeviceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tab, setTab] = useState<'overview' | 'log'>('overview');
  const { me, data } = useStore();
  const { device, patient } = useLookups();
  const d = device(id);
  const owner = patient(d?.patientId);
  // Giai đoạn B (CN4 D1): bác sĩ xem danh sách và trạng thái mọi máy (máy đã thu hồi không còn gắn bệnh nhân nào để khử khuẩn).
  // Thao tác vẫn do store kiểm: máy đang giao chỉ bác sĩ phụ trách bệnh nhân giữ máy.
  const allowed =
    !!d && !!me &&
    (me.role === 'admin' || me.role === 'doctor' || (me.role === 'patient' && me.patientId === owner?.id));
  if (!d) return <NoAccess notFound />;
  if (!allowed) return <NoAccess />;
  const doctor = me.role === 'doctor';
  const log = doctor && tab === 'log';
  return (
    <Screen rememberScroll={doctor ? d.id + tab : undefined} header={
      <Header back title="Thiết bị và nhật ký" subtitle={d.code} help={doctor ? 'deviceLog' : undefined} />
    }>
      {doctor && <Segmented<'overview' | 'log'> value={tab} onChange={setTab} options={[
        { value: 'overview', label: 'Tổng quan' }, { value: 'log', label: 'Nhật ký' },
      ]} />}
      {/* 27/11/2026 (FR15): báo cáo sự cố thiết bị của người đang giữ máy; quản trị và bác sĩ phụ trách thấy, bác sĩ khác không thấy. */}
      {!log && me.role !== 'patient' && (() => {
        // 30/11/2026: theo mã máy lưu lúc báo, không theo người đang giữ máy (máy giao lại không kéo theo báo cáo của người trước).
        const list = reportsVisibleTo(me, data).filter((r) => r.kind === 'device' && r.deviceId === d.id)
          .sort((a, b) => Number(!!a.handled) - Number(!!b.handled) || b.date.localeCompare(a.date));
        if (!list.length) return null;
        return <>
          <SectionTitle icon="warning-outline">Báo cáo sự cố thiết bị</SectionTitle>
          <Card>
            {list.map((r) => <InfoRow key={r.id} stack label={`${fmtDateTime(r.date)}${r.handled ? ' · Đã xử lý' : ' · Chưa xử lý'}`} value={`${r.content}${owner && r.patientId !== owner.id ? ' (người giữ máy trước)' : ''}`} />)}
          </Card>
        </>;
      })()}
      <DeviceView key={d.id} device={d} doctorLog={log} level={me.role === 'admin' ? 'tech' : doctor ? 'doctor' : 'patient'} />
    </Screen>
  );
}
