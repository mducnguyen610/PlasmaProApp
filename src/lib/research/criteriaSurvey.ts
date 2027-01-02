/**
 * Khảo sát bác sĩ sau khi dùng bộ tiêu chí đánh giá (bộ thử nghiệm V1.0: 12 cốt lõi, 13 bổ sung).
 * Hàm thuần, chạy được bằng node (src/lib/research/criteriaSurvey.test.ts).
 *
 * - Mỗi lượt mới trên tài khoản chung có mã riêng. Giữ khả năng đọc lịch sử của phản hồi cũ.
 * - Điều kiện: đã hoàn thành tối thiểu N phiếu đánh giá (mặc định 1, quản trị viên đặt) bằng ĐÚNG phiên bản của đợt. Phiếu nháp
 *   không tính. Không chặn công việc khám, đánh giá.
 * - Phiếu khảo sát không chứa thông tin định danh bệnh nhân; bản xuất CSV chỉ có mã phản hồi, mã đợt, phiên bản, mã người trả lời, khoa.
 * - Chỉ thống kê mô tả: không đặt ngưỡng, không tự loại tiêu chí, không tự đổi nhóm, không tính điểm phù hợp tổng hợp.
 * - Dữ liệu nằm trên máy này (chưa có máy chủ): kết quả là tổng hợp dữ liệu trên thiết bị, không phải toàn bệnh viện.
 */
import {
  catalogAt,
  catalogList,
  catalogName,
  CRITERIA_GROUPS,
  onAssessmentForm,
  TRIAL_LABEL,
  V11_LABEL,
  V1_LABEL,
  tierOf,
  type CatalogCriterion,
  type CriteriaCatalog,
  type GroupCode,
} from '../assessment/criteriaCatalog.ts';
import type { Account, AppData } from '../types.ts';

export const SURVEY_VERSION = 'KS-1.0';

export interface SurveyCampaign {
  id: string;
  name: string;
  /** Phiên bản kỹ thuật của danh mục được khảo sát. */
  catalogVersion: number;
  surveyVersion: string;
  /** Số phiếu đánh giá hoàn thành tối thiểu để mở khảo sát. */
  minEvaluations: number;
  status: 'open' | 'closed';
  createdAt: string;
  createdBy: string;
  closedAt?: string;
  closedBy?: string;
  /** Lịch sử mở, đóng (chỉ thêm). */
  history?: { at: string; by: string; action: 'create' | 'open' | 'close' | 'set_min' | 'update'; note?: string }[];
  /**
   * Ảnh chụp tập bác sĩ của đợt lúc đóng (đủ điều kiện, đã gửi, khoa), để kết quả lịch sử
   * không đổi theo phiếu, tài khoản, khoa phát sinh sau đó. Mở lại đợt thì bỏ ảnh chụp, tính lại theo dữ liệu hiện tại.
   */
  snapshot?: { at: string; rows: RateRow[]; usage?: UsageStats; byDepartment?: { code: string; usage: UsageStats }[] };
}
/** Một bác sĩ trong phạm vi tính tỷ lệ phản hồi. */
export interface RateRow {
  doctorId: string;
  departmentId: string | null;
  completed: number;
  eligible: boolean;
  submitted: boolean;
}

export type CorePlacement = 'keep_core' | 'to_extra' | 'remove' | 'no_basis';
export type ExtraPlacement = 'to_core' | 'keep_extra' | 'remove' | 'no_basis';
export type Placement = CorePlacement | ExtraPlacement;
export const CORE_PLACEMENTS: readonly { code: CorePlacement; label: string }[] = [
  { code: 'keep_core', label: 'Giữ trong nhóm cốt lõi' },
  { code: 'to_extra', label: 'Chuyển sang nhóm bổ sung' },
  { code: 'remove', label: 'Đề xuất loại bỏ' },
  { code: 'no_basis', label: 'Chưa đủ cơ sở nhận xét' },
];
export const EXTRA_PLACEMENTS: readonly { code: ExtraPlacement; label: string }[] = [
  { code: 'to_core', label: 'Chuyển lên nhóm cốt lõi' },
  { code: 'keep_extra', label: 'Giữ trong nhóm bổ sung' },
  { code: 'remove', label: 'Đề xuất loại bỏ' },
  { code: 'no_basis', label: 'Chưa đủ cơ sở nhận xét' },
];
export const PLACEMENT_QUESTION = 'Theo bác sĩ, tiêu chí này nên được bố trí như thế nào?';

