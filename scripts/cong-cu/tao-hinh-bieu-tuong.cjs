// Sinh src/theme.icons.ts từ bộ Phosphor (giấy phép MIT, https://phosphoricons.com).
// Lấy bộ hình: npm pack @phosphor-icons/core@2.1.1, giải nén, rồi chạy: node scripts/cong-cu/tao-hinh-bieu-tuong.cjs <thư mục package>
// Thêm biểu tượng: thêm một dòng vào FILL, BOLD hoặc REGULAR, chạy lại, rồi npx prettier --write src/theme.icons.ts.
const fs = require('node:fs');
const path = require('node:path');

const [root] = process.argv.slice(2);
if (!root) throw new Error('Thiếu thư mục bộ hình Phosphor.');

/** Hình đặc: việc, đồ vật, trạng thái. Mỗi việc một hình. */
const FILL = {
  // Việc và mục của ứng dụng.
  'criteria-survey': 'list-checks',
  'chatbox-ellipses-outline': 'chat-circle-dots',
  'assessment-list': 'clipboard-text',
  'treatment-plan': 'prescription',
  comorbidity: 'heartbeat',
  'device-fault': 'wrench',
  'patient-record': 'folder-user',
  note: 'note',
  'bandage-outline': 'bandaids',
  'home-outline': 'house',
  'people-outline': 'users',
  'person-outline': 'user',
  'person-add-outline': 'user-plus',
  'calendar-outline': 'calendar-blank',
  'server-outline': 'database',
  'layers-outline': 'stack',
  'settings-outline': 'gear-six',
  'shield-checkmark-outline': 'shield-check',
  'medkit-outline': 'first-aid-kit',
  'construct-outline': 'toolbox',
  'notifications-outline': 'bell',
  'notifications-off-outline': 'bell-slash',
  'document-text-outline': 'file-text',
  'book-outline': 'book-open',
  'help-buoy-outline': 'lifebuoy',
  'compass-outline': 'compass',
  'call-outline': 'phone',
  call: 'phone',
  'phone-portrait-outline': 'device-mobile',
  'flask-outline': 'flask',
  'calculator-outline': 'calculator',
  'ribbon-outline': 'medal',
  'key-outline': 'key',
  // Ảnh và chụp ảnh.
  camera: 'camera',
  'camera-outline': 'camera',
  'camera-reverse-outline': 'camera-rotate',
  'image-outline': 'image',
  // Bảng sửa số đo: viền dùng capture-edit-outline của AppIcon, tem, chiều dài và nhập số.
  'scan-outline': 'scan',
  'resize-outline': 'ruler',
  'keypad-outline': 'numpad',
  'images-outline': 'images',
  'pricetag-outline': 'tag',
  'pricetags-outline': 'tag',
  'color-palette-outline': 'palette',
  star: 'star',
  flash: 'lightning',
  'flash-outline': 'lightning',
  'flash-off-outline': 'lightning-slash',
  'eye-outline': 'eye',
  'eye-off-outline': 'eye-slash',
  'hand-left-outline': 'hand',
  'capture-tap': 'hand-tap',
  'capture-erase': 'eraser',
  // Thao tác.
  'create-outline': 'pencil-simple',
  pencil: 'pencil-simple',
  'save-outline': 'floppy-disk',
  'trash-outline': 'trash',
  'send-outline': 'paper-plane-tilt',
  'copy-outline': 'copy',
  'archive-outline': 'archive',
  'file-tray-outline': 'tray',
  'folder-open-outline': 'folder-open',
  'funnel-outline': 'funnel',
  'add-circle-outline': 'plus-circle',
  'remove-circle': 'minus-circle',
  'remove-circle-outline': 'minus-circle',
  'play-outline': 'play',
  'play-circle': 'play-circle',
  'play-circle-outline': 'play-circle',
  'play-skip-forward-outline': 'skip-forward',
  'pause-outline': 'pause',
  'pause-circle': 'pause-circle',
  'pause-circle-outline': 'pause-circle',
  stop: 'stop',
  'stop-circle-outline': 'stop-circle',
  'lock-closed': 'lock-key',
  'lock-closed-outline': 'lock-key',
  'lock-open-outline': 'lock-key-open',
  'arrow-down-circle-outline': 'arrow-circle-down',
  'arrow-forward-circle-outline': 'arrow-circle-right',
  'arrow-redo-circle-outline': 'arrow-circle-right',
  // Trạng thái.
  'warning-outline': 'warning',
  warning: 'warning',
  'alert-circle': 'warning-circle',
  'alert-circle-outline': 'warning-circle',
  'information-circle': 'info',
  'information-circle-outline': 'info',
  'help-circle': 'question',
  'help-circle-outline': 'question',
  'checkmark-circle': 'check-circle',
  'checkmark-circle-outline': 'check-circle',
  'capture-done': 'check-circle',
  'close-circle': 'x-circle',
  'close-circle-outline': 'x-circle',
  'ellipsis-horizontal-circle': 'dots-three-circle',
  checkbox: 'check-square',
  'checkbox-outline': 'check-square',
  'radio-button-on': 'radio-button',
  'radio-button-on-outline': 'radio-button',
  'time-outline': 'clock',
  'alarm-outline': 'alarm',
  'hourglass-outline': 'hourglass-medium',
  'moon-outline': 'moon',
  'flag-outline': 'flag',
  'cloud-outline': 'cloud',
  'cloud-done-outline': 'cloud-check',
  'cloud-offline-outline': 'cloud-slash',
  'cloud-upload-outline': 'cloud-arrow-up',
  'sparkles-outline': 'sparkle',
  'stats-chart-outline': 'chart-bar',
};
/** Nét đậm: mũi tên, dấu và hình không có mảng để tô. */
const BOLD = {
  add: 'plus',
  remove: 'minus',
  'remove-outline': 'minus',
  close: 'x',
  checkmark: 'check',
  'checkmark-outline': 'check',
  'checkmark-done-outline': 'checks',
  alert: 'exclamation-mark',
  help: 'question-mark',
  'chevron-back': 'caret-left',
  'chevron-forward': 'caret-right',
  'chevron-up': 'caret-up',
  'chevron-down': 'caret-down',
  'arrow-back': 'arrow-left',
  'arrow-forward': 'arrow-right',
  'arrow-forward-outline': 'arrow-right',
  'arrow-up': 'arrow-up',
  'arrow-up-outline': 'arrow-up',
  'arrow-down': 'arrow-down',
  'arrow-down-outline': 'arrow-down',
  'arrow-undo-outline': 'arrow-u-up-left',
  'return-up-back': 'arrow-u-up-left',
  'return-down-back-outline': 'arrow-elbow-down-left',
  'capture-undo': 'arrow-u-up-left',
  'capture-redo': 'arrow-u-up-right',
  'capture-skip': 'arrow-line-right',
  refresh: 'arrow-clockwise',
  'refresh-outline': 'arrow-clockwise',
  'sync-outline': 'arrows-clockwise',
  'swap-horizontal': 'arrows-left-right',
  'swap-vertical': 'arrows-down-up',
  'swap-vertical-outline': 'arrows-down-up',
  'expand-outline': 'arrows-out',
  'crop-outline': 'crop',
  'shapes-outline': 'lasso',
  'barcode-outline': 'barcode',
  'locate-outline': 'crosshair',
  'navigate-outline': 'navigation-arrow',
  'options-outline': 'sliders-horizontal',
  'list-outline': 'list-bullets',
  search: 'magnifying-glass',
  'search-outline': 'magnifying-glass',
  'ellipsis-vertical': 'dots-three-vertical',
  'link-outline': 'link',
  'unlink-outline': 'link-break',
  'log-in-outline': 'sign-in',
  'log-out-outline': 'sign-out',
  'exit-outline': 'sign-out',
  'download-outline': 'download-simple',
  'pulse-outline': 'pulse',
  'analytics-outline': 'chart-line',
  'trending-up-outline': 'trend-up',
  'trending-down-outline': 'trend-down',
  'git-branch-outline': 'git-branch',
  'git-commit': 'git-commit',
  'git-compare-outline': 'git-diff',
  'text-outline': 'text-aa',
  'radio-outline': 'broadcast',
};
/** Hình rỗng: ô chưa chọn và trạng thái chưa có gì. Không tô đặc, vì tô đặc nghĩa là đã chọn. */
const REGULAR = {
  'ellipse-outline': 'circle',
  'radio-button-off': 'circle',
  'square-outline': 'square',
};
/** Nét thường của hình đặc: tab chưa chọn, nút trợ giúp và chuông trên thanh tiêu đề (AppIcon có `line`). */
const LINE = [
  'home-outline',
  'people-outline',
  'calendar-outline',
  'images-outline',
  'assessment-list',
  'server-outline',
  'settings-outline',
  'warning-outline',
  'patient-record',
  'help-circle-outline',
  'notifications-outline',
];

