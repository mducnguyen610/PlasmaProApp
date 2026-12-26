import { patientTitle } from '@/lib/patientIdentity';
import { confirmDanger, inform, notify, success } from '@/lib/dialog';
/**
 * 09/12/2026: hồ sơ vết tổ chức lại thành ba tab Ảnh → Đánh giá → Phác đồ (WoundTabs.tsx), cùng kiểu Segmented với hồ sơ bệnh nhân.
 * Đầu màn: tên màn cố định, bên dưới là bệnh nhân và vị trí kèm mô tả. Chi tiết có trạng thái theo dõi.
 * Bỏ hai nút lần khám ở đầu màn (nút Chụp ảnh / Chụp lại ở tab Ảnh), bỏ thẻ "Ảnh ngoài lần khám" và "Tất cả ảnh".
 * 08/12/2026 (chỉnh UI ba nhóm): hồ sơ vết trả lời "Vết này đang điều trị và tiến triển thế nào?": nhận diện và hai nút lần khám,
 * phác đồ hiện tại, diễn biến diện tích, lịch sử lần khám; sau đó mục Đánh giá (mở màn Xem đánh giá), album ảnh, buổi điều trị (thu gọn),
 * liền thương và kết thúc theo dõi. Bỏ ba thẻ Ảnh, Đánh giá, Phác đồ để không phải đổi thẻ.
 * Logic chốt 25/11/2026 (TONG-HOP-LOGIC-BAC-SI.md mục 3.4; M11, M12, M17..M21, M36): trang vết thương của bác sĩ.
 * Bản trình bày 30/11/2026: tổng quan gọn (tên vết, bệnh nhân, vị trí đầy đủ, trạng thái, tóm tắt diện tích), ba thẻ Ảnh (n), Đánh giá,
 * Phác đồ đưa lên ngay sau tổng quan. Nhóm vết, ngày ghi nhận và thông tin bổ sung chuyển vào "Chi tiết vết thương" trong menu ba chấm,
 * cùng các thao tác sửa vị trí, Cần tái khám, xóa vết nhập sai (quyền, điều kiện, hộp xác nhận giữ nguyên). ClosureActions giữ nguyên quy trình.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { doctorWoundName } from '@/lib/woundIdentity';
import { visitFooter } from '@/components/WoundSets';
import { useWoundSelection, WoundAssessTab, WoundPhotosTab, WoundPlanTab } from '@/components/WoundTabs';
import { FormPrompt } from '@/components/FormPrompt';
import { ReasonSheet, UndoNotice } from '@/components/RecordParts';
import { activeEndEvent, END_REASON_SUGGESTIONS, endWoundBlocker } from '@/lib/tracking';
import { MoreMenu, type MenuItem } from '@/components/MoreMenu';
import { Chip, Disclosure, Header, InfoRow, Notice, Screen, Segmented, StatusChip } from '@/components/ui';
import { answerText, latestForm, missingCount, outcomeQuestions, visibleQuestions, woundQuestions } from '@/lib/clinicalQuestions';
import { causeText } from '@/lib/clinicalCatalog';
import { fmtDate, fmtDateTime, PLAN_STATUS, WOUND_STATUS, imageCode } from '@/lib/format';
import { isOpenStatus, protocolsOfWound } from '@/lib/planLifecycle';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import { features } from '@/lib/variant';
import { CARE_STATUS, woundCareStatus, woundDeleteBlocker } from '@/lib/woundStatus';
import { onsetText } from '@/lib/woundSites';
import { space } from '@/theme';
import { WOUND } from '@/theme.status';


const byCapture = (a: WoundImage, b: WoundImage) => (a.captureDate || a.uploadDate).localeCompare(b.captureDate || b.uploadDate) || a.id.localeCompare(b.id);

/** 09/12/2026: ba tab của hồ sơ vết. Giá trị ghi lên đường dẫn (?the=); giá trị cũ khác (ví dụ lan-kham) mở tab Ảnh. */
export type WoundTab = 'anh' | 'danh-gia' | 'phac-do';
export const WOUND_TABS: { value: WoundTab; label: string }[] = [{ value: 'anh', label: 'Ảnh' }, { value: 'danh-gia', label: 'Đánh giá' },
  ...(features.plan ? [{ value: 'phac-do' as const, label: 'Phác đồ' }] : [])];

