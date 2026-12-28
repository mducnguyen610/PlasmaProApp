import { patientTitle } from '@/lib/patient/patientIdentity';
import { confirmDanger, inform, notify, success } from '@/lib/dialog';
/**
 * 26/12/2026 (phương án A, người dùng duyệt): trang vết thương của bác sĩ là một trang, thay ba tab Ảnh, Đánh giá, Phác đồ.
 * Từ trên xuống: ảnh lần đầu cạnh ảnh gần nhất, thay đổi diện tích (chạm mở biểu đồ), thẻ phác đồ, danh sách lần khám.
 * Hai bản ứng dụng dùng chung màn này; bản đầy đủ chỉ thêm thẻ phác đồ (features.plan), chạm mở màn /wound-plan.
 * Nút chính theo việc còn thiếu của lần chụp gần nhất (visitFooter). Việc ít dùng, kể cả đánh dấu lành và mở lại, nằm trong menu ba chấm.
 * Logic trạng thái, quyền và hộp xác nhận: TONG-HOP-LOGIC-BAC-SI.md mục 3.4 (M11, M12, M17..M21, M36), không đổi.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { useVisitWork, visitFooter, visitRecords } from '@/components/wound/WoundSets';
import { useActivityDay } from '@/components/base/ActivityHeading';
import { ClosureActions, useClosure } from '@/components/wound/ClosureActions';
import { PendingAssessment } from '@/components/wound/DoctorVisit';
import { ChangeSummary, PhotoPair } from '@/components/images/PhotoPair';
import { WoundPlanCard } from '@/components/plan/PlanCard';
import { Text } from '@/components/base/Text';
import { useWoundVisits, VisitAreaChart, VisitHistory } from '@/components/wound/WoundVisits';
import { recordDay } from '@/lib/roles/activityGroups';
import { areaMethodText } from '@/lib/wound/areaLabel';
import { draftsOf } from '@/lib/assessment/evaluationDraft';
import { formatAreaDisplay } from '@/lib/naming';
import { areaStats, compareText } from '@/lib/wound/visits';
import { localDay } from '@/lib/plan/course';
import { pairDay, changeLine, firstAndLatest } from '@/lib/wound/woundPage';
import { FormPrompt } from '@/components/base/FormPrompt';
import { ReasonSheet, RevisitSheet, UndoNotice } from '@/components/wound/RecordParts';
import { activeEndEvent, END_REASON_SUGGESTIONS, endWoundBlocker } from '@/lib/wound/tracking';
import { MoreMenu, type MenuItem } from '@/components/base/MoreMenu';
import {
  Card,
  Chip,
  Disclosure,
  Empty,
  Header,
  InfoRow,
  Notice,
  Screen,
  StatusChip,
  TextLink,
  MainCard,
} from '@/components/base/ui';
import {
  answerText,
  latestForm,
  missingCount,
  outcomeQuestions,
  visibleQuestions,
  woundQuestions,
} from '@/lib/assessment/clinicalQuestions';
import { causeText } from '@/lib/assessment/clinicalCatalog';
import { fmtDate, fmtDateTime, imageCode, PLAN_STATUS, WOUND_STATUS } from '@/lib/format';
import { isOpenStatus, protocolsOfWound } from '@/lib/plan/planLifecycle';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import { features } from '@/lib/variant';
import { CARE_STATUS, lastExams, revisitFlagged, woundCareStatus, woundDeleteBlocker } from '@/lib/wound/woundStatus';
import { onsetText } from '@/lib/wound/woundSites';
import { C, space } from '@/theme';
import { WOUND } from '@/theme.status';

const byCapture = (a: WoundImage, b: WoundImage) =>
  (a.captureDate || a.uploadDate).localeCompare(b.captureDate || b.uploadDate) || a.id.localeCompare(b.id);

export function DoctorWound({ patient: p, wound: w }: { patient: Patient; wound: Wound }) {
  const { data, me, server, setWoundRevisit, deleteWound, endWoundTracking, reopenWoundTracking } = useStore();
  const { imagesOf, account } = useLookups();
  // Kết thúc theo dõi, mở lại (lý do bắt buộc) và thông báo Hoàn tác ngay sau khi kết thúc.
  const [endOpen, setEndOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  // Mở sẵn khi có từ hai lần đo; một điểm thì biểu đồ không nói thêm gì.
  const [chartShown, setChart] = useState<boolean>();
  const [undo, setUndo] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const archived = !!p.archivedAt;
  const canEdit = p.doctorId === me?.id && !archived;
  const exams = lastExams(data);
  const careKey = woundCareStatus(w, data.plans, exams);
  // Đã có lần khám mới sau lúc đặt thì dấu hết hiệu lực, đặt lại được.
  const flagged = revisitFlagged(w, exams);
  const [revisitOpen, setRevisitOpen] = useState(false);
  const care = CARE_STATUS[careKey];
  const images = [...imagesOf(w.id)].sort(byCapture);
  const views = protocolsOfWound(data.plans, p.id, w.id);
  const open = views.find((v) => isOpenStatus(v.current.status));
  const deleteWhy = woundDeleteBlocker(w.id, data);
  const retakes = images.filter((i) => i.retakeRequested);
  const endWhy = endWoundBlocker(w, data.plans);
  const ended = w.status === 'closed' ? activeEndEvent(data.trackingEvents, w.id) : undefined;
  const askEnd = () => (endWhy ? notify('Chưa kết thúc theo dõi được', endWhy) : setEndOpen(true));
  const { markHealed } = useClosure(w.id);
  const undoEnd = async () => {
    if (undoBusy) return;
    setUndoBusy(true);
    try {
      await reopenWoundTracking({ woundId: w.id, reason: 'Hoàn tác ngay sau khi kết thúc theo dõi' });
      setUndo(false);
    } catch (e) {
      notify('Chưa hoàn tác được', e instanceof Error ? e.message : String(e));
    } finally {
      setUndoBusy(false);
    }
  };

  // Câu hỏi một lần của vết và kết cục.
  const profile = latestForm(data, { kind: 'wound', patientId: p.id, woundId: w.id })?.answers;
  const outcome = latestForm(data, { kind: 'outcome', patientId: p.id, woundId: w.id })?.answers;
  const openForm = (kind: 'wound' | 'outcome') =>
    router.push({ pathname: '/clinical-form', params: { kind, id: w.id } });
  const profileLeft = missingCount(woundQuestions(w), profile);

  const menu: MenuItem[] = canEdit
    ? [
        {
          label: 'Sửa vị trí',
          icon: 'create-outline',
          testID: 'menu-sua-vi-tri',
          onPress: () => router.push({ pathname: '/wound-edit/[id]', params: { id: w.id } }),
        },
        // Sửa nguyên nhân sau; nguyên nhân cũ vào lịch sử, đánh giá cũ không đổi.
        {
          label: w.cause ? 'Sửa nguyên nhân' : 'Ghi nguyên nhân',
          icon: 'git-branch-outline',
          testID: 'menu-sua-nguyen-nhan',
          onPress: () => router.push({ pathname: '/wound-cause/[id]', params: { id: w.id } }),
        },
        {
          label: 'Phân loại vết',
          icon: 'clipboard-outline',
          testID: 'menu-phan-loai',
          onPress: () => openForm('wound'),
        },
        {
          label: 'Ghi kết cục',
          icon: 'checkmark-done-outline',
          testID: 'menu-ket-cuc',
          onPress: () => openForm('outcome'),
        },
        ...(w.status !== 'closed' || flagged
          ? [
              {
                label: flagged ? 'Bỏ "Cần tái khám"' : 'Đặt "Cần tái khám"',
                icon: 'flag-outline' as const,
                testID: 'menu-tai-kham',
                onPress: () => {
                  if (!flagged) {
                    setRevisitOpen(true);
                    return;
                  }
                  setWoundRevisit(w.id, false).catch((e) =>
                    notify('Chưa lưu được', e instanceof Error ? e.message : String(e)),
                  );
                },
              },
            ]
          : []),
        // Máy chủ chưa có chỗ ghi hai lần xác nhận liền nên chỉ hiện với hồ sơ trên máy.
        ...(w.status === 'active' && !server
          ? [
              {
                label: 'Đánh dấu đã liền',
                icon: 'checkmark-circle-outline' as const,
                testID: 'menu-da-lanh',
                onPress: markHealed,
              },
            ]
          : []),
        ...(w.status === 'closed'
          ? [
              {
                label: 'Mở lại theo dõi',
                icon: 'arrow-undo-outline' as const,
                testID: 'menu-mo-lai',
                onPress: () => setReopenOpen(true),
              },
            ]
          : []),
        ...(w.status !== 'closed'
          ? [
              {
                label: 'Kết thúc theo dõi',
                icon: 'archive-outline' as const,
                testID: 'menu-ket-thuc-theo-doi',
                onPress: askEnd,
              },
            ]
          : []),
        ...(!deleteWhy && !server
          ? [
              {
                label: 'Xóa vết nhập sai',
                icon: 'trash-outline' as const,
                danger: true,
                testID: 'menu-xoa-vet',
                onPress: () =>
                  confirmDanger(
                    `Xóa vết thương?`,
                    `${doctorWoundName(w, data)} chưa có ảnh, phác đồ hay phiên điều trị.\nThao tác được ghi vào nhật ký và không thể hoàn tác.`,
                    async () => {
                      try {
                        await deleteWound(w.id);
                        success('Đã xóa vết thương');
                        router.back();
                      } catch (e) {
                        notify('Chưa xóa được', e instanceof Error ? e.message : String(e));
                      }
                    },
                    'Xóa vết',
                  ),
              },
            ]
          : []),
      ]
    : [];

  const today = useActivityDay();
  const { visits, loose, images: shots } = useWoundVisits(w);
  const { choices, first, latest } = firstAndLatest(visits, shots);
  const work = useVisitWork(w, latest?.visit ?? visits[visits.length - 1]);
  const topAction = visitFooter(work, canEdit && w.status !== 'closed', true);
  const location = doctorWoundName(w, data);

  const details = () => (
    <Disclosure title="Chi tiết vết thương" icon="information-circle-outline" initiallyOpen>
      <View testID="chi-tiet-vet" style={{ paddingBottom: space.s }}>
        <InfoRow label="Trạng thái vết" value={WOUND_STATUS[w.status].label} />
        <InfoRow label="Vị trí" value={location} />
        <InfoRow label="Nguyên nhân" value={causeText(w.cause)} />
        {w.onsetDate || w.onsetUnknown ? (
          <InfoRow label="Ngày xuất hiện" value={w.onsetUnknown ? 'Không rõ ngày' : onsetText(w.onsetDate)} />
        ) : null}
        {profile
          ? woundQuestions(w)
              .filter((q) => profile[q.id] !== undefined)
              .map((q) => <InfoRow key={q.id} label={q.label} value={answerText(q, profile[q.id])} />)
          : null}
        {outcome
          ? visibleQuestions(outcomeQuestions(), outcome)
              .filter((q) => outcome[q.id] !== undefined)
              .map((q) => <InfoRow key={q.id} label={q.label} value={answerText(q, outcome[q.id])} />)
          : null}
        {w.group && !w.cause ? <InfoRow label="Nhóm vết thương đã ghi" value={w.group} /> : null}
        <InfoRow label="Ngày ghi nhận" value={fmtDate(w.startDate)} />
        {features.plan && <InfoRow label="Phác đồ" value={open ? PLAN_STATUS[open.current.status].label : 'Chưa có'} />}
        {flagged ? <InfoRow label='Đặt "Cần tái khám"' value={fmtDateTime(w.revisitAt!)} /> : null}
        {flagged && w.revisitDate ? <InfoRow label="Ngày hẹn tái khám" value={fmtDate(w.revisitDate)} /> : null}
        <InfoRow label="Bác sĩ phụ trách" value={data.accounts.find((a) => a.id === p.doctorId)?.name ?? 'Chưa có'} />
      </View>
    </Disclosure>
  );
  const careChip = features.plan ? careKey !== 'treating' : careKey === 'revisit' || careKey === 'ended';
  const history: MenuItem = {
    label: 'Xem toàn bộ lịch sử',
    icon: 'time-outline',
    testID: 'menu-lich-su',
    onPress: () => router.push({ pathname: '/wound-history/[woundId]', params: { woundId: w.id } }),
  };
  const stats = areaStats(visits);
  const measured = visits.filter((v) => v.areaCm2 !== null).length;
  const chart = chartShown ?? measured >= 2;
  const openVisit = (key: string, anh?: string) =>
    router.push({
      pathname: '/visits/[visitKey]',
      params: { visitKey: key, patientId: p.id, woundId: w.id, ...(anh ? { anh } : {}) },
    });
  const side = (s: NonNullable<typeof latest>, label: string) => ({
    image: s.primary,
    label,
    area: s.visit.areaCm2 == null ? 'Chưa đo' : formatAreaDisplay(s.visit.areaCm2),
    onPress: () => openVisit(s.visit.key, s.primary.id),
  });
  const latestDay = latest && recordDay(latest.visit.date, today);
  // Phiếu nháp không gắn với lần khám nào trong danh sách (ví dụ nháp trên bộ ảnh đã thay) vẫn phải có chỗ mở.
  const listed = new Set(visits.map((v) => visitRecords(data, me?.id, w, v).draft?.id));
  const strayDrafts = canEdit ? draftsOf(data, w.id, me?.id).filter((d) => !listed.has(d.id)) : [];
  const showChips = careChip || w.status === 'awaiting_closure' || flagged || retakes.length > 0;

  return (
    <Screen
      topAction={topAction}
      rememberScroll={w.id}
      header={
        <Header
          help="wound"
          back
          title="Vết thương"
          identity={{ patient: p, location }}
          subtitleTestID="dong-benh-nhan"
          rightInline
          right={
            <MoreMenu title="Vết thương" testID="menu-vet" items={[history, ...menu]}>
              {details}
            </MoreMenu>
          }
        />
      }
    >
      <View testID="trang-vet-thuong" style={{ gap: space.l }}>
        {archived && (
          <Notice icon="archive-outline" tone="gray">
            Hồ sơ đã lưu trữ, chỉ xem.
          </Notice>
        )}
        {undo && w.status === 'closed' ? (
          <UndoNotice
            text={`Đã kết thúc theo dõi ${location}.`}
            busy={undoBusy}
            onUndo={() => void undoEnd()}
            onClose={() => setUndo(false)}
          />
        ) : null}
        {ended ? (
          <View testID="da-ket-thuc-theo-doi">
            <Notice
              tone="gray"
              icon="archive-outline"
            >{`Kết thúc theo dõi ${fmtDateTime(ended.at)} bởi ${account(ended.by)?.name ?? ended.by}. Lý do: ${ended.reason}${ended.note ? `. Ghi chú: ${ended.note}` : ''}.`}</Notice>
          </View>
        ) : null}
        {showChips ? (
          <View testID="tong-quan-vet" style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
            {(features.plan || careChip) && <Chip label={care.label} tone={care.tone} icon="medkit-outline" />}
            {w.status === 'awaiting_closure' && (
              <StatusChip status={WOUND[w.status]} label={WOUND_STATUS[w.status].label} />
            )}
            {flagged && careKey !== 'revisit' && <Chip label="Cần tái khám" tone="amber" icon="flag-outline" />}
            {flagged && w.revisitDate ? (
              <Chip label={`Hẹn ${fmtDate(w.revisitDate)}`} tone="amber" icon="calendar-outline" />
            ) : null}
            {retakes.length > 0 && (
              <Pressable
                accessibilityRole="button"
                hitSlop={10}
                onPress={() =>
                  inform(
                    `Đã yêu cầu chụp lại ${retakes.length} ảnh`,
                    retakes.map((im) => `${imageCode(im.id)}: ${im.retakeRequested}`).join('\n'),
                  )
                }
              >
                <Chip icon="camera-reverse-outline" tone="amber" label={`Chụp lại ${retakes.length} ảnh`} />
              </Pressable>
            )}
          </View>
        ) : null}
        {canEdit && (
          <RevisitSheet
            visible={revisitOpen}
            target={`${patientTitle(p)} · ${location}`}
            today={localDay()}
            onClose={() => setRevisitOpen(false)}
            onConfirm={(date) => setWoundRevisit(w.id, true, date)}
          />
        )}
        {canEdit && (
          <ReasonSheet
            visible={endOpen}
            testID="hop-ket-thuc-theo-doi"
            title="Kết thúc theo dõi?"
            target={`${patientTitle(p)} · ${location}`}
            consequence={`Vết thương này ngừng nhận ảnh và phiếu mới cho tới khi mở lại. Ảnh, số đo và lịch sử vẫn xem được. Các vết khác trong hồ sơ không thay đổi.`}
            suggestions={END_REASON_SUGGESTIONS}
            withNote
            confirmLabel="Kết thúc theo dõi"
            onClose={() => setEndOpen(false)}
            onConfirm={async (reason, note) => {
              await endWoundTracking({ woundId: w.id, reason, ...(note ? { note } : {}) });
              setUndo(true);
            }}
          />
        )}
        {canEdit && (
          <ReasonSheet
            visible={reopenOpen}
            testID="hop-mo-lai-theo-doi"
            title="Mở lại theo dõi?"
            target={`${patientTitle(p)} · ${location}`}
            consequence="Vết trở về đúng trạng thái trước khi kết thúc và nhận lại ảnh, phiếu mới. Thao tác được ghi vào lịch sử."
            confirmLabel="Mở lại theo dõi"
            onClose={() => setReopenOpen(false)}
            onConfirm={async (reason) => {
              await reopenWoundTracking({ woundId: w.id, reason });
            }}
          />
        )}

        {canEdit && (w.status === 'closed' || !server) ? (
          <ClosureActions wound={w} onEndTracking={askEnd} onReopen={() => setReopenOpen(true)} />
        ) : null}
        <PendingAssessment wound={w} canEdit={canEdit} />

        <MainCard
          testID="tien-trien-vet"
          photo={
            latest ? (
              <PhotoPair
                items={[
                  ...(first ? [side(first, `Lần đầu, ${pairDay(recordDay(first.visit.date, today), today)}`)] : []),
                  side(latest, latestDay === 'Hôm nay' ? latestDay : `Gần nhất, ${pairDay(latestDay ?? '', today)}`),
                ]}
              />
            ) : (
              <Empty icon="image-outline" text="Chưa có ảnh vết thương." />
            )
          }
        >
          {visits.length ? (
            <View style={{ gap: space.s }}>
              <ChangeSummary
                line={changeLine(
                  (latest?.visit ?? visits[visits.length - 1])!,
                  latest ? first?.visit : visits.length > 1 ? visits[0] : undefined,
                )}
                visits={visits}
                expanded={chart}
                onToggle={() => setChart(!chart)}
                notes={[areaMethodText((latest?.visit ?? visits[visits.length - 1])?.areaMethod)]}
              />
              {chart ? (
                <View testID="dien-bien-dien-tich" style={{ gap: space.s }}>
                  <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700' }}>
                    Diện tích (cm²)
                  </Text>
                  <VisitAreaChart visits={visits} patientId={p.id} />
                  {stats.previous && measured > 2 ? (
                    <InfoRow label="So với lần đo trước" value={compareText(stats.previous)} />
                  ) : null}
                </View>
              ) : null}
              {choices.length > 1 ? (
                <TextLink
                  label="So sánh hai lần khám"
                  onPress={() =>
                    router.push({
                      pathname: '/compare/[woundId]',
                      params: {
                        woundId: w.id,
                        kieu: 'lan-kham',
                        truoc: choices[1].primary.id,
                        sau: choices[0].primary.id,
                      },
                    })
                  }
                />
              ) : null}
            </View>
          ) : null}
        </MainCard>

        {features.plan && <WoundPlanCard patient={p} wound={w} />}
        <FormPrompt
          testID="ghi-phan-loai"
          label="Phân loại vết"
          left={canEdit ? profileLeft : 0}
          onPress={() => openForm('wound')}
        />

        {visits.length || strayDrafts.length || loose.patientSent.length || loose.unassigned.length ? (
          <Card testID="cac-lan-kham" style={{ paddingVertical: space.s }}>
            {strayDrafts.map((d) => (
              <TextLink
                key={d.id}
                label={`Phiếu nháp lưu ${recordDay(d.updatedAt, today).toLowerCase()}`}
                onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: d.id } })}
              />
            ))}
            <VisitHistory patient={p} wound={w} visits={visits} loose={loose} />
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}
