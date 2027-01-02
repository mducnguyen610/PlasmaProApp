/**
 * Từ điển của gói dữ liệu nghiên cứu, theo Data Package và Table Schema của Frictionless (https://datapackage.org).
 * Mã câu hỏi và mã danh mục lấy từ chính hằng số ứng dụng đang dùng. Cột mới chưa có mô tả thì dataDictionary.test.ts báo lỗi.
 * datapackage.json nằm trong gói; bản để đọc là docs/tu-dien-du-lieu.md (scripts/cong-cu/tao-tu-dien.ts).
 */
import { BODY_REGIONS, CAUSE_GROUPS, DIGITS, SIDES, SURFACES } from '../assessment/clinicalCatalog.ts';
import {
  ALL_QUESTIONS,
  dateColumn,
  exportOptions,
  UNABLE,
  type Question,
  type QuestionSet,
} from '../assessment/clinicalQuestions.ts';
import { AREA_METHOD_LABEL } from './datasetPackage.ts';
import { PLAN_STATUS, WOUND_STATUS } from '../format.ts';
import { IMAGE_TYPE_LABEL, TRAIT_LEVEL_LABEL, TRAITS } from '../images/imageLabel.ts';
import { HEAD_REFERENCE_LABEL, HEAD_SOURCE_LABEL } from '../images/bodyDirection.ts';
import { FRAME_FIT_LABEL } from '../images/photoMarks.ts';
import { MODE_NAME } from '../capture/protocol.ts';
import { PWAT_FIELDS, PWAT_VERSION, pwatItem } from '../assessment/pwat.ts';
import { LABEL_COLUMNS } from './research.ts';
import { PATIENT_COLUMNS, PLAN_COLUMNS, REPORT_COLUMNS, SESSION_COLUMNS, WOUND_COLUMNS } from './researchTables.ts';

type FieldType = 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array';
export interface Field {
  name: string;
  type: FieldType;
  title: string;
  description?: string;
  unit?: string;
  categories?: { value: string | number; label: string }[];
  constraints?: { minimum?: number; maximum?: number; pattern?: string; required?: boolean };
  missingValues?: string[];
}
type Spec = Omit<Field, 'name'>;
type Codes = Record<string, string> | Record<string, { label: string }> | readonly { code: string; label: string }[];

const cats = (codes: Codes): Field['categories'] =>
  Array.isArray(codes)
    ? codes.map((c: { code: string; label: string }) => ({ value: c.code, label: c.label }))
    : Object.entries(codes).map(([value, v]) => ({ value, label: typeof v === 'string' ? v : v.label }));
const text = (title: string, description?: string): Spec => ({
  type: 'string',
  title,
  ...(description ? { description } : {}),
});
const code = (title: string, codes: Codes, description?: string): Spec => ({
  ...text(title, description),
  categories: cats(codes),
});
const num = (title: string, unit?: string, description?: string): Spec => ({
  type: 'number',
  title,
  ...(unit ? { unit } : {}),
  ...(description ? { description } : {}),
});
const int = (title: string, unit?: string, description?: string): Spec => ({
  ...num(title, unit, description),
  type: 'integer',
});
const obj = (title: string, description: string, type: 'object' | 'array' = 'object'): Spec => ({
  type,
  title,
  description,
});
const flag = (title: string, description?: string): Spec => ({
  ...int(title, undefined, description),
  categories: [
    { value: 0, label: 'Không' },
    { value: 1, label: 'Có' },
  ],
});
const day = (title: string) => int(title, 'ngày', 'Số ngày so với ngày bắt đầu theo dõi vết. Số âm là trước ngày đó.');