export type LikertAnswer = 1 | 2 | 3 | 4 | 5 | 'no_basis';
export const LIKERT_LEVELS: readonly { value: 1 | 2 | 3 | 4 | 5; label: string }[] = [
  { value: 1, label: 'Hoàn toàn không đồng ý' },
  { value: 2, label: 'Không đồng ý' },
  { value: 3, label: 'Trung lập' },
  { value: 4, label: 'Đồng ý' },
  { value: 5, label: 'Hoàn toàn đồng ý' },
];
export const NO_BASIS_LABEL = 'Chưa đủ cơ sở nhận xét';
export const LIKERT_ITEMS = [
  { id: 'D1', text: 'Bộ tiêu chí phù hợp với các loại vết thương thường gặp tại khoa.' },
  { id: 'D2', text: 'Bộ tiêu chí bao quát đầy đủ thông tin cần thiết để đánh giá vết thương.' },
  { id: 'D3', text: 'Nội dung và thuật ngữ của các tiêu chí rõ ràng, dễ hiểu.' },
  { id: 'D4', text: 'Các lựa chọn trả lời phù hợp với tình huống thực tế.' },
  { id: 'D5', text: 'Bác sĩ có thể thu thập được các thông tin yêu cầu trong điều kiện làm việc hiện tại.' },
  { id: 'D6', text: 'Số lượng tiêu chí cốt lõi phù hợp.' },
  { id: 'D7', text: 'Việc phân chia tiêu chí cốt lõi và tiêu chí bổ sung phù hợp.' },
  { id: 'D8', text: 'Thời gian hoàn thành phiếu đánh giá phù hợp với quy trình làm việc.' },
  { id: 'D9', text: 'Bộ tiêu chí hỗ trợ theo dõi sự thay đổi của vết thương giữa các lần khám.' },
] as const;
export type LikertId = (typeof LIKERT_ITEMS)[number]['id'];
/** Nhóm vết thương thường gặp (phần A), dùng lại tên nhóm nguyên nhân để chọn nhanh. */
export const WOUND_GROUPS = [
  { code: 'trauma', label: 'Chấn thương' },
  { code: 'surgical', label: 'Vết mổ, sau thủ thuật' },
  { code: 'pressure', label: 'Tì đè' },
  { code: 'diabetic', label: 'Liên quan đái tháo đường' },
  { code: 'vascular', label: 'Bệnh lý mạch máu' },
  { code: 'burn', label: 'Bỏng' },
  { code: 'other', label: 'Khác' },
] as const;
/** Thang điểm đang dùng tại khoa (phần A). */
export const LOCAL_SCALES = [
  { code: 'none', label: 'Không dùng thang điểm' },
  { code: 'push', label: 'PUSH' },
  { code: 'bwat', label: 'BWAT, PWAT, revPWAT' },
  { code: 'time', label: 'TIME, TIMERS' },
  { code: 'dept', label: 'Mẫu riêng của khoa' },
  { code: 'other', label: 'Khác' },
] as const;
export const OPEN_FIELDS = [
  { id: 'missing', label: 'Những tiêu chí còn thiếu' },
  { id: 'duplicate', label: 'Những tiêu chí có nội dung trùng lặp' },
  { id: 'hard', label: 'Những tiêu chí khó đánh giá' },
  { id: 'terms', label: 'Những thuật ngữ cần chỉnh sửa' },
  { id: 'options', label: 'Những lựa chọn trả lời cần bổ sung' },
  { id: 'other', label: 'Ý kiến khác' },
] as const;
export type OpenFieldId = (typeof OPEN_FIELDS)[number]['id'];
export interface Suggestion {
  name: string;
  description: string;
  reason: string;
  measure: string;
}

export type SurveySection = 'A' | 'B' | 'C' | 'D' | 'E' | 'review';
export const SECTIONS: readonly { code: SurveySection; title: string }[] = [
  { code: 'A', title: 'Thông tin sử dụng' },
  { code: 'B', title: 'Tiêu chí cốt lõi' },
  { code: 'C', title: 'Tiêu chí bổ sung' },
  { code: 'D', title: 'Đánh giá tổng thể' },
  { code: 'E', title: 'Đề xuất cải tiến' },
  { code: 'review', title: 'Xem lại và gửi' },
];

export interface SurveyResponse {
  independent?: boolean;
  appVersion?: string;
  id: string;
  surveyVersion: string;
  catalogVersion: number;
  campaignId: string;
  respondentId: string;
  departmentId: string | null;
  status: 'draft' | 'submitted';
  /** Phần đang làm, để mở lại tiếp tục. */
  section: SurveySection;
  /** Trang trong phần B, C hoặc D. Nháp cũ bắt đầu từ trang đầu. */
  sectionPage?: number;
  partA: { departmentId: string | null; woundGroups: string[]; localScale: string | null; localScaleOther?: string };
  criteria: Record<string, { placement?: Placement; note?: string }>;
  likert: Partial<Record<LikertId, LikertAnswer>>;
  open: Partial<Record<OpenFieldId, string>>;
  suggestions: Suggestion[];
  createdAt: string;
  updatedAt: string;
  /** Lần gửi đầu tiên và lần gửi gần nhất. */
  firstSubmittedAt?: string;
  submittedAt?: string;
  revision: number;
  /**
   * Bản đang chỉnh sửa sau khi đã gửi. Tự lưu vào đây; bản chính thức (các trường trên), revision,
   * submittedAt, thống kê và CSV chỉ đổi khi bác sĩ bấm "Gửi lại khảo sát" thành công. Hủy thay đổi thì bỏ bản này.
   */
  edit?: ResponseBody & { startedAt: string; updatedAt: string };
  /** Các bản chính thức trước (mỗi lần gửi lại thêm một bản). */
  history?: (ResponseBody & { revision: number; submittedAt?: string })[];
}
/** Phần nội dung bác sĩ trả lời (không gồm mã, trạng thái, thời điểm). */
export type ResponseBody = Pick<
  SurveyResponse,
  'departmentId' | 'section' | 'sectionPage' | 'partA' | 'criteria' | 'likert' | 'open' | 'suggestions'
>;
const bodyOf = (r: ResponseBody): ResponseBody => ({
  departmentId: r.departmentId,
  section: r.section,
  sectionPage: r.sectionPage,
  partA: r.partA,
  criteria: r.criteria,
  likert: r.likert,
  open: r.open,
  suggestions: r.suggestions,
});
/** Nội dung hiện lên biểu mẫu: bản đang sửa nếu có, nếu không là bản đã lưu. */
export function responseForm(r: SurveyResponse): SurveyResponse {
  if (!r.edit) return r;
  const { startedAt: _s, updatedAt: _u, ...body } = r.edit;
  return { ...r, ...body };
}

export type SurveyStatus = 'none' | 'not_eligible' | 'not_started' | 'in_progress' | 'submitted' | 'closed';
export const SURVEY_STATUS_LABEL: Record<SurveyStatus, string> = {
  none: 'Chưa có đợt khảo sát',
  not_eligible: 'Chưa đủ điều kiện',
  not_started: 'Chưa thực hiện',
  in_progress: 'Đang thực hiện',
  submitted: 'Đã hoàn thành',
  closed: 'Đã đóng khảo sát',
};

type SData = Pick<AppData, 'evaluations' | 'criteriaCatalogs'> & {
  surveyCampaigns?: SurveyCampaign[];
  surveyResponses?: SurveyResponse[];
  accounts?: Account[];
  images?: { id: string; source: string }[];
};

export class SurveyError extends Error {}
const fail = (m: string): never => {
  throw new SurveyError(m);
};

