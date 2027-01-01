// Stage 9A, hướng thị giác "Clinical Precision" (PLASMA_PRO_STAGE_9A_VISUAL_DIRECTION.md):
// navy và xanh y tế là bản sắc chính. Từ 26/12/2026 mỗi màu chỉ mang một nghĩa (DESIGN_SYSTEM.md mục 1.11); tím và mòng két đã bỏ.
// Mọi màu chữ đã kiểm theo WCAG 2.2 SC 1.4.3 (src/theme.contrast.test.ts). Giá trị gợi ý trong đặc tả Stage 9A
// được làm tối thêm khi chưa đạt 4,5:1 trên nền nhạt tương ứng (ghi ở mục 2 DESIGN_SYSTEM Stage 9A).
export const C = {
  /** Xanh y tế dùng cho hành động và trạng thái chọn (đặc tả #2878B8, làm tối để chữ trắng và nền nhạt đạt 5,3:1 trở lên). */
  primary: '#1F67A3',
  /** Nền nút chính (theo logo). Navy chỉ dành cho nút và chữ; primary dành cho liên kết và mục đang chọn. */
  action: '#17324D',
  /** Nền khối việc hôm nay (DESIGN_SYSTEM.md mục 1.11). Chữ primary trên nền này đạt 4,9:1. */
  todaySoft: '#DCECF9',
  primaryDark: '#17324D',
  /** Navy sâu: thanh nhận diện, tiêu đề, nút giữa thanh tab. */
  navy: '#17324D',
  /** Logo trên nền trắng giữ màu đen của bản gốc. */
  logo: '#000000',
  primarySoft: '#EAF3FA',
  /** Điểm nhấn thương hiệu trên nền navy (dấu Plasma Pro, vạch mục đang chọn ở thanh bên): 7,7:1 trên navy. */
  brandMint: '#8FD3CF',
  /** Nền nút primary khi đang nhấn trên nền navy. */
  primaryPressed: '#2E6DA6',
  /** Viền nút "danger" nền nhạt. */
  redBorder: '#F0C4C9',
  /** Nền mục đang chọn và nút trên nền navy (trắng 12%). */
  onNavyTint: 'rgba(255,255,255,0.12)',
  /** Cảnh báo và lỗi đặt trên nền navy (bảng điều khiển T02): 8,4:1 và 6,5:1 trên navy. */
  onNavyWarn: '#F5C77E',
  onNavyDanger: '#FF9AA5',
  /** Viền và trạng thái nhấn rất nhẹ trên nền navy. */
  onNavyHairline: 'rgba(255,255,255,0.07)',
  periwinkle: '#2878B8',
  /** Màn nội dung và thẻ cùng nền trắng; nhóm tách bằng khoảng cách, bóng nhẹ, viền rất mảnh. Trước đây #F5F8FB. */
  bg: '#FFFFFF',
  /** Viền rất mảnh của thẻ bao ngoài trên nền trắng (đi cùng bóng nhẹ). */
  hairline: '#E8EDF3',
  card: '#FFFFFF',
  text: '#17324D',
  textBody: '#243447',
  textSoft: '#526173',
  textFaint: '#5B6B7E',
  grey: '#3B4A5C',
  border: '#E2E8F0',
  /** Viền khung nội dung và ô nhập (3:1 không bắt buộc cho viền trang trí; ô nhập dùng inputBorder). */
  cardBorder: '#D6DEE8',
  /** Nền thanh tiêu đề khối thông tin (SectionHeader): xanh rất nhạt, không dùng nền đậm của nút chính. */
  sectionHeaderBg: '#EAF3FB',
  /** Viền nhẹ của khối có SectionHeader. */
  sectionBorder: '#D7E6F5',
  green: '#1F7A50',
  greenSoft: '#E6F4EC',
  amber: '#9A5A12',
  amberSoft: '#FBF0E2',
  red: '#B8323F',
  redSoft: '#FBE9EB',
  /** Vai trò "thông tin": cùng sắc xanh với primary để không có hai màu xanh dương gần giống nhau. */
  teal: '#1F67A3',
  tealSoft: '#EAF3FA',
  /** Chữ và biểu tượng đặt trên nền màu đậm (primary, navy, red). */
  onPrimary: '#FFFFFF',
  /** Chữ phụ trên nền navy hoặc primary. */
  onPrimarySoft: '#C9D8E8',
  /** Chữ phụ trên nền tối (khung camera). */
  onDarkSoft: '#D9E5EC',
  /** Nền nhạt cho ô số liệu, khối mã, thanh tiến độ. */
  surfaceMuted: '#F1F5F9',
  /** Nền của Chip tông xám và rãnh thanh chọn. */
  neutralSoft: '#EDF1F5',
  /** Đường kẻ trong nhóm dòng. */
  divider: '#E8EDF3',
  /** Lớp phủ tối trên ảnh và camera. */
  scrim: 'rgba(0,0,0,0.7)',
  /** Lớp phủ sau bảng trượt và hộp thoại (navy 45%). */
  scrimSheet: 'rgba(23, 50, 77, 0.45)',
  /** Nền tạm khi ảnh vết thương chưa tải xong. */
  photoPlaceholder: '#E9DCD3',
} as const;