const TREATMENT_MODES = { cold: 'Cold', hybrid: 'Hybrid', thermal: 'Thermal' };
const SPLITS = { train: 'Huấn luyện', val: 'Kiểm định', test: 'Kiểm tra' };
/** Cột cùng nghĩa ở nhiều bảng. Bảng nào khác nghĩa thì ghi đè. */
const SHARED: Record<string, Spec> = {
  image_id: text('Mã ảnh', 'Khóa của ảnh trong gói.'),
  subject_code: text('Mã người bệnh nghiên cứu', 'Không suy ngược ra mã hồ sơ.'),
  wound_code: text('Mã vết', 'Duy nhất trong một người bệnh.'),
  split: code('Tập dữ liệu', SPLITS, 'Chia theo người bệnh, mọi ảnh của một người nằm trong một tập.'),
  age_group: {
    ...text('Nhóm tuổi', 'Nhóm 10 năm tại lúc chụp. Từ 90 tuổi gộp thành 90+.'),
    constraints: { pattern: '\\d{1,2}-\\d{1,2}|90\\+' },
  },
  area_cm2: {
    ...num(
      'Diện tích dùng để tính',
      'cm²',
      'Diện tích xác nhận gần nhất không muộn hơn ngày của dòng. Có thể là ước tính theo tem.',
    ),
    constraints: { minimum: 0 },
  },
  seconds_per_cm2: num('Thời gian chiếu trên diện tích', 'giây/cm²', 'duration_sec chia area_cm2.'),
  energy_level: num('Mức năng lượng', undefined, 'Mức đặt trên máy. Không cùng thang liều giữa ba chế độ.'),
  treatment_mode: code('Chế độ điều trị', TREATMENT_MODES),
  plan_version: int('Phiên bản phác đồ'),
};

const LABELS: Record<string, Spec> = {
  filename: text('Tên tệp ảnh', 'Nằm trong images/, hoặc original/ khi xuất cả ba kiểu tên.'),
  image_type: code('Loại ảnh', IMAGE_TYPE_LABEL),
  label_state: code('Trạng thái nhãn', { confirmed: 'Đã xác nhận' }, 'Gói chỉ có ảnh đã xác nhận nhãn.'),
  confidence: code('Mức tin cậy của nhãn', { certain: 'Chắc chắn', uncertain: 'Không chắc' }),
  quality: code('Chất lượng ảnh', { pass: 'Đạt' }, 'Gói chỉ có ảnh Đạt.'),
  ...Object.fromEntries(TRAITS.map((t) => [t.key, code(t.label, TRAIT_LEVEL_LABEL, 'Bác sĩ đánh giá trên ảnh.')])),
  area_cm2: {
    ...num('Diện tích tham chiếu', 'cm²', 'Bác sĩ đo và xác nhận. Trống khi chỉ có ước tính theo tem.'),
    constraints: { minimum: 0 },
  },
  days_since_start: day('Ngày chụp'),
  capture_order: int('Thứ tự chụp trong vết', undefined, '1 là ảnh đầu. Đếm cả ảnh không có trong gói.'),
  after_session: flag('Chụp sau phiên điều trị'),
  plan_version: int('Phiên bản phác đồ của phiên trước ảnh'),
  assessment_scale: text('Thang chấm điểm ảnh', `${PWAT_VERSION}, hoặc legacy_catalog với phiếu cũ không có điểm.`),
  pwat_status: code('Trạng thái chấm PWAT', { complete: 'Đủ 8 mục', incomplete: 'Thiếu mục nên không có tổng' }),
  pwat_total: { ...int('Tổng điểm PWAT', 'điểm'), constraints: { minimum: 0, maximum: 32 } },
  ...Object.fromEntries(
    PWAT_FIELDS.map((f) => [
      `pwat_${f}`,
      {
        ...int(`PWAT: ${pwatItem(f).vi}`, 'điểm'),
        categories: pwatItem(f).levels.map((l) => ({ value: l.score, label: l.vi })),
      },
    ]),
  ),
  pwat_skin_factors: text('PWAT: yếu tố da quanh vết', 'Nhiều mã nối bằng dấu |.'),
  capture_set_id: text('Mã bộ ảnh', 'Ảnh cùng một lần chụp. Trống khi ảnh lưu lẻ.'),
  set_seq: int('Thứ tự trong bộ ảnh', undefined, 'Từ 1 đến 5.'),
  image_role: code('Vai trò trong bộ ảnh', {
    representative: 'Ảnh đại diện, có nhãn và số đo',
    supporting: 'Ảnh hỗ trợ',
  }),
  criteria_version: text(
    'Phiên bản danh mục tiêu chí',
    'Tên hiển thị. Số phiên bản ở assessment_codes.catalog_version. Trống khi ảnh chưa có phiếu còn hiệu lực.',
  ),
  capture_mode: code('Chế độ chụp', MODE_NAME),
  stamp_count: int('Số tem 15 mm thấy trong ảnh'),
  stamp_estimate_cm2: num('Diện tích ước tính theo tem', 'cm²', 'Chưa kiểm chứng, không phải số đo tham chiếu.'),
  stamp_confirmed: flag('Bác sĩ nhận ước tính theo tem'),
  stamp_comparison_cm2: text('Diện tích theo các tem đối chiếu', 'Đơn vị cm², nối bằng dấu |.'),
  check_distance_cm: num('Độ dài đoạn đối chiếu', 'cm'),
  area_method: code('Cách đo diện tích tham chiếu', AREA_METHOD_LABEL),
  device_platform: text('Hệ điều hành máy chụp'),
  device_model: text('Dòng máy chụp'),
  device_os_version: text('Phiên bản hệ điều hành'),
  shot_view: text(
    'Góc chụp trong bộ ảnh',
    'Chính diện, Từ trái, Từ phải, Từ trên, Từ dưới; bộ hai mặt ghi Toàn cảnh, Mặt 1, Mặt 2. Trống khi không xác định. Không suy từ số thứ tự ảnh.',
  ),
  head_angle_deg: num(
    'Hướng cơ thể trên ảnh',
    'độ',
    '0 là phía trên ảnh, tăng theo chiều kim đồng hồ. Đọc cùng head_reference. Trống khi chưa xác định.',
  ),
  head_reference: code(
    'Mốc của head_angle_deg',
    HEAD_REFERENCE_LABEL,
    'Phần cơ thể mà hướng chỉ về, chọn theo vị trí vết. Ảnh lưu trước 02/01/2027 luôn là head.',
  ),
  head_source: code('Cách xác định hướng', HEAD_SOURCE_LABEL),
};

