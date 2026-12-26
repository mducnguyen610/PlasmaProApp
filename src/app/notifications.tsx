import { patientTitle } from '@/lib/patientIdentity';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useActivityDay } from '@/components/ActivityHeading';
import { DoctorTodoRows } from '@/components/DoctorTodoList';
import { NoAccess } from '@/components/Guard';
import { FlatRow, FlatRows } from '@/components/Lead';
import { AdminNotices, PatientNotices } from '@/components/RoleNotices';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Empty, Header, LinkRow, ListCard, Screen, Section } from '@/components/ui';
import { doctorTasks } from '@/lib/doctorTasks';
import { doctorTodo } from '@/lib/doctorTodo';
import { fmtDateTime } from '@/lib/format';
import { photoName } from '@/lib/photoShape';
import { REPORT_HIGH_PAIN } from '@/lib/reportView';
import { doctorWoundName } from '@/lib/woundIdentity';
import { useLookups, useStore } from '@/lib/store';
import { features } from '@/lib/variant';
import { C, T } from '@/theme';

export default function Notifications() {
  const { me } = useStore();
  if (me?.role === 'patient') return <PatientNotices />;
  if (me?.role === 'admin') return <AdminNotices />;
  return <DoctorNotifications />;
}

type TaskGroup = 'chup-lai' | 'chua-nhan' | 'cho-xac-nhan';

