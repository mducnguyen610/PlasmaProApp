/**
 * 09/12/2026 (lần khám): một lượt khám của bệnh nhân. Một lượt có thể gồm nhiều vết thương; ảnh nhóm theo vết.
 * 08/12/2026 (chỉnh UI ba nhóm): trả lời "Lượt này ghi nhận những gì?". Đầu màn giữ mã lượt, ngày, giờ.
 * - Mở từ hồ sơ bệnh nhân: các vết của lượt, nhóm theo vị trí và mã vết. Mở từ một vết (woundId): vào ngay nhóm của vết đó.
 * - Mỗi nhóm ưu tiên ảnh đang xem (lớn), số đo của ảnh và phiếu tương ứng đặt ngay dưới; nhiều ảnh thì dải ảnh thu nhỏ, ảnh đang chọn có viền.
 * - "So sánh hai ảnh" cho hai góc chụp cùng lượt; "So sánh hai lần khám" chỉ khi vết có ít nhất hai lượt khác nhau có ảnh.
 * Số đo đại diện truy được về ảnh hoặc phiếu đã cho số đo. "Thêm ảnh vào lần khám này" giữ nguyên mã lượt.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { NoAccess, useCanView } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Header, Muted, Notice, Screen, TextLink, WoundPhoto } from '@/components/ui';
import { localDay } from '@/lib/course';
import { evaluationHeadline } from '@/lib/evaluationView';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { patientTitle } from '@/lib/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import type { Evaluation, Wound, WoundImage } from '@/lib/types';
import { patientVisits, visitTime, woundVisits, type Visit } from '@/lib/visits';
import { woundShortName } from '@/lib/woundLocation';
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
  const when = visit.code && visit.at ? `${visit.code} · ${fmtDate(visit.date).slice(0, 5)} · ${visitTime(visit.at)}` : `${fmtDate(visit.date)} · theo ngày chụp`;
  const imgById = new Map(images.map((i) => [i.id, i]));

  return (
    <Screen header={<Header back title="Chi tiết lần khám" subtitle={`${when} · ${patientTitle(p)}`} />}>
      {visit.inferred ? <Notice tone="gray" icon="information-circle-outline">Lần khám suy theo ngày chụp (bản ghi cũ chưa có mã lượt và giờ bắt đầu).</Notice> : null}
      {only && visit.wounds.length > 1 ? (
        <View testID="loc-theo-vet" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Muted style={{ flex: 1 }}>{`Lượt này có ${visit.wounds.length} vết. Đang xem ${only.code}.`}</Muted>
          <TextLink label="Xem cả lần khám" onPress={() => router.setParams({ woundId: '' })} />
        </View>
      ) : !only ? <Muted>{`${visit.wounds.length} vết thương trong lần khám này.`}</Muted> : null}
      {groups.length === 0 ? <Card><Muted>Lần khám chưa có ảnh hoặc phiếu.</Muted></Card> : null}
      {groups.map((g) => {
        const w = wounds.find((x) => x.id === g.woundId)!;
        const list = g.imageIds.map((id) => imgById.get(id)).filter((x): x is WoundImage => !!x);
        return <WoundGroup key={g.woundId} wound={w} group={g} images={list} canAdd={canAdd && w.status !== 'closed'} primaryAdd={!!sameDay}
          evaluations={g.evaluationIds.map((id) => data.evaluations.find((e) => e.id === id)).filter((x): x is Evaluation => !!x)} />;
      })}
    </Screen>
  );
}

function WoundGroup({ wound: w, group: g, images, evaluations, canAdd, primaryAdd }: { wound: Wound; group: Visit; images: WoundImage[]; evaluations: Evaluation[]; canAdd: boolean; primaryAdd: boolean }) {
  const { data } = useStore();
  const { imagesOf } = useLookups();
  const src = g.areaFrom;
  const [sel, setSel] = useState<string | undefined>(src?.kind === 'image' ? src.id : images[0]?.id);
  const cur = images.find((i) => i.id === sel) ?? images[0];
  const curArea = cur && cur.status === 'labeled' && cur.areaCm2 !== null ? formatAreaDisplay(cur.areaCm2) : null;
  const evOfCur = cur ? evaluations.find((e) => e.imageId === cur.id) : undefined;
  const visitsWithImages = woundVisits(w.id, imagesOf(w.id), data.evaluations, data.visits ?? []).filter((v) => v.imageIds.length > 0).length;
  return (
    <Card testID={`nhom-vet-${w.code}`} style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{`${woundShortName(w)} · ${w.code}`}</Text>
      {cur ? <>
        <Pressable testID="anh-dang-xem" onPress={() => router.push({ pathname: '/images/[id]', params: { id: cur.id } })} accessibilityRole="button" accessibilityLabel={`Ảnh ${cur.id} đang xem. Mở chi tiết ảnh`}>
          <WoundPhoto image={cur} fit="cover" style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.m }} />
        </Pressable>
        {images.length > 1 ? <View testID="dai-anh" accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {images.map((im) => {
            const on = im.id === cur.id;
            return (
              <Pressable key={im.id} testID={`anh-lan-kham-${im.id}`} onPress={() => setSel(im.id)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
                accessibilityLabel={`Ảnh ${im.id}${on ? ', đang xem' : ''}`}
                style={{ borderRadius: radius.s + 3, borderWidth: 3, borderColor: on ? C.primary : 'transparent' }}>
                <WoundPhoto image={im} style={{ width: 72, height: 72, borderRadius: radius.s }} />
              </Pressable>
            );
          })}
        </View> : null}
        {/* Số đo và phiếu của ảnh đang xem, đặt ngay dưới ảnh. */}
        <View testID={`so-do-anh-${w.code}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={[{ flex: 1, color: C.textBody }, numeric]}>{`${cur.id} · ${curArea ?? (cur.frameFit === 'beyond' ? 'Vết thương quá lớn, không đo từ ảnh' : 'Chưa đo')}`}</Text>
          {src?.kind === 'image' && src.id === cur.id ? <Chip label="Số đo đại diện" tone="blue" /> : null}
        </View>
        {evOfCur ? <LinkLine testID="xem-phieu-anh" label={`Xem phiếu đánh giá · ${evaluationHeadline(evOfCur)}`} onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: evOfCur.id } })} /> : null}
      </> : null}
      <View testID={`so-do-dai-dien-${w.code}`} style={{ padding: 10, borderRadius: radius.s, backgroundColor: C.surfaceMuted, gap: 2 }}>
        <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>Số đo đại diện của lượt</Text>
        <Text style={[{ color: C.navy, fontWeight: '700', fontSize: T.titleM }, numeric]}>{g.areaCm2 !== null ? formatAreaDisplay(g.areaCm2) : 'Chưa đo'}</Text>
        {src ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Muted>{src.kind === 'image' ? `Từ ảnh ${src.id}` : src.kind === 'measurement' ? 'Đo thủ công độc lập' : 'Từ phiếu đánh giá'}</Muted>
          {src.kind !== 'image' ? <TextLink label={src.kind === 'measurement' ? 'Mở bản ghi đo' : 'Mở phiếu'} onPress={() => router.push(src.kind === 'measurement' ? { pathname: '/measurements/[id]', params: { id: src.id } } : { pathname: '/evaluations/[id]', params: { id: src.id } })} /> : null}
        </View> : <Muted>Lượt này chưa có diện tích bác sĩ xác nhận. Không tính là 0.</Muted>}
      </View>
      {evaluations.filter((e) => e.id !== evOfCur?.id).map((e) => <LinkLine key={e.id} label={`Xem phiếu đánh giá · ${evaluationHeadline(e)}`} onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })} />)}
      {images.length >= 2 ? <LinkLine testID="so-sanh-hai-anh" label="So sánh hai ảnh của lượt này" onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'anh', lanKham: g.key } })} /> : null}
      {visitsWithImages >= 2 ? <LinkLine testID="so-sanh-hai-lan" label="So sánh hai lần khám" onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'lan-kham', sau: cur?.id } })} /> : null}
      {canAdd ? <Button label="Thêm ảnh vào lần khám này" icon="camera-outline" variant={primaryAdd ? 'primary' : 'secondary'}
        onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, visitId: g.key } })} /> : null}
    </Card>
  );
}

function LinkLine({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="link" onPress={onPress} accessibilityLabel={label}
      style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ flex: 1, color: C.primary, fontWeight: '700' }}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={C.primary} />
    </Pressable>
  );
}
