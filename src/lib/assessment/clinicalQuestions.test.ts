// Chạy: node src/lib/assessment/clinicalQuestions.test.ts
import assert from 'node:assert/strict';
import {
  addOther,
  ALL_QUESTIONS,
  otherSuggestions,
  answerProblem,
  answerText,
  applyClinicalForm,
  cleanAnswers,
  latestForm,
  missingCount,
  outcomeQuestions,
  patientQuestions,
  planCautions,
  planQuestions,
  problemsOf,
  sessionQuestions,
  toggleAnswer,
  UNABLE,
  visibleQuestions,
  woundQuestions,
  type Answers,
  type Question,
} from './clinicalQuestions.ts';
import {
  PATIENT_COLUMNS,
  PLAN_COLUMNS,
  researchTables,
  SESSION_COLUMNS,
  WOUND_COLUMNS,
} from '../research/researchTables.ts';
import type { AppData } from '../types.ts';

const TODAY = '2026-12-26';
const ids = (list: readonly Question[]) => list.map((q) => q.id);

// 1. Danh mục: mã không trùng trong một bộ, lựa chọn loại trừ có thật, không trùng mã "unable".
for (const [set, list] of Object.entries(ALL_QUESTIONS)) {
  assert.equal(new Set(ids(list)).size, list.length, set);
  for (const q of list) {
    const codes = (q.options ?? []).map((x) => x.code);
    assert.equal(new Set(codes).size, codes.length, q.id);
    assert(!codes.includes(UNABLE), q.id);
    if (q.none) assert(codes.includes(q.none), q.id);
    assert.equal(!!q.options, q.kind === 'single' || q.kind === 'multi', q.id);
  }
}
for (const cols of [PATIENT_COLUMNS, WOUND_COLUMNS, PLAN_COLUMNS, SESSION_COLUMNS])
  assert.equal(new Set(cols).size, cols.length, 'cột không trùng');

// 2. Câu hiện theo ngữ cảnh.
assert.deepEqual(ids(woundQuestions({})), ['recurrent']);
assert.deepEqual(ids(woundQuestions({ cause: { group: 'diabetic', subtype: null, at: '', by: '' } })), [
  'recurrent',
  'foot_site',
  'foot_pulse',
  'protective_sensation',
]);
const at = (region: string) => ({ locationCode: { region } }) as never;
assert(!ids(planQuestions(at('trunk'))).includes('limb_pulse'));
assert.equal(planQuestions(at('lower_limb')).length, 6);
assert.equal(planQuestions(undefined).length, 6);
assert.deepEqual(
  ids(sessionQuestions({ status: 'completed' }, false)),
  ['pain_max', 'feeling', 'spacer'],
  'máy đã báo kết thúc, phiên đầu',
);
assert.deepEqual(ids(sessionQuestions({ status: 'unknown' }, true)), ids(ALL_QUESTIONS.session));
assert.deepEqual(ids(visibleQuestions(outcomeQuestions(), { events: ['lost'] })), ['events', 'lost_date']);

// 3. Chọn: loại trừ, bỏ chọn, thứ tự cố định.
const como = patientQuestions()[0];
assert.deepEqual(toggleAnswer(como, ['none'], 'kidney'), ['kidney']);
assert.deepEqual(toggleAnswer(como, ['kidney'], 'diabetes'), ['diabetes', 'kidney']);
assert.deepEqual(toggleAnswer(como, ['diabetes'], 'none'), ['none']);
assert.equal(toggleAnswer(como, ['none'], 'none'), undefined);
assert.deepEqual(toggleAnswer(como, UNABLE, 'pad'), ['pad']);

// 4. Kiểm tra câu trả lời.
const abi = ALL_QUESTIONS.wound.find((q) => q.id === 'abi')!,
  surgery = ALL_QUESTIONS.wound.find((q) => q.id === 'surgery_date')!,
  pain = ALL_QUESTIONS.session[0],
  goal = ALL_QUESTIONS.plan[0];