const PATIENTS: Record<string, Spec> = {
  age_group: { ...SHARED.age_group, description: 'Nhóm 10 năm tại ảnh cuối trong gói. Từ 90 tuổi gộp thành 90+.' },
  sex: code('Giới tính', { male: 'Nam', female: 'Nữ' }),
};
const WOUNDS: Record<string, Spec> = {
  cause_group: code('Nhóm nguyên nhân', CAUSE_GROUPS),
  cause_subtype: code(
    'Nguyên nhân cụ thể',
    CAUSE_GROUPS.flatMap((g) => [...g.subtypes]),
  ),
  body_region: code('Vùng cơ thể', BODY_REGIONS),
  body_site: code(
    'Vị trí',
    BODY_REGIONS.flatMap((r) => [...r.sites]),
  ),
  body_side: code('Bên', SIDES),
  body_surface: code(
    'Mặt của đoạn chi',
    SURFACES,
    'Chỉ ghi cho vai đến cổ tay và đùi đến mắt cá. Trống: không áp dụng hoặc vết ghi trước khi có trường này.',
  ),
  body_digit: code(
    'Ngón số (1 cái đến 5 út)',
    DIGITS,
    'Chỉ ghi cho ngón tay, ngón chân. Trống: không áp dụng hoặc vết ghi trước khi có trường này.',
  ),
  onset_day: day('Ngày xuất hiện vết'),
  status: code('Trạng thái vết', WOUND_STATUS),
  closure_first_day: day('Ngày kiểm tra liền lần đầu'),
  closure_confirmed_day: day('Ngày xác nhận liền'),
};
const PLANS: Record<string, Spec> = {
  effective_day: day('Ngày áp dụng'),
  end_day: day('Ngày kết thúc dự kiến'),
  status: code('Trạng thái phác đồ', PLAN_STATUS),
  duration_sec: int('Thời gian chiếu mỗi phiên', 'giây', 'Bác sĩ kê, không phải liều tối ưu.'),
  sessions_per_visit: int('Số phiên mỗi ngày điều trị'),
  phases: text(
    'Các giai đoạn',
    'ngày đầu:ngày cuối:kiểu lịch:n, nối bằng dấu |. Kiểu lịch: daily, every_n_days, n_per_week.',
  ),
  area_day: day('Ngày có diện tích dùng để tính'),
  area_image_id: text('Ảnh có diện tích dùng để tính', 'Trống khi ảnh đó không có trong gói.'),
};
const SESSIONS: Record<string, Spec> = {
  session_order: int('Thứ tự phiên của vết'),
  session_day: day('Ngày điều trị'),
  source: code('Nguồn ghi phiên', {
    device: 'Máy điều trị báo',
    manual: 'Nhập tay',
    simulated: 'Máy giả lập, không dùng để huấn luyện',
  }),
  device_status: code('Trạng thái máy báo', {
    completed: 'Hoàn tất',
    interrupted: 'Gián đoạn',
    over_limit: 'Vượt giới hạn',
    unknown: 'Chưa đủ dữ liệu',
  }),
  duration_sec: int('Thời gian chiếu máy báo', 'giây'),
  patient_pain_before: {
    ...int('Bệnh nhân tự báo: đau trước phiên', 'điểm'),
    constraints: { minimum: 0, maximum: 10 },
  },
  patient_pain_after: { ...int('Bệnh nhân tự báo: đau sau phiên', 'điểm'), constraints: { minimum: 0, maximum: 10 } },
  patient_burning: flag('Bệnh nhân tự báo: nóng rát'),
  patient_stinging: flag('Bệnh nhân tự báo: châm chích'),
  patient_redness_next_day: flag('Bệnh nhân tự báo: đỏ da hôm sau'),
  patient_swelling_next_day: flag('Bệnh nhân tự báo: sưng hôm sau'),
};
const REPORTS: Record<string, Spec> = {
  wound_code: { ...SHARED.wound_code, description: 'Trống khi báo cáo không gắn vết nào có trong gói.' },
  report_order: int('Thứ tự báo cáo của người bệnh'),
  report_day: {
    ...day('Ngày gửi báo cáo'),
    description:
      'Số ngày so với ngày bắt đầu theo dõi vết. wound_code trống thì tính theo vết bắt đầu sớm nhất của người bệnh trong gói.',
  },
  report_kind: code('Loại báo cáo', {
    symptom: 'Triệu chứng',
    device: 'Sự cố máy',
    wrong_wound: 'Bệnh nhân báo phác đồ sai vết',
  }),
  pain_level: { ...int('Mức đau bệnh nhân tự báo', 'điểm'), constraints: { minimum: 0, maximum: 10 } },
  handled: flag('Bác sĩ đã đánh dấu xử lý'),
};

