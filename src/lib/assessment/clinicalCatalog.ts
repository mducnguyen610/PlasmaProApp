/**
 * Danh mục đánh giá và phân loại vết thương dùng cho bản demo trao đổi với Đại học Y Hà Nội.
 *
 * ĐÂY LÀ DANH MỤC ĐỀ XUẤT, CHƯA ĐƯỢC BỆNH VIỆN PHÊ DUYỆT. Không trình bày như tiêu chuẩn của bệnh viện.
 * Mọi mã là cố định: dữ liệu lưu mã, giao diện hiển thị nhãn. Đổi nhãn tiếng Việt không làm đổi dữ liệu đã lưu;
 * không xóa hay đổi nghĩa một mã đã dùng, chỉ thêm mã mới.
 *
 * Không có ô nhập văn bản tự do trong biểu mẫu dùng danh mục này. Không suy kết luận lâm sàng tự động
 * (không tính mức độ từ diện tích, không chẩn đoán nhiễm trùng, không suy nguyên nhân từ ảnh).
 */

import {
  buildPwat,
  PWAT_FIELDS,
  pwatItem,
  pwatLevel,
  pwatProblems,
  pwatTotalText,
  SKIN_EXCLUSIVE,
  SKIN_FACTORS,
  SKIN_NONE,
  SKIN_NOT_ASSESSED,
  skinFactorsText,
  type PwatAssessment,
  type PwatDirectField,
  type PwatField,
  type PwatScore,
  type SkinChoice,
} from './pwat.ts';

/** Nhóm Tình trạng vết thương thay bằng revPWAT 2013 (8 tiêu chí). Phiên bản cũ vẫn đọc được, không chuyển đổi. */
export const CATALOG_VERSION = 'dhyhn-pwat-2026-12-02';
export const LEGACY_CATALOG_VERSION = 'dhyhn-demo-2026-12-01';
export const CATALOG_DISCLAIMER = 'Danh mục đề xuất để trao đổi, chưa được bệnh viện phê duyệt.';

export interface Option<C extends string = string> {
  code: C;
  label: string;
}

// ---- 9.1 Vị trí giải phẫu: vùng lớn, vị trí cụ thể, bên ----

// Chọn vị trí trước khi chụp: chỉ THÊM mã vị trí (bàn tay, bàn chân, lưng, mông, "Vị trí khác" từng vùng *_other); không xóa, không đổi nghĩa mã cũ.
// Cách nhóm để hiển thị (Đầu và cổ, Bàn tay, Bàn chân...) nằm ở woundSites.ts; danh mục này giữ mã lưu trữ.
export const BODY_REGIONS = [
  {
    code: 'head_neck',
    label: 'Đầu và cổ',
    sites: [
      { code: 'head', label: 'Đầu' },
      { code: 'face', label: 'Mặt' },
      { code: 'neck', label: 'Cổ' },
      { code: 'occiput', label: 'Chẩm' },
      { code: 'head_neck_other', label: 'Vị trí khác' },
    ],
  },
  {
    code: 'trunk',
    label: 'Thân mình',
    sites: [
      { code: 'chest', label: 'Ngực' },
      { code: 'abdomen', label: 'Bụng' },
      { code: 'back', label: 'Lưng' },
      { code: 'buttock', label: 'Mông' },
      { code: 'sacrococcygeal', label: 'Vùng cùng cụt' },
      { code: 'scapula', label: 'Vùng bả vai' },
      { code: 'lumbar', label: 'Vùng thắt lưng' },
      { code: 'ischial', label: 'Vùng ụ ngồi' },
      { code: 'groin', label: 'Bẹn' },
      { code: 'perineum', label: 'Tầng sinh môn' },
      { code: 'trunk_other', label: 'Vị trí khác' },
    ],
  },
  {
    code: 'upper_limb',
    label: 'Chi trên',
    sites: [
      { code: 'shoulder', label: 'Vai' },
      { code: 'upper_arm', label: 'Cánh tay' },
      { code: 'elbow', label: 'Khuỷu tay' },
      { code: 'forearm', label: 'Cẳng tay' },
      { code: 'wrist', label: 'Cổ tay' },
      { code: 'hand', label: 'Bàn tay' },
      { code: 'finger', label: 'Ngón tay' },
      { code: 'hand_dorsum', label: 'Mu bàn tay' },
      { code: 'palm', label: 'Lòng bàn tay' },
      { code: 'finger_web', label: 'Kẽ ngón tay' },
      { code: 'axilla', label: 'Nách' },
      { code: 'upper_stump', label: 'Mỏm cụt' },
      { code: 'upper_limb_other', label: 'Vị trí khác' },
    ],
  },
  {
    code: 'lower_limb',
    label: 'Chi dưới',
    sites: [
      { code: 'thigh', label: 'Đùi' },
      { code: 'knee', label: 'Đầu gối' },
      { code: 'lower_leg', label: 'Cẳng chân' },
      { code: 'ankle', label: 'Mắt cá' },
      { code: 'heel', label: 'Gót chân' },
      { code: 'foot', label: 'Bàn chân' },
      { code: 'toe', label: 'Ngón chân' },
      { code: 'foot_dorsum', label: 'Mu bàn chân' },
      { code: 'sole', label: 'Lòng bàn chân' },
      { code: 'foot_medial', label: 'Bờ trong bàn chân' },
      { code: 'foot_lateral', label: 'Bờ ngoài bàn chân' },
      { code: 'toe_web', label: 'Kẽ ngón chân' },
      { code: 'trochanter', label: 'Mấu chuyển lớn' },
      { code: 'popliteal', label: 'Khoeo' },
      { code: 'lower_stump', label: 'Mỏm cụt' },
      { code: 'lower_limb_other', label: 'Vị trí khác' },
    ],
  },
  {
    code: 'other',
    label: 'Khác',
    sites: [
      { code: 'other_site', label: 'Vị trí khác' },
      { code: 'unknown_site', label: 'Chưa xác định' },
    ],
  },
] as const;

