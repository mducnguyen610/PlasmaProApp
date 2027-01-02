/**
 * Danh mục tiêu chí đánh giá vết thương DÙNG CHUNG cho mọi khoa, có phiên bản, chỉ quản trị viên cấu hình.
 * Hàm thuần, không phụ thuộc React, chạy được bằng node (src/lib/assessment/criteriaCatalog.test.ts).
 *
 * - Danh mục mặc định (phiên bản 1): 25 tiêu chí trong 6 nhóm, mỗi nhóm là một màn của phiếu đánh giá từng bước.
 * - Mỗi lần quản trị viên đổi danh mục tạo một phiên bản mới (applyCatalogEdit). Phiên bản cũ giữ nguyên trong AppData.criteriaCatalogs.
 *   Phiếu đã lưu và phiếu nháp ghi số phiên bản lúc mở phiếu, nên đổi danh mục không làm đổi nghĩa phiếu cũ hay nháp đang nhập.
 *   Phiếu mới dùng phiên bản hiện hành.
 * - Tiêu chí liên kết (link) lấy giá trị từ chụp ảnh và gán nhãn (số đo đã xác nhận, gán nhãn vùng mô). Liên kết kỹ thuật này bị khóa:
 *   quản trị viên đổi được tên, mô tả, bắt buộc, thứ tự; không đổi được kiểu dữ liệu, đơn vị, nguồn liên kết, không xóa được.
 * - Không xóa vĩnh viễn tiêu chí đã có dữ liệu (phiếu đã lưu hoặc nháp): chỉ ngừng sử dụng. Không bỏ lựa chọn đã có dữ liệu: chỉ ngừng.
 * - Không tính tổng điểm, không tự phân loại nhẹ, trung bình, nặng.
 * - Quyền kiểm ở tầng dữ liệu (canConfigureCatalog). Dữ liệu nằm trên từng máy (chưa có máy chủ), nên danh mục chưa đồng bộ giữa các máy.
 *
 * Lựa chọn của các tiêu chí danh mục (tình trạng bờ, loại mô hoại tử, tính chất dịch...) là DANH MỤC CẤU HÌNH chờ nhóm chuyên môn thống nhất,
 * ưu tiên dùng lại mã đã có trong clinicalCatalog.ts (lượng dịch tiết, tiến triển, nguồn triệu chứng).
 */
import type { Account } from '../types.ts';

export type GroupCode = 'size' | 'bed' | 'exudate' | 'periwound' | 'symptom' | 'course';
export const CRITERIA_GROUPS: readonly { code: GroupCode; title: string }[] = [
  { code: 'size', title: 'Diện tích và hình thái' },
  { code: 'bed', title: 'Thành phần nền vết thương' },
  { code: 'exudate', title: 'Dịch tiết' },
  { code: 'periwound', title: 'Da và mô xung quanh' },
  { code: 'symptom', title: 'Triệu chứng' },
  { code: 'course', title: 'Diễn biến' },
];
export const GROUP_TITLE = Object.fromEntries(CRITERIA_GROUPS.map((g) => [g.code, g.title])) as Record<
  GroupCode,
  string
>;

/** Kiểu dữ liệu: số, phần trăm, Có/Không, chọn một, chọn nhiều, thang điểm, liên kết với kết quả đo hoặc gán nhãn. */
export type CriterionKind = 'number' | 'percent' | 'yes_no' | 'single' | 'multi' | 'scale' | 'linked';
export const KIND_LABEL: Record<CriterionKind, string> = {
  number: 'Số',
  percent: 'Phần trăm',
  yes_no: 'Có/Không',
  single: 'Chọn một',
  multi: 'Chọn nhiều',
  scale: 'Thang điểm',
  linked: 'Liên kết với ảnh',
};
/** Nguồn liên kết với ảnh. */
export type LinkKey =
  | 'measure.length'
  | 'measure.width'
  | 'measure.area'
  | 'tissue.necrotic'
  | 'tissue.granulation'
  | 'tissue.epithelial'
  | 'tissue.slough';
export const LINK_LABEL: Record<LinkKey, string> = {
  'measure.length': 'Chiều dài đã đo',
  'measure.width': 'Chiều rộng đã đo',
  'measure.area': 'Diện tích đã xác nhận',
  'tissue.necrotic': 'Vùng Mô hoại tử',
  'tissue.granulation': 'Vùng Mô hạt',
  'tissue.epithelial': 'Vùng Biểu mô mới',
  'tissue.slough': 'Vùng Giả mạc',
};

export interface CriterionOption {
  code: string;
  label: string;
  /** Định nghĩa ngắn, hiện trong bảng giải thích của câu hỏi. */
  hint?: string;
  /** Mã của các lựa chọn không đi cùng lựa chọn này (câu chọn nhiều). */
  excludes?: string[];
  /** Chọn lựa chọn này nghĩa là "Không ghi nhận dấu hiệu" (ví dụ dịch tiết "Không"). */
  noSign?: boolean;
  /** Lựa chọn so với lần trước: ẩn ở lần khám đầu. */
  needsPrevious?: boolean;
  /** Tên nhóm khi danh sách dài được chia nhóm trên phiếu. */
  section?: string;
  /** Lựa chọn ngừng sử dụng: không hiện ở phiếu mới, phiếu cũ vẫn đọc được. Mặc định đang dùng. */
  inactive?: boolean;
}
export interface CatalogCriterion {
  id: string;
  group: GroupCode;
  name: string;
  description?: string;
  kind: CriterionKind;
  unit?: string | null;
  options?: CriterionOption[];
  /** Thang điểm (kind scale) hoặc giới hạn số (number, percent). */
  min?: number;
  max?: number;
  required: boolean;
  /** Cho phép chọn "Không áp dụng". */
  allowNA: boolean;
  /** Chỉ áp dụng khi tiêu chí khác (chọn một) có một trong các giá trị này; không thỏa thì tự là "Không áp dụng". */
  applyIf?: { criterionId: string; values: string[] };
  /** Chỉ hỏi khi ít nhất một tiêu chí trong danh sách có giá trị tương ứng (ví dụ độ sâu khi có hốc hoặc vết sâu). */
  applyAny?: { criterionId: string; values: string[] }[];
  link?: LinkKey;
  /** Không hỏi trên phiếu: app tính từ đường viền và chỉ ghi khi có số. */
  derived?: boolean;
  /** Lần đánh giá đầu tiên của vết: chỉ còn lựa chọn này (ví dụ "Chưa đủ dữ liệu"), không so sánh được. */
  firstVisit?: string;
  active: boolean;
  /**
   * Bộ tiêu chí thử nghiệm V1.0: 'core' tiêu chí cốt lõi (hiện mặc định), 'extra' tiêu chí bổ sung (mục "Đánh giá bổ sung",
   * thu gọn, không bắt buộc). Danh mục cũ không có trường này: mọi tiêu chí hiện như trước.
   */
  tier?: 'core' | 'extra';
}
export interface CriteriaCatalog {
  /** Phiên bản kỹ thuật (số tăng dần, không cấp lại). */
  version: number;
  /** Tên hiển thị của bộ tiêu chí, ví dụ "V1.0" (bộ thử nghiệm dùng chung trong đợt khảo sát). Trống: "Phiên bản {version}". */
  label?: string;
  /**
   * Phiên bản quản trị viên đang chuẩn bị khi phiên bản hiện hành đang được khảo sát. Chưa áp dụng cho phiếu mới
   * (currentCatalog bỏ qua), không sửa phiên bản đang khảo sát. Phát hành thì bỏ cờ này.
   */
  prepared?: boolean;
  publishedAt: string;
  publishedBy: string;
  note: string;
  criteria: CatalogCriterion[];
}

const opts = (pairs: [string, string, boolean?][]): CriterionOption[] =>
  pairs.map(([code, label, noSign]) => (noSign ? { code, label, noSign } : { code, label }));
const YES_NO_NOTE = 'Có hoặc Không. Không suy luận từ ảnh.';

