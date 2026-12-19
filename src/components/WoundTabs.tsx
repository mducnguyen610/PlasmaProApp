import { confirmDanger, notify, success } from '@/lib/dialog';
/** Hồ sơ bác sĩ theo lần khám. Ảnh đang xem và ảnh đại diện là hai trạng thái độc lập. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { ClosureActions } from '@/components/ClosureActions';
import { hasOverlay, OverlayPhoto } from '@/components/OverlayPhoto';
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
import { visitWoundImage } from '@/lib/captureRecord';
import { isHistoricalSource, reconfirmReasons, setImages, setOf, woundSets } from '@/lib/captureSet';
import { localDay } from '@/lib/course';
import { assessmentPages, catalogAt, currentCatalog } from '@/lib/criteriaCatalog';
import { draftsOf } from '@/lib/evaluationDraft';
import { clinicalTags, evaluationsOf, scaleName, scaleOf, tagsShown, totalOf } from '@/lib/evaluationView';
import { fmtDate, TREND } from '@/lib/format';

import { isOpenStatus, protocolsOfWound } from '@/lib/planLifecycle';
import { PWAT_MAX } from '@/lib/pwat';
import { DEMO_ASSETS } from '@/lib/seed';
import { useStore } from '@/lib/store';

import type { Patient, Wound } from '@/lib/types';
import { areaStats, openVisit, photoVisits, type CompareLine } from '@/lib/visits';
import { formatAreaDisplay } from '@/lib/naming';
import { imageSourceLine } from '@/lib/woundImages';
import { C, numeric, radius, space, T } from '@/theme';

export function useWoundSelection(w: Wound, photo: boolean, initialImage?: string) {
  const { visits, loose, images } = useWoundVisits(w);
  const choices = photoVisits(visits, images);
  const latest = choices[0]?.visit;
  // Ảnh đã chọn xác định lần khám cho cả tab Ảnh và tab Đánh giá.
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
  const { data, changeRepresentative } = useStore();
  const { loose, images, choices, latest, visit, work } = selection;
  const records = data.visits ?? [];
  const [choosingVisit, setChoosingVisit] = useState(false);
  const { rep, set } = work;
  const list = set ? setImages(data, set).map(x => x.image).filter(i => i.status !== 'excluded')
    : images.filter(i => visit?.imageIds.includes(i.id) && i.status !== 'excluded' && !i.replacedBy);
  const [selId, setSelId] = useState<string | undefined>(initialImage);
  const [swap, setSwap] = useState(false);
  const [overlay, setOverlay] = useState(true);
  const [pageW, setPageW] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const chosen = list.some(i => i.id === selId) ? selId : rep?.id;
  const idx = Math.max(0, list.findIndex(i => i.id === chosen));
  const im = list[idx];
  // Ảnh mới lưu, hoặc mở bằng đường dẫn tới một ảnh: chọn ảnh đó.
  const [lastInit, setLastInit] = useState(initialImage);
  if (initialImage !== lastInit) { setLastInit(initialImage); if (initialImage && list.some((i) => i.id === initialImage)) setSelId(initialImage); }
  // Giữ mã ảnh đang xem trên đường dẫn: quay lại từ luồng gán nhãn vẫn đúng ảnh đó.
  const select = (id: string) => { setSelId(id); router.setParams({ anh: id }); };
  useEffect(() => { if (pageW) scroll.current?.scrollTo({ x: idx * pageW, animated: false }); }, [idx, pageW]);

  const today = useActivityDay();
  const openRec = openVisit(records, p.id, today);
  const inOpen = openRec ? visitWoundImage(data.images, w.id, openRec.id) : undefined;
  const openSet = setOf(data, inOpen?.captureSetId);
  const capture = () => {
    if (inOpen && openRec) {
      if (openSet) {
        confirmDanger(`Chụp lại toàn bộ ảnh của ${openRec.code}?`,
          `Khi lưu, bộ mới sẽ thay cả ${openSet.imageIds.length} ảnh của vết ${w.code}. Bộ cũ và nhãn được giữ trong lịch sử. Hủy để giữ bộ đang dùng.`,
          () => router.push({ pathname: '/guided-capture', params: { woundId: w.id, visitId: openRec.id, thay: inOpen.id, tu: 'ho-so' } }), 'Chụp lại cả bộ', 'Hủy');
        return;
      }
      confirmDanger(`Chụp lại ảnh ${w.code} trong ${openRec.code}?`, `Lần khám ${openRec.code} đã có ảnh ${inOpen.id}. Ảnh mới sẽ thay ảnh này khi lưu; ảnh cũ chuyển Không sử dụng, không bị xóa. Hủy giữa chừng thì ảnh và nhãn cũ giữ nguyên.`,
        () => router.push({ pathname: '/guided-capture', params: { woundId: w.id, visitId: openRec.id, thay: inOpen.id, tu: 'ho-so' } }), 'Chụp lại', 'Không');
      return;
    }
    router.push({ pathname: '/guided-capture', params: { woundId: w.id, tu: 'ho-so', ...(openRec ? { visitId: openRec.id } : { lanKham: 'moi' }) } });
  };
  const canCapture = canEdit && w.status !== 'closed';
  const maxH = Math.max(192, Math.round(useWindowDimensions().height * 0.31));
  const overlayable = !!im && hasOverlay(im);
  const comparable = choices.length >= 2;
  const history = choices.map(c => c.visit).reverse().filter(v => v !== visit);
  const menu: MenuItem[] = [];
  if (im) menu.push({ label: 'Chi tiết ảnh', icon: 'image-outline', onPress: () => router.push({ pathname: '/images/[id]', params: { id: im.id } }) });
  if (visit) menu.push({ label: 'Chi tiết lần khám', icon: 'calendar-outline', onPress: () => router.push({ pathname: '/visits/[visitKey]', params: { patientId: p.id, woundId: w.id, visitKey: visit.key } }) });
  if (list.length > 1 && visit) menu.push({ label: 'So sánh hai ảnh cùng lần khám', icon: 'images-outline', onPress: () => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'anh', lanKham: visit.key } }) });
  if (canCapture) {
    if (rep && !work.blocked) menu.push({ label: 'Chỉnh đánh dấu ảnh đại diện', icon: 'create-outline', onPress: work.mark });
    if (set) menu.push({ label: 'Đổi ảnh đại diện', icon: 'swap-horizontal', testID: 'doi-dai-dien', onPress: () => setSwap(true) });
    if (inOpen && openRec && openRec.id === visit?.key) menu.push({ label: openSet ? 'Chụp lại cả bộ' : 'Chụp lại', icon: 'camera-outline', onPress: capture });
    if (openRec && !inOpen) menu.push({ label: `Chụp ảnh cho ${openRec.code}`, icon: 'camera-outline', onPress: capture });
    if (im && (!work.evaluation || work.capture || work.draft)) menu.push({ label: 'Bắt đầu lần khám mới', icon: 'add', onPress: work.start });
  }
  const enlarge = () => im && router.push({ pathname: '/wound-history/[woundId]/anh/[imageId]', params: { woundId: w.id, imageId: im.id, full: '1', overlay: overlay ? '1' : '0' } });
  const roundBtn = { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <View style={{ gap: 16 }} testID="tab-anh">
      {comparable ? <>
        <Pressable accessibilityRole="button" accessibilityLabel="Chọn lần khám" onPress={() => setChoosingVisit(true)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
          <Ionicons name="calendar-outline" size={22} color={C.primary} />
          <Text style={{ flex: 1, color: C.primary, fontSize: T.titleM, fontWeight: '700' }}>
            {visit === latest ? 'Lần khám gần nhất' : 'Lần khám đang xem'}
          </Text>
          <Ionicons name="chevron-down" size={20} color={C.primary} />
        </Pressable>
        <Sheet visible={choosingVisit} title="Chọn lần khám" onClose={() => setChoosingVisit(false)}>
          {choices.map(({ visit: v, primary, ids }, i) => (
            <View key={v.key}>
              {choices[i - 1]?.visit.date !== v.date && <Text style={{ color: C.text, fontWeight: '700' }}>{recordDay(v.date, today)}</Text>}
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: visit === v }}
                onPress={() => { setChoosingVisit(false); if (visit !== v) select(primary.id); }}
                style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name={visit === v ? 'radio-button-on' : 'radio-button-off'} size={22} color={C.primary} />
                <Text style={{ flex: 1, color: C.text }}>{[v.code, !v.inferred ? recordTime(v.at) : null, ids.size + ' ảnh'].filter(Boolean).join(' · ')}</Text>
              </Pressable>
            </View>
          ))}
        </Sheet>
      </> : <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>Lần khám gần nhất</Text>}
      <Card testID="bo-anh-theo-lan-kham" style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          {visit ? <VisitStamp testID={`bo-${set?.id}-tom-tat`} code={visit.code} when={visitMoment(visit, today)} />
            : <Text style={{ flexGrow: 1, fontWeight: '700', color: C.text }}>Chưa có ảnh lần khám</Text>}
          {im ? <Chip label={set?.needsReconfirm ? 'Cần xác nhận lại' : work.draft ? 'Bản nháp' : work.evaluation ? 'Đã đánh giá' : 'Chưa đánh giá'} tone={set?.needsReconfirm || work.draft ? 'amber' : work.evaluation ? 'green' : 'gray'} /> : null}
          </View>
          {menu.length ? <MoreMenu testID="menu-bo-anh" label="Thao tác với bộ ảnh" title="Bộ ảnh" items={menu} /> : null}
        </View>
        {im ? <>
        <View onLayout={(e) => setPageW(e.nativeEvent.layout.width)} style={{ borderRadius: radius.card, overflow: 'hidden' }}>
          {pageW > 0 ? <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={64} testID="vuot-anh"
            accessibilityLabel={`Ảnh ${idx + 1} trên ${list.length}, vuốt ngang để chuyển ảnh`}
            onScroll={(e) => { const i = Math.round(e.nativeEvent.contentOffset.x / pageW); const t = list[i]; if (t && t.id !== chosen && Math.abs(e.nativeEvent.contentOffset.x - i * pageW) < 1) select(t.id); }}>
            {list.map((x) => <Pressable accessibilityRole="imagebutton" accessibilityLabel="Phóng to ảnh" onPress={enlarge} key={x.id}><OverlayPhoto testID={`anh-lon-${x.id}`} im={x} width={pageW} maxHeight={maxH} overlay={overlay} /></Pressable>)}
          </ScrollView> : null}
          <View style={{ position: 'absolute', bottom: 10, right: 10, gap: 16 }}>
            <Pressable testID="phong-to-anh" accessibilityRole="button" accessibilityLabel={`Phóng to ảnh ${im.id}`} style={roundBtn}
              onPress={enlarge}>
              <Ionicons name="expand-outline" size={22} color={C.text} />
            </Pressable>
            {overlayable ? <Pressable testID="bat-tat-lop-nhan" accessibilityRole="switch" accessibilityState={{ checked: overlay }} aria-checked={overlay}
              accessibilityLabel="Hiện đường viền và vùng mô" onPress={() => setOverlay(!overlay)} style={[roundBtn, overlay ? { backgroundColor: C.primary } : null]}>
              <Ionicons name="layers-outline" size={22} color={overlay ? C.onPrimary : C.text} />
            </Pressable> : null}
          </View>
          {list.length > 1 ? <View style={{ position: 'absolute', left: 10, top: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: C.scrim }}>
            <Text style={[{ color: C.onPrimary, fontSize: T.caption, fontWeight: '700' }, numeric]}>{`${idx + 1}/${list.length}`}</Text>
          </View> : null}
        </View>
        {list.length > 1 ? <ScrollView horizontal testID="dai-anh" contentContainerStyle={{ gap: 8 }}>
          {list.map((x,i) => <Pressable key={x.id} testID={`bo-anh-${x.setSeq ?? i + 1}`} accessibilityRole="imagebutton"
            accessibilityState={{ selected: im.id === x.id }} accessibilityLabel={`Ảnh ${i+1}${x.id === rep?.id ? ', đại diện' : ''}`}
            style={{ width: 68 }} onPress={() => select(x.id)}>
            <SetThumbnail image={x} representative={rep?.id === x.id} selected={im.id === x.id} />
          </Pressable>)}
        </ScrollView> : null}
        <InfoRow label={im.id === rep?.id ? 'Diện tích' : 'Diện tích ảnh đại diện'} value={visit?.areaCm2 != null ? formatAreaDisplay(visit.areaCm2) : missingMeasure(rep ?? im)} />
        </> : null}
        {work.blocked ? <Muted>{work.blocked}</Muted> : null}
        <VisitLink work={work} />
      </Card>
      <PendingAssessment wound={w} canEdit={canEdit} />
      {history.length ? <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Lịch sử lần khám</Text>
          {comparable ? <TextLink label="So sánh" onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'lan-kham' } })} /> : null}
        </View>
        <VisitHistory patient={p} wound={w} visits={history} loose={{ patientSent: [], unassigned: [] }} />
      </Card> : null}
      {[loose.patientSent, loose.unassigned].map((group, k) => group.length ? <Card key={k}>
        <Disclosure title={`${k ? 'Ảnh chưa xác định lần khám' : 'Ảnh bệnh nhân gửi'} (${group.length})`}>
          {group.map(x => <Pressable key={x.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/images/[id]', params: { id: x.id } })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
            <Image source={x.uri ? { uri: x.uri } : DEMO_ASSETS[x.demoAsset ?? 1]} style={{ width: 56, height: 56, borderRadius: radius.s }} />
            <Text style={{ flex: 1, color: C.text }}>{imageSourceLine(x, records)}</Text>
          </Pressable>)}
        </Disclosure>
      </Card> : null)}
      <Sheet visible={swap} title="Đổi ảnh đại diện" onClose={() => setSwap(false)}>
        {set && canCapture ? list.map((x,i) => <Pressable key={x.id} testID={`dat-dai-dien-${x.setSeq ?? i+1}`} accessibilityRole="button"
          disabled={x.id === rep?.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} onPress={() => {
            setSwap(false);
            confirmDanger('Đổi ảnh đại diện?', 'Số đo và nhãn cũ được giữ trong lịch sử. Cần kiểm tra lại số đo và phiếu trên ảnh mới.', async () => {
              try { await changeRepresentative(set.id, x.id); select(x.id); success('Đã đổi ảnh đại diện'); }
              catch (e) { notify('Chưa đổi được ảnh', e instanceof Error ? e.message : 'Vui lòng thử lại.'); }
            }, 'Đổi ảnh đại diện', 'Giữ nguyên');
          }}>
          <View style={{ width: 72 }}><SetThumbnail image={x} representative={rep?.id === x.id} /></View>
          <Text style={{ color: C.text }}>{x.id === rep?.id ? 'Ảnh đại diện hiện tại' : `Dùng ảnh ${x.setSeq ?? i+1}`}</Text>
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
    const visit = data.visits?.find(v => v.id === s.visitId);
    const measure = reconfirmReasons(data, s).includes('measure');
    return <Card key={s.id} testID={`pending-${s.id}`} style={{ gap: 8 }}>
      <Text style={{ color: C.text, fontWeight: '600' }}>{`${visit?.code ?? s.visitId} · Đã đổi ảnh đại diện`}</Text>
      {canEdit && wound.status !== 'closed' ? measure
        ? <TextLink label="Đo lại ảnh đại diện" onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: wound.id, anh: s.representativeImageId } })} />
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
  const records = data.visits ?? [];
  const form = (
    <>
      <Text style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>{past ? 'Phiếu đang xem' : 'Phiếu gần nhất'}</Text>
      <Card testID="phieu-gan-nhat" style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          {visit ? <VisitStamp code={visit.code} when={visitMoment(visit, today)} /> : <Text>Chưa có lần khám</Text>}
          <Chip label={work.set?.needsReconfirm ? 'Cần xác nhận lại' : draft ? 'Bản nháp' : evaluation ? 'Đã lưu' : 'Chưa đánh giá'} tone={work.set?.needsReconfirm || draft ? 'amber' : evaluation ? 'green' : 'gray'} />
        </View>
        {draft ? <Muted>{phase == null ? 'Phiếu đang nhập' : !pages[phase] ? 'Xem lại đánh giá' : `Bước ${phase + 1}/${pages.length} · ${pages[phase].title}`}</Muted>
          : evaluation ? <>
            <Text style={{ color: C.text }}>{progress(evaluation)}</Text>
            {evaluation.nextReview ? <InfoRow label="Tái đánh giá" value={fmtDate(evaluation.nextReview)} /> : null}
          </> : null}
        <VisitLink work={work} />
      </Card>
    </>
  );
  return (
    <View style={{ gap: 12 }} testID="tab-danh-gia">
      {past && form}
      {/* 15/12/2026: biểu đồ diễn biến diện tích ở trên cùng; ba ô số liệu (hiện tại, so với lần trước, so với lần đầu) thay đoạn chữ nhỏ.
          Chỉ dùng diện tích đã xác nhận; thiếu số đo ghi "—"; mũi tên chỉ chiều thay đổi, màu trung tính (không kết luận hồi phục). */}
      <Card testID="dien-bien-dien-tich">
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Diễn biến diện tích (cm²)</Text>
        <VisitAreaChart visits={visits} patientId={p.id} />
        <View testID="tom-tat-dien-tich" style={{ gap: 10 }}>
          <View testID="chi-so-hien-tai">
            {past && stats.current ? <Muted>Lần đo gần nhất</Muted> : null}
            <Text style={[{ fontSize: T.titleL, fontWeight: '700', color: C.text },numeric]}>{stats.current ? formatAreaDisplay(stats.current.areaCm2!) : 'Chưa có số đo'}</Text>
            {stats.current ? <Muted>{[stats.current.code, visitMoment(stats.current, today)].filter(Boolean).join(' · ')}</Muted> : null}
          </View>
          {stats.previous && <View style={{ flexDirection: 'row', gap: 8 }}>
            <Metric testID="chi-so-lan-truoc" label="So với lần đo trước" change={stats.previous} />
            {stats.first && visits.filter(v => v.areaCm2 != null && v.areaCm2 > 0).length > 2 &&
              <Metric testID="chi-so-lan-dau" label="So với lần đo đầu" change={stats.first} />}
          </View>}
          {/* 15/12/2026: lần khám mới nhất chưa có số đo thì ghi rõ, để số đo cũ không bị hiểu là của lần khám hiện tại. */}
          {stats.unmeasuredLatest ? <View testID="kham-moi-chua-do" style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
            <Ionicons name="information-circle-outline" size={18} color={C.amber} />
            <Text style={[{ flex: 1, color: C.textBody, fontSize: T.small }, numeric]}>{`Lần khám ${stats.unmeasuredLatest.code ?? ''} ngày ${fmtDate(stats.unmeasuredLatest.date)} chưa có số đo.${stats.current ? ` Số liệu trên là lần đo ngày ${fmtDate(stats.current.date)}.` : ''}`.replace('Lần khám  ngày', 'Lần khám ngày')}</Text>
          </View> : null}
        </View>
      </Card>
      <PendingAssessment wound={w} canEdit={canEdit} />
      {!past && form}
      {list.length || drafts.length ? <Card testID="danh-sach-phieu" style={{ gap: 0 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM, paddingBottom: 4 }}>Lịch sử đánh giá</Text>
        {drafts.map((draft) => <Pressable key={draft.id} testID="dong-phieu-nhap" accessibilityRole="button" onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draft.id } })}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, opacity: pressed ? 0.7 : 1 })}>
          <Ionicons name="document-outline" size={20} color={C.amber} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{`Lưu ${recordMoment(draft.updatedAt, today)}${draft.visitId ? ` · ${records.find((v) => v.id === draft.visitId)?.code ?? ''}` : ''}${draft.imageId ? ` · ${draft.imageId}` : ''}`}</Text>
            <View style={{ flexDirection: 'row' }}>{isHistoricalSource(data, draft) ? <Chip label="Ảnh cũ · Chỉ xem" tone="gray" /> : <Chip label="Nháp · chạm để tiếp tục" tone="amber" />}</View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
        </Pressable>)}
        {list.map((e, i) => {
          const set = setOf(data, e.criteria?.captureSetId);
          const status = set?.status === 'replaced' ? 'Bộ ảnh đã thay' : set?.needsReconfirm ? 'Cần xác nhận lại' : 'Đã hoàn tất';
          const t = totalOf(e);
          const v = e.visitId ? records.find((x) => x.id === e.visitId && x.patientId === p.id) : undefined;
          const when = v ? recordMoment(v.startedAt, today) : recordMoment(e.evaluatedAt || e.date, today);
          const { shown, more } = tagsShown(clinicalTags(e));
          return (
            <Pressable key={e.id} testID={`dong-danh-gia-${e.id}`} accessibilityRole="button" onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })}
              accessibilityLabel={`${when}${v ? `, ${v.code}` : ''}, ${scaleName(e, data)}${t !== null ? `, ${t} điểm` : ''}, ${status}. Mở phiếu`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingVertical: 8, borderTopWidth: i || drafts.length ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name="document-text-outline" size={20} color={C.primary} />
              <View style={{ flex: 1, gap: 4 }}>
                <VisitStamp code={v?.code} when={when} />
                <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{e.criteria ? `${progress(e)} · ${status}` : `${scaleName(e, data)}${t !== null ? ` · ${t}/${PWAT_MAX} điểm` : scaleOf(e) === 'pwat' ? ' · chưa đủ tiêu chí' : ''} · ${status}`}</Text>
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