export type RegionCode = (typeof BODY_REGIONS)[number]['code'];
export type SiteCode = (typeof BODY_REGIONS)[number]['sites'][number]['code'];

export const SIDES = [
  { code: 'left', label: 'Trái' },
  { code: 'right', label: 'Phải' },
  { code: 'midline', label: 'Đường giữa' },
  { code: 'not_applicable', label: 'Không áp dụng' },
] as const;
export type SideCode = (typeof SIDES)[number]['code'];

/** Mặt của đoạn chi (chỉ các vị trí trong woundSites.SURFACE_SITES). Vết cũ để trống. */
export const SURFACES = [
  { code: 'front', label: 'Trước' },
  { code: 'back', label: 'Sau' },
  { code: 'medial', label: 'Trong' },
  { code: 'lateral', label: 'Ngoài' },
] as const;
export type SurfaceCode = (typeof SURFACES)[number]['code'];

/** Ngón số 1 (ngón cái) đến 5 (ngón út), chỉ cho ngón tay, ngón chân. Vết cũ để trống. */
export const DIGITS = [
  { code: '1', label: '1' },
  { code: '2', label: '2' },
  { code: '3', label: '3' },
  { code: '4', label: '4' },
  { code: '5', label: '5' },
] as const;
export type DigitCode = (typeof DIGITS)[number]['code'];

export interface LocationCode {
  region: RegionCode;
  site: SiteCode;
  side: SideCode;
  surface?: SurfaceCode;
  digit?: DigitCode;
  /** Nhóm hiển thị đã chọn ở màn "Chọn vùng cơ thể" (woundSites.ts, ví dụ 'ban_chan'). Vết cũ để trống, suy từ vị trí. */
  area?: string;
}

// ---- 9.2 Mức độ (chọn một). Không tính tự động từ diện tích. ----
export const SEVERITY_LEVELS = [
  { code: 'mild', label: 'Nhẹ' },
  { code: 'moderate', label: 'Trung bình' },
  { code: 'severe', label: 'Nặng' },
  { code: 'unclassified', label: 'Chưa phân loại' },
] as const;
export type SeverityCode = (typeof SEVERITY_LEVELS)[number]['code'];

// ---- 9.3 Mô nền vết thương (chọn nhiều) ----
export const TISSUE_TYPES = [
  { code: 'granulation', label: 'Mô hạt' },
  { code: 'epithelial', label: 'Biểu mô mới' },
  { code: 'slough', label: 'Giả mạc' },
  { code: 'necrotic', label: 'Mô hoại tử' },
  { code: 'tissue_unknown', label: 'Không xác định' },
] as const;
export type TissueCode = (typeof TISSUE_TYPES)[number]['code'];

// ---- 9.4 Dịch tiết (chọn một) ----
export const EXUDATE_LEVELS = [
  { code: 'none', label: 'Không có' },
  { code: 'low', label: 'Ít' },
  { code: 'medium', label: 'Vừa' },
  { code: 'high', label: 'Nhiều' },
  { code: 'not_assessed', label: 'Chưa đánh giá' },
] as const;
export type ExudateCode = (typeof EXUDATE_LEVELS)[number]['code'];