/** Danh mục mặc định, phiên bản 1: 25 tiêu chí, 6 nhóm. */
export const DEFAULT_CATALOG: CriteriaCatalog = {
  version: 1,
  publishedAt: '2026-12-14T00:00:00.000Z',
  publishedBy: 'he-thong',
  note: 'Danh mục mặc định: 25 tiêu chí, 6 nhóm.',
  criteria: [
    // 1/6 Diện tích và hình thái
    {
      id: 'size-length',
      group: 'size',
      name: 'Chiều dài',
      description: 'Lấy số đo đã xác nhận khi gán nhãn ảnh.',
      kind: 'linked',
      link: 'measure.length',
      unit: 'cm',
      required: true,
      allowNA: false,
      active: true,
    },
    {
      id: 'size-width',
      group: 'size',
      name: 'Chiều rộng',
      description: 'Lấy số đo đã xác nhận khi gán nhãn ảnh.',
      kind: 'linked',
      link: 'measure.width',
      unit: 'cm',
      required: true,
      allowNA: false,
      active: true,
    },
    {
      id: 'size-area',
      group: 'size',
      name: 'Diện tích',
      description: 'Diện tích bác sĩ đã xác nhận. Sửa bằng công cụ vùng đo, không nhập lại.',
      kind: 'linked',
      link: 'measure.area',
      unit: 'cm²',
      required: true,
      allowNA: false,
      active: true,
    },
    {
      id: 'size-depth',
      group: 'size',
      name: 'Độ sâu',
      description: 'Đo bằng que thăm vô khuẩn tại điểm sâu nhất.',
      kind: 'number',
      unit: 'cm',
      min: 0,
      max: 30,
      required: false,
      allowNA: false,
      active: true,
    },
    {
      id: 'size-edge',
      group: 'size',
      name: 'Tình trạng bờ',
      kind: 'single',
      required: true,
      allowNA: false,
      active: true,
      options: opts([
        ['attached', 'Bờ dính, phẳng với nền'],
        ['unattached', 'Bờ không dính'],
        ['rolled', 'Bờ cuộn, dày'],
        ['undermined', 'Có hốc dưới bờ'],
        ['indistinct', 'Bờ mờ, không rõ'],
      ]),
    },
    {
      id: 'size-closure',
      group: 'size',
      name: 'Khép mép vết mổ',
      description: 'Chỉ dùng cho vết mổ; vết khác chọn "Không áp dụng".',
      kind: 'single',
      required: false,
      allowNA: true,
      active: true,
      options: opts([
        ['closed', 'Khép kín'],
        ['partial', 'Hở một phần'],
        ['open', 'Hở hoàn toàn'],
      ]),
    },
    // 2/6 Thành phần nền
    {
      id: 'bed-necrotic-type',
      group: 'bed',
      name: 'Loại mô hoại tử',
      kind: 'single',
      required: false,
      allowNA: true,
      active: true,
      options: opts([
        ['none', 'Không có mô hoại tử', true],
        ['soft_slough', 'Mô mềm vàng, xám'],
        ['soft_eschar', 'Mảng đen, mềm'],
        ['hard_eschar', 'Mảng đen, cứng, khô'],
      ]),
    },
    {
      id: 'bed-necrotic-pct',
      group: 'bed',
      name: 'Tỷ lệ mô hoại tử',
      kind: 'linked',
      link: 'tissue.necrotic',
      unit: '%',
      required: true,
      allowNA: false,
      active: true,
    },
    {
      id: 'bed-gran-quality',
      group: 'bed',
      name: 'Chất lượng mô hạt',
      kind: 'single',
      required: false,
      allowNA: true,
      active: true,
      options: opts([
        ['healthy', 'Đỏ tươi, ẩm, hạt đều'],
        ['pale', 'Nhạt màu, kém'],
        ['friable', 'Dễ chảy máu'],
        ['hyper', 'Mô hạt quá phát'],
      ]),
    },
    {
      id: 'bed-gran-pct',
      group: 'bed',
      name: 'Tỷ lệ mô hạt',
      kind: 'linked',
      link: 'tissue.granulation',
      unit: '%',
      required: true,
      allowNA: false,
      active: true,
    },
    {
      id: 'bed-epi-pct',
      group: 'bed',
      name: 'Tỷ lệ biểu mô hóa',
      kind: 'linked',
      link: 'tissue.epithelial',
      unit: '%',
      required: false,
      allowNA: false,
      active: true,
    },
    {
      id: 'bed-slough-pct',
      group: 'bed',
      name: 'Tỷ lệ giả mạc',
      kind: 'linked',
      link: 'tissue.slough',
      unit: '%',
      required: false,
      allowNA: false,
      active: true,
    },
    // 3/6 Dịch tiết (mã lượng dùng lại EXUDATE_LEVELS)
    {
      id: 'exu-amount',
      group: 'exudate',
      name: 'Lượng dịch tiết',
      kind: 'single',
      required: true,
      allowNA: false,
      active: true,
      options: opts([
        ['none', 'Không', true],
        ['low', 'Ít'],
        ['medium', 'Vừa'],
        ['high', 'Nhiều'],
      ]),
    },
    {
      id: 'exu-type',
      group: 'exudate',
      name: 'Tính chất dịch',
      kind: 'single',
      required: true,
      allowNA: false,
      active: true,
      applyIf: { criterionId: 'exu-amount', values: ['low', 'medium', 'high'] },
      options: opts([
        ['serous', 'Thanh dịch, trong'],
        ['serosanguineous', 'Thanh dịch lẫn máu'],
        ['sanguineous', 'Máu'],
        ['seropurulent', 'Thanh dịch lẫn mủ'],
        ['purulent', 'Mủ'],
      ]),
    },
    {
      id: 'exu-odor',
      group: 'exudate',
      name: 'Mùi bất thường',
      description: YES_NO_NOTE,
      kind: 'yes_no',
      required: false,
      allowNA: false,
      active: true,
      applyIf: { criterionId: 'exu-amount', values: ['low', 'medium', 'high'] },
    },
    // 4/6 Da và mô xung quanh (đỏ, sưng, nóng, mềm nhũn hỏi riêng, không lặp trong danh sách tình trạng da)
    {
      id: 'peri-skin',
      group: 'periwound',
      name: 'Tình trạng da quanh vết',
      kind: 'multi',
      required: true,
      allowNA: false,
      active: true,
      options: opts([
        ['intact', 'Da lành, bình thường', true],
        ['dry', 'Khô, bong vảy'],
        ['callus', 'Chai'],
        ['pigment', 'Thay đổi sắc tố'],
        ['dermatitis', 'Viêm da, trợt'],
        ['induration', 'Cứng, chắc'],
      ]),
    },
    {
      id: 'peri-erythema',
      group: 'periwound',
      name: 'Đỏ da',
      description: YES_NO_NOTE,
      kind: 'yes_no',
      required: true,
      allowNA: false,
      active: true,
    },
    {
      id: 'peri-edema',
      group: 'periwound',
      name: 'Sưng nề',
      description: YES_NO_NOTE,
      kind: 'yes_no',
      required: true,
      allowNA: false,
      active: true,
    },
    {
      id: 'peri-warmth',
      group: 'periwound',
      name: 'Tăng nhiệt',
      description: YES_NO_NOTE,
      kind: 'yes_no',
      required: false,
      allowNA: false,
      active: true,
    },
    {
      id: 'peri-maceration',
      group: 'periwound',
      name: 'Mềm nhũn do ẩm',
      description: YES_NO_NOTE,
      kind: 'yes_no',
      required: false,
      allowNA: false,
      active: true,
    },
    // 5/6 Triệu chứng (ghi nhận, không chẩn đoán)
    {
      id: 'sym-pain',
      group: 'symptom',
      name: 'Mức đau (NRS)',
      description: '0 là không đau, 10 là đau nhất có thể.',
      kind: 'scale',
      min: 0,
      max: 10,
      required: true,
      allowNA: false,
      active: true,
    },
    {
      id: 'sym-pain-up',
      group: 'symptom',
      name: 'Đau tăng so với lần trước',
      kind: 'single',
      required: false,
      allowNA: false,
      active: true,
      firstVisit: 'insufficient',
      options: opts([
        ['yes', 'Có'],
        ['no', 'Không', true],
        ['insufficient', 'Chưa đủ dữ liệu'],
      ]),
    },
    {
      id: 'sym-infection',
      group: 'symptom',
      name: 'Dấu hiệu nghi nhiễm trùng',
      description: 'Chỉ ghi nhận dấu hiệu, không phải chẩn đoán.',
      kind: 'multi',
      required: true,
      allowNA: false,
      active: true,
      options: opts([
        ['none_observed', 'Không ghi nhận', true],
        ['purulent', 'Chảy mủ'],
        ['spreading', 'Đỏ lan rộng quanh vết'],
        ['fever', 'Sốt'],
        ['friable', 'Mô hạt dễ chảy máu'],
        ['breakdown', 'Vết loét lan rộng, bục vết'],
      ]),
    },
    // 6/6 Diễn biến (mã tiến triển dùng lại PROGRESS_LEVELS)
    {
      id: 'course-progress',
      group: 'course',
      name: 'Tiến triển',
      description: 'Bác sĩ chọn sau khi xem ảnh và số đo hai lần. Ứng dụng không tự suy luận.',
      kind: 'single',
      required: true,
      allowNA: false,
      active: true,
      firstVisit: 'insufficient',
      options: opts([
        ['improving', 'Cải thiện'],
        ['little_change', 'Ổn định'],
        ['deteriorating', 'Xấu đi'],
        ['insufficient', 'Chưa đủ dữ liệu'],
      ]),
    },
    {
      id: 'course-healing',
      group: 'course',
      name: 'Tình trạng liền thương',
      kind: 'single',
      required: false,
      allowNA: false,
      active: true,
      options: opts([
        ['progressing', 'Đang liền theo dự kiến'],
        ['delayed', 'Chậm liền'],
        ['stalled', 'Không tiến triển'],
        ['healed', 'Đã liền kín'],
      ]),
    },
  ],
};

