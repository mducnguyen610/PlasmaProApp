/**
 * Năm bảng đi kèm ảnh trong gói nghiên cứu, nối với labels.csv bằng subject_code và wound_code:
 * patients.csv, wounds.csv, plans.csv (đầu vào và liều bác sĩ kê), sessions.csv (liều đã chiếu, dung nạp),
 * reports.csv (báo cáo triệu chứng, sự cố máy do bệnh nhân gửi; không kèm nội dung chữ).
 * Chỉ lấy bệnh nhân đã đồng ý và có ảnh trong gói. Không có tên, điện thoại, năm sinh, ngày tuyệt đối, mã máy, mã tài khoản hay chữ tự do.
 * Mọi mốc là số ngày so với ngày bắt đầu theo dõi vết. Ô trống là chưa ghi, "unable" là bác sĩ không đánh giá được.
 */
import { confirmedArea } from '../assessment/assessmentMeasurement.ts';
import {
  ALL_QUESTIONS,
  exportOptions,
  isOther,
  OTHER_CODE,
  dateColumn,
  latestForm,
  sessionEnding,
  type Answers,
  type QuestionSet,
} from '../assessment/clinicalQuestions.ts';
import { localDay } from '../plan/course.ts';
import { sessionsOfPatient } from '../patient/patientSessions.ts';
import { researchAllowed } from '../images/imageLabel.ts';
import { ageGroup, csvCell, dayIndex } from './research.ts';
import type { AppData, Wound, WoundImage } from '../types';

type Cell = string | number | null | undefined;
const csv = (rows: Record<string, Cell>[], head: string[]) =>
  [head, ...rows.map((r) => head.map((k) => r[k]))].map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
const ids = (set: QuestionSet) => ALL_QUESTIONS[set].map((q) => q.id);
/** Câu ngày đổi thành số ngày so với mốc của vết. */
function answerCells(set: QuestionSet, a: Answers | undefined, startDate?: string): Record<string, Cell> {
  return Object.fromEntries(
    ALL_QUESTIONS[set].map((q) => {
      const v = a?.[q.id];
      if (q.kind === 'date')
        return [
          dateColumn(q.id),
          v === undefined || !startDate ? null : v === 'unable' ? 'unable' : days(startDate, String(v)),
        ];
      return [q.id, Array.isArray(v) ? [...new Set(v.map((c) => (isOther(c) ? OTHER_CODE : c)))].join('|') : v];
    }),
  );
}
/** Ngày theo giờ Việt Nam. Thời điểm máy chủ là giờ UTC, cắt chuỗi thì lệch một ngày từ 0 đến 7 giờ sáng. */
const dayOf = (at: string) => (at.length > 10 ? localDay(at) : at);
const days = (from: string, to: string | undefined | null) => {
  if (!to || !/^\d{4}-\d{2}-\d{2}/.test(to)) return null;
  const n = dayIndex(dayOf(to)) - dayIndex(dayOf(from));
  return Number.isFinite(n) ? n : null;
};

/** Diện tích xác nhận gần nhất không muộn hơn ngày cho trước. */
function areaBefore(data: AppData, w: Wound, day: string) {
  const im = data.images
    .filter(
      (i) =>
        i.woundId === w.id &&
        i.setRole !== 'supporting' &&
        i.captureDate.slice(0, 10) <= day &&
        confirmedArea(i).value !== null,
    )
    .sort((a, b) => a.captureDate.localeCompare(b.captureDate))
    .at(-1);
  return im ? { cm2: confirmedArea(im).value!, day: im.captureDate, imageId: im.id } : null;
}
const perCm2 = (seconds: number | null | undefined, area: number | undefined) =>
  seconds != null && area ? Math.round((seconds / area) * 100) / 100 : null;