// ---- 9.5 Dấu hiệu nghi nhiễm trùng (chọn nhiều). Chỉ ghi nhận dấu hiệu, không chẩn đoán. ----
export const INFECTION_SIGNS = [
  { code: 'redness', label: 'Đỏ' },
  { code: 'swelling', label: 'Sưng' },
  { code: 'warmth', label: 'Tăng nhiệt' },
  { code: 'increasing_pain', label: 'Đau tăng' },
  { code: 'purulent', label: 'Dịch mủ' },
  { code: 'none_observed', label: 'Không ghi nhận' },
  { code: 'not_assessed', label: 'Chưa đánh giá' },
] as const;
export type InfectionCode = (typeof INFECTION_SIGNS)[number]['code'];

// ---- 9.6 Bờ và da quanh vết thương (chọn nhiều) ----
export const PERIWOUND_SIGNS = [
  { code: 'normal', label: 'Bình thường' },
  { code: 'erythema', label: 'Đỏ' },
  { code: 'maceration', label: 'Ẩm ướt/mềm nhũn' },
  { code: 'skin_damage', label: 'Tổn thương da' },
  { code: 'periwound_unknown', label: 'Không xác định' },
] as const;
export type PeriwoundCode = (typeof PERIWOUND_SIGNS)[number]['code'];

// ---- 9.7 Đau: 0 đến 10 hoặc Không đánh giá được ----
export type PainValue = number | 'not_assessable';
export const PAIN_NOT_ASSESSABLE_LABEL = 'Không đánh giá được';

// ---- 9.8 Tiến triển (so với lần trước) ----
export const PROGRESS_LEVELS = [
  { code: 'improving', label: 'Cải thiện' },
  { code: 'little_change', label: 'Ít thay đổi' },
  { code: 'deteriorating', label: 'Diễn biến bất lợi' },
  { code: 'insufficient', label: 'Chưa đủ thông tin' },
] as const;
export type ProgressCode = (typeof PROGRESS_LEVELS)[number]['code'];

// ---- 9.9 Hướng theo dõi tiếp theo (bác sĩ chọn, không do AI đề xuất) ----
export const FOLLOW_UP_PLANS = [
  { code: 'continue', label: 'Tiếp tục theo dõi' },
  { code: 'early_review', label: 'Cần tái đánh giá sớm' },
  { code: 'in_person', label: 'Cần khám trực tiếp' },
  { code: 'consult', label: 'Cần hội chẩn' },
  { code: 'undetermined', label: 'Chưa xác định' },
] as const;
export type FollowUpCode = (typeof FOLLOW_UP_PLANS)[number]['code'];

// ---- 9.10 Trường bổ sung ----
export const SYMPTOM_SOURCES = [
  { code: 'doctor_exam', label: 'Bác sĩ thăm khám' },
  { code: 'patient_app', label: 'Bệnh nhân báo qua ứng dụng' },
  { code: 'caregiver', label: 'Người hỗ trợ cung cấp' },
  { code: 'source_unknown', label: 'Không xác định' },
] as const;
export type SymptomSourceCode = (typeof SYMPTOM_SOURCES)[number]['code'];

/** Ngày tái đánh giá: yyyy-mm-dd hoặc 'undetermined' (Chưa xác định). */
export type ReviewDate = string | 'undetermined';

// ---- 10. Nguyên nhân vết thương (thuộc vết thương, không nhập lại mỗi lần chụp) ----
export const CAUSE_GROUPS = [
  {
    code: 'trauma',
    label: 'Chấn thương',
    subtypes: [
      { code: 'blunt', label: 'Va đập' },
      { code: 'abrasion', label: 'Trầy xước' },
      { code: 'laceration', label: 'Vết cắt' },
      { code: 'penetrating', label: 'Vết đâm xuyên' },
      { code: 'trauma_other', label: 'Chấn thương khác' },
    ],
  },
  {
    code: 'surgical',
    label: 'Phẫu thuật hoặc thủ thuật',
    subtypes: [
      { code: 'incision', label: 'Vết mổ' },
      { code: 'post_procedure', label: 'Sau thủ thuật' },
      { code: 'dehisced_incision', label: 'Vết mổ chậm liền' },
    ],
  },
  {
    code: 'pressure',
    label: 'Tì đè',
    subtypes: [
      { code: 'sustained_pressure', label: 'Áp lực kéo dài' },
      { code: 'pressure_shear', label: 'Áp lực kết hợp lực trượt' },
      { code: 'pressure_mechanism_unknown', label: 'Chưa xác định cơ chế' },
    ],
  },
  {
    code: 'diabetic',
    label: 'Liên quan đái tháo đường',
    subtypes: [
      { code: 'diabetic_foot_ulcer', label: 'Loét bàn chân liên quan đái tháo đường' },
      { code: 'diabetic_unspecified', label: 'Chưa phân loại chi tiết' },
    ],
  },
  {
    code: 'vascular',
    label: 'Bệnh lý mạch máu',
    subtypes: [
      { code: 'venous', label: 'Suy tĩnh mạch' },
      { code: 'arterial', label: 'Thiếu máu động mạch' },
      { code: 'mixed_vascular', label: 'Phối hợp động mạch và tĩnh mạch' },
    ],
  },
  {
    code: 'burn',
    label: 'Bỏng',
    subtypes: [
      { code: 'thermal_burn', label: 'Bỏng nhiệt' },
      { code: 'chemical_burn', label: 'Bỏng hóa chất' },
      { code: 'electrical_burn', label: 'Bỏng điện' },
    ],
  },
  {
    code: 'other_cause',
    label: 'Nguyên nhân khác',
    subtypes: [
      { code: 'vasculitis', label: 'Viêm mạch' },
      { code: 'malignancy', label: 'Liên quan khối u' },
      { code: 'other_specified', label: 'Nguyên nhân khác' },
    ],
  },
  { code: 'unknown_cause', label: 'Chưa xác định', subtypes: [] },
] as const;
export type CauseGroupCode = (typeof CAUSE_GROUPS)[number]['code'];
export type CauseSubtypeCode = (typeof CAUSE_GROUPS)[number]['subtypes'][number]['code'];