// ---- Bộ tiêu chí thử nghiệm V1.0 (12 cốt lõi, 13 bổ sung) ----
/** Mã 12 tiêu chí cốt lõi theo thứ tự hiển thị (giữ nguyên mã của danh mục 25 tiêu chí). */
export const CORE_IDS = [
  'size-length',
  'size-width',
  'size-area',
  'size-edge',
  'bed-necrotic-pct',
  'bed-gran-pct',
  'exu-amount',
  'exu-type',
  'peri-skin',
  'sym-pain',
  'sym-infection',
  'course-progress',
] as const;
/** Mã 13 tiêu chí bổ sung. */
export const EXTRA_IDS = [
  'size-depth',
  'size-closure',
  'bed-necrotic-type',
  'bed-gran-quality',
  'bed-epi-pct',
  'bed-slough-pct',
  'exu-odor',
  'peri-erythema',
  'peri-edema',
  'peri-warmth',
  'peri-maceration',
  'sym-pain-up',
  'course-healing',
] as const;
export const V1_LABEL = 'V1.0';
/** Bộ tiêu chí hiện hành. */
export const TRIAL_LABEL = 'V1.2';
export const V11_LABEL = 'V1.1';
/** Tên hiển thị theo biên bản 15/12/2026 (chỉ tên; mã, kiểu dữ liệu, lựa chọn giữ nguyên). */
const TRIAL_NAMES: Record<string, string> = {
  'peri-skin': 'Tình trạng da quanh vết thương',
  'exu-type': 'Tính chất dịch tiết',
  'sym-pain': 'Mức độ đau (NRS 0–10)',
  'course-progress': 'Tiến triển vết thương',
};
/**
 * Dựng bộ V1.0 từ một phiên bản có sẵn (giữ mọi sửa đổi của quản trị viên): gán tier, chỉ tiêu chí cốt lõi bắt buộc, sắp cốt lõi trước
 * trong mỗi nhóm. Tiêu chí quản trị viên thêm ngoài 25 tiêu chí: bổ sung, không bắt buộc. Không đổi lựa chọn, không thêm thang điểm.
 */
export function buildTrialCatalog(base: CriteriaCatalog, version: number, now: string): CriteriaCatalog {
  const rank = (c: CatalogCriterion) => {
    const i = (CORE_IDS as readonly string[]).indexOf(c.id);
    return i >= 0 ? i : 100 + Math.max(0, (EXTRA_IDS as readonly string[]).indexOf(c.id));
  };
  const criteria = base.criteria.map((c) => {
    const core = (CORE_IDS as readonly string[]).includes(c.id);
    return {
      ...c,
      name: TRIAL_NAMES[c.id] ?? c.name,
      tier: core ? ('core' as const) : ('extra' as const),
      required: core,
    };
  });
  const order = CRITERIA_GROUPS.flatMap((g) =>
    criteria.filter((c) => c.group === g.code).sort((a, b) => rank(a) - rank(b)),
  );
  return {
    version,
    label: V1_LABEL,
    publishedAt: now,
    publishedBy: 'he-thong',
    note: 'Bộ tiêu chí thử nghiệm V1.0: 12 tiêu chí cốt lõi, 13 tiêu chí bổ sung, dùng chung cho các khoa trong đợt khảo sát.',
    criteria: order,
  };
}
/** Bản đầu của V1.0 (phiên bản kỹ thuật 2). Chỉ giữ để đọc phiếu và nháp đã lưu bằng bản này. */
export const FIRST_TRIAL_CATALOG: CriteriaCatalog = {
  ...buildTrialCatalog(DEFAULT_CATALOG, 2, '2026-12-16T00:00:00.000Z'),
  label: `${V1_LABEL} (bản đầu)`,
};

