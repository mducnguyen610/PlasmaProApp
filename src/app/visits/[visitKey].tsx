/**
 * Chi tiết lượt khám: "Lượt này đã ghi nhận ảnh và phiếu nào?".
 * 09/12/2026 (hồ sơ và lượt khám): một màn, hai cách mở.
 * - Mở từ hồ sơ bệnh nhân (không có woundId): đầu màn "Lần khám LK03", mã BN, ngày, giờ. Ảnh và phiếu nhóm theo vị trí và mã vết.
 *   Mỗi nhóm có ba vùng chạm tách rời: hàng tên vết (có dấu ›) mở hồ sơ vết; mỗi ảnh mở chính ảnh đó ở chế độ một vết của cùng lượt;
 *   "Xem phiếu đánh giá VT03" mở phiếu của vết trong lượt (phiếu đã hoàn tất mở chế độ xem).
 * - Mở từ hồ sơ vết, hoặc chạm một ảnh ở chế độ cả lượt (có woundId, tùy chọn anh): đầu màn vị trí, mã vết, mã BN và lượt.
 *   Ảnh đang chọn lớn, "Ảnh n/N", ảnh thu nhỏ để chuyển ảnh (viền ảnh đang chọn), diện tích và phiếu tương ứng ngay dưới.
 * Liên kết dữ liệu bằng mã (bệnh nhân, lượt, vết, ảnh, phiếu); ngày giờ, tên vị trí chỉ để hiển thị. Quay lại trả về đúng màn vừa mở (push).
 * Phiếu nháp: chỉ bác sĩ phụ trách thấy và tiếp tục (draftsOf theo người đang dùng); bệnh nhân không vào màn này.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { NoAccess, useCanView } from '@/components/Guard';
import { Text } from '@/components/Text';
import { useActivityDay } from '@/components/ActivityHeading';
import { visitMoment } from '@/lib/activityGroups';
import { Button, Card, Disclosure, Chip, Divider, Header, Muted, Notice, Screen, TextLink, WoundPhoto } from '@/components/ui';
import { localDay } from '@/lib/course';
import { isHistoricalSource } from '@/lib/captureSet';
import { draftsOf } from '@/lib/evaluationDraft';
import { evaluationHeadline, scaleName } from '@/lib/evaluationView';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { patientTitle } from '@/lib/patientIdentity';
import { visitWoundImage } from '@/lib/captureRecord';
import { confirmRetake, retakeLabel } from '@/lib/retake';
import { useLookups, useStore } from '@/lib/store';
import type { Evaluation, Patient, Wound, WoundImage } from '@/lib/types';
import { visitPhoto, confirmedArea, patientVisits, visitTime, woundVisits, type PatientVisit, type Visit } from '@/lib/visits';
import { woundShortName } from '@/lib/woundLocation';
import { C, numeric, radius, space, T } from '@/theme';

export default function VisitScreen() {
  const { visitKey, patientId, woundId, anh } = useLocalSearchParams<{ visitKey: string; patientId: string; woundId?: string; anh?: string }>();
  const { data, me } = useStore();
  const today = useActivityDay();
  const { patient, woundsOf, imagesOf } = useLookups();
  const p = patient(patientId);
  const canView = useCanView(p);
  if (!p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;
  const wounds = woundsOf(p.id);
  const images = wounds.flatMap((w) => imagesOf(w.id));
  const visit = patientVisits(wounds.map((w) => w.id), images, data.evaluations, data.visits ?? [], p.id).find((v) => v.key === visitKey);
  if (!visit) return <NoAccess notFound />;
  const imgById = new Map(images.map((i) => [i.id, i]));
  const evById = new Map(data.evaluations.map((e) => [e.id, e]));
  const dateTime = me?.role === 'doctor' ? visitMoment(visit, today) : `${fmtDate(visit.date)}${visit.at && !visit.inferred ? ` · ${visitTime(visit.at)}` : ''}`;
  const visitName = visit.code ?? 'Theo ngày chụp';
  const only = woundId ? wounds.find((w) => w.id === woundId) : undefined;
  const group = only ? visit.wounds.find((g) => g.woundId === only.id) : undefined;
  const imagesOf2 = (g: Visit) => g.imageIds.map((id) => imgById.get(id)).filter((x): x is WoundImage => !!x);
  const evalsOf = (g: Visit) => g.evaluationIds.map((id) => evById.get(id)).filter((x): x is Evaluation =>
    !!x && !isHistoricalSource(data, { imageId: x.imageId, captureSetId: x.criteria?.captureSetId }));

  if (only) {
    return (
      <Screen header={<Header help="visitDetail" back title={woundShortName(only)} identity={{ patient: p.code, wound: only.code, location: `${visitName} · ${dateTime}` }} />}>
        {visit.inferred ? <InferredNotice /> : null}
        {group ? <WoundFocus patient={p} wound={only} visit={visit} group={group} images={imagesOf2(group)} evaluations={evalsOf(group)} initial={anh} />
          : <Card><Muted>{`${only.code} không có ảnh hoặc phiếu trong lần khám này.`}</Muted></Card>}
        {visit.wounds.length > 1 ? (
          <Pressable testID="xem-ca-luot" accessibilityRole="link" onPress={() => router.push({ pathname: '/visits/[visitKey]', params: { visitKey: visit.key, patientId: p.id } })}
            style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
            <Ionicons name="calendar-outline" size={18} color={C.primary} />
            <Text style={{ flex: 1, color: C.primary, fontWeight: '600' }}>{`Xem cả ${visitName} (${visit.wounds.length} vết)`}</Text>
            <Ionicons name="chevron-forward" size={16} color={C.primary} />
          </Pressable>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen header={<Header help="visitDetail" back title={visit.code ? `Lần khám ${visit.code}` : 'Lần khám'} identity={me?.role === 'doctor' ? { patient: p.code } : undefined}
      subtitle={me?.role === 'doctor' ? dateTime : `${patientTitle(p)} · ${dateTime}`} />}>
      {visit.inferred ? <InferredNotice /> : null}
      {visit.wounds.length === 0 ? <Card><Muted>Lần khám chưa có ảnh hoặc phiếu.</Muted></Card> : null}
      {visit.wounds.map((g) => {
        const w = wounds.find((x) => x.id === g.woundId);
        if (!w) return null;
        return <WoundGroup key={g.woundId} patient={p} wound={w} visit={visit} group={g} images={imagesOf2(g)} evaluations={evalsOf(g)} />;
      })}
    </Screen>
  );
}

function InferredNotice() {
  return <Notice tone="gray" icon="information-circle-outline">Ngày khám được xác định theo ngày chụp vì bản ghi cũ thiếu mã lần khám và giờ bắt đầu.</Notice>;
}

/** Ảnh đã được thay thế chỉ nằm trong lịch sử của nhóm ảnh. */
function OldPhotos({ group }: { group: Visit }) {
  const { data, me } = useStore();
  if (me?.role !== 'doctor') return null;
  const old = data.images.filter(im => im.woundId === group.woundId && im.visitId === group.key && im.replacedBy);
  if (!old.length) return null;
  return <Disclosure title={`Ảnh đã được thay thế (${old.length})`}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {old.map(im => <Pressable key={im.id} testID={`anh-cu-${im.id}`} accessibilityRole="button" accessibilityLabel={`Xem ảnh đã được thay thế ${im.id}`}
        onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })}>
        <WoundPhoto image={im} fit="cover" style={{ width: 80, height: 80, borderRadius: radius.m }} />
      </Pressable>)}
    </View>
  </Disclosure>;
}

