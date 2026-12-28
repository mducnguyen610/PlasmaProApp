/**
 * Chọn vị trí trước khi chụp: danh mục hiển thị cho màn "Vị trí vết thương" hai bước
 * (Bước 1 chọn vùng cơ thể, Bước 2 chọn vị trí cụ thể và bên). Hàm thuần, chạy được bằng node.
 *
 * ĐÂY LÀ DANH MỤC MINH HỌA ĐỂ TRAO ĐỔI, CHƯA ĐƯỢC BÁC SĨ HAY BỆNH VIỆN PHÊ DUYỆT. Sửa, thêm vị trí ở một chỗ duy nhất là BODY_AREAS;
 * màn hình không giữ danh sách riêng.
 * - Mã lưu trữ vẫn là LocationCode (vùng, vị trí, bên) của clinicalCatalog.ts: dữ liệu cũ (kể cả vị trí chọn từ sơ đồ cơ thể trước đây)
 *   đọc, hiển thị và sửa được, không chuyển đổi.
 * - Mỗi vị trí cụ thể thuộc đúng MỘT nhóm hiển thị, nên Chi trên không lặp vị trí của Bàn tay, Chi dưới không lặp vị trí của Bàn chân.
 * - Quy tắc bên theo vị trí: 'lr' Trái/Phải; 'lrm' thêm Đường giữa; 'midline' vị trí nằm trên đường giữa, không hỏi bên;
 *   'any' (vị trí nhập tay) Trái, Phải, Đường giữa hoặc Không phân bên. Không chọn sẵn bên nào.
 * - "Khác" trong mỗi nhóm: nhập tên vị trí (lưu vào mô tả; mã "Vị trí khác" của vùng tương ứng, ví dụ lower_limb_other; nhóm Khác dùng other_site).
 */
import {
  BODY_REGIONS,
  DIGITS,
  regionOf,
  SURFACES,
  type DigitCode,
  type LocationCode,
  type RegionCode,
  type SideCode,
  type SiteCode,
  type SurfaceCode,
} from '../assessment/clinicalCatalog.ts';

export type SideRule = 'lr' | 'lrm' | 'midline' | 'any';
export interface AreaSite {
  site: SiteCode;
  /** Nhãn nút trong nhóm, khi khác nhãn lưu trữ (ví dụ "Bờ trong" thay "Bờ trong bàn chân"). */ label?: string;
  sides: SideRule;
}
export interface BodyArea {
  code: string;
  label: string;
  region: RegionCode;
  sites: readonly AreaSite[];
}

export const OTHER_TEXT_MAX = 60;