// ---- V1.0 được ghi đè (11 mục cốt lõi, 4 mục bổ sung) ----
/** Mục hỏi trên phiếu. Tỷ lệ mô không hỏi riêng: lấy từ vùng mô, đi kèm mục "Loại mô thấy được". */
export const V1_CORE = [
  'size-area',
  'bed-tissue',
  'size-edge',
  'size-undermining',
  'size-depth-class',
  'exu-amount',
  'exu-type',
  'peri-skin',
  'sym-pain',
  'sym-infection',
  'course-progress',
] as const;
export const V1_EXTRA = ['size-depth', 'size-closure', 'bed-necrotic-type', 'bed-gran-quality'] as const;
/** Mục cũ đã gộp vào mục khác. Giữ định nghĩa để đọc phiếu cũ, không hỏi trên phiếu mới. */
const V1_MERGED = [
  'size-length',
  'size-width',
  'exu-odor',
  'peri-erythema',
  'peri-edema',
  'peri-warmth',
  'peri-maceration',
  'sym-pain-up',
  'course-healing',
];
const V1_ORDER = [
  'size-area',
  'size-edge',
  'size-undermining',
  'size-depth-class',
  'size-depth',
  'size-closure',
  'bed-tissue',
  'bed-necrotic-type',
  'bed-gran-quality',
];
/** Mã lựa chọn cũ giữ nguyên nghĩa. Lựa chọn không còn hỏi thì ngừng, lựa chọn mới có mã mới. */
const V1_OPTIONS: Record<string, CriterionOption[]> = {
  'size-edge': [
    ...opts([
      ['attached', 'Dính, phẳng'],
      ['unattached', 'Không dính'],
      ['rolled', 'Cuộn, dày'],
      ['indistinct', 'Mờ, không rõ'],
    ]),
    { code: 'undermined', label: 'Có hốc dưới bờ', inactive: true },
  ],
  'size-closure': opts([
    ['closed', 'Khép kín'],
    ['partial', 'Hở một phần'],
    ['open', 'Hở hết'],
  ]),
  'bed-necrotic-type': opts([
    ['none', 'Không có', true],
    ['soft_slough', 'Mềm, vàng xám'],
    ['soft_eschar', 'Mảng đen, mềm'],
    ['hard_eschar', 'Mảng đen, cứng'],
  ]),
  'bed-gran-quality': opts([
    ['healthy', 'Đỏ tươi, hạt đều'],
    ['pale', 'Nhạt màu'],
    ['friable', 'Dễ chảy máu'],
    ['hyper', 'Quá phát'],
  ]),
  'exu-type': opts([
    ['serous', 'Dịch trong'],
    ['serosanguineous', 'Lẫn máu'],
    ['sanguineous', 'Máu'],
    ['seropurulent', 'Lẫn mủ'],
    ['purulent', 'Mủ'],
  ]),
  'peri-skin': opts([
    ['intact', 'Da lành', true],
    ['dry', 'Khô, bong vảy'],
    ['callus', 'Chai, dày'],
    ['pigment', 'Đổi sắc tố'],
    ['dermatitis', 'Viêm, trợt'],
    ['maceration', 'Mềm do ẩm'],
    ['induration', 'Cứng, chắc'],
  ]),
  'sym-infection': [
    ...opts([
      ['none_observed', 'Không ghi nhận', true],
      ['erythema', 'Đỏ da'],
      ['warmth', 'Nóng'],
      ['edema', 'Sưng'],
      ['pain_up', 'Đau tăng'],
      ['odor', 'Mùi hôi'],
      ['friable', 'Dễ chảy máu'],
      ['breakdown', 'Vết rộng ra'],
      ['erythema_2cm', 'Đỏ lan > 2 cm'],
      ['fever', 'Sốt'],
    ]),
    { code: 'purulent', label: 'Chảy mủ', inactive: true },
    { code: 'spreading', label: 'Đỏ lan rộng quanh vết', inactive: true },
  ],
  'course-progress': opts([
    ['improving', 'Cải thiện'],
    ['little_change', 'Ổn định'],
    ['deteriorating', 'Xấu đi'],
    ['healed', 'Đã liền'],
    ['insufficient', 'Chưa đủ dữ liệu'],
  ]),
};
const V1_NAMES: Record<string, string> = {
  'size-edge': 'Bờ vết',
  'size-depth': 'Độ sâu đo bằng que thăm',
  'exu-type': 'Tính chất dịch tiết',
  'peri-skin': 'Da quanh vết',
  'sym-pain': 'Mức đau (0 đến 10)',
  'course-progress': 'Tiến triển',
};
const V1_NEW: CatalogCriterion[] = [
  {
    id: 'bed-tissue',
    group: 'bed',
    name: 'Loại mô thấy được',
    kind: 'multi',
    required: true,
    allowNA: false,
    active: true,
    tier: 'core',
    options: opts([
      ['granulation', 'Mô hạt'],
      ['slough', 'Giả mạc'],
      ['necrotic', 'Mô hoại tử'],
      ['epithelial', 'Biểu mô'],
    ]),
  },
  {
    id: 'size-undermining',
    group: 'size',
    name: 'Hốc dưới bờ',
    kind: 'single',
    required: true,
    allowNA: false,
    active: true,
    tier: 'core',
    options: opts([
      ['none', 'Không', true],
      ['present', 'Có'],
    ]),
  },
  {
    id: 'size-depth-class',
    group: 'size',
    name: 'Độ sâu nhìn thấy',
    kind: 'single',
    required: true,
    allowNA: false,
    active: true,
    tier: 'core',
    options: opts([
      ['superficial', 'Nông'],
      ['full', 'Qua hết da'],
      ['deep', 'Lộ gân, xương'],
    ]),
  },
];
export const isV1 = (c: Pick<CriteriaCatalog, 'criteria'>) => c.criteria.some((x) => x.id === 'bed-tissue');
/** Dựng V1.0 từ một phiên bản có sẵn. Tiêu chí quản trị viên tự thêm được giữ nguyên. */
export function buildV1Catalog(base: CriteriaCatalog, version: number, now: string): CriteriaCatalog {
  const own = (c: CatalogCriterion): CatalogCriterion => {
    const core = (V1_CORE as readonly string[]).includes(c.id);
    if (!core && !(V1_EXTRA as readonly string[]).includes(c.id) && !V1_MERGED.includes(c.id) && !c.link) return c;
    const next: CatalogCriterion = {
      ...c,
      name: V1_NAMES[c.id] ?? c.name,
      tier: core ? 'core' : 'extra',
      required: core,
    };
    // Mục tùy chọn để trống được nên không cần thêm "Không áp dụng".
    if ((V1_EXTRA as readonly string[]).includes(c.id)) next.allowNA = false;
    if (V1_MERGED.includes(c.id)) next.active = false;
    if (V1_OPTIONS[c.id]) {
      const known = V1_OPTIONS[c.id];
      next.options = [...known, ...(c.options ?? []).filter((o) => !known.some((k) => k.code === o.code))];
    }
    if (c.id === 'size-depth')
      Object.assign(next, {
        required: true,
        applyAny: [
          { criterionId: 'size-undermining', values: ['present'] },
          { criterionId: 'size-depth-class', values: ['full', 'deep'] },
        ],
      });
    return next;
  };
  const all = [...base.criteria.map(own), ...V1_NEW.filter((n) => !base.criteria.some((c) => c.id === n.id))];
  const rank = (c: CatalogCriterion) => {
    const i = V1_ORDER.indexOf(c.id);
    return i < 0 ? 100 : i;
  };
  const criteria = CRITERIA_GROUPS.flatMap((g) =>
    all.filter((c) => c.group === g.code).sort((a, b) => rank(a) - rank(b)),
  );
  return {
    version,
    label: V1_LABEL,
    publishedAt: now,
    publishedBy: 'he-thong',
    note: 'V1.0 ghi đè: 11 mục cốt lõi, 4 mục bổ sung.',
    criteria,
  };
}
export const V1_CATALOG: CriteriaCatalog = buildV1Catalog(FIRST_TRIAL_CATALOG, 3, '2026-12-26T00:00:00.000Z');

// ---- V1.1: V1.0 thêm định nghĩa lựa chọn và lựa chọn còn thiếu ----
/**
 * Định nghĩa lấy từ: BWAT (Bates-Jensen 2001: bờ, hốc, độ sâu, hoại tử, dịch tiết, phạm vi 4 cm), revPWAT (Houghton 2013: chọn theo phần
 * chiếm hơn nửa, tím bầm), NPIAP 2016 (lộ cân, cơ, gân, xương; đáy bị che), IWII 2022 (quá phát, dịch tăng, chậm liền) và bảng PEDIS trong
 * Quyết định 1530/QĐ-BYT năm 2023 (mốc đỏ da 2 cm). Tên tiếng Việt và thời điểm hỏi đau là đề xuất, chờ nhóm chuyên môn duyệt.
 */
