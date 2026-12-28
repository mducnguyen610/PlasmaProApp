/**
 * Mẫu đánh giá dùng chung theo khoa.
 *
 * - Mỗi khoa (mã khoa) có một danh mục tiêu chí và nhiều mẫu. Mẫu là một tập con của danh mục, có tên và số phiên bản.
 * - Sửa mẫu ("Lưu mẫu") tăng phiên bản; phiên bản cũ giữ trong history. Đánh giá đã lưu ghi lại mã mẫu, phiên bản và danh sách
 *   tiêu chí áp dụng lúc mở phiếu, nên đổi mẫu không làm đổi bản ghi cũ hay phiếu đang nhập.
 * - Kết quả từng mục có 4 trạng thái tách bạch: không thuộc mẫu (không có trong applied), được chọn nhưng chưa đánh giá
 *   (not_assessed), không ghi nhận dấu hiệu (no_sign) và có giá trị (value; điểm 0 là một giá trị, không phải "không ghi nhận").
 * - Không cộng các đại lượng khác nhau thành tổng điểm, không quy đổi thành Nhẹ / Trung bình / Nặng.
 * - Quyền: dùng mẫu = bác sĩ cùng khoa; sửa mẫu (tạo, chỉnh) = bác sĩ cùng khoa có cờ templateEditor do quản trị cấp.
 *
 * Danh mục Khoa Ngoại tổng hợp dưới đây là DỮ LIỆU MINH HỌA cho bản demo, không phải quy định lâm sàng mặc định cho mọi khoa.
 * Đây là kiểm tra phía ứng dụng, dữ liệu trên một máy; đồng bộ mẫu giữa các thiết bị cần máy chủ (chưa có).
 * Không phụ thuộc React để dùng được ở tầng lưu và kiểm thử đơn vị.
 */
import type { Account } from '../types.ts';

export type CriterionKind = 'choice' | 'presence' | 'nrs';
export interface DeptCriterion {
  id: string;
  departmentCode: string;
  label: string;
  kind: CriterionKind;
  /** Lựa chọn của kind 'choice'. kind 'presence' chỉ có "Có"; kind 'nrs' là 0..10. */
  options?: string[];
  /** Cho phép chọn "Không ghi nhận dấu hiệu". */
  allowNoSign: boolean;
}
export interface Department {
  code: string;
  name: string;
}

export interface DeptTemplateVersion {
  version: number;
  name: string;
  criteriaIds: string[];
  at: string;
  by: string;
}
export interface DeptTemplate {
  id: string;
  departmentCode: string;
  name: string;
  version: number;
  criteriaIds: string[];
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  /** Mọi phiên bản đã lưu, gồm phiên bản hiện tại (phần tử cuối). */
  history: DeptTemplateVersion[];
}

export type ItemResult = { state: 'not_assessed' } | { state: 'no_sign' } | { state: 'value'; value: string | number };

/** Bản ghi đánh giá theo mẫu của khoa (Evaluation.custom). */
export interface CustomAssessment {
  kind: 'dept-template';
  templateId: string;
  templateVersion: number;
  templateName: string;
  departmentCode: string;
  /** Tiêu chí áp dụng (đúng phiên bản mẫu lúc mở phiếu), giữ cả tên lúc đó. */
  applied: { id: string; label: string; kind: CriterionKind }[];
  /** Tiêu chí của danh mục khoa không thuộc mẫu lúc đó. */
  notInTemplate: { id: string; label: string }[];
  results: Record<string, ItemResult>;
  recordedBy: string;
  recordedAt: string;
}

export const ITEM_STATE_LABEL = {
  not_in_template: 'Không thuộc mẫu',
  not_assessed: 'Chưa đánh giá',
  no_sign: 'Không ghi nhận dấu hiệu',
} as const;