/** Đủ mọi việc của bác sĩ, mở từ "Xem tất cả" ở Hôm nay. Giữ tuyến /notifications vì ba vai trò dùng chung. */
function DoctorNotifications() {
  const { group } = useLocalSearchParams<{ group?: string }>();
  const [selected, select] = useState<TaskGroup | null>(group === 'retakes' ? 'chup-lai' : group === 'unlabeled' ? 'chua-nhan' : null);
  const [limit, setLimit] = useState(20);
  const { data, me } = useStore();
  const today = useActivityDay();
  const { patient, wound } = useLookups();
  if (me?.role !== 'doctor') return <NoAccess />;
  const t = doctorTasks(data, me.id);
  const who = (pid: string, wid?: string) => {
    const w = wid ? wound(wid) : undefined;
    return [patientTitle(patient(pid)), w && w.patientId === pid && doctorWoundName(w, data)].filter(Boolean).join(' · ');
  };
  const timestamp = (at: string) => <Text style={{ flexShrink: 1, color: C.textSoft, fontSize: T.caption }}>
    {fmtDateTime(at).replace(' ', ' · ')}
  </Text>;
  const faults = t.faults.map(d => (
    <LinkRow key={`fault-${d.id}`} testID={`tb-loi-may-${d.id}`} icon="warning-outline" tone="red"
      title={`${d.code} báo lỗi`} sub={[d.patientId && patientTitle(patient(d.patientId)), d.fault!.message].filter(Boolean).join(' · ')}
      below={timestamp(d.fault!.at)} onPress={() => router.push({ pathname: '/devices/[id]', params: { id: d.id } })} />
  ));
  const reports = t.reports.map(r => {
    const w = r.woundId ? wound(r.woundId) : undefined;
    const dev = r.deviceId ? data.devices.find(d => d.id === r.deviceId) : undefined;
    const isDevice = r.kind === 'device';
    const pain = !isDevice && r.painLevel !== undefined ? `Mức độ đau ${r.painLevel}/10` : null;
    const event = isDevice ? 'báo sự cố máy' :
      r.painLevel !== undefined && r.painLevel >= REPORT_HIGH_PAIN ? 'báo đau nhiều' : 'báo triệu chứng';
    return <LinkRow key={`report-${r.id}`} testID={`tb-bao-cao-${r.id}`}
      icon={isDevice ? 'plasma-device' : 'chatbubble-ellipses-outline'} tone="amber"
      title={`${patientTitle(patient(r.patientId))} ${event}`}
      sub={[pain, w && doctorWoundName(w, data), dev?.code].filter(Boolean).join(' · ')}
      below={timestamp(r.date)} onPress={() => router.push({ pathname: '/reports/[id]', params: { id: r.id } })} />;
  });
  const { rows } = doctorTodo(data, me.id, today, features.plan);
  const unfinished = rows.filter(r => r.kind === 'unfinished');
  const others = rows.filter(r => r.kind !== 'unfinished');
  const alerts = group === 'reports' ? [...reports, ...faults] : [...faults, ...reports];

  const groups = {
    'chup-lai': { title: 'Ảnh cần chụp lại', count: t.retakes.length },
    'chua-nhan': { title: 'Ảnh chưa đủ nhãn', count: t.unlabeled.length },
    'cho-xac-nhan': { title: 'Phác đồ chờ xác nhận', count: t.awaitingAck.length },
  } as const;
  const close = () => select(null);
  const openImage = (id: string) => {
    close();
    router.push({ pathname: '/images/[id]', params: { id } });
  };
  return <Screen rememberScroll={group === 'reports' ? 'notifications-reports' : 'notifications'} header={<Header back help="notifications" title="Việc cần làm" />}>
    {!alerts.length && !rows.length && !t.awaitingAck.length && <Empty icon="checkmark-circle-outline" text="Không có việc nào đang chờ." />}
    {!!alerts.length && <Section title={`Làm trước (${alerts.length})`}>
      <ListCard flat>{alerts}</ListCard>
    </Section>}
    {!!unfinished.length && <Section title={`Chưa hoàn tất (${unfinished.length})`}>
      <DoctorTodoRows rows={unfinished} />
    </Section>}
    {!!others.length && <Section title="Cần bổ sung">
      <DoctorTodoRows rows={others} onGroup={select} />
    </Section>}
    {!!t.awaitingAck.length && <Section title="Đang chờ bệnh nhân">
      <FlatRows><FlatRow testID="nhom-cho-xac-nhan" icon="time-outline" title="Phác đồ chờ xác nhận" value={String(t.awaitingAck.length)}
        accessibilityLabel={`Phác đồ chờ xác nhận (${t.awaitingAck.length})`} onPress={() => select('cho-xac-nhan')} /></FlatRows>
    </Section>}
    {selected && !!groups[selected].count && <Sheet visible testID="danh-sach-thong-bao" onClose={close}
      title={selected === 'cho-xac-nhan' ? 'Phác đồ chờ bệnh nhân xác nhận' : groups[selected].title}>
      <ListCard flat>
        {selected === 'chup-lai' && t.retakes.map(im => (
          <LinkRow key={im.id} icon="camera-reverse-outline" tone="amber" title={who(im.patientId, im.woundId)}
            sub={[photoName(im), im.retakeRequested || 'Đã yêu cầu chụp lại'].join(' · ')} onPress={() => openImage(im.id)} />
        ))}
        {selected === 'chua-nhan' && t.unlabeled.slice(0, limit).map(im => (
          <LinkRow key={im.id} icon="pricetag-outline" tone="amber" title={who(im.patientId, im.woundId)}
            sub={photoName(im)} onPress={() => openImage(im.id)} />
        ))}
        {selected === 'cho-xac-nhan' && t.awaitingAck.map(pl => (
          <LinkRow key={pl.id} icon="document-text-outline" tone="amber" title={who(pl.patientId, pl.woundId)}
            sub={`Phiên bản ${pl.version} · lưu ${fmtDateTime(pl.editedAt)}`} onPress={() => {
              close();
              if (pl.woundId) router.push({ pathname: '/wound-plan/[woundId]', params: { woundId: pl.woundId } });
              else router.push({ pathname: '/patients/[id]', params: { id: pl.patientId } });
            }} />
        ))}
      </ListCard>
      {selected === 'chua-nhan' && t.unlabeled.length > limit &&
        <Button variant="secondary" label={`Xem thêm (${t.unlabeled.length - limit} ảnh còn lại)`} onPress={() => setLimit(n => n + 20)} />}
    </Sheet>}
  </Screen>;
}
