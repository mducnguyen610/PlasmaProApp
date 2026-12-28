/**
 * Câu hỏi ngoài phiếu đánh giá, phục vụ bác sĩ kê liệu trình và bộ dữ liệu nghiên cứu.
 * - patient: một lần mỗi bệnh nhân. wound: một lần mỗi vết, câu thêm theo nguyên nhân.
 * - plan: mỗi lần kê hoặc đổi liệu trình, lưu trong phiên bản phác đồ (TreatmentPlan.checks).
 * - session: bác sĩ ghi sau phiên. outcome: kết cục của vết.
 * Trừ plan, mỗi lần lưu thêm một bản ghi vào AppData.clinicalForms, bản mới nhất có hiệu lực, bản cũ giữ để truy vết.
 * Mã câu và mã lựa chọn đi vào gói xuất: không đổi nghĩa mã đã có, chỉ thêm mã mới. Không có câu nào tự đặt liều.
 */
import { canManagePatient } from '../access.ts';
import { sessionOwner } from '../patient/patientSessions.ts';
import type { Account, AppData, DeviceSession, Wound } from '../types';

export type FormKind = 'patient' | 'wound' | 'session' | 'outcome';
export type QuestionSet = FormKind | 'plan';
export type Answer = string | string[] | number;
export type Answers = Record<string, Answer>;
/** Bác sĩ đã xem câu hỏi nhưng không trả lời được. Khác với chưa hỏi (không có khóa). */
export const UNABLE = 'unable';
/** Phiên bản bộ câu hỏi, ghi kèm mỗi lần lưu. Tăng khi thêm, bỏ hoặc sửa câu hỏi hay lựa chọn. */
export const QUESTION_VERSION = 2;
/**
 * Mục bác sĩ tự nhập ở câu có `other`, lưu chung mảng với mã chọn sẵn: "khac:Tăng huyết áp".
 * Chữ tự nhập ở lại trong hồ sơ; gói xuất chỉ ghi mã OTHER_CODE vì chữ có thể lẫn thông tin định danh.
 */
const OTHER_PREFIX = 'khac:';
export const OTHER_MAX = 60;
export const OTHER_CODE = 'other';
export const isOther = (code: string) => code.startsWith(OTHER_PREFIX);
export const otherText = (code: string) => code.slice(OTHER_PREFIX.length);
const fold = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');

export interface ClinicalForm {
  id: string;
  kind: FormKind;
  patientId: string;
  /** Vết của bản ghi wound, outcome và session. */
  woundId?: string;
  sessionId?: string;
  answers: Answers;
  at: string;
  by: string;
  /** Phiên bản bộ câu hỏi lúc trả lời. Bản ghi trước khi có trường này là phiên bản 1. */
  version?: number;
}

export interface Question {
  id: string;
  label: string;
  kind: 'single' | 'multi' | 'scale' | 'number' | 'date';
  options?: readonly { code: string; label: string }[];
  /** Lựa chọn loại trừ các lựa chọn khác. */
  none?: string;
  /** Cho tự nhập mục ngoài danh sách. */
  other?: boolean;
  /** Có "Không thể đánh giá". */
  unsure?: boolean;
  optional?: boolean;
  unit?: string;
  min?: number;
  max?: number;
  /** Chỉ hỏi khi câu multi kia có lựa chọn này. */
  when?: { id: string; has: string };
}

const o = (code: string, label: string) => ({ code, label });
const YES_NO = [o('no', 'Không'), o('yes', 'Có')] as const;

