// Trên điện thoại, một khung có cả width '100%', maxWidth và aspectRatio lấy chiều cao theo bề rộng chưa giới hạn,
// để lại khoảng trống dưới ảnh. Trình duyệt không bị nên kiểm thử web không thấy. Phải tách hai lớp như usePhotoFrame.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const mixed = (text: string) =>
  (text.match(/\{[^{}]*\}/g) ?? []).some(
    (style) => /width: '100%'/.test(style) && /maxWidth/.test(style) && /aspectRatio/.test(style),
  );
assert.ok(mixed("{ width: '100%', maxWidth: 200, aspectRatio: 1 }"));
assert.ok(!mixed("{ width: '100%', maxWidth: 200 } { width: '100%', aspectRatio: 1 }"));
const bad = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
  (name) => name.endsWith('.tsx') && mixed(readFileSync(join(root, name), 'utf8')),
);
assert.deepEqual(bad, [], 'Khung ảnh phải tách maxWidth và aspectRatio ở hai lớp');
console.log('Đạt khung ảnh không thừa chiều cao');