export const CAUSE_CONFIRMATIONS = [
  { code: 'confirmed', label: 'Đã xác định' },
  { code: 'suspected', label: 'Nghi ngờ' },
  { code: 'insufficient', label: 'Chưa đủ thông tin' },
] as const;
export type CauseConfirmationCode = (typeof CAUSE_CONFIRMATIONS)[number]['code'];

export interface WoundCause {
  group: CauseGroupCode;
  /** null khi nhóm không có loại chi tiết (Chưa xác định). */
  subtype: CauseSubtypeCode | null;
  confirmation?: CauseConfirmationCode;
  at: string;
  by: string;
}

// ---- Bộ nhãn của một lần đánh giá ----

export interface AssessmentLabels {
  catalogVersion: string;
  /** Kết quả revPWAT do bác sĩ chấm (bản ghi mới). Không có ở bản ghi theo danh mục cũ. */
  pwat?: PwatAssessment;
  /** Chỉ có ở bản ghi cũ (dhyhn-demo-2026-12-01): mức độ Nhẹ/Trung bình/Nặng. Bản ghi mới không ghi. */
  severity?: SeverityCode;
  /** Chỉ có ở bản ghi cũ: mô nền vết thương. */
  tissue?: TissueCode[];
  /** Chỉ có ở bản ghi cũ: bờ và da quanh vết thương. */
  periwound?: PeriwoundCode[];
  exudate: ExudateCode;
  infection: InfectionCode[];
  pain: PainValue;
  progress: ProgressCode;
  followUp: FollowUpCode;
  symptomSource: SymptomSourceCode;
  reviewDate: ReviewDate;
  visibleToPatient: boolean;
}

/** Bản ghi chấm theo revPWAT (mới) hay theo danh mục cũ. */
export const isPwatLabels = (l: AssessmentLabels | undefined): l is AssessmentLabels & { pwat: PwatAssessment } =>
  !!l?.pwat;

/** Lựa chọn của một tiêu chí PWAT chấm trực tiếp: điểm 0..4, hoặc 'na' = chưa đủ thông tin để chấm (lưu null, không thành 0). */
export type PwatPick = PwatScore | 'na';

export type ClinicalField = 'exudate' | 'infection' | 'pain' | 'progress' | 'symptomSource';
export type PlanField = 'followUp' | 'reviewDate' | 'visibleToPatient';
export type AssessmentField = PwatField | ClinicalField | PlanField;

/** Bản nháp trong biểu mẫu: mọi trường có thể chưa chọn. Không có giá trị mặc định nào được chọn sẵn thay bác sĩ. */
export type AssessmentDraft = { [K in PwatDirectField]?: PwatPick } & {
  periwoundSkinViability?: SkinChoice[];
  exudate?: ExudateCode;
  infection?: InfectionCode[];
  pain?: PainValue;
  progress?: ProgressCode;
  symptomSource?: SymptomSourceCode;
  followUp?: FollowUpCode;
  reviewDate?: ReviewDate;
  visibleToPatient?: boolean;
};

// ---- Nhãn loại trừ trong nhóm chọn nhiều ----
// Nhãn loại trừ (Không xác định, Không ghi nhận, Chưa đánh giá, Bình thường) không đi cùng nhãn khác trong cùng nhóm.

