// Chạy: node src/theme.status.test.ts
// Kiểm tra token design system: vai trò ngữ nghĩa đạt WCAG AA, biểu tượng có trong Ionicons, ngưỡng độ tin cậy AI.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { C, displaySize, FONT_SCALE, interaction, ROLE_SCALE, semantic, size, space, T } from './theme.ts';
import * as S from './theme.status.ts';
import { contrast } from './theme.contrast.test.ts';
import * as F from './lib/format.ts';
import { SEVERITY } from './lib/access.ts';

// Cỡ hiển thị trước trợ năng. Không nhân hệ số lần thứ hai trong component.
const sizes = [T.screenTitle, T.titleL, T.titleM, T.body, T.cardTitle, T.small, T.caption];
assert.deepEqual(
  sizes.map((n) => displaySize(n, FONT_SCALE)),
  [25, 22, 21, 19, 19, 18, 16],
);
for (const scale of Object.values(ROLE_SCALE)) {
  assert.deepEqual(
    sizes.map((n) => displaySize(n, scale)),
    [27, 25, 22, 21, 21, 19, 19],
  );
}

const AA = 4.5;
for (const [role, v] of Object.entries(semantic)) {
  assert.ok(contrast(v.fg, v.bg) >= AA, `${role} fg/bg ${contrast(v.fg, v.bg).toFixed(2)}`);
  assert.ok(contrast(v.fg, C.card) >= AA, `${role} fg/card ${contrast(v.fg, C.card).toFixed(2)}`);
  if (v.solid)
    assert.ok(contrast(C.onPrimary, v.solid) >= AA, `${role} trắng/solid ${contrast(C.onPrimary, v.solid).toFixed(2)}`);
  // Vạch biểu đồ là thành phần đồ họa: SC 1.4.11 cần 3:1 với nền thẻ chỉ khi vạch mang thông tin một mình; ở đây luôn kèm nhãn số, nên chỉ ghi nhận.
}
// Nút bị khóa: chữ đọc được (V20: bản cũ chỉ 2,2:1).
assert.ok(contrast(interaction.disabled.fg, interaction.disabled.bg) >= AA, 'disabled');
assert.ok(size.touch >= 44 && size.input >= 44 && size.button >= 44, 'vùng chạm tối thiểu 44');
assert.deepEqual(
  Object.values(space),
  [...Object.values(space)].sort((a, b) => a - b),
  'space tăng dần',
);

// Mọi biểu tượng có trong bộ Ionicons đang cài.
const glyphs = JSON.parse(
  readFileSync(
    new URL(
      '../node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json',
      import.meta.url,
    ),
    'utf8',
  ),
);
const tables = {
  USB_LINK: S.USB_LINK,
  CLOUD_LINK: S.CLOUD_LINK,
  SEND_RESULT: S.SEND_RESULT,
  SESSION: S.SESSION,
  PLAN: S.PLAN,
  WOUND: S.WOUND,
  SEVERITY_ROLE: S.SEVERITY_ROLE,
  TREND_ROLE: S.TREND_ROLE,
  SOURCE: S.SOURCE,
  AI_CONFIDENCE: S.AI_CONFIDENCE,
  LABEL: S.LABEL,
};
for (const [name, table] of Object.entries(tables)) {
  for (const [k, v] of Object.entries(table as Record<string, S.StatusStyle>)) {
    assert.ok(v.role in semantic, `${name}.${k}: vai trò ${v.role}`);
    if (v.icon) assert.ok(v.icon in glyphs, `${name}.${k}: thiếu biểu tượng ${v.icon}`);
  }
}

// Quy tắc nghĩa màu (DESIGN_SYSTEM.md mục 6).
assert.equal(S.SESSION.running.role, 'info', 'đang chiếu không dùng success');
assert.equal(S.SESSION.stopped.role, 'warning', 'buổi gián đoạn là warning (V03)');
assert.notEqual(S.AI_CONFIDENCE.high.role, 'success', 'kết quả AI chưa xác nhận không dùng success');
assert.notEqual(S.CLOUD_LINK.online.label, 'Đang kết nối', 'kênh Wi-Fi không dùng chữ "kết nối" (V02)');
assert.equal(S.SEVERITY_ROLE.mild.role, 'neutral');

// Ngưỡng độ tin cậy.
assert.equal(S.aiConfidenceLevel(null), 'unknown');
assert.equal(S.aiConfidenceLevel(Number.NaN), 'unknown');
assert.equal(S.aiConfidenceLevel(0.9), 'high');
assert.equal(S.aiConfidenceLevel(0.8), 'high');
assert.equal(S.aiConfidenceLevel(0.6), 'medium');
assert.equal(S.aiConfidenceLevel(0.2), 'low');
assert.equal(S.aiConfidenceLevel(0.6, { high: 0.95, medium: 0.7 }), 'low');

// Kênh Wi-Fi.
const NOW = Date.parse('2026-11-12T00:00:00Z');
assert.equal(S.cloudState(true, null, NOW), 'never');
assert.equal(S.cloudState(false, '2026-11-11T23:00:00Z', NOW), 'offline');
assert.equal(S.cloudState(true, '2026-11-11T23:00:00Z', NOW), 'online');
assert.equal(S.cloudState(true, '2026-11-09T00:00:00Z', NOW), 'stale');

// Bảng nhãn đang dùng ở màn khớp vai trò chuẩn.
for (const [k, v] of Object.entries(F.PLAN_STATUS))
  assert.equal(v.tone, semantic[S.PLAN[k as keyof typeof S.PLAN].role].tone, `PLAN_STATUS.${k}`);
for (const [k, v] of Object.entries(F.WOUND_STATUS))
  assert.equal(v.tone, semantic[S.WOUND[k as keyof typeof S.WOUND].role].tone, `WOUND_STATUS.${k}`);
for (const [k, v] of Object.entries(F.LABEL_STATUS))
  assert.equal(v.tone, semantic[S.LABEL[k as keyof typeof S.LABEL].role].tone, `LABEL_STATUS.${k}`);
for (const [k, v] of Object.entries(F.TREND))
  assert.equal(v.tone, semantic[S.TREND_ROLE[k as keyof typeof S.TREND_ROLE].role].tone, `TREND.${k}`);
for (const [k, v] of Object.entries(SEVERITY))
  assert.equal(v.tone, semantic[S.SEVERITY_ROLE[k as keyof typeof S.SEVERITY_ROLE].role].tone, `SEVERITY.${k}`);

console.log('theme.status: token và quy tắc màu trạng thái hợp lệ');