function WoundGroup({ patient: p, wound: w, visit, group: g, images, evaluations }: { patient: Patient; wound: Wound; visit: PatientVisit; group: Visit; images: WoundImage[]; evaluations: Evaluation[] }) {
  const openImage = (im: WoundImage) => router.push({ pathname: '/visits/[visitKey]', params: { visitKey: visit.key, patientId: p.id, woundId: w.id, anh: im.id } });
  const single = images.length === 1;
  const [gridWidth, setGridWidth] = useState(0);
  return (
    <Card testID={`nhom-vet-${w.code}`} style={{ gap: 12 }}>
      <Pressable testID={`ten-vet-${w.code}`} accessibilityRole="link" accessibilityLabel={`${woundShortName(w)}, ${w.code}, ${images.length} ảnh. Mở hồ sơ ${w.code}`}
        onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: w.id } })}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: C.primary }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{woundShortName(w)}</Text>
          <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${w.code} · ${images.length} ảnh`}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.textSoft} />
      </Pressable>
      {images.length ? (
        <View onLayout={e => setGridWidth(e.nativeEvent.layout.width)}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {images.map((im) => (
            <Pressable key={im.id} testID={`anh-${im.id}`} accessibilityRole="button" accessibilityLabel={`Ảnh ${im.id} của ${w.code}. Mở lớn`} onPress={() => openImage(im)}
              style={({ pressed }) => ({ width: single ? '100%' : gridWidth ? Math.floor((gridWidth - space.s) / 2) : '45%', opacity: pressed ? 0.8 : 1 })}>
              <WoundPhoto image={im} fit="cover" style={{ width: '100%', aspectRatio: single ? 4 / 3 : 1, borderRadius: radius.m }} />
            </Pressable>
          ))}
        </View>
      ) : <Muted>Lần khám này chỉ có phiếu đánh giá, chưa có ảnh.</Muted>}
      <OldPhotos group={g} />
      <FormLinks patient={p} wound={w} visit={visit} evaluations={evaluations} imageId={visitPhoto(g, images)?.id} />
    </Card>
  );
}

/** Lối vào phiếu của vết trong lượt: phiếu đã hoàn tất (xem), phiếu nháp của chính bác sĩ phụ trách (tiếp tục). */
function FormLinks({ patient: p, wound: w, visit, evaluations, imageId }: { patient: Patient; wound: Wound; visit: PatientVisit; evaluations: Evaluation[]; imageId?: string }) {
  const { data, me } = useStore();
  const isOwner = me?.role === 'doctor' && p.doctorId === me.id;
  const canEdit = isOwner && !p.archivedAt && w.status !== 'closed';
  const draftHere = canEdit ? draftsOf(data, w.id, me?.id).find(d =>
    d.patientId === p.id && !isHistoricalSource(data, d) && (d.visitId ?? data.images.find(im => im.id === d.imageId && im.woundId === w.id)?.visitId) === visit.key
  ) : undefined;
  const canFill = canEdit && !draftHere && !!visit.code;
  const completed = evaluations.length > 0;
  const summary = (e: Evaluation) => me?.role === 'doctor' ? scaleName(e, data) : evaluationHeadline(e, data);
  return (
    <View testID={`the-phieu-${w.code}`} style={{ gap: 8, padding: 12, borderRadius: radius.m, backgroundColor: C.surfaceMuted }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Phiếu đánh giá</Text>
        {completed ? <Chip label="Đã hoàn tất" tone="green" icon="checkmark-circle" /> : null}
        {draftHere ? <Chip label="Bản nháp" tone="amber" icon="create-outline" /> : null}
        {!completed && !draftHere ? <Chip label="Chưa đánh giá" tone="gray" icon="time-outline" /> : null}
      </View>
      {evaluations.length === 1 ? <Muted>{summary(evaluations[0])}</Muted> : null}
      {evaluations.map((e, i) => (
        <OutlineLink woundCode={w.code} key={e.id} testID={evaluations.length > 1 ? `xem-phieu-${w.code}-${e.id}` : `xem-phieu-${w.code}`} icon="document-text-outline"
          label={evaluations.length > 1 ? `Xem phiếu ${i + 1} · ${summary(e)}` : 'Xem phiếu'}
          onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })} />
      ))}
      {draftHere ? <OutlineLink woundCode={w.code} testID={`phieu-nhap-${w.code}`} icon="create-outline" tone="amber" label="Tiếp tục nhập"
        onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draftHere.id } })} /> : null}
      {!completed && canFill
        ? <OutlineLink woundCode={w.code} testID={`dien-phieu-${w.code}`} icon="add-circle-outline" label="Điền phiếu"
          onPress={() => router.push({ pathname: '/new-evaluation/[woundId]', params: { woundId: w.id, visitId: visit.key, ...(imageId ? { imageId } : {}) } })} />
        : null}
    </View>
  );
}

function OutlineLink({ label, woundCode, onPress, icon, testID, tone }: { label: string; woundCode: string; onPress: () => void; icon: 'document-text-outline' | 'create-outline' | 'add-circle-outline'; testID?: string; tone?: 'amber' }) {
  const color = tone === 'amber' ? C.amber : C.primary;
  return (
    <Pressable testID={testID} accessibilityRole="link" accessibilityLabel={`${label} · ${woundCode}`} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: radius.m, borderWidth: 1, borderColor: C.border, backgroundColor: pressed ? C.surfaceMuted : C.card })}>
      <Ionicons name={icon} size={20} color={color} />
      <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
    </Pressable>
  );
}

/** Chế độ một vết: ảnh đang chọn lớn, "Ảnh n/N", ảnh thu nhỏ, diện tích, phiếu tương ứng. */
function WoundFocus({ patient: p, wound: w, visit, group: g, images, evaluations, initial }: { patient: Patient; wound: Wound; visit: PatientVisit; group: Visit; images: WoundImage[]; evaluations: Evaluation[]; initial?: string }) {
  const { data, me } = useStore();
  const { imagesOf } = useLookups();
  const src = g.areaFrom;
  const primary = visitPhoto(g, images);
  const first = images.find((i) => i.id === initial)?.id ?? primary?.id ?? (src?.kind === 'image' ? src.id : images[0]?.id);
  const [sel, setSel] = useState<string | undefined>(first);
  const cur = images.find((i) => i.id === sel) ?? images[0];
  const idx = cur ? images.indexOf(cur) : -1;
  const curArea = cur ? confirmedArea(cur) : null;
  const areaText = curArea !== null ? formatAreaDisplay(curArea)
    : cur?.frameFit === 'beyond' ? 'Ảnh chỉ hiển thị một phần vết thương, không thể đo toàn bộ diện tích'
    : g.areaCm2 !== null ? `Chưa đo trên ảnh này (số đo của lần khám: ${formatAreaDisplay(g.areaCm2)})` : 'Chưa đo';
  const evOfCur = cur ? evaluations.find((e) => e.imageId === cur.id) : undefined;
  const shownEvals = evOfCur ? [evOfCur, ...evaluations.filter((e) => e.id !== evOfCur.id)] : evaluations;
  const visitsWithImages = woundVisits(w.id, imagesOf(w.id), data.evaluations, data.visits ?? []).filter((v) => v.imageIds.length > 0).length;
  const target = visitWoundImage(images, w.id, g.key);
  const openCamera = () => router.push({ pathname: '/guided-capture', params: { woundId: w.id, visitId: g.key, ...(target ? { thay: target.id } : {}) } });
  const canAdd = me?.role === 'doctor' && p.doctorId === me.id && !p.archivedAt && !!visit.code && w.status !== 'closed';
  const sameDay = visit.at && localDay() === visit.date;
  return (
    <>
      <Card testID={`nhom-vet-${w.code}`} style={{ gap: 10 }}>
        {cur ? <>
          <Pressable testID="anh-dang-xem" onPress={() => router.push({ pathname: '/images/[id]', params: { id: cur.id } })} accessibilityRole="button" accessibilityLabel={`Ảnh ${cur.id} đang xem. Mở chi tiết ảnh`}>
            <WoundPhoto image={cur} fit="cover" style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.m }} />
          </Pressable>
          <Text testID="so-thu-tu-anh" style={[{ textAlign: 'center', color: C.textSoft }, numeric]}>{`Ảnh ${idx + 1}/${images.length}`}</Text>
          {images.length > 1 ? <View testID="dai-anh" accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {images.map((im) => {
              const on = im.id === cur.id;
              return (
                <Pressable key={im.id} testID={`anh-lan-kham-${im.id}`} onPress={() => setSel(im.id)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
                  accessibilityLabel={`Ảnh ${im.id}${on ? ', đang xem' : ''}`}
                  style={{ borderRadius: radius.s + 3, borderWidth: 3, borderColor: on ? C.primary : 'transparent' }}>
                  <WoundPhoto image={im} style={{ width: 64, height: 64, borderRadius: radius.s }} />
                </Pressable>
              );
            })}
          </View> : null}
          <OldPhotos group={g} />
          <Divider />
          <View testID="dien-tich-anh" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
            <Text style={{ flex: 1, color: C.textBody }}>Diện tích</Text>
            <Text style={[{ color: curArea !== null ? C.navy : C.textSoft, fontWeight: curArea !== null ? '700' : '400', fontSize: curArea !== null ? T.titleM : T.small, flexShrink: 1, textAlign: 'right' }, numeric]}>{areaText}</Text>
          </View>
          {src?.kind === 'image' && src.id === cur.id ? <View style={{ alignSelf: 'flex-end' }}><Chip label="Số đo đại diện của lần khám" tone="blue" /></View> : null}
          {src && src.kind !== 'image' ? <TextLink label={src.kind === 'measurement' ? 'Xem số đo của lần khám' : 'Xem số đo trên phiếu đánh giá'}
            onPress={() => router.push(src.kind === 'measurement' ? { pathname: '/measurements/[id]', params: { id: src.id } } : { pathname: '/evaluations/[id]', params: { id: src.id } })} /> : null}
          {primary?.captureSetId && me?.role === 'doctor' ? <TextLink label="Xem bộ ảnh trong hồ sơ" onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: w.id, anh: primary.id, the: 'anh' } })} /> : null}
          <Divider />
        </> : <Muted>Lần khám này chỉ có phiếu đánh giá, chưa có ảnh của vết thương.</Muted>}
        {!cur ? <OldPhotos group={g} /> : null}
        <FormLinks patient={p} wound={w} visit={visit} evaluations={shownEvals} imageId={primary?.id ?? cur?.id} />
      </Card>
      {images.length >= 2 ? <View testID="so-sanh-hai-anh"><TextLink label="So sánh hai ảnh trong lần khám này" onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'anh', lanKham: g.key } })} /></View> : null}
      {visitsWithImages >= 2 ? <View testID="so-sanh-hai-lan"><TextLink label="So sánh hai lần khám" onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'lan-kham', sau: cur?.id } })} /></View> : null}
      {canAdd ? <Button label={target ? retakeLabel(target) : 'Thêm ảnh vào lần khám này'} icon="camera-outline" variant={sameDay ? 'primary' : 'secondary'}
        onPress={() => target ? confirmRetake(target, w.code, visit.code!, openCamera) : openCamera()} /> : null}
    </>
  );
}
