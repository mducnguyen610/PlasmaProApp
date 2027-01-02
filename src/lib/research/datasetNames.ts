import type { AppData, WoundImage } from '../types';
import type { CriterionResult } from '../assessment/criteriaAssessment';
import { confirmedArea, sameMeasure, tissueVersionOf } from '../assessment/assessmentMeasurement.ts';
import { buildFilename } from '../naming.ts';

export type DatasetMode = 'original' | 'area' | 'assessment' | 'all';
type Rule = {
  id: string;
  code: string;
  values: string[] | 'boolean' | 'cm' | 'cm2' | '%' | 'NRS' | 'clock';
  multiple?: boolean;
};

// V1 cố định theo mã lựa chọn, độc lập thứ tự hiển thị và tên do khoa chỉnh sửa.
// Chỉ số trong mảng là mã xuất. Chuỗi rỗng giữ chỗ khi mã bắt đầu từ 1.
export const DATASET_CODES: Rule[] = [
  { id: 'size-length', code: 'CD', values: 'cm' },
  { id: 'size-width', code: 'CR', values: 'cm' },
  { id: 'size-area', code: 'DT', values: 'cm2' },
  { id: 'size-depth', code: 'DS', values: 'cm' },
  {
    id: 'size-edge',
    code: 'BO',
    values: ['', 'attached', 'unattached', 'rolled', 'undermined', 'indistinct', 'fibrotic'],
  },
  { id: 'size-closure', code: 'KM', values: ['', 'closed', 'partial', 'open'] },
  { id: 'bed-necrotic-type', code: 'LHT', values: ['none', 'soft_slough', 'soft_eschar', 'hard_eschar'] },
  { id: 'bed-necrotic-pct', code: 'HT', values: '%' },
  { id: 'bed-gran-quality', code: 'CLH', values: ['', 'healthy', 'pale', 'friable', 'hyper'] },
  { id: 'bed-gran-pct', code: 'MH', values: '%' },
  { id: 'bed-epi-pct', code: 'BM', values: '%' },
  { id: 'bed-slough-pct', code: 'GM', values: '%' },
  { id: 'exu-amount', code: 'LD', values: ['none', 'low', 'medium', 'high'] },
  { id: 'exu-type', code: 'TD', values: ['', 'serous', 'serosanguineous', 'sanguineous', 'seropurulent', 'purulent'] },
  { id: 'exu-odor', code: 'MUI', values: 'boolean' },
  {
    id: 'peri-skin',
    code: 'DQ',
    values: ['intact', 'dry', 'callus', 'pigment', 'dermatitis', 'induration', 'maceration', 'bruise'],
    multiple: true,
  },
  { id: 'peri-erythema', code: 'DD', values: 'boolean' },
  { id: 'peri-edema', code: 'SN', values: 'boolean' },
  { id: 'peri-warmth', code: 'TN', values: 'boolean' },
  { id: 'peri-maceration', code: 'MN', values: 'boolean' },
  { id: 'sym-pain', code: 'DAU', values: 'NRS' },
  { id: 'sym-pain-up', code: 'DTG', values: ['no', 'yes', 'insufficient'] },
  {
    id: 'sym-infection',
    code: 'NT',
    values: [
      'none_observed',
      'purulent',
      'spreading',
      'fever',
      'friable',
      'breakdown',
      'erythema',
      'warmth',
      'edema',
      'pain_up',
      'odor',
      'erythema_2cm',
      'erythema_near',
      'hypergranulation',
      'exudate_up',
      'delayed',
    ],
    multiple: true,
  },
  {
    id: 'course-progress',
    code: 'TT',
    values: ['', 'improving', 'little_change', 'deteriorating', 'insufficient', 'healed'],
  },
  { id: 'course-healing', code: 'LT', values: ['', 'progressing', 'delayed', 'stalled', 'healed'] },
  // Mục mới của V1.0. Mục và lựa chọn mới luôn thêm cuối, mã cũ không đổi nghĩa.
  { id: 'bed-tissue', code: 'LM', values: ['', 'granulation', 'slough', 'necrotic', 'epithelial'], multiple: true },
  { id: 'size-undermining', code: 'HD', values: ['none', 'present'] },
  { id: 'size-depth-class', code: 'MDS', values: ['', 'superficial', 'full', 'deep', 'obscured'] },
  // Mục mới của V1.2.
  { id: 'size-undermining-depth', code: 'HDS', values: 'cm' },
  { id: 'size-undermining-clock', code: 'HDH', values: 'clock' },
];

