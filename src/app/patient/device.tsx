import { router } from 'expo-router';
import { View } from 'react-native';

import { DeviceView } from '@/components/DeviceView';
import { Text } from '@/components/Text';
import { TodaySessions, usePatientToday } from '@/components/TodaySessions';
import { Button, Card, Chip, Empty, Header, InfoRow, Muted, Screen, SectionTitle } from '@/components/ui';
import { fmtDateTime } from '@/lib/format';
import { monitorTarget } from '@/lib/monitorTarget';
import { useDeviceLink } from '@/lib/device/useDeviceLink';
import { useLookups, useStore } from '@/lib/store';
import { C, T } from '@/theme';

/**
 * 30/11/2026: tab Thiết bị của bệnh nhân. Trên cùng là máy được giao và trạng thái kết nối, rồi phiên hôm nay cần nạp hoặc bắt đầu
 * (cùng danh sách Việc hôm nay ở Trang chủ, mỗi vết một khối), rồi lối báo sự cố thiết bị. Số liệu máy (DeviceView) ở dưới.
 */
export default function PatientDevice() {
  const { data, me } = useStore();
  const { patient, device, woundsOf, coursePlan } = useLookups();
  const p = patient(me?.patientId);
  const d = device(p?.deviceId);
  const tasks = usePatientToday(p?.id);
  // Trạng thái cáp USB lấy từ kết nối dùng chung của ứng dụng (cùng kết nối với màn chuẩn bị phiên), chỉ đọc, không mở kết nối.
  const link = useDeviceLink();
  const cable = link.state === 'connected' ? { label: 'Đã kết nối cáp', tone: 'green' as const } : link.state === 'connecting' ? { label: 'Đang kết nối', tone: 'blue' as const } : link.state === 'error' ? { label: 'Lỗi kết nối', tone: 'red' as const } : { label: 'Chưa kết nối cáp', tone: 'gray' as const };
  const live = p ? (data.liveSessions ?? []).find((l) => l.patientId === p.id) : undefined;
  const lastConn = d ? [...(data.deviceEvents ?? [])].filter((e) => e.deviceId === d.id && (e.kind === 'connect' || e.kind === 'disconnect')).sort((a, b) => b.at.localeCompare(a.at))[0] : undefined;
  const openMonitor = () => {
    if (live?.woundId) { router.push({ pathname: '/session-monitor', params: { woundId: live.woundId } }); return; }
    const t = p ? monitorTarget(woundsOf(p.id).map((w) => ({ woundId: w.id, plan: coursePlan(w.id, { patientView: true }) }))) : { kind: 'none' as const };
    if (t.kind === 'monitor') router.push({ pathname: '/session-monitor', params: { woundId: t.woundId } });
    else if (t.kind === 'choose') router.push('/connect-device');
    else router.push('/session-monitor');
  };
  return (
    <Screen header={<Header home="/patient" title="Thiết bị" subtitle={d?.code} />}>
      {/* Máy được giao và trạng thái kết nối. */}
      <Card hero testID="may-duoc-giao">
        <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>Máy được giao</Text>
        {d ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={{ flex: 1, color: C.text, fontSize: T.cardTitle, fontWeight: '800' }}>{d.code}</Text>
              <Chip label={live ? 'Đang thực hiện phiên' : cable.label} tone={live ? 'teal' : cable.tone} />
            </View>
            <InfoRow label="Kết nối cáp gần nhất" value={lastConn ? `${lastConn.kind === 'connect' ? 'Kết nối' : 'Ngắt'} lúc ${fmtDateTime(lastConn.at)}` : 'Chưa có'} />
            <InfoRow label="Nhận dữ liệu từ máy lần cuối" value={d.lastSync ? fmtDateTime(d.lastSync) : 'Chưa có'} />
            <Muted>Cắm cáp USB và bấm Kết nối ở màn chuẩn bị phiên (chạm Nạp phác đồ của một phiên hôm nay).</Muted>
          </>
        ) : <Empty icon="hardware-chip-outline" text="Chưa được giao máy điều trị. Liên hệ bác sĩ phụ trách." />}
      </Card>
      {p && d && (
        <>
          <SectionTitle>Phiên hôm nay</SectionTitle>
          <Card testID="n07-hom-nay">
            {tasks.length ? <TodaySessions tasks={tasks} /> : <Muted>Hôm nay không có phiên theo lịch. Không cần nạp phác đồ.</Muted>}
          </Card>
        </>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {p && d && <View style={{ flexGrow: 1, flexBasis: 150 }}><Button label="Theo dõi phiên điều trị" variant="secondary" icon="pulse-outline" onPress={openMonitor} /></View>}
        <View style={{ flexGrow: 1, flexBasis: 150 }}><Button label="Báo sự cố thiết bị" variant="secondary" icon="warning-outline" onPress={() => router.push({ pathname: '/report', params: { kind: 'device' } })} /></View>
      </View>
      {d && <DeviceView device={d} level="patient" />}
    </Screen>
  );
}
