/**
 * 09/12/2026 (lần khám): một lượt khám của bệnh nhân. Một lượt có thể gồm nhiều vết thương; ảnh nhóm theo vết.
 * Mở từ một vết (woundId) thì chỉ hiện ảnh và số đo của vết đó. Nhiều ảnh của một vết trong một lượt vẫn là một lần khám.
 * Số đo đại diện truy được về ảnh hoặc phiếu đã cho số đo. "Thêm ảnh vào lần khám này" giữ nguyên mã lượt.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';

import { NoAccess, useCanView } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Header, Muted, Notice, Screen, TextLink, WoundPhoto } from '@/components/ui';
import { localDay } from '@/lib/course';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { patientTitle } from '@/lib/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import { patientVisits, visitTime } from '@/lib/visits';
import { C, numeric, radius, T } from '@/theme';

export default function VisitScreen() {
  const { visitKey, patientId, woundId } = useLocalSearchParams<{ visitKey: string; patientId: string; woundId?: string }>();
  const { data, me } = useStore();
  const { patient, woundsOf, imagesOf } = useLookups();
  const p = patient(patientId);
  const canView = useCanView(p);
  if (!p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;
  const wounds = woundsOf(p.id);
  const images = wounds.flatMap((w) => imagesOf(w.id));
  const visit = patientVisits(wounds.map((w) => w.id), images, data.evaluations, data.visits ?? [], p.id).find((v) => v.key === visitKey);
  if (!visit) return <NoAccess notFound />;
  const only = woundId ? wounds.find((w) => w.id === woundId) : undefined;
  const groups = visit.wounds.filter((v) => !only || v.woundId === only.id);
  const canAdd = me?.role === 'doctor' && p.doctorId === me.id && !p.archivedAt && !!visit.code;
  const sameDay = visit.at && localDay() === visit.date;
  const title = visit.code ? `Lần khám ${visit.code}` : `Lần khám ${fmtDate(visit.date)}`;
  const sub = `${patientTitle(p)} · ${fmtDate(visit.date)}${visit.at ? ` lúc ${visitTime(visit.at)}` : ''}`;
  const imgById = new Map(images.map((i) => [i.id, i]));

  return (
    <Screen header={<Header back title={title} subtitle={sub} />}>
      {visit.inferred ? <Notice tone="gray" icon="information-circle-outline">Lần khám suy theo ngày chụp (bản ghi cũ chưa có mã lượt và giờ bắt đầu).</Notice> : null}
      {only ? (
        <View testID="loc-theo-vet" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Muted style={{ flex: 1 }}>{`Chỉ ảnh và số đo của ${only.code}.${visit.wounds.length > 1 ? ` Lượt này có ${visit.wounds.length} vết.` : ''}`}</Muted>
          {visit.wounds.length > 1 ? <TextLink label="Xem cả lần khám" onPress={() => router.setParams({ woundId: '' })} /> : null}
        </View>
      ) : <Muted>{`${visit.wounds.length} vết thương trong lần khám này.`}</Muted>}
      {groups.length === 0 ? <Card><Muted>Lần khám chưa có ảnh hoặc phiếu.</Muted></Card> : null}
      {groups.map((g) => {
        const w = wounds.find((x) => x.id === g.woundId)!;
        const src = g.areaFrom;
        return (
          <Card key={g.woundId} testID={`nhom-vet-${w.code}`} style={{ gap: 10 }}>
            <View style={{ gap: 2 }}>
              <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{w.code}</Text>
              <Text style={{ color: C.textBody, fontSize: T.small }}>{w.location}</Text>
            </View>
            <View testID={`so-do-dai-dien-${w.code}`} style={{ padding: 10, borderRadius: radius.s, backgroundColor: C.surfaceMuted, gap: 2 }}>
              <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>Số đo đại diện</Text>
              <Text style={[{ color: C.navy, fontWeight: '700', fontSize: T.titleM }, numeric]}>{g.areaCm2 !== null ? formatAreaDisplay(g.areaCm2) : 'Chưa có số đo'}</Text>
              {src ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Muted>{src.kind === 'image' ? `Từ ảnh ${src.id}` : src.kind === 'measurement' ? 'Đo thủ công độc lập' : 'Từ phiếu đánh giá'}</Muted>
                <TextLink label={src.kind === 'image' ? 'Mở ảnh gốc' : src.kind === 'measurement' ? 'Mở bản ghi đo' : 'Mở phiếu'} onPress={() => router.push(src.kind === 'image' ? { pathname: '/images/[id]', params: { id: src.id } } : src.kind === 'measurement' ? { pathname: '/measurements/[id]', params: { id: src.id } } : { pathname: '/evaluations/[id]', params: { id: src.id } })} />
              </View> : <Muted>Lần khám này chưa có diện tích bác sĩ xác nhận. Không tính là 0.</Muted>}
            </View>
            <Text style={{ color: C.text, fontWeight: '600', fontSize: T.small }}>{`${g.imageIds.length} ảnh${g.evaluationIds.length ? ` · ${g.evaluationIds.length} phiếu` : ''}`}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {g.imageIds.map((id) => {
                const im = imgById.get(id);
                if (!im) return null;
                return (
                  <Pressable key={id} testID={`anh-lan-kham-${id}`} onPress={() => router.push({ pathname: '/images/[id]', params: { id } })} accessibilityRole="button"
                    accessibilityLabel={`Ảnh ${id} của ${w.code}, ${im.status === 'labeled' && im.areaCm2 !== null ? formatAreaDisplay(im.areaCm2) : 'chưa đo'}${src?.id === id ? ', số đo đại diện' : ''}`} style={{ gap: 4, width: 96 }}>
                    <WoundPhoto image={im} style={{ width: 96, height: 96, borderRadius: radius.s }} />
                    <View style={{ flexDirection: 'row' }}><Chip label={src?.id === id ? 'Đại diện' : im.status === 'labeled' && im.areaCm2 !== null ? formatAreaDisplay(im.areaCm2) : 'Chưa đo'} tone={src?.id === id ? 'blue' : 'gray'} /></View>
                  </Pressable>
                );
              })}
            </View>
            {g.evaluationIds.length ? g.evaluationIds.map((id) => <TextLink key={id} label={`Mở phiếu đánh giá ${fmtDate(data.evaluations.find((e) => e.id === id)?.date)}`} onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id } })} />) : null}
            {canAdd && w.status !== 'closed' ? <Button label="Thêm ảnh vào lần khám này" icon="camera-outline" variant={sameDay ? 'primary' : 'secondary'}
              onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, visitId: visit.key } })} /> : null}
          </Card>
        );
      })}
    </Screen>
  );
}