/** Màu vạch, thanh biểu đồ, viền đồ họa (không dùng cho chữ; WCAG SC 1.4.11 yêu cầu 3:1 cho thành phần đồ họa). */
export const bar = {
  blue: '#2878B8',
  green: '#25845A',
  amber: '#C77B27',
  red: '#C83D4D',
  teal: '#2878B8',
  gray: '#A9B6C5',
} as const;

/**
 * Vòng đếm ngược ở màn "Đang điều trị" của bệnh nhân (ảnh mẫu Plasma Pro). Chỉ dùng cho vòng này.
 * Chữ trắng đặt ở giữa vòng (điểm dừng mid): 4,5:1 trở lên; điểm dừng light ở rìa trên trái chỉ có cung tiến độ và chữ số cỡ lớn (3:1).
 * Kiểm ở src/theme.contrast.test.ts.
 */
export const orb = {
  light: '#1A86E8',
  mid: '#0B6CD2',
  deep: '#0846B0',
  /** Quầng sáng quanh vòng (vẽ với độ mờ thấp). */
  glow: '#4DA3FF',
  /** Ánh sáng góc trên trái của vòng; chỉ là vệt sáng ở mép, không có chữ đặt lên. */
  highlight: '#3CC3F7',
  /** Viền sáng mảnh ngay ngoài vòng. */
  rim: '#9CCBFF',
  /** Cung tiến độ và rãnh của cung. */
  arc: '#FFFFFF',
  track: 'rgba(255,255,255,0.22)',
} as const;

/**
 * Nền tối của buồng chụp bác sĩ (từ "Chụp và đánh dấu" tới hết "Xem lại", kiểu màn Face ID).
 * Chỉ dùng qua SurfaceContext = 'stage' (src/components/base/surface.ts); các màn khác giữ nền trắng.
 * Chữ trên bg và surface kiểm ở src/theme.contrast.test.ts (4,5:1 trở lên).
 */
export const stage = {
  marker: '#22F4FF',
  guide: '#FFE44C',
  /** Nền gần đen cho thanh tiêu đề, vùng quanh ảnh và chân màn hình. */
  bg: '#121417',
  /** Khối điều khiển, thẻ trong buồng chụp. */
  surface: '#1C1F24',
  /** Nền nhấn, mục đang chọn. */
  surfaceHi: '#262B33',
  border: '#3A414B',
  hairline: '#2A3038',
  text: '#FFFFFF',
  textBody: '#E3E8EE',
  textSoft: '#AEB8C4',
  /** Liên kết, biểu tượng, mục đang chọn trên nền tối (không làm nền cho chữ trắng). */
  accent: '#8CC4F2',
  accentSoft: '#1D3346',
  green: '#7AD6A6',
  greenSoft: '#173226',
  amber: '#F5C77E',
  amberSoft: '#3A2D17',
  red: '#FF9AA5',
  redSoft: '#3C1E23',
  /** Bốn góc khung ngắm và lớp tối ngoài khung (chỉ vẽ trên màn hình, không ghi vào ảnh). */
  corner: '#FFFFFF',
  dim: 'rgba(0,0,0,0.55)',
  /** Nét lót tối dưới đường vẽ trên ảnh: viền và điểm nhìn rõ trên cả ảnh sáng lẫn ảnh tối. */
  underlay: 'rgba(0,0,0,0.6)',
  /** Nền thông báo trên ảnh camera: chữ trắng đọc được cả khi phía sau là tem trắng. */
  messageBg: 'rgba(18,20,23,0.84)',
} as const;

/**
 * Bảng màu chữ và khối theo bề mặt. 'light' là C (không đổi gì); 'stage' thay các khóa chữ, khối, viền, tông trạng thái
 * bằng màu nền tối. Nút chính vẫn dùng C.primary làm nền (chữ trắng 5,3:1), không lấy primary của bảng này.
 */