const PATIENT: Question[] = [
  {
    id: 'comorbidity',
    label: 'Bệnh kèm theo',
    kind: 'multi',
    other: true,
    none: 'none',
    unsure: true,
    options: [
      o('none', 'Không có'),
      o('diabetes', 'Đái tháo đường'),
      o('pad', 'Bệnh mạch chi'),
      o('kidney', 'Suy thận'),
      o('cancer', 'Ung thư'),
      o('malnutrition', 'Suy dinh dưỡng'),
      o('immunodeficiency', 'Suy giảm miễn dịch'),
    ],
  },
  {
    id: 'medication',
    label: 'Thuốc đang dùng',
    kind: 'multi',
    other: true,
    none: 'none',
    unsure: true,
    options: [
      o('none', 'Không có'),
      o('corticosteroid', 'Corticoid'),
      o('anticoagulant', 'Chống đông'),
      o('immunosuppressant', 'Ức chế miễn dịch'),
    ],
  },
  { id: 'dialysis', label: 'Lọc máu', kind: 'single', unsure: true, options: YES_NO },
  {
    id: 'mobility',
    label: 'Đi lại',
    kind: 'single',
    options: [o('walking', 'Tự đi'), o('wheelchair', 'Xe lăn'), o('bedbound', 'Nằm giường')],
  },
  {
    id: 'smoking',
    label: 'Hút thuốc',
    kind: 'single',
    unsure: true,
    options: [o('never', 'Không'), o('former', 'Đã bỏ'), o('current', 'Đang hút')],
  },
  {
    id: 'fitzpatrick',
    label: 'Màu da (Fitzpatrick)',
    kind: 'single',
    unsure: true,
    options: ['I', 'II', 'III', 'IV', 'V', 'VI'].map((v, i) => o(String(i + 1), v)),
  },
  { id: 'implant', label: 'Máy tạo nhịp hoặc máy điện cấy', kind: 'single', unsure: true, options: YES_NO },
];

const RECURRENT: Question = { id: 'recurrent', label: 'Vết tái phát?', kind: 'single', unsure: true, options: YES_NO };
const BY_CAUSE: Partial<Record<NonNullable<Wound['cause']>['group'], Question[]>> = {
  diabetic: [
    {
      id: 'foot_site',
      label: 'Vị trí trên bàn chân',
      kind: 'single',
      unsure: true,
      options: [o('forefoot', 'Phần trước'), o('mid_hind', 'Giữa hoặc sau')],
    },
    {
      id: 'foot_pulse',
      label: 'Mạch mu chân, chày sau',
      kind: 'single',
      unsure: true,
      options: [o('present', 'Bắt được ít nhất một'), o('absent', 'Không bắt được')],
    },
    {
      id: 'protective_sensation',
      label: 'Cảm giác bảo vệ',
      kind: 'single',
      unsure: true,
      options: [o('intact', 'Còn'), o('lost', 'Mất')],
    },
  ],
  pressure: [
    {
      id: 'pressure_stage',
      label: 'Giai đoạn loét tì đè',
      kind: 'single',
      unsure: true,
      options: [
        o('1', 'Giai đoạn 1'),
        o('2', 'Giai đoạn 2'),
        o('3', 'Giai đoạn 3'),
        o('4', 'Giai đoạn 4'),
        o('unstageable', 'Không phân độ được'),
        o('dti', 'Tổn thương mô sâu'),
      ],
    },
  ],
  vascular: [
    { id: 'abi', label: 'Chỉ số ABI', kind: 'number', unsure: true, min: 0, max: 3 },
    { id: 'compression', label: 'Đang băng ép', kind: 'single', options: YES_NO },
  ],
  surgical: [{ id: 'surgery_date', label: 'Ngày mổ', kind: 'date', unsure: true }],
  burn: [
    {
      id: 'burn_depth',
      label: 'Độ sâu bỏng',
      kind: 'single',
      unsure: true,
      options: [
        o('superficial', 'Độ 1'),
        o('partial_superficial', 'Độ 2 nông'),
        o('partial_deep', 'Độ 2 sâu'),
        o('full', 'Độ 3'),
      ],
    },
    { id: 'burn_tbsa', label: 'Diện tích bỏng', kind: 'number', unsure: true, unit: '% cơ thể', min: 0, max: 100 },
  ],
};