export function DoctorWound({ patient: p, wound: w, initialTab, initialImage }: { patient: Patient; wound: Wound; initialTab?: string; initialImage?: string }) {
  const { data, me, server, setWoundRevisit, deleteWound, endWoundTracking, reopenWoundTracking } = useStore();
  const { imagesOf, account } = useLookups();
  // 08/12/2026: kết thúc theo dõi, mở lại (lý do bắt buộc) và thông báo Hoàn tác ngay sau khi kết thúc.
  const [endOpen, setEndOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [undo, setUndo] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const archived = !!p.archivedAt;
  const canEdit = p.doctorId === me?.id && !archived;
  const careKey = woundCareStatus(w, data.plans);
  const care = CARE_STATUS[careKey];
  const images = [...imagesOf(w.id)].sort(byCapture);
  const views = protocolsOfWound(data.plans, p.id, w.id);
  const open = views.find((v) => isOpenStatus(v.current.status));
  const deleteWhy = woundDeleteBlocker(w.id, data);
  const retakes = images.filter((i) => i.retakeRequested);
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

  // 26/12/2026: câu hỏi một lần của vết và kết cục. Máy chủ chưa có chỗ lưu nên ẩn khi mở hồ sơ máy chủ.
  const profile = latestForm(data, { kind: 'wound', patientId: p.id, woundId: w.id })?.answers;
  const outcome = latestForm(data, { kind: 'outcome', patientId: p.id, woundId: w.id })?.answers;
  const openForm = (kind: 'wound' | 'outcome') => router.push({ pathname: '/clinical-form', params: { kind, id: w.id } });
  const profileLeft = missingCount(woundQuestions(w), profile);

  const menu: MenuItem[] = canEdit ? [
    { label: 'Chỉnh sửa vị trí', icon: 'create-outline', testID: 'menu-sua-vi-tri', onPress: () => router.push({ pathname: '/wound-edit/[id]', params: { id: w.id } }) },
    // 01/12/2026 (mục 10): sửa nguyên nhân sau; nguyên nhân cũ vào lịch sử, đánh giá cũ không đổi.
    { label: w.cause ? 'Sửa nguyên nhân' : 'Ghi nguyên nhân', icon: 'git-branch-outline', testID: 'menu-sua-nguyen-nhan', onPress: () => router.push({ pathname: '/wound-cause/[id]', params: { id: w.id } }) },
    ...(server ? [] : [
      { label: 'Phân loại vết', icon: 'clipboard-outline' as const, testID: 'menu-phan-loai', onPress: () => openForm('wound') },
      { label: 'Ghi kết cục', icon: 'checkmark-done-outline' as const, testID: 'menu-ket-cuc', onPress: () => openForm('outcome') },
    ]),
    { label: w.revisitAt ? 'Bỏ "Cần tái khám"' : 'Đặt "Cần tái khám"', icon: 'flag-outline', testID: 'menu-tai-kham', onPress: () => {
      setWoundRevisit(w.id, !w.revisitAt).catch((e) => notify('Chưa lưu được', e instanceof Error ? e.message : String(e)));
    } },
    ...(w.status !== 'closed' ? [{ label: 'Kết thúc theo dõi', icon: 'archive-outline' as const, testID: 'menu-ket-thuc-theo-doi', onPress: askEnd }] : []),
    ...(!deleteWhy && !server ? [{ label: 'Xóa vết nhập sai', icon: 'trash-outline' as const, danger: true, testID: 'menu-xoa-vet', onPress: () => confirmDanger(`Xóa vết thương?`, `Vết ở ${doctorWoundName(w, data)} chưa có ảnh, phác đồ hay phiên điều trị.\nThao tác được ghi vào nhật ký và không thể hoàn tác.`, async () => {
      try { await deleteWound(w.id); success('Đã xóa vết thương'); router.back(); } catch (e) { notify('Chưa xóa được', e instanceof Error ? e.message : String(e)); }
    }, 'Xóa vết') }] : []),
  ] : [];

  const tab: WoundTab = WOUND_TABS.some((t) => t.value === initialTab) ? (initialTab as WoundTab) : 'anh';
  const [tabNow, setTabState] = useState<WoundTab>(tab);
  const selection = useWoundSelection(w, tabNow === 'anh', initialImage);
  const footer = tabNow === 'phac-do' ? null : visitFooter(selection.work, canEdit && w.status !== 'closed', tabNow === 'anh');
  const setTab = (t: WoundTab) => { setTabState(t); router.setParams({ the: t }); };
  const location = doctorWoundName(w, data);

  const details = () => (
    <Disclosure title="Chi tiết vết thương" icon="information-circle-outline" initiallyOpen>
      <View testID="chi-tiet-vet" style={{ paddingBottom: 8 }}>
        <InfoRow label="Trạng thái vết" value={WOUND_STATUS[w.status].label} />
        <InfoRow label="Vị trí" value={location} />
        <InfoRow label="Nguyên nhân" value={causeText(w.cause)} />
        {w.onsetDate || w.onsetUnknown ? <InfoRow label="Ngày xuất hiện" value={w.onsetUnknown ? 'Không rõ ngày' : onsetText(w.onsetDate)} /> : null}
        {profile ? woundQuestions(w).filter((q) => profile[q.id] !== undefined).map((q) => <InfoRow key={q.id} label={q.label} value={answerText(q, profile[q.id])} />) : null}
        {outcome ? visibleQuestions(outcomeQuestions(), outcome).filter((q) => outcome[q.id] !== undefined).map((q) => <InfoRow key={q.id} label={q.label} value={answerText(q, outcome[q.id])} />) : null}
        {w.group ? <InfoRow label="Nhóm vết thương (bản cũ)" value={w.group} /> : null}
        <InfoRow label="Ngày ghi nhận" value={fmtDate(w.startDate)} />
        {features.plan && <InfoRow label="Phác đồ" value={open ? PLAN_STATUS[open.current.status].label : 'Chưa có'} />}
        {w.revisitAt ? <InfoRow label='Đặt "Cần tái khám"' value={fmtDateTime(w.revisitAt)} /> : null}
        <InfoRow label="Bác sĩ phụ trách" value={data.accounts.find((a) => a.id === p.doctorId)?.name ?? 'Chưa gán'} />
      </View>
    </Disclosure>
  );
  const careChip = features.plan ? careKey !== 'treating' : careKey === 'revisit' || careKey === 'ended';
  const showChips = careChip || w.status === 'awaiting_closure' || !!w.revisitAt || retakes.length > 0;

  // 15/12/2026 (theo màn mẫu ở giữa): tiêu đề màn là vị trí vết, dòng phụ "BN003 · VT02", menu ba chấm ở thanh tiêu đề.
  // Bỏ khối tổng quan riêng; chip trạng thái chỉ hiện khi cần chú ý (khác "Đang điều trị", chờ lành, cần tái khám, cần chụp lại).
  return (
    <Screen footer={footer} rememberScroll={w.id + tabNow} header={<Header help={tabNow === 'phac-do' ? 'plan' : tabNow === 'danh-gia' ? 'history' : 'wound'} back title="Vết thương" identity={{ patient: p, location }} subtitleTestID="dong-benh-nhan" rightInline
      right={<MoreMenu title="Vết thương" testID="menu-vet" items={menu}>{details}</MoreMenu>} />}>
    <View style={{ gap: 16 }}>
      {archived && <Notice icon="archive-outline" tone="gray">Hồ sơ đã lưu trữ, chỉ xem.</Notice>}
      {undo && w.status === 'closed' ? <UndoNotice text={`Đã kết thúc theo dõi ${location}.`} busy={undoBusy} onUndo={() => void undoEnd()} onClose={() => setUndo(false)} /> : null}
      {ended ? <View testID="da-ket-thuc-theo-doi"><Notice tone="gray" icon="archive-outline">{`Kết thúc theo dõi ${fmtDateTime(ended.at)} bởi ${account(ended.by)?.name ?? ended.by}. Lý do: ${ended.reason}${ended.note ? `. Ghi chú: ${ended.note}` : ''}.`}</Notice></View> : null}
      {showChips ? <View testID="tong-quan-vet" style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {(features.plan || careChip) && <Chip label={care.label} tone={care.tone} icon="medkit-outline" />}
        {w.status === 'awaiting_closure' && <StatusChip status={WOUND[w.status]} label={WOUND_STATUS[w.status].label} />}
        {w.revisitAt && care.label !== CARE_STATUS.revisit.label && <Chip label="Cần tái khám" tone="amber" icon="flag-outline" />}
        {retakes.length > 0 && (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => inform(`Đã yêu cầu chụp lại ${retakes.length} ảnh`, retakes.map((im) => `${imageCode(im.id)}: ${im.retakeRequested}`).join('\n'))}>
            <Chip icon="camera-reverse-outline" tone="amber" label={`Chụp lại ${retakes.length} ảnh`} />
          </Pressable>
        )}
      </View> : null}
      {canEdit && <ReasonSheet visible={endOpen} testID="hop-ket-thuc-theo-doi" title="Kết thúc theo dõi?" target={`${patientTitle(p)} · ${location}`}
        consequence={`Vết thương này ngừng nhận ảnh và phiếu mới cho tới khi mở lại. Ảnh, số đo và lịch sử vẫn xem được. Các vết khác trong hồ sơ không thay đổi.`}
        suggestions={END_REASON_SUGGESTIONS} withNote confirmLabel="Kết thúc theo dõi" onClose={() => setEndOpen(false)}
        onConfirm={async (reason, note) => { await endWoundTracking({ woundId: w.id, reason, ...(note ? { note } : {}) }); setUndo(true); }} />}
      {canEdit && <ReasonSheet visible={reopenOpen} testID="hop-mo-lai-theo-doi" title="Mở lại theo dõi?" target={`${patientTitle(p)} · ${location}`}
        consequence="Vết trở về đúng trạng thái trước khi kết thúc và nhận lại ảnh, phiếu mới. Thao tác được ghi vào lịch sử."
        confirmLabel="Mở lại theo dõi" onClose={() => setReopenOpen(false)} onConfirm={async (reason) => { await reopenWoundTracking({ woundId: w.id, reason }); }} />}

      {/* 09/12/2026: ba tab cố định Ảnh → Đánh giá → Phác đồ, cùng kiểu Segmented với hồ sơ bệnh nhân; tab ghi lên đường dẫn (?the=). */}
      <View testID="tab-ho-so-vet">
        <Segmented<WoundTab> value={tabNow} onChange={setTab} options={WOUND_TABS} />
      </View>
      {tabNow === 'anh' ? <WoundPhotosTab selection={selection} patient={p} wound={w} canEdit={canEdit} initialImage={initialImage} />
        : tabNow === 'danh-gia' ? <View style={{ gap: space.s }}>
          <FormPrompt testID="ghi-phan-loai" label="Phân loại vết" left={canEdit && !server ? profileLeft : 0} onPress={() => openForm('wound')} />
          <WoundAssessTab selection={selection} patient={p} wound={w} canEdit={canEdit} />
        </View>
        : <WoundPlanTab patient={p} wound={w} canEdit={canEdit} onEndTracking={askEnd} onReopen={() => setReopenOpen(true)} />}
    </View>
    </Screen>
  );
}