/** Thứ tự là thứ tự lưới 2 cột ở Bước 1; "Khác" luôn cuối, chiếm cả hàng. */
export const BODY_AREAS: readonly BodyArea[] = [
  {
    code: 'dau_co',
    label: 'Đầu và cổ',
    region: 'head_neck',
    sites: [
      { site: 'head', sides: 'lrm' },
      { site: 'face', sides: 'lrm' },
      { site: 'neck', sides: 'lrm' },
      { site: 'occiput', sides: 'lrm' },
      { site: 'head_neck_other', label: 'Khác', sides: 'any' },
    ],
  },
  {
    code: 'nguc_bung',
    label: 'Ngực và bụng',
    region: 'trunk',
    sites: [
      { site: 'chest', sides: 'lrm' },
      { site: 'abdomen', sides: 'lrm' },
      { site: 'groin', sides: 'lr' },
      { site: 'trunk_other', label: 'Khác', sides: 'any' },
    ],
  },
  {
    code: 'lung',
    label: 'Lưng',
    region: 'trunk',
    sites: [
      { site: 'back', sides: 'lrm' },
      { site: 'scapula', sides: 'lr' },
      { site: 'lumbar', sides: 'lrm' },
      { site: 'trunk_other', label: 'Khác', sides: 'any' },
    ],
  },
  {
    code: 'mong_cung_cut',
    label: 'Mông và vùng cùng cụt',
    region: 'trunk',
    sites: [
      { site: 'buttock', sides: 'lr' },
      { site: 'sacrococcygeal', sides: 'midline' },
      { site: 'ischial', sides: 'lr' },
      { site: 'perineum', sides: 'lrm' },
      { site: 'trunk_other', label: 'Khác', sides: 'any' },
    ],
  },
  {
    code: 'chi_tren',
    label: 'Chi trên',
    region: 'upper_limb',
    sites: [
      { site: 'shoulder', sides: 'lr' },
      { site: 'upper_arm', sides: 'lr' },
      { site: 'elbow', sides: 'lr' },
      { site: 'forearm', sides: 'lr' },
      { site: 'wrist', sides: 'lr' },
      { site: 'axilla', sides: 'lr' },
      { site: 'upper_stump', sides: 'lr' },
      { site: 'upper_limb_other', label: 'Khác', sides: 'any' },
    ],
  },
  {
    code: 'chi_duoi',
    label: 'Chi dưới',
    region: 'lower_limb',
    sites: [
      { site: 'trochanter', sides: 'lr' },
      { site: 'thigh', sides: 'lr' },
      { site: 'knee', sides: 'lr' },
      { site: 'popliteal', sides: 'lr' },
      { site: 'lower_leg', sides: 'lr' },
      { site: 'ankle', sides: 'lr' },
      { site: 'lower_stump', sides: 'lr' },
      { site: 'lower_limb_other', label: 'Khác', sides: 'any' },
    ],
  },
  {
    code: 'ban_tay',
    label: 'Bàn tay',
    region: 'upper_limb',
    sites: [
      { site: 'hand_dorsum', sides: 'lr' },
      { site: 'palm', sides: 'lr' },
      { site: 'finger', sides: 'lr' },
      { site: 'finger_web', sides: 'lr' },
      { site: 'hand', label: 'Cả bàn tay', sides: 'lr' },
      { site: 'upper_limb_other', label: 'Khác', sides: 'any' },
    ],
  },
  {
    code: 'ban_chan',
    label: 'Bàn chân',
    region: 'lower_limb',
    sites: [
      { site: 'heel', sides: 'lr' },
      { site: 'foot_dorsum', sides: 'lr' },
      { site: 'sole', sides: 'lr' },
      { site: 'toe', sides: 'lr' },
      { site: 'foot_medial', label: 'Bờ trong', sides: 'lr' },
      { site: 'foot_lateral', label: 'Bờ ngoài', sides: 'lr' },
      { site: 'toe_web', sides: 'lr' },
      { site: 'foot', label: 'Cả bàn chân', sides: 'lr' },
      { site: 'lower_limb_other', label: 'Khác', sides: 'any' },
    ],
  },
  {
    code: 'khac',
    label: 'Khác',
    region: 'other',
    sites: [
      { site: 'other_site', label: 'Nhập vị trí', sides: 'any' },
      { site: 'unknown_site', sides: 'any' },
    ],
  },
];

export const SIDE_CHOICES: Record<SideRule, readonly SideCode[]> = {
  lr: ['left', 'right'],
  lrm: ['left', 'right', 'midline'],
  midline: [],
  any: ['left', 'right', 'midline', 'not_applicable'],
};
export const SIDE_BUTTON: Record<SideCode, string> = {
  left: 'Trái',
  right: 'Phải',
  midline: 'Đường giữa',
  not_applicable: 'Không phân bên',
};

/** Vị trí phải ghi thêm mặt. Đầu gối không có "Sau": mặt sau gối là "Khoeo". */
const ALL_SURFACES: readonly SurfaceCode[] = ['front', 'back', 'medial', 'lateral'];
export const SURFACE_SITES: Partial<Record<SiteCode, readonly SurfaceCode[]>> = {
  shoulder: ALL_SURFACES,
  upper_arm: ALL_SURFACES,
  elbow: ALL_SURFACES,
  forearm: ALL_SURFACES,
  wrist: ALL_SURFACES,
  thigh: ALL_SURFACES,
  knee: ['front', 'medial', 'lateral'],
  lower_leg: ALL_SURFACES,
  ankle: ALL_SURFACES,
};
/** Vị trí phải ghi số ngón. */
export const hasDigit = (site: string | undefined) => site === 'toe' || site === 'finger';
const surfaceName = (c: SurfaceCode) => `mặt ${SURFACES.find((s) => s.code === c)!.label.toLowerCase()}`;
/** "Ngón chân cái", "Ngón tay 3". */
const digitName = (base: string, digit: DigitCode | undefined) =>
  digit ? `${base} ${digit === '1' ? 'cái' : digit}` : base;