assert.equal(answerProblem(abi, 0.8, TODAY), null);
for (const v of [-1, 3.1, NaN]) assert(answerProblem(abi, v, TODAY));
assert(answerProblem(pain, 3.5, TODAY));
assert.equal(answerProblem(pain, 0, TODAY), null, '0 là câu trả lời');
for (const v of ['2026-02-30', '2026-12-27', '12/20', '']) assert(answerProblem(surgery, v, TODAY), v);
assert.equal(answerProblem(surgery, UNABLE, TODAY), null);
assert(answerProblem(goal, UNABLE, TODAY), 'mục tiêu không có "Không thể đánh giá"');
assert(answerProblem(como, ['none', 'pad'], TODAY));
assert.deepEqual(problemsOf(outcomeQuestions(), { events: ['death'] }, TODAY), {}, 'ngày không bắt buộc');
assert.deepEqual(
  cleanAnswers(outcomeQuestions(), { events: ['none'], death_date: '2026-12-01' }),
  { events: ['none'] },
  'câu đã ẩn không lưu',
);
assert.equal(answerText(como, ['diabetes', 'pad']), 'Đái tháo đường, bệnh mạch chi');
assert.equal(answerText(abi, 0.85), '0,85');
assert.deepEqual(planCautions({ caution: ['none'] }, { implant: 'yes' }), ['Có máy tạo nhịp hoặc máy điện cấy']);
assert.deepEqual(planCautions({ caution: ['none'] }, undefined), []);

