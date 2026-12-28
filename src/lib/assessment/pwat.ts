/**
 * Danh mục chấm điểm Revised Photographic Wound Assessment Tool (revPWAT), Version 2.0 Revised, © Houghton 2013.
 * Nguồn: https://estim4wounds.ca/wp-content/uploads/2013-Revised-PWAT-drop-down-menu.pdf
 * Kiểm định: Thompson N, Gordey L, Bowles H, Parslow N, Houghton P. Adv Skin Wound Care. 2013;26(8):360-373. doi:10.1097/01.ASW.0000431329.50869.6f
 *
 * Một nguồn cấu hình duy nhất cho 8 tiêu chí, mỗi tiêu chí điểm nguyên 0 đến 4, tổng 0 đến 32.
 * Không tự tạo ngưỡng, không sửa điểm, không suy điểm từ diện tích AI. Bản dịch tiếng Việt là bản đề xuất, chờ nhóm chuyên môn xác nhận.
 * Câu tiếng Anh ghi theo ý của bảng gốc (đọc qua công cụ trích văn bản); cần đối chiếu nguyên văn trước khi dùng chính thức.
 * Không phụ thuộc React để dùng được ở tầng lưu và kiểm thử đơn vị.
 */

export const PWAT_VERSION = 'revPWAT-2013-v2.0' as const;
export const PWAT_MAX = 32;
export const PWAT_NOTE =
  'Điểm revPWAT hỗ trợ theo dõi; không tự kết luận lành hay đổi phác đồ. Bản dịch tiếng Việt chờ nhóm chuyên môn xác nhận.';

export type PwatScore = 0 | 1 | 2 | 3 | 4;
export const PWAT_FIELDS = [
  'size',
  'depth',
  'necroticTissueType',
  'necroticTissueAmount',
  'granulationTissueType',
  'granulationTissueAmount',
  'edges',
  'periwoundSkinViability',
] as const;
export type PwatField = (typeof PWAT_FIELDS)[number];
/** 7 tiêu chí chọn trực tiếp một mức điểm; tiêu chí 8 tính từ số yếu tố da quanh vết thương. */
export type PwatDirectField = Exclude<PwatField, 'periwoundSkinViability'>;

export interface PwatLevel {
  score: PwatScore;
  vi: string;
  en: string;
}
export interface PwatItem {
  field: PwatField;
  vi: string;
  en: string;
  /** Mô tả ngắn hiển thị dưới tên tiêu chí. */
  hint: string;
  /** Hướng dẫn chấm điểm đầy đủ (mở bằng "Hướng dẫn chấm"). */
  guide: string;
  levels: PwatLevel[];
}

const CLOSED_VI = 'Đã đóng hoặc gần đóng (< 0,3 cm²)';
const CLOSED_EN = 'Closed or nearly closed (<0.3 cm²)';