export const PATIENT_COLUMNS = ['subject_code', 'age_group', 'sex', ...ids('patient')];
export const WOUND_COLUMNS = [
  'subject_code',
  'wound_code',
  'cause_group',
  'cause_subtype',
  'body_region',
  'body_site',
  'body_side',
  'body_surface',
  'body_digit',
  'onset_day',
  'status',
  'closure_first_day',
  'closure_confirmed_day',
  ...ids('wound').map(dateColumn),
  ...ids('outcome').map(dateColumn),
];
export const PLAN_COLUMNS = [
  'subject_code',
  'wound_code',
  'plan_version',
  'effective_day',
  'end_day',
  'status',
  'energy_level',
  'treatment_mode',
  'duration_sec',
  'sessions_per_visit',
  'phases',
  'area_cm2',
  'area_day',
  'area_image_id',
  'seconds_per_cm2',
  ...ids('plan'),
];
export const SESSION_COLUMNS = [
  'subject_code',
  'wound_code',
  'session_order',
  'session_day',
  'source',
  'device_status',
  'plan_version',
  'energy_level',
  'treatment_mode',
  'duration_sec',
  'area_cm2',
  'seconds_per_cm2',
  ...ids('session'),
  'patient_pain_before',
  'patient_pain_after',
  'patient_burning',
  'patient_stinging',
  'patient_redness_next_day',
  'patient_swelling_next_day',
];
export const REPORT_COLUMNS = [
  'subject_code',
  'wound_code',
  'report_order',
  'report_day',
  'report_kind',
  'pain_level',
  'handled',
];

