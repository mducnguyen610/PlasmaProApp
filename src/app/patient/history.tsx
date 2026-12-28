import { router } from 'expo-router';
import { View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { ServerNotReady } from '@/components/server/ServerMode';
import { NoAccess } from '@/components/roles/Guard';
import { SessionHistory } from '@/components/plan/SessionHistory';
import { TabActions } from '@/components/base/TabActions';
import { Card, Disclosure, Empty, Header, InfoRow, Muted, Screen, Section } from '@/components/base/ui';
import { WoundRecordCard } from '@/components/wound/WoundRecordCard';
import { fmtDate } from '@/lib/format';
import { birthLabel, ownName } from '@/lib/patient/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import { space } from '@/theme';

/** Hồ sơ của bệnh nhân, một trang: vết thương, các lần điều trị gần nhất, thông tin cá nhân. Phiên theo bệnh nhân, không theo máy đang giữ. */
export default function PatientHistory() {
  const { me, server } = useStore();
  const { patient, account, woundsOf, sessionsOfPatient } = useLookups();
  const today = useActivityDay();
  const p = patient(me?.patientId);
  if (me?.role !== 'patient' || !p) return <NoAccess />;
  // Hồ sơ máy chủ chưa có ảnh, phiếu, lịch sử: không hiện một hồ sơ trống như thể chưa có gì.
  if (server) return <ServerNotReady />;
  const wounds = [...woundsOf(p.id)].sort(
    (a, b) => Number(a.status === 'closed') - Number(b.status === 'closed') || a.code.localeCompare(b.code),
  );
  const sessions = sessionsOfPatient(p.id);
  const doctor = account(p.doctorId)?.name;
  return (
    <Screen
      rememberScroll="history"
      header={
        <Header
          title="Hồ sơ"
          subtitle={ownName(p)}
          rightInline
          right={
            <TabActions
              topic="records"
              title="Hồ sơ"
              label="Thao tác khác trong mục Hồ sơ"
              testID="menu-ho-so"
              items={[
                {
                  label: 'Báo bất thường',
                  icon: 'warning-outline',
                  testID: 'menu-bao-bat-thuong',
                  onPress: () => router.push({ pathname: '/report', params: { kind: 'symptom' } }),
                },
                {
                  label: 'Chụp ảnh sau điều trị',
                  icon: 'camera-outline',
                  testID: 'menu-anh-sau-phien',
                  onPress: () => router.push('/patient-photo'),
                },
              ]}
            />
          }
        />
      }
    >
      <Section title="Vết thương" testID="ho-so-vet-thuong">
        <View style={{ gap: space.m }}>
          {wounds.length ? (
            wounds.map((w) => <WoundRecordCard key={w.id} wound={w} today={today} main={wounds.length === 1} />)
          ) : (
            <Empty icon="bandage-outline" text="Chưa có vết thương nào trong hồ sơ." />
          )}
        </View>
      </Section>
      <Section title={sessions.length ? `Lần điều trị (${sessions.length})` : 'Lần điều trị'}>
        <SessionHistory
          first={3}
          sessions={sessions}
          wounds={wounds}
          today={today}
          emptyText={
            p.deviceId ? 'Chưa ghi được lần điều trị nào.' : 'Chưa ghi được lần điều trị nào. Bạn chưa được giao máy.'
          }
        />
      </Section>
      <Card flat>
        <Disclosure icon="person-outline" title="Thông tin cá nhân" summary={doctor ?? 'Chưa có bác sĩ phụ trách'}>
          <View>
            <InfoRow label="Họ tên" value={ownName(p)} />
            <InfoRow label="Mã hồ sơ" value={p.code} />
            <InfoRow label="Ngày sinh" value={birthLabel(p)} />
            <InfoRow label="Bác sĩ phụ trách" value={doctor ?? 'Chưa có'} />
            <InfoRow
              label="Dùng ảnh cho nghiên cứu"
              value={p.researchConsent ? `Đồng ý (${fmtDate(p.consentDate)})` : 'Không'}
            />
          </View>
          <Muted>Nếu thông tin chưa đúng, hãy báo bác sĩ phụ trách. Bạn đổi quyền dùng ảnh trong Cài đặt.</Muted>
        </Disclosure>
      </Card>
    </Screen>
  );
}