// ---- Dữ liệu minh họa ----
export const DEMO_DEPARTMENTS: Department[] = [
  { code: 'K-NGTH', name: 'Khoa Ngoại tổng hợp' },
  { code: 'K-CTCH', name: 'Khoa Chấn thương chỉnh hình' },
];
/** Khoa của hai tài khoản bác sĩ mẫu; quyền sửa mẫu do quản trị cấp (bác sĩ 1 có sẵn để minh họa). */
export const DEMO_ACCOUNT_DEPARTMENT: Record<string, { departmentCode: string; templateEditor: boolean }> = {
  'u-bs1': { departmentCode: 'K-NGTH', templateEditor: true },
  'u-bs2': { departmentCode: 'K-CTCH', templateEditor: false },
};
export const DEMO_CRITERIA: DeptCriterion[] = [
  {
    id: 'ngth-mep-mo',
    departmentCode: 'K-NGTH',
    label: 'Tình trạng mép mổ',
    kind: 'choice',
    options: ['Khép kín', 'Hở một phần', 'Hở hoàn toàn'],
    allowNoSign: false,
  },
  { id: 'ngth-do', departmentCode: 'K-NGTH', label: 'Đỏ quanh vết mổ', kind: 'presence', allowNoSign: true },
  { id: 'ngth-sung', departmentCode: 'K-NGTH', label: 'Sưng', kind: 'presence', allowNoSign: true },
  { id: 'ngth-dau', departmentCode: 'K-NGTH', label: 'Mức đau', kind: 'nrs', allowNoSign: false },
  { id: 'ngth-nong', departmentCode: 'K-NGTH', label: 'Nóng tại chỗ', kind: 'presence', allowNoSign: true },
  {
    id: 'ngth-dich',
    departmentCode: 'K-NGTH',
    label: 'Dịch tiết',
    kind: 'choice',
    options: ['Ít', 'Vừa', 'Nhiều'],
    allowNoSign: true,
  },
];

/** Thông báo khi gọi chức năng mẫu của khoa đã bỏ. */
export const DEPT_TEMPLATES_RETIRED =
  'Chức năng mẫu của khoa đã bỏ: phiếu mới dùng danh mục tiêu chí chung do quản trị viên cấu hình. Phiếu cũ vẫn đọc được.';

// ---- Quyền ----
const activeDoctor = (a: Account | null | undefined): a is Account =>
  !!a && !a.locked && !a.pendingApproval && a.role === 'doctor';
export function canUseTemplates(actor: Account | null | undefined, departmentCode: string): boolean {
  return activeDoctor(actor) && !!actor.departmentCode && actor.departmentCode === departmentCode;
}
export function canEditTemplates(actor: Account | null | undefined, departmentCode: string): boolean {
  return canUseTemplates(actor, departmentCode) && actor!.templateEditor === true;
}

// ---- Giá trị ----
export const NRS_VALUES = Array.from({ length: 11 }, (_, i) => i);
/** Các giá trị hợp lệ của một tiêu chí (không gồm "không ghi nhận" và "chưa đánh giá"). */
export function criterionValues(c: Pick<DeptCriterion, 'kind' | 'options'>): (string | number)[] {
  if (c.kind === 'nrs') return NRS_VALUES;
  if (c.kind === 'presence') return ['Có'];
  return c.options ?? [];
}
export function resultText(c: Pick<DeptCriterion, 'kind'>, r: ItemResult | undefined): string {
  if (!r || r.state === 'not_assessed') return ITEM_STATE_LABEL.not_assessed;
  if (r.state === 'no_sign') return ITEM_STATE_LABEL.no_sign;
  return c.kind === 'nrs' ? `${r.value}/10` : String(r.value);
}

// ---- Kiểm tra ----
export function templateProblems(
  input: { name: string; criteriaIds: string[] },
  catalog: DeptCriterion[],
  others: Pick<DeptTemplate, 'name'>[],
): string[] {
  const out: string[] = [];
  const name = input.name.trim();
  if (!name) out.push('Nhập tên mẫu.');
  else if (others.some((t) => t.name.trim().toLowerCase() === name.toLowerCase())) out.push('Khoa đã có mẫu cùng tên.');
  if (input.criteriaIds.length === 0) out.push('Chọn ít nhất một tiêu chí.');
  if (input.criteriaIds.some((id) => !catalog.some((c) => c.id === id)))
    out.push('Có tiêu chí không thuộc danh mục của khoa.');
  if (new Set(input.criteriaIds).size !== input.criteriaIds.length) out.push('Tiêu chí bị lặp.');
  return out;
}

export function resultProblem(c: DeptCriterion, r: ItemResult): string | null {
  if (r.state === 'not_assessed') return null;
  if (r.state === 'no_sign') return c.allowNoSign ? null : `${c.label}: không có lựa chọn "Không ghi nhận dấu hiệu".`;
  return criterionValues(c).includes(r.value) ? null : `${c.label}: giá trị không thuộc danh mục.`;
}

export const assessedCount = (a: Pick<CustomAssessment, 'applied' | 'results'>) =>
  a.applied.filter((c) => a.results[c.id] && a.results[c.id].state !== 'not_assessed').length;

/** Kiểm một bản ghi trước khi lưu (tầng lưu gọi lại, không tin giao diện). */
export function customProblems(a: CustomAssessment, catalog: DeptCriterion[]): string[] {
  const out: string[] = [];
  for (const id of Object.keys(a.results))
    if (!a.applied.some((c) => c.id === id)) out.push('Có kết quả cho tiêu chí không thuộc mẫu.');
  for (const ap of a.applied) {
    const c = catalog.find((x) => x.id === ap.id);
    if (!c) {
      out.push(`${ap.label}: không còn trong danh mục.`);
      continue;
    }
    const r = a.results[ap.id];
    if (!r) {
      out.push(`${ap.label}: thiếu trạng thái.`);
      continue;
    }
    const p = resultProblem(c, r);
    if (p) out.push(p);
  }
  if (a.applied.length && assessedCount(a) === 0) out.push('Ghi kết quả cho ít nhất một tiêu chí.');
  return [...new Set(out)];
}