/** Câu hỏi lâm sàng: ô trống là chưa ghi, "unable" là bác sĩ đã xem nhưng không đánh giá được. */
function questionSpec(q: Question): Spec {
  const unable = q.unsure ? { missingValues: ['', UNABLE] } : {};
  const limits = {
    ...(q.min !== undefined ? { minimum: q.min } : {}),
    ...(q.max !== undefined ? { maximum: q.max } : {}),
  };
  if (q.kind === 'date') return { ...day(q.label), ...unable };
  if (q.kind === 'number' || q.kind === 'scale')
    return { ...(q.kind === 'scale' ? int(q.label, 'điểm') : num(q.label, q.unit)), constraints: limits, ...unable };
  if (q.kind === 'single') return { ...code(q.label, q.options!), ...unable };
  const options = exportOptions(q)!;
  const one = `(${options.map((o) => o.code).join('|')})`;
  return {
    ...text(q.label, `Nhiều lựa chọn nối bằng dấu |. ${options.map((o) => `${o.code}: ${o.label}`).join('; ')}.`),
    constraints: { pattern: `${one}(\\|${one})*` },
    ...unable,
  };
}
const answers = (...sets: QuestionSet[]) =>
  Object.fromEntries(
    sets.flatMap((set) =>
      ALL_QUESTIONS[set].map((q) => [q.kind === 'date' ? dateColumn(q.id) : q.id, questionSpec(q)]),
    ),
  );

const fields = (columns: string[], ...specs: Record<string, Spec>[]): Field[] =>
  columns.map((name) => {
    const spec = [...specs, SHARED].find((s) => Object.hasOwn(s, name))?.[name];
    if (!spec) throw new Error(`Cột ${name} chưa có trong từ điển dữ liệu.`);
    return { name, ...spec };
  });

