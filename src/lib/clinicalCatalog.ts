/**
 * Danh mục đánh giá và phân loại vết thương dùng cho bản demo trao đổi với Đại học Y Hà Nội (01/12/2026).
 *
 * ĐÂY LÀ DANH MỤC ĐỀ XUẤT, CHƯA ĐƯỢC BỆNH VIỆN PHÊ DUYỆT. Không trình bày như tiêu chuẩn của bệnh viện.
 * Mọi mã là cố định: dữ liệu lưu mã, giao diện hiển thị nhãn. Đổi nhãn tiếng Việt không làm đổi dữ liệu đã lưu;
 * không xóa hay đổi nghĩa một mã đã dùng, chỉ thêm mã mới.
 *
 * Không có ô nhập văn bản tự do trong biểu mẫu dùng danh mục này. Không suy kết luận lâm sàng tự động
 * (không tính mức độ từ diện tích, không chẩn đoán nhiễm trùng, không suy nguyên nhân từ ảnh).
 */

export const CATALOG_VERSION = 'dhyhn-demo-2026-12-01';
export const CATALOG_DISCLAIMER = 'Danh mục đề xuất để trao đổi, chưa được bệnh viện phê duyệt.';

export interface Option<C extends string = string> { code: C; label: string }

// ---- 9.1 Vị trí giải phẫu: vùng lớn, vị trí cụ thể, bên ----

export const BODY_REGIONS = [
  { code: 'head_neck', label: 'Đầu và cổ', sites: [{ code: 'head', label: 'Đầu' }, { code: 'face', label: 'Mặt' }, { code: 'neck', label: 'Cổ' }] },
  { code: 'trunk', label: 'Thân mình', sites: [
    { code: 'chest', label: 'Ngực' }, { code: 'abdomen', label: 'Bụng' }, { code: 'back', label: 'Lưng' },
    { code: 'buttock', label: 'Mông' }, { code: 'sacrococcygeal', label: 'Vùng cùng cụt' },
  ] },
  { code: 'upper_limb', label: 'Chi trên', sites: [
    { code: 'shoulder', label: 'Vai' }, { code: 'upper_arm', label: 'Cánh tay' }, { code: 'elbow', label: 'Khuỷu tay' },
    { code: 'forearm', label: 'Cẳng tay' }, { code: 'wrist', label: 'Cổ tay' }, { code: 'hand', label: 'Bàn tay' }, { code: 'finger', label: 'Ngón tay' },
  ] },
  { code: 'lower_limb', label: 'Chi dưới', sites: [
    { code: 'thigh', label: 'Đùi' }, { code: 'knee', label: 'Đầu gối' }, { code: 'lower_leg', label: 'Cẳng chân' },
    { code: 'ankle', label: 'Mắt cá' }, { code: 'heel', label: 'Gót chân' }, { code: 'foot', label: 'Bàn chân' }, { code: 'toe', label: 'Ngón chân' },
  ] },
  { code: 'other', label: 'Khác', sites: [{ code: 'other_site', label: 'Vị trí khác' }, { code: 'unknown_site', label: 'Chưa xác định' }] },
] as const;

export type RegionCode = (typeof BODY_REGIONS)[number]['code'];
export type SiteCode = (typeof BODY_REGIONS)[number]['sites'][number]['code'];

export const SIDES = [
  { code: 'left', label: 'Trái' }, { code: 'right', label: 'Phải' },
  { code: 'midline', label: 'Đường giữa' }, { code: 'not_applicable', label: 'Không áp dụng' },
] as const;
export type SideCode = (typeof SIDES)[number]['code'];

export interface LocationCode { region: RegionCode; site: SiteCode; side: SideCode }

// ---- 9.2 Mức độ (chọn một). Không tính tự động từ diện tích. ----
export const SEVERITY_LEVELS = [
  { code: 'mild', label: 'Nhẹ' }, { code: 'moderate', label: 'Trung bình' },
  { code: 'severe', label: 'Nặng' }, { code: 'unclassified', label: 'Chưa phân loại' },
] as const;
export type SeverityCode = (typeof SEVERITY_LEVELS)[number]['code'];