const read = (name, weight) => {
  const file = path.join(root, 'assets', weight, `${name}${weight === 'regular' ? '' : '-' + weight}.svg`);
  const svg = fs.readFileSync(file, 'utf8');
  const paths = [...svg.matchAll(/<path d="([^"]+)"\/>/g)].map((m) => m[1]);
  // Mọi hình phải gồm toàn path tô đặc; gặp kiểu khác thì dừng thay vì bỏ sót nét.
  if (!paths.length || paths.length !== (svg.match(/<(path|circle|rect|line|poly\w+|ellipse)\b/g) ?? []).length)
    throw new Error('Hình có phần không đọc được: ' + file);
  return paths.join('');
};
const table = (entries) => entries.map(([key, d]) => `  '${key}': '${d}',`).join('\n');
const all = [
  [FILL, 'fill'],
  [BOLD, 'bold'],
  [REGULAR, 'regular'],
].flatMap(([names, weight]) => Object.entries(names).map(([key, name]) => [key, read(name, weight)]));
if (new Set(all.map(([key]) => key)).size !== all.length) throw new Error('Có tên biểu tượng bị trùng.');

fs.writeFileSync(
  path.join(__dirname, '../../src/theme.icons.ts'),
  `// Tệp do scripts/cong-cu/tao-hinh-bieu-tuong.cjs sinh ra, không sửa tay.
// Hình từ Phosphor Icons 2.1.1, giấy phép MIT, Copyright (c) 2023 Phosphor Icons. Khung 256 × 256.

/** Hình của từng biểu tượng. */
export const ICON_PATHS = {
${table(all)}
} as const;

/** Nét thường, dùng cho tab chưa chọn, nút trợ giúp và chuông trên thanh tiêu đề. */
export const ICON_LINE_PATHS: Partial<Record<keyof typeof ICON_PATHS, string>> = {
${table(LINE.map((key) => [key, read(FILL[key], 'regular')]))}
};
`,
);
console.log(`${all.length} biểu tượng, ${LINE.length} nét thường.`);