// ---- Đợt khảo sát ----
export const campaignsOf = (d: Pick<SData, 'surveyCampaigns'>) => d.surveyCampaigns ?? [];
/** Đợt đang mở mới nhất (nếu có). */
export function openCampaign(d: Pick<SData, 'surveyCampaigns'>): SurveyCampaign | undefined {
  return campaignsOf(d)
    .filter((c) => c.status === 'open')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}
/** Phiên bản danh mục đang khảo sát (đợt mở): không sửa trực tiếp. */
export const lockedVersions = (d: Pick<SData, 'surveyCampaigns'>) =>
  campaignsOf(d)
    .filter((c) => c.status === 'open')
    .map((c) => c.catalogVersion);
const isAdmin = (a: Account | null | undefined) => !!a && a.role === 'admin' && !a.locked && !a.pendingApproval;
const isDoctor = (a: Account | null | undefined) => !!a && a.role === 'doctor' && !a.locked && !a.pendingApproval;
export const canManageSurvey = isAdmin;

export function applyCreateCampaign<D extends SData>(
  d: D,
  input: { id: string; name: string; catalogVersion: number; minEvaluations: number },
  ctx: { actor: Account | null; now: string },
): D {
  if (!isAdmin(ctx.actor)) fail('Chỉ quản trị viên được tạo đợt khảo sát.');
  const name = input.name.trim();
  if (!name) fail('Nhập tên đợt khảo sát.');
  if (!catalogAt(d, input.catalogVersion)) fail('Chọn phiên bản danh mục.');
  if (!Number.isInteger(input.minEvaluations) || input.minEvaluations < 1 || input.minEvaluations > 100)
    fail('Số phiếu tối thiểu từ 1 đến 100.');
  if (campaignsOf(d).some((c) => c.id === input.id)) return d;
  const c: SurveyCampaign = {
    id: input.id,
    name,
    catalogVersion: input.catalogVersion,
    surveyVersion: SURVEY_VERSION,
    minEvaluations: input.minEvaluations,
    status: 'open',
    createdAt: ctx.now,
    createdBy: ctx.actor!.id,
    history: [{ at: ctx.now, by: ctx.actor!.id, action: 'create' }],
  };
  return { ...d, surveyCampaigns: [...campaignsOf(d), c] };
}
export function applyCampaignStatus<D extends SData>(
  d: D,
  id: string,
  status: 'open' | 'closed',
  ctx: { actor: Account | null; now: string },
): D {
  if (!isAdmin(ctx.actor)) fail('Chỉ quản trị viên được mở, đóng đợt khảo sát.');
  const c = campaignsOf(d).find((x) => x.id === id) ?? fail('Không tìm thấy đợt khảo sát.');
  if (c.status === status) return d;
  const next: SurveyCampaign = {
    ...c,
    status,
    ...(status === 'closed' ? { closedAt: ctx.now, closedBy: ctx.actor!.id } : {}),
    history: [...(c.history ?? []), { at: ctx.now, by: ctx.actor!.id, action: status === 'open' ? 'open' : 'close' }],
  };
  if (status === 'open') {
    delete next.closedAt;
    delete next.closedBy;
    delete next.snapshot;
  } else {
    // Phiếu có thể được chỉnh sửa tại chỗ sau ngày đóng. Chỉ lưu số liệu tổng hợp.
    const rows = rateRows(d, c, ctx.now);
    const codes = new Set(rows.flatMap((r) => (r.departmentId ? [r.departmentId] : [])));
    next.snapshot = {
      at: ctx.now,
      rows,
      usage: usageStats(d, c.catalogVersion, { until: ctx.now }),
      byDepartment: [...codes].map((code) => ({
        code,
        usage: usageStats(d, c.catalogVersion, {
          until: ctx.now,
          doctorIds: new Set(rows.filter((r) => r.departmentId === code).map((r) => r.doctorId)),
        }),
      })),
    };
  }
  return { ...d, surveyCampaigns: campaignsOf(d).map((x) => (x.id === id ? next : x)) };
}
/**
 * Điều kiện tối thiểu khóa khi đợt đã đóng hoặc đã có phản hồi chính thức đầu tiên
 * (đổi lúc đó làm tử số, mẫu số không cùng quy tắc). Muốn đổi điều kiện thì tạo đợt khảo sát mới. null là còn sửa được.
 */
export function minLockReason(d: Pick<SData, 'surveyResponses'>, c: SurveyCampaign): string | null {
  if (c.status === 'closed') return 'Đợt khảo sát đã đóng: không sửa điều kiện.';
  if ((d.surveyResponses ?? []).some((r) => r.campaignId === c.id && r.revision > 0))
    return 'Đợt đã có phản hồi chính thức nên điều kiện tối thiểu đã khóa. Muốn đổi điều kiện, tạo đợt khảo sát mới.';
  return null;
}
export function applyCampaignMin<D extends SData>(
  d: D,
  id: string,
  minEvaluations: number,
  ctx: { actor: Account | null; now: string },
): D {
  if (!isAdmin(ctx.actor)) fail('Chỉ quản trị viên được đặt số phiếu tối thiểu.');
  if (!Number.isInteger(minEvaluations) || minEvaluations < 1 || minEvaluations > 100)
    fail('Số phiếu tối thiểu từ 1 đến 100.');
  const c = campaignsOf(d).find((x) => x.id === id) ?? fail('Không tìm thấy đợt khảo sát.');
  const locked = minLockReason(d, c);
  if (locked) fail(locked);
  if (c.minEvaluations === minEvaluations) return d;
  return {
    ...d,
    surveyCampaigns: campaignsOf(d).map((x) =>
      x.id === id
        ? {
            ...x,
            minEvaluations,
            history: [
              ...(x.history ?? []),
              {
                at: ctx.now,
                by: ctx.actor!.id,
                action: 'set_min' as const,
                note: `${c.minEvaluations} → ${minEvaluations}`,
              },
            ],
          }
        : x,
    ),
  };
}