export const PWAT_ITEMS: PwatItem[] = [
  {
    field: 'size',
    vi: 'Kích thước vết thương',
    en: 'Size',
    hint: 'Theo khoảng diện tích của bảng revPWAT. Bác sĩ chọn mức, ứng dụng không tự chấm từ số đo.',
    guide:
      'Chọn mức theo diện tích vết thương. Bảng gốc ghi các khoảng 0,3 đến 2,0; 2,0 đến 10,0; 10,0 đến 20,0 cm², nên giá trị đúng bằng 2,0 hoặc 10,0 cm² nằm ở hai khoảng; cách chọn tại biên chờ nhóm chuyên môn thống nhất. Số đo AI (vùng phân đoạn) không mặc định tương đương diện tích theo cách đo của PWAT.',
    levels: [
      { score: 0, vi: CLOSED_VI, en: CLOSED_EN },
      { score: 1, vi: '0,3 đến 2,0 cm²', en: '0.3 to 2.0 cm²' },
      { score: 2, vi: '2,0 đến 10,0 cm²', en: '2.0 to 10.0 cm²' },
      { score: 3, vi: '10,0 đến 20,0 cm²', en: '10.0 to 20.0 cm²' },
      { score: 4, vi: 'Trên 20,0 cm²', en: '>20.0 cm²' },
    ],
  },
  {
    field: 'depth',
    vi: 'Độ sâu ước lượng',
    en: 'Depth',
    hint: 'Ước lượng từ quan sát. Không suy độ sâu từ diện tích hay ảnh 2D.',
    guide:
      'Mức 2 dùng khi phần lớn nền vết thương bị giả mạc vàng hoặc vảy đen che nên không xác định được độ sâu. Khác với "Chưa đủ thông tin để chấm" (ví dụ ảnh không đủ để quan sát): lựa chọn đó để trống điểm, không tính tổng.',
    levels: [
      { score: 0, vi: 'Đã lành hoặc gần đóng (< 0,3 cm²)', en: 'Healed or nearly closed (<0.3 cm²)' },
      { score: 1, vi: 'Tổn thương toàn bộ bề dày da', en: 'Full thickness' },
      {
        score: 2,
        vi: 'Không xác định được vì phần lớn nền bị giả mạc vàng hoặc vảy đen che phủ',
        en: 'Unable to judge because majority of wound base is covered by yellow or black eschar',
      },
      {
        score: 3,
        vi: 'Toàn bộ bề dày, lan tới các lớp mô bên dưới',
        en: 'Full thickness involving underlying tissue layers',
      },
      {
        score: 4,
        vi: 'Thấy gân, bao khớp hoặc xương ở nền vết thương',
        en: 'Tendon, joint capsule, bone visible/present in wound base',
      },
    ],
  },
  {
    field: 'necroticTissueType',
    vi: 'Loại mô hoại tử',
    en: 'Necrotic tissue type',
    hint: 'Loại mô hoại tử chiếm ưu thế (> 50%). Độc lập với tỷ lệ mô hoại tử.',
    guide:
      'Chọn theo loại mô hoại tử chiếm phần lớn (> 50%) trong số mô hoại tử quan sát được. Tỷ lệ nền bị che phủ chấm riêng ở tiêu chí 4.',
    levels: [
      {
        score: 0,
        vi: `Không thấy mô hoại tử, hoặc ${CLOSED_VI.toLowerCase()}`,
        en: `No visible necrotic tissue, or ${CLOSED_EN.toLowerCase()}`,
      },
      {
        score: 1,
        vi: 'Phần lớn (> 50%) là giả mạc mỏng màu trắng xám hoặc vàng',
        en: 'Majority (>50%) thin white/grey or yellow slough',
      },
      {
        score: 2,
        vi: 'Phần lớn là giả mạc dày màu trắng vàng hoặc fibrin',
        en: 'Majority thick white/yellow slough or fibrin',
      },
      {
        score: 3,
        vi: 'Phần lớn là mô mất sức sống màu trắng xám hoặc vảy',
        en: 'Majority white/grey devitalized tissue or eschar',
      },
      { score: 4, vi: 'Phần lớn là vảy cứng màu xám đến đen', en: 'Majority hard grey to black eschar' },
    ],
  },
  {
    field: 'necroticTissueAmount',
    vi: 'Tỷ lệ mô hoại tử',
    en: 'Total amount of necrotic tissue',
    hint: 'Tỷ lệ diện tích nền vết thương bị mô hoại tử che phủ.',
    guide:
      'Ước lượng phần trăm nền vết thương bị mô hoại tử che phủ. Mức 0 khi vết thương hở mà không thấy mô hoại tử, hoặc đã đóng/gần đóng.',
    levels: [
      {
        score: 0,
        vi: `Không thấy ở vết thương hở, hoặc ${CLOSED_VI.toLowerCase()}`,
        en: `None visible in open wound, or ${CLOSED_EN.toLowerCase()}`,
      },
      { score: 1, vi: 'Dưới 25% nền vết thương', en: '<25% of wound bed covered' },
      { score: 2, vi: '25% đến 50% nền vết thương', en: '25% to 50% of wound bed covered' },
      { score: 3, vi: 'Trên 50% và dưới 75% nền vết thương', en: '>50% and <75% of wound bed covered' },
      { score: 4, vi: '75% đến 100% nền vết thương', en: '75% to 100% of wound bed covered' },
    ],
  },
  {
    field: 'granulationTissueType',
    vi: 'Chất lượng mô hạt',
    en: 'Granulation tissue type',
    hint: 'Đặc điểm mô hạt chiếm ưu thế. Độc lập với tỷ lệ mô hạt.',
    guide: 'Chọn theo đặc điểm của phần lớn (> 50%) mô hạt. Mức 4 khi nền không có mô hạt (toàn bộ là mô hoại tử).',
    levels: [
      { score: 0, vi: CLOSED_VI, en: CLOSED_EN },
      {
        score: 1,
        vi: 'Phần lớn (> 50%) đỏ tươi, đều, trông khỏe mạnh',
        en: 'Majority (>50%) healthy-looking, even bright red',
      },
      {
        score: 2,
        vi: 'Phần lớn không khỏe: nhợt, xỉn, sẫm màu hoặc tăng sinh quá mức',
        en: 'Majority unhealthy (pale, dull, dusky, hypergranulation)',
      },
      {
        score: 3,
        vi: 'Phần lớn tổn thương, dễ chảy máu (bở), đang thoái hóa',
        en: 'Majority damaged, friable, degrading',
      },
      {
        score: 4,
        vi: 'Không có mô hạt ở nền vết thương (toàn bộ là mô hoại tử)',
        en: 'No granulation tissue present in wound base (all necrotic)',
      },
    ],
  },
  {
    field: 'granulationTissueAmount',
    vi: 'Tỷ lệ mô hạt',
    en: 'Total amount of granulation tissue',
    hint: 'Tỷ lệ nền vết thương có mô hạt. Tỷ lệ thấp cho điểm cao hơn.',
    guide: 'Thang đảo chiều: mô hạt phủ càng ít thì điểm càng cao (dưới 25% là 4 điểm).',
    levels: [
      { score: 0, vi: CLOSED_VI, en: CLOSED_EN },
      { score: 1, vi: '75% đến 100% nền vết thương', en: '75% to 100% of wound bed covered' },
      { score: 2, vi: 'Trên 50% và dưới 75% nền vết thương', en: '>50% and <75% of wound bed covered' },
      { score: 3, vi: '25% đến 50% nền vết thương', en: '25% to 50% of wound bed covered' },
      { score: 4, vi: 'Dưới 25% nền vết thương', en: '<25% of wound bed covered' },
    ],
  },
  {
    field: 'edges',
    vi: 'Bờ vết thương',
    en: 'Edges',
    hint: 'Mô tiếp giáp và trong vòng 0,5 cm từ bờ vết thương.',
    guide:
      'Đánh giá mô sát bờ và trong vòng 0,5 cm từ bờ. Mức 0 cũng dùng khi bờ mờ, lan tỏa, không thấy rõ do đã biểu mô hóa. Mức 4 không tính chai (callus).',
    levels: [
      {
        score: 0,
        vi: `${CLOSED_VI}, hoặc bờ mờ, không thấy rõ do đã biểu mô hóa`,
        en: `${CLOSED_EN}, or edges indistinct, diffuse, not clearly visible due to re-epithelialization`,
      },
      {
        score: 1,
        vi: 'Phần lớn (> 50%) dính liền, có viền biểu mô đang tiến vào',
        en: 'Majority (>50%) attached with advancing epithelial border',
      },
      {
        score: 2,
        vi: 'Phần lớn dính liền, ngang mặt nền, không tiến vào',
        en: 'Majority attached, even with wound base (not advancing)',
      },
      { score: 3, vi: 'Phần lớn không dính và/hoặc có hốc dưới bờ', en: 'Majority unattached and/or undermined' },
      {
        score: 4,
        vi: 'Phần lớn cuộn mép, dày lên hoặc xơ hóa (không tính chai)',
        en: 'Majority rolled, thickened or fibrotic (excluding callus)',
      },
    ],
  },
  {
    field: 'periwoundSkinViability',
    vi: 'Tình trạng da quanh vết thương',
    en: 'Periulcer skin viability',
    hint: 'Da thấy trong ảnh hoặc trong vòng 10 cm từ bờ. Chọn mọi yếu tố bất thường; điểm tính theo số yếu tố.',
    guide:
      'Đếm số yếu tố bất thường: không có là 0; 1 yếu tố là 1; 2 đến 3 là 2; 4 đến 5 là 3; từ 6 trở lên là 4. "Không có bất thường" loại trừ mọi yếu tố khác. "Chưa đủ thông tin để chấm" để trống điểm, khác với đã đánh giá và không có bất thường.',
    levels: [
      { score: 0, vi: 'Không có yếu tố bất thường', en: 'None' },
      { score: 1, vi: '1 yếu tố', en: 'One only' },
      { score: 2, vi: '2 đến 3 yếu tố', en: 'Two or three' },
      { score: 3, vi: '4 đến 5 yếu tố', en: 'Four or five' },
      { score: 4, vi: 'Từ 6 yếu tố trở lên', en: 'Six or more' },
    ],
  },
];