// 5. Lưu: quyền, vết đúng hồ sơ, giữ bản cũ.
const doctor = { id: 'u-PRIVATE', role: 'doctor', locked: false } as never;
const factors: Answers = {
  comorbidity: ['diabetes', 'pad'],
  medication: ['none'],
  dialysis: 'no',
  mobility: 'walking',
  smoking: UNABLE,
  fitzpatrick: '4',
  implant: 'no',
};
let data = {
  accounts: [],
  clinicalForms: undefined,
  deviceEvents: [],
  evaluations: [],
  devices: [],
  captureSets: [],
  patients: [
    {
      id: 'p1',
      doctorId: 'u-PRIVATE',
      researchConsent: true,
      researchCode: 'RS-1',
      name: 'PRIVATE_NAME',
      phone: 'PRIVATE_PHONE',
      birthDate: '1960-05-05',
      demographics: [{ age: 66, sex: 'Nữ', date: '2026-12-01', by: 'u-PRIVATE' }],
    },
    { id: 'p2', doctorId: 'u-PRIVATE', researchConsent: false, researchCode: 'RS-PRIVATE' },
    { id: 'p3', doctorId: 'u-khac', researchConsent: true, researchCode: 'RS-3' },
  ],
  wounds: [
    {
      id: 'w1',
      patientId: 'p1',
      code: 'VT01',
      startDate: '2026-12-01',
      status: 'active',
      location: 'PRIVATE_NOTE',
      onsetDate: '2026-11-21',
      cause: { group: 'surgical', subtype: 'incision', at: '', by: '' },
      locationCode: { region: 'trunk', site: 'back', side: 'midline' },
    },
    { id: 'w2', patientId: 'p2', code: 'VT01', startDate: '2026-12-01', status: 'active' },
    { id: 'w3', patientId: 'p1', code: 'VT02', startDate: '2026-12-01', status: 'active' },
  ],
  images: [
    { id: 'I1', patientId: 'p1', woundId: 'w1', captureDate: '2026-12-02', areaCm2: 10, history: [] },
    { id: 'I2', patientId: 'p1', woundId: 'w1', captureDate: '2026-12-20', areaCm2: 5, history: [] },
    { id: 'I3', patientId: 'p2', woundId: 'w2', captureDate: '2026-12-02', areaCm2: 9, history: [] },
  ],
  plans: [
    {
      id: 'pl1',
      patientId: 'p1',
      woundId: 'w1',
      version: 1,
      status: 'active',
      confirmed: true,
      startDate: '2026-12-03',
      endDate: '2026-12-31',
      editedAt: '2026-12-03T02:00:00Z',
      editedBy: 'u-PRIVATE',
      notes: 'PRIVATE_NOTE',
      reason: 'PRIVATE_NOTE',
      title: 'PRIVATE_NOTE',
      doseLevel: 3,
      treatmentMode: 'cold',
      durationSec: 300,
      sessionsPerDay: 1,
      phases: [{ from: '2026-12-03', to: '2026-12-31', pattern: 'n_per_week', n: 3 }],
      checks: {
        goal: 'both',
        bed_prep: 'debrided',
        moisture: UNABLE,
        sensation: 'intact',
        caution: ['tumor', 'near_eye'],
      },
    },
    {
      id: 'pl2',
      patientId: 'p1',
      woundId: 'w1',
      version: 2,
      status: 'draft',
      confirmed: false,
      startDate: '2026-12-03',
      endDate: '2026-12-31',
      editedAt: '2026-12-03T02:00:00Z',
    },
  ],
  sessions: [
    {
      sessionId: 's1',
      deviceId: 'PRIVATE_DEVICE',
      patientId: 'p1',
      woundId: 'w1',
      start: '2026-12-04T03:00:00Z',
      durationMin: 5,
      energyWh: null,
      status: 'completed',
      source: 'device',
      planId: 'pl1',
      planVersion: 1,
    },
    {
      sessionId: 's2',
      deviceId: 'PRIVATE_DEVICE',
      patientId: 'p1',
      woundId: 'w1',
      start: '2026-12-21T03:00:00Z',
      durationMin: 2,
      energyWh: null,
      status: 'unknown',
      source: 'simulated',
    },
    {
      sessionId: 's3',
      deviceId: 'PRIVATE_DEVICE',
      patientId: 'p2',
      woundId: 'w2',
      start: '2026-12-05T03:00:00Z',
      durationMin: 5,
      energyWh: null,
      status: 'completed',
      source: 'device',
    },
  ],
  reports: [
    {
      id: 'r1',
      patientId: 'p1',
      woundId: 'w1',
      date: '2026-12-05T08:00:00+07:00',
      kind: 'symptom',
      content: 'PRIVATE_TEXT',
      painLevel: 0,
      handled: true,
    },
    {
      id: 'r0',
      patientId: 'p1',
      deviceId: 'PRIVATE_DEVICE',
      date: '2026-12-03T08:00:00+07:00',
      kind: 'device',
      content: 'PRIVATE_TEXT',
      handled: false,
    },
    { id: 'r3', patientId: 'p3', date: '2026-12-03', kind: 'symptom', content: 'x', handled: false },
  ],
  sessionNotes: [{ sessionId: 's1', painBefore: 0, painAfter: 2, burning: false, at: 'PRIVATE_TIME' }],
} as unknown as AppData;
let n = 0;
const save = (input: Parameters<typeof applyClinicalForm>[1], actor = doctor) => {
  data = applyClinicalForm(data, input, { actor, id: `cf-${++n}`, now: `2026-12-26T0${n % 10}:00:00Z`, today: TODAY });
};
assert.equal(missingCount(patientQuestions(), undefined), 7);
save({ kind: 'patient', patientId: 'p1', answers: { ...factors, dialysis: 'yes' } });
save({ kind: 'patient', patientId: 'p1', answers: factors });
assert.equal(data.clinicalForms!.length, 2);
assert.equal(latestForm(data, { kind: 'patient', patientId: 'p1' })!.answers.dialysis, 'no');
assert.equal(missingCount(patientQuestions(), factors), 0);
save({ kind: 'wound', patientId: 'p1', woundId: 'w1', answers: { recurrent: 'no', surgery_date: '2026-11-20' } });
save({
  kind: 'outcome',
  patientId: 'p1',
  woundId: 'w1',
  answers: { events: ['recurrence'], recurrence_date: '2026-12-25' },
});
save({
  kind: 'session',
  patientId: 'p1',
  woundId: 'w1',
  sessionId: 's2',
  answers: { pain_max: 0, feeling: ['normal'], ending: 'early', spacer: 'spacer', skin_24h: ['redness', 'swelling'] },
});
const refuse = (input: Parameters<typeof applyClinicalForm>[1], re: RegExp, actor = doctor) =>
  assert.throws(() => save(input, actor), re);