/** Đợt mặc định đang mở mà chưa có phản hồi thì chuyển sang bộ tiêu chí hiện hành. Đã có phản hồi thì giữ phiên bản đang khảo sát. */
const campaignName = (label: string) => `Khảo sát bộ tiêu chí ${label}, đợt 1`;
function moveUnansweredCampaign<D extends SData>(d: D, now: string): D {
  const c = d.surveyCampaigns?.find((x) => x.id === DEFAULT_CAMPAIGN_ID && x.status === 'open');
  const next = catalogList(d).find((x) => x.label === TRIAL_LABEL && !x.prepared);
  if (!c || !next || c.catalogVersion === next.version || (d.surveyResponses ?? []).some((r) => r.campaignId === c.id))
    return d;
  if (![V1_LABEL, `${V1_LABEL} (bản đầu)`, V11_LABEL].includes(catalogAt(d, c.catalogVersion)?.label ?? '')) return d;
  const moved: SurveyCampaign = {
    ...c,
    name: [V1_LABEL, V11_LABEL].some((label) => c.name === campaignName(label)) ? campaignName(TRIAL_LABEL) : c.name,
    catalogVersion: next.version,
    history: [...(c.history ?? []), { at: now, by: 'he-thong', action: 'update', note: `Chuyển sang ${TRIAL_LABEL}` }],
  };
  return { ...d, surveyCampaigns: d.surveyCampaigns!.map((x) => (x.id === c.id ? moved : x)) };
}

/**
 * Đợt khảo sát mặc định cho bộ thử nghiệm V1.0 (mở, tối thiểu 1 phiếu), chỉ tạo một lần khi dữ liệu CHƯA từng có danh sách đợt.
 * Quản trị viên đóng, mở, đổi số phiếu tối thiểu hoặc tạo đợt khác ở màn Khảo sát tiêu chí.
 */
export const DEFAULT_CAMPAIGN_ID = 'KS-V1-DOT1';
export function ensureDefaultCampaign<D extends SData>(d: D, now: string): D {
  if (d.surveyCampaigns) return moveUnansweredCampaign(d, now);
  const trial = catalogList(d).find((c) => c.label === TRIAL_LABEL && !c.prepared);
  if (!trial) return { ...d, surveyCampaigns: [] };
  const c: SurveyCampaign = {
    id: DEFAULT_CAMPAIGN_ID,
    name: campaignName(TRIAL_LABEL),
    catalogVersion: trial.version,
    surveyVersion: SURVEY_VERSION,
    minEvaluations: 1,
    status: 'open',
    createdAt: now,
    createdBy: 'he-thong',
    history: [{ at: now, by: 'he-thong', action: 'create', note: 'Đợt mặc định khi nâng cấp' }],
  };
  return { ...d, surveyCampaigns: [c] };
}

// ---- Điều kiện và trạng thái của bác sĩ ----
/** Phiếu đánh giá đã HOÀN THÀNH của bác sĩ bằng đúng phiên bản (phiếu nháp không nằm trong evaluations). */
export function completedWithVersion(
  d: Pick<SData, 'evaluations' | 'images'>,
  doctorId: string,
  version: number,
  asOf?: string,
) {
  return d.evaluations.filter(
    (e) =>
      e.doctorId === doctorId &&
      e.criteria?.catalogVersion === version &&
      !isSample(d, e) &&
      (!asOf || (e.createdAt ?? e.criteria.confirmedAt ?? e.evaluatedAt ?? e.date) <= asOf),
  );
}
/** Phiếu trên ảnh mô phỏng (dữ liệu mẫu) không tính vào điều kiện, tỷ lệ, thống kê sử dụng thực tế. */
const isSample = (d: Pick<SData, 'images'>, e: { imageId?: string }) =>
  !!e.imageId && (d.images ?? []).some((i) => i.id === e.imageId && i.source === 'demo');
export function responseOf(
  d: Pick<SData, 'surveyResponses'>,
  campaignId: string,
  doctorId: string,
): SurveyResponse | undefined {
  return (d.surveyResponses ?? [])
    .filter((r) => r.campaignId === campaignId && r.respondentId === doctorId)
    .reverse()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}
export interface DoctorSurveyState {
  campaign: SurveyCampaign | undefined;
  status: SurveyStatus;
  completed: number;
  needed: number;
  response?: SurveyResponse;
  startedAt: string | null;
  editing: boolean;
}
export function doctorSurveyState(d: SData, doctorId: string): DoctorSurveyState {
  const open = openCampaign(d);
  // Không có đợt mở: hiện đợt gần nhất (đã đóng) nếu bác sĩ có phản hồi.
  const last = campaignsOf(d)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const c = open ?? last;
  if (!c) return { campaign: undefined, status: 'none', completed: 0, needed: 0, startedAt: null, editing: false };
  const done = completedWithVersion(d, doctorId, c.catalogVersion);
  const startedAt = done.map((e) => e.evaluatedAt ?? e.date).sort()[0] ?? null;
  const response = responseOf(d, c.id, doctorId);
  const base = {
    campaign: c,
    completed: done.length,
    needed: c.minEvaluations,
    response,
    startedAt,
    editing: response?.status === 'submitted' && !!response.edit,
  };
  if (c.status === 'closed') return { ...base, status: 'closed' };
  if (response?.status === 'submitted') return { ...base, status: 'submitted' };
  if (done.length < c.minEvaluations) return { ...base, status: 'not_eligible' };
  if (response) return { ...base, status: 'in_progress' };
  return { ...base, status: 'not_started' };
}
/** Nhắc nhở ở trang chủ: đủ điều kiện mà chưa gửi. Không chặn công việc. */
export const surveyReminder = (s: DoctorSurveyState) => s.status === 'not_started' || s.status === 'in_progress';