export const EXCLUSIVE: {
  tissue: readonly TissueCode[];
  infection: readonly InfectionCode[];
  periwound: readonly PeriwoundCode[];
  skin: readonly SkinChoice[];
} = {
  tissue: ['tissue_unknown'],
  infection: ['none_observed', 'not_assessed'],
  // "Bình thường" mâu thuẫn với Đỏ, Ẩm ướt, Tổn thương da; "Không xác định" mâu thuẫn với mọi nhãn khác.
  periwound: ['normal', 'periwound_unknown'],
  // revPWAT tiêu chí 8: "Không có bất thường" và "Chưa đủ thông tin để chấm" không đi cùng yếu tố nào.
  skin: SKIN_EXCLUSIVE,
};

/** Lựa chọn của tiêu chí 8 (da quanh vết thương): 11 yếu tố và hai lựa chọn loại trừ. */
export const SKIN_OPTIONS: readonly Option<SkinChoice>[] = [
  { code: SKIN_NONE, label: 'Không có bất thường (đã đánh giá)' },
  ...SKIN_FACTORS.map((f) => ({ code: f.code, label: f.label })),
  { code: SKIN_NOT_ASSESSED, label: 'Chưa đủ thông tin để chấm' },
];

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

export const ASSESSMENT_FIELD_LABEL: Record<AssessmentField, string> = {
  ...(Object.fromEntries(PWAT_FIELDS.map((f) => [f, pwatItem(f).vi])) as Record<PwatField, string>),
  exudate: 'Dịch tiết',
  infection: 'Dấu hiệu nghi nhiễm trùng',
  pain: 'Đau',
  progress: 'Tiến triển',
  symptomSource: 'Nguồn thông tin triệu chứng',
  followUp: 'Hướng theo dõi tiếp theo',
  reviewDate: 'Ngày tái đánh giá',
  visibleToPatient: 'Hiển thị cho bệnh nhân',
};
const DIRECT_FIELDS = PWAT_FIELDS.filter((f): f is PwatDirectField => f !== 'periwoundSkinViability');

type Problem = { field: AssessmentField; message: string };

/** Kiểm 8 trường ngoài PWAT (đánh giá lâm sàng bổ sung, kế hoạch theo dõi). Dùng chung cho bản nháp và bản ghi đã dựng. */
function clinicalProblems(
  d: Pick<AssessmentDraft, ClinicalField | PlanField>,
  today: string,
  opts?: { hasPrevious?: boolean },
): Problem[] {
  const out: Problem[] = [];
  const need = (field: AssessmentField) =>
    out.push({ field, message: `Chọn ${ASSESSMENT_FIELD_LABEL[field].toLowerCase()}.` });
  if (!inList(EXUDATE_LEVELS, d.exudate)) need('exudate');
  const v = d.infection;
  if (!v || v.length === 0) need('infection');
  else if (v.some((c) => !inList(INFECTION_SIGNS, c)))
    out.push({ field: 'infection', message: 'Dấu hiệu nghi nhiễm trùng có mã không thuộc danh mục.' });
  else if (new Set(v).size !== v.length)
    out.push({ field: 'infection', message: 'Dấu hiệu nghi nhiễm trùng có nhãn lặp.' });
  else if (hasConflict(v, EXCLUSIVE.infection))
    out.push({
      field: 'infection',
      message: `Dấu hiệu nghi nhiễm trùng: nhãn "${INFECTION_SIGNS.find((o) => EXCLUSIVE.infection.includes(o.code) && v.includes(o.code))!.label}" không đi cùng nhãn khác.`,
    });
  if (d.pain === undefined) need('pain');
  else if (d.pain !== 'not_assessable' && !(Number.isInteger(d.pain) && d.pain >= 0 && d.pain <= 10))
    out.push({ field: 'pain', message: 'Đau là số nguyên từ 0 đến 10 hoặc "Không đánh giá được".' });
  if (!inList(PROGRESS_LEVELS, d.progress)) need('progress');
  // Không có dữ liệu so sánh thì không được kết luận cải thiện hay xấu đi.
  else if (opts?.hasPrevious === false && d.progress !== 'insufficient')
    out.push({
      field: 'progress',
      message: 'Chưa có lần đánh giá trước để so sánh, tiến triển chỉ chọn được "Chưa đủ thông tin".',
    });
  if (!inList(SYMPTOM_SOURCES, d.symptomSource)) need('symptomSource');
  if (!inList(FOLLOW_UP_PLANS, d.followUp)) need('followUp');
  if (d.reviewDate === undefined) need('reviewDate');
  else if (d.reviewDate !== 'undetermined' && (!ISO_DAY.test(d.reviewDate) || d.reviewDate < today))
    out.push({ field: 'reviewDate', message: 'Ngày tái đánh giá phải từ hôm nay trở đi, hoặc chọn "Chưa xác định".' });
  if (typeof d.visibleToPatient !== 'boolean') need('visibleToPatient');
  return out;
}