const PLAN: Question[] = [
  {
    id: 'goal',
    label: 'Mục tiêu điều trị',
    kind: 'single',
    options: [o('bacterial', 'Giảm vi khuẩn'), o('healing', 'Kích thích liền'), o('both', 'Cả hai')],
  },
  {
    id: 'bed_prep',
    label: 'Nền vết trước khi chiếu',
    kind: 'single',
    options: [o('cleaned', 'Đã làm sạch'), o('debrided', 'Đã cắt lọc'), o('not_cleaned', 'Chưa làm sạch')],
  },
  {
    id: 'moisture',
    label: 'Độ ẩm bề mặt',
    kind: 'single',
    unsure: true,
    options: [o('dry', 'Khô'), o('moist', 'Ẩm'), o('wet', 'Ướt, đọng dịch')],
  },
  {
    id: 'limb_pulse',
    label: 'Mạch ở chi có vết',
    kind: 'single',
    unsure: true,
    options: [o('present', 'Bắt được'), o('weak', 'Yếu'), o('absent', 'Không có')],
  },
  {
    id: 'sensation',
    label: 'Cảm giác quanh vết',
    kind: 'single',
    unsure: true,
    options: [o('intact', 'Còn'), o('reduced', 'Giảm'), o('lost', 'Mất')],
  },
  {
    id: 'caution',
    label: 'Điều cần thận trọng',
    kind: 'multi',
    none: 'none',
    options: [o('none', 'Không có'), o('tumor', 'U tại vết'), o('pregnancy', 'Mang thai'), o('near_eye', 'Gần mắt')],
  },
];

const SESSION: Question[] = [
  { id: 'pain_max', label: 'Đau nhất khi chiếu', kind: 'scale', unsure: true, min: 0, max: 10 },
  {
    id: 'feeling',
    label: 'Cảm giác khi chiếu',
    kind: 'multi',
    none: 'normal',
    unsure: true,
    options: [o('normal', 'Bình thường'), o('stinging', 'Châm chích'), o('burning', 'Nóng rát')],
  },
  {
    id: 'ending',
    label: 'Phiên kết thúc thế nào?',
    kind: 'single',
    options: [o('full', 'Đủ thời gian'), o('early', 'Dừng sớm')],
  },
  {
    id: 'spacer',
    label: 'Đầu phát',
    kind: 'single',
    unsure: true,
    options: [o('spacer', 'Có vòng đệm'), o('contact', 'Chạm trực tiếp')],
  },
  {
    id: 'skin_24h',
    label: 'Da 24 giờ sau phiên trước',
    kind: 'multi',
    none: 'normal',
    unsure: true,
    options: [
      o('normal', 'Bình thường'),
      o('redness', 'Đỏ'),
      o('swelling', 'Sưng'),
      o('blister', 'Phồng rộp'),
      o('more_pain', 'Đau tăng'),
    ],
  },
];

const EVENTS = [
  o('recurrence', 'Tái phát'),
  o('amputation_minor', 'Cắt cụt dưới cổ chân'),
  o('amputation_major', 'Cắt cụt trên cổ chân'),
  o('death', 'Tử vong'),
  o('lost', 'Mất theo dõi'),
] as const;
const OUTCOME: Question[] = [
  { id: 'events', label: 'Biến cố đến nay', kind: 'multi', none: 'none', options: [o('none', 'Không có'), ...EVENTS] },
  ...EVENTS.map((e): Question => ({
    id: `${e.code}_date`,
    label: `Ngày ghi nhận: ${e.label.toLowerCase()}`,
    kind: 'date',
    optional: true,
    when: { id: 'events', has: e.code },
  })),
];

/** Mọi câu, dùng cho bảng mã trong gói xuất. */
export const ALL_QUESTIONS: Record<QuestionSet, Question[]> = {
  patient: PATIENT,
  wound: [RECURRENT, ...Object.values(BY_CAUSE).flat()],
  plan: PLAN,
  session: SESSION,
  outcome: OUTCOME,
};

/** Tên cột của câu hỏi ngày trong gói xuất: chỉ xuất số ngày so với mốc của vết. */
export const dateColumn = (id: string) => id.replace(/_date$/, '_day');