interface Calibration {
  name?: string;
  description?: string;
  applyAny?: CatalogCriterion['applyAny'];
  /** Lựa chọn theo thứ tự hiển thị. Mã đã có: đổi nhãn, thêm định nghĩa. Mã mới: thêm vào. */
  options?: CriterionOption[];
}
const V11: Record<string, Calibration> = {
  'size-edge': {
    description: 'Bờ có nhiều dạng thì chọn dạng chiếm hơn nửa chu vi. Không quan sát được thì chọn “Không rõ”.',
    options: [
      { code: 'attached', label: 'Phẳng, liền nền', hint: 'Bờ ngang mặt nền vết, không có thành.' },
      { code: 'unattached', label: 'Có thành, nền sâu hơn bờ', hint: 'Thấy thành vết. Đáy thấp hơn bờ.' },
      { code: 'rolled', label: 'Cuộn, dày', hint: 'Mép da cuộn xuống, gờ dày. Sờ mềm đến chắc.' },
      { code: 'fibrotic', label: 'Xơ cứng, sừng hóa', hint: 'Bờ cứng khi sờ, hoặc dày như chai.' },
      {
        code: 'indistinct',
        label: 'Không thấy ranh giới',
        hint: 'Không phân biệt được đường viền vết, ví dụ khi đang lên da.',
      },
    ],
  },
  'size-undermining': {
    description: 'Luồn que thăm vô khuẩn dưới bờ, đi hết mức mà không ép. Que đi được dưới da là có hốc.',
  },
  'size-depth-class': {
    options: [
      { code: 'superficial', label: 'Nông', hint: 'Mất một phần bề dày da: trầy, phồng rộp hoặc hố nông.' },
      { code: 'full', label: 'Qua hết da', hint: 'Mất hết bề dày da. Chưa lộ cân, cơ, gân, xương.' },
      { code: 'deep', label: 'Lộ cân, cơ, gân, xương', hint: 'Nhìn thấy hoặc chạm được một trong các mô này.' },
      { code: 'obscured', label: 'Bị che, không thấy đáy', hint: 'Hoại tử hoặc giả mạc che đáy vết.' },
    ],
  },
  'size-closure': { description: 'Chỉ dùng cho vết mổ. Vết khác thì bỏ qua câu này.' },
  'bed-necrotic-type': {
    name: 'Loại hoại tử, giả mạc',
    description: 'Có nhiều loại thì chọn loại chiếm nhiều nhất.',
    applyAny: [{ criterionId: 'bed-tissue', values: ['slough', 'necrotic'] }],
    options: [
      { code: 'soft_slough', label: 'Mềm, vàng xám', hint: 'Giả mạc vàng, trắng hoặc xám.' },
      { code: 'soft_eschar', label: 'Mảng đen, mềm', hint: 'Mảng đen ẩm, bám chắc vào nền.' },
      { code: 'hard_eschar', label: 'Mảng đen, cứng', hint: 'Mảng đen khô như vảy, bám chắc vào nền và bờ.' },
      { code: 'none', label: 'Không có', noSign: true, inactive: true },
    ],
  },
  'bed-gran-quality': {
    description: 'Có nhiều loại thì chọn loại chiếm hơn nửa mô hạt.',
    options: [
      { code: 'healthy', label: 'Đỏ tươi, hạt đều', hint: 'Đỏ tươi, bóng, bề mặt hạt đều.' },
      { code: 'pale', label: 'Nhạt màu', hint: 'Hồng nhạt, hoặc đỏ xỉn, sẫm.' },
      { code: 'friable', label: 'Dễ chảy máu', hint: 'Chạm nhẹ là chảy máu.' },
      { code: 'hyper', label: 'Quá phát', hint: 'Mô hạt nhô cao, mềm, bóng.' },
    ],
  },
  'exu-amount': {
    description: 'Xem dịch thấm trên băng vừa tháo. Không có băng thì xem nền vết.',
    options: [
      { code: 'none', label: 'Không', noSign: true, hint: 'Nền vết khô.' },
      { code: 'low', label: 'Ít', hint: 'Nền ẩm, hoặc dịch thấm dưới 25% băng.' },
      { code: 'medium', label: 'Vừa', hint: 'Nền đẫm dịch, dịch thấm 25 đến 75% băng.' },
      { code: 'high', label: 'Nhiều', hint: 'Nền ngập dịch, dịch thấm trên 75% băng.' },
    ],
  },
  'exu-type': {
    description: 'Rửa nhẹ vết bằng nước muối sinh lý rồi xem. Có nhiều loại thì chọn loại chiếm nhiều nhất.',
    options: [
      { code: 'serous', label: 'Dịch trong', hint: 'Loãng, trong.' },
      { code: 'serosanguineous', label: 'Lẫn máu', hint: 'Loãng, đỏ nhạt đến hồng.' },
      { code: 'sanguineous', label: 'Máu', hint: 'Loãng, đỏ tươi.' },
      { code: 'seropurulent', label: 'Lẫn mủ', hint: 'Dịch loãng, hơi đục, có ít mủ.' },
      { code: 'purulent', label: 'Mủ', hint: 'Đục, màu nâu nhạt, vàng hoặc xanh. Có thể hôi.' },
    ],
  },
  'peri-skin': {
    description: 'Xem da trong vòng 4 cm quanh bờ vết.',
    options: [
      { code: 'intact', label: 'Da lành', noSign: true },
      { code: 'dry', label: 'Khô, bong vảy' },
      { code: 'callus', label: 'Chai, dày' },
      { code: 'pigment', label: 'Đổi sắc tố', hint: 'Da sậm hoặc nhạt hơn vùng lành.' },
      { code: 'bruise', label: 'Tím, bầm' },
      { code: 'dermatitis', label: 'Viêm, trợt' },
      { code: 'maceration', label: 'Mềm do ẩm', hint: 'Da trắng, nhăn vì ngấm dịch.' },
      { code: 'induration', label: 'Cứng, chắc', hint: 'Da chắc bất thường, không véo lên được.' },
    ],
  },
  'sym-pain': { description: 'Hỏi mức đau hiện tại, lúc nghỉ, trước khi tháo băng. 0 là không đau, 10 là đau nhất.' },
  'sym-infection': {
    description: 'Chỉ ghi nhận dấu hiệu, không phải chẩn đoán. Mủ ghi ở câu tính chất dịch tiết.',
    options: [
      { code: 'none_observed', label: 'Không ghi nhận', noSign: true },
      {
        code: 'erythema_near',
        label: 'Đỏ da ≤ 2 cm',
        hint: 'Đỏ không quá 2 cm tính từ bờ vết.',
        excludes: ['erythema_2cm'],
      },
      {
        code: 'erythema_2cm',
        label: 'Đỏ lan > 2 cm',
        hint: 'Đỏ lan quá 2 cm tính từ bờ vết.',
        excludes: ['erythema_near'],
      },
      { code: 'warmth', label: 'Nóng' },
      { code: 'edema', label: 'Sưng' },
      { code: 'pain_up', label: 'Đau tăng' },
      { code: 'odor', label: 'Mùi hôi' },
      { code: 'exudate_up', label: 'Dịch tăng', hint: 'Dịch nhiều hơn lần trước.' },
      { code: 'friable', label: 'Dễ chảy máu', hint: 'Mô hạt chạm nhẹ là chảy máu.' },
      { code: 'hypergranulation', label: 'Mô hạt quá phát', hint: 'Mô hạt nhô cao, mềm, bóng.' },
      { code: 'delayed', label: 'Chậm liền', hint: 'Liền chậm hơn dự kiến.' },
      { code: 'breakdown', label: 'Vết rộng ra' },
      { code: 'fever', label: 'Sốt' },
      { code: 'erythema', label: 'Đỏ da', inactive: true },
    ],
  },
  'course-progress': { description: 'So với lần khám trước. Bác sĩ kết luận sau khi xem ảnh và số đo.' },
};
/** Nhận theo nội dung: danh mục quản trị viên sửa từ V1.1 không còn nhãn "V1.1". */
export const isV11 = (c: Pick<CriteriaCatalog, 'criteria'>) =>
  c.criteria.some((x) => x.id === 'size-depth-class' && x.options?.some((o) => o.code === 'obscured'));
/** Dựng V1.1 từ một danh mục V1.0. Tên, nhãn và trạng thái ngừng dùng do quản trị viên đặt được giữ. */
export function buildV11Catalog(base: CriteriaCatalog, version: number, now: string): CriteriaCatalog {
  const criteria = base.criteria.map((c): CatalogCriterion => {
    const k = V11[c.id];
    if (!k) return c;
    const origin = V1_CATALOG.criteria.find((x) => x.id === c.id);
    const next: CatalogCriterion = { ...c };
    if (k.name && c.name === origin?.name) next.name = k.name;
    if (k.description && (!c.description || c.description === origin?.description)) next.description = k.description;
    if (k.applyAny) next.applyAny = k.applyAny;
    if (k.options) {
      const old = c.options ?? [];
      next.options = [
        ...k.options.map((o) => {
          const was = old.find((x) => x.code === o.code);
          if (!was) return o;
          const renamed = was.label !== origin?.options?.find((x) => x.code === o.code)?.label;
          return { ...o, ...(renamed ? { label: was.label } : {}), ...(was.inactive ? { inactive: true } : {}) };
        }),
        ...old.filter((x) => !k.options!.some((o) => o.code === x.code)),
      ];
    }
    return next;
  });
  return {
    version,
    label: V11_LABEL,
    publishedAt: now,
    publishedBy: 'he-thong',
    note: 'V1.1: thêm định nghĩa từng lựa chọn và các lựa chọn còn thiếu. Số mục như V1.0.',
    criteria,
  };
}
export const V11_CATALOG: CriteriaCatalog = buildV11Catalog(V1_CATALOG, 4, '2026-12-31T00:00:00.000Z');

// ---- V1.2: mủ nằm trong dấu hiệu nhiễm trùng, hốc có độ sâu và hướng, dài rộng tính từ đường viền ----
/**
 * Ba nhóm dấu hiệu theo IWII 2022 (nhiễm trùng tại chỗ rõ, tại chỗ kín đáo, lan rộng hoặc toàn thân; mốc 2 cm).
 * Độ sâu và hướng của hốc là đề xuất, chờ nhóm chuyên môn duyệt.
 */
const SIGN_SECTIONS: [string, string[]][] = [
  ['Tại chỗ, thấy rõ', ['erythema_near', 'warmth', 'edema', 'purulent', 'pain_up', 'odor', 'breakdown']],
  ['Tại chỗ, kín đáo', ['exudate_up', 'friable', 'hypergranulation', 'delayed']],
  ['Lan rộng hoặc toàn thân', ['erythema_2cm', 'fever']],
];
const COMPARED = ['exudate_up', 'breakdown'];
const V12_NEW: CatalogCriterion[] = [
  {
    id: 'size-undermining-depth',
    group: 'size',
    name: 'Độ sâu hốc',
    description: 'Luồn que thăm vô khuẩn dưới bờ tới hết mức, không ép. Đo từ bờ vết tới đầu que, ở chỗ sâu nhất.',
    kind: 'number',
    unit: 'cm',
    min: 0,
    max: 30,
    required: true,
    allowNA: false,
    active: true,
    tier: 'extra',
    applyAny: [{ criterionId: 'size-undermining', values: ['present'] }],
  },
  {
    id: 'size-undermining-clock',
    group: 'size',
    name: 'Hướng hốc',
    description: 'Hướng của chỗ hốc sâu nhất. Coi vết như mặt đồng hồ, 12 giờ là phía đầu bệnh nhân.',
    kind: 'scale',
    min: 1,
    max: 12,
    required: true,
    allowNA: false,
    active: true,
    tier: 'extra',
    applyAny: [{ criterionId: 'size-undermining', values: ['present'] }],
  },
];
/** Nhận theo nội dung, như isV11. */
export const isV12 = (c: Pick<CriteriaCatalog, 'criteria'>) =>
  c.criteria.some((x) => x.id === 'size-undermining-depth');
