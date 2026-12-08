/**
 * Logic chốt 25/11/2026 (TONG-HOP-LOGIC-BAC-SI.md mục 3.4; M11, M12, M17..M21, M36): trang vết thương của bác sĩ.
 * Bản trình bày 30/11/2026: tổng quan gọn (tên vết, bệnh nhân, vị trí đầy đủ, trạng thái, tóm tắt diện tích), ba thẻ Ảnh (n), Đánh giá,
 * Phác đồ đưa lên ngay sau tổng quan. Nhóm vết, ngày ghi nhận và thông tin bổ sung chuyển vào "Chi tiết vết thương" trong menu ba chấm,
 * cùng các thao tác sửa vị trí, Cần tái khám, xóa vết nhập sai (quyền, điều kiện, hộp xác nhận giữ nguyên). ClosureActions giữ nguyên quy trình.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AreaChart } from '@/components/AreaChart';
import { ClosureActions } from '@/components/ClosureActions';
import { ReasonSheet, UndoNotice } from '@/components/RecordParts';
import { activeEndEvent, END_REASON_SUGGESTIONS, endWoundBlocker } from '@/lib/tracking';
import { MoreMenu, type MenuItem } from '@/components/MoreMenu';
import { ProtocolTab } from '@/components/ProtocolTab';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Disclosure, InfoRow, Muted, Notice, Segmented, StatusChip, TextLink, WoundPhoto } from '@/components/ui';
import { PwatChart } from '@/components/PwatChart';
import { customSummary, resultText } from '@/lib/deptTemplate';
import { SEVERITY } from '@/lib/access';
import { causeText, evaluationLine, EXUDATE_LEVELS, FOLLOW_UP_PLANS, INFECTION_SIGNS, labelOf, labelsOf, painText, PROGRESS_LEVELS } from '@/lib/clinicalCatalog';
import { pwatTotalText } from '@/lib/pwat';
import { localDay } from '@/lib/course';
import { confirm, notify } from '@/lib/dialog';
import { draftOf } from '@/lib/evaluationDraft';
import { fmtDate, fmtDateTime, PLAN_STATUS, TREND, WOUND_STATUS } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { isOpenStatus, protocolsOfWound } from '@/lib/planLifecycle';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import { CARE_STATUS, woundCareStatus, woundDeleteBlocker } from '@/lib/woundStatus';
import { chartPoints } from '@/lib/woundSummary';
import { C, numeric, radius, T } from '@/theme';
import { WOUND } from '@/theme.status';
import { patientTitle } from '@/lib/patientIdentity';

export type WoundTab = 'anh' | 'danh-gia' | 'phac-do';
const TABS: { value: WoundTab; label: string }[] = [{ value: 'anh', label: 'Ảnh' }, { value: 'danh-gia', label: 'Đánh giá' }, { value: 'phac-do', label: 'Phác đồ' }];

/** "VT01" thành "Vết thương 01". */
export const woundTitle = (code: string) => `Vết thương ${code.replace(/^VT/i, '')}`;

const byCapture = (a: WoundImage, b: WoundImage) => (a.captureDate || a.uploadDate).localeCompare(b.captureDate || b.uploadDate) || a.id.localeCompare(b.id);