export const pwatItem = (f: PwatField) => PWAT_ITEMS.find((i) => i.field === f)!;
export const pwatLevel = (f: PwatField, s: PwatScore | null | undefined) =>
  s === null || s === undefined ? undefined : pwatItem(f).levels.find((l) => l.score === s);

/** 10 yếu tố bất thường của da quanh vết thương theo bảng 2013, thêm "Khác" (chỉ mã, không nhập chữ: chờ xác nhận cách ghi). */
export const SKIN_FACTORS = [
  { code: 'callus', label: 'Chai', en: 'Callus' },
  { code: 'dermatitis', label: 'Viêm da', en: 'Dermatitis' },
  { code: 'maceration', label: 'Ẩm mủn (maceration)', en: 'Maceration' },
  { code: 'desiccation_cracking', label: 'Khô hoặc nứt nẻ', en: 'Desiccation or cracking' },
  { code: 'erythema', label: 'Đỏ tươi hoặc ban đỏ', en: 'Bright red or erythemic' },
  { code: 'purple_bruised', label: 'Tím hoặc bầm', en: 'Purple or bruised' },
  { code: 'edema', label: 'Phù nề', en: 'Edema' },
  { code: 'excoriation', label: 'Trầy da', en: 'Excoriation' },
  {
    code: 'dressing_tape_damage',
    label: 'Rách hoặc kích ứng da do băng gạc, băng dính',
    en: 'Skin tearing/irritation r/t wound dressing or tape',
  },
  { code: 'pigmentation', label: 'Giảm hoặc tăng sắc tố', en: 'Hypo/hyper pigmentation' },
  { code: 'other', label: 'Yếu tố khác', en: 'Other' },
] as const;
export type SkinFactorCode = (typeof SKIN_FACTORS)[number]['code'];
/** Lựa chọn loại trừ của tiêu chí 8: đã đánh giá, không có bất thường; hoặc chưa đủ thông tin để chấm. */
export const SKIN_NONE = 'none' as const;
export const SKIN_NOT_ASSESSED = 'not_assessed' as const;
export type SkinChoice = SkinFactorCode | typeof SKIN_NONE | typeof SKIN_NOT_ASSESSED;
export const SKIN_EXCLUSIVE: readonly SkinChoice[] = [SKIN_NONE, SKIN_NOT_ASSESSED];

