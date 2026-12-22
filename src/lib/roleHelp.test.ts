import assert from 'node:assert/strict';

// @ts-ignore TS5097: chạy trực tiếp bằng node.
import * as admin from './adminHelp.ts';
// @ts-ignore TS5097
import { recentAdminActivity } from './adminView.ts';
// @ts-ignore TS5097
import { longDay } from './format.ts';
// @ts-ignore TS5097
import { searchBook, type HelpBook } from './helpBook.ts';
// @ts-ignore TS5097
import * as patient from './patientHelp.ts';

// Sách hướng dẫn của bệnh nhân và quản trị viên: cùng khuôn với bác sĩ, không có liên kết hỏng, nội dung đúng quyền của từng vai trò.
const books: Record<string, HelpBook> = {
  patient: { ...patient, issues: [] }, admin: { ...admin, issues: [] },
};
for (const [role, book] of Object.entries(books)) {
  const ids = Object.keys(book.lessons);
  const grouped = book.groups.flatMap(([, , list]) => list);
  assert.deepEqual([...grouped].sort(), [...ids].sort(), `${role}: mỗi bài nằm trong đúng một nhóm`);
  for (const [from, to] of Object.entries(book.related)) {
    assert.ok(ids.includes(from), `${role}: bài ${from} trong related không tồn tại`);
    for (const id of to) assert.ok(ids.includes(id) && id !== from, `${role}: liên kết ${from} tới ${id} hỏng`);
  }
  for (const [id, x] of Object.entries(book.lessons)) {
    assert.equal(x.quick.length, 3, `${role}/${id}: hướng dẫn ngắn có 3 bước`);
    for (const text of [x.title, x.purpose, x.result, x.note, ...x.quick, ...x.steps]) {
      assert.ok(text.trim(), `${role}/${id}: có dòng trống`);
      assert.doesNotMatch(text, /người bệnh/i, `${role}/${id}: dùng "bệnh nhân"`);
    }
  }
}

const all = (book: HelpBook) => JSON.stringify(book.lessons);
assert.doesNotMatch(all(books.patient), /gán nhãn|khoanh|phân công|duyệt tài khoản|J\/cm|mức năng lượng \d|\d+ (giây|mm)/i, 'Bệnh nhân: không có thao tác của vai trò khác và không có thông số thiết bị');
assert.doesNotMatch(all(books.admin), /lập phác đồ|khoanh vết|ghi cảm giác/i, 'Quản trị viên: không có thao tác lâm sàng');

assert.deepEqual(searchBook(books.admin, 'phan cong').includes('assign'), true, 'Tìm không dấu');
assert.deepEqual(searchBook(books.patient, 'khong co bai nao nhu vay'), []);

const DAY = '2026-12-22';
assert.deepEqual([DAY, '2026-12-23', '2026-12-24', '2026-12-27', '2027-01-04'].map((d) => longDay(d, DAY)),
  ['Hôm nay', 'Ngày mai', 'Thứ năm, 24/12', 'Chủ nhật, 27/12', 'Thứ hai, 04/01/2027']);

const recent = recentAdminActivity({
  devices: [{ id: 'd1' }], deviceLinks: [], deviceEvents: [],
  sessions: [{ sessionId: 's1', deviceId: 'd1', start: '2026-12-20T08:00:00Z' }, { sessionId: 's2', deviceId: 'd1', start: '2026-12-22T08:00:00Z' }],
  syncErrors: [{ id: 'e1', at: '2026-12-21T08:00:00Z', deviceId: 'd1', message: '', resolved: true }],
} as never, 2);
assert.deepEqual(recent.map((x) => x.at), ['2026-12-22T08:00:00Z', '2026-12-21T08:00:00Z'], 'Mới nhất trước, đúng giới hạn');
console.log('roleHelp: đạt');