function encode({ values, multiple }: Rule, { value, status }: CriterionResult): string | null {
  if (status !== 'assessed' && status !== 'no_sign') return null;
  if (values === '%' && status === 'no_sign' && value === null) return '0';
  if (values === 'boolean') return typeof value === 'boolean' ? String(Number(value)) : null;
  if (Array.isArray(values)) {
    const list = multiple ? (Array.isArray(value) ? value : []) : [value];
    const codes = [...new Set(list.map((v) => (typeof v === 'string' && v ? values.indexOf(v) : -1)))].sort(
      (a, b) => a - b,
    );
    if (!codes.length || codes[0] < 0 || (codes[0] === 0 && codes.length > 1)) return null;
    return codes.join('-');
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  if (values === '%' && value > 100) return null;
  if (values === 'NRS' && (!Number.isInteger(value) || value > 10)) return null;
  if (values === 'clock' && (!Number.isInteger(value) || value < 1 || value > 12)) return null;
  return String(value);
}

export function activeCriteria(data: AppData, im: WoundImage) {
  const set = im.captureSetId ? data.captureSets?.find((s) => s.id === im.captureSetId) : undefined;
  if (
    im.setRole === 'supporting' ||
    (im.captureSetId &&
      (!set ||
        set.status !== 'complete' ||
        set.needsReconfirm ||
        set.representativeImageId !== im.id ||
        set.woundId !== im.woundId ||
        set.patientId !== im.patientId ||
        set.visitId !== im.visitId))
  )
    return;
  const ev = data.evaluations
    .filter(
      (e) =>
        e.criteria &&
        e.imageId === im.id &&
        e.woundId === im.woundId &&
        (!e.patientId || e.patientId === im.patientId) &&
        (!e.visitId || e.visitId === im.visitId) &&
        (!set || e.id === set.assessmentId),
    )
    .sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date))[0];
  const a = ev?.criteria;
  if (
    !a?.confirmedAt ||
    a.imageId !== im.id ||
    (a.captureSetId ?? null) !== (im.captureSetId ?? null) ||
    !sameMeasure(a.measureVersion, im) ||
    a.tissueVersion !== tissueVersionOf(im)
  )
    return;
  return a;
}

export function referenceArea(im: WoundImage) {
  // Ước tính đã duyệt không phải phép đo tham chiếu độc lập.
  if (im.stampReview?.accepted) return null;
  const area = confirmedArea(im).value;
  return area !== null && Number.isFinite(area) && area >= 0 ? area : null;
}

// Dựng khi xuất, không lưu thêm byte ảnh hoặc tên cũ trong hồ sơ.
export function datasetNames(data: AppData, im: WoundImage) {
  const p = data.patients.find((p) => p.id === im.patientId);
  const w = data.wounds.find((w) => w.id === im.woundId);
  if (!p?.researchCode || !w || w.patientId !== p.id) throw new Error('Ảnh chưa đủ thông tin nghiên cứu.');
  const original = buildFilename(p.researchCode, w.code, im.id, null, 'png');
  if (!/^[A-Za-z0-9_-]+\.png$/.test(original)) throw new Error('Mã ảnh nghiên cứu không hợp lệ.');
  const area = referenceArea(im);
  const a = activeCriteria(data, im);
  const parts: string[] = [];
  const results = DATASET_CODES.flatMap((rule) => {
    const r = a?.results.find((item) => item.criterionId === rule.id);
    if (!r) return [];
    const value = encode(rule, r);
    if (value !== null) parts.push(rule.code, value);
    return [{ code: rule.code, status: r.status, value, source: r.source }];
  });
  const name = [original.slice(0, -4), ...parts].join('_') + '.png';
  const filenames = {
    original,
    area: area === null ? null : buildFilename(p.researchCode, w.code, im.id, area, 'png'),
    assessment: parts.length ? (name.length <= 255 ? name : original.replace('.png', '_assessment.png')) : null,
  };
  return { filenames, assessment_codes: { version: 2, catalog_version: a?.catalogVersion ?? null, results } };
}

export function selectedName(data: AppData, im: WoundImage, mode: DatasetMode) {
  const { filenames } = datasetNames(data, im);
  return mode === 'all' ? filenames.original : filenames[mode];
}