/** Điểm da quanh vết thương từ số yếu tố bất thường: 0, 1, 2-3, 4-5, 6+ → 0..4. */
export function skinScore(count: number): PwatScore {
  if (!Number.isInteger(count) || count < 0)
    throw new Error('Số yếu tố da quanh vết thương phải là số nguyên không âm.');
  return count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4;
}

/** Nhãn của lựa chọn "chưa đủ thông tin": lưu null, không thành 0, không tính tổng. */
export const PWAT_NA_LABEL = 'Chưa đủ thông tin để chấm';

export interface PwatAssessment {
  version: typeof PWAT_VERSION;
  /** null: bác sĩ ghi nhận chưa đủ thông tin để chấm tiêu chí đó (khác điểm 0). */
  scores: Record<PwatField, PwatScore | null>;
  /** Tổng 8 điểm thành phần; null khi còn tiêu chí null. Luôn tính lại ở tầng lưu, không nhập tay. */
  totalScore: number | null;
  /** Yếu tố da quanh vết thương đã chọn (rỗng khi không có bất thường hoặc chưa đủ thông tin). */
  selectedSkinFactors: SkinFactorCode[];
  status: 'incomplete' | 'complete';
  /** Điểm do bác sĩ chấm và xác nhận. Kết quả AI (nếu có sau này) lưu riêng ở PwatAiPrediction, không ghi đè. */
  source: 'doctor';
}

