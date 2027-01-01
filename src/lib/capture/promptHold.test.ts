// node src/lib/capture/promptHold.test.ts
import assert from 'node:assert/strict';
import { holdsPrompt, samePrompt, type ShownPrompt } from './promptHold.ts';

const left: ShownPrompt = { text: 'Hãy đưa máy sang trái', move: 'trái', steady: true, attention: false, slot: 1 };
const closer: ShownPrompt = { ...left, text: 'Hãy đưa máy lại gần', move: null, attention: true };
assert.equal(samePrompt(left, { ...left }), true);
assert.equal(samePrompt(left, closer), false);
assert.equal(holdsPrompt(left, closer), true, 'đổi sang việc chỉnh khác thì giữ câu cũ đủ lâu');
assert.equal(holdsPrompt(left, { ...left, move: 'phải' }), false, 'đưa quá đà thì đổi hướng ngay');
assert.equal(holdsPrompt(left, { ...left, steady: false }), false, 'xanh, đỏ, đang chụp hiện ngay');
assert.equal(holdsPrompt({ ...left, steady: false }, closer), false, 'mất xanh thì báo ngay');
assert.equal(holdsPrompt(left, { ...closer, slot: 2 }), false, 'sang ảnh khác thì đổi ngay');
const reading = { ...left, text: 'Đang đọc tem', move: null, passing: true };
assert.equal(holdsPrompt(left, reading), true, 'mất tem thoáng qua thì giữ câu cũ');
assert.equal(holdsPrompt(reading, left), false, 'đọc xong tem thì chỉ hướng ngay');
console.log('promptHold: đạt');