/** Lối tắt của mục "Chọn nhanh". Danh sách đề xuất, chưa được bác sĩ duyệt. */
export const QUICK_SITES: readonly { label: string; draft: SiteDraft }[] = [
  { label: 'Cùng cụt', draft: { area: 'mong_cung_cut', site: 'sacrococcygeal' } },
  { label: 'Gót chân', draft: { area: 'ban_chan', site: 'heel' } },
  { label: 'Mấu chuyển', draft: { area: 'chi_duoi', site: 'trochanter' } },
  { label: 'Ngón chân', draft: { area: 'ban_chan', site: 'toe' } },
  { label: 'Mổ giữa bụng', draft: { area: 'nguc_bung', site: 'abdomen', side: 'midline' } },
  { label: 'Mổ xương ức', draft: { area: 'nguc_bung', site: 'chest', side: 'midline' } },
];

export function areaByCode(code: string | undefined): BodyArea | undefined {
  return BODY_AREAS.find((a) => a.code === code);
}

/** Tên lưu trữ của vị trí (theo clinicalCatalog). */
export function siteLabel(region: RegionCode, site: SiteCode): string {
  return regionOf(region)?.sites.find((s) => s.code === site)?.label ?? site;
}
/** Nhãn nút của vị trí trong một nhóm. */
export function siteButtonLabel(area: BodyArea, s: AreaSite): string {
  return s.label ?? siteLabel(area.region, s.site);
}

/** Nhóm hiển thị của một vị trí đã lưu: theo area đã lưu, không có thì nhóm đầu tiên chứa (vùng, vị trí). */
export function areaOf(loc: Partial<LocationCode> | undefined): BodyArea | undefined {
  if (!loc?.region || !loc.site) return undefined;
  const saved = areaByCode(loc.area);
  if (saved && saved.region === loc.region && saved.sites.some((s) => s.site === loc.site)) return saved;
  return BODY_AREAS.find((a) => a.region === loc.region && a.sites.some((s) => s.site === loc.site));
}
export function sideRuleOf(area: BodyArea | undefined, site: SiteCode | undefined): SideRule | null {
  return area?.sites.find((s) => s.site === site)?.sides ?? null;
}

/** Lựa chọn đang làm ở Bước 2. other: tên vị trí nhập tay khi chọn "Khác". */
export interface SiteDraft {
  area?: string;
  site?: SiteCode;
  side?: SideCode;
  surface?: SurfaceCode;
  digit?: DigitCode;
  other?: string;
}

const clean = (s: string | undefined) => (s ?? '').trim().replace(/\s+/g, ' ');
const capFirst = (s: string) => (s ? s.charAt(0).toLocaleUpperCase('vi') + s.slice(1) : s);
/** Vị trí nhập tay: 'other_site' (nhóm Khác) và mã 'Vị trí khác' của từng vùng (head_neck_other...). */
export const isOtherSite = (site: string | undefined) => site === 'other_site' || !!site?.endsWith('_other');
const needsText = isOtherSite;

/** Lỗi của lựa chọn ở Bước 2 (null là hợp lệ, cho phép Xác nhận). */
export function siteDraftProblem(d: SiteDraft): string | null {
  const area = areaByCode(d.area);
  if (!area) return 'Chọn vùng cơ thể.';
  const rule = sideRuleOf(area, d.site);
  if (!d.site || !rule) return 'Chọn vị trí cụ thể.';
  if (needsText(d.site)) {
    const t = clean(d.other);
    if (!t) return 'Nhập tên vị trí.';
    if (t.length > OTHER_TEXT_MAX) return `Tên vị trí tối đa ${OTHER_TEXT_MAX} ký tự.`;
  }
  if (rule !== 'midline' && (!d.side || !SIDE_CHOICES[rule].includes(d.side))) return 'Chọn bên cơ thể.';
  if (hasDigit(d.site) && !d.digit) return 'Chọn ngón số mấy.';
  const surfaces = SURFACE_SITES[d.site];
  if (surfaces && !(d.surface && surfaces.includes(d.surface))) return 'Chọn mặt.';
  return null;
}

