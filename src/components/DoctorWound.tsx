/**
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

import Ionicons from '@expo/vector-icons/Ionicons';
import { PlanSummary } from '@/components/PlanCard';
import { useWoundVisits, VisitAreaChart, VisitHistory } from '@/components/WoundVisits';
import { compareText, openVisit, visitSummary, visitTime } from '@/lib/visits';
import { evaluationHeadline, evaluationWhen, latestEvaluation } from '@/lib/evaluationView';
import { woundShortName } from '@/lib/woundLocation';
import { ClosureActions } from '@/components/ClosureActions';
import { ReasonSheet, UndoNotice } from '@/components/RecordParts';
import { activeEndEvent, END_REASON_SUGGESTIONS, endWoundBlocker } from '@/lib/tracking';
import { MoreMenu, type MenuItem } from '@/components/MoreMenu';
import { ProtocolTab } from '@/components/ProtocolTab';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Disclosure, InfoRow, LinkRow, Notice, StatusChip, TextLink } from '@/components/ui';
import { causeText } from '@/lib/clinicalCatalog';
import { localDay } from '@/lib/course';
import { confirm, notify } from '@/lib/dialog';
import { draftOf } from '@/lib/evaluationDraft';
import { fmtDate, fmtDateTime, fmtShortAt, PLAN_STATUS, WOUND_STATUS } from '@/lib/format';
import { isOpenStatus, protocolsOfWound } from '@/lib/planLifecycle';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import { CARE_STATUS, woundCareStatus, woundDeleteBlocker } from '@/lib/woundStatus';
import { C, numeric, radius, T } from '@/theme';
import { WOUND } from '@/theme.status';
import { patientTitle } from '@/lib/patientIdentity';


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
  const archived = !!p.archivedAt;
  const canEdit = p.doctorId === me?.id && !archived;
  const careKey = woundCareStatus(w, data.plans);
  const care = CARE_STATUS[careKey];
  const images = [...imagesOf(w.id)].sort(byCapture);
  const { visits, loose } = useWoundVisits(w);
  const sum = visitSummary(visits);
  const openRec = openVisit(data.visits ?? [], p.id, localDay());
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
          {/* 08/12/2026 (chỉnh UI ba nhóm): đầu màn trả lời "Vết nào": vị trí ngắn là tiêu đề, dòng dưới mã vết và mã bệnh nhân. */}
          <View style={{ flex: 1, gap: 2 }}>
            <Text testID="vi-tri-vet" accessibilityRole="header" style={{ color: C.text, fontSize: T.titleL, fontWeight: '700', lineHeight: 28 }}>{woundShortName(w)}</Text>
            <Text style={[{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }, numeric]}>{`${w.code} · ${patientTitle(p) !== p.code ? `${patientTitle(p)} · ${p.code}` : p.code}`}</Text>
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
        {careKey !== 'treating' || w.status === 'awaiting_closure' || w.revisitAt || retakes.length > 0 ? <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label={care.label} tone={care.tone} icon="medkit-outline" />
          {w.status === 'awaiting_closure' && <StatusChip status={WOUND[w.status]} label={WOUND_STATUS[w.status].label} />}
          {w.revisitAt && care.label !== CARE_STATUS.revisit.label && <Chip label="Cần tái khám" tone="amber" icon="flag-outline" />}
          {retakes.length > 0 && (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => notify(`Đã yêu cầu chụp lại ${retakes.length} ảnh`, retakes.map((im) => `${im.id}: ${im.retakeRequested}`).join('\n'))}>
              <Chip icon="camera-reverse-outline" tone="amber" label={`Chụp lại ${retakes.length} ảnh`} />
            </Pressable>
          )}
        </View> : null}
        {/* Hai nút truyền đúng ngữ cảnh: lượt mới (lanKham=moi) hoặc thêm ảnh vào lượt đang mở (visitId). */}
        {canEdit && w.status !== 'closed' ? <View testID="nut-lan-kham" style={{ gap: 8 }}>
          <Button label="Bắt đầu lần khám" icon="camera-outline" onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, lanKham: 'moi' } })} />
          {openRec ? <Button label={`Thêm ảnh vào ${openRec.code} · ${visitTime(openRec.startedAt)}`} icon="add-circle-outline" variant="secondary"
            onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, visitId: openRec.id } })} /> : null}
        </View> : null}
        {canEdit && <ReasonSheet visible={endOpen} testID="hop-ket-thuc-theo-doi" title={`Kết thúc theo dõi ${w.code}`} target={`${p.code} · ${w.code} · ${w.location}`}
          consequence={`Chỉ vết ${w.code} ngừng nhận ảnh và phiếu mới cho tới khi mở lại. Ảnh, số đo và lịch sử vẫn xem được. Các vết khác của ${p.code} giữ trạng thái riêng.`}
          suggestions={END_REASON_SUGGESTIONS} withNote confirmLabel="Kết thúc theo dõi" onClose={() => setEndOpen(false)}
          onConfirm={async (reason, note) => { await endWoundTracking({ woundId: w.id, reason, ...(note ? { note } : {}) }); setUndo(true); }} />}
        {canEdit && <ReasonSheet visible={reopenOpen} testID="hop-mo-lai-theo-doi" title={`Mở lại theo dõi ${w.code}`} target={`${p.code} · ${w.code} · ${w.location}`}
          consequence="Vết trở về đúng trạng thái trước khi kết thúc và nhận lại ảnh, phiếu mới. Thao tác được ghi lịch sử."
          confirmLabel="Mở lại theo dõi" onClose={() => setReopenOpen(false)} onConfirm={async (reason) => { await reopenWoundTracking({ woundId: w.id, reason }); }} />}
      </Card>

      {/* 08/12/2026: ngay dưới thông tin nhận diện là phác đồ hiện tại, rồi diễn biến diện tích (không cần đổi thẻ hay mở thêm mục). */}
      <PlanSummary patient={p} wound={w} />
      <Card testID="dien-bien-dien-tich">
        <View style={{ gap: 2 }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Diễn biến diện tích</Text>
          <Text style={{ color: C.textSoft, fontSize: T.small }}>cm² · mỗi lần khám là một mốc</Text>
        </View>
        {sum.count > 0 ? <View testID="tom-tat-dien-tich" style={{ gap: 2 }}>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${sum.count} lần khám · Chưa đo: ${sum.unmeasured}`}</Text>
          {sum.count > 1 ? <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`So với lần trước: ${compareText(sum.previous)} · So với lần đầu: ${compareText(sum.first)}`}</Text> : null}
        </View> : null}
        <VisitAreaChart visits={visits} patientId={p.id} />
      </Card>
      <Card testID="the-lich-su-lan-kham">
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Lịch sử lần khám</Text>
        <VisitHistory patient={p} wound={w} visits={visits} loose={loose} />
        {/* Chỉ hiện khi cùng vết có ít nhất hai lượt khác nhau có ảnh. */}
        {visits.filter((v) => v.imageIds.length > 0).length >= 2 ? <TextLink label="So sánh hai lần khám" onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'lan-kham' } })} /> : null}
      </Card>

      {/* 08/12/2026: mục Đánh giá mở màn "Xem đánh giá" (không khởi tạo phiếu); phiếu nháp của đúng vết nằm ở đây, ghi đủ tên loại nháp. */}
      <AssessmentEntry wound={w} canEdit={canEdit} />
      <Card style={{ paddingVertical: 4 }}>
        <LinkRow icon="images-outline" tone="teal" title={`Tất cả ảnh (${images.length})`} sub="Album theo lần khám" onPress={() => router.push({ pathname: '/wound-history/[woundId]', params: { woundId: w.id, tab: 'anh' } })} />
      </Card>
      <Card testID="the-phac-do-buoi" style={{ paddingVertical: 4 }}>
        <Disclosure title="Buổi điều trị và các phác đồ" icon="calendar-outline" initiallyOpen={initialTab === 'phac-do'}>
          <View style={{ paddingBottom: 10 }}><ProtocolTab patient={p} wound={w} canEdit={canEdit} /></View>
        </Disclosure>
      </Card>
      {canEdit ? <Card style={{ gap: 8 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>Liền thương và kết thúc theo dõi</Text>
        <ClosureActions woundId={w.id} status={w.status} check1={w.closureCheck1} followUpFrom={w.followUpFrom} today={today} hasPlan={!!open} onNewCourse={() => router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } })} compact
          onEndTracking={askEnd} onReopen={() => setReopenOpen(true)} />
      </Card> : null}
    </View>
  );
}

/** Lối vào mục Đánh giá của hồ sơ vết: kết quả gần nhất (thang, tổng điểm nếu có, ngày giờ lượt), phiếu nháp và mở màn Xem đánh giá. */
function AssessmentEntry({ wound: w, canEdit }: { wound: Wound; canEdit: boolean }) {
  const { data, me } = useStore();
  const latest = latestEvaluation(data, w.id);
  const draft = draftOf(data, w.id, me?.id);
  const openView = () => router.push({ pathname: '/wound-assessments/[woundId]', params: { woundId: w.id } });
  return (
    <Card testID="muc-danh-gia" style={{ gap: 8 }}>
      <Pressable accessibilityRole="button" onPress={openView} accessibilityLabel={`Đánh giá ${w.code}. Mở màn xem đánh giá`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Đánh giá</Text>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{latest ? `Gần nhất: ${evaluationHeadline(latest)} · ${evaluationWhen(data, latest)}` : 'Chưa có đánh giá'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
      </Pressable>
      {draft ? <View testID="o-phieu-nhap" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: radius.s, backgroundColor: C.amberSoft }}>
        <Ionicons name="document-text-outline" size={18} color={C.amber} />
        <Text style={[{ flex: 1, color: C.text, fontSize: T.small }, numeric]}>{`Phiếu đánh giá nháp · lưu ${fmtShortAt(draft.updatedAt)}`}</Text>
        {canEdit ? <TextLink label="Tiếp tục" accessibilityLabel={`Tiếp tục phiếu đánh giá nháp ${w.code}`} onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draft.id } })} /> : null}
      </View> : null}
    </Card>
  );
}

