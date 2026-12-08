import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess, useCanView } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Card, Header, InfoRow, Muted, Screen, SectionTitle, TextLink, WoundPhoto } from '@/components/ui';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import { visitTime } from '@/lib/visits';
import { C, numeric, T } from '@/theme';

/**
 * 09/12/2026: bản ghi đo thủ công độc lập (mã là mã ảnh đi kèm). Mở khi chạm điểm biểu đồ lấy từ số đo này.
 * Số đo do bác sĩ đo trực tiếp bằng phương pháp độc lập, không tính từ ảnh một phần đi kèm.
 */
export default function MeasurementRecord() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me } = useStore();
  const { wound, patient, account } = useLookups();
  const im = data.images.find((x) => x.id === id);
  const w = wound(im?.woundId);
  const p = patient(im?.patientId);
  const canView = useCanView(p);
  const m = im?.independentArea;
  if (!im || !w || !p || !m) return <NoAccess notFound />;
  if (!canView || me?.role !== 'doctor') return <NoAccess />;
  const visit = im.visitId ? (data.visits ?? []).find((v) => v.id === im.visitId) : undefined;
  return (
    <Screen header={<Header back title="Bản ghi đo thủ công" subtitle={`${w.code}${visit ? ` · ${visit.code}` : ''}`} />}>
      <ClinicalContext patient={p} wound={w} />
      <Card testID="ban-ghi-do" style={{ gap: 6 }}>
        <SectionTitle>Số đo diện tích toàn vết</SectionTitle>
        <Text testID="gia-tri-do" style={[{ color: C.navy, fontWeight: '700', fontSize: T.clinical }, numeric]}>{formatAreaDisplay(m.areaCm2)}</Text>
        <InfoRow label="Phương pháp đo" value={<Text testID="phuong-phap-do" style={{ color: C.text, fontWeight: '600' }}>{m.method}</Text>} />
        <InfoRow label="Nguồn" value="Bác sĩ đo độc lập, không tính từ ảnh" />
        <InfoRow label="Xác nhận bởi" value={account(m.confirmedBy)?.name ?? m.confirmedBy} />
        <InfoRow label="Thời điểm xác nhận" value={fmtDateTime(m.confirmedAt)} />
        {visit ? <InfoRow label="Lần khám" value={`${visit.code} · ${fmtDate(visit.startedAt.slice(0, 10))} ${visitTime(visit.startedAt)}`} /> : null}
      </Card>
      <Card style={{ gap: 8 }}>
        <SectionTitle>Ảnh đi kèm</SectionTitle>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <WoundPhoto image={im} style={{ width: 72, height: 72, borderRadius: 10 }} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: C.text, fontWeight: '600' }}>{`${im.id} · Ảnh một phần`}</Text>
            <Muted>Ảnh chỉ chứa một phần vết. Diện tích không suy ra từ ảnh này.</Muted>
            <TextLink label="Mở ảnh một phần" onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })} />
          </View>
        </View>
      </Card>
    </Screen>
  );
}
