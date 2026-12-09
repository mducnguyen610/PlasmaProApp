import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { Empty, Header, LinkRow, ListCard, Muted, Screen, SectionTitle } from '@/components/ui';
import { doctorTasks } from '@/lib/doctorTasks';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { reportTitle } from '@/lib/reportView';
import { woundShortName } from '@/lib/woundLocation';
import { useLookups, useStore } from '@/lib/store';
import { C } from '@/theme';

/**
 * Logic chốt 25/11/2026 (TC-7, TC-10): thông báo của bác sĩ, mở từ chuông ở Trang chủ. Bốn loại việc chờ, luôn hiện đủ, không
 * tùy chỉnh: ảnh chưa đủ nhãn, ảnh cần chụp lại, phác đồ chờ bệnh nhân xác nhận, máy báo lỗi. Chạm một dòng mở đúng nơi xử lý.
 * 09/12/2026: thêm báo cáo bất thường (triệu chứng, sự cố máy) chưa xử lý, mở màn /reports/[id].
 */
export default function Notifications() {
  const { data, me } = useStore();
  const { patient, wound } = useLookups();
  if (me?.role !== 'doctor') return <NoAccess />;
  const t = doctorTasks(data, me.id);
  const who = (pid: string, wid?: string) => [patient(pid)?.code, wid ? wound(wid)?.code : null].filter(Boolean).join(' · ');
  const groups: { key: string; title: string; n: number; tone: 'red' | 'amber' | 'violet'; body: ReactNode }[] = [
    { key: 'loi-may', title: 'Máy báo lỗi', n: t.faults.length, tone: 'red', body: (
      <ListCard>
        {t.faults.map((d) => (
          <LinkRow key={d.id} icon="warning-outline" tone="red" title={d.code} sub={`${d.fault!.message} · ${fmtDateTime(d.fault!.at)}${d.patientId ? ` · ${patient(d.patientId)?.code ?? ''}` : ''}`}
            onPress={() => router.push({ pathname: '/devices/[id]', params: { id: d.id } })} />
        ))}
      </ListCard>
    ) },
    // 09/12/2026 (tab Quản lý): báo cáo bất thường chưa xử lý; chạm mở đúng báo cáo (mã bệnh nhân, vết hoặc máy liên quan).
    { key: 'bao-cao', title: 'Báo cáo bất thường', n: t.reports.length, tone: 'amber', body: (
      <ListCard>
        {t.reports.map((r) => {
          const w = r.woundId ? wound(r.woundId) : undefined;
          const dev = r.deviceId ? data.devices.find((d) => d.id === r.deviceId) : undefined;
          const where = [patient(r.patientId)?.code, w ? `${woundShortName(w)} · ${w.code}` : dev ? dev.code : null].filter(Boolean).join(' · ');
          return (
            <LinkRow key={r.id} testID={`tb-bao-cao-${r.id}`} icon={r.kind === 'device' ? 'plug-zap' : 'chatbubble-ellipses-outline'} tone="amber" title={reportTitle(r)}
              sub={`${where}\n${fmtDateTime(r.date)}`} onPress={() => router.push({ pathname: '/reports/[id]', params: { id: r.id } })} />
          );
        })}
      </ListCard>
    ) },
    { key: 'chup-lai', title: 'Ảnh cần chụp lại', n: t.retakes.length, tone: 'amber', body: (
      <ListCard>
        {t.retakes.map((im) => (
          <LinkRow key={im.id} icon="camera-reverse-outline" tone="amber" title={`${im.id} · ${who(im.patientId, im.woundId)}`} sub={im.retakeRequested || 'Đã yêu cầu chụp lại'}
            onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })} />
        ))}
      </ListCard>
    ) },
    { key: 'chua-nhan', title: 'Ảnh chưa đủ nhãn', n: t.unlabeled.length, tone: 'amber', body: (
      <>
        <ListCard>
          {t.unlabeled.slice(0, 20).map((im) => (
            <LinkRow key={im.id} icon="pricetag-outline" tone="amber" title={`${im.id} · ${who(im.patientId, im.woundId)}`} sub={`Chụp ${fmtDate(im.captureDate)}`}
              onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })} />
          ))}
        </ListCard>
        {t.unlabeled.length > 20 && <Muted>{`Còn ${t.unlabeled.length - 20} ảnh, xem ở màn Hình ảnh.`}</Muted>}
      </>
    ) },
    { key: 'cho-xac-nhan', title: 'Phác đồ chờ bệnh nhân xác nhận', n: t.awaitingAck.length, tone: 'violet', body: (
      <ListCard>
        {t.awaitingAck.map((pl) => (
          <LinkRow key={pl.id} icon="document-text-outline" tone="violet" title={who(pl.patientId, pl.woundId)} sub={`Phiên bản ${pl.version} · lưu ${fmtDateTime(pl.editedAt)}`}
            onPress={() => pl.woundId ? router.push({ pathname: '/wounds/[id]', params: { id: pl.woundId, the: 'phac-do' } }) : router.push({ pathname: '/patients/[id]', params: { id: pl.patientId } })} />
        ))}
      </ListCard>
    ) },
  ];
  return (
    <Screen header={<Header back title="Thông báo" subtitle={t.total ? `${t.total} việc chờ` : 'Không có việc chờ'} />}>
      {t.total === 0 && <Empty icon="notifications-off-outline" text="Không có việc nào đang chờ." />}
      {/* 02/12/2026 (tối ưu 22 màn, màn 21): nhóm có việc lên trước (máy báo lỗi đầu tiên, tô đỏ); nhóm bằng 0 gom thành một dòng chữ phụ.
          Mỗi dòng: đối tượng (mã ảnh hoặc máy, bệnh nhân, vết), sự kiện, thời điểm. Bốn loại vẫn luôn được kiểm. */}
      {groups.filter((g) => g.n > 0).map((g) => (
        <View key={g.key} style={{ gap: 8 }} testID={`nhom-${g.key}`}>
          <SectionTitle>{`${g.title} (${g.n})`}</SectionTitle>
          {g.body}
        </View>
      ))}
      {t.total > 0 && groups.some((g) => g.n === 0) && (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Ionicons name="checkmark-circle-outline" size={18} color={C.green} style={{ marginTop: 2 }} />
          <Muted style={{ flex: 1 }}>{`Không có: ${groups.filter((g) => g.n === 0).map((g) => g.title.toLowerCase()).join(', ')}.`}</Muted>
        </View>
      )}
    </Screen>
  );
}