/** Tên chung của bảy câu hỏi một lần về bệnh nhân, dùng ở hồ sơ, tiêu đề biểu mẫu và hướng dẫn. */
export const FACTORS = 'Bệnh nền, thuốc';
export const patientQuestions = () => PATIENT;
export const woundQuestions = (w: Pick<Wound, 'cause'>) => [
  RECURRENT,
  ...(w.cause ? (BY_CAUSE[w.cause.group] ?? []) : []),
];
/** Mạch chi chỉ hỏi khi vết ở chi hoặc chưa rõ vị trí. */
export const planQuestions = (w: Pick<Wound, 'locationCode'> | undefined) => {
  const region = w?.locationCode?.region;
  return PLAN.filter((q) => q.id !== 'limb_pulse' || (region !== 'trunk' && region !== 'head_neck'));
};
/** Không hỏi lại điều máy đã báo; không hỏi da sau phiên trước khi đây là phiên đầu. */
export const sessionQuestions = (s: Pick<DeviceSession, 'status'>, hasEarlier: boolean) =>
  SESSION.filter((q) => (q.id !== 'ending' || sessionEnding(s) === null) && (q.id !== 'skin_24h' || hasEarlier));
export const outcomeQuestions = () => OUTCOME;
export const sessionEnding = (s: Pick<DeviceSession, 'status'>): 'full' | 'early' | null =>
  s.status === 'completed' ? 'full' : s.status === 'interrupted' ? 'early' : null;

/** Chủ phiên và việc đã có phiên trước của cùng vết hay chưa. */
export function sessionContext(d: Pick<AppData, 'sessions' | 'devices' | 'deviceEvents'>, s: DeviceSession) {
  const patientId = sessionOwner(s, d);
  const hasEarlier =
    !!patientId &&
    d.sessions.some(
      (x) =>
        x.sessionId !== s.sessionId && x.start < s.start && x.woundId === s.woundId && sessionOwner(x, d) === patientId,
    );
  return { patientId, hasEarlier };
}

export interface QuestionContext {
  cause?: Wound['cause'] | null;
  session?: Pick<DeviceSession, 'status'>;
  hasEarlier?: boolean;
}
/** Bộ câu hỏi của một loại bản ghi. Ứng dụng và máy chủ cùng dùng để kiểm câu trả lời. */
export function questionsFor(kind: FormKind, { cause, session, hasEarlier = false }: QuestionContext): Question[] {
  switch (kind) {
    case 'patient':
      return patientQuestions();
    case 'wound':
      return woundQuestions({ cause: cause ?? undefined });
    case 'outcome':
      return outcomeQuestions();
    default:
      return sessionQuestions(session!, hasEarlier);
  }
}

/** Lựa chọn của câu trong gói xuất và từ điển dữ liệu: thêm mã chung cho mục tự nhập. */
export const exportOptions = (q: Question) =>
  q.other ? [...q.options!, o(OTHER_CODE, 'Khác (bác sĩ tự nhập, không xuất chữ)')] : q.options;

/** Câu đang hiện theo câu trả lời hiện có. */
export const visibleQuestions = (list: readonly Question[], a: Answers) =>
  list.filter((q) => !q.when || (Array.isArray(a[q.when.id]) && (a[q.when.id] as string[]).includes(q.when.has)));

export function toggleAnswer(q: Question, current: Answer | undefined, code: string): Answer | undefined {
  if (q.kind !== 'multi') return current === code ? undefined : code;
  const now = Array.isArray(current) ? current : [];
  if (now.includes(code)) {
    const left = now.filter((c) => c !== code);
    return left.length ? left : undefined;
  }
  if (code === q.none) return [code];
  // Giữ thứ tự của danh mục để cùng một câu trả lời luôn có cùng dạng lưu.
  const next = new Set([...now.filter((c) => c !== q.none), code]);
  return [...(q.options ?? []).map((x) => x.code).filter((c) => next.has(c)), ...[...next].filter(isOther)];
}

/** Thêm mục tự nhập. Trùng tên với lựa chọn có sẵn thì chọn lựa chọn đó; trùng mục đã nhập thì giữ nguyên. */
export function addOther(q: Question, current: Answer | undefined, text: string): Answer | undefined {
  const clean = text.trim().replace(/\s+/g, ' ').slice(0, OTHER_MAX);
  if (!q.other || !clean) return current;
  const now = Array.isArray(current) ? current : [];
  const known = q.options?.find((x) => fold(x.label) === fold(clean))?.code;
  if (known) return now.includes(known) ? now : toggleAnswer(q, now, known);
  if (now.some((c) => isOther(c) && fold(otherText(c)) === fold(clean))) return now;
  return toggleAnswer(q, now, OTHER_PREFIX + clean);
}

