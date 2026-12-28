import { router } from 'expo-router';
import { View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { AppIcon } from '@/components/base/AppIcon';
import { NoAccess } from '@/components/roles/Guard';
import { TabActions } from '@/components/base/TabActions';
import { Text } from '@/components/base/Text';
import { TodaySessions, usePatientToday } from '@/components/plan/TodaySessions';
import { Button, Card, Chip, Empty, Header, InfoRow, Muted, Notice, Screen, Section } from '@/components/base/ui';
import { recordMoment } from '@/lib/roles/activityGroups';
import { useDeviceLink } from '@/lib/device/useDeviceLink';
import { confirm, notify, success } from '@/lib/dialog';
import { CARE_ITEMS, careStatus } from '@/lib/equipment/maintenance';
import { monitorTarget } from '@/lib/plan/monitorTarget';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, size, space, T } from '@/theme';

const LINK = {
  connected: { label: 'Đã kết nối', tone: 'green' },
  connecting: { label: 'Đang kết nối', tone: 'blue' },
  error: { label: 'Lỗi kết nối', tone: 'red' },
  idle: { label: 'Chưa kết nối', tone: 'gray' },
} as const;

/**
 * Tab Thiết bị của bệnh nhân: máy được giao, lỗi và bước cần làm, buổi hôm nay, việc vệ sinh máy, lối báo sự cố.
 * Không hiện thông số kỹ thuật. Trạng thái cáp lấy từ kết nối dùng chung của ứng dụng, chỉ đọc.
 */
export default function PatientDevice() {
  const { data, me, markCareDone } = useStore();
  const { patient, device, woundsOf, coursePlan, sessionsOfPatient } = useLookups();
  const today = useActivityDay();
  const p = patient(me?.patientId);
  const d = device(p?.deviceId);
  const tasks = usePatientToday(p?.id);
  const link = useDeviceLink();
  if (me?.role !== 'patient' || !p) return <NoAccess />;

  const cable =
    link.state === 'connected' || link.state === 'connecting' || link.state === 'error' ? LINK[link.state] : LINK.idle;
  const live = (data.liveSessions ?? []).find((l) => l.patientId === p.id);
  const care = d
    ? CARE_ITEMS.map((it) =>
        careStatus(
          it,
          sessionsOfPatient(p.id).filter((s) => s.deviceId === d.id),
          d.care?.[it.id],
        ),
      ).filter((c) => c.due)
    : [];
  const report = () => router.push({ pathname: '/report', params: { kind: 'device' } });
  const openMonitor = () => {
    if (live?.woundId) {
      router.push({ pathname: '/session-monitor', params: { woundId: live.woundId } });
      return;
    }
    const t = monitorTarget(
      woundsOf(p.id).map((w) => ({ woundId: w.id, plan: coursePlan(w.id, { patientView: true }) })),
    );
    if (t.kind === 'monitor') router.push({ pathname: '/session-monitor', params: { woundId: t.woundId } });
    else if (t.kind === 'choose') router.push('/connect-device');
    else router.push('/session-monitor');
  };
  const doCare = (id: string, label: string) =>
    confirm(
      `Đã làm xong “${label}”?`,
      'Chỉ xác nhận khi bạn đã làm sau lần điều trị gần nhất.',
      async () => {
        try {
          await markCareDone(d!.id, id);
          success('Đã ghi nhận');
        } catch (e) {
          notify('Chưa ghi được', e instanceof Error ? e.message : String(e));
        }
      },
      'Đã làm xong',
    );

  return (
    <Screen
      rememberScroll="device"
      header={
        <Header
          title="Máy plasma"
          rightInline
          right={
            <TabActions
              topic="device"
              title="Máy plasma"
              label="Thao tác khác trong mục Máy plasma"
              testID="menu-thiet-bi"
              items={[
                ...(d
                  ? [
                      {
                        label: 'Theo dõi điều trị',
                        icon: 'pulse-outline' as const,
                        testID: 'menu-theo-doi',
                        onPress: openMonitor,
                      },
                    ]
                  : []),
                { label: 'Báo sự cố máy', icon: 'warning-outline', testID: 'menu-bao-su-co', onPress: report },
              ]}
            />
          }
        />
      }
    >
      {!d ? (
        <Card testID="may-duoc-giao">
          <Empty icon="plasma-device" text="Bạn chưa được giao máy điều trị. Hãy gọi bác sĩ phụ trách." />
        </Card>
      ) : (
        <Card testID="may-duoc-giao">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.m }}>
            <AppIcon name="plasma-device" size={size.icon.l} color={C.primary} />
            <View style={{ flexGrow: 1 }}>
              <Text style={{ color: C.textSoft, fontSize: T.small }}>Máy được giao</Text>
              <Text style={[{ color: C.text, fontSize: T.titleM, fontWeight: '700' }, numeric]}>{d.code}</Text>
            </View>
            <Chip
              label={live ? 'Đang điều trị' : d.fault ? 'Có lỗi' : cable.label}
              tone={live ? 'teal' : d.fault ? 'red' : cable.tone}
            />
          </View>
          {d.fault && (
            <View testID="may-loi" style={{ gap: space.m }}>
              <Notice
                tone="red"
                icon="warning-outline"
              >{`Máy báo lỗi ${recordMoment(d.fault.at, today)}. ${d.fault.message}`}</Notice>
              <Text style={{ color: C.text }}>Chạm “Báo sự cố máy”, rồi gọi bác sĩ phụ trách để được hướng dẫn.</Text>
              <Button label="Báo sự cố máy" icon="warning-outline" onPress={report} />
            </View>
          )}
          <View>
            <InfoRow
              label="Lần cuối nhận dữ liệu từ máy"
              value={d.lastSync ? recordMoment(d.lastSync, today) : 'Chưa có'}
            />
            {d.tip && <InfoRow label="Đầu phát riêng của bạn" value={d.tip.code} />}
          </View>
        </Card>
      )}

      {d && (
        <Section title="Buổi hôm nay" testID="n07-hom-nay">
          <Card flat={!tasks.length}>
            {tasks.length ? <TodaySessions tasks={tasks} /> : <Muted>Hôm nay không có buổi theo lịch.</Muted>}
          </Card>
        </Section>
      )}

      {care.length > 0 && (
        <Section title="Vệ sinh máy" testID="cham-soc-may">
          {care.map(({ item }) => (
            <Card key={item.id}>
              <Text style={{ color: C.text, fontWeight: '700' }}>{item.label}</Text>
              <Muted>{item.howTo}</Muted>
              {item.doneBy === 'patient' ? (
                <Button
                  label="Tôi đã làm xong"
                  icon="checkmark"
                  variant="secondary"
                  onPress={() => doCare(item.id, item.label)}
                />
              ) : (
                <Muted>Bác sĩ sẽ làm khi bạn tái khám.</Muted>
              )}
            </Card>
          ))}
        </Section>
      )}

      {!d?.fault && <Button label="Báo sự cố máy" variant="secondary" icon="warning-outline" onPress={report} />}
    </Screen>
  );
}