// ---- Phản hồi ----
export function newResponse(input: {
  id: string;
  campaign: SurveyCampaign;
  doctor: Account;
  now: string;
}): SurveyResponse {
  const dep = input.doctor.departmentCode ?? null;
  return {
    id: input.id,
    surveyVersion: input.campaign.surveyVersion,
    catalogVersion: input.campaign.catalogVersion,
    campaignId: input.campaign.id,
    respondentId: input.doctor.id,
    departmentId: dep,
    status: 'draft',
    section: 'A',
    partA: { departmentId: dep, woundGroups: [], localScale: null },
    criteria: {},
    likert: {},
    open: {},
    suggestions: [],
    createdAt: input.now,
    updatedAt: input.now,
    revision: 0,
  };
}
const surveyCatalog = (d: SData, r: Pick<SurveyResponse, 'catalogVersion'>) =>
  catalogAt(d, r.catalogVersion) ?? fail('Không tìm thấy phiên bản danh mục của đợt khảo sát.');
/** Tiêu chí được khảo sát (đang dùng trong phiên bản), theo tầng. */
export function surveyCriteria(cat: CriteriaCatalog, tier: 'core' | 'extra'): CatalogCriterion[] {
  // Chỉ hỏi về tiêu chí bác sĩ thấy trên phiếu (chiều dài, chiều rộng đã bỏ khỏi phiếu, xem onAssessmentForm).
  return CRITERIA_GROUPS.flatMap((g) =>
    cat.criteria.filter((c) => c.group === g.code && onAssessmentForm(c) && tierOf(c) === tier),
  );
}
export const placementsFor = (c: CatalogCriterion) => (tierOf(c) === 'core' ? CORE_PLACEMENTS : EXTRA_PLACEMENTS);

export interface SurveyProblem {
  section: SurveySection;
  id: string | null;
  message: string;
}
/** Mục còn thiếu để gửi. Ghi chú, đề xuất là tùy chọn. Mọi tiêu chí và nhận định phải có câu trả lời (kể cả "Chưa đủ cơ sở nhận xét"). */
export function responseProblems(cat: CriteriaCatalog, r: SurveyResponse): SurveyProblem[] {
  const out: SurveyProblem[] = [];
  if (!r.partA.departmentId) out.push({ section: 'A', id: 'khoa', message: 'Chọn khoa công tác.' });
  if (!r.partA.woundGroups.length)
    out.push({ section: 'A', id: 'nhom-vet', message: 'Chọn ít nhất một nhóm vết thương thường gặp.' });
  for (const [sec, tier] of [
    ['B', 'core'],
    ['C', 'extra'],
  ] as const) {
    for (const c of surveyCriteria(cat, tier)) {
      const p = r.criteria[c.id]?.placement;
      if (!p || !placementsFor(c).some((x) => x.code === p))
        out.push({ section: sec, id: c.id, message: `${c.name}: chưa chọn cách bố trí.` });
    }
  }
  for (const it of LIKERT_ITEMS)
    if (r.likert[it.id] === undefined)
      out.push({ section: 'D', id: it.id, message: `${it.id}: chưa chọn mức đồng ý.` });
  r.suggestions.forEach((s, i) => {
    if (!s.name.trim()) out.push({ section: 'E', id: `de-xuat-${i}`, message: `Đề xuất ${i + 1}: nhập tên tiêu chí.` });
  });
  return out;
}
const clean = (r: SurveyResponse): SurveyResponse => ({
  ...r,
  open: Object.fromEntries(
    Object.entries(r.open)
      .map(([k, v]) => [k, (v ?? '').slice(0, 2000)])
      .filter(([, v]) => (v as string).trim()),
  ) as SurveyResponse['open'],
  criteria: Object.fromEntries(
    Object.entries(r.criteria)
      .map(([k, v]) => [
        k,
        {
          ...(v.placement ? { placement: v.placement } : {}),
          ...(v.note?.trim() ? { note: v.note.slice(0, 1000) } : {}),
        },
      ])
      .filter(([, v]) => Object.keys(v as object).length),
  ),
  suggestions: r.suggestions.map((s) => ({
    name: s.name.slice(0, 200),
    description: s.description.slice(0, 1000),
    reason: s.reason.slice(0, 1000),
    measure: s.measure.slice(0, 300),
  })),
});
function guard(d: SData, actor: Account | null, r: SurveyResponse): SurveyCampaign {
  if (!isDoctor(actor)) fail('Chỉ bác sĩ được trả lời khảo sát.');
  if (r.respondentId !== actor!.id) fail('Chỉ người trả lời được sửa phản hồi của mình.');
  const c = campaignsOf(d).find((x) => x.id === r.campaignId) ?? fail('Không tìm thấy đợt khảo sát.');
  if (c.status !== 'open') fail('Đợt khảo sát đã đóng, không sửa được phản hồi.');
  if (c.catalogVersion !== r.catalogVersion) fail('Phản hồi không khớp phiên bản danh mục của đợt.');
  return c;
}
function priorResponse(d: SData, r: SurveyResponse) {
  const match = d.surveyResponses?.find((x) => x.id === r.id);
  if (match && (match.respondentId !== r.respondentId || match.campaignId !== r.campaignId))
    fail('Mã phản hồi không hợp lệ.');
  if (match?.independent && match.status === 'submitted') fail('Lượt khảo sát đã đóng.');
  if (r.independent || match?.independent) {
    if (match?.status === 'submitted') fail('Hãy bắt đầu lượt mới.');
    return match;
  }
  // Tương thích biểu mẫu cũ trước khi hỗ trợ nhiều lượt.
  return responseOf(d, r.campaignId, r.respondentId);
}
export function applySaveResponse<D extends SData>(
  d: D,
  r: SurveyResponse,
  ctx: { actor: Account | null; now: string },
): D {
  guard(d, ctx.actor, r);
  const list = d.surveyResponses ?? [];
  const existing = priorResponse(d, r);
  if (existing && existing.id !== r.id) fail('Bác sĩ đã có phản hồi cho đợt này.');
  const body = bodyOf({ ...clean(r), departmentId: r.partA.departmentId ?? r.departmentId });
  // Đã gửi thì tự lưu vào bản đang sửa; bản chính thức, revision, submittedAt giữ nguyên.
  if (existing?.status === 'submitted') {
    const edit = { ...body, startedAt: existing.edit?.startedAt ?? ctx.now, updatedAt: ctx.now };
    return { ...d, surveyResponses: list.map((x) => (x.id === existing.id ? { ...existing, edit } : x)) };
  }
  const next: SurveyResponse = { ...clean(r), ...body, status: 'draft', updatedAt: ctx.now };
  delete next.edit;
  delete next.history;
  if (existing) {
    next.createdAt = existing.createdAt;
    next.revision = existing.revision;
    next.firstSubmittedAt = existing.firstSubmittedAt;
    next.submittedAt = existing.submittedAt;
  }
  return { ...d, surveyResponses: existing ? list.map((x) => (x.id === existing.id ? next : x)) : [...list, next] };
}
/** Hủy thay đổi chưa gửi: bỏ bản đang sửa, bản đã gửi giữ nguyên. */
export function applyDiscardResponseEdit<D extends SData>(
  d: D,
  campaignId: string,
  ctx: { actor: Account | null; now: string },
): D {
  if (!isDoctor(ctx.actor)) fail('Chỉ bác sĩ được trả lời khảo sát.');
  const existing = responseOf(d, campaignId, ctx.actor!.id);
  if (!existing?.edit) return d;
  const { edit: _e, ...rest } = existing;
  return { ...d, surveyResponses: (d.surveyResponses ?? []).map((x) => (x.id === existing.id ? rest : x)) };
}
/** Gửi (hoặc gửi lại sau khi sửa): đủ điều kiện, đủ câu trả lời. Không tạo bản ghi mới. */
export function applySubmitResponse<D extends SData>(
  d: D,
  r: SurveyResponse,
  ctx: { actor: Account | null; now: string },
): D {
  const c = guard(d, ctx.actor, r);
  if (completedWithVersion(d, ctx.actor!.id, c.catalogVersion).length < c.minEvaluations)
    fail(
      `Cần hoàn thành tối thiểu ${c.minEvaluations} phiếu đánh giá bằng ${catalogName(surveyCatalog(d, r))} trước khi gửi khảo sát.`,
    );
  const probs = responseProblems(surveyCatalog(d, r), r);
  if (probs.length) fail(probs[0].message);
  const existing = priorResponse(d, r);
  if (existing && existing.id !== r.id) fail('Bác sĩ đã có phản hồi cho đợt này.');
  const body = bodyOf({ ...clean(r), departmentId: r.partA.departmentId ?? r.departmentId });
  // Gửi lại: bản chính thức trước vào lịch sử; giữ lần gửi đầu; revision tăng đúng một; bản đang sửa được bỏ.
  const prevOfficial =
    existing?.status === 'submitted'
      ? [
          ...(existing.history ?? []),
          { ...bodyOf(existing), revision: existing.revision, submittedAt: existing.submittedAt },
        ]
      : existing?.history;
  const next: SurveyResponse = {
    ...(existing ?? r),
    ...body,
    status: 'submitted',
    section: 'review',
    updatedAt: ctx.now,
    submittedAt: ctx.now,
    firstSubmittedAt: existing?.firstSubmittedAt ?? ctx.now,
    revision: (existing?.revision ?? 0) + 1,
    createdAt: existing?.createdAt ?? r.createdAt,
    ...(prevOfficial?.length ? { history: prevOfficial } : {}),
  };
  delete next.edit;
  const list = d.surveyResponses ?? [];
  return { ...d, surveyResponses: existing ? list.map((x) => (x.id === existing.id ? next : x)) : [...list, next] };
}