/** Mục chính bác sĩ này đã tự nhập cho câu hỏi, hay dùng nhất trước. Trả về cả tiền tố. */
export function otherSuggestions(
  d: Pick<AppData, 'clinicalForms'>,
  questionId: string,
  doctorId: string | undefined,
  limit = 6,
): string[] {
  const seen = new Map<string, { code: string; count: number; at: string }>();
  for (const f of d.clinicalForms ?? []) {
    const v = f.answers[questionId];
    if (!doctorId || f.by !== doctorId || !Array.isArray(v)) continue;
    for (const code of v.filter(isOther)) {
      const key = fold(otherText(code));
      const prev = seen.get(key);
      seen.set(key, { code, count: (prev?.count ?? 0) + 1, at: f.at });
    }
  }
  return [...seen.values()]
    .sort((a, b) => b.count - a.count || b.at.localeCompare(a.at))
    .slice(0, limit)
    .map((x) => x.code);
}

const realDate = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;

/** Lỗi của một câu; null là hợp lệ. */
export function answerProblem(q: Question, v: Answer | undefined, today: string): string | null {
  if (v === undefined || v === '' || (Array.isArray(v) && !v.length))
    return q.optional ? null : q.kind === 'number' || q.kind === 'date' ? 'Chưa nhập' : 'Chưa chọn';
  if (v === UNABLE) return q.unsure ? null : 'Chưa chọn';
  const known = (c: unknown) =>
    (q.options ?? []).some((x) => x.code === c) ||
    (!!q.other && typeof c === 'string' && isOther(c) && !!otherText(c).trim() && otherText(c).length <= OTHER_MAX);
  switch (q.kind) {
    case 'single':
      return known(v) ? null : 'Chưa chọn';
    case 'multi':
      return Array.isArray(v) &&
        v.every(known) &&
        new Set(v).size === v.length &&
        !(q.none && v.includes(q.none) && v.length > 1)
        ? null
        : 'Chưa chọn';
    case 'date':
      return typeof v !== 'string' || !realDate(v)
        ? 'Nhập ngày theo dạng dd/mm/yyyy'
        : v > today
          ? 'Ngày không được sau hôm nay'
          : null;
    default: {
      const ok =
        typeof v === 'number' &&
        Number.isFinite(v) &&
        v >= (q.min ?? -Infinity) &&
        v <= (q.max ?? Infinity) &&
        (q.kind !== 'scale' || Number.isInteger(v));
      return ok ? null : `Nhập số từ ${q.min} đến ${q.max}`;
    }
  }
}

export function problemsOf(list: readonly Question[], a: Answers, today: string): Record<string, string> {
  return Object.fromEntries(
    visibleQuestions(list, a).flatMap((q) => {
      const e = answerProblem(q, a[q.id], today);
      return e ? [[q.id, e]] : [];
    }),
  );
}

/** Bỏ câu đang ẩn và ô trống trước khi lưu. */
export function cleanAnswers(list: readonly Question[], a: Answers): Answers {
  return Object.fromEntries(
    visibleQuestions(list, a).flatMap((q) => {
      const v = a[q.id];
      return v === undefined || v === '' || (Array.isArray(v) && !v.length) ? [] : [[q.id, v]];
    }),
  );
}

/** Câu hỏi bệnh sử: không biết là "Không rõ". Câu phải khám mới trả lời được vẫn là "Không thể đánh giá". Mã lưu như nhau. */
const HISTORY = new Set([...PATIENT.map((q) => q.id), 'recurrent', 'surgery_date']);
export const unsureLabel = (q: Pick<Question, 'id'>) => (HISTORY.has(q.id) ? 'Không rõ' : 'Không thể đánh giá');