export function DoctorWound({ patient: p, wound: w, initialTab }: { patient: Patient; wound: Wound; initialTab?: string }) {
  const { data, me, setWoundRevisit, deleteWound, endWoundTracking, reopenWoundTracking } = useStore();
  const { imagesOf, account } = useLookups();
  // 08/12/2026: kết thúc theo dõi, mở lại (lý do bắt buộc) và thông báo Hoàn tác ngay sau khi kết thúc.
  const [endOpen, setEndOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [undo, setUndo] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const [tab, setTabState] = useState<WoundTab>(TABS.some((t) => t.value === initialTab) ? (initialTab as WoundTab) : 'anh');
  // Ghi thẻ đang mở lên đường dẫn để quay lại từ màn đánh giá (hoặc tải lại trang web) vẫn đúng thẻ.
  const setTab = (t: WoundTab) => { setTabState(t); router.setParams({ the: t }); };
  const archived = !!p.archivedAt;
  const canEdit = p.doctorId === me?.id && !archived;
  const care = CARE_STATUS[woundCareStatus(w, data.plans)];
  const images = [...imagesOf(w.id)].sort(byCapture);
  const points = chartPoints(images);
  const first = points[0];
  const latest = points[points.length - 1];
  const pct = first && latest && first !== latest && first.areaCm2 ? Math.round(((latest.areaCm2! - first.areaCm2) / first.areaCm2) * 100) : null;
  const views = protocolsOfWound(data.plans, p.id, w.id);
  const open = views.find((v) => isOpenStatus(v.current.status));
  const deleteWhy = woundDeleteBlocker(w.id, data);
  const retakes = images.filter((i) => i.retakeRequested);
  const today = localDay();
  const endWhy = endWoundBlocker(w, data.plans);
  const ended = w.status === 'closed' ? activeEndEvent(data.trackingEvents, w.id) : undefined;
  const askEnd = () => (endWhy ? notify('Chưa kết thúc theo dõi được', endWhy) : setEndOpen(true));
  const undoEnd = async () => {
    if (undoBusy) return;
    setUndoBusy(true);
    try { await reopenWoundTracking({ woundId: w.id, reason: 'Hoàn tác ngay sau khi kết thúc theo dõi' }); setUndo(false); }
    catch (e) { notify('Chưa hoàn tác được', e instanceof Error ? e.message : String(e)); }
    finally { setUndoBusy(false); }
  };

  const menu: MenuItem[] = canEdit ? [
    { label: 'Chỉnh sửa vị trí', icon: 'create-outline', testID: 'menu-sua-vi-tri', onPress: () => router.push({ pathname: '/wound-edit/[id]', params: { id: w.id } }) },
    // 01/12/2026 (mục 10): sửa nguyên nhân sau; nguyên nhân cũ vào lịch sử, đánh giá cũ không đổi.
    { label: w.cause ? 'Sửa nguyên nhân' : 'Ghi nguyên nhân', icon: 'git-branch-outline', testID: 'menu-sua-nguyen-nhan', onPress: () => router.push({ pathname: '/wound-cause/[id]', params: { id: w.id } }) },
    { label: w.revisitAt ? 'Bỏ "Cần tái khám"' : 'Đặt "Cần tái khám"', icon: 'flag-outline', testID: 'menu-tai-kham', onPress: () => {
      setWoundRevisit(w.id, !w.revisitAt).catch((e) => notify('Chưa lưu được', e instanceof Error ? e.message : String(e)));
    } },
    ...(w.status !== 'closed' ? [{ label: 'Kết thúc theo dõi', icon: 'archive-outline' as const, testID: 'menu-ket-thuc-theo-doi', onPress: askEnd }] : []),
    ...(!deleteWhy ? [{ label: 'Xóa vết nhập sai', icon: 'trash-outline' as const, danger: true, testID: 'menu-xoa-vet', onPress: () => confirm(`Xóa ${w.code}?`, `Vết ${w.code} (${w.location}) chưa có ảnh, phác đồ hay phiên điều trị. Thao tác được ghi nhật ký và không hoàn tác.`, async () => {
      try { await deleteWound(w.id); router.back(); } catch (e) { notify('Chưa xóa được', e instanceof Error ? e.message : String(e)); }
    }, 'Xóa vết') }] : []),
  ] : [];

  return (
    <View style={{ gap: 12 }}>
      {archived && <Notice icon="archive-outline" tone="gray">Hồ sơ đã lưu trữ, chỉ xem.</Notice>}
      {undo && w.status === 'closed' ? <UndoNotice text={`Đã kết thúc theo dõi ${w.code}.`} busy={undoBusy} onUndo={() => void undoEnd()} onClose={() => setUndo(false)} /> : null}
      {ended ? <View testID="da-ket-thuc-theo-doi"><Notice tone="gray" icon="archive-outline">{`Kết thúc theo dõi ${fmtDateTime(ended.at)} bởi ${account(ended.by)?.name ?? ended.by}. Lý do: ${ended.reason}${ended.note ? `. Ghi chú: ${ended.note}` : ''}.`}</Notice></View> : null}
      <Card testID="tong-quan-vet">
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          {/* 02/12/2026 (tối ưu 22 màn, màn 05): tên vết ở thanh tiêu đề; khối này chỉ còn thanh ngữ cảnh "bệnh nhân · mã" và "mã vết · vị trí". */}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[{ color: C.text, fontSize: T.body, fontWeight: '700' }, numeric]}>{patientTitle(p) !== p.code ? `${patientTitle(p)} · ${p.code}` : p.code}</Text>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <Ionicons name="bandage-outline" size={15} color={C.textSoft} />
              <Text testID="vi-tri-vet" style={{ flex: 1, color: C.textBody, fontSize: T.small, lineHeight: 21 }}>{`${w.code} · ${w.location}`}</Text>
            </View>
          </View>
          <MoreMenu title="Vết thương" testID="menu-vet" items={menu}>
            {() => (
              <Disclosure title="Chi tiết vết thương" icon="information-circle-outline" initiallyOpen>
                <View testID="chi-tiet-vet" style={{ paddingBottom: 8 }}>
                  <InfoRow label="Mã vết" value={w.code} />
                  <InfoRow label="Vị trí" value={w.location} />
                  <InfoRow label="Nguyên nhân" value={causeText(w.cause)} />
                  {w.group ? <InfoRow label="Nhóm vết thương (bản cũ)" value={w.group} /> : null}
                  <InfoRow label="Ngày ghi nhận" value={fmtDate(w.startDate)} />
                  <InfoRow label="Trạng thái vết" value={WOUND_STATUS[w.status].label} />
                  <InfoRow label="Phác đồ" value={open ? PLAN_STATUS[open.current.status].label : 'Chưa có'} />
                  {w.revisitAt ? <InfoRow label='Đặt "Cần tái khám"' value={fmtDateTime(w.revisitAt)} /> : null}
                  <InfoRow label="Bác sĩ phụ trách" value={data.accounts.find((a) => a.id === p.doctorId)?.name ?? 'Chưa gán'} />
                </View>
              </Disclosure>
            )}
          </MoreMenu>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label={care.label} tone={care.tone} icon="medkit-outline" />
          {w.status === 'awaiting_closure' && <StatusChip status={WOUND[w.status]} label={WOUND_STATUS[w.status].label} />}
          {w.revisitAt && care.label !== CARE_STATUS.revisit.label && <Chip label="Cần tái khám" tone="amber" icon="flag-outline" />}
          {retakes.length > 0 && (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => notify(`Đã yêu cầu chụp lại ${retakes.length} ảnh`, retakes.map((im) => `${im.id}: ${im.retakeRequested}`).join('\n'))}>
              <Chip icon="camera-reverse-outline" tone="amber" label={`Chụp lại ${retakes.length} ảnh`} />
            </Pressable>
          )}
        </View>
        {/* M36: tóm tắt diện tích, không có biểu đồ nhỏ; chạm vào thì mở thẻ Đánh giá. */}
        <Pressable testID="tom-tat-dien-tich" onPress={() => setTab('danh-gia')} accessibilityRole="button"
          accessibilityLabel={latest ? `Diện tích mới nhất ${formatAreaDisplay(latest.areaCm2)}, đo ngày ${fmtDate(latest.captureDate)}${pct !== null ? `, ${pct <= 0 ? 'giảm' : 'tăng'} ${Math.abs(pct)}% so với lần đo đầu ${formatAreaDisplay(first!.areaCm2)}` : ''}. Mở thẻ Đánh giá` : 'Chưa có số đo. Mở thẻ Đánh giá'}
          style={({ pressed }) => ({ borderRadius: radius.m, backgroundColor: pressed ? C.primarySoft : C.surfaceMuted, padding: 12, gap: 2 })}>
          <Text style={{ color: C.textSoft, fontWeight: '600', fontSize: T.small }}>Diện tích bác sĩ đo</Text>
          {latest ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                <Text style={[{ fontSize: 28, lineHeight: 34, fontWeight: '700', color: C.navy }, numeric]}>{formatAreaDisplay(latest.areaCm2)}</Text>
                <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{fmtDate(latest.captureDate)}</Text>
              </View>
              {pct !== null
                ? <Text style={[{ color: pct <= 0 ? C.green : C.amber, fontWeight: '600', fontSize: T.small }, numeric]}>{`${pct <= 0 ? '↓ Giảm' : '↑ Tăng'} ${Math.abs(pct)}% so với lần đo đầu · ${formatAreaDisplay(first!.areaCm2)}, ${fmtDate(first!.captureDate)}`}</Text>
                : null}
            </>
          ) : <Text style={{ color: C.text, fontWeight: '600' }}>Chưa có số đo</Text>}
        </Pressable>
        {canEdit && <ClosureActions woundId={w.id} status={w.status} check1={w.closureCheck1} followUpFrom={w.followUpFrom} today={today} hasPlan={!!open} onNewCourse={() => setTab('phac-do')} compact
          onEndTracking={askEnd} onReopen={() => setReopenOpen(true)} />}
        {canEdit && <ReasonSheet visible={endOpen} testID="hop-ket-thuc-theo-doi" title={`Kết thúc theo dõi ${w.code}`} target={`${p.code} · ${w.code} · ${w.location}`}
          consequence={`Chỉ vết ${w.code} ngừng nhận ảnh và phiếu mới cho tới khi mở lại. Ảnh, số đo và lịch sử vẫn xem được. Các vết khác của ${p.code} giữ trạng thái riêng.`}
          suggestions={END_REASON_SUGGESTIONS} withNote confirmLabel="Kết thúc theo dõi" onClose={() => setEndOpen(false)}
          onConfirm={async (reason, note) => { await endWoundTracking({ woundId: w.id, reason, ...(note ? { note } : {}) }); setUndo(true); }} />}
        {canEdit && <ReasonSheet visible={reopenOpen} testID="hop-mo-lai-theo-doi" title={`Mở lại theo dõi ${w.code}`} target={`${p.code} · ${w.code} · ${w.location}`}
          consequence="Vết trở về đúng trạng thái trước khi kết thúc và nhận lại ảnh, phiếu mới. Thao tác được ghi lịch sử."
          confirmLabel="Mở lại theo dõi" onClose={() => setReopenOpen(false)} onConfirm={async (reason) => { await reopenWoundTracking({ woundId: w.id, reason }); }} />}
      </Card>

      <Segmented<WoundTab> value={tab} onChange={setTab} options={TABS.map((t) => (t.value === 'anh' ? { ...t, label: `Ảnh (${images.length})` } : t))} />
      {tab === 'anh' && <PhotoTab wound={w} images={images} canEdit={canEdit} />}
      {tab === 'danh-gia' && <EvalTab wound={w} images={images} canEdit={canEdit} archived={archived} />}
      {tab === 'phac-do' && <ProtocolTab patient={p} wound={w} canEdit={canEdit} />}
    </View>
  );
}

