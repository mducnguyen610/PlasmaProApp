import { confirmDanger, notify, success } from '@/lib/dialog';
import { woundShortName } from '@/lib/woundLocation';
import { doctorWoundName } from '@/lib/woundIdentity';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { FlatRows } from '@/components/Lead';
import { Text } from '@/components/Text';

import { QuestionList } from '@/components/assessment/QuestionList';
import { DoseRows, PhaseList } from '@/components/CourseCard';
import { NoAccess, useCanView } from '@/components/Guard';
import { PlanAckCard } from '@/components/PlanAckCard';
import { doseLine, NextSession, ProgressLine, WeekCard } from '@/components/PlanWeek';
import { usePatientToday } from '@/components/TodaySessions';
import { weekDays, weekOf } from '@/lib/planWeek';
import { scheduleItems } from '@/lib/sessionSchedule';
import { needsPatientAck, newestPlanFirst, openProtocolId, planPhotoCandidates } from '@/lib/planVersion';
import { planDraftOf } from '@/lib/planCard';
import { PlanEligibility, SessionHistoryCard } from '@/components/PlanManage';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { CheckRow } from '@/components/Consent';
import { PLAN } from '@/theme.status';
import { BottomActionBar, Button, Card, Chip, Choices, Disclosure, Empty, Field, FoldCard, Header, InfoRow, MainCard, Muted, Notice, Screen, Section, StepRow, TextLink, StatusChip } from '@/components/ui';
import { answerText, cleanAnswers, latestForm, planCautions, planQuestions, problemsOf, type Answers } from '@/lib/clinicalQuestions';
import { CAPABILITIES, SIM_MODEL, capabilitiesFor, modeLabel } from '@/lib/device/capabilities';
import { addDays, courseProgress, dayDiff, DEFAULT_REVIEW_DAY, fmtDuration, localDay, phaseLabel, phasesOf, sessionsForWound, suggestDurationSec } from '@/lib/course';
import { fmtDate, fmtDateTime, maskDateInput, PLAN_STATUS } from '@/lib/format';
import { dayLong, dayPast, dayShort } from '@/lib/patientDate';
import { parseEveryDays, reviewDaysInput, reviewScheduleText } from '@/lib/reviewCycle';
import { isOpenStatus } from '@/lib/planLifecycle';
import { effectiveChecks, reusableChecks } from '@/lib/planChecks';
import { reconciledThrough } from '@/lib/patientSessions';
import { useDraftState } from '@/components/server/ServerDrafts';
import { useLookups, useStore } from '@/lib/store';
import type { CoursePhase, PhasePattern, PlanStatus, TreatmentPlan, Wound } from '@/lib/types';
import { C, numeric, radius, space, T } from '@/theme';
import { isStampMethod } from '@/lib/areaLabel';
import { withStampAreas } from '@/lib/stampArea';

// Điều xảy ra khi lưu với từng trạng thái; nội dung theo quy tắc lưu hiện có (đợt "Đang áp dụng" cần mức, thời gian và xác nhận).
const STATUS_EFFECT: Record<PlanStatus, string> = {
  draft: 'Bản nháp chỉ bác sĩ thấy. Bệnh nhân chưa nạp được.',
  scheduled: 'Phiên bản cũ vẫn có hiệu lực đến ngày áp dụng phiên bản mới.',
  active: 'Để áp dụng, bác sĩ cần đặt mức năng lượng, thời gian điều trị và xác nhận. Sau khi lưu, bệnh nhân có thể nạp phác đồ vào máy.',
  paused: 'Phác đồ đang tạm dừng. Bệnh nhân không nạp được cho tới khi bác sĩ tiếp tục phác đồ.',
  expired: 'Phác đồ đã qua ngày kết thúc. Bệnh nhân không điều trị được cho tới khi bác sĩ gia hạn.',
  ended: 'Phác đồ đã kết thúc. Bệnh nhân không nạp được nữa.',
};

const toVn = (iso: string) => (iso ? fmtDate(iso) : '');
const fromVn = (s: string) => {
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};
const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));
const END_REASON = { healed: 'Đã liền thương', stopped: 'Dừng theo chỉ định', no_progress: 'Không cải thiện', other: 'Khác' } as const;
const PATTERNS: { value: PhasePattern; label: string }[] = [
  { value: 'daily', label: 'Mỗi ngày' },
  { value: 'every_n_days', label: 'Cách vài ngày' },
  { value: 'n_per_week', label: 'Vài buổi mỗi tuần' },
];

/** Bước của biểu mẫu phác đồ. */
const INFO = 0, CHECK = 1, DOSE = 2, REVIEW = 3;
const STEP_NAME = ['Lịch', 'Trước khi kê', 'Liều', 'Xem lại'];