// ---- Thống kê sử dụng thực tế (từ phiếu đánh giá đã hoàn thành) ----
export interface UsageRow {
  criterionId: string;
  name: string;
  tier: 'core' | 'extra';
  group: GroupCode;
  forms: number;
  shown: number;
  notShown: number;
  recorded: number;
  notApplicable: number;
  unable: number;
  blankShown: number;
  fromImage: number;
  manual: number;
}
export interface UsageStats {
  version: number;
  forms: number;
  extrasOpened: number;
  activeMs: { n: number; median: number | null; q1: number | null; q3: number | null };
  rows: UsageRow[];
}
export function quantiles(xs: number[]): { median: number | null; q1: number | null; q3: number | null } {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  const q = (p: number) => {
    if (!s.length) return null;
    const pos = (s.length - 1) * p,
      lo = Math.floor(pos),
      hi = Math.ceil(pos);
    return s[lo] + (s[hi] - s[lo]) * (pos - lo);
  };
  return {
    median: s.length >= 1 ? q(0.5) : null,
    q1: s.length >= 4 ? q(0.25) : null,
    q3: s.length >= 4 ? q(0.75) : null,
  };
}
export function usageStats(
  d: SData,
  version: number,
  filter?: { doctorIds?: Set<string>; until?: string },
): UsageStats {
  const cat = catalogAt(d, version);
  // Phiếu nháp không nằm trong evaluations; bản đã chỉnh sửa thay tại chỗ (bản cũ ở evaluationRevisions) nên mỗi phiếu đếm một lần.
  const evs = d.evaluations.filter(
    (e) =>
      e.criteria?.catalogVersion === version &&
      !isSample(d, e) &&
      (!filter?.doctorIds || filter.doctorIds.has(e.doctorId)) &&
      (!filter?.until || (e.createdAt ?? e.criteria.confirmedAt ?? e.evaluatedAt ?? e.date) <= filter.until),
  );
  const crit = cat
    ? CRITERIA_GROUPS.flatMap((g) => cat.criteria.filter((c) => c.group === g.code && onAssessmentForm(c)))
    : [];
  const rows: UsageRow[] = crit.map((c) => {
    const row: UsageRow = {
      criterionId: c.id,
      name: c.name,
      tier: tierOf(c),
      group: c.group,
      forms: evs.length,
      shown: 0,
      notShown: 0,
      recorded: 0,
      notApplicable: 0,
      unable: 0,
      blankShown: 0,
      fromImage: 0,
      manual: 0,
    };
    for (const e of evs) {
      const a = e.criteria!;
      const r = a.results.find((x) => x.criterionId === c.id);
      // Phiếu không ghi danh sách tiêu chí đã hiện (phiếu trước khi đo): coi tiêu chí cốt lõi là đã hiện, bổ sung là chưa hiện.
      const shown = a.usage ? a.usage.shown.includes(c.id) : tierOf(c) === 'core';
      if (!shown) {
        row.notShown++;
        // Giá trị lấy từ ảnh (tỷ lệ biểu mô, giả mạc) vẫn được lưu khi phần bổ sung thu gọn.
        if (
          r &&
          (r.status === 'assessed' || r.status === 'no_sign') &&
          (r.source === 'tissue_label' || r.source === 'measure_confirmed')
        ) {
          row.recorded++;
          row.fromImage++;
        }
        continue;
      }
      row.shown++;
      if (!r || r.status === 'empty' || r.status === 'not_measured') {
        row.blankShown++;
        continue;
      }
      if (r.status === 'not_applicable') row.notApplicable++;
      else if (r.status === 'unable') row.unable++;
      else {
        row.recorded++;
        if (r.source === 'tissue_label' || r.source === 'measure_confirmed' || r.source === 'geometry') row.fromImage++;
        else row.manual++;
      }
    }
    return row;
  });
  const times = evs.map((e) => e.criteria?.usage?.activeMs).filter((x): x is number => typeof x === 'number' && x > 0);
  return {
    version,
    forms: evs.length,
    extrasOpened: evs.filter((e) => (e.criteria?.usage?.extrasOpened ?? 0) > 0).length,
    activeMs: { n: times.length, ...quantiles(times) },
    rows,
  };
}

