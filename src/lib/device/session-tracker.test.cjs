/* global __dirname */
// Chạy: node src/lib/device/session-tracker.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
function load(file) {
  const full = path.resolve(__dirname, file + '.ts');
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(full, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('require', 'module', 'exports', code)(() => ({}), mod, mod.exports);
  return mod.exports;
}
const { createSessionTracker, runningStartAt } = load('session-tracker');

const t0 = Date.UTC(2026, 10, 11, 1, 0, 0);
const at = (s) => new Date(t0 + s * 1000);

// Phiên chạy đủ: một bản ghi done, thời lượng từ STA running đầu tới STA done.
{
  const tr = createSessionTracker();
  assert.equal(tr.push({ state: 'idle', remainingSec: 0 }, at(0)), null);
  for (let i = 0; i < 60; i++) assert.equal(tr.push({ state: 'running', remainingSec: 60 - i }, at(1 + i)), null);
  assert.equal(tr.running, true);
  const f = tr.push({ state: 'done', remainingSec: 0 }, at(61));
  assert.equal(f.outcome, 'done');
  assert.equal(f.durationSec, 60);
  assert.equal(f.startedAt.getTime(), at(1).getTime());
  // STA done lặp lại không sinh bản ghi thứ hai.
  assert.equal(tr.push({ state: 'done', remainingSec: 0 }, at(62)), null);
  assert.equal(tr.running, false);
}
// Dừng giữa chừng và lỗi máy đều được ghi, với kết quả tương ứng.
{
  const tr = createSessionTracker();
  tr.push({ state: 'running', remainingSec: 30 }, at(0));
  assert.equal(tr.push({ state: 'stopped', remainingSec: 20 }, at(10)).outcome, 'stopped');
  tr.push({ state: 'running', remainingSec: 30 }, at(20));
  assert.equal(tr.push({ state: 'error', remainingSec: null }, at(25)).outcome, 'error');
}
// Mở màn khi máy đã báo done (chưa thấy running): không ghi.
{
  const tr = createSessionTracker();
  assert.equal(tr.push({ state: 'done', remainingSec: 0 }, at(0)), null);
}
// Mất kết nối giữa phiên: reset bỏ phiên dở, STA done sau khi cắm lại không ghi.
{
  const tr = createSessionTracker();
  tr.push({ state: 'running', remainingSec: 30 }, at(0));
  tr.reset();
  assert.equal(tr.push({ state: 'done', remainingSec: 0 }, at(40)), null);
}
// Theo dõi lại khi máy còn chạy đúng phiên cũ thì tính tiếp từ lúc bắt đầu đầu tiên (cắm lại cáp: reset; mở lại màn: tracker mới).
for (const resume of ['cable', 'screen']) {
  const memory = { running: null };
  let tr = createSessionTracker(memory);
  tr.push({ state: 'running', remainingSec: 180 }, at(0));
  tr.push({ state: 'running', remainingSec: 120 }, at(60));
  if (resume === 'cable') tr.reset();
  else tr = createSessionTracker(memory);
  tr.push({ state: 'running', remainingSec: 100 }, at(80));
  assert.equal(runningStartAt(at(80).toISOString(), memory), at(0).toISOString());
  const f = tr.push({ state: 'done', remainingSec: 0 }, at(180));
  assert.equal(f.startedAt.getTime(), at(0).getTime(), resume);
  assert.equal(f.durationSec, 180);
  // Hết phiên thì quên mốc: phiên sau không nối vào phiên này.
  assert.equal(memory.running, null);
  assert.equal(runningStartAt(at(181).toISOString(), memory), null);
}
// Lệch đúng 5 giây còn nhận, quá 5 giây (phiên khác) hoặc thiếu thời gian còn lại thì là phiên mới.
for (const [before, after, same] of [
  [120, 105, true],
  [120, 95, true],
  [120, 106, false],
  [120, 94, false],
  [120, 180, false],
  [null, 100, false],
  [120, null, false],
]) {
  const tr = createSessionTracker({ running: null });
  tr.push({ state: 'running', remainingSec: before }, at(0));
  tr.reset();
  tr.push({ state: 'running', remainingSec: after }, at(20));
  assert.equal(
    tr.push({ state: 'done', remainingSec: 0 }, at(200)).startedAt.getTime(),
    at(same ? 0 : 20).getTime(),
    `${before} rồi ${after}`,
  );
}
// Cắm lại thấy máy đã nghỉ: phiên chạy sau đó là phiên mới.
{
  const tr = createSessionTracker({ running: null });
  tr.push({ state: 'running', remainingSec: 60 }, at(0));
  tr.reset();
  tr.push({ state: 'idle', remainingSec: null }, at(5));
  tr.push({ state: 'running', remainingSec: 50 }, at(10));
  assert.equal(tr.push({ state: 'done', remainingSec: 0 }, at(60)).durationSec, 50);
}
// Mốc chỉ dùng cho thời điểm nằm trong phiên đang nhớ.
{
  const memory = { running: null };
  createSessionTracker(memory).push({ state: 'running', remainingSec: 60 }, at(10));
  assert.equal(runningStartAt(at(9).toISOString(), memory), null);
  assert.equal(runningStartAt(at(16).toISOString(), memory), null);
  assert.equal(runningStartAt(at(11).toISOString(), memory), at(10).toISOString());
}
console.log('session-tracker.test: ok');