/** Dựng V1.2 từ một danh mục V1.1. Tên, nhãn và trạng thái ngừng dùng do quản trị viên đặt được giữ. */
export function buildV12Catalog(base: CriteriaCatalog, version: number, now: string): CriteriaCatalog {
  const criteria = base.criteria.flatMap((c): CatalogCriterion[] => {
    if (c.id === 'size-length' || c.id === 'size-width') return [{ ...c, derived: true }];
    if (c.id === 'size-undermining') return [c, ...V12_NEW];
    if (c.id !== 'sym-infection') return [c];
    const order = SIGN_SECTIONS.flatMap(([, codes]) => codes);
    const rank = (o: CriterionOption) => (o.noSign ? -1 : order.includes(o.code) ? order.indexOf(o.code) : 99);
    const options = (c.options ?? [])
      .map((o): CriterionOption => {
        const section = SIGN_SECTIONS.find(([, codes]) => codes.includes(o.code))?.[0];
        const { inactive, ...rest } = o;
        return {
          ...rest,
          // V1.0 và V1.1 ngừng "Chảy mủ" vì hỏi ở tính chất dịch tiết. V1.2 dùng lại, tự ghi theo câu đó.
          ...(inactive && o.code !== 'purulent' ? { inactive } : {}),
          ...(section ? { section } : {}),
          ...(COMPARED.includes(o.code) ? { needsPrevious: true } : {}),
        };
      })
      .sort((a, b) => rank(a) - rank(b));
    const origin = V11['sym-infection'].description;
    return [
      {
        ...c,
        options,
        ...(c.description === origin
          ? { description: 'Chỉ ghi nhận dấu hiệu, không phải chẩn đoán. Chảy mủ tự ghi theo câu tính chất dịch tiết.' }
          : {}),
      },
    ];
  });
  return {
    version,
    label: TRIAL_LABEL,
    publishedAt: now,
    publishedBy: 'he-thong',
    note: 'V1.2: mủ tính vào dấu hiệu nghi nhiễm trùng, chia ba nhóm dấu hiệu, thêm độ sâu và hướng hốc, dài và rộng tính từ đường viền.',
    criteria,
  };
}
export const TRIAL_CATALOG: CriteriaCatalog = buildV12Catalog(V11_CATALOG, 5, '2027-01-02T00:00:00.000Z');
/** Danh mục đã có bộ phân tầng chưa. */
export const hasTrial = (list: readonly CriteriaCatalog[]) =>
  list.some((c) => [TRIAL_LABEL, V11_LABEL, V1_LABEL].includes(c.label ?? '') || c.criteria.some((x) => x.tier));
/**
 * Đưa V1.2 vào dữ liệu đã có (chạy khi đọc dữ liệu, chỉ tác động một lần). Phiếu và nháp cũ giữ phiên bản lúc tạo; V1.2 nhận số phiên bản
 * kỹ thuật tiếp theo. V1.0 kiểu 25 tiêu chí được đổi tên thành "V1.0 (bản đầu)". Bản đang chuẩn bị cũng được đưa lên V1.2 và cấp số mới,
 * để khi phát hành nó vẫn là bản mới nhất.
 * Danh mục không phân tầng do quản trị viên phát hành sau V1.0 vẫn là danh mục hiện hành.
 */
export function ensureTrialCatalog<D extends CData>(d: D, now: string): D {
  const stored = d.criteriaCatalogs && d.criteriaCatalogs.length ? d.criteriaCatalogs : null;
  if (!stored) return d;
  const cur = stored.filter((c) => !c.prepared).reduce((a, b) => (b.version > a.version ? b : a));
  if (isV12(cur) || (hasTrial(stored) && !cur.criteria.some((c) => c.tier))) return d;
  const top = Math.max(...stored.map((c) => c.version));
  const kept = stored.map((c) => (c.label === V1_LABEL && !isV1(c) ? { ...c, label: `${V1_LABEL} (bản đầu)` } : c));
  const upgrade = (c: CriteriaCatalog, version: number) => {
    const v1 = isV1(c) ? c : buildV1Catalog(c, version, now);
    return buildV12Catalog(isV11(v1) ? v1 : buildV11Catalog(v1, version, now), version, now);
  };
  const next = upgrade(cur, top + 1);
  const prep = kept.filter((c) => c.prepared && isV1(c) && !isV12(c));
  const moved = prep.map((c, i) => {
    const { version, criteria } = upgrade(c, top + 2 + i);
    return { ...c, version, criteria };
  });
  return { ...d, criteriaCatalogs: [...kept.filter((c) => !prep.includes(c)), next, ...moved] };
}
/** Tên phiên bản để hiển thị: "V1.0 (phiên bản kỹ thuật 2)" hoặc "Phiên bản 3". */
export const catalogName = (c: Pick<CriteriaCatalog, 'version' | 'label'>) =>
  c.label ? `${c.label}` : `Phiên bản ${c.version}`;
export const isTiered = (c: CriteriaCatalog) => c.criteria.some((x) => x.tier);
export const tierOf = (c: CatalogCriterion): 'core' | 'extra' => c.tier ?? 'core';
/**
 * Các màn của phiếu đánh giá. Danh mục có phân tầng (V1.0): 3 màn gộp nhóm (ít chuyển màn hơn), mỗi màn hiện tiêu chí cốt lõi,
 * tiêu chí bổ sung nằm trong "Đánh giá bổ sung" thu gọn theo nhóm. Danh mục cũ: 6 màn, mỗi màn một nhóm (giữ nguyên).
 */
export function assessmentPages(c: CriteriaCatalog): { title: string; groups: GroupCode[] }[] {
  if (!isTiered(c)) return CRITERIA_GROUPS.map((g) => ({ title: g.title, groups: [g.code] }));
  if (isV1(c))
    return [
      { title: 'Diện tích và nền', groups: ['size', 'bed'] },
      { title: 'Dịch tiết và da', groups: ['exudate', 'periwound'] },
      { title: 'Triệu chứng', groups: ['symptom', 'course'] },
    ];
  return [
    { title: 'Diện tích và nền vết thương', groups: ['size', 'bed'] },
    { title: 'Dịch tiết và da quanh vết thương', groups: ['exudate', 'periwound'] },
    { title: 'Triệu chứng và diễn biến', groups: ['symptom', 'course'] },
  ];
}
export interface FormScreen {
  title: string;
  groups: GroupCode[];
  /** Tiêu chí này nằm trên màn này không. */
  has: (x: { id: string; group: GroupCode }) => boolean;
}
/**
 * Màn điền phiếu. V1.0 tách 3 màn của assessmentPages thành 5 để mỗi màn vừa một màn hình 390×844, mọi câu vẫn mở (28/12/2026).
 * Phiếu đã lưu vẫn nhóm theo assessmentPages.
 */
export function formScreens(c: CriteriaCatalog): FormScreen[] {
  const screen = (title: string, groups: GroupCode[], only: (id: string) => boolean = () => true): FormScreen => ({
    title,
    groups,
    has: (x) => groups.includes(x.group) && only(x.id),
  });
  if (!isV1(c)) return assessmentPages(c).map((p) => screen(p.title, p.groups));
  // Các câu về mô nằm cùng màn với câu hỏi loại mô.
  const first = ['size-area', 'bed-tissue', 'bed-necrotic-type', 'bed-gran-quality'];
  return [
    screen('Diện tích và nền', ['size', 'bed'], (id) => first.includes(id)),
    screen('Bờ và độ sâu', ['size', 'bed'], (id) => !first.includes(id)),
    screen('Dịch tiết và da', ['exudate', 'periwound']),
    screen('Đau và tiến triển', ['symptom', 'course'], (id) => id !== 'sym-infection'),
    screen('Nhiễm trùng', ['symptom'], (id) => id === 'sym-infection'),
  ];
}
/** Tiêu chí đang dùng của nhóm theo tầng (danh mục cũ: mọi tiêu chí là cốt lõi). */
export const tierCriteria = (c: CriteriaCatalog, group: GroupCode, tier: 'core' | 'extra') =>
  groupCriteria(c, group).filter((x) => tierOf(x) === tier);

