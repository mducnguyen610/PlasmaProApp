// Chạy: node src/lib/announce.test.ts
import assert from 'node:assert/strict';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { createAnnouncer } from './announce.ts';

function setup() {
  const said: string[] = [];
  let pending: (() => void) | undefined;
  const a = createAnnouncer((t) => said.push(t), 400, { set: (run) => (pending = run), clear: () => { pending = undefined; } });
  return { a, said, tick: () => { const run = pending; pending = undefined; run?.(); } };
}

// Nội dung có sẵn khi mở màn không đọc. Nội dung mới được đọc một lần.
{
  const { a, said, tick } = setup();
  a.update('Đưa tem vào khung'); tick();
  assert.deepEqual(said, []);
  a.update('Giữ yên'); tick(); a.update('Giữ yên'); tick();
  assert.deepEqual(said, ['Giữ yên']);
}
// Đổi liên tiếp trong thời gian chờ: chỉ đọc câu cuối. Quay về câu vừa đọc thì không lặp.
{
  const { a, said, tick } = setup();
  a.update(null); a.update('Sau 3 giây'); a.update('Sau 2 giây'); a.update('Đã chụp'); tick();
  assert.deepEqual(said, ['Đã chụp']);
  a.update('Giữ yên'); a.update('Đã chụp'); tick();
  assert.deepEqual(said, ['Đã chụp']);
}
// Lỗi ô nhập: hiện, tắt, rồi hiện lại cùng câu thì đọc lại. Tắt trước khi kịp đọc thì không đọc.
{
  const { a, said, tick } = setup();
  a.update(undefined); a.update('Chưa nhập ngày'); tick();
  a.update(''); tick(); a.update('Chưa nhập ngày'); tick();
  assert.deepEqual(said, ['Chưa nhập ngày', 'Chưa nhập ngày']);
  a.update('Ngày không hợp lệ'); a.update(null); tick();
  assert.equal(said.length, 2);
}
// Rời màn: hủy câu đang chờ.
{
  const { a, said, tick } = setup();
  a.update(null); a.update('Mất kết nối'); a.cancel(); tick();
  assert.deepEqual(said, []);
}
console.log('announce.test: đạt');