/** Lựa chọn hợp lệ thành mã vị trí lưu trữ và mô tả (tên nhập tay khi chọn "Khác"). */
export function draftToLocation(d: SiteDraft): { loc: LocationCode; detail: string } | null {
  if (siteDraftProblem(d)) return null;
  const area = areaByCode(d.area)!;
  const rule = sideRuleOf(area, d.site)!;
  return {
    loc: {
      region: area.region,
      site: d.site!,
      side: rule === 'midline' ? 'midline' : d.side!,
      area: area.code,
      ...(SURFACE_SITES[d.site!] ? { surface: d.surface } : {}),
      ...(hasDigit(d.site) ? { digit: d.digit } : {}),
    },
    detail: needsText(d.site) ? clean(d.other) : '',
  };
}

/** Lựa chọn của vị trí đã lưu (mở lại để sửa). Tên nhập tay lấy từ câu vị trí đã lưu. */
export function locationToDraft(loc: LocationCode | undefined, detail = ''): SiteDraft {
  const area = areaOf(loc);
  if (!loc || !area) return {};
  return {
    area: area.code,
    site: loc.site,
    side: sideRuleOf(area, loc.site) === 'midline' ? undefined : loc.side,
    ...(loc.surface ? { surface: loc.surface } : {}),
    ...(loc.digit ? { digit: loc.digit } : {}),
    other: needsText(loc.site) ? detail : '',
  };
}

/**
 * Tên vị trí bằng tiếng Việt tự nhiên: "Gót chân trái", "Vùng cùng cụt", "Ngón chân cái phải", "Đùi trái (mặt trước)".
 * Vị trí "Khác" dùng tên bác sĩ nhập. Bên "Không áp dụng" và vị trí nằm trên đường giữa không ghi bên.
 */
export function naturalLocation(
  loc: Pick<LocationCode, 'region' | 'site' | 'side' | 'surface' | 'digit'> & { area?: string },
  other = '',
): string {
  const base =
    needsText(loc.site) && clean(other)
      ? capFirst(clean(other))
      : digitName(siteLabel(loc.region, loc.site), loc.digit);
  const rule = sideRuleOf(areaOf(loc as LocationCode), loc.site);
  const side =
    rule === 'midline'
      ? ''
      : loc.side === 'left'
        ? ' trái'
        : loc.side === 'right'
          ? ' phải'
          : loc.side === 'midline'
            ? ' (đường giữa)'
            : '';
  return base + side + (loc.surface ? ` (${surfaceName(loc.surface)})` : '');
}

/** Tên tổng hợp đang chọn ở Bước 2 (chưa đủ thì null). */
export function draftSummary(d: SiteDraft): string | null {
  const r = draftToLocation(d);
  return r ? naturalLocation(r.loc, r.detail) : null;
}

/** Kiểm tính nhất quán của danh mục (dùng trong kiểm thử): mỗi (vùng, vị trí) thuộc đúng một nhóm, trừ "Vị trí khác". */
export function catalogProblems(): string[] {
  const out: string[] = [];
  const seen = new Map<string, string>();
  for (const a of BODY_AREAS) {
    const r = BODY_REGIONS.find((x) => x.code === a.region);
    if (!r) {
      out.push(`${a.code}: vùng ${a.region} không có trong danh mục`);
      continue;
    }
    for (const s of a.sites) {
      if (!r.sites.some((x) => x.code === s.site)) out.push(`${a.code}: ${s.site} không thuộc ${a.region}`);
      if (isOtherSite(s.site)) continue;
      const k = `${a.region}/${s.site}`;
      if (seen.has(k)) out.push(`${k} lặp ở ${seen.get(k)} và ${a.code}`);
      seen.set(k, a.code);
    }
  }
  return out;
}

// ---- Thời điểm khởi phát (không bắt buộc) khi khai báo vết thương mới ----
/**
 * Nhận "dd/mm/yyyy" hoặc "mm/yyyy" (bác sĩ thường chỉ biết tháng). Trống là "Chưa rõ" (không ghi, không đoán).
 * Trả giá trị lưu yyyy-mm-dd hoặc yyyy-mm; không nhận ngày sau hôm nay.
 */