/**
 * Chỗ nhận kết quả dự đoán PWAT của mô-đun AI trong tương lai. Hiện mô-đun chưa cung cấp nên không có bản ghi nào; không tạo điểm giả.
 * Điểm AI có thể là số thực; không làm tròn thành điểm bác sĩ, không tự xác nhận.
 */
export interface PwatAiPrediction {
  version: typeof PWAT_VERSION;
  model: string;
  at: string;
  scores: Partial<Record<PwatField, number | null>>;
  totalScore: number | null;
}

export const isPwatScore = (v: unknown): v is PwatScore =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 4;

/** Tổng điểm; null nếu thiếu hoặc có tiêu chí chưa chấm. Điểm 0 là giá trị hợp lệ. */
export function pwatTotal(scores: Partial<Record<PwatField, PwatScore | null | undefined>>): number | null {
  let sum = 0;
  for (const f of PWAT_FIELDS) {
    const v = scores[f];
    if (!isPwatScore(v)) return null;
    sum += v;
  }
  return sum;
}
export function pwatScoredCount(scores: Partial<Record<PwatField, PwatScore | null | undefined>>): number {
  return PWAT_FIELDS.filter((f) => isPwatScore(scores[f])).length;
}

/** Kiểm một bản ghi PWAT đã lưu (tầng lưu gọi lại, không tin giao diện). Trả về danh sách lỗi; rỗng là hợp lệ. */
export function pwatProblems(p: PwatAssessment | undefined): string[] {
  if (!p) return ['Thiếu kết quả revPWAT.'];
  const out: string[] = [];
  if (p.version !== PWAT_VERSION) out.push('Phiên bản revPWAT không đúng.');
  if (p.source !== 'doctor') out.push('Điểm revPWAT lưu ở đây phải do bác sĩ chấm.');
  for (const f of PWAT_FIELDS) {
    const v = p.scores?.[f];
    if (v !== null && !isPwatScore(v)) out.push(`${pwatItem(f).vi}: điểm phải là số nguyên 0 đến 4 hoặc để trống.`);
  }
  const factors = p.selectedSkinFactors ?? [];
  if (factors.some((c) => !SKIN_FACTORS.some((x) => x.code === c)))
    out.push('Yếu tố da quanh vết thương không thuộc danh mục.');
  if (new Set(factors).size !== factors.length) out.push('Yếu tố da quanh vết thương bị lặp.');
  const skin = p.scores?.periwoundSkinViability;
  if (skin === null ? factors.length > 0 : isPwatScore(skin) && skin !== skinScore(factors.length))
    out.push('Điểm da quanh vết thương không khớp số yếu tố đã chọn.');
  const total = p.scores ? pwatTotal(p.scores) : null;
  if (p.totalScore !== total) out.push('Tổng điểm revPWAT không khớp tổng 8 tiêu chí.');
  if (p.status !== (total === null ? 'incomplete' : 'complete'))
    out.push('Trạng thái revPWAT không khớp số tiêu chí đã chấm.');
  return out;
}