export interface Table {
  path: string;
  title: string;
  description: string;
  fields: Field[];
  primaryKey: string[];
  foreignKeys?: { fields: string[]; reference: { resource: string; fields: string[] } }[];
}
const toPatient = { fields: ['subject_code'], reference: { resource: 'patients', fields: ['subject_code'] } };
const toWound = {
  fields: ['subject_code', 'wound_code'],
  reference: { resource: 'wounds', fields: ['subject_code', 'wound_code'] },
};
export const dataTables = (): Table[] => [
  {
    path: 'labels.csv',
    title: 'Ảnh và nhãn',
    description: 'Mỗi dòng một ảnh đã được bác sĩ xác nhận nhãn.',
    primaryKey: ['image_id'],
    foreignKeys: [toPatient, toWound],
    fields: fields(LABEL_COLUMNS, LABELS),
  },
  {
    path: 'patients.csv',
    title: 'Người bệnh',
    description: 'Mỗi dòng một người bệnh có ảnh trong gói.',
    primaryKey: ['subject_code'],
    fields: fields(PATIENT_COLUMNS, PATIENTS, answers('patient')),
  },
  {
    path: 'wounds.csv',
    title: 'Vết thương',
    description: 'Mỗi dòng một vết có ảnh trong gói, kèm kết cục đến lúc xuất.',
    primaryKey: ['subject_code', 'wound_code'],
    foreignKeys: [toPatient],
    fields: fields(WOUND_COLUMNS, WOUNDS, answers('wound', 'outcome')),
  },
  {
    path: 'plans.csv',
    title: 'Phác đồ',
    description: 'Mỗi dòng một phiên bản phác đồ bác sĩ đã xác nhận.',
    primaryKey: [],
    foreignKeys: [toWound],
    fields: fields(PLAN_COLUMNS, PLANS, answers('plan')),
  },
  {
    path: 'sessions.csv',
    title: 'Phiên điều trị',
    description: 'Mỗi dòng một phiên.',
    primaryKey: ['subject_code', 'wound_code', 'session_order'],
    foreignKeys: [toWound],
    fields: fields(SESSION_COLUMNS, SESSIONS, answers('session')),
  },
  {
    path: 'reports.csv',
    title: 'Báo cáo của người bệnh',
    description: 'Mỗi dòng một báo cáo triệu chứng hoặc sự cố máy do người bệnh gửi. Nội dung chữ không xuất.',
    primaryKey: ['subject_code', 'report_order'],
    foreignKeys: [toPatient],
    fields: fields(REPORT_COLUMNS, REPORTS),
  },
];

/** Trường của labels.json. Trường trùng tên với labels.csv giữ nguyên nghĩa. Tọa độ là 0..1 theo ảnh. */
export const LABEL_JSON: Record<string, Spec> = {
  ...LABELS,
  seq: int('Số thứ tự ảnh trong bộ dữ liệu', undefined, 'Chỉ có ở gói máy chủ. Giữ nguyên giữa các lần xuất.'),
  filenames: obj('Ba tên logic của ảnh', 'original, area, assessment. Chỉ có ở gói xuất từ ứng dụng.'),
  assessment_codes: obj(
    'Kết quả phiếu đánh giá',
    'version, catalog_version, results: [{code, status, value, source}]. Mã giải nghĩa ở assessment-codes.json.',
  ),
  image_type_label: text('Tên loại ảnh'),
  image_width: int('Chiều rộng ảnh', 'điểm ảnh'),
  image_height: int('Chiều cao ảnh', 'điểm ảnh'),
  outline: obj('Viền vết bác sĩ chốt', 'Các điểm [x, y].', 'array'),
  outline_source: code('Nguồn viền', {
    ai: 'AI, giữ nguyên',
    ai_edited: 'AI, bác sĩ đã chỉnh',
    seeded: 'Bác sĩ chỉnh từ viền mặc định',
    manual: 'Bác sĩ khoanh',
  }),
  tissue_state: code('Trạng thái vùng mô', { none: 'Chưa gán', draft: 'Chưa xác nhận', confirmed: 'Đã xác nhận' }),
  tissue_label_version: int('Phiên bản vùng mô'),
  tissue_confirmed_version: int('Phiên bản vùng mô đã xác nhận'),
  tissue_regions: obj(
    'Vùng mô',
    '[{region_id, tissue_code, polygon, holes, source, edited, mixed_tissue}]. Trống khi chưa xác nhận. Vẽ theo thứ tự, vùng sau đè vùng trước.',
    'array',
  ),
  traits: obj('Năm tính chất', 'Cùng mã với năm cột trong labels.csv.'),
  area_reference_cm2: LABELS.area_cm2,
  area_reference_method: LABELS.area_method,
  device: obj('Máy chụp', 'platform, model, os_version. Trống với ảnh từ thư viện.'),
  set_view: int('Vị trí trong bộ hai mặt', undefined, '0 là toàn cảnh, 1 và 2 là hai mặt, 3 và 4 là ảnh nghiêng.'),
  face_area_cm2: num('Diện tích một mặt theo tem', 'cm²', 'Bộ hai mặt. Không phải diện tích toàn vết.'),
  stamp_size_mm: int('Cạnh tem', 'mm'),
  stamp_corners: obj('Góc các tem', 'Mỗi tem bốn điểm [x, y].', 'array'),
  color_calibration: obj(
    'Hiệu chuẩn màu theo tem',
    'Mẫu màu và ma trận ước tính, chưa kiểm chứng. Thứ tự ô A1 đến C3.',
  ),
  stamp_algorithm: text('Phiên bản thuật toán đo theo tem'),
  check_segment: obj('Đoạn đối chiếu', '{a, b}, mỗi đầu là [x, y].'),
  stamp_confirmed: { ...LABELS.stamp_confirmed, type: 'boolean', categories: undefined },
  stamp_comparison_cm2: obj('Diện tích theo các tem đối chiếu', 'Đơn vị cm².', 'array'),
  frame_fit: code('Phạm vi vết trong khung', FRAME_FIT_LABEL),
  head_angle_deg: LABELS.head_angle_deg,
  head_reference: LABELS.head_reference,
  head_source: LABELS.head_source,
  measure_lines: obj('Đường đo dài và rộng', 'length và width, mỗi đường hai điểm [x, y].'),
  manual_dims_cm: obj('Dài và rộng đo tay', 'length và width, đơn vị cm.'),
  ai: obj(
    'Dự đoán của AI',
    'detector, box, hull, area_fraction, automatic_area_cm2. Giữ nguyên bản gốc, không phải nhãn.',
  ),
  pwat: obj('Điểm PWAT bác sĩ chấm', 'version, source, status, total_score, scores, skin_factors.'),
  pwat_ai: obj('Điểm PWAT AI dự đoán', '[{version, model, scores, total_score}].', 'array'),
  timeline: obj('Mốc chụp', 'days_since_start, capture_order.'),
  session: obj('Phiên trước ảnh', 'after_session, plan_version.'),
  raters: obj(
    'Người xác nhận',
    'Mã ẩn danh cho label, area, tissue, assessment. Cùng người có cùng mã ở mọi lần xuất.',
  ),
};
export function labelJsonFields(labels: object[]): Field[] {
  return fields([...new Set(labels.flatMap((l) => Object.keys(l)))], LABEL_JSON);
}