export const STAGE_C = {
  ...C,
  bg: stage.bg,
  card: stage.surface,
  surfaceMuted: stage.surfaceHi,
  neutralSoft: stage.surfaceHi,
  sectionHeaderBg: stage.surfaceHi,
  text: stage.text,
  textBody: stage.textBody,
  textSoft: stage.textSoft,
  textFaint: stage.textSoft,
  grey: stage.textSoft,
  border: stage.border,
  cardBorder: stage.border,
  hairline: stage.hairline,
  divider: stage.hairline,
  sectionBorder: stage.border,
  primary: stage.accent,
  primarySoft: stage.accentSoft,
  teal: stage.accent,
  tealSoft: stage.accentSoft,
  green: stage.green,
  greenSoft: stage.greenSoft,
  amber: stage.amber,
  amberSoft: stage.amberSoft,
  red: stage.red,
  redSoft: stage.redSoft,
  photoPlaceholder: stage.bg,
} as const;
export type Ink = { [K in keyof typeof C]: string };
export type Surface = 'light' | 'stage';
export const inkFor = (surface: Surface): Ink => (surface === 'stage' ? STAGE_C : C);

/**
 * Stage 9A bỏ gradient trang trí (đặc tả 2.4). Giữ khóa G để mã cũ biên dịch được; mỗi cặp là hai điểm dừng cùng màu,
 * nên LinearGradient còn lại vẽ thành nền đặc. Chữ trắng đạt tối thiểu 4,5:1 trên mọi điểm dừng.
 */
export const G = {
  coral: ['#B8323F', '#B8323F'],
  indigo: ['#1F67A3', '#1F67A3'],
  pink: ['#B8323F', '#B8323F'],
  night: ['#17324D', '#17324D'],
  fab: ['#17324D', '#17324D'],
} as const;
export type GradientName = keyof typeof G;

export const gradient = G.fab;

/**
 * Bán kính bo góc dùng chung. Thẻ và ảnh bo đều bốn góc (trước đây thẻ bo 8/8/8 và góc trên phải 32, 54 hoặc 68,
 * nhìn trên iPhone thành các thẻ cạnh nhau không đều).
 * s: chip nhỏ, ô tích; m: khối trong thẻ, ô nhập, ảnh; card: mọi thẻ; sheet: thanh tiêu đề và thanh tab.
 */
// Thẻ bo 16 (trước 12) theo nguyên tắc thiết kế chung; áp dụng cho mọi thẻ dùng radius.card.
export const radius = { s: 6, m: 10, card: 16, sheet: 16 } as const;

/** Hình dạng thẻ: bo đều bốn góc theo radius.card. */
export const cardShape = () => ({ borderRadius: radius.card });

/**
 * Bóng của thẻ bao ngoài. Hai lớp: lớp sát mép vẽ rõ cả bốn cạnh trên nền trắng, lớp dưới tạo độ nổi.
 * Độ lan tối đa 10, ngắn hơn khoảng cách 16 giữa hai thẻ và lề màn, nên bóng không chồng lên thẻ kế và không bị cắt ở mép.
 * Dùng boxShadow thay cho shadow* (chỉ iOS) và elevation (Android tự vẽ) để hai hệ máy và web ra cùng một bóng. Android 8 trở xuống không vẽ.
 */
export const shadow = { boxShadow: '0px 0px 2px rgba(23, 50, 77, 0.16), 0px 3px 8px rgba(23, 50, 77, 0.12)' } as const;

/** Kiểu thẻ bao ngoài: viền rất mảnh cộng bóng nhẹ. Dùng cho khối tự vẽ đóng vai thẻ (ô Trang chủ, lựa chọn lớn); thẻ lồng không dùng. */
// Thẻ tách nhau bằng bóng nhẹ, bỏ viền mảnh (hạn chế đường viền không cần thiết). Giữ borderWidth 0 để thẻ cũ có viền ghi đè vẫn đúng.
export const raised = { borderWidth: 0, borderColor: C.hairline, ...shadow } as const;

/** Bóng cho nhóm ngoài cùng, dùng chung ba vai trò. Các ô lựa chọn bên trong vẫn dùng viền. */
export const groupCard = { ...raised, borderRadius: radius.card } as const;
export const doctorOption = { borderWidth: 1, borderColor: C.divider, borderRadius: radius.card } as const;

