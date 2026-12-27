import assert from 'node:assert/strict';
// @ts-ignore TS5097: Node test imports.
import { guideSeen, unseenWarnings, warningKeys } from './reviewState.ts';
import type { ShotWarning } from './shotWarnings';

const w = (kind: ShotWarning['kind'], against?: number): ShotWarning => ({ kind, text: kind, notice: kind, against });
const keys = ['S-1', 'S-2', 'S-3'];
const list = [[w('lighting')], [], [w('sharpness'), w('duplicate', 0)]];

assert.deepEqual(unseenWarnings(keys, list, new Set()), [0, 2], 'chưa xem thì hỏi mọi ảnh có cảnh báo');
const seen = new Set(warningKeys(keys, list, 0));
assert.deepEqual(unseenWarnings(keys, list, seen), [2], 'ảnh đã xem không bị hỏi lại');
warningKeys(keys, list, 2).forEach((k) => seen.add(k));
assert.deepEqual(unseenWarnings(keys, list, seen), []);

assert.deepEqual(unseenWarnings(['S-9', 'S-2', 'S-3'], list, seen), [0, 2], 'chụp lại ảnh 1: hỏi ảnh mới và ảnh đối chiếu với nó');
assert.deepEqual(unseenWarnings(keys, [[w('lighting'), w('same_view', 2)], [], list[2]], seen), [0], 'ảnh cũ có cảnh báo mới thì hỏi lại');
assert.deepEqual(warningKeys(keys, list, 1), []);

assert.equal(guideSeen(new Set(), 'outline'), false);
assert.equal(guideSeen(new Set(['outline']), 'free'), true, 'khoanh viền chỉ tự hiện một hộp');
assert.equal(guideSeen(new Set(['pick']), 'tissue'), true, 'gán vùng mô chỉ tự hiện một hộp');
assert.equal(guideSeen(new Set(['outline']), 'pick'), false, 'hai việc khác nhau vẫn có hộp riêng');
assert.equal(guideSeen(new Set(['outline', 'pick']), 'corner'), false);
assert.equal(guideSeen(new Set(['corner']), 'corner'), true);
console.log('OK reviewState');
