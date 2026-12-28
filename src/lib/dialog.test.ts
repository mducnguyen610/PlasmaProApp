// node src/lib/dialog.test.ts
import assert from 'node:assert/strict';
import { confirm, confirmDanger, currentDialog, inform, notify, settleDialog, success } from './dialog.ts';

const pop = (ok = false) => {
  const item = currentDialog();
  assert.ok(item);
  settleDialog(item, ok);
  return item;
};
let calls = 0;
confirmDanger('Xóa', '', () => calls++, 'Xóa');
const canceled = pop();
settleDialog(canceled, true);
assert.equal(calls, 0);
confirm('Xác nhận', '', () => {
  calls++;
  success('Đã lưu');
});
const first = pop(true);
settleDialog(first, true);
assert.equal(calls, 1);
notify('Lỗi', 'Chưa lưu được', () => calls++);
inform('Xem chi tiết');
assert.equal(pop().kind, 'success');
assert.equal(pop(true).kind, 'error');
assert.equal(calls, 2);
assert.equal(pop().kind, 'info');
confirm('Kiểm tra', '', async () => {
  throw Error('Thử nghiệm');
});
pop(true);
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(pop().msg, 'Thử nghiệm');
assert.equal(currentDialog(), undefined);
console.log('Đạt: hủy, nhấn hai lần, thứ tự hiển thị, thử lại và lỗi bất đồng bộ');
