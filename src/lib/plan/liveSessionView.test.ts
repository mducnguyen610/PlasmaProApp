// Chạy: node src/lib/plan/liveSessionView.test.ts
import assert from 'node:assert/strict';
import { liveSessionView, mmss, orbSize } from './liveSessionView.ts';

const base = {
  state: 'running' as const,
  view: 'live' as const,
  remainingSec: 138,
  totalSec: 180,
  stopWaitSec: null,
  stopWarnAfterSec: 5,
  ageSec: 0,
};

// LS-01 đang chạy: "Đang điều trị", đồng hồ 02:18, cung đã trôi 42/180
let v = liveSessionView(base);
assert.equal(v.show, true);
assert.equal(v.status, 'Đang điều trị');
assert.equal(v.caption, 'Còn lại');
assert.equal(v.clock, '02:18');
assert.ok(Math.abs(v.progress! - 42 / 180) < 1e-9);
assert.equal(v.stopLocked, false);
// LS-02 đã bấm Dừng, chờ xác nhận: "Đang yêu cầu dừng", khóa nút; quá ngưỡng thì báo chưa nhận xác nhận, vẫn khóa
v = liveSessionView({ ...base, stopWaitSec: 2 });
assert.equal(v.status, 'Đang yêu cầu dừng');
assert.equal(v.tone, 'stopping');
assert.equal(v.stopLocked, true);
v = liveSessionView({ ...base, stopWaitSec: 6 });
assert.equal(v.status, 'Máy chưa báo đã dừng');
assert.equal(v.stopLocked, true);
// LS-03 đồng hồ về 0 mà máy vẫn báo running: không coi là xong
v = liveSessionView({ ...base, remainingSec: 0 });
assert.equal(v.show, true);
assert.equal(v.status, 'Đang điều trị');
assert.equal(v.clock, '00:00');
assert.equal(v.progress, 1);
// LS-04 mất kết nối được ưu tiên hơn "Đang điều trị" và "Đang yêu cầu dừng"; không đếm theo số cũ
v = liveSessionView({ ...base, view: 'lost', stopWaitSec: 3 });
assert.equal(v.status, 'Mất kết nối với máy');
assert.equal(v.clock, '--:--');
assert.equal(v.progress, null);
assert.equal(v.stopLocked, true);
// LS-05 bản tin cũ
v = liveSessionView({ ...base, view: 'stale', ageSec: 7 });
assert.equal(v.status, 'Chưa nhận được tin từ máy 7 giây');
assert.equal(v.caption, 'Không rõ thời gian còn lại');
// LS-06 máy báo kết thúc: không dùng bố cục này
for (const s of ['done', 'stopped', 'error', 'idle'] as const)
  assert.equal(liveSessionView({ ...base, state: s }).show, false);
assert.equal(liveSessionView({ ...base, state: null }).show, false);
// LS-07 thiếu thời lượng: không vẽ cung
assert.equal(liveSessionView({ ...base, totalSec: null }).progress, null);
// LS-08 định dạng
assert.equal(mmss(138), '02:18');
assert.equal(mmss(605), '10:05');
assert.equal(mmss(null), '--:--');
// LS-09 cỡ vòng: 390 × 844 vừa nút Dừng, màn thấp co lại, không dưới 140
assert.ok(orbSize(844, 390) <= 380 && orbSize(844, 390) >= 200);
assert.ok(orbSize(640, 360) < orbSize(844, 390));
assert.equal(orbSize(500, 360), 140);
console.log('liveSessionView.test: đạt (9 nhóm)');
