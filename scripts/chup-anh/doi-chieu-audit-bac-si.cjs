// Đọc dấu vết do hai kịch bản audit tạo. Mặc định ghi kết quả cho người duyệt.
// --acceptance trả mã lỗi cho tiêu chí chưa đạt. Không đăng ký vào CI.
const fs = require('node:fs'),
  path = require('node:path');
const dir = process.argv[2],
  data = {};
for (const f of ['routes', 'tasks', 'edges', 'matrix', 'stress']) {
  const rows = JSON.parse(fs.readFileSync(path.join(dir, f + '.json')));
  if (rows.some((r) => r.id === 'interrupted')) throw Error('Kịch bản bị ngắt: ' + f);
  data[f] = Object.fromEntries(rows.map((r) => [r.id, r]));
}
const { routes: r, tasks: t, edges: e, stress: s, matrix: m } = data;
const rows = [];
function check(id, issue, want, ok, actual) {
  rows.push({ id, issue, want, status: ok ? 'PASS' : 'FAIL', actual });
}
check(
  'T01',
  'UX01',
  'Phân biệt ba vết bằng thông tin đã lưu trước chụp',
  new Set(t['wounds-3'].names).size === 3,
  'Số nhãn riêng: ' + new Set(t['wounds-3'].names).size,
);
check(
  'T02',
  'UX01',
  'Chọn sẵn chỉ khi có đúng một vết',
  [1, 3, 10, 20].every((n) => t['wounds-' + n].enabledBefore === (n === 1)),
  '1, 3, 10, 20 vết',
);
check(
  'T03',
  'UX03',
  'Bộ chọn còn thao tác được khi location thiếu',
  [s['legacy-null'], s['legacy-undefined']].every((x) => x.controls > 0) &&
    s['missing-location']?.canReview &&
    s['missing-location'].summary.includes('Chưa ghi vị trí'),
  'Số điều khiển: ' + [s['legacy-null'].controls, s['legacy-undefined'].controls].join('/'),
);
check(
  'T04',
  'UX04',
  'Back giữ vết đã lọc',
  e['wound-filter-refresh'].fromBack.includes('Bàn tay'),
  'Giữ tên vết trên chip',
);
check(
  'T05',
  'UX04',
  'Tải lại giữ bộ lọc trong cùng hồ sơ',
  e['wound-filter-refresh'].afterRefresh === 1,
  'Số chip vết còn lại: ' + e['wound-filter-refresh'].afterRefresh,
);
check(
  'T06',
  'UX05',
  'Bảo vệ mô tả chưa lưu khi quay lại',
  e['lost-edit'].warned === true && e['lost-edit'].value === 'Mô tả đang soạn',
  e['lost-edit'].value,
);
const webList = r.R02.summary;
const offersScan = webList.includes('Quét mã bệnh nhân');
const hasWorkFilter = webList.includes('Có báo cáo') && webList.includes('Tái khám');
const asksForCode = r.R02.inputs.some((label) => /mã/i.test(label));
check(
  'T07',
  'UX06',
  'Web mở công việc mà không yêu cầu quét hay nhập mã hồ sơ',
  hasWorkFilter && !offersScan && !asksForCode,
  'Có bộ lọc: ' + hasWorkFilter + ', mời quét: ' + offersScan + ', ô nhập mã: ' + asksForCode,
);
check(
  'T08',
  'UX07',
  'Đổi trang đưa hàng đầu vào vùng nhìn thấy',
  e['page-change'].box.y >= 0 && e['page-change'].box.y < e['page-change'].height,
  'Tọa độ y: ' + Math.round(e['page-change'].box.y),
);
check(
  'T09',
  'UX08',
  'Khi không còn phiên, giải thích cách đăng nhập',
  /Đăng nhập|Chọn vai trò/.test(e['session-cleared'].body),
  e['session-cleared'].body,
);
check(
  'T10',
  'UX06',
  '12 hồ sơ đúng liên kết và quay về đúng trang',
  Array.from({ length: 12 }, (_, i) => t['shift-' + i]).every((x) => x.matches && x.page.includes('2/51')),
  '12 lượt liên tiếp',
);
check(
  'T11',
  'UX01',
  'Tên dài tồn tại trong nội dung bộ chọn',
  s['long-picker'].inText,
  'Khung 320 px; đối chiếu đủ chuỗi',
);
check(
  'T12',
  'UX01',
  'Bấm hai lần chỉ chọn một vết',
  s['double-select'].checked === 1,
  'Số hàng chọn: ' + s['double-select'].checked,
);
check('T13', '—', 'Ảnh hỏng có thao tác thử lại', e['image-error'].text.includes('Thử lại'), 'Ảnh trả 404');
check(
  'T14',
  '—',
  'Tab giữ focus trong modal sau khi mở ổn định và Esc đóng',
  Object.values(e)
    .filter((x) => x.sequence)
    .every((x) => x.sequence.every((v) => v.modal) && x.closed),
  '4 bảng × 6 Tab',
);
check(
  'T15',
  'UX09',
  'Không tràn ngang toàn trang trong ma trận CSS',
  Object.values(m).filter((x) => x.z).length === 144 &&
    Object.values(m)
      .filter((x) => x.z)
      .every((x) => x.overflow <= 1),
  '4 danh sách × 9 viewport × 4 mức CSS zoom',
);
check(
  'T16',
  '—',
  'Giữ đủ phần chữ dài trong báo cáo',
  e['long-description'].hasFull,
  e['long-description'].length + ' ký tự',
);
check('T17', '—', 'Chặn tuyến kỹ thuật khi dùng bác sĩ', r.R49.summary.includes('Không có quyền'), r.R49.url);
check(
  'T18',
  '—',
  'Máy có trạng thái rỗng và kết quả tìm đúng mã',
  t['no-device'].summary.includes('Không tìm thấy') && t['device-search'].summary.includes('TB-001'),
  'Hai truy vấn liên tiếp',
);
rows.push(
  {
    id: 'T19',
    issue: 'UX02',
    want: 'Quét lại đúng hồ sơ và chặn sai quyền mà bác sĩ không cần biết mã',
    status: 'BLOCKED',
    actual: 'Không có máy Android ghép nối.',
  },
  {
    id: 'T20',
    issue: 'UX01',
    want: 'Bác sĩ lần đầu chọn đúng vết tại giường',
    status: 'NOT RUN',
    actual: 'Chưa có người tham gia.',
  },
);
fs.writeFileSync(path.join(dir, 'cases.json'), JSON.stringify(rows, null, 2));
for (const x of rows) console.log(x.id, x.status, x.actual);
if (process.argv.includes('--acceptance') && rows.some((x) => x.status === 'FAIL')) process.exitCode = 1;
