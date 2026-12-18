/**
 * 09/12/2026: ba tab của hồ sơ vết phía bác sĩ, thứ tự cố định Ảnh → Đánh giá → Phác đồ (DoctorWound).
 * - Ảnh: ảnh lớn vuốt được, dòng nguồn và thời gian, dải ảnh mới nhất trước; mọi thứ đổi theo mã ảnh đang xem (ảnh, thời gian, nguồn,
 *   viền chọn, vùng mô). Ảnh mặc định là ảnh bìa (woundImages.coverImage); vuốt chỉ đổi ảnh đang xem, không đổi ảnh bìa.
 *   "Chụp ảnh" (không có lượt mở: "Chụp ảnh lần khám mới"): mỗi vết một bộ ảnh trong một lượt khám; lượt đang mở đã có ảnh của vết thì là "Chụp lại" (có xác nhận, hủy giữ ảnh cũ).
 *   Trạng thái nhãn của ảnh đang xem, bật tắt lớp viền và vùng mô, "Gán nhãn" / "Chỉnh sửa nhãn" mở luồng gán nhãn dùng chung.
 * - Đánh giá: biểu đồ diện tích theo lượt khám (thiếu số đo không vẽ thành 0), "Thêm đánh giá mới", danh sách phiếu mới nhất trước.
 *   Vùng mô thuộc ảnh, điểm thuộc phiếu; nối nhau qua mã ảnh, vết, lượt khám.
 * - Phác đồ: "Thêm phác đồ mới" (điền sẵn bệnh nhân, vết), phác đồ đang áp dụng, lịch và buổi điều trị của vết, liền thương.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { ClosureActions } from '@/components/ClosureActions';
import { hasOverlay, OverlayPhoto } from '@/components/OverlayPhoto';
import { PlanSummary } from '@/components/PlanCard';
import { ProtocolTab } from '@/components/ProtocolTab';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Muted, TextLink } from '@/components/ui';
import { WoundSetsCard } from '@/components/WoundSets';
import { useWoundVisits, VisitAreaChart, VisitHistory } from '@/components/WoundVisits';
import { visitWoundImage } from '@/lib/captureRecord';
import { reconfirmReasons, setOf, woundSets } from '@/lib/captureSet';
import { localDay } from '@/lib/course';
import { confirm } from '@/lib/dialog';
import { draftsOf } from '@/lib/evaluationDraft';
import { clinicalTags, evaluationDateTime, evaluationsOf, scaleName, scaleOf, tagsShown, totalOf } from '@/lib/evaluationView';
import { fmtDate, fmtShortAt } from '@/lib/format';
import { LABEL_STATE, labelState } from '@/lib/imageLabel';
import { isOpenStatus, protocolsOfWound } from '@/lib/planLifecycle';
import { PWAT_MAX } from '@/lib/pwat';
import { DEMO_ASSETS } from '@/lib/seed';
import { useLookups, useStore } from '@/lib/store';
import { TISSUE_STATE, tissueState, tissueSummary } from '@/lib/tissueRegions';
import type { Patient, Wound } from '@/lib/types';
import { areaStats, areaTrend, openVisit, visitTime, type CompareLine } from '@/lib/visits';
import { formatAreaDisplay } from '@/lib/naming';
import { coverImage, imageSourceLine, woundImagesNewest } from '@/lib/woundImages';
import { C, numeric, radius, T } from '@/theme';

export function WoundPhotosTab({ patient: p, wound: w, canEdit, initialImage }: { patient: Patient; wound: Wound; canEdit: boolean; initialImage?: string }) {
  const { data } = useStore();
  const { imagesOf } = useLookups();
  const records = data.visits ?? [];
  const all = imagesOf(w.id);
  const list = woundImagesNewest(all, w.id, records);
  const cover = coverImage(all, w.id, records);
  const [selId, setSelId] = useState<string | undefined>(() => (initialImage && list.some((i) => i.id === initialImage) ? initialImage : cover?.id));
  const [overlay, setOverlay] = useState(true);
  const [pageW, setPageW] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const idx = Math.max(0, list.findIndex((i) => i.id === selId));
  const im = list[idx];
  // Ảnh mới lưu, hoặc mở bằng đường dẫn tới một ảnh: chọn ảnh đó.
  const [lastInit, setLastInit] = useState(initialImage);
  if (initialImage !== lastInit) { setLastInit(initialImage); if (initialImage && list.some((i) => i.id === initialImage)) setSelId(initialImage); }
  // Giữ mã ảnh đang xem trên đường dẫn: quay lại từ luồng gán nhãn vẫn đúng ảnh đó.
  const select = (id: string) => { setSelId(id); router.setParams({ anh: id }); };
  useEffect(() => { if (pageW) scroll.current?.scrollTo({ x: idx * pageW, animated: false }); }, [idx, pageW]);

  const today = localDay();
  const openRec = openVisit(records, p.id, today);
  const inOpen = openRec ? visitWoundImage(data.images, w.id, openRec.id) : undefined;
  const openSet = setOf(data, inOpen?.captureSetId);
  const capture = () => {
    if (inOpen && openRec) {
      if (openSet) {
        confirm(`Chụp lại toàn bộ ảnh của ${openRec.code}?`,
          `Khi lưu, bộ mới sẽ thay cả ${openSet.imageIds.length} ảnh của vết ${w.code}. Bộ cũ và nhãn được giữ trong lịch sử. Hủy để giữ bộ đang dùng.`,
          () => router.push({ pathname: '/guided-capture', params: { woundId: w.id, visitId: openRec.id, thay: inOpen.id, tu: 'ho-so' } }), 'Chụp lại cả bộ', 'Hủy');
        return;
      }
      confirm(`Chụp lại ảnh ${w.code} trong ${openRec.code}?`, `Lần khám ${openRec.code} đã có ảnh ${inOpen.id}. Ảnh mới sẽ thay ảnh này khi lưu; ảnh cũ chuyển Không sử dụng, không bị xóa. Hủy giữa chừng thì ảnh và nhãn cũ giữ nguyên.`,
        () => router.push({ pathname: '/guided-capture', params: { woundId: w.id, visitId: openRec.id, thay: inOpen.id, tu: 'ho-so' } }), 'Chụp lại', 'Không');
      return;
    }
    router.push({ pathname: '/guided-capture', params: { woundId: w.id, tu: 'ho-so', ...(openRec ? { visitId: openRec.id } : { lanKham: 'moi' }) } });
  };
  const canCapture = canEdit && w.status !== 'closed';
  const visitOf = im?.visitId ? records.find((v) => v.id === im.visitId) : undefined;
  const lState = im ? labelState(im) : 'unlabeled';
  const tState = im ? tissueState(im.tissue) : 'none';
  const hasMarks = !!im && (!!im.label?.outline || !!im.tissue?.regions.length || !!im.frameFit);
  // 16/12/2026: ảnh hỗ trợ của bộ ảnh không gán nhãn (chỉ ảnh đại diện được đo, gán nhãn).
  const supporting = im?.setRole === 'supporting';
  const editable = canEdit && !!im && im.status !== 'excluded' && !supporting;
  const { visits } = useWoundVisits(w);
  const comparable = visits.filter((v) => v.imageIds.length > 0).length >= 2;
  const winH = useWindowDimensions().height;

  // 15/12/2026 (theo màn mẫu ở giữa): ảnh chính chiếm khoảng 48% chiều cao màn (giữ tỉ lệ gốc), nút phóng to và bật tắt lớp nhãn đặt trên ảnh;
  // dưới ảnh là ngày và nguồn ảnh, dải ảnh thu nhỏ (ảnh đang xem viền màu chính), "So sánh ảnh"; cuối là "Chỉnh sửa nhãn"/"Gán nhãn" và
  // "Chụp ảnh"/"Chụp lại". Mã ảnh và thông tin kỹ thuật ở "Chi tiết ảnh". Logic lần khám đang mở, chụp lại, thay ảnh, xác nhận giữ nguyên.
  const maxH = Math.max(240, Math.round(winH * 0.48));
  const overlayable = !!im && hasOverlay(im);
  const prevOf = im ? list[idx + 1] : undefined;
  const compareParams = im ? { woundId: w.id, ...(prevOf ? { truoc: prevOf.id, sau: im.id } : {}) } : { woundId: w.id };
  const roundBtn = { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <View style={{ gap: 16 }} testID="tab-anh">
      {!im ? <Card><Muted>Chưa có ảnh của vết này.</Muted></Card> : <>
        <View onLayout={(e) => setPageW(e.nativeEvent.layout.width)} style={{ borderRadius: radius.card, overflow: 'hidden' }}>
          {pageW > 0 ? <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={64} testID="vuot-anh"
            accessibilityLabel={`Ảnh ${idx + 1} trên ${list.length}, vuốt ngang để chuyển ảnh`}
            onScroll={(e) => { const i = Math.round(e.nativeEvent.contentOffset.x / pageW); const t = list[i]; if (t && t.id !== selId) select(t.id); }}>
            {list.map((x) => <OverlayPhoto key={x.id} testID={`anh-lon-${x.id}`} im={x} width={pageW} maxHeight={maxH} overlay={overlay} />)}
          </ScrollView> : null}
          <View style={{ position: 'absolute', top: 10, right: 10, gap: 8 }}>
            <Pressable testID="phong-to-anh" accessibilityRole="button" accessibilityLabel={`Phóng to ảnh ${im.id}`} style={roundBtn}
              onPress={() => router.push({ pathname: '/wound-history/[woundId]/anh/[imageId]', params: { woundId: w.id, imageId: im.id } })}>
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
        <View testID="dong-nguon-anh" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="calendar-outline" size={18} color={C.textSoft} />
          <Text testID="nguon-anh-dang-xem" style={[{ flex: 1, color: C.text, fontWeight: '600' }, numeric]}>{imageSourceLine(im, records)}</Text>
        </View>
        <View testID="nhan-anh-dang-xem" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {!supporting ? <>
            <View testID="trang-thai-nhan-anh"><Chip label={LABEL_STATE[lState].label} tone={LABEL_STATE[lState].tone} icon="pricetag-outline" /></View>
            <View testID="trang-thai-vung-mo-anh"><Chip label={TISSUE_STATE[tState].label} tone={TISSUE_STATE[tState].tone} icon="color-palette-outline" /></View>
          </> : null}
          {cover?.id === im.id && list.length > 1 ? <Chip label="Ảnh bìa" tone="gray" /> : null}
          {im.status === 'excluded' ? <Chip label="Không sử dụng" tone="gray" /> : null}
          {im.setRole ? <View testID="vai-tro-anh"><Chip label={supporting ? 'Ảnh hỗ trợ · không gán nhãn' : 'Ảnh đại diện'} tone={supporting ? 'gray' : 'blue'} icon={supporting ? 'images-outline' : 'star-outline'} /></View> : null}
        </View>
        {im.tissue?.regions.length ? <Text testID="tom-tat-vung-mo" style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${tissueSummary(im.tissue.regions)} · phiên bản ${im.tissue.version}`}</Text> : null}
        {list.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="dai-anh" contentContainerStyle={{ gap: 10, paddingVertical: 2 }}>
          {list.map((x) => {
            const on = x.id === im.id;
            return <Pressable key={x.id} testID={`thumb-${x.id}`} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${imageSourceLine(x, records)}${on ? ', đang xem' : ''}`}
              onPress={() => select(x.id)} style={{ borderRadius: 12, borderWidth: 3, borderColor: on ? C.primary : 'transparent' }}>
              <Image source={x.uri ? { uri: x.uri } : DEMO_ASSETS[x.demoAsset ?? 1]} style={{ width: 92, height: 72, borderRadius: 9, backgroundColor: C.photoPlaceholder }} contentFit="cover" />
            </Pressable>;
          })}
        </ScrollView> : null}
        {all.length >= 2 ? <Pressable testID="so-sanh-anh" accessibilityRole="button" accessibilityLabel="So sánh ảnh: chọn hai ảnh của vết này"
          onPress={() => router.push({ pathname: '/compare/[woundId]', params: compareParams })}
          style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, backgroundColor: pressed ? C.primarySoft : 'transparent' })}>
          <Ionicons name="images-outline" size={20} color={C.primary} />
          <Text style={{ color: C.primary, fontWeight: '700' }}>So sánh ảnh</Text>
        </Pressable> : null}
        <View testID="lien-ket-anh" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
          <TextLink label="Chi tiết ảnh" onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })} />
          {visitOf ? <TextLink label={`Xem lần khám ${visitOf.code}`} onPress={() => router.push({ pathname: '/visits/[visitKey]', params: { visitKey: visitOf.id, patientId: p.id, woundId: w.id } })} /> : null}
          {comparable ? <TextLink label="So sánh hai lần khám" onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'lan-kham' } })} /> : null}
        </View>
        {editable ? <Button label={hasMarks ? 'Chỉnh sửa nhãn' : 'Gán nhãn'} icon="create-outline" variant="secondary"
          onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: im.id } })} /> : null}
      </>}
      {canCapture ? <View testID="nut-chup-anh" style={{ gap: 4 }}>
        <Button label={openSet ? `Chụp lại cả bộ · ${openRec!.code}` : inOpen ? `Chụp lại · ${openRec!.code}` : openRec ? 'Chụp ảnh' : 'Chụp ảnh lần khám mới'} icon={inOpen ? 'camera-reverse-outline' : 'camera-outline'} onPress={capture} />
        {openRec ? <Muted>{openSet ? `Thay toàn bộ ${openSet.imageIds.length} ảnh khi lưu bộ mới.` : inOpen ? `${openRec.code} (${visitTime(openRec.startedAt)}): thay ảnh ${inOpen.id}.` : `Ảnh vào ${openRec.code} · ${visitTime(openRec.startedAt)} đang mở.`}</Muted> : null}
        {openRec ? <TextLink label="Bắt đầu lần khám mới" onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, lanKham: 'moi', tu: 'ho-so' } })} /> : null}
      </View> : null}
      <WoundSetsCard wound={w} canEdit={canEdit} onOpenImage={select} />
      {/* Lịch sử lần khám (PR 86) giữ ở tab Ảnh; ảnh bệnh nhân gửi nay nằm ngay trong dải ảnh nên bỏ thẻ "Ảnh ngoài lần khám". */}
      {visits.length ? <Card testID="the-lich-su-lan-kham">
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Lịch sử lần khám</Text>
        <VisitHistory patient={p} wound={w} visits={visits} loose={{ patientSent: [], unassigned: [] }} />
      </Card> : null}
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
      <Chip tone="amber" label={`${visit?.code ?? s.visitId} · Cần xác nhận lại`} />
      {canEdit && wound.status !== 'closed' ? measure
        ? <Button label="Đo lại ảnh đại diện" icon="create-outline" onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: wound.id, anh: s.representativeImageId } })} />
        : <Button label="Xác nhận lại đánh giá" icon="create-outline" onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: wound.id, imageId: s.representativeImageId, visitId: s.visitId, sua: s.assessmentId } })} />
        : null}
    </Card>;
  })}</View>;
}