// ---- Đọc danh mục ----
type CData = { criteriaCatalogs?: CriteriaCatalog[] };
/** Mọi phiên bản (kể cả bản đang chuẩn bị). Dữ liệu chưa lưu danh mục: phiên bản 1, V1.0 bản đầu (2), V1.0 (3), V1.1 (4) và V1.2 (5). */
export function catalogList(d: CData): CriteriaCatalog[] {
  return d.criteriaCatalogs && d.criteriaCatalogs.length
    ? d.criteriaCatalogs
    : [DEFAULT_CATALOG, FIRST_TRIAL_CATALOG, V1_CATALOG, V11_CATALOG, TRIAL_CATALOG];
}
/** Phiên bản hiện hành cho phiếu mới: lớn nhất trong các phiên bản đã phát hành (bỏ qua bản đang chuẩn bị). */
export function currentCatalog(d: CData): CriteriaCatalog {
  return catalogList(d)
    .filter((c) => !c.prepared)
    .reduce((a, b) => (b.version > a.version ? b : a));
}
/** Phiên bản quản trị viên đang chuẩn bị (nếu có): bản prepared mới nhất. */
export function preparedCatalog(d: CData): CriteriaCatalog | null {
  const list = catalogList(d).filter((c) => c.prepared);
  return list.length ? list.reduce((a, b) => (b.version > a.version ? b : a)) : null;
}
/** Phiên bản đúng của một phiếu đã lưu hoặc nháp. Không có thì null (không thay bằng phiên bản khác để tránh đổi nghĩa). */
export function catalogAt(d: CData, version: number): CriteriaCatalog | null {
  return catalogList(d).find((c) => c.version === version) ?? null;
}
// Không sửa danh mục đã phát hành. Phiếu cũ vẫn đọc được hai số đo lịch sử.
export function onAssessmentForm(c: CatalogCriterion): boolean {
  return c.active && c.link !== 'measure.length' && c.link !== 'measure.width';
}

/** Tiêu chí đang dùng của một nhóm, theo thứ tự danh mục. */
export function groupCriteria(c: CriteriaCatalog, group: GroupCode, includeInactive = false): CatalogCriterion[] {
  return c.criteria.filter((x) => x.group === group && (includeInactive || onAssessmentForm(x)));
}
export const activeOptions = (c: CatalogCriterion) => (c.options ?? []).filter((o) => !o.inactive);

// ---- Quyền ----
/** Chỉ quản trị viên đang hoạt động được cấu hình danh mục. Bác sĩ (kể cả có cờ templateEditor cũ) không được. */
export function canConfigureCatalog(actor: Account | null | undefined): boolean {
  return !!actor && !actor.locked && !actor.pendingApproval && actor.role === 'admin';
}

// ---- Kiểm tra danh mục ----
export function criterionProblems(c: CatalogCriterion, all: CatalogCriterion[]): string[] {
  const out: string[] = [];
  const name = c.name.trim();
  if (!name) out.push('Nhập tên tiêu chí.');
  if (!CRITERIA_GROUPS.some((g) => g.code === c.group)) out.push('Chọn nhóm.');
  if (all.some((x) => x.id !== c.id && x.group === c.group && x.name.trim().toLowerCase() === name.toLowerCase()))
    out.push('Nhóm đã có tiêu chí cùng tên.');
  if (c.kind === 'single' || c.kind === 'multi') {
    const list = c.options ?? [];
    if (list.filter((o) => !o.inactive).length < 2) out.push('Cần ít nhất 2 lựa chọn đang dùng.');
    if (list.some((o) => !o.label.trim())) out.push('Lựa chọn không được để trống.');
    if (new Set(list.map((o) => o.code)).size !== list.length) out.push('Mã lựa chọn bị lặp.');
    if (new Set(list.map((o) => o.label.trim().toLowerCase())).size !== list.length) out.push('Tên lựa chọn bị lặp.');
  }
  if (c.kind === 'scale') {
    if (!Number.isInteger(c.min) || !Number.isInteger(c.max) || (c.min as number) >= (c.max as number))
      out.push('Thang điểm cần số nguyên, nhỏ nhất bé hơn lớn nhất.');
  }
  if ((c.kind === 'number' || c.kind === 'percent') && c.min !== undefined && c.max !== undefined && c.min >= c.max)
    out.push('Giới hạn nhỏ nhất phải bé hơn lớn nhất.');
  if (c.kind === 'linked' && (!c.link || !(c.link in LINK_LABEL)))
    out.push('Tiêu chí liên kết cần nguồn dữ liệu từ ảnh.');
  if (c.kind !== 'linked' && c.link) out.push('Chỉ tiêu chí liên kết mới lấy dữ liệu từ ảnh.');
  if (c.applyIf) {
    const src = all.find((x) => x.id === c.applyIf!.criterionId);
    if (!src || src.kind !== 'single' || src.id === c.id)
      out.push('Điều kiện áp dụng phải dựa trên một tiêu chí chọn một khác.');
    else if (!c.applyIf.values.length || c.applyIf.values.some((v) => !src.options?.some((o) => o.code === v)))
      out.push('Điều kiện áp dụng có giá trị không thuộc danh mục.');
  }
  for (const rule of c.applyAny ?? []) {
    const src = all.find((x) => x.id === rule.criterionId);
    if (
      !src ||
      (src.kind !== 'single' && src.kind !== 'multi') ||
      src.id === c.id ||
      !rule.values.length ||
      rule.values.some((v) => !src.options?.some((o) => o.code === v))
    )
      out.push('Điều kiện hiện câu hỏi có giá trị không thuộc danh mục.');
  }
  if (c.firstVisit && !(c.options ?? []).some((o) => o.code === c.firstVisit))
    out.push('Lựa chọn cho lần đầu không thuộc danh mục.');
  return out;
}
export function catalogProblems(cat: Pick<CriteriaCatalog, 'criteria'>): string[] {
  const out: string[] = [];
  if (new Set(cat.criteria.map((c) => c.id)).size !== cat.criteria.length) out.push('Mã tiêu chí bị lặp.');
  for (const g of CRITERIA_GROUPS)
    if (!cat.criteria.some((c) => c.group === g.code && c.active))
      out.push(`Nhóm "${g.title}" cần ít nhất một tiêu chí đang dùng.`);
  for (const c of cat.criteria) for (const p of criterionProblems(c, cat.criteria)) out.push(`${c.name || c.id}: ${p}`);
  return [...new Set(out)];
}

// ---- Dữ liệu đã dùng ----
/** Mã tiêu chí và mã lựa chọn đã có dữ liệu (phiếu đã lưu hoặc nháp). Dùng để chặn xóa, chặn đổi kiểu dữ liệu. */
export interface UsageData {
  evaluations: { criteria?: { results: { criterionId: string; value: unknown }[] } }[];
  evaluationDrafts?: { criteria?: { entries: Record<string, { value: unknown }> } }[];
}
export function usedCriteria(d: UsageData): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  const add = (id: string, v: unknown) => {
    const s = m.get(id) ?? new Set<string>();
    for (const x of Array.isArray(v) ? v : [v]) if (typeof x === 'string') s.add(x);
    m.set(id, s);
  };
  for (const e of d.evaluations) for (const r of e.criteria?.results ?? []) add(r.criterionId, r.value);
  for (const x of d.evaluationDrafts ?? [])
    for (const [id, en] of Object.entries(x.criteria?.entries ?? {})) add(id, en.value);
  return m;
}

// ---- Thay đổi danh mục (mỗi lần một phiên bản mới) ----
export type CatalogEdit =
  | { type: 'add'; criterion: Omit<CatalogCriterion, 'id' | 'active'> & { id?: string } }
  | { type: 'update'; id: string; patch: Partial<Omit<CatalogCriterion, 'id'>> }
  | { type: 'move'; id: string; dir: -1 | 1 }
  | { type: 'setActive'; id: string; active: boolean }
  | { type: 'delete'; id: string };