/** Đợt cũ chưa lưu thống kê dùng mốc đóng và danh sách bác sĩ nếu có. */
export function campaignUsage(d: SData, c: SurveyCampaign, department?: string): UsageStats {
  const closed = c.status === 'closed';
  const snapshot = closed ? c.snapshot : undefined;
  if (snapshot?.usage && snapshot.byDepartment) {
    if (!department) return snapshot.usage;
    return (
      snapshot.byDepartment.find((x) => x.code === department)?.usage ??
      usageStats({ ...d, evaluations: [] }, c.catalogVersion)
    );
  }
  const rows = department ? (snapshot?.rows ?? rateRows(d, c)) : [];
  return usageStats(d, c.catalogVersion, {
    until: closed ? c.closedAt : undefined,
    doctorIds: department
      ? new Set(rows.filter((r) => r.departmentId === department).map((r) => r.doctorId))
      : undefined,
  });
}

// ---- Kết quả khảo sát ----
export interface ResultFilter {
  campaignId?: string;
  departmentId?: string;
  catalogVersion?: number;
}
export function submittedResponses(d: SData, f: ResultFilter = {}): SurveyResponse[] {
  return (d.surveyResponses ?? []).filter(
    (r) =>
      r.status === 'submitted' &&
      (!f.campaignId || r.campaignId === f.campaignId) &&
      (!f.departmentId || r.departmentId === f.departmentId) &&
      (f.catalogVersion === undefined || r.catalogVersion === f.catalogVersion),
  );
}
export interface PlacementRow {
  criterionId: string;
  name: string;
  tier: 'core' | 'extra';
  /** Số phản hồi có câu trả lời cho tiêu chí này (mẫu số đầy đủ). */
  answered: number;
  /** Phản hồi hợp lệ = đã trả lời trừ "Chưa đủ cơ sở nhận xét" (mẫu số của các tỷ lệ). */
  valid: number;
  core: number;
  extra: number;
  remove: number;
  noBasis: number;
  notes: string[];
}
export function placementResults(d: SData, cat: CriteriaCatalog, responses: SurveyResponse[]): PlacementRow[] {
  return (['core', 'extra'] as const).flatMap((tier) =>
    surveyCriteria(cat, tier).map((c) => {
      const row: PlacementRow = {
        criterionId: c.id,
        name: c.name,
        tier,
        answered: 0,
        valid: 0,
        core: 0,
        extra: 0,
        remove: 0,
        noBasis: 0,
        notes: [],
      };
      for (const r of responses) {
        const a = r.criteria[c.id];
        if (a?.note?.trim()) row.notes.push(a.note.trim());
        if (!a?.placement) continue;
        row.answered++;
        if (a.placement === 'no_basis') {
          row.noBasis++;
          continue;
        }
        row.valid++;
        if (a.placement === 'keep_core' || a.placement === 'to_core') row.core++;
        else if (a.placement === 'to_extra' || a.placement === 'keep_extra') row.extra++;
        else if (a.placement === 'remove') row.remove++;
      }
      return row;
    }),
  );
}
export interface LikertRow {
  id: LikertId;
  text: string;
  answered: number;
  valid: number;
  noBasis: number;
  counts: Record<1 | 2 | 3 | 4 | 5, number>;
  median: number | null;
  q1: number | null;
  q3: number | null;
}
export function likertResults(responses: SurveyResponse[]): LikertRow[] {
  return LIKERT_ITEMS.map((it) => {
    const vals = responses.map((r) => r.likert[it.id]).filter((v) => v !== undefined) as LikertAnswer[];
    const nums = vals.filter((v): v is 1 | 2 | 3 | 4 | 5 => typeof v === 'number');
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<1 | 2 | 3 | 4 | 5, number>;
    for (const v of nums) counts[v]++;
    // Trung vị cần ít nhất 3 phản hồi hợp lệ; khoảng tứ phân vị cần ít nhất 4.
    const q = nums.length >= 3 ? quantiles(nums) : { median: null, q1: null, q3: null };
    return {
      id: it.id,
      text: it.text,
      answered: vals.length,
      valid: nums.length,
      noBasis: vals.length - nums.length,
      counts,
      ...q,
    };
  });
}
export const pct = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 1000) / 10 : null);