// ---- 9.3 Mô nền vết thương (chọn nhiều) ----
export const TISSUE_TYPES = [
  { code: 'granulation', label: 'Mô hạt' }, { code: 'epithelial', label: 'Biểu mô mới' },
  { code: 'slough', label: 'Giả mạc' }, { code: 'necrotic', label: 'Mô hoại tử' }, { code: 'tissue_unknown', label: 'Không xác định' },
] as const;
export type TissueCode = (typeof TISSUE_TYPES)[number]['code'];

// ---- 9.4 Dịch tiết (chọn một) ----
export const EXUDATE_LEVELS = [
  { code: 'none', label: 'Không có' }, { code: 'low', label: 'Ít' }, { code: 'medium', label: 'Vừa' },
  { code: 'high', label: 'Nhiều' }, { code: 'not_assessed', label: 'Chưa đánh giá' },
] as const;
export type ExudateCode = (typeof EXUDATE_LEVELS)[number]['code'];

// ---- 9.5 Dấu hiệu nghi nhiễm trùng (chọn nhiều). Chỉ ghi nhận dấu hiệu, không chẩn đoán. ----
export const INFECTION_SIGNS = [
  { code: 'redness', label: 'Đỏ' }, { code: 'swelling', label: 'Sưng' }, { code: 'warmth', label: 'Tăng nhiệt' },
  { code: 'increasing_pain', label: 'Đau tăng' }, { code: 'purulent', label: 'Dịch mủ' },
  { code: 'none_observed', label: 'Không ghi nhận' }, { code: 'not_assessed', label: 'Chưa đánh giá' },
] as const;
export type InfectionCode = (typeof INFECTION_SIGNS)[number]['code'];

// ---- 9.6 Bờ và da quanh vết thương (chọn nhiều) ----
export const PERIWOUND_SIGNS = [
  { code: 'normal', label: 'Bình thường' }, { code: 'erythema', label: 'Đỏ' }, { code: 'maceration', label: 'Ẩm ướt/mềm nhũn' },
  { code: 'skin_damage', label: 'Tổn thương da' }, { code: 'periwound_unknown', label: 'Không xác định' },
] as const;
export type PeriwoundCode = (typeof PERIWOUND_SIGNS)[number]['code'];

// ---- 9.7 Đau: 0 đến 10 hoặc Không đánh giá được ----
export type PainValue = number | 'not_assessable';
export const PAIN_NOT_ASSESSABLE_LABEL = 'Không đánh giá được';

// ---- 9.8 Tiến triển (so với lần trước) ----
export const PROGRESS_LEVELS = [
  { code: 'improving', label: 'Cải thiện' }, { code: 'little_change', label: 'Ít thay đổi' },
  { code: 'deteriorating', label: 'Diễn biến bất lợi' }, { code: 'insufficient', label: 'Chưa đủ thông tin' },
] as const;
export type ProgressCode = (typeof PROGRESS_LEVELS)[number]['code'];

// ---- 9.9 Hướng theo dõi tiếp theo (bác sĩ chọn, không do AI đề xuất) ----
export const FOLLOW_UP_PLANS = [
  { code: 'continue', label: 'Tiếp tục theo dõi' }, { code: 'early_review', label: 'Cần tái đánh giá sớm' },
  { code: 'in_person', label: 'Cần khám trực tiếp' }, { code: 'consult', label: 'Cần hội chẩn' }, { code: 'undetermined', label: 'Chưa xác định' },
] as const;
export type FollowUpCode = (typeof FOLLOW_UP_PLANS)[number]['code'];

// ---- 9.10 Trường bổ sung ----
export const SYMPTOM_SOURCES = [
  { code: 'doctor_exam', label: 'Bác sĩ thăm khám' }, { code: 'patient_app', label: 'Bệnh nhân báo qua ứng dụng' },
  { code: 'caregiver', label: 'Người hỗ trợ cung cấp' }, { code: 'source_unknown', label: 'Không xác định' },
] as const;
export type SymptomSourceCode = (typeof SYMPTOM_SOURCES)[number]['code'];