function PhotoCell({ label, image, measuredLatest }: { label: string; image: WoundImage; measuredLatest?: boolean }) {
  const measured = image.areaCm2 !== null;
  return (
    <Pressable style={{ flex: 1, gap: 6 }} accessibilityRole="button"
      accessibilityLabel={`${label}, chụp ngày ${fmtDate(image.captureDate)}, ${measured ? formatAreaDisplay(image.areaCm2) : 'chưa đo diện tích'}`}
      // 02/12/2026 (album ảnh ba tầng): ô ảnh mở màn Xem ảnh (tầng 2) như album; Chi tiết ảnh mở từ đó.
      onPress={() => router.push({ pathname: '/wound-history/[woundId]/anh/[imageId]', params: { woundId: image.woundId, imageId: image.id } })}>
      <Text style={{ color: C.text, fontWeight: '600', fontSize: T.small }}>{label}</Text>
      <View>
        <WoundPhoto image={image} style={{ width: '100%', aspectRatio: 1, borderRadius: radius.s + 2 }} />
        <View style={{ position: 'absolute', top: 6, left: 6 }}>
          <Chip label={measured ? formatAreaDisplay(image.areaCm2) : 'Chưa đo'} tone={measured ? (measuredLatest ? 'blue' : 'gray') : 'amber'} />
        </View>
      </View>
      <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{image.capture?.sourceDateKnown === false ? 'Ngày chụp chưa rõ' : fmtDate(image.captureDate)}</Text>
    </Pressable>
  );
}