const dependsOn = (x: CatalogCriterion, id: string) =>
  x.applyIf?.criterionId === id || !!x.applyAny?.some((r) => r.criterionId === id);
export class CatalogError extends Error {}
const fail = (m: string): never => {
  throw new CatalogError(m);
};

/** Mã mới không trùng mọi phiên bản (mã đã dùng ở phiên bản cũ không cấp lại cho tiêu chí khác nghĩa). */
export function newCriterionId(d: CData, group: GroupCode): string {
  const used = new Set(catalogList(d).flatMap((c) => c.criteria.map((x) => x.id)));
  let n = 1;
  while (used.has(`${group}-tc${n}`)) n++;
  return `${group}-tc${n}`;
}

/** Áp một thay đổi của quản trị viên. Không đổi gì thì trả lại dữ liệu cũ (không tăng phiên bản). */
export function applyCatalogEdit<D extends CData & UsageData>(
  d: D,
  edit: CatalogEdit,
  ctx: { actor: Account | null; now: string; lockedVersions?: number[] },
): { data: D; version: number } {
  if (!canConfigureCatalog(ctx.actor)) fail('Chỉ quản trị viên được cấu hình danh mục tiêu chí đánh giá.');
  // Phiên bản đang được khảo sát không sửa trực tiếp: thay đổi đi vào bản chuẩn bị (chưa áp dụng cho phiếu mới).
  const prep = preparedCatalog(d);
  const cur = prep ?? currentCatalog(d);
  const asPrepared = !!prep || (ctx.lockedVersions ?? []).includes(currentCatalog(d).version);
  const list = cur.criteria.map((c) => ({ ...c }));
  const used = usedCriteria(d);
  const find = (id: string) => list.find((c) => c.id === id) ?? fail('Không tìm thấy tiêu chí.');
  let note = '';
  if (edit.type === 'add') {
    const c = edit.criterion;
    if (c.kind === 'linked' || c.link) fail('Không thể thêm tiêu chí có liên kết kỹ thuật với ảnh.');
    const id =
      c.id && !catalogList(d).some((k) => k.criteria.some((x) => x.id === c.id)) ? c.id : newCriterionId(d, c.group);
    const item: CatalogCriterion = { ...c, id, name: c.name.trim(), active: true } as CatalogCriterion;
    // Danh mục có phân tầng: tiêu chí mới mặc định thuộc nhóm bổ sung (không bắt buộc) trừ khi quản trị viên chọn tầng.
    if (list.some((x) => x.tier) && !item.tier) {
      item.tier = 'extra';
      item.required = false;
    }
    if (item.description !== undefined && !item.description.trim()) delete item.description;
    // Thêm vào cuối nhóm.
    const lastIdx = list.map((x) => x.group).lastIndexOf(item.group);
    list.splice(lastIdx < 0 ? list.length : lastIdx + 1, 0, item);
    note = `Thêm "${item.name}" (${GROUP_TITLE[item.group]})`;
  } else if (edit.type === 'update') {
    const c = find(edit.id);
    const p = edit.patch;
    if (c.link) {
      if (
        (p.kind !== undefined && p.kind !== c.kind) ||
        (p.link !== undefined && p.link !== c.link) ||
        (p.unit !== undefined && p.unit !== c.unit) ||
        (p.group !== undefined && p.group !== c.group)
      ) {
        fail('Tiêu chí liên kết với ảnh bị khóa kiểu dữ liệu, đơn vị, nhóm và nguồn liên kết.');
      }
    }
    if (p.link !== undefined && p.link !== c.link) fail('Không đổi được nguồn liên kết.');
    const u = used.get(c.id);
    if (u && p.kind !== undefined && p.kind !== c.kind)
      fail('Tiêu chí đã có dữ liệu nên không đổi được kiểu dữ liệu. Thêm tiêu chí mới và ngừng tiêu chí này.');
    if (u && p.unit !== undefined && (p.unit ?? null) !== (c.unit ?? null))
      fail('Tiêu chí đã có dữ liệu nên không đổi được đơn vị. Thêm tiêu chí mới và ngừng tiêu chí này.');
    if (p.options) {
      const gone = (c.options ?? []).filter((o) => !p.options!.some((n) => n.code === o.code));
      const goneUsed = gone.filter((o) => u?.has(o.code));
      if (goneUsed.length) fail(`Lựa chọn "${goneUsed[0].label}" đã có dữ liệu: chỉ ngừng sử dụng, không xóa.`);
      // Lựa chọn từng có ở phiên bản cũ cũng giữ (tránh đổi nghĩa mã).
      for (const o of p.options) {
        const before = (c.options ?? []).find((x) => x.code === o.code);
        if (before && u?.has(o.code) && before.label !== o.label && before.noSign !== o.noSign)
          fail(`Lựa chọn "${before.label}" đã có dữ liệu: không đổi nghĩa.`);
      }
    }
    const next: CatalogCriterion = { ...c, ...p, id: c.id };
    if (typeof next.name === 'string') next.name = next.name.trim();
    if (next.description !== undefined && !next.description.trim()) delete next.description;
    if (!next.applyIf) delete next.applyIf;
    if (JSON.stringify(next) === JSON.stringify(c)) return { data: d, version: cur.version };
    list[list.indexOf(c)] = next;
    note = `Sửa "${next.name}"`;
  } else if (edit.type === 'move') {
    const c = find(edit.id);
    const same = list.filter((x) => x.group === c.group);
    const i = same.indexOf(c);
    const j = i + edit.dir;
    if (j < 0 || j >= same.length) return { data: d, version: cur.version };
    const a = list.indexOf(same[i]),
      b = list.indexOf(same[j]);
    [list[a], list[b]] = [list[b], list[a]];
    note = `Đổi thứ tự "${c.name}"`;
  } else if (edit.type === 'setActive') {
    const c = find(edit.id);
    if (c.active === edit.active) return { data: d, version: cur.version };
    if (!edit.active && list.some((x) => x.active && dependsOn(x, c.id)))
      fail('Tiêu chí khác đang dùng tiêu chí này làm điều kiện áp dụng.');
    c.active = edit.active;
    note = `${edit.active ? 'Dùng lại' : 'Ngừng sử dụng'} "${c.name}"`;
  } else {
    const c = find(edit.id);
    if (c.link) fail('Tiêu chí liên kết với ảnh không xóa được.');
    if (
      used.has(c.id) ||
      catalogList(d).some((k) => k.version !== cur.version && k.criteria.some((x) => x.id === c.id))
    ) {
      fail('Tiêu chí đã có dữ liệu hoặc thuộc phiên bản đã phát hành: không xóa vĩnh viễn, chỉ ngừng sử dụng.');
    }
    if (list.some((x) => dependsOn(x, c.id))) fail('Tiêu chí khác đang dùng tiêu chí này làm điều kiện áp dụng.');
    list.splice(list.indexOf(c), 1);
    note = `Xóa "${c.name}" (chưa có dữ liệu)`;
  }
  const problems = catalogProblems({ criteria: list });
  if (problems.length) fail(problems[0]);
  const all = catalogList(d);
  const version = Math.max(...all.map((c) => c.version)) + 1;
  const next: CriteriaCatalog = {
    version,
    publishedAt: ctx.now,
    publishedBy: ctx.actor!.id,
    note,
    criteria: list,
    ...(asPrepared ? { prepared: true } : {}),
  };
  return { data: { ...d, criteriaCatalogs: [...all, next] }, version };
}

/** Phát hành bản chuẩn bị thành phiên bản hiện hành. Không phát hành khi phiên bản hiện hành đang được khảo sát. */
export function applyPublishPrepared<D extends CData>(
  d: D,
  ctx: { actor: Account | null; now: string; lockedVersions?: number[] },
): D {
  if (!canConfigureCatalog(ctx.actor)) fail('Chỉ quản trị viên được cấu hình danh mục tiêu chí đánh giá.');
  const prep = preparedCatalog(d) ?? fail('Không có phiên bản đang chuẩn bị.');
  if ((ctx.lockedVersions ?? []).includes(currentCatalog(d).version))
    fail('Phiên bản hiện hành đang được khảo sát. Đóng đợt khảo sát trước khi phát hành phiên bản mới.');
  return {
    ...d,
    criteriaCatalogs: catalogList(d).map((c) =>
      c.version === prep.version
        ? (({ prepared: _p, ...rest }) => ({ ...rest, publishedAt: ctx.now, publishedBy: ctx.actor!.id }))(c)
        : c,
    ),
  };
}