/** Josefin Sans đã thêm chữ số cùng bề rộng và chiều cao dòng cho dấu tiếng Việt (scripts/cong-cu/tao-font.py). */
export const F = {
  regular: 'PlasmaProSans-Regular',
  medium: 'PlasmaProSans-Medium',
  bold: 'PlasmaProSans-Bold',
} as const;

/**
 * Thang cỡ chữ dùng chung (đề xuất 1 của bản góp ý cỡ chữ).
 * Tham chiếu: Apple HIG chữ thân bài mặc định 17 pt; Material 3 "body large" 16 sp.
 * Không chữ nào nhỏ hơn T.min (Text tự chặn dưới).
 */
export const T = {
  min: 14,
  caption: 14,
  small: 15,
  label: 16,
  body: 16,
  cardTitle: 16,
  screenTitle: 22,
  stat: 24,
  display: 30,
  /** Stage 9A: tiêu đề khối định danh, tiêu đề màn chi tiết (20) và tiêu đề nhóm (18). */
  titleL: 20,
  titleM: 18,
  /** Stage 9A: số đo lâm sàng chính (diện tích gần nhất) và đồng hồ phiên ở bảng điều khiển T02. */
  clinical: 34,
  timerLarge: 56,
} as const;

/** Màn chưa đăng nhập dùng hệ số 1. Cỡ chữ trợ năng vẫn áp dụng sau khi quy đổi. */
export const FONT_SCALE = 1;
/** Cả ba vai trò dùng chung thang chữ của giao diện bác sĩ (chữ nội dung 18). */
export const APP_SCALE = 1.125;
export const ROLE_SCALE = { patient: APP_SCALE, doctor: APP_SCALE, admin: APP_SCALE } as const;
// Nút chính của ba vai trò dùng đúng tệp Bold. Mức 600 hiện dùng tệp Medium.
export const primaryActionWeight = { doctor: '700', patient: '700', admin: '700', default: '600' } as const;
/**
 * Josefin Sans có chữ thường thấp hơn font hệ thống 15 đến 19%, nên cỡ hiển thị được bù ở đây, một chỗ cho toàn ứng dụng.
 * Chữ đọc bù 17%, tiêu đề bù 12% để câu dài không xuống dòng quá nhiều.
 */
export const faceSize = (size: number) => Math.round(size * (size <= 18 ? 1.17 : 1.12));
/** compact bỏ phần bù: chỉ dùng ở buồng chụp trên máy rất hẹp, nơi khung ngắm cần chỗ hơn chữ. */
export function displaySize(size: number, scale: number, compact = false) {
  const base = scaledSize(size, scale);
  return compact ? base : faceSize(base);
}
function scaledSize(size: number, scale: number) {
  if (scale === APP_SCALE) {
    if (size <= T.small) return T.body;
    if (size === T.screenTitle) return T.stat;
    if (size === T.titleL) return T.screenTitle;
  }
  return Math.max(scale >= FONT_SCALE ? MIN_DISPLAY_FONT : 0, Math.round(size * scale));
}
/** Dòng thấp nhất để dấu chồng hai tầng (Ẩ, Ỗ) không chạm dòng trên. */
export const MIN_LINE_RATIO = 1.27;
/** Cỡ nhỏ nhất trước khi bù theo font. Áp dụng cho cả ba vai trò, kể cả các màn còn đặt cỡ chữ trực tiếp. */
export const MIN_DISPLAY_FONT = T.caption;

// ---------------------------------------------------------------------------
// Design system (DESIGN_SYSTEM.md). Màn và component gọi token theo tên.
// Đổi giá trị ở đây thì sửa mục 2 hoặc 3 của DESIGN_SYSTEM.md trong cùng PR.
// ---------------------------------------------------------------------------

/** Tên tông mà Chip, IconBadge, Notice, NumberTile nhận (src/components/base/ui.tsx). */
export type Tone = 'blue' | 'green' | 'amber' | 'red' | 'teal' | 'gray';

/**
 * Năm vai trò ngữ nghĩa. Mỗi vai trò chỉ một nghĩa; không dùng màu trạng thái để trang trí.
 * - success: hoàn thành, đạt, máy đã nhận.
 * - warning: cần chú ý nhưng chưa nguy hiểm (bỏ lỡ, gián đoạn, ngoại tuyến, chưa đo, độ tin cậy thấp).
 * - danger: lỗi, NAK, dừng chiếu, mức Nặng, hành động xóa.
 * - info: thông tin trung tính có nhấn (lịch hẹn, gợi ý của AI).
 * - neutral: không hoạt động, bị khóa, ô số liệu không mang trạng thái.
 */
