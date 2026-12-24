import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { AdminNotices, PatientNotices } from '@/components/RoleNotices';
import { Button, Card, Disclosure, Empty, Header, LinkRow, ListCard, Screen, SectionTitle } from '@/components/ui';
import { doctorTasks } from '@/lib/doctorTasks';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { reportTitle } from '@/lib/reportView';
import { woundShortName } from '@/lib/woundLocation';
import { useLookups, useStore } from '@/lib/store';
import { space } from '@/theme';

/**
 * Logic chốt 25/11/2026 (TC-7, TC-10): thông báo của bác sĩ, mở từ chuông ở Trang chủ. Bốn loại việc chờ, luôn hiện đủ, không
 * tùy chỉnh: ảnh chưa đủ nhãn, ảnh cần chụp lại, phác đồ chờ bệnh nhân xác nhận, máy báo lỗi. Chạm một dòng mở đúng nơi xử lý.
 * 09/12/2026: thêm báo cáo bất thường (triệu chứng, sự cố máy) chưa xử lý, mở màn /reports/[id].
 */
export default function Notifications() {
  const { me } = useStore();
  if (me?.role === 'patient') return <PatientNotices />;
  if (me?.role === 'admin') return <AdminNotices />;
  return <DoctorNotifications />;
}

function DoctorNotifications() {
  const { group } = useLocalSearchParams<{ group?: string }>();
  const [limit, setLimit] = useState(20);
  const { data, me } = useStore();
  const { patient, wound } = useLookups();
  if (me?.role !== 'doctor') return <NoAccess />;
  const t = doctorTasks(data, me.id);
  const who = (pid: string, wid?: string) => [patient(pid)?.code, wid ? wound(wid)?.code : null].filter(Boolean).join(' · ');
  const groups: { key: string; title: string; n: number; body: ReactNode }[] = [
    { key: 'loi-may', title: 'Máy báo lỗi', n: t.faults.length, body: (
      <ListCard flat>
        {t.faults.map((d) => (
          <LinkRow key={d.id} icon="warning-outline" tone="red" title={d.code} sub={`${d.fault!.message} · ${fmtDateTime(d.fault!.at)}${d.patientId ? ` · ${patient(d.patientId)?.code ?? ''}` : ''}`}
            onPress={() => router.push({ pathname: '/devices/[id]', params: { id: d.id } })} />
        ))}
      </ListCard>
    ) },
    // 09/12/2026 (tab Quản lý): báo cáo bất thường chưa xử lý; chạm mở đúng báo cáo (mã bệnh nhân, vết hoặc máy liên quan).
    { key: 'bao-cao', title: 'Báo cáo bất thường', n: t.reports.length, body: (
      <ListCard flat>
        {t.reports.map((r) => {
          const w = r.woundId ? wound(r.woundId) : undefined;
          const dev = r.deviceId ? data.devices.find((d) => d.id === r.deviceId) : undefined;
          const where = [patient(r.patientId)?.code, w ? `${woundShortName(w)} · ${w.code}` : dev ? dev.code : null].filter(Boolean).join(' · ');
          return (
            <LinkRow key={r.id} testID={`tb-bao-cao-${r.id}`} icon={r.kind === 'device' ? 'plasma-device' : 'chatbubble-ellipses-outline'} tone="amber" title={where}
              sub={`${reportTitle(r)}\n${fmtDateTime(r.date)}`} onPress={() => router.push({ pathname: '/reports/[id]', params: { id: r.id } })} />
          );
        })}
      </ListCard>
    ) },
    { key: 'chup-lai', title: 'Ảnh cần chụp lại', n: t.retakes.length, body: (
      <ListCard flat>
        {t.retakes.map((im) => (
          <LinkRow key={im.id} icon="camera-reverse-outline" tone="amber" title={`${im.id} · ${who(im.patientId, im.woundId)}`} sub={im.retakeRequested || 'Đã yêu cầu chụp lại'}
            onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })} />
        ))}
      </ListCard>
    ) },
    { key: 'chua-nhan', title: 'Ảnh chưa đủ nhãn', n: t.unlabeled.length, body: (
      <>
        <ListCard flat>
          {t.unlabeled.slice(0, limit).map((im) => (
            <LinkRow key={im.id} icon="pricetag-outline" tone="amber" title={who(im.patientId, im.woundId)} sub={`${im.id} · ${fmtDate(im.captureDate)}`}
              onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })} />
          ))}
        </ListCard>
        {t.unlabeled.length > limit && <Button variant="secondary" label={`Xem thêm (${t.unlabeled.length - limit} ảnh còn lại)`} onPress={() => setLimit(n => n + 20)} />}
      </>
    ) },
    { key: 'cho-xac-nhan', title: 'Phác đồ chờ bệnh nhân xác nhận', n: t.awaitingAck.length, body: (
      <ListCard flat>
        {t.awaitingAck.map((pl) => (
          <LinkRow key={pl.id} icon="document-text-outline" tone="violet" title={who(pl.patientId, pl.woundId)} sub={`Phiên bản ${pl.version} · lưu ${fmtDateTime(pl.editedAt)}`}
            onPress={() => pl.woundId ? router.push({ pathname: '/wounds/[id]', params: { id: pl.woundId, the: 'phac-do' } }) : router.push({ pathname: '/patients/[id]', params: { id: pl.patientId } })} />
        ))}
      </ListCard>
    ) },
  ];
  const alerts = groups.slice(0, 2).filter(g => g.n);
  if (group === 'reports') alerts.reverse();
  const other = groups.slice(2,4).filter(g => g.n);
  const waiting = groups[4];
  const retakesFirst = group === 'retakes' && !!t.retakes.length;
  return <Screen rememberScroll={group === 'reports' ? 'notifications-reports' : 'notifications'} header={<Header back help="notifications" title="Thông báo" />}>
    {!t.total && <Empty icon="notifications-off-outline" text="Không có việc cần xử lý." />}
    {(!!alerts.length || retakesFirst) && <SectionTitle>Cần kiểm tra</SectionTitle>}
    {retakesFirst && <Card><SectionTitle>Ảnh cần chụp lại ({t.retakes.length})</SectionTitle>{groups[2].body}</Card>}
    {alerts.map(g => <View key={g.key} style={{ gap: space.s }} testID={`nhom-${g.key}`}>
      <Card style={{ paddingVertical: space.s }}><Disclosure title={g.title+' ('+g.n+')'} initiallyOpen>{g.body}</Disclosure></Card>
    </View>)}
    {other.some(g => !retakesFirst || g.key !== 'chup-lai') && <SectionTitle>Cần hoàn thành</SectionTitle>}
    {other.filter(g => !retakesFirst || g.key !== 'chup-lai').map(g => <Card key={g.key} testID={`nhom-${g.key}`} style={{ paddingVertical: space.xs }}>
      <Disclosure title={`${g.title} (${g.n})`} initiallyOpen={alerts.length === 0 && g === other[0]}
        icon={g.key === 'chup-lai' ? 'camera-reverse-outline' : g.key === 'chua-nhan' ? 'pricetag-outline' : 'document-text-outline'}>
        {g.body}
      </Disclosure>
    </Card>)}
    {!!waiting.n && <><SectionTitle>Đang chờ</SectionTitle><Card testID={'nhom-' + waiting.key}>
      <Disclosure title={waiting.title + ' (' + waiting.n + ')'} initiallyOpen={!alerts.length && !other.length}>{waiting.body}</Disclosure>
    </Card></>}
  </Screen>;
}