/** Ngày tái đánh giá: yyyy-mm-dd hoặc 'undetermined' (Chưa xác định). */
export type ReviewDate = string | 'undetermined';

// ---- 10. Nguyên nhân vết thương (thuộc vết thương, không nhập lại mỗi lần chụp) ----
export const CAUSE_GROUPS = [
  { code: 'trauma', label: 'Chấn thương', subtypes: [
    { code: 'blunt', label: 'Va đập' }, { code: 'abrasion', label: 'Trầy xước' }, { code: 'laceration', label: 'Vết cắt' },
    { code: 'penetrating', label: 'Vết đâm xuyên' }, { code: 'trauma_other', label: 'Chấn thương khác' },
  ] },
  { code: 'surgical', label: 'Phẫu thuật hoặc thủ thuật', subtypes: [
    { code: 'incision', label: 'Vết mổ' }, { code: 'post_procedure', label: 'Sau thủ thuật' }, { code: 'dehisced_incision', label: 'Vết mổ chậm liền' },
  ] },
  { code: 'pressure', label: 'Tì đè', subtypes: [
    { code: 'sustained_pressure', label: 'Áp lực kéo dài' }, { code: 'pressure_shear', label: 'Áp lực kết hợp lực trượt' },
    { code: 'pressure_mechanism_unknown', label: 'Chưa xác định cơ chế' },
  ] },
  { code: 'diabetic', label: 'Liên quan đái tháo đường', subtypes: [
    { code: 'diabetic_foot_ulcer', label: 'Loét bàn chân liên quan đái tháo đường' }, { code: 'diabetic_unspecified', label: 'Chưa phân loại chi tiết' },
  ] },
  { code: 'vascular', label: 'Bệnh lý mạch máu', subtypes: [
    { code: 'venous', label: 'Suy tĩnh mạch' }, { code: 'arterial', label: 'Thiếu máu động mạch' }, { code: 'mixed_vascular', label: 'Phối hợp động mạch và tĩnh mạch' },
  ] },
  { code: 'burn', label: 'Bỏng', subtypes: [
    { code: 'thermal_burn', label: 'Bỏng nhiệt' }, { code: 'chemical_burn', label: 'Bỏng hóa chất' }, { code: 'electrical_burn', label: 'Bỏng điện' },
  ] },
  { code: 'other_cause', label: 'Nguyên nhân khác', subtypes: [
    { code: 'vasculitis', label: 'Viêm mạch' }, { code: 'malignancy', label: 'Liên quan khối u' }, { code: 'other_specified', label: 'Nguyên nhân khác' },
  ] },
  { code: 'unknown_cause', label: 'Chưa xác định', subtypes: [] },
] as const;
export type CauseGroupCode = (typeof CAUSE_GROUPS)[number]['code'];
export type CauseSubtypeCode = (typeof CAUSE_GROUPS)[number]['subtypes'][number]['code'];

export const CAUSE_CONFIRMATIONS = [
  { code: 'confirmed', label: 'Đã xác định' }, { code: 'suspected', label: 'Nghi ngờ' }, { code: 'insufficient', label: 'Chưa đủ thông tin' },
] as const;
export type CauseConfirmationCode = (typeof CAUSE_CONFIRMATIONS)[number]['code'];

export interface WoundCause {
  group: CauseGroupCode;
  /** null khi nhóm không có loại chi tiết (Chưa xác định). */
  subtype: CauseSubtypeCode | null;
  confirmation: CauseConfirmationCode;
  at: string;
  by: string;
}

// ---- Bộ nhãn của một lần đánh giá ----

export interface AssessmentLabels {
  catalogVersion: string;
  severity: SeverityCode;
  tissue: TissueCode[];
  exudate: ExudateCode;
  infection: InfectionCode[];
  periwound: PeriwoundCode[];
  pain: PainValue;
  progress: ProgressCode;
  followUp: FollowUpCode;
  symptomSource: SymptomSourceCode;
  reviewDate: ReviewDate;
  visibleToPatient: boolean;
}