/** 27/12/2026: một dòng của màn đổi thông số: tên, giá trị đang dùng; chạm thì mở ô nhập ngay dưới dòng. */
function PlanRow({ label, value, note, changed, open, first, onPress, a11y, testID, children }: {
  label: string; value: string; note?: string; changed?: boolean; open: boolean; first?: boolean; onPress: () => void; a11y: string; testID: string; children?: ReactNode;
}) {
  return <View testID={testID} style={{ borderTopWidth: first ? 0 : 1, borderTopColor: C.divider }}>
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${open ? 'Thu gọn' : 'Đổi'} ${a11y}`} accessibilityState={{ expanded: open }} aria-expanded={open}
      style={({ pressed }) => ({ minHeight: 52, paddingVertical: space.xs, flexDirection: 'row', alignItems: 'center', gap: space.s, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ flexShrink: 1, color: C.textSoft }}>{label}</Text>
      <View style={{ flexGrow: 1, flexShrink: 1, alignItems: 'flex-end' }}>
        <Text style={[numeric, { textAlign: 'right', fontWeight: '700', color: changed ? C.amber : C.text }]}>{value}</Text>
        {note ? <Text style={[numeric, { textAlign: 'right', color: C.textSoft, fontSize: T.small }]}>{note}</Text> : null}
      </View>
      <Ionicons name={open ? 'chevron-up' : 'chevron-forward'} size={18} color={C.textSoft} />
    </Pressable>
    {open && children ? <View style={{ gap: space.s, paddingBottom: space.m }}>{children}</View> : null}
  </View>;
}

/** Câu trả lời lúc kê của một phiên bản, hoặc của phiên bản trước mà nó dùng lại. Phiên bản trước 26/12/2026 không có. */
function CheckRows({ plan }: { plan: TreatmentPlan }) {
  const { data } = useStore();
  const checks = effectiveChecks(plan, data.plans)?.checks;
  return checks ? <>{plan.checksFrom !== undefined && <InfoRow label="Trước khi kê" value={`Dùng câu trả lời ở phiên bản ${plan.checksFrom}`} />}{planQuestions(undefined).filter((q) => checks[q.id] !== undefined).map((q) => <InfoRow key={q.id} label={q.label} value={answerText(q, checks[q.id])} />)}</> : null;
}

function PlanDetails({ plan, editorName }: { plan: TreatmentPlan; editorName?: string }) {
  return (
    <>
      <PhaseList plan={plan} />
      <DoseRows plan={plan} />
      {plan.minIntervalMin != null && <InfoRow label="Giãn cách giữa hai lần" value={`${plan.minIntervalMin} phút`} />}
      <InfoRow label="Ngày dự kiến xem lại phác đồ" value={fmtDate(plan.endDate)} />
      <InfoRow label="Mốc xem lại hiệu quả" value={`Ngày thứ ${plan.reviewAtDay ?? DEFAULT_REVIEW_DAY}`} />
      {plan.endReason && <InfoRow label="Lý do kết thúc" value={END_REASON[plan.endReason]} />}
      <InfoRow label="Lịch tái khám" value={plan.reviewSchedule || '—'} />
      <CheckRows plan={plan} />
      {plan.notes ? <Muted>Ghi chú: {plan.notes}</Muted> : null}
      <Muted>Sửa bởi {editorName ?? '—'} lúc {fmtDateTime(plan.editedAt)} · Lý do: {plan.reason || '—'}</Muted>
      <Chip label={plan.confirmed ? 'Bác sĩ đã xác nhận' : 'Chưa xác nhận'} tone={plan.confirmed ? 'green' : 'gray'} />
    </>
  );
}

/**
 * Phác đồ của bệnh nhân (26/12/2026): buổi tiếp theo là chữ lớn nhất, rồi tuần này và tiến độ. Lịch cả đợt, thông số và tái khám mở khi cần.
 * Không hiện lý do sửa phác đồ. Chỉ hiển thị giá trị bác sĩ đã xác nhận.
 */
function PatientPlanCard({ plan, editorName, wound, patientId }: { plan: TreatmentPlan; editorName?: string; wound: Wound; patientId: string }) {
  const { data } = useStore();
  const { sessionsOfPatient } = useLookups();
  const today = localDay();
  const sessions = sessionsOfPatient(patientId);
  const recon = reconciledThrough();
  const progress = courseProgress(plan, sessionsForWound(sessions, wound.id), today, recon);
  const week = weekOf(today);
  const items = scheduleItems({ plans: data.plans, wounds: [wound], patientId, sessions, changes: data.sessionChanges ?? [], live: data.liveSessions, today, from: week[0], to: addDays(today, 60), confirmedOnly: true, reconciledThrough: recon });
  const next = items.find((x) => x.date >= today && (x.status === 'upcoming' || x.status === 'due_today' || x.status === 'running'));
  const task = usePatientToday(patientId).find((t) => t.item.woundId === wound.id && (t.step === 'read' || t.step === 'load') && !t.reason);
  const current = phasesOf(plan).findIndex((ph) => ph.from <= today && today <= ph.to);
  return <>
    {plan.status !== 'active' && <Notice tone="amber">{`Phác đồ ${PLAN_STATUS[plan.status].label.toLowerCase()}.`}</Notice>}
    {plan.status === 'active' && next && <NextSession date={next.date} today={today} detail={doseLine(plan)}
      action={next.date === today && task ? { label: 'Chuẩn bị điều trị', onPress: () => router.push({ pathname: '/connect-device', params: { woundId: wound.id, planId: task.item.versionId ?? '', date: task.item.date } }) } : undefined} />}
    <WeekCard days={weekDays(items, today)} today={today}>
      <ProgressLine done={progress.done} total={progress.total} end={dayShort(plan.endDate, today)} />
    </WeekCard>
    {plan.notes ? <Section title="Ghi chú của bác sĩ"><Text style={{ color: C.text }}>{plan.notes}</Text></Section> : null}
    <FlatRows testID="chi-tiet-phac-do">
      <Disclosure title="Lịch cả phác đồ" summary={`${dayShort(plan.startDate, today)} đến ${dayShort(plan.endDate, today)}`}>
        <PhaseList plan={plan} current={current >= 0 ? current : undefined} />
      </Disclosure>
      <Disclosure title="Tái khám" summary={plan.reviewSchedule || `Bác sĩ xem lại ${dayShort(plan.endDate, today)}`}>
        <InfoRow label="Lịch tái khám" value={plan.reviewSchedule || 'Chưa có'} />
        <InfoRow label="Bác sĩ xem lại phác đồ" value={dayLong(plan.endDate, today)} />
        {plan.endReason && <InfoRow label="Lý do kết thúc" value={END_REASON[plan.endReason]} />}
      </Disclosure>
      <Disclosure title="Thông số điều trị" summary={doseLine(plan)}>
        <DoseRows plan={plan} />
        {plan.minIntervalMin != null && <InfoRow label="Giãn cách giữa hai lần" value={`${plan.minIntervalMin} phút`} />}
        <InfoRow label="Bác sĩ cập nhật" value={`${editorName ?? 'Chưa rõ'}, ${dayPast(localDay(plan.editedAt), today)}`} />
      </Disclosure>
    </FlatRows>
  </>;
}

/**
 * Stage 9A (bố cục riêng B06): tóm tắt phiên bản đang so sánh (đang áp dụng, hoặc gần nhất) đặt trên biểu mẫu,
 * để bác sĩ thấy lịch và liều hiện hành trước khi lập phiên bản mới. Chỉ hiển thị giá trị đã lưu, không suy ra giá trị thiếu.
 */
// 02/12/2026 (tối ưu 22 màn, màn 19): phiên bản đang áp dụng thu thành một khối có dòng tóm tắt (phiên bản, trạng thái, liều);
// các giai đoạn, mốc xem lại và chi tiết (lịch tái khám, ghi chú, người sửa) mở khi cần. Biểu mẫu phiên bản mới là trọng tâm của màn.
function CurrentPlanSummary({ plan, title, editorName }: { plan: TreatmentPlan; title: string; editorName?: string }) {
  const dose = [
    plan.doseLevel != null ? `Mức ${plan.doseLevel}` : 'Chưa đặt mức',
    plan.treatmentMode ? modeLabel(plan.treatmentMode) : null,
    plan.durationSec != null ? `${fmtDuration(plan.durationSec)}/lần` : 'chưa đặt thời gian',
    `${plan.sessionsPerDay ?? 1} lần/buổi`,
  ].filter(Boolean).join(' · ');
  return (
    <Card style={{ paddingVertical: space.s }} testID="b06-dang-ap-dung">
      <Disclosure title={`${title} · Phiên bản ${plan.version}`} summary={dose} below={plan.status === 'active' ? undefined : <StatusChip status={PLAN[plan.status]} label={PLAN_STATUS[plan.status].label} />}>
        <View style={{ gap: space.s, paddingBottom: space.s }}>
          {phasesOf(plan).map((ph, i) => (
            <Text key={i} style={{ color: C.textBody }}>{`${i + 1}. ${phaseLabel(ph)}, ${fmtDate(ph.from)} đến ${fmtDate(ph.to)}`}</Text>
          ))}
          <Text style={{ color: C.textSoft, fontSize: T.small }}>{`Xem lại hiệu quả ngày thứ ${plan.reviewAtDay ?? DEFAULT_REVIEW_DAY} · ${plan.confirmed ? 'Bác sĩ đã xác nhận' : 'Chưa xác nhận'}`}</Text>
          <PlanDetails plan={plan} editorName={editorName} />
        </View>
      </Disclosure>
    </Card>
  );
}

/** Một dòng của bảng kiểm tra (R-02): giá trị phiên bản đang so sánh và giá trị sắp lưu. Chỉ hiển thị, không tạo giá trị thiếu. */
interface ReviewRow { label: string; before?: string; after: string; step: number }
// Khoảng ngày gọn cho bảng: bỏ năm ở ngày đầu khi cùng năm với ngày cuối.
const range = (from: string, to: string) => (from.slice(6) === to.slice(6) && from.length === 10 ? `${from.slice(0, 5)}–${to}` : `${from || '?'}–${to || '?'}`);
const phaseText = (p: CoursePhase) => `${phaseLabel(p)}, ${range(fmtDate(p.from), fmtDate(p.to))}`;

interface PhaseDraft { from: string; to: string; pattern: PhasePattern; n: string }
const toDraft = (p: CoursePhase): PhaseDraft => ({ from: toVn(p.from), to: toVn(p.to), pattern: p.pattern, n: String(p.n) });

// BS07 – Đợt điều trị theo vết thương: giai đoạn, liều theo mức + thời gian, phiên bản có lý do (đặc tả 7.1).
export default function Plan() {
  const { patientId, woundId: woundParam } = useLocalSearchParams<{ patientId: string; woundId?: string }>();
  const { woundsOf } = useLookups();
  const wounds = woundsOf(patientId);
  const [woundId, setWoundId] = useState(woundParam ?? wounds.find((w) => w.status === 'active')?.id ?? wounds[0]?.id ?? '');
  // Đổi vết thương thì dựng lại biểu mẫu theo đợt của vết đó.
  return <PlanBody key={woundId} patientId={patientId} woundId={woundId} setWoundId={setWoundId} woundParam={woundParam} />;
}

function PlanBody({ patientId, woundId, setWoundId, woundParam }: { patientId: string; woundId: string; setWoundId: (v: string) => void; woundParam?: string }) {
  const { width, fontScale } = useWindowDimensions();
  const stackDates = width / fontScale < 350;
  const { data, me, server, savePlan, savePlanDraft, discardPlanDraft } = useStore();
  const { patient, account, woundsOf, imagesOf, device } = useLookups();
  const p = patient(patientId);
  // Mức và chế độ chọn trong năng lực của mẫu thiết bị gán cho người bệnh; ứng dụng không tự đặt giá trị.
  // Giai đoạn B (AU-01, XN G-b): luôn khóa mức năng lượng theo bảng mức 1..5 của dòng máy, kể cả khi hồ sơ chưa được giao máy
  // hoặc mẫu máy không có trong bảng; không còn ô nhập tự do.
  const caps = capabilitiesFor(device(p?.deviceId)?.model) ?? CAPABILITIES[SIM_MODEL];
  const canView = useCanView(p);
  const wounds = p ? woundsOf(p.id) : [];
  // Giai đoạn B (AU-05): phiên bản cũ đã được gán vết thương khi đọc dữ liệu (migratePlans), không còn suy theo vị trí trong mảng.
  const plans = data.plans.filter((x) => x.patientId === patientId && x.woundId === woundId).sort(newestPlanFirst);
  const latest = plans[0];
  const lastArea = woundId ? withStampAreas(imagesOf(woundId)).reverse().find((i) => i.areaCm2 !== null && i.status === 'labeled' && i.setRole !== 'supporting') : undefined;

  // Logic chốt 25/11/2026 (mục 4.3, P4, M33): biểu mẫu 4 bước, lưu luôn là Đang áp dụng và đã xác nhận (bỏ chọn trạng thái).
  // Phiên bản mới của phác đồ đang mở có ngày bắt đầu áp dụng (M24); tới ngày đó mới thay phiên bản cũ.
  const status: PlanStatus = 'active';
  const isNewAtOpen = !openProtocolId(data.plans, patientId, woundId);
  // 09/12/2026: bản nháp biểu mẫu của chính bác sĩ cho vết này (chỉ khi lập phác đồ mới). Mở lại thì điền đúng các ô đã nhập.
  const savedDraft = isNewAtOpen && me?.role === 'doctor' && p?.doctorId === me.id && !p?.archivedAt ? planDraftOf(data, woundId, me.id) : undefined;
  const draftState = useDraftState('plan', savedDraft?.id);
  const df = (savedDraft?.form ?? {}) as Record<string, any>;
  const todayVn = toVn(localDay());
  const [title, setTitle] = useState<string>(df.title ?? (isNewAtOpen ? '' : latest?.title ?? ''));
  const [startVn, setStartVn] = useState<string>(df.startVn ?? (isNewAtOpen ? todayVn : toVn(latest?.startDate ?? '')));
  const [endVn, setEndVn] = useState<string>(df.endVn ?? (isNewAtOpen ? (latest ? toVn(addDays(localDay(), dayDiff(latest.startDate, latest.endDate))) : '') : toVn(latest?.endDate ?? '')));
  const [effVn, setEffVn] = useState(todayVn);
  const [tFrom, setTFrom] = useState<string>(df.tFrom ?? latest?.timeWindow?.from ?? '');
  const [tTo, setTTo] = useState<string>(df.tTo ?? latest?.timeWindow?.to ?? '');
  const [phases, setPhases] = useState<PhaseDraft[]>(
    Array.isArray(df.phases) ? df.phases : latest?.phases?.length && !(isNewAtOpen && latest.phases.length > 1) ? latest.phases.map(toDraft) : [{ from: toVn(latest?.startDate ?? ''), to: toVn(latest?.endDate ?? ''), pattern: latest?.phases?.[0]?.pattern ?? 'daily', n: String(latest?.phases?.[0]?.n ?? 1) }],
  );
  const [perVisit, setPerVisit] = useState<string>(df.perVisit ?? latest?.sessionsPerDay?.toString() ?? '1');
  const [gap, setGap] = useState<string>(df.gap ?? latest?.minIntervalMin?.toString() ?? '');
  const [level, setLevel] = useState<string>(df.level ?? (
    latest?.doseLevel != null && caps.energyLevels.includes(latest.doseLevel) ? latest.doseLevel.toString() : ''),
  );
  const [mode, setMode] = useState<string>(df.mode ?? (latest?.treatmentMode && caps.treatmentModes.some((m) => m.value === latest.treatmentMode) ? latest.treatmentMode : ''));
  const [duration, setDuration] = useState<string>(df.duration ?? latest?.durationSec?.toString() ?? '');
  const [spc, setSpc] = useState<string>(df.spc ?? latest?.secondsPerCm2?.toString() ?? '');
  const [reviewDay, setReviewDay] = useState<string>(df.reviewDay ?? String(latest?.reviewAtDay ?? DEFAULT_REVIEW_DAY));
  // 26/12/2026: chu kỳ tái khám chụp ảnh. Trước đây biểu mẫu chỉ chép từ phác đồ trước nên phác đồ đầu tiên không có nhắc.
  const priorReview = latest?.reviewSchedule ?? '';
  const [reviewEvery, setReviewEvery] = useState<string>(df.reviewEvery ?? parseEveryDays(priorReview)?.toString() ?? '');
  const review = reviewScheduleText(priorReview, reviewEvery);
  const [gapAtOpen] = useState(() => gap.trim() !== '');
  const [notes, setNotes] = useState<string>(df.notes ?? latest?.notes ?? '');
  // 26/12/2026: câu hỏi trước khi kê. Đổi liều hoặc tần suất thì trả lời lại, lần trước chỉ để xem (planChecks.ts).
  const [checks, setChecks] = useState<Answers>(df.checks ?? {});
  const [checkTried, setCheckTried] = useState(false);
  const [askAgain, setAskAgain] = useState(false);
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  // UX-02 (Đợt 8): dấu xác nhận chỉ ứng với bộ lịch và liều lúc bác sĩ tích. Đổi lịch hoặc liều,
  // hoặc lưu xong, thì dấu xác nhận trở về trống. Quy tắc lưu (đợt "Đang áp dụng" cần xác nhận) giữ nguyên.
  const [clearedByEdit, setClearedByEdit] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  // Nhiều giai đoạn thì mỗi giai đoạn thu thành một dòng tóm tắt; giai đoạn thiếu ngày luôn mở.
  const [openPhases, setOpenPhases] = useState<number[]>([]);
  const [step, setStep] = useState(0);
  // Sang bước khác thì về đầu trang.
  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [step]);
  // Đổi thông số: phần nào bác sĩ chạm "Đổi" thì mở ô nhập của phần đó.
  const [openParts, setOpenParts] = useState<string[]>([]);
  // Giai đoạn B (CN3 P3): ảnh căn cứ bác sĩ chọn khi lập phác đồ mới; trống thì dùng ảnh đề xuất (mới nhất).
  const [basisPick, setBasisPick] = useState('');
  // P0 SV-05, ID-05: biểu mẫu khác giá trị lúc mở (hoặc lúc vừa lưu) thì rời màn hay đổi vết thương phải hỏi trước.
  const snapshot = JSON.stringify({ title, checks, startVn, endVn, effVn, tFrom, tTo, phases, perVisit, gap, level, mode, duration, spc, reviewDay, reviewEvery, notes, reason, confirmed });
  const [initial, setInitial] = useState(snapshot);
  const dirty = snapshot !== initial;
  useDiscardGuard(dirty);
  // CR-01: lưu chờ ghi bộ nhớ xong; chặn bấm lặp trong lúc chờ để không tạo hai phiên bản.
  const saving = useRef(false);

  if (!p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;

  if (me?.role === 'patient') {
    // Bệnh nhân chỉ xem đợt đã được bác sĩ xác nhận.
    const visible = data.plans.filter((x) => x.patientId === p.id && x.confirmed && x.status !== 'draft').sort((a, b) => b.version - a.version);
    // UX-20 (Đợt 11): mỗi vết thương một thẻ, mỗi thẻ là phiên bản mới nhất bệnh nhân được xem của vết đó (trước đây chỉ một thẻ cho mọi vết).
    const perWound = wounds
      .map((w) => ({ w, plan: visible.find((x) => x.woundId === w.id) }))
      .filter((x): x is { w: (typeof wounds)[number]; plan: TreatmentPlan } => !!x.plan);
    // Giai đoạn 5 giao diện theo tác vụ: mở từ N03 hoặc N05 kèm woundId thì chỉ hiện đợt của vết đó (vết phải thuộc chính bệnh nhân).
    // Mở không kèm woundId (lối vào cũ) vẫn hiện mọi vết như trước.
    const only = woundParam ? perWound.filter((x) => x.w.id === woundParam) : [];
    const shown = only.length ? only : perWound;
    const single = shown.length === 1 ? shown[0].w : undefined;
    return (
      <Screen header={<Header back help="plan" title="Phác đồ" subtitle={single ? woundShortName(single) : undefined} />}>
        {shown.length === 0 ? <Empty icon="document-text-outline" text="Chưa có phác đồ được bác sĩ xác nhận." /> : shown.map(({ w, plan }) => (
          <View key={w.id} style={{ gap: space.xl }}>
            {shown.length > 1 && <Text accessibilityRole="header" style={{ color: C.navy, fontSize: T.titleL, fontWeight: '700' }}>{woundShortName(w)}</Text>}
            {needsPatientAck(plan) && <Card><PlanAckCard plan={plan} wound={w} showDetailLink={false} /></Card>}
            <PatientPlanCard plan={plan} editorName={account(plan.editedBy)?.name} wound={w} patientId={p.id} />
          </View>
        ))}
      </Screen>
    );
  }

  // Giai đoạn B (CN1 H9): bác sĩ khác xem các phiên bản (không gồm nháp), không sửa.
  if (me?.role === 'doctor' && p.doctorId !== me.id) {
    const shown = plans.filter((x) => x.status !== 'draft');
    const w0 = wounds.find((x) => x.id === woundId);
    return (
      <Screen header={<Header back title="Phác đồ" identity={{ patient: p, location: w0 ? doctorWoundName(w0, data) : 'Chưa chọn vết thương' }} />}>
        <Notice icon="eye-outline" tone="gray">Hồ sơ do bác sĩ khác phụ trách. Chỉ xem các phiên bản đã lưu.</Notice>
        {wounds.length > 1 && <Choices<string> value={woundId} onChange={setWoundId} options={wounds.map((x) => ({ value: x.id, label: doctorWoundName(x, data) }))} />}
        {shown.length === 0 ? <Card flat><Muted>Chưa có phiên bản nào.</Muted></Card> : shown.map((x) => (
          <Card key={x.id} style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <Text style={{ flex: 1, fontWeight: '700', color: C.text }}>Phiên bản {x.version}</Text>
              <StatusChip status={PLAN[x.status]} label={PLAN_STATUS[x.status].label} />
            </View>
            <PlanDetails plan={x} editorName={account(x.editedBy)?.name} />
          </Card>
        ))}
        {woundId && <SessionHistoryCard woundId={woundId} />}
      </Screen>
    );
  }

  const checkQuestions = planQuestions(wounds.find((x) => x.id === woundId));
  const factors = latestForm(data, { kind: 'patient', patientId: p.id });
  const suggestion = suggestDurationSec(lastArea?.areaCm2, numOrNull(spc));
  // Giai đoạn B (CN3 P2, P7): còn phác đồ mở thì lập phiên bản mới của nó; không còn thì lập phác đồ mới cho đợt khác,
  // cần ảnh căn cứ trong ngày (P1, P3). Nội dung phác đồ (lịch, liều) giữ như cũ (XN-01..05).
  const isNewProtocol = !openProtocolId(data.plans, patientId, woundId);
  // Đổi thông số: một màn cho phần cần đổi, rồi trước khi kê, rồi kiểm tra. Lập mới vẫn đủ bốn bước.
  const steps = isNewProtocol ? [INFO, CHECK, DOSE, REVIEW] : [INFO, CHECK, REVIEW];
  const nameOf = (st: number) => (!isNewProtocol && st === INFO ? 'Phần cần đổi' : STEP_NAME[st]);
  const position = steps.indexOf(step);
  const candidates = isNewProtocol ? planPhotoCandidates(data.images, woundId, localDay()) : [];
  const basisId = candidates.some((c) => c.id === basisPick) ? basisPick : candidates[0]?.id ?? '';
  const blockedNew = isNewProtocol && !candidates.length;
  // R-02 (Đợt 10): so với phiên bản đang áp dụng; chưa có thì so với phiên bản gần nhất; lần lập đầu chỉ một cột.
  const base = plans.find((x) => x.status === 'active') ?? latest;
  // Ngày gõ dở thì chưa so được, coi như đã đổi.
  const onePhase = phases.length === 1;
  const reused = isNewProtocol || askAgain ? null : reusableChecks({
    doseLevel: numOrNull(level), treatmentMode: mode || null, durationSec: numOrNull(duration), sessionsPerDay: numOrNull(perVisit), minIntervalMin: numOrNull(gap),
    startDate: fromVn(startVn) ?? '', endDate: fromVn(endVn) ?? '',
    phases: phases.map((x) => ({ from: fromVn(onePhase ? startVn : x.from) ?? '', to: fromVn(onePhase ? endVn : x.to) ?? '', pattern: x.pattern, n: Number(x.n) })),
  }, data.plans, openProtocolId(data.plans, patientId, woundId), wounds.find((x) => x.id === woundId), localDay());
  const answers = reused?.checks ?? checks;
  const cautions = planCautions(answers, factors?.answers);
  const checksLeft = reused ? 0 : Object.keys(problemsOf(checkQuestions, checks, localDay())).length;
  // Số phiên bản sắp tạo, cùng cách đánh số của savePlan (theo từng vết thương).
  const nextVersion = data.plans.filter((x) => x.patientId === patientId && (x.woundId ?? null) === (woundId ?? null)).reduce((m, x) => Math.max(m, x.version), 0) + 1;
  const dash = (v: string | null | undefined) => (v == null || v === '' ? '—' : v);
  const durText = (v: number | null | undefined) => (v == null ? '—' : fmtDuration(v));
  const draftPhase = (ph: PhaseDraft) => `${phaseLabel({ from: '', to: '', pattern: ph.pattern, n: Number(ph.n) || 1 })}, ${range(ph.from, ph.to)}`;
  const showMode = caps.treatmentModes.length > 0 || !!mode || !!base?.treatmentMode;
  // Giãn cách chỉ có nghĩa khi nhiều lần mỗi buổi. Đã có giá trị thì vẫn hiện để không lưu một số bác sĩ không thấy.
  const showGapField = Number(perVisit) > 1 || gapAtOpen || gap.trim() !== '';
  const showGap = gap.trim() !== '' || base?.minIntervalMin != null;
  const reviewRows: ReviewRow[] = [
    { label: 'Lịch', before: base ? phasesOf(base).map(phaseText).join('\n') : undefined, after: (phases.length === 1 ? [{ ...phases[0], from: startVn, to: endVn }] : phases).map(draftPhase).join('\n'), step: INFO },
    { label: 'Mức năng lượng', before: base ? dash(base.doseLevel?.toString()) : undefined, after: dash(level), step: DOSE },
    ...(showMode ? [{ label: 'Chế độ', before: base ? dash(base.treatmentMode ? modeLabel(base.treatmentMode) : null) : undefined, after: dash(mode ? modeLabel(mode) : null), step: DOSE }] : []),
    { label: 'Thời gian mỗi lần', before: base ? durText(base.durationSec) : undefined, after: durText(numOrNull(duration)), step: DOSE },
    { label: 'Số lần mỗi buổi', before: base ? `${base.sessionsPerDay ?? 1} lần` : undefined, after: perVisit.trim() ? `${perVisit.trim()} lần` : '—', step: INFO },
    ...(showGap ? [{ label: 'Giãn cách', before: base ? dash(base.minIntervalMin != null ? `${base.minIntervalMin} phút` : null) : undefined, after: dash(gap.trim() ? `${gap.trim()} phút` : null), step: INFO }] : []),
    { label: 'Tái khám chụp ảnh', before: base ? base.reviewSchedule || 'Chưa đặt' : undefined, after: review || 'Chưa đặt', step: INFO },
    { label: 'Khung giờ', before: base ? (base.timeWindow ? `${base.timeWindow.from} đến ${base.timeWindow.to}` : 'Chưa đặt') : undefined, after: tFrom.trim() && tTo.trim() ? `${tFrom.trim()} đến ${tTo.trim()}` : 'Chưa đặt', step: INFO },
    { label: 'Ghi chú', before: base ? base.notes?.trim() || 'Chưa có' : undefined, after: notes.trim() || 'Chưa có', step: INFO },
    { label: 'Mốc xem lại', before: base ? `Ngày thứ ${base.reviewAtDay ?? DEFAULT_REVIEW_DAY}` : undefined, after: reviewDay.trim() ? `Ngày thứ ${reviewDay.trim()}` : '—', step: DOSE },
  ];
  const changedRows = base ? reviewRows.filter((r) => r.before !== r.after) : [];
  const changedCount = changedRows.length;
  // Đổi thông số: chưa đổi gì thì chưa có phiên bản mới để lưu.
  const noChange = !isNewProtocol && !!base && !changedCount;
  // Phác đồ mới: mục còn thiếu đưa lên đầu bước Xem lại, chạm để tới đúng bước.
  const missing = isNewProtocol ? [
    { step: INFO, items: [!fromVn(startVn) && 'ngày bắt đầu', !fromVn(endVn) && 'ngày kết thúc'] },
    { step: DOSE, items: [!level && 'mức năng lượng', caps.treatmentModes.length > 0 && !mode && 'chế độ', !duration.trim() && 'thời gian mỗi lần'] },
    { step: CHECK, items: [checksLeft > 0 && `${checksLeft} câu trước khi kê`] },
  ].map((x) => ({ step: x.step, text: x.items.filter(Boolean).join(', ') })).filter((x) => x.text) : [];
  const togglePart = (part: string) => setOpenParts((open) => (open.includes(part) ? open.filter((x) => x !== part) : [...open, part]));
  const checkRows = reused
    ? <Muted>{`Dùng câu trả lời ở phiên bản ${reused.version}.`}</Muted>
    : checkQuestions.map((q) => <InfoRow key={q.id} label={q.label} value={answerText(q, answers[q.id])} />);
  const row = (r: ReviewRow) => <InfoRow key={r.label} label={r.label} value={r.after} />;
  const w = wounds.find((x) => x.id === woundId);
  // P0 SV-06: cùng quy tắc với savePlan: lưu "Đang áp dụng" thì mọi phiên bản đang áp dụng hoặc tạm dừng của vết này chuyển Kết thúc.
  const effIso = isNewProtocol ? fromVn(startVn) : fromVn(effVn);
  const willEnd = effIso !== null && effIso <= localDay()
    ? data.plans.filter((x) => x.patientId === patientId && (x.woundId ?? null) === (woundId ?? null) && isOpenStatus(x.status)).sort((a, b) => a.version - b.version)
    : [];
  const changeWound = (v: string) => {
    if (v === woundId) return;
    if (!dirty) { setWoundId(v); return; }
    confirmDanger('Đổi vết thương?', `Dữ liệu chưa lưu của ${w ? doctorWoundName(w, data) : 'vết thương này'} sẽ bị bỏ.`, () => setWoundId(v), 'Bỏ và đổi vết', 'Ở lại');
  };
  /** Bỏ dấu xác nhận khi lịch hoặc liều đổi (UX-02); ghi lại để báo bác sĩ ở bước Xác nhận. */
  const unconfirm = () => {
    if (confirmed) setClearedByEdit(true);
    setConfirmed(false);
  };
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); unconfirm(); };
  const editPhases = (next: PhaseDraft[]) => { setPhases(next); unconfirm(); };
  const askRemovePhase = (index: number) => confirmDanger(
    `Xóa giai đoạn ${index + 1}?`,
    phases.length === 2
      ? 'Giai đoạn còn lại sẽ áp dụng cho toàn bộ thời gian của phác đồ. Thao tác này không thể hoàn tác.'
      : 'Lịch của giai đoạn này sẽ bị xóa. Thao tác này không thể hoàn tác.',
    () => { editPhases(phases.filter((_, k) => k !== index)); setOpenPhases([]); },
    'Xóa giai đoạn',
  );
  const setPhase = (i: number, patch: Partial<PhaseDraft>) => editPhases(phases.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  // Có lỗi ở bước lịch thì mở mọi phần thu gọn để ô sai luôn trong tầm nhìn.
  const fail = (st: number, msg: string) => { setStep(st); setErr(msg); if (st === INFO) { setMoreOpen(true); setOpenPhases(phases.map((_, i) => i)); const lines = msg.split('\n').filter((x) => !x.startsWith('Bước '));
    setOpenParts([...(lines.some((x) => x.startsWith('Nhập lý do')) ? ['ly-do'] : []), ...(lines.some((x) => x.startsWith('Ngày bắt đầu áp dụng')) ? ['ap-dung'] : []),
      ...(lines.some((x) => !x.startsWith('Nhập lý do') && !x.startsWith('Ngày bắt đầu áp dụng')) ? changeParts.map((x) => x.id) : [])]); } };
  const save = async () => {
    if (saving.current) return;
    // P1-03d: cùng các câu kiểm tra như trước, nhưng gom hết lỗi; đưa về bước có lỗi đầu tiên và nêu mọi lỗi của bước đó,
    // kèm số lỗi còn ở bước khác. Mỗi giai đoạn vẫn chỉ báo lỗi đầu tiên của giai đoạn đó (thứ tự kiểm tra giữ nguyên).
    const errs: { st: number; msg: string }[] = [];
    const start = fromVn(startVn);
    const end = fromVn(endVn);
    const eff = isNewProtocol ? start : fromVn(effVn);
    if (!start || !end) errs.push({ st: INFO, msg: 'Ngày bắt đầu và ngày kết thúc theo dạng dd/mm/yyyy.' });
    else if (end < start) errs.push({ st: INFO, msg: 'Ngày kết thúc phải sau ngày bắt đầu.' });
    if (!isNewProtocol && (!eff || eff < localDay() || (end && eff > end))) errs.push({ st: INFO, msg: 'Ngày bắt đầu áp dụng theo dạng dd/mm/yyyy, từ hôm nay đến ngày kết thúc.' });
    if (!isNewProtocol && !reason.trim()) errs.push({ st: INFO, msg: 'Nhập lý do đổi thông số.' });
    if (checksLeft) { setCheckTried(true); errs.push({ st: CHECK, msg: `Còn ${checksLeft} câu trước khi kê chưa trả lời.` }); }
    const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
    if ((tFrom.trim() || tTo.trim()) && (!hhmm.test(tFrom.trim()) || !hhmm.test(tTo.trim()) || tTo.trim() <= tFrom.trim())) {
      errs.push({ st: INFO, msg: 'Khung giờ theo dạng hh:mm, giờ kết thúc sau giờ bắt đầu.' });
    }
    if (Number.isNaN(reviewDaysInput(reviewEvery))) errs.push({ st: INFO, msg: 'Số ngày giữa hai lần chụp ảnh phải là số nguyên từ 1, hoặc để trống.' });
    // Một giai đoạn: dùng đúng ngày bắt đầu và kết thúc ở bước 1. Nhiều giai đoạn: giai đoạn đầu và cuối phải khớp hai ngày đó.
    const drafts = phases.length === 1 && start && end ? [{ ...phases[0], from: toVn(start), to: toVn(end) }] : phases;
    const parsed: CoursePhase[] = [];
    let prevTo: string | null = null;
    for (const [i, ph] of drafts.entries()) {
      const from = fromVn(ph.from);
      const to = fromVn(ph.to);
      const n = ph.pattern === 'daily' ? 1 : Number(ph.n);
      const e = !from || !to ? `Giai đoạn ${i + 1}: ngày theo dạng dd/mm/yyyy.`
        : to < from ? `Giai đoạn ${i + 1}: ngày kết thúc phải sau ngày bắt đầu.`
        // Giai đoạn trước có lỗi thì không so thứ tự với nó (trước đây đã dừng ở lỗi đầu tiên).
        : i > 0 && prevTo !== null && from <= prevTo ? `Giai đoạn ${i + 1} phải bắt đầu sau giai đoạn ${i}.`
        : !Number.isInteger(n) || n < 1 || (ph.pattern === 'n_per_week' && n > 7) ? `Giai đoạn ${i + 1}: số ngày hoặc số buổi phải là số nguyên${ph.pattern === 'n_per_week' ? ' từ 1 đến 7' : ' từ 1'}.`
        : null;
      if (e) { errs.push({ st: INFO, msg: e }); prevTo = null; continue; }
      prevTo = to;
      parsed.push({ from: from!, to: to!, pattern: ph.pattern, n });
    }
    if (phases.length > 1 && start && end && parsed.length === phases.length && (parsed[0].from !== start || parsed[parsed.length - 1].to !== end)) {
      errs.push({ st: INFO, msg: 'Giai đoạn đầu bắt đầu từ ngày bắt đầu, giai đoạn cuối kết thúc ở ngày kết thúc của phác đồ.' });
    }
    const nums = [perVisit, gap, level, duration, spc, reviewDay].map(numOrNull);
    if (nums.some((n) => n !== null && (!Number.isFinite(n) || n < 0))) errs.push({ st: DOSE, msg: 'Thông số phải là số không âm.' });
    if (status === 'active' && (nums[2] === null || nums[3] === null)) errs.push({ st: DOSE, msg: 'Phác đồ đang áp dụng cần có mức năng lượng và thời gian điều trị.' });
    if (nums[2] !== null && !caps.energyLevels.includes(nums[2])) errs.push({ st: DOSE, msg: 'Chọn mức năng lượng có trên máy.' });
    if (status === 'active' && caps.treatmentModes.length > 0 && !mode) errs.push({ st: DOSE, msg: 'Phác đồ đang áp dụng cần có chế độ điều trị.' });
    if (!confirmed) errs.push({ st: REVIEW, msg: 'Bác sĩ cần xác nhận thông số và lịch trước khi lưu.' });
    if (!isNewProtocol) for (const x of errs) if (x.st === DOSE) x.st = INFO;
    if (errs.length) {
      const st = Math.min(...errs.map((e) => e.st));
      const here = errs.filter((e) => e.st === st).map((e) => e.msg);
      const other = STEP_NAME.map((_, k) => k).filter((k) => k !== st).map((k) => ({ k, n: errs.filter((e) => e.st === k).length })).filter((x) => x.n > 0);
      return fail(st, [...here, ...other.map((x) => `Bước ${nameOf(x.k)} còn ${x.n} lỗi.`)].join('\n'));
    }
    setErr(null);
    saving.current = true;
    try {
    await savePlan({
      patientId: p.id, woundId, status, phases: parsed, sessionsPerDay: nums[0] ?? 1, minIntervalMin: nums[1], targetEnergyWh: null,
      doseLevel: nums[2], treatmentMode: mode ? mode : null, durationSec: nums[3], secondsPerCm2: nums[4], areaAtStart: lastArea?.areaCm2 ?? null, reviewAtDay: nums[5] ?? DEFAULT_REVIEW_DAY,
      startDate: start!, endDate: end!, reviewSchedule: review, notes: notes.trim(), reason: reason.trim() || 'Lập phác đồ mới', confirmed,
      ...(reused ? { checksFrom: reused.version } : { checks: cleanAnswers(checkQuestions, checks) }),
      title: title.trim() || undefined, timeWindow: tFrom.trim() && tTo.trim() ? { from: tFrom.trim(), to: tTo.trim() } : undefined,
      ...(isNewProtocol ? {} : { effectiveFrom: eff! }),
      ...(isNewProtocol ? { basisImageId: basisId } : {}),
    });
    } catch (e) {
      // Lưu thất bại: giữ nguyên dữ liệu đã nhập và dấu xác nhận để bác sĩ thử lại.
      return notify('Chưa lưu được phiên bản', `${e instanceof Error ? e.message.replace(/[.\s]+$/, '') : 'Lỗi không xác định'}. Dữ liệu vẫn còn. Hãy thử lại.`);
    } finally {
      saving.current = false;
    }
    if (isNewProtocol) await discardPlanDraft(woundId).catch(() => undefined);
    setReason('');
    setChecks({});
    setCheckTried(false);
    setAskAgain(false);
    setConfirmed(false);
    setClearedByEdit(false);
    setInitial(JSON.stringify({ title, checks: {}, startVn, endVn, effVn, tFrom, tTo, phases, perVisit, gap, level, mode, duration, spc, reviewDay, reviewEvery, notes, reason: '', confirmed: false }));
    success(isNewProtocol ? 'Đã lập phác đồ' : 'Đã lưu phiên bản mới', `${eff && eff > localDay() ? `Phiên bản mới áp dụng từ ${fmtDate(eff)}. Phiên bản cũ còn hiệu lực tới ngày đó.\n` : ''}Bệnh nhân cần xác nhận đã đọc trước khi nạp phác đồ vào máy.`);
  };

  // 09/12/2026: lưu nháp biểu mẫu (chưa phải phiên bản, bệnh nhân không thấy). Thoát rồi mở lại từ thẻ vết vẫn đúng vết này.
  const saveDraft = async () => {
    try {
      await savePlanDraft({ patientId: p.id, woundId, form: { title, checks, startVn, endVn, tFrom, tTo, phases, perVisit, gap, level, mode, duration, spc, reviewDay, reviewEvery, notes } });
      setInitial(snapshot);
      if (server) success('Đã lưu tạm phác đồ', `Để mở lại, vào “Phác đồ” của vết thương và chọn “Tiếp tục thiết lập”.`);
      else success('Đã lưu nháp', `Chỉ bác sĩ phụ trách thấy bản nháp của ${w ? doctorWoundName(w, data) : 'vết này'}. Chọn “Tiếp tục bản nháp” ở thẻ vết để mở lại.`);
    } catch (e) {
      notify('Chưa lưu được nháp', e instanceof Error ? e.message : 'Lỗi không xác định.');
    }
  };

  // Các ô nhập dùng chung: lập phác đồ mới đi lần lượt từng bước, đổi thông số chỉ mở ô của phần cần đổi.
  const levelField = <Choices<string> value={level} onChange={edit(setLevel)} options={caps.energyLevels.map((e) => ({ value: String(e), label: String(e) }))} />;
  const modeField = <Choices<string> value={mode} onChange={edit(setMode)} options={caps.treatmentModes} />;
  const durationFields = <>
        <Field label="Thời gian mỗi lần điều trị (giây)" value={duration} onChangeText={edit(setDuration)} keyboardType="number-pad" hint={numOrNull(duration) != null ? fmtDuration(numOrNull(duration)) : undefined} />
        <Disclosure title="Công cụ gợi ý thời gian" summary="Theo diện tích đo gần nhất · không bắt buộc">
        <View style={{ gap: space.s, padding: space.s, borderRadius: radius.m, backgroundColor: C.primarySoft }}>
          <Text style={{ fontWeight: '700', color: C.text }}>Gợi ý thời gian theo diện tích</Text>
          <Field label="Hệ số (giây cho mỗi cm²)" value={spc} onChangeText={setSpc} keyboardType="decimal-pad" hint="Hệ số tham khảo từ máy khác là 30 đến 45 giây cho mỗi cm², chưa được xác nhận cho máy này." />
          {lastArea ? (
            <Text style={{ color: C.text }}>
              Diện tích đo gần nhất {String(lastArea.areaCm2).replace('.', ',')} cm² ({fmtDate(lastArea.captureDate)}{isStampMethod(lastArea.measureMethod) ? ', ước tính theo tem' : ''})
              {suggestion != null ? ` × ${spc} giây = ${fmtDuration(suggestion)}.` : '.'}
            </Text>
          ) : <Muted>Chưa có diện tích đã đo cho vết thương này.</Muted>}
          {suggestion != null && <Button label={`Dùng gợi ý ${fmtDuration(suggestion)}`} icon="calculator-outline" variant="secondary" onPress={() => edit(setDuration)(String(suggestion))} />}
          <Muted>Chỉ là gợi ý. Bác sĩ quyết định thời gian cuối cùng.</Muted>
        </View>
        </Disclosure>
  </>;
  const scheduleFields = <>
        {phases.length > 1 && <Muted>Giai đoạn đầu bắt đầu từ ngày bắt đầu, giai đoạn cuối kết thúc ở ngày kết thúc.</Muted>}
        {phases.map((ph, i) => {
          const body = <View style={{ gap: space.s, paddingBottom: space.s }}>
            {phases.length > 1 && <View style={{ flexDirection: stackDates ? 'column' : 'row', gap: space.s }}>
              <View style={{ flex: stackDates ? undefined : 1 }}><Field label="Từ ngày" value={ph.from} onChangeText={(v) => setPhase(i, { from: maskDateInput(v) })} keyboardType="number-pad" maxLength={10} placeholder="dd/mm/yyyy" /></View>
              <View style={{ flex: stackDates ? undefined : 1 }}><Field label="Đến ngày" value={ph.to} onChangeText={(v) => setPhase(i, { to: maskDateInput(v) })} keyboardType="number-pad" maxLength={10} placeholder="dd/mm/yyyy" /></View>
            </View>}
            <Choices<PhasePattern> value={ph.pattern} onChange={(v) => setPhase(i, { pattern: v })} options={PATTERNS} />
            {ph.pattern !== 'daily' && (
              <Field
                label={ph.pattern === 'every_n_days' ? 'Cách mấy ngày một buổi, 2 là cách ngày' : 'Số buổi mỗi tuần'}
                value={ph.n}
                onChangeText={(v) => setPhase(i, { n: v })}
                keyboardType="number-pad"
                hint={Number(ph.n) >= 1 ? phaseLabel({ from: '', to: '', pattern: ph.pattern, n: Number(ph.n) }) : undefined}
              />
            )}
            {phases.length > 1 && <TextLink label="Xóa giai đoạn" tone={C.red} accessibilityLabel={`Xóa giai đoạn ${i + 1}`} onPress={() => askRemovePhase(i)} />}
          </View>;
          const box = { paddingHorizontal: space.m, paddingVertical: space.xs, borderRadius: radius.m, backgroundColor: C.surfaceMuted };
          if (phases.length === 1) return <View key={i}>{body}</View>;
          const blank = !fromVn(ph.from) || !fromVn(ph.to);
          const open = blank || openPhases.includes(i);
          return <View key={i} style={box}>
            <Disclosure testID={`giai-doan-${i + 1}`} title={`Giai đoạn ${i + 1}`} summary={draftPhase(ph)} open={open}
              onToggle={(next) => setOpenPhases(next ? [...openPhases, i] : openPhases.filter((k) => k !== i))}>{body}</Disclosure>
          </View>;
        })}
        {phases.length < 3 && (
          <Button
            label="Thêm giai đoạn"
            icon="add"
            variant="ghost"
            onPress={() => editPhases([...(phases.length === 1 ? [{ ...phases[0], from: startVn, to: endVn }] : phases), { from: '', to: endVn, pattern: 'n_per_week', n: '3' }])}
          />
        )}
  </>;
  const photoField = <Field label="Số ngày giữa hai lần chụp ảnh" optional value={reviewEvery} onChangeText={edit(setReviewEvery)} keyboardType="number-pad" maxLength={3}
          hint={priorReview.trim() && parseEveryDays(priorReview) === null && !reviewEvery.trim() ? `Đang ghi: “${priorReview.trim()}”. Để trống thì giữ nguyên câu này.` : 'Bệnh nhân được nhắc tái khám để chụp ảnh. Để trống thì không nhắc.'} />;
  const extraFields = <>
        <Text style={{ fontWeight: '700', color: C.text }}>Khung giờ thực hiện</Text>
        <Muted>Dùng để nhắc bệnh nhân. Máy vẫn chạy được ngoài khung giờ.</Muted>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <View style={{ flex: 1 }}><Field label="Từ giờ" optional value={tFrom} onChangeText={setTFrom} placeholder="hh:mm" maxLength={5} /></View>
          <View style={{ flex: 1 }}><Field label="Đến giờ" optional value={tTo} onChangeText={setTTo} placeholder="hh:mm" maxLength={5} /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <View style={{ flex: 1 }}><Field label="Số lần mỗi buổi" value={perVisit} onChangeText={edit(setPerVisit)} keyboardType="number-pad" /></View>
          {showGapField && <View style={{ flex: 1 }}><Field label="Giãn cách (phút)" value={gap} onChangeText={edit(setGap)} keyboardType="number-pad" /></View>}
        </View>
            <Field label="Ghi chú" optional value={notes} onChangeText={setNotes} multiline />
  </>;
  const milestoneField = <Field label="Mốc xem lại hiệu quả (ngày thứ)" value={reviewDay} onChangeText={edit(setReviewDay)} keyboardType="number-pad" hint="So diện tích với lúc bắt đầu phác đồ. Mặc định là ngày 28 (Sheehan 2003)." />;
  const changeParts: { id: string; label: string; short: string; rows: string[]; fields: ReactNode }[] = [
    { id: 'muc', label: 'Mức năng lượng', short: 'Mức năng lượng', rows: ['Mức năng lượng'], fields: levelField },
    ...(caps.treatmentModes.length > 0 ? [{ id: 'che-do', label: 'Chế độ', short: 'Chế độ', rows: ['Chế độ'], fields: modeField }] : []),
    { id: 'thoi-gian', label: 'Thời gian mỗi lần', short: 'Thời gian mỗi lần', rows: ['Thời gian mỗi lần'], fields: durationFields },
    { id: 'lich', label: 'Lịch', short: 'Lịch', rows: ['Lịch'], fields: scheduleFields },
    { id: 'khac', label: 'Khung giờ, số lần, tái khám', short: 'Khác', rows: ['Số lần mỗi buổi', 'Giãn cách', 'Khung giờ', 'Ghi chú', 'Tái khám chụp ảnh', 'Mốc xem lại'], fields: <>{extraFields}{photoField}{milestoneField}</> },
  ];

  // Stage 9A (bố cục riêng B06): thứ tự theo việc của bác sĩ: ai, vết nào (ngữ cảnh), đang áp dụng gì (tóm tắt), lập phiên bản mới
  // (ba bước, nút chuyển bước và nút Lưu ở chân màn nên luôn thấy), rồi lịch sử phiên bản thu gọn. Quy tắc lưu và kiểm tra giữ nguyên.
  return (
    <Screen
      scrollRef={scroll}
      header={<Header help="plan" back title={isNewProtocol ? 'Tạo phác đồ mới' : 'Đổi thông số'}
        identity={{ patient: p, location: w ? doctorWoundName(w, data) : 'Chưa chọn vết thương' }} />}
      footer={(!blockedNew || dirty || !!savedDraft) && (
        <View style={{ gap: space.s }}>
        {/* Câu hậu quả của trạng thái nằm ngay trên nút Lưu (D10-06h). */}
        {isNewProtocol && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s }}>
          <Muted style={{ flex: 1 }}>{server ? (savedDraft ? draftState?.label ?? `Lưu tạm lúc ${fmtDateTime(savedDraft.updatedAt)}` : 'Chưa lưu nháp') : savedDraft ? `Nháp lưu lúc ${fmtDateTime(savedDraft.updatedAt)}` : 'Chưa lưu nháp'}</Muted>
          <TextLink label="Lưu nháp" onPress={saveDraft} accessibilityLabel={`Lưu nháp phác đồ ${w ? doctorWoundName(w, data) : ''}`} />
        </View>}
        {step === REVIEW && <Notice tone="blue" icon="information-circle-outline">{isNewProtocol ? STATUS_EFFECT.active : effIso && effIso > localDay() ? `${STATUS_EFFECT.scheduled} Ngày áp dụng ${fmtDate(effIso)}.` : 'Phiên bản mới áp dụng ngay khi lưu và thay phiên bản cũ. Phiên bản cũ vẫn giữ trong lịch sử. Bệnh nhân cần xác nhận đã đọc.'}</Notice>}
        {!blockedNew && <BottomActionBar>
          {position > 0 && <Button label="Bước trước" variant="ghost" onPress={() => setStep(steps[position - 1])} />}
          {step < REVIEW
            ? <Button label={step === INFO && noChange ? 'Chưa có thay đổi' : step === INFO && !isNewProtocol && checksLeft ? `Tiếp tục: ${checksLeft} câu trước khi kê` : 'Tiếp tục'}
              icon={step === INFO && noChange ? undefined : 'arrow-forward'} disabled={step === INFO && noChange} onPress={() => setStep(steps[position + 1])} />
            : <Button label={isNewProtocol ? 'Lưu phác đồ' : `Lưu phiên bản ${nextVersion}`} icon="save-outline" disabled={blockedNew} reason="Chưa đủ điều kiện tạo phác đồ mới." onPress={save} />}
        </BottomActionBar>}
        </View>
      )}>
      {wounds.length > 1 && (
        <Disclosure title={w ? 'Đổi vết thương' : 'Chọn vết thương'} initiallyOpen={!w}>
          <Choices<string> value={woundId} onChange={changeWound} options={wounds.map(item => ({
            value: item.id, label: doctorWoundName(item, data),
          }))} />
        </Disclosure>
      )}
      {base && isNewProtocol && step === INFO && (
        <CurrentPlanSummary plan={base} title="Gần nhất" editorName={account(base.editedBy)?.name} />
      )}
      {isNewProtocol && woundId && (step === INFO || blockedNew) && <PlanEligibility woundId={woundId} candidates={candidates} value={basisId} onChange={setBasisPick} />}
      {!blockedNew && <View style={{ gap: space.m }}>
        {isNewProtocol && <>
          {latest && step === INFO && <Muted>Đã sao chép nội dung phác đồ trước.</Muted>}
          <Text accessibilityRole="header" style={{ fontSize: T.cardTitle, color: C.text, fontWeight: '700' }}>{step === DOSE ? 'Liều khóa trên máy' : nameOf(step)}</Text>
          <StepRow compact steps={steps.map(nameOf)} step={position + 1} onStep={(n) => setStep(steps[n - 1])} />
        </>}
        {!isNewProtocol && step !== INFO && <Text accessibilityRole="header" style={{ fontSize: T.cardTitle, color: C.text, fontWeight: '700' }}>{nameOf(step)}</Text>}
        {/* P1-03d: mỗi lỗi một dòng riêng. */}
        {err ? err.split('\n').map((line) => <Text key={line} accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{line}</Text>) : null}
        {!isNewProtocol && step === INFO && <>
          <MainCard testID="phien-ban-dang-dung">
            <View>
              {base && <Text accessibilityRole="header" style={{ fontSize: T.titleM, fontWeight: '700', color: C.text, paddingBottom: space.s }}>
                {base.status === 'active' ? `Phiên bản ${base.version}, đang dùng` : `Phiên bản ${base.version}, ${PLAN_STATUS[base.status].label.toLowerCase()}`}
              </Text>}
              {changeParts.map((part) => {
                const rows = reviewRows.filter((r) => part.rows.includes(r.label));
                const changed = rows.filter((r) => r.before !== r.after);
                const last = phases[phases.length - 1];
                const value = part.id === 'lich'
                  ? phaseLabel({ from: '', to: '', pattern: last.pattern, n: Number(last.n) || 1 }).replace(/ \(.*\)$/, '')
                  : part.id === 'khac' ? `${perVisit || '?'} lần mỗi buổi`
                  : changed.length ? `${changed[0].before} → ${changed[0].after}` : rows[0]?.after ?? '—';
                const note = part.id === 'lich'
                  ? `${phases.length > 1 ? `${phases.length} giai đoạn, ` : ''}đến ${endVn || '?'}`
                  : part.id === 'khac' ? (parseEveryDays(review) ? `tái khám mỗi ${parseEveryDays(review)} ngày` : undefined) : undefined;
                return <PlanRow key={part.id} testID={`doi-${part.id}`} label={part.short} a11y={part.label.toLowerCase()} value={value} note={note}
                  changed={!!changed.length} open={openParts.includes(part.id)} onPress={() => togglePart(part.id)}>{part.fields}</PlanRow>;
              })}
            </View>
          </MainCard>
          {!changedCount && !err ? <Muted>Chạm dòng cần đổi.</Muted> : <Card style={{ paddingVertical: space.xs }}>
            {checkQuestions.length > 0 && <Pressable testID="toi-truoc-khi-ke" accessibilityRole="button" onPress={() => setStep(CHECK)}
              style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <Text style={{ color: C.textSoft }}>Trước khi kê</Text>
              <Text style={{ flex: 1, textAlign: 'right', fontWeight: '700', color: checksLeft ? C.amber : C.text }}>{checksLeft ? `Còn ${checksLeft} câu` : reused ? `Theo phiên bản ${reused.version}` : 'Đã trả lời'}</Text>
              <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
            </Pressable>}
            <PlanRow testID="doi-ly-do" label="Lý do đổi" a11y="lý do đổi" value={reason.trim() || 'Chưa nhập'} changed={!reason.trim()} open={openParts.includes('ly-do')} onPress={() => togglePart('ly-do')}>
              <Field label="Lý do đổi thông số" value={reason} onChangeText={setReason} placeholder="Nhập lý do thay đổi" />
            </PlanRow>
            <PlanRow testID="doi-ap-dung" label="Áp dụng từ" a11y="ngày áp dụng" value={effVn === todayVn ? `Hôm nay, ${todayVn.slice(0, 5)}` : effVn || '?'} open={openParts.includes('ap-dung')} onPress={() => togglePart('ap-dung')}>
              <Field label="Ngày áp dụng bản mới" accessibilityLabel="Ngày bắt đầu áp dụng phiên bản mới" value={effVn} onChangeText={(v) => setEffVn(maskDateInput(v))} keyboardType="number-pad" maxLength={10} placeholder="dd/mm/yyyy"
                hint={`Bản mới thay bản cũ từ ngày này. Phác đồ kết thúc ngày ${endVn}; để đổi, chọn Gia hạn trong thẻ Phác đồ.`} />
            </PlanRow>
          </Card>}
        </>}
        {isNewProtocol && step === INFO && <>
          <MainCard testID="lich-phac-do">
            <View style={{ flexDirection: stackDates ? 'column' : 'row', gap: space.s }}>
              <View style={{ flex: stackDates ? undefined : 1 }}><Field label="Ngày bắt đầu" value={startVn} onChangeText={(v) => setStartVn(maskDateInput(v))} keyboardType="number-pad" maxLength={10} placeholder="dd/mm/yyyy" /></View>
              <View style={{ flex: stackDates ? undefined : 1 }}><Field label="Ngày kết thúc" value={endVn} onChangeText={(v) => setEndVn(maskDateInput(v))} keyboardType="number-pad" maxLength={10} placeholder="dd/mm/yyyy" /></View>
            </View>
            {scheduleFields}
          </MainCard>
          <Card style={{ paddingVertical: space.xs }}>
            <Disclosure testID="khung-gio-ghi-chu" title="Tùy chọn" open={moreOpen} onToggle={setMoreOpen}
              summary={[`${perVisit || '?'} lần mỗi buổi`, tFrom.trim() && tTo.trim() ? `${tFrom.trim()} đến ${tTo.trim()}` : 'tên, giờ, nhắc chụp, ghi chú'].join(' · ')}>
              <View style={{ gap: space.s, paddingBottom: space.s }}>
                <Field label="Tên phác đồ" optional value={title} onChangeText={setTitle} placeholder="Tự đặt tên theo số thứ tự" />
                {photoField}
                {extraFields}
              </View>
            </Disclosure>
          </Card>
        </>}
        {step === DOSE && <>
          <MainCard testID="lieu-phac-do">
            {/* R-02, UX-14 (Đợt 10): nhóm liều khóa trên máy lên đầu; công cụ gợi ý thời gian vào mục thu gọn. */}
            <Muted>Máy chỉ chạy đúng mức và thời gian này. Bệnh nhân không đổi được.</Muted>
            <Text style={{ fontWeight: '700', color: C.text }}>Mức năng lượng</Text>
            {levelField}
            {caps.treatmentModes.length > 0 && (
              <>
                <Text style={{ fontWeight: '700', color: C.text }}>Chế độ điều trị</Text>
                {modeField}
              </>
            )}
            {!caps.confirmed && <Muted>Mức và chế độ chưa được nhà sản xuất xác nhận.</Muted>}
            {durationFields}
          </MainCard>
          <Card style={{ paddingVertical: space.xs }}>
            <Disclosure testID="moc-xem-lai" title="Xem lại hiệu quả" summary={reviewDay.trim() ? `Ngày thứ ${reviewDay.trim()}` : 'Chưa đặt'}>{milestoneField}</Disclosure>
          </Card>
        </>}
        {step === REVIEW && (
          <>
            {/* R-02, UX-10 (Đợt 10): màn kiểm tra trước khi lưu. Đổi thông số chỉ nêu phần đã đổi; phần giữ nguyên thu lại. */}
            {missing.map((m) => <Pressable key={m.step} testID={`thieu-${m.step}`} accessibilityRole="button" onPress={() => setStep(m.step)}
              style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.s, padding: space.m, borderRadius: radius.m, backgroundColor: C.amberSoft }}>
              <Text style={{ flex: 1, fontWeight: '700', color: C.amber }}>{`Còn thiếu: ${m.text}`}</Text>
              <Ionicons name="chevron-forward" size={18} color={C.amber} />
            </Pressable>)}
            {!isNewProtocol ? <>
              <MainCard testID="phan-da-doi">
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <Text accessibilityRole="header" style={{ flex: 1, fontSize: T.titleM, fontWeight: '700', color: C.text }}>{changedCount ? `${changedCount} thay đổi` : 'Không có thay đổi'}</Text>
                  <TextLink label="Sửa" accessibilityLabel="Sửa phần cần đổi, quay về bước đầu" onPress={() => setStep(INFO)} />
                </View>
                {changedRows.map((r) => <View key={r.label} accessible accessibilityLabel={`${r.label}: hiện tại ${r.before}, mới ${r.after}, đã thay đổi`} style={{ borderTopWidth: 1, borderTopColor: C.divider, paddingTop: space.s, gap: space.xxs }}>
                  <Text style={{ color: C.textSoft }}>{r.label}</Text>
                  <Text style={[numeric, { fontWeight: '700', color: C.amber }]}>{r.label === 'Lịch' ? `Cũ: ${r.before}\nMới: ${r.after}` : `${r.before} → ${r.after}`}</Text>
                </View>)}
                <View style={{ borderTopWidth: 1, borderTopColor: C.divider, paddingTop: space.s }}>
                  <InfoRow label="Áp dụng từ" value={effVn || '?'} />
                  <InfoRow label="Lý do" value={reason.trim() || 'Chưa nhập'} />
                </View>
              </MainCard>
              <FoldCard testID="giu-nguyen" title="Giữ nguyên" summary={`${reviewRows.length - changedCount} thông số`} initiallyOpen={false}>
                {reviewRows.filter((r) => r.before === r.after).map(row)}
              </FoldCard>
            </> : <>
              <MainCard testID="xem-lai-lieu">
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <Text accessibilityRole="header" style={{ flex: 1, fontSize: T.titleM, fontWeight: '700', color: C.text }}>Liều</Text>
                  <TextLink label="Sửa" accessibilityLabel="Sửa liều, quay về bước Liều" onPress={() => setStep(DOSE)} />
                </View>
                <View>{reviewRows.filter((r) => r.step === DOSE).map(row)}</View>
              </MainCard>
              <Card testID="xem-lai-lich" style={{ gap: space.xs }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <Text accessibilityRole="header" style={{ flex: 1, fontSize: T.cardTitle, fontWeight: '700', color: C.text }}>Lịch</Text>
                  <TextLink label="Sửa" accessibilityLabel="Sửa lịch, quay về bước Lịch" onPress={() => setStep(INFO)} />
                </View>
                <InfoRow label="Tên" value={title.trim() || 'Phác đồ số (tự đặt)'} />
                <InfoRow label="Thời gian" value={`${startVn || '?'} đến ${endVn || '?'}`} />
                {reviewRows.filter((r) => r.step === INFO).map(row)}
              </Card>
            </>}
            {checkQuestions.length > 0 && <FoldCard testID="xem-lai-truoc-khi-ke" title="Trước khi kê"
              summary={checksLeft ? `Còn ${checksLeft} câu` : reused ? `Theo phiên bản ${reused.version}` : `Đã trả lời ${checkQuestions.length} câu`} initiallyOpen={false}>
              {checkRows}
              <TextLink label="Sửa phần trước khi kê" onPress={() => setStep(CHECK)} />
            </FoldCard>}
            {cautions.length > 0 && <Notice icon="alert-circle-outline">{`Cần thận trọng: ${cautions.join(', ').toLowerCase()}. Kiểm tra lại chỉ định trước khi xác nhận.`}</Notice>}
            {clearedByEdit && !confirmed && (
              <Notice icon="alert-circle-outline">Lịch hoặc liều vừa thay đổi. Hãy kiểm tra lại phần tóm tắt rồi xác nhận lại.</Notice>
            )}
            <CheckRow checked={confirmed} onChange={(v) => { setConfirmed(v); if (v) setClearedByEdit(false); }} label="Tôi xác nhận liều và lịch này. Bệnh nhân sẽ xem được và nạp được phác đồ vào máy." />
            {/* Hậu quả của trạng thái đang chọn (V12), đặt sát nút Lưu. */}
            {isNewProtocol && willEnd.length > 0 && (
              <Notice tone="blue" icon="git-branch-outline">{`${willEnd.map((x) => `Phiên bản ${x.version} (${PLAN_STATUS[x.status].label})`).join(', ')} sẽ thành Đã thay thế khi lưu. Phiên bản cũ vẫn giữ trong lịch sử thay đổi.`}</Notice>
            )}
          </>
        )}
      </View>}
      {!blockedNew && step === CHECK && <>
        {reused ? <Card flat testID="dung-lai-truoc-khi-ke">
          <Notice tone="blue" icon="information-circle-outline">{`Liều và tần suất chưa đổi nên không phải trả lời lại. Đang dùng câu trả lời ở phiên bản ${reused.version}.`}</Notice>
          {checkQuestions.map((q) => <InfoRow key={q.id} label={q.label} value={answerText(q, reused.checks[q.id])} />)}
          <TextLink label="Trả lời lại" onPress={() => { setAskAgain(true); unconfirm(); }} />
        </Card> : <QuestionList questions={checkQuestions} answers={checks} onChange={(v) => { setChecks(v); unconfirm(); }} problems={checkTried ? problemsOf(checkQuestions, checks, localDay()) : {}} previous={effectiveChecks(latest, data.plans)?.checks} />}
        {!factors ? <Card flat><Muted>Chưa ghi bệnh nền, thuốc và máy điện cấy của bệnh nhân.</Muted>
          <TextLink label="Ghi bệnh nền và thuốc" onPress={() => router.push({ pathname: '/clinical-form', params: { kind: 'patient', id: p.id } })} /></Card> : null}
      </>}
    </Screen>
  );
}
