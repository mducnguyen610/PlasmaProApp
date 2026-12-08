/**
 * 08/12/2026 (hồ sơ diễn tiến, mục C1, C2): thẻ một vết thương trên trang hồ sơ bệnh nhân.
 * - "Số lần khám: n · Chưa đo: m" và hai dòng "So với lần trước", "So với lần đầu" theo diện tích bác sĩ đã xác nhận (visits.ts).
 *   Chỉ là thay đổi diện tích, không phải đánh giá lâm sàng; không có chip "Xấu đi" (quyết định 12/11/2026).
 * - Dải ảnh cuộn ngang từ cũ đến mới, mở ra thấy ảnh gần nhất; mỗi ô có ảnh, ngày, diện tích đã xác nhận của lần khám tương ứng.
 *   Ô "Phiếu nháp" (khi có) đặt trước ô "+"; ô "+" mở thẳng luồng chụp của đúng vết (chỉ bác sĩ phụ trách, hồ sơ chưa lưu trữ, vết chưa kết thúc).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Chip, Muted, StatusChip } from '@/components/ui';
import { confirm, notify } from '@/lib/dialog';
import { draftOf } from '@/lib/evaluationDraft';
import { fmtDate, fmtDateTime, PLAN_STATUS, WOUND_STATUS } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { isOpenStatus, protocolsOfWound } from '@/lib/planLifecycle';
import { DEMO_ASSETS } from '@/lib/seed';
import { useStore } from '@/lib/store';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import { compareText, visitOfImage, visitSummary, woundVisits, type CompareLine } from '@/lib/visits';
import { CARE_STATUS, woundCareStatus } from '@/lib/woundStatus';
import { C, numeric, radius, T } from '@/theme';
import { WOUND } from '@/theme.status';

const TILE = 92;
const byTime = (a: WoundImage, b: WoundImage) => (a.captureDate || a.uploadDate).localeCompare(b.captureDate || b.uploadDate) || a.id.localeCompare(b.id);

function Thumb({ image }: { image: WoundImage }) {
  const [failed, setFailed] = useState(false);
  const source = image.uri ? { uri: image.uri } : image.demoAsset ? DEMO_ASSETS[image.demoAsset] : null;
  if (!source || failed) {
    return (
      <View testID="anh-thieu" style={{ width: TILE, height: TILE, borderRadius: radius.s, backgroundColor: C.photoPlaceholder, alignItems: 'center', justifyContent: 'center', padding: 4 }}>
        <Ionicons name="image-outline" size={22} color={C.textSoft} />
        <Text style={{ color: C.textSoft, fontSize: 11, textAlign: 'center' }}>Không có hình thu nhỏ</Text>
      </View>
    );
  }
  return <Image source={source} onError={() => setFailed(true)} style={{ width: TILE, height: TILE, borderRadius: radius.s, backgroundColor: C.photoPlaceholder }} contentFit="cover" transition={120} />;
}

function Line({ label, c, testID }: { label: string; c: CompareLine; testID: string }) {
  const icon = c.kind === 'down' ? 'arrow-down' : c.kind === 'up' ? 'arrow-up' : c.kind === 'same' ? 'remove' : 'ellipsis-horizontal';
  return (
    <View testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name={icon} size={14} color={C.textSoft} />
      <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${label}: `}<Text style={{ color: C.text, fontWeight: '700' }}>{compareText(c)}</Text></Text>
    </View>
  );
}

export function WoundRecordCard({ patient: p, wound: w, isDoctor, canEdit }: { patient: Patient; wound: Wound; isDoctor: boolean; canEdit: boolean }) {
  const { data, me, discardEvaluationDraft } = useStore();
  const [draftSheet, setDraftSheet] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const images = data.images.filter((i) => i.woundId === w.id).sort(byTime);
  const visits = woundVisits(w.id, data.images, data.evaluations);
  const sum = visitSummary(visits);
  const care = CARE_STATUS[woundCareStatus(w, data.plans)];
  const openProto = protocolsOfWound(data.plans, p.id, w.id).find((x) => isOpenStatus(x.current.status));
  const planLine = openProto ? `${openProto.title} · ${PLAN_STATUS[openProto.current.status].label}` : 'Chưa có phác đồ hoạt động';
  const draft = isDoctor ? draftOf(data, w.id, me?.id) : undefined;
  const canAdd = canEdit && w.status !== 'closed';
  const latest = sum.latest;
  const openWound = () => router.push({ pathname: '/wounds/[id]', params: { id: w.id } });
  const addPhoto = () => router.push({ pathname: '/guided-capture', params: { woundId: w.id, tu: 'ho-so' } });
  const continueDraft = () => { setDraftSheet(false); router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draft!.id } }); };
  const dropDraft = () => confirm('Bỏ phiếu nháp?', `Phiếu nháp của ${w.code} (lưu ${fmtDateTime(draft!.updatedAt)}) sẽ bị xóa. Không hoàn tác được.`, async () => {
    try { await discardEvaluationDraft(draft!.id); setDraftSheet(false); } catch (e) { notify('Chưa bỏ được nháp', e instanceof Error ? e.message : String(e)); }
  }, 'Bỏ nháp', 'Giữ nháp');

  return (
    <View testID={`the-vet-${w.code}`} style={{ paddingVertical: 12, gap: 8 }}>
      <Pressable testID="dong-vet" accessibilityRole="button" onPress={openWound}
        accessibilityLabel={`${w.code}, ${w.location}, ${care.label}. ${isDoctor ? `Số lần khám ${sum.count}, chưa đo ${sum.unmeasured}. ` : ''}${planLine}. Mở chi tiết vết thương`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontWeight: '700', color: C.text }}>{`${w.code} · ${w.location}`}</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Chip label={care.label} tone={care.tone} />
            {w.status === 'awaiting_closure' || w.status === 'closed' ? <StatusChip status={WOUND[w.status]} label={WOUND_STATUS[w.status].label} /> : null}
          </View>
          <Text style={{ color: openProto ? C.primary : C.textSoft, fontSize: T.small, fontWeight: openProto ? '600' : '400' }}>{planLine}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
      </Pressable>

      {isDoctor ? (
        <View testID="dien-tien-vet" style={{ gap: 2, padding: 10, borderRadius: radius.s, backgroundColor: C.surfaceMuted }}>
          <Text testID="so-lan-kham" style={[{ color: C.text, fontWeight: '700', fontSize: T.small }, numeric]}>{`Số lần khám: ${sum.count} · Chưa đo: ${sum.unmeasured}`}</Text>
          {sum.count === 0 ? <Muted>Chưa có lần khám.</Muted> : <>
            <Line label="So với lần trước" c={sum.previous} testID="so-voi-lan-truoc" />
            <Line label="So với lần đầu" c={sum.first} testID="so-voi-lan-dau" />
            <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>
              {`Lần gần nhất ${fmtDate(latest!.date)}${latest!.areaCm2 !== null ? ` · ${formatAreaDisplay(latest!.areaCm2)} bác sĩ xác nhận` : ' · chưa có diện tích xác nhận'}`}
            </Text>
          </>}
        </View>
      ) : null}

      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} testID={`dai-anh-${w.code}`} accessibilityLabel={`Dải ảnh ${w.code}, ${images.length} ảnh, cũ đến mới`}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ gap: 8, paddingRight: 4 }}>
        {images.length === 0 && !canAdd ? <Muted>Chưa có ảnh.</Muted> : null}
        {images.map((im) => {
          const v = visitOfImage(visits, im.id);
          const area = v?.areaCm2 ?? null;
          const fromPatient = im.source === 'patient';
          return (
            <Pressable key={im.id} testID={`o-anh-${im.id}`} accessibilityRole="button"
              accessibilityLabel={`Ảnh ${im.id}, ${fmtDate(im.captureDate)}, ${fromPatient ? 'bệnh nhân gửi' : area !== null ? formatAreaDisplay(area) : 'chưa đo'}. Mở ảnh`}
              onPress={() => router.push({ pathname: '/wound-history/[woundId]/anh/[imageId]', params: { woundId: w.id, imageId: im.id } })}
              style={({ pressed }) => ({ width: TILE, gap: 2, opacity: pressed ? 0.7 : 1 })}>
              <Thumb image={im} />
              <Text style={[{ color: C.text, fontSize: T.caption, fontWeight: '600' }, numeric]}>{im.capture?.sourceDateKnown === false ? 'Ngày chưa rõ' : fmtDate(im.captureDate).slice(0, 5) + (im.captureDate.slice(0, 4) !== new Date().toISOString().slice(0, 4) ? `/${im.captureDate.slice(2, 4)}` : '')}</Text>
              <Text style={[{ color: fromPatient ? C.violet : area !== null ? C.textBody : C.amber, fontSize: T.caption }, numeric]}>{fromPatient ? 'BN gửi' : area !== null ? formatAreaDisplay(area) : 'Chưa đo'}</Text>
            </Pressable>
          );
        })}
        {draft ? (
          <Pressable testID="o-phieu-nhap" accessibilityRole="button" accessibilityLabel={`Phiếu nháp ${w.code}, lưu ${fmtDateTime(draft.updatedAt)}. Tiếp tục hoặc bỏ nháp`}
            onPress={() => setDraftSheet(true)}
            style={({ pressed }) => ({ width: TILE, height: TILE, borderRadius: radius.s, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.amber, backgroundColor: pressed ? C.surfaceMuted : C.card, alignItems: 'center', justifyContent: 'center', gap: 2, padding: 4 })}>
            <Ionicons name="document-text-outline" size={24} color={C.amber} />
            <Text style={{ color: C.text, fontSize: T.caption, fontWeight: '700' }}>Phiếu nháp</Text>
            <Text style={[{ color: C.textSoft, fontSize: 11 }, numeric]}>{fmtDate(draft.updatedAt.slice(0, 10)).slice(0, 5)}</Text>
          </Pressable>
        ) : null}
        {canAdd ? (
          <Pressable testID="o-them-anh" accessibilityRole="button" accessibilityLabel={`Thêm ảnh vết thương ${w.code}`} onPress={addPhoto}
            style={({ pressed }) => ({ width: TILE, height: TILE, borderRadius: radius.s, borderWidth: 1.5, borderColor: C.primary, backgroundColor: pressed ? C.primarySoft : C.card, alignItems: 'center', justifyContent: 'center', gap: 2, padding: 4 })}>
            <Ionicons name="add" size={28} color={C.primary} />
            <Text style={{ color: C.primary, fontSize: 11, fontWeight: '700', textAlign: 'center' }}>Thêm ảnh vết thương</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {draft ? (
        <Sheet visible={draftSheet} title={`Phiếu nháp ${w.code}`} onClose={() => setDraftSheet(false)} testID="bang-phieu-nhap">
          <Muted>{`Lưu lần cuối ${fmtDateTime(draft.updatedAt)}. Nháp không tính là lần khám cho tới khi bấm Hoàn tất.`}</Muted>
          <Button label="Tiếp tục nháp" icon="create-outline" onPress={continueDraft} />
          <Button label="Bỏ nháp" icon="trash-outline" variant="secondary" onPress={dropDraft} />
        </Sheet>
      ) : null}
    </View>
  );
}