export function parseOnset(text: string, today: string): { value: string | null; error: string | null } {
  const s = text.trim();
  if (!s) return { value: null, error: null };
  const m = /^(?:(\d{1,2})\/)?(\d{1,2})\/(\d{4})$/.exec(s);
  if (!m) return { value: null, error: 'Nhập theo dạng ngày/tháng/năm hoặc tháng/năm, ví dụ 03/12/2026 hoặc 12/2026.' };
  const [, dd, mm, yyyy] = m;
  const mo = Number(mm),
    y = Number(yyyy);
  if (mo < 1 || mo > 12 || y < 1900) return { value: null, error: 'Tháng hoặc năm không hợp lệ.' };
  const ym = `${yyyy}-${String(mo).padStart(2, '0')}`;
  if (dd === undefined)
    return ym > today.slice(0, 7)
      ? { value: null, error: 'Thời điểm khởi phát không được sau hôm nay.' }
      : { value: ym, error: null };
  const day = Number(dd);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  if (day < 1 || day > last) return { value: null, error: 'Ngày không hợp lệ.' };
  const v = `${ym}-${String(day).padStart(2, '0')}`;
  return v > today ? { value: null, error: 'Thời điểm khởi phát không được sau hôm nay.' } : { value: v, error: null };
}
/** "03/12/2026", "Tháng 12/2026" hoặc "Chưa rõ". */
export function onsetText(v: string | undefined | null): string {
  if (!v) return 'Chưa rõ';
  return v.length === 7
    ? `Tháng ${v.slice(5, 7)}/${v.slice(0, 4)}`
    : `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
}

export const searchText = (s: string) =>
  clean(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Từ bác sĩ hay gõ cho từng vị trí. Chỉ dùng để tìm, không bao giờ được lưu. */
const siteAliases: Partial<Record<SiteCode, string>> = {
  occiput: 'gáy sau đầu vùng chẩm',
  groin: 'háng hông nếp bẹn',
  perineum: 'đáy chậu hậu môn',
  axilla: 'hố nách',
  upper_stump: 'cụt tay đoạn chi',
  lower_stump: 'cụt chân đoạn chi',
  trochanter: 'hông khớp háng mấu chuyển lớn',
  popliteal: 'kheo nhượng chân sau gối',
  ischial: 'hông ụ ngồi',
  heel: 'gót bàn chân',
  ankle: 'cổ chân mắt cá chân',
  sole: 'gan bàn chân lòng chân',
  foot_dorsum: 'mu chân lưng bàn chân',
  palm: 'lòng tay gan bàn tay',
  hand_dorsum: 'mu tay',
  elbow: 'cùi chỏ khuỷu tay mỏm khuỷu',
  knee: 'đầu gối khớp gối',
  lower_leg: 'ống chân bắp chân',
  sacrococcygeal: 'xương cùng xương cụt vùng cùng cụt',
  scapula: 'bả vai xương bả vai',
  lumbar: 'thắt lưng',
  buttock: 'mông',
  abdomen: 'mổ giữa bụng thành bụng',
  chest: 'xương ức mổ xương ức lồng ngực',
};

export interface SiteHit {
  draft: SiteDraft;
  /** "Đùi · Phải · Mặt trước". */
  label: string;
  /** Tên vùng cơ thể. */
  area: string;
}
export const SEARCH_MAX = 8;

/**
 * Gợi ý chuẩn theo chữ đang gõ. Chưa gõ bên thì mỗi bên một dòng; đã gõ bên (trái, phải, t, p ở cuối),
 * mặt hoặc số ngón thì tách tới mặt và số ngón. Vị trí "Khác" và "Chưa xác định" không nằm trong gợi ý.
 */
export function searchSites(text: string): SiteHit[] {
  // "bên" chỉ là chữ đệm của trái, phải; "ben" không dấu đứng riêng là "bẹn".
  const q = searchText(text.normalize('NFC').replace(/(^|\s)bên(?=\s|$)/giu, ' ')).replace(
    /\bben (?=(trai|phai)\b)/g,
    '',
  );
  if (!q) return [];
  const terms = q.split(' ');
  const last = terms.length > 1 ? terms[terms.length - 1] : '';
  const left = terms.includes('trai') || last === 't';
  const right = terms.includes('phai') || last === 'p';
  if (left && right) return [];
  const side: SideCode | undefined = left ? 'left' : right ? 'right' : undefined;
  const words = terms.filter(
    (t, i) => !['trai', 'phai'].includes(t) && !(last && i === terms.length - 1 && /^[tp]$/.test(t)),
  );
  if (!words.length) return [];
  const tokens = (s: string) => searchText(s).split(' ');
  const matches = (all: string[]) => words.every((t) => all.some((w) => w.startsWith(t)));
  const hits: (SiteHit & { score: number })[] = [];
  for (const area of BODY_AREAS)
    for (const s of area.sites) {
      if (isOtherSite(s.site) || s.site === 'unknown_site') continue;
      const rule = SIDE_CHOICES[s.sides];
      if (side && !rule.includes(side)) continue;
      const label = siteLabel(area.region, s.site);
      const names = tokens([label, siteButtonLabel(area, s), siteAliases[s.site]].join(' '));
      const base = names.concat(tokens(area.label));
      const push = (surface?: SurfaceCode, digit?: DigitCode) => {
        const own = digit
          ? names.concat(tokens(`${label} ${digit} ${digit === '1' ? 'cái' : ''} ${digit === '5' ? 'út' : ''}`))
          : names;
        const all = own.concat(tokens(area.label), surface ? tokens(surfaceName(surface)) : []);
        if (!matches(all)) return;
        const score = matches(own)
          ? searchText(digitName(label, digit)) === words.join(' ')
            ? 0
            : 1
          : matches(base)
            ? 2
            : 3;
        for (const sd of side ? [side] : rule.length ? rule : [undefined])
          hits.push({
            draft: { area: area.code, site: s.site, side: sd, surface, digit },
            label: [
              digitName(label, digit),
              sd ? SIDE_BUTTON[sd] : null,
              surface ? capFirst(surfaceName(surface)) : null,
            ]
              .filter(Boolean)
              .join(' · '),
            area: area.label,
            score,
          });
      };
      const surfaces = SURFACE_SITES[s.site];
      // Chưa gõ bên và chữ đã khớp tên vị trí: chưa cần tách mặt, số ngón (chọn ở màn vùng).
      if (!side && matches(base)) push();
      else
        for (const surface of surfaces ?? [undefined])
          for (const digit of hasDigit(s.site) ? DIGITS.map((d) => d.code) : [undefined]) push(surface, digit);
    }
  // Có dòng khớp theo tên thì bỏ các dòng chỉ khớp nhờ chữ "mặt ...".
  const named = hits.filter((h) => h.score < 3);
  return (named.length ? named : hits)
    .sort((a, b) => a.score - b.score)
    .slice(0, SEARCH_MAX)
    .map(({ score: _score, ...h }) => h);
}

/** Dữ liệu tháng/năm chỉ dành cho hồ sơ cũ. Ngày mới phải đủ ngày, tháng, năm. */
export function readOnset(text: string, today: string, unknown = false) {
  if (unknown && !text) return { value: null, error: null };
  if (!text) return { value: null, error: 'Nhập ngày xuất hiện hoặc chọn “Không rõ ngày”.' };
  if (unknown || !/^\d{2}\/\d{2}\/\d{4}$/.test(text)) return { value: null, error: 'Nhập đủ ngày/tháng/năm.' };
  return parseOnset(text, today);
}

/** Dùng ngày lịch, không phụ thuộc múi giờ. Khi lùi tháng, giới hạn ở ngày cuối tháng. */
export function onsetBefore(today: string, amount: number, unit: 'ngày' | 'tuần' | 'tháng') {
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 100000) return '';
  const [y, m, d] = today.split('-').map(Number);
  const date =
    unit === 'tháng'
      ? new Date(Date.UTC(y, m - 1 - amount, Math.min(d, new Date(Date.UTC(y, m - amount, 0)).getUTCDate())))
      : new Date(Date.UTC(y, m - 1, d - amount * (unit === 'tuần' ? 7 : 1)));
  return date.getUTCFullYear() < 1900 ? '' : date.toISOString().slice(0, 10).split('-').reverse().join('/');
}
