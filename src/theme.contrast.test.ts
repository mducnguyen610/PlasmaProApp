// Chạy: node src/theme.contrast.test.ts
// Kiểm tra tỉ lệ tương phản của các cặp màu chữ/nền trong theme theo công thức WCAG 2.2
// (relative luminance, SC 1.4.3 Contrast (Minimum): chữ thường cần tối thiểu 4,5:1).
import assert from 'node:assert/strict';
import { bar, C, G, orb, semantic, stage, STAGE_C } from './theme.ts';
import { EVALUATION_TODO } from './theme.status.ts';

function lum(hex: string): number {
  const h = hex.replace('#', '');
  const ch = [0, 2, 4]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const AA = 4.5;
const pairs: [string, string, string][] = [
  ['text/bg', C.text, C.bg],
  ['textBody/card', C.textBody, C.card],
  ['textSoft/card', C.textSoft, C.card],
  ['textSoft/bg', C.textSoft, C.bg],
  ['textSoft/surfaceMuted', C.textSoft, C.surfaceMuted],
  ['textFaint/card', C.textFaint, C.card],
  ['textFaint/bg', C.textFaint, C.bg],
  ['textFaint/surfaceMuted', C.textFaint, C.surfaceMuted],
  ['primary/primarySoft', C.primary, C.primarySoft],
  ['textSoft/primarySoft', C.textSoft, C.primarySoft],
  ['textFaint/primarySoft', C.textFaint, C.primarySoft],
  // SectionHeader: tiêu đề navy, liên kết primary, ngày cập nhật textSoft trên nền thanh tiêu đề khối.
  ['text/sectionHeaderBg', C.text, C.sectionHeaderBg],
  ['primary/sectionHeaderBg', C.primary, C.sectionHeaderBg],
  ['textSoft/sectionHeaderBg', C.textSoft, C.sectionHeaderBg],
  ['textFaint/neutralSoft', C.textFaint, C.neutralSoft],
  ['text/amberSoft (khung lưu ý)', C.text, C.amberSoft],
  ['green/greenSoft', C.green, C.greenSoft],
  ['amber/amberSoft', C.amber, C.amberSoft],
  ['red/redSoft', C.red, C.redSoft],
  ['teal/tealSoft', C.teal, C.tealSoft],
  ['textSoft/neutralSoft', C.textSoft, C.neutralSoft],
  ['green/card', C.green, C.card],
  ['amber/card', C.amber, C.card],
  ['red/card', C.red, C.card],
  ['onPrimary/red', C.onPrimary, C.red],
  ['onPrimary/primary', C.onPrimary, C.primary],
  // Stage 9A: thanh nhận diện, thanh bên, bảng điều khiển T02 (nền navy) và mòng két chọn lọc.
  ['onPrimary/navy', C.onPrimary, C.navy],
  ['onPrimarySoft/navy', C.onPrimarySoft, C.navy],
  ['brandMint/navy', C.brandMint, C.navy],
  ['onNavyWarn/navy', C.onNavyWarn, C.navy],
  ['onNavyDanger/navy', C.onNavyDanger, C.navy],
  ['text/surfaceMuted', C.text, C.surfaceMuted],
  ['textBody/surfaceMuted', C.textBody, C.surfaceMuted],
  ['primary/bg', C.primary, C.bg],
  ['primary/card', C.primary, C.card],
  ['onPrimary/action', C.onPrimary, C.action],
  ['primary/todaySoft', C.primary, C.todaySoft],
  ['textBody/todaySoft', C.textBody, C.todaySoft],
  ['navy/todaySoft', C.navy, C.todaySoft],
  ['navy/amberSoft', C.navy, C.amberSoft],
  ['navy/redSoft', C.navy, C.redSoft],
  ['onPrimary/amber', C.onPrimary, C.amber],
  ['onPrimary/green', C.onPrimary, C.green],
];
for (const [name, fg, bg] of pairs) {
  const r = contrast(fg, bg);
  assert.ok(r >= AA, `${name}: ${r.toFixed(2)}:1 < ${AA}:1`);
}
// Chữ trắng trên mọi điểm dừng của gradient.
for (const [name, stops] of Object.entries(G)) {
  for (const stop of stops) {
    const r = contrast(C.onPrimary, stop);
    assert.ok(r >= AA, `gradient ${name} ${stop}: ${r.toFixed(2)}:1 < ${AA}:1`);
  }
}
// Vòng đếm ngược "Đang điều trị": chữ trắng ở giữa (mid, deep) đạt 4,5:1; rìa sáng (light) chỉ có chữ số cỡ lớn, cần 3:1.
for (const stop of [orb.mid, orb.deep])
  assert.ok(contrast(C.onPrimary, stop) >= AA, `orb ${stop}: ${contrast(C.onPrimary, stop).toFixed(2)}:1`);
assert.ok(contrast(C.onPrimary, orb.light) >= 3, `orb light: ${contrast(C.onPrimary, orb.light).toFixed(2)}:1`);
console.log('theme: mọi cặp màu chữ/nền đạt WCAG AA (4,5:1)');

// Nền tối buồng chụp (stage). Chữ trắng, chữ thân, chữ phụ, màu nhấn và tông trạng thái trên nền và khối tối.
{
  const dark: [string, string, string][] = [];
  for (const [bgName, bgc] of [
    ['bg', stage.bg],
    ['surface', stage.surface],
    ['surfaceHi', stage.surfaceHi],
  ] as const) {
    for (const k of ['text', 'textBody', 'textSoft', 'accent', 'green', 'amber', 'red'] as const)
      dark.push([`stage ${k}/${bgName}`, stage[k], bgc]);
  }
  for (const [n, fg, bg] of [
    ['green/greenSoft', stage.green, stage.greenSoft],
    ['amber/amberSoft', stage.amber, stage.amberSoft],
    ['red/redSoft', stage.red, stage.redSoft],
    ['accent/accentSoft', stage.accent, stage.accentSoft],
    ['text/accentSoft', stage.text, stage.accentSoft],
  ] as const)
    dark.push([`stage ${n}`, fg, bg]);
  for (const [name, fg, bg] of dark) assert.ok(contrast(fg, bg) >= AA, `${name}: ${contrast(fg, bg).toFixed(2)}:1`);
  // Nút chính trong buồng chụp vẫn nền C.primary chữ trắng; viền khối điều khiển (3:1 cho thành phần đồ họa) không áp cho viền trang trí.
  assert.equal(STAGE_C.onPrimary, C.onPrimary);
  console.log(`theme.contrast (stage): ${dark.length} cặp đạt 4,5:1`);
}

// Ký hiệu, chữ và viền việc đánh giá: màu trùng theme; chữ 4,5:1, viền 3:1 trên nền trắng (SC 1.4.11).
for (const [key, m] of Object.entries(EVALUATION_TODO)) {
  assert.equal(m.color, semantic[m.role].fg, `${key}: màu lệch theme`);
  assert.equal(m.line, key === 'reconfirm' ? bar.amber : m.color, `${key}: viền lệch theme`);
  assert.ok(contrast(m.color, C.card) >= AA && contrast(m.line, C.card) >= 3, `${key}: chưa đủ tương phản`);
}