refuse({ kind: 'patient', patientId: 'p3', answers: factors }, /bác sĩ phụ trách/);
refuse({ kind: 'patient', patientId: 'p1', answers: factors }, /bác sĩ phụ trách/, null as never);
refuse({ kind: 'patient', patientId: 'p1', answers: { ...factors, mobility: 'fly' } }, /chưa trả lời/);
refuse({ kind: 'wound', patientId: 'p1', woundId: 'w2', answers: { recurrent: 'no' } }, /không thuộc hồ sơ/);
refuse({ kind: 'session', patientId: 'p1', woundId: 'w1', sessionId: 's3', answers: {} }, /không thuộc hồ sơ/);
refuse({ kind: 'session', patientId: 'p1', woundId: 'w1', sessionId: 's2', answers: { pain_max: 1 } }, /chưa trả lời/);

// 6. Bảng xuất.
const table = (text: string) => {
  const [head, ...rows] = text
    .trim()
    .split('\n')
    .map((l) => l.split(','));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};
const out = researchTables(
  data,
  data.images.filter((i) => i.patientId === 'p1' || i.patientId === 'p2'),
);
const all = Object.values(out).join('\n');
for (const secret of ['PRIVATE', '2026-', '1960', 's1', 'cf-']) assert(!all.includes(secret), `lộ ${secret}`);
// 18:00 giờ UTC là 1 giờ sáng hôm sau ở Việt Nam: ngày kê và ngày chạy phiên tính theo ngày Việt Nam.
{
  const at = {
    ...data,
    plans: [{ ...data.plans[0], editedAt: '2026-12-01T18:00:00Z' }],
    sessions: [{ ...data.sessions[0], start: '2026-12-01T18:00:00Z' }],
  };
  const early = researchTables(
    at,
    data.images.filter((i) => i.patientId === 'p1'),
  );
  assert.equal(table(early['plans.csv'])[0].area_image_id, 'I1');
  assert.deepEqual(
    [table(early['sessions.csv'])[0].area_cm2, table(early['sessions.csv'])[0].session_day],
    ['10', '1'],
  );
}
const [pt] = table(out['patients.csv']),
  wd = table(out['wounds.csv']),
  pl = table(out['plans.csv']),
  ss = table(out['sessions.csv']);