// ---- Tỷ lệ phản hồi ----
/**
 * Tập bác sĩ của đợt. Mỗi bác sĩ một dòng. Đã gửi phản hồi chính thức: luôn trong mẫu số, khoa là khoa
 * lúc gửi. Chưa gửi: trong mẫu số khi tài khoản còn hoạt động và đủ số phiếu tối thiểu bằng đúng phiên bản (phiếu mẫu, nháp không tính);
 * khoa là khoa hiện tại. Nhờ vậy tử số luôn là tập con của mẫu số.
 */
export function rateRows(d: SData, c: SurveyCampaign, asOf?: string): RateRow[] {
  const resp = (d.surveyResponses ?? []).filter(
    (r) =>
      r.campaignId === c.id &&
      r.catalogVersion === c.catalogVersion &&
      r.revision > 0 &&
      (!asOf || (r.firstSubmittedAt ?? '') <= asOf),
  );
  const doctors = (d.accounts ?? []).filter((a) => a.role === 'doctor');
  const ids = new Set([...doctors.map((a) => a.id), ...resp.map((r) => r.respondentId)]);
  return [...ids].map((id) => {
    const a = doctors.find((x) => x.id === id);
    const r = resp.find((x) => x.respondentId === id);
    const completed = completedWithVersion(d, id, c.catalogVersion, asOf).length;
    const active = !!a && !a.locked && !a.pendingApproval;
    return {
      doctorId: id,
      departmentId: r ? r.departmentId : (a?.departmentCode ?? null),
      completed,
      submitted: !!r,
      eligible: !!r || (active && completed >= c.minEvaluations),
    };
  });
}
export interface ResponseRate {
  numerator: number;
  denominator: number;
  pct: number | null;
  asOf: string | null;
}
/** Tỷ lệ = bác sĩ đủ điều kiện đã gửi / bác sĩ đủ điều kiện, cùng đợt, phiên bản, phạm vi thiết bị và khoa. Mẫu số 0: pct null ("Chưa có dữ liệu"). */
export function responseRate(d: SData, c: SurveyCampaign, f: { departmentId?: string } = {}): ResponseRate {
  const rows = (c.status === 'closed' && c.snapshot ? c.snapshot.rows : rateRows(d, c)).filter(
    (r) => r.eligible && (!f.departmentId || r.departmentId === f.departmentId),
  );
  const numerator = rows.filter((r) => r.submitted).length;
  return {
    numerator,
    denominator: rows.length,
    pct: pct(numerator, rows.length),
    asOf: c.status === 'closed' ? (c.snapshot?.at ?? c.closedAt ?? null) : null,
  };
}

// ---- Xuất CSV ----
const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r;]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s;
};
/**
 * Một dòng cho mỗi câu trả lời (dạng dài), kèm mã phản hồi, mã đợt, phiên bản khảo sát, phiên bản danh mục để gộp và loại trùng giữa
 * nhiều thiết bị. Không có thông tin bệnh nhân. Phản hồi nháp không xuất.
 */
export function surveyCsv(d: SData, responses: SurveyResponse[]): string {
  const head = [
    'response_id',
    'campaign_id',
    'survey_version',
    'catalog_version',
    'catalog_label',
    'respondent_id',
    'department_id',
    'revision',
    'first_submitted_at',
    'submitted_at',
    'updated_at',
    'section',
    'item_id',
    'item_label',
    'answer',
    'note',
  ];
  const rows: unknown[][] = [];
  for (const r of responses) {
    const cat = catalogAt(d, r.catalogVersion);
    const base = [
      r.id,
      r.campaignId,
      r.surveyVersion,
      r.catalogVersion,
      cat ? catalogName(cat) : '',
      r.respondentId,
      r.departmentId ?? '',
      r.revision,
      r.firstSubmittedAt ?? '',
      r.submittedAt ?? '',
      r.updatedAt,
    ];
    rows.push([...base, 'A', 'department', 'Khoa công tác', r.partA.departmentId ?? '', '']);
    rows.push([...base, 'A', 'wound_groups', 'Nhóm vết thương thường gặp', r.partA.woundGroups.join('|'), '']);
    rows.push([
      ...base,
      'A',
      'local_scale',
      'Thang điểm đang dùng tại khoa',
      r.partA.localScale ?? '',
      r.partA.localScaleOther ?? '',
    ]);
    const campaign = campaignsOf(d).find((c) => c.id === r.campaignId);
    const closed = campaign?.status === 'closed' ? campaign : undefined;
    const count =
      closed?.snapshot?.rows.find((x) => x.doctorId === r.respondentId)?.completed ??
      completedWithVersion(d, r.respondentId, r.catalogVersion, closed?.closedAt).length;
    rows.push([...base, 'A', 'completed_forms', 'Số phiếu đã hoàn thành bằng phiên bản', count, '']);
    for (const tier of ['core', 'extra'] as const) {
      // Câu trả lời đã gửi trước 19/12/2026 cho chiều dài, chiều rộng (nay không còn trên phiếu) vẫn xuất, không mất dữ liệu.
      const list = cat
        ? CRITERIA_GROUPS.flatMap((g) =>
            cat.criteria.filter(
              (c) =>
                c.group === g.code && c.active && tierOf(c) === tier && (onAssessmentForm(c) || !!r.criteria[c.id]),
            ),
          )
        : [];
      for (const c of list) {
        const a = r.criteria[c.id];
        rows.push([...base, tier === 'core' ? 'B' : 'C', c.id, c.name, a?.placement ?? '', a?.note ?? '']);
      }
    }
    for (const it of LIKERT_ITEMS) rows.push([...base, 'D', it.id, it.text, r.likert[it.id] ?? '', '']);
    for (const f of OPEN_FIELDS) if (r.open[f.id]) rows.push([...base, 'E', f.id, f.label, r.open[f.id], '']);
    r.suggestions.forEach((s, i) =>
      rows.push([
        ...base,
        'E',
        `suggestion_${i + 1}`,
        s.name,
        s.description,
        [s.reason && `Lý do: ${s.reason}`, s.measure && `Cách ghi nhận: ${s.measure}`].filter(Boolean).join(' | '),
      ]),
    );
  }
  return '﻿' + [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
