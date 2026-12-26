import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useActivityDay } from '@/components/ActivityHeading';
import { ServerNotReady } from '@/components/server/ServerMode';
import { NoAccess } from '@/components/Guard';
import { SessionHistory } from '@/components/SessionHistory';
import { TabActions } from '@/components/TabActions';
import { Card, Disclosure, Empty, Header, InfoRow, Muted, Screen, Segmented } from '@/components/ui';
import { WoundRecordCard } from '@/components/WoundRecordCard';
import { fmtDate } from '@/lib/format';
import { birthLabel, ownName } from '@/lib/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import { space } from '@/theme';

type Part = 'wounds' | 'sessions';

/** Hồ sơ và lịch sử của bệnh nhân: vết thương, phiên điều trị đã ghi và thông tin cá nhân. Phiên theo bệnh nhân, không theo máy đang giữ. */
export default function PatientHistory() {
  const { me, server } = useStore();
  const { patient, account, woundsOf, sessionsOfPatient } = useLookups();
  const [part, setPart] = useState<Part>('wounds');
  const today = useActivityDay();
  const p = patient(me?.patientId);
  if (me?.role !== 'patient' || !p) return <NoAccess />;
  // Hồ sơ máy chủ chưa có ảnh, phiếu, lịch sử: không hiện một hồ sơ trống như thể chưa có gì.
  if (server) return <ServerNotReady />;
  const wounds = [...woundsOf(p.id)].sort((a, b) => Number(a.status === 'closed') - Number(b.status === 'closed') || a.code.localeCompare(b.code));
  const doctor = account(p.doctorId)?.name;
  return (
    <Screen rememberScroll="history" header={<Header title="Hồ sơ và lịch sử" subtitle={`${ownName(p)} · ${p.code}`} rightInline right={
      <TabActions topic="records" title="Hồ sơ và lịch sử" label="Thao tác khác trong mục Hồ sơ" testID="menu-ho-so" items={[
        { label: 'Báo bất thường', icon: 'warning-outline', testID: 'menu-bao-bat-thuong', onPress: () => router.push({ pathname: '/report', params: { kind: 'symptom' } }) },
        { label: 'Lưu ảnh sau điều trị', icon: 'camera-outline', testID: 'menu-anh-sau-phien', onPress: () => router.push('/patient-photo') },
      ]} />} />}>
      <Segmented<Part> value={part} onChange={setPart} options={[{ value: 'wounds', label: 'Vết thương' }, { value: 'sessions', label: 'Phiên điều trị' }]} />
      <View testID="ho-so-vet-thuong" style={{ display: part === 'wounds' ? 'flex' : 'none', gap: space.m }}>
        {wounds.length ? wounds.map((w) => <WoundRecordCard key={w.id} wound={w} today={today} />)
          : <Empty icon="bandage-outline" text="Chưa có vết thương nào trong hồ sơ." />}
        <Card>
          <Disclosure icon="person-outline" title="Thông tin cá nhân" summary={doctor ?? 'Chưa có bác sĩ phụ trách'}>
            <View>
              <InfoRow label="Họ tên" value={ownName(p)} />
              <InfoRow label="Mã hồ sơ" value={p.code} />
              <InfoRow label="Ngày sinh" value={birthLabel(p)} />
              <InfoRow label="Bác sĩ phụ trách" value={doctor ?? 'Chưa có'} />
              <InfoRow label="Dùng ảnh cho nghiên cứu" value={p.researchConsent ? `Đồng ý (${fmtDate(p.consentDate)})` : 'Không'} />
            </View>
            <Muted>Nếu thông tin chưa đúng, hãy báo bác sĩ phụ trách. Có thể đổi quyền dùng ảnh trong Cài đặt.</Muted>
          </Disclosure>
        </Card>
      </View>
      <View style={{ display: part === 'sessions' ? 'flex' : 'none' }}>
        <SessionHistory sessions={sessionsOfPatient(p.id)} wounds={wounds} today={today}
          emptyText={p.deviceId ? 'Chưa có phiên điều trị nào được ghi.' : 'Chưa có phiên điều trị nào được ghi. Bạn chưa được giao máy.'} />
      </View>
    </Screen>
  );
}