assert.equal(table(out['patients.csv']).length, 1, 'người chưa đồng ý không vào bảng');
assert.deepEqual(
  [pt.age_group, pt.sex, pt.comorbidity, pt.smoking, pt.fitzpatrick],
  ['60-69', 'female', 'diabetes|pad', 'unable', '4'],
);
assert.equal(wd.length, 1, 'vết không có ảnh trong gói không vào bảng');
assert.deepEqual(
  [wd[0].onset_day, wd[0].surgery_day, wd[0].recurrent, wd[0].events, wd[0].recurrence_day, wd[0].foot_site],
  ['-10', '-11', 'no', 'recurrence', '24', ''],
);
assert.equal(pl.length, 1, 'bản nháp không vào bảng');
assert.deepEqual(
  [
    pl[0].effective_day,
    pl[0].area_cm2,
    pl[0].area_image_id,
    pl[0].seconds_per_cm2,
    pl[0].phases,
    pl[0].goal,
    pl[0].moisture,
    pl[0].limb_pulse,
    pl[0].caution,
  ],
  ['2', '10', 'I1', '30', '2:30:n_per_week:3', 'both', 'unable', '', 'tumor|near_eye'],
);
assert.equal(ss.length, 2);
// 00:30 ngày 03/12 giờ Việt Nam vẫn là 02/12 theo UTC: ảnh chụp ngày 03/12 phải được tính cho phác đồ, phiên và báo cáo của ngày đó.
{
  const night = '2026-12-02T17:30:00Z';
  const late = {
    ...data,
    images: data.images.map((i) => (i.id === 'I1' ? { ...i, captureDate: '2026-12-03' } : i)),
    plans: data.plans.map((x) => ({ ...x, editedAt: night })),
    sessions: data.sessions.map((s) => ({ ...s, start: night })),
  };
  const t = researchTables(
    late,
    late.images.filter((i) => i.patientId === 'p1'),
  );
  assert.deepEqual([table(t['plans.csv'])[0].area_cm2, table(t['sessions.csv'])[0].area_cm2], ['10', '10']);
  assert.equal(table(t['sessions.csv'])[0].session_day, table(t['plans.csv'])[0].effective_day);
}
assert.deepEqual(
  [
    ss[0].session_order,
    ss[0].ending,
    ss[0].energy_level,
    ss[0].seconds_per_cm2,
    ss[0].pain_max,
    ss[0].patient_pain_before,
    ss[0].patient_burning,
    ss[0].patient_stinging,
  ],
  ['1', 'full', '3', '30', '', '0', '0', ''],
);
assert.deepEqual(
  [ss[1].source, ss[1].ending, ss[1].pain_max, ss[1].skin_24h, ss[1].seconds_per_cm2, ss[1].energy_level],
  ['simulated', 'early', '0', 'redness|swelling', '24', ''],
);
const START = Date.parse(data.wounds.find((w) => w.id === 'w1')!.startDate);
const since = (day: string) => String((Date.parse(day) - START) / 86400_000);
assert.deepEqual(
  table(out['reports.csv']).map((r) => [
    r.wound_code,
    r.report_order,
    r.report_day,
    r.report_kind,
    r.pain_level,
    r.handled,
  ]),
  [
    ['', '1', since('2026-12-03'), 'device', '', '0'],
    [wd[0].wound_code, '2', since('2026-12-05'), 'symptom', '0', '1'],
  ],
);
assert(JSON.parse(out['clinical-codes.json']).tables.wound.some((q: { column: string }) => q.column === 'surgery_day'));
const none = { ...data, clinicalForms: undefined, plans: [], sessions: [] } as AppData;
assert.equal(
  table(researchTables(none, none.images)['patients.csv'])[0].comorbidity,
  '',
  'dữ liệu cũ xuất được, để trống',
);
console.log('clinicalQuestions: đạt');

// Mục tự nhập: giữ cùng mục chọn sẵn, trùng tên thì dùng mã có sẵn, gói xuất và gợi ý.
{
  const q = patientQuestions()[0];
  const v = addOther(q, ['diabetes'], '  Tăng   huyết áp ')!;
  assert.deepEqual(v, ['diabetes', 'khac:Tăng huyết áp']);
  assert.deepEqual(addOther(q, v, 'tăng huyết áp'), v);
  assert.deepEqual(addOther(q, [], 'suy thận'), ['kidney']);
  assert.deepEqual(toggleAnswer(q, v, 'pad'), ['diabetes', 'pad', 'khac:Tăng huyết áp']);
  assert.deepEqual(toggleAnswer(q, v, 'none'), ['none']);
  assert.equal(answerProblem(q, v, TODAY), null);
  assert.equal(answerProblem(q, ['khac:'], TODAY), 'Chưa chọn');
  assert.equal(answerProblem(patientQuestions()[2], 'khac:x', TODAY), 'Chưa chọn');
  assert.equal(answerText(q, v), 'Đái tháo đường, Tăng huyết áp');
  const form = (by: string, at: string) => ({
    id: at,
    kind: 'patient' as const,
    patientId: 'p',
    by,
    at,
    answers: { comorbidity: v },
  });
  assert.deepEqual(otherSuggestions({ clinicalForms: [form('a', '1'), form('b', '2')] }, q.id, 'a'), [
    'khac:Tăng huyết áp',
  ]);
  assert.deepEqual(otherSuggestions({ clinicalForms: [form('a', '1')] }, q.id, 'b'), []);
}