/** Dựng bản ghi từ điểm đã chọn (null là chưa đủ thông tin) và yếu tố da; tổng và trạng thái luôn tính lại. */
export function buildPwat(scores: Record<PwatDirectField, PwatScore | null>, skin: SkinChoice[]): PwatAssessment {
  const notAssessed = skin.includes(SKIN_NOT_ASSESSED);
  const factors = skin.filter((c): c is SkinFactorCode => c !== SKIN_NONE && c !== SKIN_NOT_ASSESSED);
  const all = { ...scores, periwoundSkinViability: notAssessed ? null : skinScore(factors.length) } as Record<
    PwatField,
    PwatScore | null
  >;
  const total = pwatTotal(all);
  return {
    version: PWAT_VERSION,
    scores: all,
    totalScore: total,
    selectedSkinFactors: notAssessed ? [] : factors,
    status: total === null ? 'incomplete' : 'complete',
    source: 'doctor',
  };
}

/** Câu tổng điểm: "12/32" hoặc "Chưa đủ dữ liệu · 7/8 tiêu chí". */
export function pwatTotalText(p: PwatAssessment): string {
  return p.totalScore !== null
    ? `${p.totalScore}/${PWAT_MAX}`
    : `Chưa đủ dữ liệu · ${pwatScoredCount(p.scores)}/8 tiêu chí`;
}
export function skinFactorsText(codes: readonly string[]): string {
  return codes.map((c) => SKIN_FACTORS.find((x) => x.code === c)?.label ?? c).join(', ');
}

/** Một điểm của biểu đồ diễn biến PWAT. */
export interface PwatPoint {
  id: string;
  date: string;
  total: number;
}
type EvalLike = {
  id: string;
  date: string;
  evaluatedAt?: string | null;
  labels?: { pwat?: PwatAssessment };
  custom?: unknown;
};

/**
 * Điểm biểu đồ PWAT: chỉ bản ghi revPWAT cùng phiên bản và đủ 8 tiêu chí (tổng không null); mỗi ngày một điểm (lần lưu sau cùng).
 * Bản ghi thiếu tiêu chí và bản ghi danh mục cũ không tạo điểm, không tính là 0. Trả thêm số bản ghi bị loại để ghi chú.
 */
export function pwatSeries(evals: readonly EvalLike[]): { points: PwatPoint[]; incomplete: number; legacy: number } {
  const byDay = new Map<string, { e: EvalLike; at: string }>();
  let incomplete = 0,
    legacy = 0;
  for (const e of evals) {
    // Đánh giá theo mẫu của khoa là thang khác, không tạo điểm PWAT và không tính là danh mục cũ.
    if (e.custom) continue;
    const p = e.labels?.pwat;
    if (!p || p.version !== PWAT_VERSION) {
      legacy++;
      continue;
    }
    if (p.totalScore === null || pwatTotal(p.scores) !== p.totalScore) {
      incomplete++;
      continue;
    }
    const at = e.evaluatedAt ?? e.date;
    const cur = byDay.get(e.date);
    if (!cur || at >= cur.at) byDay.set(e.date, { e, at });
  }
  const points = [...byDay.values()]
    .map(({ e }) => ({ id: e.id, date: e.date, total: e.labels!.pwat!.totalScore! }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { points, incomplete, legacy };
}

/** Chênh lệch có dấu, ví dụ "+3", "−2", "0". Chỉ là phép trừ, không kết luận. */
export const signedDelta = (d: number) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0');