/**
 * Kiểm bản nháp. Mọi trường bắt buộc chọn; mỗi tiêu chí PWAT có lựa chọn "Chưa đủ thông tin để chấm" nên không ép chấm điểm.
 * Trả về danh sách lỗi theo trường, theo đúng thứ tự wizard; rỗng là hợp lệ. today: yyyy-mm-dd.
 */
export function assessmentProblems(d: AssessmentDraft, today: string, opts?: { hasPrevious?: boolean }): Problem[] {
  const out: Problem[] = [];
  for (const f of DIRECT_FIELDS) {
    const v = d[f];
    if (v === undefined) out.push({ field: f, message: `Chọn mức điểm cho ${pwatItem(f).vi.toLowerCase()}.` });
    else if (v !== 'na' && !pwatLevel(f, v))
      out.push({ field: f, message: `${pwatItem(f).vi}: điểm phải là số nguyên 0 đến 4.` });
  }
  const skin = d.periwoundSkinViability;
  if (!skin || skin.length === 0)
    out.push({
      field: 'periwoundSkinViability',
      message:
        'Chọn các yếu tố bất thường của da quanh vết thương, hoặc "Không có bất thường", hoặc "Chưa đủ thông tin để chấm".',
    });
  else if (skin.some((c) => !inList(SKIN_OPTIONS, c)))
    out.push({ field: 'periwoundSkinViability', message: 'Da quanh vết thương có mã không thuộc danh mục.' });
  else if (new Set(skin).size !== skin.length)
    out.push({ field: 'periwoundSkinViability', message: 'Da quanh vết thương có yếu tố lặp.' });
  else if (hasConflict(skin, EXCLUSIVE.skin))
    out.push({
      field: 'periwoundSkinViability',
      message: `Da quanh vết thương: "${SKIN_OPTIONS.find((o) => EXCLUSIVE.skin.includes(o.code) && skin.includes(o.code))!.label}" không đi cùng lựa chọn khác.`,
    });
  return [...out, ...clinicalProblems(d, today, opts)];
}

/** Bản nháp hợp lệ thành bộ nhãn để lưu. Tổng PWAT tính lại từ 8 điểm thành phần. Ném lỗi nếu chưa hợp lệ (kho dữ liệu cũng kiểm lại). */
export function toLabels(d: AssessmentDraft, today: string, opts?: { hasPrevious?: boolean }): AssessmentLabels {
  const problems = assessmentProblems(d, today, opts);
  if (problems.length) throw new Error(problems.map((p) => p.message).join(' '));
  const scores = Object.fromEntries(DIRECT_FIELDS.map((f) => [f, d[f] === 'na' ? null : d[f]])) as Record<
    PwatDirectField,
    PwatScore | null
  >;
  return {
    catalogVersion: CATALOG_VERSION,
    pwat: buildPwat(scores, d.periwoundSkinViability!),
    exudate: d.exudate!,
    infection: d.infection!,
    pain: d.pain!,
    progress: d.progress!,
    symptomSource: d.symptomSource!,
    followUp: d.followUp!,
    reviewDate: d.reviewDate!,
    visibleToPatient: d.visibleToPatient!,
  };
}

/** Bộ nhãn đã lưu trở lại dạng bản nháp (để hiển thị bằng cùng thành phần Xem lại). Chỉ dùng cho bản ghi revPWAT. */
export function draftFromLabels(l: AssessmentLabels & { pwat: PwatAssessment }): AssessmentDraft {
  const p = l.pwat;
  const skin: SkinChoice[] =
    p.scores.periwoundSkinViability === null
      ? [SKIN_NOT_ASSESSED]
      : p.selectedSkinFactors.length
        ? [...p.selectedSkinFactors]
        : [SKIN_NONE];
  return {
    ...(Object.fromEntries(DIRECT_FIELDS.map((f) => [f, p.scores[f] ?? 'na'])) as { [K in PwatDirectField]: PwatPick }),
    periwoundSkinViability: skin,
    exudate: l.exudate,
    infection: l.infection,
    pain: l.pain,
    progress: l.progress,
    symptomSource: l.symptomSource,
    followUp: l.followUp,
    reviewDate: l.reviewDate,
    visibleToPatient: l.visibleToPatient,
  };
}

