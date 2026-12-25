import { areaMethodText, withAreaStatus } from '@/lib/areaLabel';
import { patientTitle } from '@/lib/patientIdentity';
import { doctorWoundName } from '@/lib/woundIdentity';
import { confirmDanger, notify, success } from '@/lib/dialog';
/** Hồ sơ bác sĩ theo bộ ảnh. Ảnh đang xem và ảnh nguồn đánh giá là hai trạng thái độc lập. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ClosureActions } from '@/components/ClosureActions';
import { ColorReview } from '@/components/capture/ColorReview';
import { PhotoGallery } from '@/components/PhotoGallery';
import { MoreMenu, type MenuItem } from '@/components/MoreMenu';
import { missingMeasure } from '@/lib/assessmentMeasurement';
import { SetThumbnail } from '@/components/SetThumbnail';
import { Sheet } from '@/components/Sheet';
import { ProtocolTab } from '@/components/ProtocolTab';
import { Text } from '@/components/Text';
import { useActivityDay } from '@/components/ActivityHeading';
import { recordDay, recordMoment, recordTime, visitMoment } from '@/lib/activityGroups';
import { Card, Chip, Disclosure, InfoRow, Muted, TextLink } from '@/components/ui';
import { useVisitWork, VisitLink } from '@/components/WoundSets';
import { useWoundVisits, VisitAreaChart, VisitHistory } from '@/components/WoundVisits';
import { isHistoricalSource, reconfirmReasons, setImages, setOf, woundSets } from '@/lib/captureSet';
import { localDay } from '@/lib/course';
import { assessmentPages, catalogAt, currentCatalog } from '@/lib/criteriaCatalog';
import { draftsOf } from '@/lib/evaluationDraft';
import { clinicalTags, evaluationsOf, scaleName, tagsShown } from '@/lib/evaluationView';
import { TREND } from '@/lib/format';

import { isOpenStatus, protocolsOfWound } from '@/lib/planLifecycle';
import { DEMO_ASSETS } from '@/lib/seed';
import { useStore } from '@/lib/store';

import type { Patient, Wound } from '@/lib/types';
import { adjacentPair, areaStats, photoVisits, type CompareLine } from '@/lib/visits';
import { formatAreaDisplay } from '@/lib/naming';
import { imageSourceLine } from '@/lib/woundImages';
import { C, numeric, radius, space, T } from '@/theme';

export function useWoundSelection(w: Wound, photo: boolean, initialImage?: string) {
  const { visits, loose, images } = useWoundVisits(w);
  const choices = photoVisits(visits, images);
  const latest = choices[0]?.visit;
  // Ảnh đã chọn xác định bộ ảnh cho cả tab Ảnh và tab Đánh giá.
  const selected = initialImage ? choices.find(c => c.ids.has(initialImage))?.visit : undefined;
  const visit = selected ?? (photo ? latest : visits[visits.length - 1]);
  const work = useVisitWork(w, visit, !!selected);
  return { visits, loose, images, choices, latest, visit, work };
}

type VisitProps = { patient: Patient; wound: Wound; canEdit: boolean; selection: ReturnType<typeof useWoundSelection> };

function VisitStamp({ code, when, testID }: { code?: string; when: string; testID?: string }) {
  return <View testID={testID} style={{ flexGrow: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: space.s, alignItems: 'baseline' }}>
    {!!code && <Text style={{ color: C.text, fontWeight: '700' }}>{code}</Text>}
    <Text style={[{ fontSize: T.caption, color: C.textSoft, marginLeft: code ? 'auto' : 0 }, numeric]}>{when}</Text>
  </View>;
}

export function WoundPhotosTab({ patient: p, wound: w, canEdit, initialImage, selection }: VisitProps & { initialImage?: string }) {
  const { data, changeCover, changeRepresentative } = useStore();
  const { loose, images, choices, latest, visit, work } = selection;
  const [choosingVisit, setChoosingVisit] = useState(false);
  const { rep, set } = work;
  const areaStatus = work.evaluation?.criteria?.results.find(r => r.criterionId === 'size-area')?.status;
  const list = set ? setImages(data, set).map(x => x.image).filter(i => i.patientId === p.id && i.woundId === w.id && i.captureSetId === set.id && i.visitId === set.visitId && i.status !== 'excluded')
    : images.filter(i => i.patientId === p.id && i.woundId === w.id && visit?.imageIds.includes(i.id) && i.status !== 'excluded' && !i.replacedBy);
  const [selId, setSelId] = useState<string | undefined>(initialImage);
  const [coverOpen, setCoverOpen] = useState(false);
  const [swap, setSwap] = useState(false);
  const cover = list.find(i => i.displayCover) ?? rep;
  const chosen = list.some(i => i.id === selId) ? selId : cover?.id;
  const idx = Math.max(0, list.findIndex(i => i.id === chosen));
  const im = list[idx];
  // Ảnh mới lưu, hoặc mở bằng đường dẫn tới một ảnh: chọn ảnh đó.
  const [lastInit, setLastInit] = useState(initialImage);
  if (initialImage !== lastInit) { setLastInit(initialImage); if (initialImage && list.some((i) => i.id === initialImage)) setSelId(initialImage); }
  // Giữ mã ảnh đang xem trên đường dẫn: quay lại từ luồng gán nhãn vẫn đúng ảnh đó.
  const select = (id: string) => { setSelId(id); router.setParams({ anh: id }); };

  const today = useActivityDay();
  const canCapture = canEdit && w.status !== 'closed';
  const pair = adjacentPair(choices,visit?.key);
  const comparable = !!pair;
  const history = choices.map(c => c.visit).reverse().filter(v => v !== visit);
  const menu: MenuItem[] = [];
  if (im) menu.push({ label: 'Chi tiết ảnh', icon: 'image-outline', onPress: () => router.push({ pathname: '/images/[id]', params: { id: im.id } }) });
  if (visit) menu.push({ label: 'Chi tiết bộ ảnh', icon: 'calendar-outline', onPress: () => router.push({ pathname: '/visits/[visitKey]', params: { patientId: p.id, woundId: w.id, visitKey: visit.key } }) });
  if (list.length > 1 && visit) menu.push({ label: 'So sánh hai ảnh trong bộ', icon: 'images-outline', onPress: () => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'anh', lanKham: visit.key } }) });
  if (canCapture) {
    if (rep && !work.blocked) menu.push({ label: 'Chỉnh đánh dấu ảnh nguồn đánh giá', icon: 'create-outline', onPress: work.mark });
    if (set && list.length > 1) menu.push({ label: 'Đổi ảnh bìa', icon: 'image-outline', onPress: () => setCoverOpen(true) });
    if (set) menu.push({ label: 'Đổi ảnh nguồn đánh giá', icon: 'swap-horizontal', testID: 'doi-dai-dien', onPress: () => setSwap(true) });
    if (im && (!work.evaluation || work.capture || work.draft)) menu.push({ label: 'Chụp bộ ảnh mới', icon: 'add', onPress: work.start });
  }
  return (
    <View style={{ gap: 16 }} testID="tab-anh">
      {comparable ? <>
        <Pressable accessibilityRole="button" accessibilityLabel="Chọn bộ ảnh" onPress={() => setChoosingVisit(true)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
          <Ionicons name="calendar-outline" size={22} color={C.primary} />
          <Text style={{ flex: 1, color: C.primary, fontSize: T.titleM, fontWeight: '700' }}>
            {visit === latest ? 'Bộ ảnh gần nhất' : 'Bộ ảnh đang xem'}
          </Text>
          <Ionicons name="chevron-down" size={20} color={C.primary} />
        </Pressable>
        <Sheet visible={choosingVisit} title="Chọn bộ ảnh" onClose={() => setChoosingVisit(false)}>
          {choices.map(({ visit: v, primary, ids }, i) => (
            <View key={v.key}>
              {choices[i - 1]?.visit.date !== v.date && <Text style={{ color: C.text, fontWeight: '700' }}>{recordDay(v.date, today)}</Text>}
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: visit === v }}
                onPress={() => { setChoosingVisit(false); if (visit !== v) select(primary.id); }}
                style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name={visit === v ? 'radio-button-on' : 'radio-button-off'} size={22} color={C.primary} />
                <Text style={{ flex: 1, color: C.text }}>{[!v.inferred ? recordTime(v.at) : null, ids.size + ' ảnh'].filter(Boolean).join(' · ')}</Text>
              </Pressable>
            </View>
          ))}
        </Sheet>
      </> : <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>Bộ ảnh gần nhất</Text>}
      {set?.coverageReview?.status === 'partial' && <Text style={{color:C.amber,fontWeight:'700'}}>Ảnh chưa phủ đủ vết thương · {set.coverageReview.reason}</Text>}
      {visit !== latest && latest && <TextLink label="Về lần mới nhất" onPress={()=>select(choices[0].primary.id)} />}
      <Card testID="bo-anh-theo-lan-kham" style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          {visit ? <VisitStamp testID={`bo-${set?.id}-tom-tat`} when={visitMoment(visit, today)} />
            : <Text style={{ flexGrow: 1, fontWeight: '700', color: C.text }}>Chưa có ảnh</Text>}
          {im ? <Chip label={set?.needsReconfirm ? 'Cần xác nhận lại' : work.draft ? 'Bản nháp' : work.evaluation ? 'Đã đánh giá' : 'Chưa đánh giá'} tone={set?.needsReconfirm || work.draft ? 'amber' : work.evaluation ? 'green' : 'gray'} /> : null}
          </View>
          {menu.length ? <MoreMenu testID="menu-bo-anh" label="Thao tác với bộ ảnh" title="Bộ ảnh" items={menu} /> : null}
        </View>
        {im ? <>
        <PhotoGallery context="wound" coverId={cover?.id} images={list} selected={im} select={select} representative={rep?.id}
          title={patientTitle(p) + ' · ' + doctorWoundName(w, data)} withLabels initialOverlay />
        {im.uri && <ColorReview key={im.id} uri={im.uri} color={im.capture?.framing?.color} />}
        <InfoRow label="Diện tích toàn vết" value={visit?.areaCm2 != null ? formatAreaDisplay(visit.areaCm2)
          : areaStatus === 'not_measured' ? 'Chưa có số đo' : areaStatus === 'unable' && !rep?.unavailableAreaReason ? 'Không thể đo' : missingMeasure(rep ?? im)} />
        {!!visit?.areaMethod && <Muted>{areaMethodText(visit.areaMethod)}</Muted>}
        </> : null}
        {work.blocked ? <Muted>{work.blocked}</Muted> : null}
        <VisitLink work={work} />
      </Card>
      <PendingAssessment wound={w} canEdit={canEdit} />
      {history.length ? <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Lịch sử bộ ảnh</Text>
          {comparable ? <TextLink label="So sánh" onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'lan-kham', ...pair } })} /> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:space.s}}>
          {choices.map(({visit:v,primary}) => <Pressable key={v.key} accessibilityRole="button"
            accessibilityLabel={'Xem bộ ảnh ' + visitMoment(v,today)} accessibilityState={{selected:v===visit}}
            onPress={()=>select(primary.id)} style={{width:100,gap:space.xs}}>
            <SetThumbnail image={primary} representative={false} selected={v===visit}/>
            <Text style={{fontWeight:'600',color:v===visit ? C.primary : C.text,fontSize:T.caption}}>{visitMoment(v,today)}</Text>
            <Text style={{color:C.textBody,fontSize:T.small}}>{v.areaCm2 == null ? 'Chưa đo' : withAreaStatus(formatAreaDisplay(v.areaCm2), v.areaMethod)}</Text>
          </Pressable>)}
        </ScrollView>
        <Disclosure title="Chi tiết các bộ khác">
        <VisitHistory patient={p} wound={w} visits={history} loose={{ patientSent: [], unassigned: [] }} />
        </Disclosure>
      </Card> : null}
      {[loose.patientSent, loose.unassigned].map((group, k) => group.length ? <Card key={k}>
        <Disclosure title={`${k ? 'Ảnh cũ chưa rõ thời điểm' : 'Ảnh bệnh nhân gửi'} (${group.length})`}>
          {group.map(x => <Pressable key={x.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/images/[id]', params: { id: x.id } })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
            <Image source={x.uri ? { uri: x.uri } : DEMO_ASSETS[x.demoAsset ?? 1]} style={{ width: 56, height: 56, borderRadius: radius.s }} />
            <Text style={{ flex: 1, color: C.text }}>{imageSourceLine(x, data.visits ?? [])}</Text>
          </Pressable>)}
        </Disclosure>
      </Card> : null)}
      <Sheet visible={coverOpen} title="Đổi ảnh bìa" onClose={() => setCoverOpen(false)}>
        <Muted>Giữ nguyên ảnh nguồn, số đo, nhãn và phiếu đánh giá.</Muted>
        {set && canCapture && list.map((x,i) => <Pressable key={x.id} accessibilityRole="button"
          disabled={x.id === cover?.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
          onPress={async () => {
            try { await changeCover(set.id, x.id); select(x.id); setCoverOpen(false); success('Đã đổi ảnh bìa'); }
            catch (e) { notify('Chưa đổi được ảnh bìa', e instanceof Error ? e.message : 'Vui lòng thử lại.'); }
          }}>
          <View style={{ width: 72 }}><SetThumbnail image={x} representative={x.id === rep?.id} /></View>
          <Text style={{flex:1,color:C.text}}>{x.id===cover?.id ? 'Ảnh bìa hiện tại' : `Dùng ảnh ${x.setSeq ?? i+1} làm bìa`}</Text>
        </Pressable>)}
      </Sheet>
      <Sheet visible={swap} title="Đổi ảnh nguồn đánh giá" onClose={() => setSwap(false)}>
        {set && canCapture ? list.map((x,i) => <Pressable key={x.id} testID={`dat-dai-dien-${x.setSeq ?? i+1}`} accessibilityRole="button"
          disabled={x.id === rep?.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} onPress={() => {
            setSwap(false);
            confirmDanger('Đổi ảnh nguồn đánh giá?', 'Số đo và nhãn cũ vẫn được giữ trong lịch sử. Hãy kiểm tra lại số đo và phiếu đánh giá trên ảnh mới.', async () => {
              try { await changeRepresentative(set.id, x.id); select(x.id); success('Đã đổi ảnh nguồn đánh giá'); }
              catch (e) { notify('Chưa đổi được ảnh', e instanceof Error ? e.message : 'Vui lòng thử lại.'); }
            }, 'Đổi ảnh nguồn đánh giá', 'Giữ nguyên');
          }}>
          <View style={{ width: 72 }}><SetThumbnail image={x} representative={rep?.id === x.id} /></View>
          <Text style={{ color: C.text,flex:1 }}>{x.id === rep?.id ? 'Ảnh nguồn đánh giá hiện tại' : `Dùng ảnh ${x.setSeq ?? i+1}`}</Text>
        </Pressable>) : null}
      </Sheet>
    </View>
  );
}

function PendingAssessment({ wound, canEdit }: { wound: Wound; canEdit: boolean }) {
  const { data } = useStore();
  const pending = woundSets(data, wound.id).filter(s => s.needsReconfirm).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!pending.length) return null;
  return <View style={{ gap: 8 }}>{pending.map(s => {
    const measure = reconfirmReasons(data, s).includes('measure');
    return <Card key={s.id} testID={`pending-${s.id}`} style={{ gap: 8 }}>
      <Text style={{ color: C.text, fontWeight: '600' }}>{`Đã đổi ảnh nguồn đánh giá · ${recordMoment(s.capturedAt ?? s.createdAt, localDay())}`}</Text>
      {canEdit && wound.status !== 'closed' ? measure
        ? <TextLink label="Đo lại ảnh nguồn đánh giá" onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: wound.id, anh: s.representativeImageId } })} />
        : <TextLink label="Xác nhận lại đánh giá" onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: wound.id, imageId: s.representativeImageId, visitId: s.visitId, sua: s.assessmentId } })} />
        : null}
    </Card>;
  })}</View>;
}

export function WoundAssessTab({ patient: p, wound: w, canEdit, selection }: VisitProps) {
  const { data, me } = useStore();
  const today = useActivityDay();
  const { visits, visit, work } = selection;
  const past = visit && visit.key !== visits[visits.length - 1]?.key;
  const { draft, evaluation } = work;
  const phase = draft?.criteria?.step;
  const pages = draft?.criteria ? assessmentPages(catalogAt(data, draft.criteria.version) ?? currentCatalog(data)) : [];
  const progress = (e: NonNullable<typeof evaluation>) => {
    const pain = e.criteria?.results.find(r => r.criterionId === 'sym-pain')?.value;
    const trend = e.criteria ? ({ improving: 'Cải thiện', stable: 'Ổn định', worsening: 'Xấu đi', insufficient: 'Chưa đủ dữ liệu' })[e.trend] : TREND[e.trend]?.label;
    return [trend, typeof pain === 'number' ? `Đau ${pain}/10` : null].filter(Boolean).join(' · ');
  };
  const stats = areaStats(visits);
  const list = evaluationsOf(data, w.id).filter(e => e.id !== evaluation?.id);
  const drafts = canEdit ? draftsOf(data, w.id, me?.id).filter(d => d.id !== draft?.id) : [];
  const form = (
    <>
      <Text style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>{past ? 'Phiếu đang xem' : 'Phiếu gần nhất'}</Text>
      <Card testID="phieu-gan-nhat" style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          {visit ? <VisitStamp when={visitMoment(visit, today)} /> : <Text>Chưa có bộ ảnh</Text>}
          <Chip label={work.set?.needsReconfirm ? 'Cần xác nhận lại' : draft ? 'Bản nháp' : evaluation ? 'Đã lưu' : 'Chưa đánh giá'} tone={work.set?.needsReconfirm || draft ? 'amber' : evaluation ? 'green' : 'gray'} />
        </View>
          {past && visit && <Muted>{visit.areaCm2 == null ? 'Chưa có số đo' : withAreaStatus(formatAreaDisplay(visit.areaCm2), visit.areaMethod)}</Muted>}
        {draft ? <Muted>{phase == null ? 'Phiếu đang nhập' : !pages[phase] ? 'Xem lại đánh giá' : `Bước ${phase + 1}/${pages.length} · ${pages[phase].title}`}</Muted>
          : evaluation ? <>
            <Text style={{ color: C.text }}>{progress(evaluation)}</Text>
          </> : null}
        <VisitLink work={work} />
      </Card>
    </>
  );
  return (
    <View style={{ gap: 12 }} testID="tab-danh-gia">
      {form}
      {past && <TextLink label="Về lần mới nhất" onPress={()=>router.setParams({anh:undefined,moi:undefined})} />}
      {/* 15/12/2026: biểu đồ diễn biến diện tích ở trên cùng; ba ô số liệu (hiện tại, so với lần trước, so với lần đầu) thay đoạn chữ nhỏ.
          Chỉ dùng diện tích đã xác nhận; thiếu số đo ghi "—"; mũi tên chỉ chiều thay đổi, màu trung tính (không kết luận hồi phục). */}
      <Card testID="dien-bien-dien-tich">
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Diễn biến diện tích (cm²)</Text>
        <VisitAreaChart key={visit?.key} selectedKey={visit?.key} visits={visits} patientId={p.id} />
        <View testID="tom-tat-dien-tich" style={{ gap: 10 }}>
          <View testID="chi-so-hien-tai">
            {past && stats.current ? <Muted>Lần đo gần nhất</Muted> : null}
            <Text style={[{ fontSize: T.titleL, fontWeight: '700', color: C.text },numeric]}>{stats.current ? formatAreaDisplay(stats.current.areaCm2!) : 'Chưa có số đo'}</Text>
            {stats.current ? <Muted>{[visitMoment(stats.current, today), areaMethodText(stats.current.areaMethod)].filter(Boolean).join(' · ')}</Muted> : null}
          </View>
          {stats.previous && <View style={{ flexDirection: 'row', gap: 8 }}>
            <Metric testID="chi-so-lan-truoc" label="So với lần đo trước" change={stats.previous} />
            {stats.first && visits.filter(v => v.areaCm2 != null && v.areaCm2 > 0).length > 2 &&
              <Metric testID="chi-so-lan-dau" label="So với lần đo đầu" change={stats.first} />}
          </View>}
          {/* 15/12/2026: bộ ảnh mới nhất chưa có số đo thì ghi rõ, để số đo cũ không bị hiểu là của bộ ảnh hiện tại. */}
          {stats.unmeasuredLatest ? <View testID="kham-moi-chua-do" style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
            <Ionicons name="information-circle-outline" size={18} color={C.amber} />
            <Text style={[{ flex: 1, color: C.textBody, fontSize: T.small }, numeric]}>{`Bộ ảnh ${visitMoment(stats.unmeasuredLatest, today)} chưa có số đo.${stats.current ? ` Số đo trên thuộc bộ ảnh ${visitMoment(stats.current, today)}.` : ''}`}</Text>
          </View> : null}
        </View>
      </Card>
      <PendingAssessment wound={w} canEdit={canEdit} />

      {list.length || drafts.length ? <Card testID="danh-sach-phieu" style={{ gap: 0 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM, paddingBottom: 4 }}>Lịch sử đánh giá</Text>
        {drafts.map((draft) => <Pressable key={draft.id} testID="dong-phieu-nhap" accessibilityRole="button" onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draft.id } })}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, opacity: pressed ? 0.7 : 1 })}>
          <Ionicons name="document-outline" size={20} color={C.amber} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{`Lưu ${recordMoment(draft.updatedAt, today)}${draft.imageId ? ` · ${draft.imageId}` : ''}`}</Text>
            <View style={{ flexDirection: 'row' }}>{isHistoricalSource(data, draft) ? <Chip label="Ảnh cũ · Chỉ xem" tone="gray" /> : <Chip label="Nháp" icon="create-outline" tone="amber" />}</View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
        </Pressable>)}
        {list.map((e, i) => {
          const set = setOf(data, e.criteria?.captureSetId);
          const status = set?.status === 'replaced' ? 'Bộ ảnh đã được thay thế' : set?.needsReconfirm ? 'Cần xác nhận lại' : set?.coverageReview?.status === 'partial' ? 'Ảnh chưa phủ đủ' : 'Đã hoàn tất';
          const when = recordMoment(e.evaluatedAt || e.date, today);
          const { shown, more } = tagsShown(clinicalTags(e));
          return (
            <Pressable key={e.id} testID={`dong-danh-gia-${e.id}`} accessibilityRole="button" onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })}
              accessibilityLabel={`${when}, ${scaleName(e, data)}, ${status}. Mở phiếu`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingVertical: 8, borderTopWidth: i || drafts.length ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name="document-text-outline" size={20} color={C.primary} />
              <View style={{ flex: 1, gap: 4 }}>
                <VisitStamp when={when} />
                <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{e.criteria ? `${progress(e)} · ${status}` : `${scaleName(e, data)} · ${status}`}</Text>
                {!e.criteria && shown.length ? <View testID={`nhan-phieu-${e.id}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {shown.map((x) => <Chip key={x} label={x} tone="gray" />)}
                  {more ? <Chip label={`+${more}`} tone="gray" /> : null}
                </View> : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
            </Pressable>
          );
        })}
      </Card> : null}
    </View>
  );
}

export function WoundPlanTab({ patient: p, wound: w, canEdit, onEndTracking, onReopen }: { patient: Patient; wound: Wound; canEdit: boolean; onEndTracking: () => void; onReopen: () => void }) {
  const { data } = useStore();
  const open = protocolsOfWound(data.plans, p.id, w.id).find((v) => isOpenStatus(v.current.status));
  const newPlan = () => router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } });
  return (
    <View style={{ gap: 12 }} testID="tab-phac-do">
      <PendingAssessment wound={w} canEdit={canEdit} />
      <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Phác đồ hiện tại</Text>
      <ProtocolTab patient={p} wound={w} canEdit={canEdit && w.status !== 'closed'} />
      {canEdit ? <Card style={{ gap: 8 }}>
        <Disclosure title="Liền thương và kết thúc theo dõi" initiallyOpen={w.status === 'awaiting_closure'}>
        <ClosureActions woundId={w.id} status={w.status} check1={w.closureCheck1} followUpFrom={w.followUpFrom} today={localDay()} hasPlan={!!open} onNewCourse={newPlan} compact
          onEndTracking={onEndTracking} onReopen={onReopen} />
        </Disclosure>
      </Card> : null}
    </View>
  );
}

/** Ô số liệu của tab Đánh giá: nhãn nhỏ, số lớn; ô thay đổi có mũi tên chiều tăng giảm (màu trung tính) hoặc "—" khi thiếu số đo. */
function Metric({ label, value, sub, change, testID }: { label: string; value?: string; sub?: string; change?: CompareLine | null; testID?: string }) {
  const c = change;
  if (c?.kind === 'insufficient' && c.methodMismatch) return <View testID={testID} style={{flex:1,gap:4,padding:10}}>
    <Muted>{label}</Muted><Text style={{color:C.amber}}>Phương pháp đo khác hoặc chưa rõ</Text>
  </View>;
  const shown = value ?? (!c || c.kind === 'insufficient' || c.kind === 'no_baseline' ? '—' : c.kind === 'same' ? '0%' : c.under1 ? '< 1%' : `${c.pct}%`);
  const arrow = c && (c.kind === 'down' || c.kind === 'up') ? (c.kind === 'down' ? 'arrow-down' : 'arrow-up') : null;
  const a11y = value ? `${label}: ${value}${sub ? `, ${sub}` : ''}` : `${label}: ${!c || c.kind === 'insufficient' || c.kind === 'no_baseline' ? 'chưa đủ hai số đo' : c.kind === 'same' ? 'không đổi' : `${c.kind === 'down' ? 'giảm' : 'tăng'} ${c.under1 ? 'dưới 1' : c.pct}%`}`;
  return (
    <View testID={testID} accessible accessibilityLabel={a11y} style={{ flex: 1, minWidth: 0, padding: 10, borderRadius: radius.m, backgroundColor: C.surfaceMuted, gap: 2 }}>
      <Text numberOfLines={2} style={{ color: C.textSoft, fontSize: T.caption }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        {arrow ? <Ionicons name={arrow} size={18} color={C.text} /> : null}
        <Text numberOfLines={1} adjustsFontSizeToFit style={[{ color: C.text, fontSize: T.titleM, fontWeight: '700' }, numeric]}>{shown}</Text>
      </View>
      {sub ? <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{sub}</Text>
        : !value && (!c || c.kind === 'insufficient' || c.kind === 'no_baseline') ? <Text style={{ color: C.textSoft, fontSize: T.caption }}>Chưa đủ dữ liệu</Text> : null}
    </View>
  );
}