export function researchTables(data: AppData, images: WoundImage[]) {
  const patientIds = new Set(images.map((i) => i.patientId)),
    woundIds = new Set(images.map((i) => i.woundId));
  const patients = data.patients.filter((p) => patientIds.has(p.id) && researchAllowed(p) && p.researchCode);
  const wounds = patients.flatMap((p) =>
    data.wounds.filter((w) => w.patientId === p.id && woundIds.has(w.id)).map((w) => ({ p, w })),
  );
  const key = (p: (typeof patients)[number], w: Wound) => ({ subject_code: p.researchCode, wound_code: w.code });
  const patientRows = patients.map((p) => {
    const last = images
      .filter((i) => i.patientId === p.id)
      .map((i) => i.captureDate)
      .sort()
      .at(-1)!;
    const sex = p.demographics?.at(-1)?.sex ?? p.sex;
    return {
      subject_code: p.researchCode,
      age_group: ageGroup(p, last),
      sex: sex === 'Nam' ? 'male' : sex === 'Nữ' ? 'female' : null,
      ...answerCells('patient', latestForm(data, { kind: 'patient', patientId: p.id })?.answers),
    };
  });
  const woundRows = wounds.map(({ p, w }) => ({
    ...key(p, w),
    cause_group: w.cause?.group,
    cause_subtype: w.cause?.subtype,
    body_region: w.locationCode?.region,
    body_site: w.locationCode?.site,
    body_side: w.locationCode?.side,
    body_surface: w.locationCode?.surface,
    body_digit: w.locationCode?.digit,
    onset_day: w.onsetUnknown ? null : days(w.startDate, w.onsetDate),
    status: w.status,
    closure_first_day: days(w.startDate, w.closureCheck1),
    closure_confirmed_day: days(w.startDate, w.followUpFrom),
    ...answerCells('wound', latestForm(data, { kind: 'wound', patientId: p.id, woundId: w.id })?.answers, w.startDate),
    ...answerCells(
      'outcome',
      latestForm(data, { kind: 'outcome', patientId: p.id, woundId: w.id })?.answers,
      w.startDate,
    ),
  }));
  const planRows = wounds.flatMap(({ p, w }) =>
    data.plans
      .filter((x) => x.woundId === w.id && x.confirmed && x.status !== 'draft')
      .sort((a, b) => a.version - b.version)
      .map((x) => {
        const area = areaBefore(data, w, dayOf(x.editedAt));
        return {
          ...key(p, w),
          plan_version: x.version,
          effective_day: days(w.startDate, x.effectiveFrom ?? x.startDate),
          end_day: days(w.startDate, x.endDate),
          status: x.status,
          energy_level: x.doseLevel,
          treatment_mode: x.treatmentMode,
          duration_sec: x.durationSec,
          sessions_per_visit: x.sessionsPerDay,
          // Mỗi giai đoạn: ngày đầu:ngày cuối:kiểu lịch:n.
          phases: (x.phases ?? [])
            .map((f) => [days(w.startDate, f.from), days(w.startDate, f.to), f.pattern, f.n].join(':'))
            .join('|'),
          area_cm2: area?.cm2,
          area_day: days(w.startDate, area?.day),
          area_image_id: area && images.some((i) => i.id === area.imageId) ? area.imageId : null,
          seconds_per_cm2: perCm2(x.durationSec, area?.cm2),
          ...answerCells('plan', x.checks),
        };
      }),
  );
  const sessionRows = wounds.flatMap(({ p, w }) =>
    sessionsOfPatient(data.sessions, p.id, data)
      .filter((s) => s.woundId === w.id)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((s, i) => {
        const plan = s.planId ? data.plans.find((x) => x.id === s.planId) : undefined;
        const note = data.sessionNotes.find((n) => n.sessionId === s.sessionId);
        const area = areaBefore(data, w, dayOf(s.start));
        const sec = Math.round(s.durationMin * 60),
          after = answerCells(
            'session',
            latestForm(data, { kind: 'session', patientId: p.id, sessionId: s.sessionId })?.answers,
          );
        const flag = (v: boolean | undefined) => (v === undefined ? null : v ? 1 : 0);
        return {
          ...key(p, w),
          session_order: i + 1,
          session_day: days(w.startDate, s.start),
          source: s.source,
          device_status: s.status,
          plan_version: s.planVersion ?? plan?.version,
          energy_level: plan?.doseLevel,
          treatment_mode: plan?.treatmentMode,
          duration_sec: sec,
          area_cm2: area?.cm2,
          seconds_per_cm2: perCm2(sec, area?.cm2),
          ...after,
          ending: sessionEnding(s) ?? after.ending,
          patient_pain_before: note?.painBefore,
          patient_pain_after: note?.painAfter,
          patient_burning: flag(note?.burning),
          patient_stinging: flag(note?.stinging),
          patient_redness_next_day: flag(note?.rednessNextDay),
          patient_swelling_next_day: flag(note?.swellingNextDay),
        };
      }),
  );
  // Báo cáo không gắn vết nào trong gói vẫn được ghi, để thiếu dòng không bị hiểu là không có biến cố. Mốc ngày lấy theo vết đầu tiên.
  const reportRows = patients.flatMap((p) => {
    const own = wounds
      .filter((x) => x.p.id === p.id)
      .map((x) => x.w)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    return data.reports
      .filter((r) => r.patientId === p.id)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r, i) => {
        const w = own.find((x) => x.id === r.woundId);
        return {
          subject_code: p.researchCode,
          wound_code: w?.code,
          report_order: i + 1,
          report_day: days((w ?? own[0]).startDate, r.date),
          report_kind: r.kind,
          pain_level: r.painLevel,
          handled: r.handled ? 1 : 0,
        };
      });
  });
  return {
    'patients.csv': csv(patientRows, PATIENT_COLUMNS),
    'wounds.csv': csv(woundRows, WOUND_COLUMNS),
    'plans.csv': csv(planRows, PLAN_COLUMNS),
    'sessions.csv': csv(sessionRows, SESSION_COLUMNS),
    'reports.csv': csv(reportRows, REPORT_COLUMNS),
    'clinical-codes.json': JSON.stringify(
      {
        version: 1,
        unable: 'Không thể đánh giá',
        tables: Object.fromEntries(
          Object.entries(ALL_QUESTIONS).map(([set, list]) => [
            set,
            list.map((q) => ({
              column: q.kind === 'date' ? dateColumn(q.id) : q.id,
              label: q.label,
              kind: q.kind,
              unit: q.unit,
              min: q.min,
              max: q.max,
              options: q.options ? Object.fromEntries(exportOptions(q)!.map((x) => [x.code, x.label])) : undefined,
            })),
          ]),
        ),
      },
      null,
      2,
    ),
  };
}