/**
 * Kiểm ở tầng lưu (không tin giao diện): bản ghi mới phải theo danh mục hiện hành, có revPWAT hợp lệ
 * (điểm nguyên 0..4 hoặc null, tổng khớp, yếu tố da khớp điểm) và đủ trường lâm sàng, kế hoạch.
 */
export function labelsProblems(
  l: AssessmentLabels | undefined,
  today: string,
  opts?: { hasPrevious?: boolean },
): string[] {
  if (!l) return ['Thiếu kết quả đánh giá.'];
  const out: string[] = [];
  if (l.catalogVersion !== CATALOG_VERSION) out.push('Đánh giá mới phải theo danh mục revPWAT hiện hành.');
  if (l.severity !== undefined || l.tissue !== undefined || l.periwound !== undefined)
    out.push('Đánh giá mới không ghi mức độ, mô nền, da quanh theo danh mục cũ.');
  out.push(...pwatProblems(l.pwat));
  out.push(...clinicalProblems(l, today, opts).map((p) => p.message));
  return out;
}

// ---- Vị trí ----

export function regionOf(code: string | undefined) {
  return BODY_REGIONS.find((r) => r.code === code);
}
export function locationProblem(loc: Partial<LocationCode> | undefined): string | null {
  if (!loc?.region || !regionOf(loc.region)) return 'Chọn vùng cơ thể.';
  if (!loc.site || !regionOf(loc.region)!.sites.some((s) => s.code === loc.site))
    return 'Chọn vị trí cụ thể thuộc vùng đã chọn.';
  if (!loc.side || !SIDES.some((s) => s.code === loc.side)) return 'Chọn bên.';
  if (loc.surface && !SURFACES.some((s) => s.code === loc.surface)) return 'Mặt không thuộc danh mục.';
  if (loc.digit && !DIGITS.some((s) => s.code === loc.digit)) return 'Số ngón không thuộc danh mục.';
  return null;
}
/** Câu vị trí để hiển thị và lưu vào Wound.location (giữ tương thích màn cũ), ví dụ "Chi dưới · Gót chân · Phải". */
export function locationText(loc: LocationCode): string {
  const r = regionOf(loc.region)!;
  const s = r.sites.find((x) => x.code === loc.site)!;
  const side = SIDES.find((x) => x.code === loc.side)!;
  const surface = SURFACES.find((x) => x.code === loc.surface);
  return [
    r.label,
    loc.digit ? `${s.label} ${loc.digit}` : s.label,
    loc.side === 'not_applicable' ? null : side.label,
    surface ? `Mặt ${surface.label.toLowerCase()}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

// ---- Nguyên nhân ----

export function causeGroupOf(code: string | undefined) {
  return CAUSE_GROUPS.find((g) => g.code === code);
}
export function causeProblem(
  c: { group?: string; subtype?: string | null; confirmation?: string } | undefined,
): string | null {
  const g = causeGroupOf(c?.group);
  if (!g) return 'Chọn nhóm nguyên nhân.';
  if (g.subtypes.length > 0 && !(g.subtypes as readonly Option[]).some((s) => s.code === c?.subtype))
    return 'Chọn loại nguyên nhân chi tiết.';
  if (g.subtypes.length === 0 && c?.subtype) return 'Nhóm này không có loại chi tiết.';
  // Các bản ghi cũ có thể kèm mức xác định. Không gán mặc định cho lần ghi mới.
  if (c?.confirmation === undefined) return null;
  if (g.code === 'unknown_cause' && c?.confirmation !== 'insufficient')
    return 'Chưa xác định nguyên nhân, chọn Chưa đủ thông tin.';
  if (!CAUSE_CONFIRMATIONS.some((x) => x.code === c?.confirmation)) return 'Chọn trạng thái xác nhận nguyên nhân.';
  return null;
}
export function causeText(c: Pick<WoundCause, 'group' | 'subtype' | 'confirmation'> | undefined): string {
  if (!c) return 'Chưa ghi nguyên nhân';
  const g = causeGroupOf(c.group);
  const s = (g?.subtypes as readonly Option[] | undefined)?.find((x) => x.code === c.subtype);
  const conf = CAUSE_CONFIRMATIONS.find((x) => x.code === c.confirmation)?.label;
  return [g?.label ?? c.group, s?.label, conf ? `(${conf.toLowerCase()})` : null]
    .filter(Boolean)
    .join(' · ')
    .replace(' · (', ' (');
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

function clinicalRows(l: AssessmentLabels, fmtDay: (iso: string) => string): { label: string; value: string }[] {
  return [
    { label: 'Dịch tiết', value: labelOf(EXUDATE_LEVELS, l.exudate) },
    { label: 'Dấu hiệu nghi nhiễm trùng', value: labelsOf(INFECTION_SIGNS, l.infection) },
    { label: 'Đau', value: painText(l.pain) },
    { label: 'Tiến triển', value: labelOf(PROGRESS_LEVELS, l.progress) },
    { label: 'Nguồn thông tin triệu chứng', value: labelOf(SYMPTOM_SOURCES, l.symptomSource) },
    { label: 'Theo dõi tiếp theo', value: labelOf(FOLLOW_UP_PLANS, l.followUp) },
    { label: 'Ngày tái đánh giá', value: l.reviewDate === 'undetermined' ? 'Chưa xác định' : fmtDay(l.reviewDate) },
    { label: 'Hiển thị cho bệnh nhân', value: l.visibleToPatient ? 'Có' : 'Không' },
  ];
}

/** Giá trị hiển thị của một tiêu chí PWAT đã lưu: "2 · mô tả", hoặc "Chưa đủ thông tin để chấm". */
export function pwatValueText(p: PwatAssessment, f: PwatField): string {
  const s = p.scores[f];
  if (s === null) return 'Chưa đủ thông tin để chấm';
  if (f === 'periwoundSkinViability')
    return `${s} · ${p.selectedSkinFactors.length ? skinFactorsText(p.selectedSkinFactors) : 'Không có bất thường'}`;
  return `${s} · ${pwatLevel(f, s)?.vi ?? ''}`;
}

/** Các dòng nhãn để hiển thị (bác sĩ). Bản ghi revPWAT: tổng điểm, 8 tiêu chí, rồi lâm sàng và kế hoạch. Bản ghi cũ: đúng các dòng cũ. */
export function labelRows(l: AssessmentLabels, fmtDay: (iso: string) => string): { label: string; value: string }[] {
  if (isPwatLabels(l)) {
    return [
      { label: 'Tổng điểm PWAT', value: pwatTotalText(l.pwat) },
      ...PWAT_FIELDS.map((f) => ({ label: pwatItem(f).vi, value: pwatValueText(l.pwat, f) })),
      ...clinicalRows(l, fmtDay),
    ];
  }
  return [
    { label: 'Thang đánh giá', value: 'Danh mục cũ (trước revPWAT)' },
    { label: 'Mức độ', value: labelOf(SEVERITY_LEVELS, l.severity) },
    { label: 'Mô nền vết thương', value: labelsOf(TISSUE_TYPES, l.tissue) },
    { label: 'Bờ và da quanh vết thương', value: labelsOf(PERIWOUND_SIGNS, l.periwound) },
    ...clinicalRows(l, fmtDay),
  ];
}

/** Ánh xạ tin cậy một chiều sang trường cũ để các màn cũ (biểu đồ, bệnh nhân) đọc được. Không ánh xạ ngược từ chữ tự do cũ. */
export const PROGRESS_TO_TREND = {
  improving: 'improving',
  little_change: 'stable',
  deteriorating: 'worsening',
  healed: 'improving',
  insufficient: 'insufficient',
} as const;
/** Chỉ bản ghi cũ có mức độ; bản ghi revPWAT không suy mức độ từ điểm. */
export function severityToLegacy(s: SeverityCode | undefined): 'mild' | 'moderate' | 'severe' | undefined {
  return s === undefined || s === 'unclassified' ? undefined : s;
}

/** Một dòng tóm tắt nhãn (danh sách lịch sử). */
export function evaluationLine(l: AssessmentLabels): string {
  if (isPwatLabels(l))
    return [
      `PWAT ${pwatTotalText(l.pwat)}`,
      labelOf(PROGRESS_LEVELS, l.progress),
      `Theo dõi: ${labelOf(FOLLOW_UP_PLANS, l.followUp)}`,
    ].join(' · ');
  return [
    'Danh mục cũ',
    labelOf(SEVERITY_LEVELS, l.severity),
    labelOf(PROGRESS_LEVELS, l.progress),
    `Mô nền: ${labelsOf(TISSUE_TYPES, l.tissue)}`,
    `Theo dõi: ${labelOf(FOLLOW_UP_PLANS, l.followUp)}`,
  ].join(' · ');
}

/** Nhãn ngắn của một bản ghi cho danh sách: "PWAT 12/32", mức độ cũ, hoặc chữ thay thế. */
export function evaluationBadge(l: AssessmentLabels | undefined, legacySeverity: string | undefined): string {
  if (isPwatLabels(l)) return `PWAT ${pwatTotalText(l.pwat)}`;
  const sev = l?.severity ?? legacySeverity;
  return sev ? `${labelOf(SEVERITY_LEVELS, sev)} (thang cũ)` : 'Chưa phân loại';
}