export function answerText(q: Question, v: Answer | undefined): string {
  if (v === undefined) return 'Chưa ghi';
  if (v === UNABLE) return unsureLabel(q);
  const label = (c: string) => q.options?.find((x) => x.code === c)?.label ?? (isOther(c) ? otherText(c) : c);
  // Mục tự nhập giữ nguyên chữ hoa (tên viết tắt, tên thuốc).
  const inline = (c: string, i: number) =>
    i && !isOther(c) ? label(c).charAt(0).toLowerCase() + label(c).slice(1) : label(c);
  if (Array.isArray(v)) return v.map(inline).join(', ');
  if (q.kind === 'date') return String(v).split('-').reverse().join('/');
  if (typeof v === 'number')
    return q.kind === 'scale' ? `${v}/${q.max}` : `${String(v).replace('.', ',')}${q.unit ? ` ${q.unit}` : ''}`;
  return label(v);
}

export interface FormTarget {
  kind: FormKind;
  patientId: string;
  woundId?: string;
  sessionId?: string;
}
const same = (f: ClinicalForm, t: FormTarget) =>
  f.kind === t.kind &&
  f.patientId === t.patientId &&
  (t.kind === 'patient' || (t.kind === 'session' ? f.sessionId === t.sessionId : f.woundId === t.woundId));
/** Bản ghi đang có hiệu lực. */
export const latestForm = (d: Pick<AppData, 'clinicalForms'>, t: FormTarget) =>
  (d.clinicalForms ?? []).filter((f) => same(f, t)).at(-1);

/** Câu còn thiếu so với bộ câu hỏi hiện tại (chưa ghi lần nào, hoặc nguyên nhân đổi nên có câu mới). */
export const missingCount = (list: readonly Question[], a: Answers | undefined) =>
  visibleQuestions(list, a ?? {}).filter((q) => !q.optional && a?.[q.id] === undefined).length;

/** Điều cần nhắc ở bước xem lại phác đồ. Chỉ nhắc, không chặn và không đổi liều. */
export function planCautions(checks: Answers, factors: Answers | undefined): string[] {
  const q = PLAN.find((x) => x.id === 'caution')!;
  const picked = Array.isArray(checks.caution) ? checks.caution.filter((c) => c !== 'none') : [];
  return [
    ...picked.map((c) => answerText(q, c)),
    ...(factors?.implant === 'yes' ? ['Có máy tạo nhịp hoặc máy điện cấy'] : []),
  ];
}

export function applyClinicalForm(
  d: AppData,
  input: FormTarget & { answers: Answers },
  ctx: { actor: Account | null | undefined; id: string; now: string; today: string },
): AppData {
  const p = d.patients.find((x) => x.id === input.patientId);
  if (!ctx.actor || !canManagePatient(ctx.actor, p))
    throw new Error('Chỉ bác sĩ phụ trách được thực hiện thao tác này.');
  if (p!.archivedAt)
    throw new Error('Hồ sơ đã lưu trữ, chỉ xem được. Khôi phục hồ sơ trước khi thêm hoặc sửa dữ liệu.');
  const w = input.woundId ? d.wounds.find((x) => x.id === input.woundId) : undefined;
  if (input.kind !== 'patient' && input.kind !== 'session' && !w) throw new Error('Không tìm thấy vết thương.');
  if (w && w.patientId !== input.patientId) throw new Error('Vết thương không thuộc hồ sơ này.');
  const s = input.kind === 'session' ? d.sessions.find((x) => x.sessionId === input.sessionId) : undefined;
  if (input.kind === 'session' && !s) throw new Error('Không tìm thấy phiên điều trị.');
  const context = s ? sessionContext(d, s) : undefined;
  if (s && (context!.patientId !== input.patientId || s.woundId !== input.woundId))
    throw new Error('Phiên không thuộc hồ sơ này.');
  const list = questionsFor(input.kind, { cause: w?.cause, session: s, hasEarlier: context?.hasEarlier });
  if (Object.keys(problemsOf(list, input.answers, ctx.today)).length)
    throw new Error('Còn câu chưa trả lời hoặc chưa hợp lệ.');
  const form: ClinicalForm = {
    id: ctx.id,
    kind: input.kind,
    patientId: input.patientId,
    ...(input.woundId ? { woundId: input.woundId } : {}),
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    answers: cleanAnswers(list, input.answers),
    at: ctx.now,
    by: ctx.actor.id,
    version: QUESTION_VERSION,
  };
  return { ...d, clinicalForms: [...(d.clinicalForms ?? []), form] };
}
