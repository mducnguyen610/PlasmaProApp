/**
 * 09/12/2026: ba tab của hồ sơ vết phía bác sĩ, thứ tự cố định Ảnh → Đánh giá → Phác đồ (DoctorWound).
 * - Ảnh: ảnh lớn vuốt được, dòng nguồn và thời gian, dải ảnh mới nhất trước; mọi thứ đổi theo mã ảnh đang xem (ảnh, thời gian, nguồn,
 *   viền chọn, vùng mô). Ảnh mặc định là ảnh bìa (woundImages.coverImage); vuốt chỉ đổi ảnh đang xem, không đổi ảnh bìa.
 *   "Chụp ảnh" (không có lượt mở: "Chụp ảnh lần khám mới"): mỗi vết một ảnh mới trong một lượt khám; lượt đang mở đã có ảnh của vết thì là "Chụp lại" (có xác nhận, hủy giữ ảnh cũ).
 *   Trạng thái nhãn của ảnh đang xem, bật tắt lớp viền và vùng mô, "Gán nhãn" / "Chỉnh sửa nhãn" mở luồng gán nhãn dùng chung.
 * - Đánh giá: biểu đồ diện tích theo lượt khám (thiếu số đo không vẽ thành 0), "Thêm đánh giá mới", danh sách phiếu mới nhất trước.
 *   Vùng mô thuộc ảnh, điểm thuộc phiếu; nối nhau qua mã ảnh, vết, lượt khám.
 * - Phác đồ: "Thêm phác đồ mới" (điền sẵn bệnh nhân, vết), phác đồ đang áp dụng, lịch và buổi điều trị của vết, liền thương.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { ClosureActions } from '@/components/ClosureActions';
import { PlanSummary } from '@/components/PlanCard';
import { ProtocolTab } from '@/components/ProtocolTab';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Muted, SwitchRow, TextLink } from '@/components/ui';
import { useWoundVisits, VisitAreaChart, VisitHistory } from '@/components/WoundVisits';
import { visitWoundImage } from '@/lib/captureRecord';
import { localDay } from '@/lib/course';
import { confirm } from '@/lib/dialog';
import { draftsOf } from '@/lib/evaluationDraft';
import { clinicalTags, evaluationDateTime, evaluationsOf, scaleName, scaleOf, tagsShown, totalOf } from '@/lib/evaluationView';
import { fmtShortAt } from '@/lib/format';
import { LABEL_STATE, labelState, type Point } from '@/lib/imageLabel';
import { isOpenStatus, protocolsOfWound } from '@/lib/planLifecycle';
import { PWAT_MAX } from '@/lib/pwat';
import { DEMO_ASSETS } from '@/lib/seed';
import { useLookups, useStore } from '@/lib/store';
import { TISSUE_COLOR, TISSUE_STATE, tissueState, tissueSummary } from '@/lib/tissueRegions';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import { areaTrend, openVisit, visitTime } from '@/lib/visits';
import { coverImage, imageSourceLine, woundImagesNewest } from '@/lib/woundImages';
import { C, numeric, radius, T } from '@/theme';

const pts = (arr: readonly (readonly [number, number])[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

/** Một trang ảnh lớn: giữ đúng tỉ lệ ảnh gốc nên lớp viền và vùng mô (tọa độ 0..1) khớp ảnh. */
function PhotoPage({ im, width, overlay }: { im: WoundImage; width: number; overlay: boolean }) {
  const [ratio, setRatio] = useState(im.capture?.width && im.capture?.height ? im.capture.width / im.capture.height : 4 / 3);
  const source = im.uri ? { uri: im.uri } : DEMO_ASSETS[im.demoAsset ?? 1];
  const h = Math.min(width / ratio, 420);
  const w = h * ratio;
  const outline = im.label?.outline && im.label.outline.length >= 3 ? im.label.outline : null;
  const regions = im.tissue?.regions ?? [];
  return (
    <View style={{ width, height: h, alignItems: 'center', justifyContent: 'center', backgroundColor: C.text }}>
      <View testID={`anh-lon-${im.id}`} style={{ width: w, height: h }}>
        <Image source={source} style={{ width: w, height: h }} contentFit="fill" accessibilityLabel={`Ảnh ${im.id}`}
          onLoad={(e) => { if (!im.capture?.width && e.source.width && e.source.height) setRatio(e.source.width / e.source.height); }} />
        {overlay && (outline || regions.length) ? <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} viewBox="0 0 1 1" preserveAspectRatio="none">
          {regions.map((r) => <Polygon key={r.id} points={pts(r.polygon)} fill={TISSUE_COLOR[r.tissue] + '59'} stroke={TISSUE_COLOR[r.tissue]} strokeWidth={0.004} />)}
          {outline ? <Polygon points={pts(outline as Point[])} fill="none" stroke="#FFFFFF" strokeWidth={0.005} strokeDasharray="0.014,0.01" /> : null}
        </Svg> : null}
      </View>
    </View>
  );
}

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
  const capture = () => {
    if (inOpen && openRec) {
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
  const editable = canEdit && !!im && im.status !== 'excluded';
  const { visits } = useWoundVisits(w);
  const comparable = visits.filter((v) => v.imageIds.length > 0).length >= 2;

  return (
    <View style={{ gap: 12 }} testID="tab-anh">
      {canCapture ? <View testID="nut-chup-anh" style={{ gap: 4 }}>
        <Button label={inOpen ? `Chụp lại · ${openRec!.code}` : openRec ? 'Chụp ảnh' : 'Chụp ảnh lần khám mới'} icon={inOpen ? 'camera-reverse-outline' : 'camera-outline'} onPress={capture} />
        {openRec ? <Muted>{inOpen ? `${openRec.code} (${visitTime(openRec.startedAt)}): thay ảnh ${inOpen.id}.` : `Ảnh vào ${openRec.code} · ${visitTime(openRec.startedAt)} đang mở.`}</Muted> : null}
        {openRec ? <TextLink label="Bắt đầu lần khám mới" onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, lanKham: 'moi', tu: 'ho-so' } })} /> : null}
      </View> : null}

      {!im ? <Card><Muted>Chưa có ảnh của vết này.</Muted></Card> : <>
        <View onLayout={(e) => setPageW(e.nativeEvent.layout.width)} style={{ borderRadius: radius.card, overflow: 'hidden' }}>
          {pageW > 0 ? <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={64} testID="vuot-anh"
            onScroll={(e) => { const i = Math.round(e.nativeEvent.contentOffset.x / pageW); const t = list[i]; if (t && t.id !== selId) select(t.id); }}>
            {list.map((x) => <PhotoPage key={x.id} im={x} width={pageW} overlay={overlay} />)}
          </ScrollView> : null}
        </View>
        <View testID="dong-nguon-anh" style={{ gap: 2 }}>
          <Text testID="nguon-anh-dang-xem" style={[{ color: C.text, fontWeight: '700' }, numeric]}>{imageSourceLine(im, records)}</Text>
          <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${im.id}${list.length > 1 ? ` · ảnh ${idx + 1}/${list.length}` : ''}${cover?.id === im.id ? ' · ảnh bìa' : ''}`}</Text>
        </View>
        {list.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="dai-anh" contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
          {list.map((x) => {
            const on = x.id === im.id;
            return <Pressable key={x.id} testID={`thumb-${x.id}`} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${imageSourceLine(x, records)}${on ? ', đang xem' : ''}`}
              onPress={() => select(x.id)} style={{ borderRadius: 10, borderWidth: 3, borderColor: on ? C.primary : 'transparent' }}>
              <Image source={x.uri ? { uri: x.uri } : DEMO_ASSETS[x.demoAsset ?? 1]} style={{ width: 64, height: 64, borderRadius: 7, backgroundColor: C.photoPlaceholder }} contentFit="cover" />
            </Pressable>;
          })}
        </ScrollView> : null}

        <Card testID="nhan-anh-dang-xem" style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <View testID="trang-thai-nhan-anh"><Chip label={LABEL_STATE[lState].label} tone={LABEL_STATE[lState].tone} icon="pricetag-outline" /></View>
            <View testID="trang-thai-vung-mo-anh"><Chip label={TISSUE_STATE[tState].label} tone={TISSUE_STATE[tState].tone} icon="color-palette-outline" /></View>
          </View>
          {im.tissue?.regions.length ? <Text testID="tom-tat-vung-mo" style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${tissueSummary(im.tissue.regions)} · phiên bản ${im.tissue.version}`}</Text> : null}
          {im.label?.outline || im.tissue?.regions.length ? <SwitchRow label="Hiện đường viền và vùng mô" value={overlay} onChange={setOverlay} /> : null}
          {editable ? <Button label={hasMarks ? 'Chỉnh sửa nhãn' : 'Gán nhãn'} icon="create-outline" variant="secondary"
            onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: im.id } })} /> : null}
          {im.status === 'excluded' ? <Muted>Ảnh đã đánh dấu Không sử dụng.</Muted> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
            <TextLink label="Chi tiết ảnh" onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })} />
            {visitOf ? <TextLink label={`Xem lần khám ${visitOf.code}`} onPress={() => router.push({ pathname: '/visits/[visitKey]', params: { visitKey: visitOf.id, patientId: p.id, woundId: w.id } })} /> : null}
            {comparable ? <TextLink label="So sánh hai lần khám" onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'lan-kham' } })} /> : null}
          </View>
        </Card>
      </>}
      {/* Lịch sử lần khám (PR 86) giữ ở tab Ảnh; ảnh bệnh nhân gửi nay nằm ngay trong dải ảnh nên bỏ thẻ "Ảnh ngoài lần khám". */}
      {visits.length ? <Card testID="the-lich-su-lan-kham">
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Lịch sử lần khám</Text>
        <VisitHistory patient={p} wound={w} visits={visits} loose={{ patientSent: [], unassigned: [] }} />
      </Card> : null}
    </View>
  );
}

export function WoundAssessTab({ patient: p, wound: w, canEdit }: { patient: Patient; wound: Wound; canEdit: boolean }) {
  const { data, me } = useStore();
  const { visits } = useWoundVisits(w);
  const trend = areaTrend(visits);
  const list = evaluationsOf(data, w.id);
  const drafts = canEdit ? draftsOf(data, w.id, me?.id) : [];
  const records = data.visits ?? [];
  const canAdd = canEdit && w.status !== 'closed';
  const pwat = list.some((e) => scaleOf(e) === 'pwat');
  return (
    <View style={{ gap: 12 }} testID="tab-danh-gia">
      <Card testID="dien-bien-dien-tich">
        {/* 10/12/2026 (mẫu nghiệm thu): đơn vị trong tiêu đề, một dòng "Đã đo X trong Y lần khám"; so sánh chỉ khi hai lượt đều có số đo. */}
        <View testID="tom-tat-dien-tich" style={{ gap: 2 }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Diễn biến diện tích (cm²)</Text>
          {trend.count > 0 ? <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{trend.headline}</Text> : null}
          {trend.lines.map((l) => <Text key={l.label} style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${l.label}: `}<Text style={{ fontWeight: '700', color: C.text }}>{l.text}</Text></Text>)}
        </View>
        <VisitAreaChart visits={visits} patientId={p.id} />
      </Card>
      {canAdd ? <Button label="Thêm đánh giá mới" icon="add" onPress={() => router.push({ pathname: '/new-evaluation/[woundId]', params: { woundId: w.id } })} /> : null}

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
          const t = totalOf(e);
          const v = e.visitId ? records.find((x) => x.id === e.visitId) : undefined;
          const { shown, more } = tagsShown(clinicalTags(e));
          return (
            <Pressable key={e.id} testID={`dong-danh-gia-${e.id}`} accessibilityRole="button" onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })}
              accessibilityLabel={`${evaluationDateTime(data, e)}${v ? `, ${v.code}` : ''}, ${scaleName(e)}${t !== null ? `, ${t} điểm` : ''}, đã hoàn tất. Mở phiếu`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingVertical: 8, borderTopWidth: i || drafts.length ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name="document-text-outline" size={20} color={C.primary} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`${evaluationDateTime(data, e)}${v ? ` · ${v.code}` : ''}`}</Text>
                <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${scaleName(e)}${t !== null ? ` · ${t}/${PWAT_MAX} điểm` : scaleOf(e) === 'pwat' ? ' · chưa đủ tiêu chí' : ''} · Đã hoàn tất`}</Text>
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