export function WoundAssessTab({ patient: p, wound: w, canEdit }: { patient: Patient; wound: Wound; canEdit: boolean }) {
  const { data, me } = useStore();
  const { visits } = useWoundVisits(w);
  const trend = areaTrend(visits);
  const stats = areaStats(visits);
  const list = evaluationsOf(data, w.id);
  const drafts = canEdit ? draftsOf(data, w.id, me?.id) : [];
  const records = data.visits ?? [];
  const canAdd = canEdit && w.status !== 'closed';
  const pwat = list.some((e) => scaleOf(e) === 'pwat');
  return (
    <View style={{ gap: 12 }} testID="tab-danh-gia">
      {/* 15/12/2026: biểu đồ diễn biến diện tích ở trên cùng; ba ô số liệu (hiện tại, so với lần trước, so với lần đầu) thay đoạn chữ nhỏ.
          Chỉ dùng diện tích đã xác nhận; thiếu số đo ghi "—"; mũi tên chỉ chiều thay đổi, màu trung tính (không kết luận hồi phục). */}
      <Card testID="dien-bien-dien-tich">
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Diễn biến diện tích (cm²)</Text>
        <VisitAreaChart visits={visits} patientId={p.id} />
        <View testID="tom-tat-dien-tich" style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Metric testID="chi-so-hien-tai" label="Lần đo gần nhất" value={stats.current ? formatAreaDisplay(stats.current.areaCm2!) : '—'} sub={stats.current ? `${fmtDate(stats.current.date)}${stats.current.code ? ` · ${stats.current.code}` : ''}` : 'Chưa có số đo'} />
            <Metric testID="chi-so-lan-truoc" label="So với lần đo trước" change={stats.previous} />
            <Metric testID="chi-so-lan-dau" label="So với lần đo đầu" change={stats.first} />
          </View>
          {/* 15/12/2026: lần khám mới nhất chưa có số đo thì ghi rõ, để số đo cũ không bị hiểu là của lần khám hiện tại. */}
          {stats.unmeasuredLatest ? <View testID="kham-moi-chua-do" style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
            <Ionicons name="information-circle-outline" size={18} color={C.amber} />
            <Text style={[{ flex: 1, color: C.textBody, fontSize: T.small }, numeric]}>{`Lần khám ${stats.unmeasuredLatest.code ?? ''} ngày ${fmtDate(stats.unmeasuredLatest.date)} chưa có số đo.${stats.current ? ` Số liệu trên là lần đo ngày ${fmtDate(stats.current.date)}.` : ''}`.replace('Lần khám  ngày', 'Lần khám ngày')}</Text>
          </View> : null}
          {trend.count > 0 ? <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{trend.headline}</Text> : null}
        </View>
      </Card>
      <PendingAssessment wound={w} canEdit={canEdit} />
      {canAdd && !woundSets(data, w.id).some(s => s.needsReconfirm) ? <Button label="Đánh giá mới" icon="add" onPress={() => router.push({ pathname: '/new-evaluation/[woundId]', params: { woundId: w.id } })} /> : null}

      <Card testID="danh-sach-phieu" style={{ gap: 0 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM, paddingBottom: 4 }}>{`Phiếu đánh giá (${list.length + drafts.length})`}</Text>
        {drafts.map((draft) => <Pressable key={draft.id} testID="dong-phieu-nhap" accessibilityRole="button" onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draft.id } })}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, opacity: pressed ? 0.7 : 1 })}>
          <Ionicons name="document-outline" size={20} color={C.amber} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`Lưu ${fmtShortAt(draft.updatedAt)}${draft.visitId ? ` · ${records.find((v) => v.id === draft.visitId)?.code ?? ''}` : ''}${draft.imageId ? ` · ${draft.imageId}` : ''}`}</Text>
            <View style={{ flexDirection: 'row' }}><Chip label="Nháp · chạm để tiếp tục" tone="amber" /></View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
        </Pressable>)}
        {list.map((e, i) => {
          const set = setOf(data, e.criteria?.captureSetId);
          const status = set?.status === 'replaced' ? 'Bộ ảnh đã thay' : set?.needsReconfirm ? 'Cần xác nhận lại' : 'Đã hoàn tất';
          const t = totalOf(e);
          const v = e.visitId ? records.find((x) => x.id === e.visitId) : undefined;
          const { shown, more } = tagsShown(clinicalTags(e));
          return (
            <Pressable key={e.id} testID={`dong-danh-gia-${e.id}`} accessibilityRole="button" onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })}
              accessibilityLabel={`${evaluationDateTime(data, e)}${v ? `, ${v.code}` : ''}, ${scaleName(e)}${t !== null ? `, ${t} điểm` : ''}, ${status}. Mở phiếu`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingVertical: 8, borderTopWidth: i || drafts.length ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name="document-text-outline" size={20} color={C.primary} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`${evaluationDateTime(data, e)}${v ? ` · ${v.code}` : ''}`}</Text>
                <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${scaleName(e)}${t !== null ? ` · ${t}/${PWAT_MAX} điểm` : scaleOf(e) === 'pwat' ? ' · chưa đủ tiêu chí' : ''} · ${status}`}</Text>
                {shown.length ? <View testID={`nhan-phieu-${e.id}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {shown.map((x) => <Chip key={x} label={x} tone="gray" />)}
                  {more ? <Chip label={`+${more}`} tone="gray" /> : null}
                </View> : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
            </Pressable>
          );
        })}
        {!list.length && !drafts.length ? <Muted>Chưa có phiếu đánh giá.</Muted> : null}
      </Card>
      {pwat ? <TextLink label="Xem diễn biến điểm revPWAT" onPress={() => router.push({ pathname: '/wound-assessments/[woundId]', params: { woundId: w.id } })} /> : null}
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
      {canEdit && w.status !== 'closed' ? <Button label="Thêm phác đồ mới" icon="add" variant={open ? 'secondary' : 'primary'} onPress={newPlan} /> : null}
      <PlanSummary patient={p} wound={w} />
      <Card testID="the-phac-do-buoi">
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Lịch và buổi điều trị</Text>
        <ProtocolTab patient={p} wound={w} canEdit={canEdit} />
      </Card>
      {canEdit ? <Card style={{ gap: 8 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>Liền thương và kết thúc theo dõi</Text>
        <ClosureActions woundId={w.id} status={w.status} check1={w.closureCheck1} followUpFrom={w.followUpFrom} today={localDay()} hasPlan={!!open} onNewCourse={newPlan} compact
          onEndTracking={onEndTracking} onReopen={onReopen} />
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