/**
 * M20, M18, M17 (giả định 2): ảnh ban đầu bên trái, ảnh mới nhất bên phải; một ảnh thì một ô. Mỗi ảnh có nhãn diện tích hoặc "Chưa đo".
 * Ảnh mới nhất chưa đo thì nêu thêm ảnh có số đo gần nhất, để không nhầm hai ảnh.
 */
function PhotoTab({ wound: w, images, canEdit }: { wound: Wound; images: WoundImage[]; canEdit: boolean }) {
  const first = images[0];
  const last = images[images.length - 1];
  const points = chartPoints(images);
  const measured = points[points.length - 1];
  return (
    <Card testID="the-anh">
      {images.length > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: -8 }}>
          <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontWeight: '700' }}>Ảnh</Text>
          <TextLink label="Xem tất cả" accessibilityLabel={`Xem tất cả ${images.length} ảnh`} onPress={() => router.push({ pathname: '/wound-history/[woundId]', params: { woundId: w.id, tab: 'anh' } })} />
        </View>
      )}
      {!first ? (
        <View testID="chua-co-anh" style={{ aspectRatio: 2, borderRadius: radius.s + 2, backgroundColor: C.photoPlaceholder, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: C.textSoft }}>Chưa có ảnh</Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <PhotoCell label={last !== first ? 'Ảnh ban đầu' : 'Ảnh duy nhất'} image={first} measuredLatest={first === measured} />
          {last !== first ? <PhotoCell label="Ảnh mới nhất" image={last} measuredLatest={last === measured} /> : <View style={{ flex: 1 }} />}
        </View>
      )}
      {last && last.areaCm2 === null && (
        <View testID="so-do-gan-nhat" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 }}>
          <Text style={{ color: C.textBody, fontSize: T.small }}>{measured ? `Số đo gần nhất: ${formatAreaDisplay(measured.areaCm2)}, ảnh ${fmtDate(measured.captureDate)}` : 'Chưa ảnh nào có số đo'}</Text>
          {measured && measured !== first ? <TextLink label="Mở ảnh" accessibilityLabel={`Mở ảnh có số đo gần nhất ${measured.id}`} onPress={() => router.push({ pathname: '/wound-history/[woundId]/anh/[imageId]', params: { woundId: measured.woundId, imageId: measured.id } })} /> : null}
        </View>
      )}
      {canEdit && w.status !== 'closed' && <Button label="Chụp ảnh mới" icon="camera-outline" onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id } })} />}
    </Card>
  );
}

