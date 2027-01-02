// node src/lib/capture/focusWait.test.ts
import assert from 'node:assert/strict';
import { focusWait } from './metering.ts';

assert.equal(focusWait(-Infinity, 1000), 0, 'chưa lấy nét lần nào');
assert.equal(focusWait(1000, 1030), 570, 'ngay sau lệnh lấy nét thì chờ');
assert.equal(focusWait(1000, 1600), 0);
assert.equal(focusWait(9000, 1000), 600, 'đồng hồ máy bị chỉnh lùi thì không chờ quá lâu');
console.log('PASS chờ lấy nét xong mới chụp');