const OTHER_FILES = [
  ['assessment-codes.json', 'Mã và lựa chọn của từng tiêu chí trong assessment_codes'],
  ['clinical-codes.json', 'Câu hỏi và lựa chọn của các bảng người bệnh, vết, phác đồ, phiên'],
  ['tissue-codes.json', 'Mã mô của tissue_regions'],
  ['capture-quality.json', 'Thông số chụp và chất lượng của từng ảnh'],
] as const;

export function dataPackage(labels: object[], created: string) {
  return {
    $schema: 'https://datapackage.org/profiles/2.0/datapackage.json',
    name: 'plasmapro-dataset',
    title: 'Bộ dữ liệu ảnh vết thương Plasma Pro',
    created,
    description: 'Dữ liệu đã bỏ thông tin nhận dạng. Đọc README.txt trước khi dùng.',
    resources: [
      ...dataTables().map(({ path, title, description, fields: list, primaryKey, foreignKeys }) => ({
        name: path.replace('.csv', ''),
        type: 'table',
        path,
        title,
        description,
        format: 'csv',
        mediatype: 'text/csv',
        encoding: 'utf-8',
        schema: {
          $schema: 'https://datapackage.org/profiles/2.0/tableschema.json',
          fields: list,
          missingValues: [''],
          ...(primaryKey.length ? { primaryKey } : {}),
          ...(foreignKeys ? { foreignKeys } : {}),
        },
      })),
      {
        name: 'labels-json',
        type: 'table',
        path: 'labels.json',
        title: 'Ảnh và nhãn đầy đủ',
        description: 'Mảng JSON, mỗi phần tử một ảnh, gồm viền, vùng mô và dự đoán AI.',
        format: 'json',
        mediatype: 'application/json',
        encoding: 'utf-8',
        schema: {
          $schema: 'https://datapackage.org/profiles/2.0/tableschema.json',
          fields: labelJsonFields(labels),
          primaryKey: ['image_id'],
        },
      },
      ...OTHER_FILES.map(([path, title]) => ({
        name: path.replace('.json', ''),
        path,
        title,
        format: 'json',
        mediatype: 'application/json',
        encoding: 'utf-8',
      })),
    ],
  };
}