/** Bản nháp trong biểu mẫu: mọi trường có thể chưa chọn. Không có giá trị mặc định nào được chọn sẵn thay bác sĩ. */
export type AssessmentDraft = { [K in keyof Omit<AssessmentLabels, 'catalogVersion'>]?: AssessmentLabels[K] };

// ---- Nhãn loại trừ trong nhóm chọn nhiều ----
// Nhãn loại trừ (Không xác định, Không ghi nhận, Chưa đánh giá, Bình thường) không đi cùng nhãn khác trong cùng nhóm.

export const EXCLUSIVE: { tissue: readonly TissueCode[]; infection: readonly InfectionCode[]; periwound: readonly PeriwoundCode[] } = {
  tissue: ['tissue_unknown'],
  infection: ['none_observed', 'not_assessed'],
  // "Bình thường" mâu thuẫn với Đỏ, Ẩm ướt, Tổn thương da; "Không xác định" mâu thuẫn với mọi nhãn khác.
  periwound: ['normal', 'periwound_unknown'],
};

/** Bật hoặc tắt một nhãn trong nhóm chọn nhiều. Chọn nhãn loại trừ thì bỏ mọi nhãn khác; chọn nhãn thường thì bỏ nhãn loại trừ. */
export function toggleMulti<C extends string>(selected: readonly C[], code: C, exclusive: readonly C[]): C[] {
  if (selected.includes(code)) return selected.filter((c) => c !== code);
  if (exclusive.includes(code)) return [code];
  return [...selected.filter((c) => !exclusive.includes(c)), code];
}