export type Semantic = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

/** fg: chữ và biểu tượng; bg: nền nhạt; solid: nền đậm cho chữ trắng (chỉ success, danger, info); bar: vạch biểu đồ, viền 3:1. */
export const semantic: Record<Semantic, { fg: string; bg: string; solid: string | null; bar: string; tone: Tone }> = {
  success: { fg: C.green, bg: C.greenSoft, solid: C.green, bar: bar.green, tone: 'green' },
  warning: { fg: C.amber, bg: C.amberSoft, solid: null, bar: bar.amber, tone: 'amber' },
  danger: { fg: C.red, bg: C.redSoft, solid: C.red, bar: bar.red, tone: 'red' },
  info: { fg: C.teal, bg: C.tealSoft, solid: C.teal, bar: bar.teal, tone: 'teal' },
  neutral: { fg: C.textSoft, bg: C.neutralSoft, solid: null, bar: bar.gray, tone: 'gray' },
};

/** Thang khoảng cách 4 pt. Lề màn = 16; đệm thẻ = 16; giữa thẻ = 12; giữa hai mục = 24. */
export const space = { xxs: 2, xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
/** Khoảng cách giữa hai nhóm nội dung trên một màn. */
export const GROUP_GAP = 28;

/** Bán kính bổ sung cho radius ở trên: pill cho chip và nút. */
export const radiusExtra = { pill: 999, button: 14, input: radius.m, main: 20 } as const;

/**
 * Bậc chữ đích (pt trước hệ số ROLE_SCALE). size/line/weight. Các bậc trùng T giữ nguyên giá trị T;
 * sectionTitle 20 là bậc mới (V23); cardTitle và statCompact khớp T để chỉ còn một thang (A11).
 */
export const typeScale = {
  display: { size: 40, line: 48, weight: '700' },
  // PP-17: đồng hồ đếm ngược T02 giữ cỡ 44 đang hiển thị (display 40 sẽ làm nhỏ đồng hồ). Không khai báo line:
  // đồng hồ chưa đặt lineHeight, thêm vào sẽ đổi chiều cao khối.
  timer: { size: 44, weight: '700' },
  screenTitle: { size: T.screenTitle, line: 30, weight: '700' },
  sectionTitle: { size: 18, line: 26, weight: '700' },
  /** Nhãn nhóm nhỏ phía trên khối (eyebrow), chữ thường để giữ dấu tiếng Việt dễ đọc. */
  eyebrow: { size: T.caption, line: 21, weight: '600' },
  /** Giá trị lâm sàng chính (diện tích, buổi đã xong): đậm hơn nhãn rõ rệt. */
  clinical: { size: 30, line: 36, weight: '700' },
  // cardTitle theo T.cardTitle (16) đang dùng ở mọi thẻ; statCompact cho số trong vòng tiến độ và StatGrid (A11, audit lần 2).
  cardTitle: { size: T.cardTitle, line: 24, weight: '700' },
  stat: { size: 28, line: 34, weight: '700' },
  statCompact: { size: T.stat, line: 30, weight: '700' },
  body: { size: T.body, line: 24, weight: '400' },
  /** Hộp thông báo giữa màn hình: tiêu đề 20/28, nội dung 18/26 sau hệ số 1,125. Chỉ nút chính dùng chữ đậm. */
  boxTitle: { size: T.titleM, line: 25, weight: '600' },
  boxBody: { size: T.body, line: 23, weight: '400' },
  bodyStrong: { size: T.body, line: 24, weight: '500' },
  label: { size: T.label, line: 24, weight: '500' },
  small: { size: T.small, line: 22, weight: '400' },
  caption: { size: T.caption, line: 21, weight: '600' },
} as const;
export type TypeStep = keyof typeof typeScale;

/** Kích thước tối thiểu. touch theo Apple HIG 44 pt; Material 3 khuyến nghị 48 dp, dùng cho nút chính và ô nhập. */
export const size = {
  albumMin: 82,
  albumCaption: 96,
  /** Ảnh nhận diện trong danh sách đánh giá, khung 3:4. */
  listPhoto: 56,
  /** Ký hiệu việc đánh giá ở góc ảnh. */
  evaluationMark: 18,
  touch: 44,
  /** Cột ngày dd/mm/yyyy của dòng thời gian. */
  timeColumn: 112,
  input: 48,
  /** Nút cao 52 (nguyên tắc 52 đến 56 cho nút chính); vùng chạm tối thiểu vẫn 44. */
  button: 52,
  buttonDanger: 56,
  icon: { s: 16, m: 20, row: 22, l: 24 },
  avatar: 40,
  /** Ảnh vết là dấu hiệu nhận ra bệnh nhân nên lớn hơn ảnh trong các danh sách khác. */
  patientPhoto: 72,
  /** Ảnh vết ở đầu một dòng việc. */
  taskPhoto: 44,
  tabBar: 56,
  maxContent: 600,
  /** Thanh điều hướng bên trái ở màn rộng (từ 1024 px). */
  sidebar: 232,
} as const;

/** Bậc nổi (Stage 9A). 0: khối phẳng (viền); 1: khối chính của màn; 2: menu, nút nổi; 3: hộp thoại, bảng trượt. */
export const elevation = {
  0: { boxShadow: 'none' },
  1: shadow,
  2: { boxShadow: '0px 0px 2px rgba(23, 50, 77, 0.16), 0px 4px 12px rgba(23, 50, 77, 0.12)' },
  // Bảng trượt mở từ đáy nên bóng hắt lên trên.
  3: { boxShadow: '0px -4px 20px rgba(23, 50, 77, 0.16)' },
} as const;

/** Trạng thái tương tác dùng chung. disabled không dùng opacity: nền neutral + chữ textSoft (6,58:1) và luôn kèm lý do. */
export const interaction = {
  actionDelayMs: 350,
  dragTolerance: 10,
  pressedOpacity: 0.8,
  focusRing: { color: C.primary, width: 2, offset: 2 },
  disabled: { bg: C.neutralSoft, fg: C.textSoft, border: C.border },
  selected: { bg: C.primary, fg: C.onPrimary },
  inputBorder: { rest: '#B4C1D0', focus: C.primary, error: C.red },
} as const;

/** Bố cục (Stage 9A). Lề ngang theo bề rộng: điện thoại 16, máy tính bảng 24, máy tính 32. */
export const layout = {
  gutter: { phone: 16, tablet: 24, desktop: 32 },
  /** Khoảng giữa các nhóm nội dung lớn trong một màn. */
  section: 24,
  /** Khoảng giữa các khối trong một nhóm. */
  block: 12,
  breakpoint: { tablet: 768, desktop: 1024 },
  /** Bề rộng nội dung tối đa ở màn rộng có thanh bên. */
  maxContentWide: 760,
} as const;

/**
 * Khoảng từ hàng nút ở chân màn tới mép màn. Có thanh hệ thống thì cách thanh đó 12; máy không có thì cách mép kính tối thiểu 24 (màn thấp dưới 640: 16).
 * sideExtra: phần cộng thêm vào lề nội dung để đủ 24 khi nội dung phía trên sát mép (Gán vùng mô). Màn hẹp giữ 16, máy tính bảng đã có 24.
 */
export const footerEdge = {
  bottom: (inset: number, height: number) => Math.max(inset + space.m, height < 640 ? space.l : space.xl),
  sideExtra: (width: number) => (width < 360 || width >= layout.breakpoint.tablet ? 0 : space.xl - layout.gutter.phone),
} as const;

/** Chữ số đều bề rộng cho số liệu lâm sàng, giờ, mã (cột số thẳng hàng). */
export const numeric = { fontVariant: ['tabular-nums'] as 'tabular-nums'[] };

export const navigation = {
  height: 56,
  touch: 48,
  circle: 40,
} as const;

// Buồng chụp dùng cùng kích thước cho nút ở chân màn, menu và hướng dẫn.
export const captureUI = {
  touch: navigation.touch,
  shutter: 76,
  disc: 60,
  icon: 22,
  /** Đĩa chỉ góc máy ở góc khung ngắm. */
  dial: 104,
  card: { borderRadius: radius.card, padding: space.m, gap: space.s, backgroundColor: stage.surfaceHi },
  action: { minHeight: navigation.touch, minWidth: navigation.touch, alignItems: 'center', justifyContent: 'center' },
  label: { color: stage.accent, fontSize: T.small, fontWeight: '600', textAlign: 'center' },
} as const;

/** Hình mặt cắt bờ vết (WoundSketch): da, mô dưới da, nền vết, viền da, que thăm, phần trống. */
export const sketch = {
  skin: '#F3C6B0',
  under: '#FBE8B5',
  bed: '#C8413B',
  line: '#7A4A3A',
  probe: C.primary,
  air: C.card,
} as const;