/**
 * Thẻ Đánh giá. 02/12/2026 (revPWAT), thứ tự: (1) Diễn biến điểm PWAT, (2) Diễn biến diện tích (giữ nguyên),
 * (3) Đánh giá gần nhất (ngày, tổng PWAT, lâm sàng bổ sung, mở chi tiết 8 tiêu chí), (4) Thêm đánh giá mới, (5) Lịch sử.
 * Lưu đánh giá không tạo điểm diện tích (biểu đồ diện tích lấy số đo của ảnh). Bản ghi cũ ghi rõ "danh mục cũ".
 */
function EvalTab({ wound: w, images, canEdit, archived }: { wound: Wound; images: WoundImage[]; canEdit: boolean; archived: boolean }) {
  const { data, me, discardEvaluationDraft } = useStore();
  const { account } = useLookups();
  const evals = data.evaluations.filter((e) => e.woundId === w.id).sort((a, b) => b.date.localeCompare(a.date) || data.evaluations.indexOf(b) - data.evaluations.indexOf(a));
  const last = evals[0];
  const tag = (i: number) => (i === 0 ? 'Mới nhất' : i === evals.length - 1 ? 'Ban đầu' : 'Trước đó');
  const blocked = archived ? 'Hồ sơ đã lưu trữ, chỉ xem.' : 'Chỉ bác sĩ phụ trách thêm được đánh giá.';
  const openEval = (id: string) => router.push({ pathname: '/evaluations/[id]', params: { id } });
  const lp = last?.labels?.pwat;
  // 08/12/2026: phiếu nháp của chính bác sĩ cho vết này (không tính là lần khám).
  const draft = draftOf(data, w.id, me?.id);
  const dropDraft = () => draft && confirm('Bỏ phiếu nháp?', `Phiếu nháp của ${w.code} sẽ bị xóa. Không hoàn tác được.`, async () => {
    try { await discardEvaluationDraft(draft.id); } catch (e) { notify('Chưa bỏ được nháp', e instanceof Error ? e.message : String(e)); }
  }, 'Bỏ nháp', 'Giữ nháp');
  return (
    <View testID="the-danh-gia" style={{ gap: 12 }}>
      <Card testID="dien-bien-pwat">
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Diễn biến điểm PWAT</Text>
        <PwatChart evaluations={evals} onSelect={openEval} />
      </Card>
      <Card>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Diễn biến diện tích</Text>
        <AreaChart images={images} onSelect={(im) => router.push({ pathname: '/images/[id]', params: { id: im.id } })} />
      </Card>
      {draft ? <Card testID="the-phieu-nhap" style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Phiếu nháp</Text>
        <Muted>{`Lưu lần cuối ${fmtDateTime(draft.updatedAt)}. Chưa tính là lần khám cho tới khi bấm Hoàn tất.`}</Muted>
        {canEdit ? <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Tiếp tục nháp" icon="create-outline" onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draft.id } })} style={{ flex: 1 }} />
          <Button label="Bỏ nháp" icon="trash-outline" variant="secondary" onPress={dropDraft} style={{ flex: 1 }} />
        </View> : null}
      </Card> : null}
      <Card testID="nhan-dinh-gan-nhat">
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.titleM }}>Đánh giá gần nhất</Text>
          {last ? <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{fmtDate(last.date)}</Text> : null}
        </View>
        {!last ? <Text style={{ color: C.textSoft }}>Chưa có đánh giá</Text> : (
          <>
            {last.custom ? (
              <View testID="mau-khoa-gan-nhat" style={{ gap: 2 }}>
                <Text style={{ color: C.navy, fontWeight: '700' }}>{last.custom.templateName}</Text>
                <Muted>{customSummary(last.custom)}</Muted>
                {last.custom.applied.map((a) => <InfoRow key={a.id} label={a.label} value={resultText(a, last.custom!.results[a.id])} />)}
              </View>
            ) : lp ? (
              <View testID="pwat-gan-nhat-the" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, backgroundColor: C.sectionHeaderBg, borderWidth: 1, borderColor: C.sectionBorder }}>
                <Text style={{ flex: 1, color: C.navy, fontWeight: '700' }}>Tổng điểm PWAT</Text>
                <Text style={[{ color: C.navy, fontWeight: '700', fontSize: lp.totalScore !== null ? T.stat : T.small }, numeric]}>{pwatTotalText(lp)}</Text>
              </View>
            ) : (last.labels?.severity || last.severity || last.trend) ? (
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Chip label="Danh mục cũ" tone="gray" />
                {last.severity ? <Chip label={SEVERITY[last.severity].label} tone={SEVERITY[last.severity].tone} /> : null}
                {last.trend ? <Chip label={TREND[last.trend].label} tone={TREND[last.trend].tone} /> : null}
              </View>
            ) : null}
            {last.custom ? null : last.labels ? (
              <View testID="lam-sang-gan-nhat">
                <InfoRow label="Dịch tiết" value={labelOf(EXUDATE_LEVELS, last.labels.exudate)} />
                <InfoRow label="Nghi nhiễm trùng" value={labelsOf(INFECTION_SIGNS, last.labels.infection)} />
                <InfoRow label="Đau" value={painText(last.labels.pain)} />
                <InfoRow label="Tiến triển" value={labelOf(PROGRESS_LEVELS, last.labels.progress)} />
                <InfoRow label="Theo dõi" value={labelOf(FOLLOW_UP_PLANS, last.labels.followUp)} />
              </View>
            ) : <Text style={{ color: last.characteristics?.trim() ? C.textBody : C.textSoft }}>{last.characteristics?.trim() || 'Không ghi nhận định'}</Text>}
            <Muted>{`${account(last.doctorId)?.name ?? 'Bác sĩ'}${last.areaCm2 != null ? ` · diện tích lúc đánh giá ${formatAreaDisplay(last.areaCm2)}` : ''}`}</Muted>
            <TextLink label={lp ? 'Xem chi tiết 8 tiêu chí' : 'Mở chi tiết đánh giá'} onPress={() => openEval(last.id)} />
          </>
        )}
      </Card>
      <Button label="Thêm đánh giá mới" icon="add" disabled={!canEdit || w.status === 'closed'} reason={!canEdit ? blocked : w.status === 'closed' ? 'Vết đã kết thúc theo dõi. Mở lại theo dõi trước.' : undefined}
        onPress={() => router.push({ pathname: '/new-evaluation/[woundId]', params: { woundId: w.id } })} />
      {evals.length > 0 && (
        <Card testID="lich-su-danh-gia" style={{ paddingVertical: 4 }}>
          <Disclosure title={`Lịch sử đánh giá (${evals.length})`}>
            <View style={{ paddingBottom: 8 }}>
              {evals.map((e, i) => (
                <View key={e.id} style={{ gap: 2, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider }}>
                  <Text style={[{ color: C.text, fontWeight: '600' }, numeric]}>{`${fmtDate(e.date)} · ${tag(i)}`}</Text>
                  <Muted>{`${account(e.doctorId)?.name ?? 'Bác sĩ'}${e.areaCm2 != null ? ` · ${formatAreaDisplay(e.areaCm2)}` : ''}`}</Muted>
                  {e.custom ? <Text style={{ color: C.textBody }}>{customSummary(e.custom)}</Text> : e.labels ? <Text style={{ color: C.textBody }}>{evaluationLine(e.labels)}</Text> : e.characteristics ? <Text style={{ color: C.textBody }}>{`Đánh giá cũ · ${e.characteristics}`}</Text> : null}
                  <TextLink label="Chi tiết" onPress={() => openEval(e.id)} />
                </View>
              ))}
            </View>
          </Disclosure>
        </Card>
      )}
    </View>
  );
}