/** Nhóm chọn nhiều có mâu thuẫn không (nhãn loại trừ đi cùng nhãn khác). */
export function hasConflict<C extends string>(selected: readonly C[], exclusive: readonly C[]): boolean {
  return selected.length > 1 && selected.some((c) => exclusive.includes(c));
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const inList = (list: readonly Option[], v: unknown) => typeof v === 'string' && list.some((o) => o.code === v);

export type AssessmentField = keyof Omit<AssessmentLabels, 'catalogVersion'>;
export const ASSESSMENT_FIELD_LABEL: Record<AssessmentField, string> = {
  severity: 'Mức độ', tissue: 'Mô nền vết thương', exudate: 'Dịch tiết', infection: 'Dấu hiệu nghi nhiễm trùng',
  periwound: 'Bờ và da quanh vết thương', pain: 'Đau', progress: 'Tiến triển', followUp: 'Hướng theo dõi tiếp theo',
  symptomSource: 'Nguồn thông tin triệu chứng', reviewDate: 'Ngày tái đánh giá', visibleToPatient: 'Hiển thị cho bệnh nhân',
};

/**
 * Kiểm bản nháp. Mọi trường bắt buộc chọn (mỗi trường đều có lựa chọn "chưa đánh giá/chưa xác định" nên không ép kết luận).
 * Trả về danh sách lỗi theo trường; rỗng là hợp lệ. today: yyyy-mm-dd, ngày tái đánh giá không được trước hôm nay.
 */
export function assessmentProblems(d: AssessmentDraft, today: string, opts?: { hasPrevious?: boolean }): { field: AssessmentField; message: string }[] {
  const out: { field: AssessmentField; message: string }[] = [];
  const need = (field: AssessmentField) => out.push({ field, message: `Chọn ${ASSESSMENT_FIELD_LABEL[field].toLowerCase()}.` });
  if (!inList(SEVERITY_LEVELS, d.severity)) need('severity');
  const multi = <C extends string>(field: 'tissue' | 'infection' | 'periwound', list: readonly Option<C>[], v: readonly C[] | undefined, ex: readonly C[]) => {
    if (!v || v.length === 0) return need(field);
    if (v.some((c) => !inList(list, c))) return out.push({ field, message: `${ASSESSMENT_FIELD_LABEL[field]} có mã không thuộc danh mục.` });
    if (new Set(v).size !== v.length) return out.push({ field, message: `${ASSESSMENT_FIELD_LABEL[field]} có nhãn lặp.` });
    if (hasConflict(v, ex)) out.push({ field, message: `${ASSESSMENT_FIELD_LABEL[field]}: nhãn "${list.find((o) => ex.includes(o.code) && v.includes(o.code))!.label}" không đi cùng nhãn khác.` });
  };
  multi('tissue', TISSUE_TYPES, d.tissue, EXCLUSIVE.tissue);
  if (!inList(EXUDATE_LEVELS, d.exudate)) need('exudate');
  multi('infection', INFECTION_SIGNS, d.infection, EXCLUSIVE.infection);
  multi('periwound', PERIWOUND_SIGNS, d.periwound, EXCLUSIVE.periwound);
  if (d.pain === undefined) need('pain');
  else if (d.pain !== 'not_assessable' && !(Number.isInteger(d.pain) && d.pain >= 0 && d.pain <= 10)) out.push({ field: 'pain', message: 'Đau là số nguyên từ 0 đến 10 hoặc "Không đánh giá được".' });
  if (!inList(PROGRESS_LEVELS, d.progress)) need('progress');
  // Không có dữ liệu so sánh thì không được kết luận cải thiện hay xấu đi.
  else if (opts?.hasPrevious === false && d.progress !== 'insufficient') out.push({ field: 'progress', message: 'Chưa có lần đánh giá trước để so sánh, tiến triển chỉ chọn được "Chưa đủ thông tin".' });
  if (!inList(FOLLOW_UP_PLANS, d.followUp)) need('followUp');
  if (!inList(SYMPTOM_SOURCES, d.symptomSource)) need('symptomSource');
  if (d.reviewDate === undefined) need('reviewDate');
  else if (d.reviewDate !== 'undetermined' && (!ISO_DAY.test(d.reviewDate) || d.reviewDate < today)) out.push({ field: 'reviewDate', message: 'Ngày tái đánh giá phải từ hôm nay trở đi, hoặc chọn "Chưa xác định".' });
  if (typeof d.visibleToPatient !== 'boolean') need('visibleToPatient');
  return out;
}

/** Bản nháp hợp lệ thành bộ nhãn để lưu. Ném lỗi nếu chưa hợp lệ (kho dữ liệu cũng kiểm lại). */
export function toLabels(d: AssessmentDraft, today: string, opts?: { hasPrevious?: boolean }): AssessmentLabels {
  const problems = assessmentProblems(d, today, opts);
  if (problems.length) throw new Error(problems.map((p) => p.message).join(' '));
  return { catalogVersion: CATALOG_VERSION, ...(d as Omit<AssessmentLabels, 'catalogVersion'>) };
}

// ---- Vị trí ----

export function regionOf(code: string | undefined) { return BODY_REGIONS.find((r) => r.code === code); }
export function locationProblem(loc: Partial<LocationCode> | undefined): string | null {
  if (!loc?.region || !regionOf(loc.region)) return 'Chọn vùng cơ thể.';
  if (!loc.site || !regionOf(loc.region)!.sites.some((s) => s.code === loc.site)) return 'Chọn vị trí cụ thể thuộc vùng đã chọn.';
  if (!loc.side || !SIDES.some((s) => s.code === loc.side)) return 'Chọn bên.';
  return null;
}
/** Câu vị trí để hiển thị và lưu vào Wound.location (giữ tương thích màn cũ), ví dụ "Chi dưới · Gót chân · Phải". */
export function locationText(loc: LocationCode): string {
  const r = regionOf(loc.region)!;
  const s = r.sites.find((x) => x.code === loc.site)!;
  const side = SIDES.find((x) => x.code === loc.side)!;
  return [r.label, s.label, loc.side === 'not_applicable' ? null : side.label].filter(Boolean).join(' · ');
}

// ---- Nguyên nhân ----

export function causeGroupOf(code: string | undefined) { return CAUSE_GROUPS.find((g) => g.code === code); }
export function causeProblem(c: { group?: string; subtype?: string | null; confirmation?: string } | undefined): string | null {
  const g = causeGroupOf(c?.group);
  if (!g) return 'Chọn nhóm nguyên nhân.';
  if (g.subtypes.length > 0 && !(g.subtypes as readonly Option[]).some((s) => s.code === c?.subtype)) return 'Chọn loại nguyên nhân chi tiết.';
  if (g.subtypes.length === 0 && c?.subtype) return 'Nhóm này không có loại chi tiết.';
  if (!CAUSE_CONFIRMATIONS.some((x) => x.code === c?.confirmation)) return 'Chọn trạng thái xác nhận nguyên nhân.';
  return null;
}
export function causeText(c: Pick<WoundCause, 'group' | 'subtype' | 'confirmation'> | undefined): string {
  if (!c) return 'Chưa ghi nguyên nhân';
  const g = causeGroupOf(c.group);
  const s = (g?.subtypes as readonly Option[] | undefined)?.find((x) => x.code === c.subtype);
  const conf = CAUSE_CONFIRMATIONS.find((x) => x.code === c.confirmation)?.label;
  return [g?.label ?? c.group, s?.label, conf ? `(${conf.toLowerCase()})` : null].filter(Boolean).join(' · ').replace(' · (', ' (');
}

// ---- Hiển thị ----

export function labelOf(list: readonly Option[], code: string | undefined): string {
  return list.find((o) => o.code === code)?.label ?? 'Không rõ';
}
export function labelsOf(list: readonly Option[], codes: readonly string[] | undefined): string {
  return (codes ?? []).map((c) => labelOf(list, c)).join(', ') || 'Không rõ';
}
export function painText(p: PainValue | undefined): string {
  return p === undefined ? 'Không rõ' : p === 'not_assessable' ? PAIN_NOT_ASSESSABLE_LABEL : `${p}/10`;
}

/** Các dòng nhãn để hiển thị (bác sĩ). */
export function labelRows(l: AssessmentLabels, fmtDay: (iso: string) => string): { label: string; value: string }[] {
  return [
    { label: 'Mức độ', value: labelOf(SEVERITY_LEVELS, l.severity) },
    { label: 'Mô nền vết thương', value: labelsOf(TISSUE_TYPES, l.tissue) },
    { label: 'Dịch tiết', value: labelOf(EXUDATE_LEVELS, l.exudate) },
    { label: 'Dấu hiệu nghi nhiễm trùng', value: labelsOf(INFECTION_SIGNS, l.infection) },
    { label: 'Bờ và da quanh vết thương', value: labelsOf(PERIWOUND_SIGNS, l.periwound) },
    { label: 'Đau', value: painText(l.pain) },
    { label: 'Tiến triển', value: labelOf(PROGRESS_LEVELS, l.progress) },
    { label: 'Theo dõi tiếp theo', value: labelOf(FOLLOW_UP_PLANS, l.followUp) },
    { label: 'Nguồn thông tin triệu chứng', value: labelOf(SYMPTOM_SOURCES, l.symptomSource) },
    { label: 'Ngày tái đánh giá', value: l.reviewDate === 'undetermined' ? 'Chưa xác định' : fmtDay(l.reviewDate) },
    { label: 'Hiển thị cho bệnh nhân', value: l.visibleToPatient ? 'Có' : 'Không' },
  ];
}

/** Ánh xạ tin cậy một chiều sang trường cũ để các màn cũ (biểu đồ, bệnh nhân) đọc được. Không ánh xạ ngược từ chữ tự do cũ. */
export const PROGRESS_TO_TREND = { improving: 'improving', little_change: 'stable', deteriorating: 'worsening', insufficient: 'insufficient' } as const;
export function severityToLegacy(s: SeverityCode): 'mild' | 'moderate' | 'severe' | undefined {
  return s === 'unclassified' ? undefined : s;
}

/** Một dòng tóm tắt nhãn (danh sách lịch sử). */
export function evaluationLine(l: AssessmentLabels): string {
  return [labelOf(SEVERITY_LEVELS, l.severity), labelOf(PROGRESS_LEVELS, l.progress), `Mô nền: ${labelsOf(TISSUE_TYPES, l.tissue)}`, `Theo dõi: ${labelOf(FOLLOW_UP_PLANS, l.followUp)}`].join(' · ');
}