// ---- Thao tác (thuần, nhận bản dữ liệu cũ, trả bản mới) ----
type TData = { deptTemplates?: DeptTemplate[]; deptCriteria?: DeptCriterion[] };
export class TemplateError extends Error {}
const fail = (m: string): never => {
  throw new TemplateError(m);
};

export function applySaveTemplate<D extends TData>(
  d: D,
  input: { id?: string; departmentCode: string; name: string; criteriaIds: string[] },
  ctx: { actor: Account | null; now: string; newId: string },
): D {
  if (!canEditTemplates(ctx.actor, input.departmentCode))
    fail('Chỉ bác sĩ của khoa có quyền cấu hình được tạo hoặc sửa mẫu.');
  const catalog = (d.deptCriteria ?? []).filter((c) => c.departmentCode === input.departmentCode);
  const all = d.deptTemplates ?? [];
  const others = all.filter((t) => t.departmentCode === input.departmentCode && t.id !== input.id);
  // Giữ thứ tự của danh mục để phiếu hiện tiêu chí ổn định.
  const ids = catalog.map((c) => c.id).filter((id) => input.criteriaIds.includes(id));
  const problems = templateProblems({ name: input.name, criteriaIds: input.criteriaIds }, catalog, others);
  if (problems.length) fail(problems.join(' '));
  const by = ctx.actor!.id,
    name = input.name.trim();
  if (!input.id) {
    const t: DeptTemplate = {
      id: ctx.newId,
      departmentCode: input.departmentCode,
      name,
      version: 1,
      criteriaIds: ids,
      createdAt: ctx.now,
      createdBy: by,
      updatedAt: ctx.now,
      updatedBy: by,
      history: [{ version: 1, name, criteriaIds: ids, at: ctx.now, by }],
    };
    return { ...d, deptTemplates: [...all, t] };
  }
  const cur = all.find((t) => t.id === input.id) ?? fail('Không tìm thấy mẫu.');
  if (cur.departmentCode !== input.departmentCode) fail('Mẫu thuộc khoa khác.');
  const same =
    cur.name === name && cur.criteriaIds.length === ids.length && cur.criteriaIds.every((x, i) => x === ids[i]);
  if (same) return d;
  const version = cur.version + 1;
  const next: DeptTemplate = {
    ...cur,
    name,
    criteriaIds: ids,
    version,
    updatedAt: ctx.now,
    updatedBy: by,
    history: [...cur.history, { version, name, criteriaIds: ids, at: ctx.now, by }],
  };
  return { ...d, deptTemplates: all.map((t) => (t.id === cur.id ? next : t)) };
}

/** Phiếu mới theo đúng phiên bản hiện tại của mẫu; mọi tiêu chí được chọn bắt đầu ở "Chưa đánh giá". */
export function openForm(
  t: DeptTemplate,
  catalog: DeptCriterion[],
): Omit<CustomAssessment, 'recordedBy' | 'recordedAt'> {
  const mine = catalog.filter((c) => c.departmentCode === t.departmentCode);
  const applied = mine
    .filter((c) => t.criteriaIds.includes(c.id))
    .map((c) => ({ id: c.id, label: c.label, kind: c.kind }));
  return {
    kind: 'dept-template',
    templateId: t.id,
    templateVersion: t.version,
    templateName: t.name,
    departmentCode: t.departmentCode,
    applied,
    notInTemplate: mine.filter((c) => !t.criteriaIds.includes(c.id)).map((c) => ({ id: c.id, label: c.label })),
    results: Object.fromEntries(applied.map((c) => [c.id, { state: 'not_assessed' } as ItemResult])),
  };
}

/** Trạng thái một tiêu chí trong bản ghi đã lưu (gồm "Không thuộc mẫu"). */
export function itemState(
  a: Pick<CustomAssessment, 'applied' | 'results'>,
  criterionId: string,
): 'not_in_template' | ItemResult['state'] {
  if (!a.applied.some((c) => c.id === criterionId)) return 'not_in_template';
  return a.results[criterionId]?.state ?? 'not_assessed';
}

export const customSummary = (a: CustomAssessment) =>
  `${a.templateName} (phiên bản ${a.templateVersion}) · ${assessedCount(a)}/${a.applied.length} tiêu chí đã ghi`;
