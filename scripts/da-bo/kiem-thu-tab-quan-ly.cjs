// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 09/12/2026: kiểm thử tab "Quản lý" hồ sơ bệnh nhân và báo cáo mở từ Thông báo, web 390 x 844, dữ liệu du-lieu-tab-quan-ly.cjs.
// node scripts/da-bo/kiem-thu-tab-quan-ly.cjs <baseURL> <thư mục kết quả>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('../du-lieu-tab-quan-ly.cjs');
const BASE = process.argv[2] || 'http://localhost:8102';
const OUT = process.argv[3] || './kiem-thu';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
let cur = null;
const check = async (id, ok, detail = '') => {
  results.push({ id, ok: !!ok, detail });
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${id}${detail ? ` · ${detail}` : ''}`);
  if (!ok && cur) await cur.p.screenshot({ path: path.join(OUT, `loi-${id.split(' ')[0]}.png`) }).catch(() => {});
};

async function session(user) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN' });
  const p = await ctx.newPage();
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (url, t = 1800) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const text = async (id) => (await has(id)) ? (await tid(id).innerText()) : '';
  const hasText = async (t) => (await vis(p.getByText(t, { exact: false })).count()) > 0;
  // Chạm phần đầu hàng (tên mục), không chạm vào chi tiết đã mở.
  const tapRow = async (id) => { const btn = tid(id).locator('[aria-expanded]').first(); await btn.click(); await p.waitForTimeout(400); };
  const expanded = async (id) => (await tid(id).locator('[aria-expanded]').first().getAttribute('aria-expanded')) === 'true';
  const patient = async (pid) => p.evaluate(([k, id]) => JSON.parse(localStorage.getItem(k)).patients.find((x) => x.id === id), [KEY, pid]);
  const report = async (rid) => p.evaluate(([k, id]) => JSON.parse(localStorage.getItem(k)).reports.find((x) => x.id === id), [KEY, rid]);
  const login = async (seedIt) => {
    await go('/', 800);
    await p.evaluate(() => localStorage.removeItem('plasmapro.session.v1'));
    if (seedIt) await p.evaluate(([k]) => localStorage.removeItem(k), [KEY]);
    await go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
    if (seedIt) await p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, seed()]);
  };
  cur = { p };
  return { b, p, go, tid, has, text, hasText, tapRow, expanded, patient, report, login };
}

(async () => {
  // A. Bác sĩ phụ trách, BN003 (có máy, có tài khoản, có báo cáo chờ).
  let s = await session('bacsi');
  await s.login(true);
  await s.go('/patients/p-3?the=quan-ly', 2000);
  const rows = ['hang-thiet-bi', 'hang-tai-khoan', 'hang-luu-tru'];
  const ys = [];
  for (const r of rows) ys.push((await s.tid(r).boundingBox())?.y ?? -1);
  await check('A-01 ba hàng đúng thứ tự Thiết bị, Tài khoản liên kết, Lưu trữ hồ sơ', ys.every((y) => y > 0) && ys[0] < ys[1] && ys[1] < ys[2], ys.join(','));
  const seg = await s.p.getByRole('tab', { name: 'Quản lý' }).or(s.p.getByRole('button', { name: 'Quản lý' })).last().boundingBox().catch(() => null);
  // 15/12/2026: thẻ "Thông tin bệnh nhân" là thẻ đầu tiên của tab Quản lý (theo mẫu), ba hàng chức năng nằm sau.
  const yInfo = (await s.tid('the-thong-tin-bn').boundingBox())?.y ?? -1;
  const gap = seg ? yInfo - (seg.y + seg.height) : -1;
  await check('A-02 thẻ đầu (Thông tin bệnh nhân) nằm ngay dưới thanh tab, trước ba hàng (không có khối nào xen giữa)', gap >= 0 && gap < 60 && yInfo < ys[0] && !(await s.has('bao-cao-can-xem')), `khoảng cách ${Math.round(gap)} px`);
  await check('A-03 dòng trạng thái lấy đúng dữ liệu BN003', /1 thiết bị liên kết/.test(await s.text('hang-thiet-bi')) && /Đã liên kết tài khoản bệnh nhân/.test(await s.text('hang-tai-khoan')) && /Hồ sơ đang theo dõi/.test(await s.text('hang-luu-tru')));
  await check('A-04 mặc định thu gọn cả ba hàng', !(await s.expanded('hang-thiet-bi')) && !(await s.expanded('hang-tai-khoan')) && !(await s.expanded('hang-luu-tru')) && !(await s.has('chi-tiet-thiet-bi')));
  await check('A-05 không còn nhóm "Báo cáo cần xử lý" và dòng "Không có báo cáo"', !(await s.hasText('Báo cáo cần xử lý')) && !(await s.hasText('Không có báo cáo')) && !(await s.has('bao-cao-chua-xu-ly')) && !(await s.has('bao-cao-can-xu-ly')));
  await s.tapRow('hang-thiet-bi');
  await check('A-06 chạm Thiết bị: mở chi tiết ngay bên dưới (mã máy, lịch sử, thu hồi)', (await s.expanded('hang-thiet-bi')) && /TB-003/.test(await s.text('chi-tiet-thiet-bi')) && /Thu hồi TB-003/.test(await s.text('chi-tiet-thiet-bi')));
  await s.tapRow('hang-thiet-bi');
  await check('A-07 chạm lại Thiết bị: thu gọn', !(await s.expanded('hang-thiet-bi')) && !(await s.has('chi-tiet-thiet-bi')));
  await s.tapRow('hang-tai-khoan');
  await check('A-08 mở Tài khoản liên kết: tên đăng nhập, Đã kích hoạt, đồng ý dữ liệu', /@benhnhan3/.test(await s.text('chi-tiet-tai-khoan')) && /Đã kích hoạt/.test(await s.text('chi-tiet-tai-khoan')) && /Đồng ý dùng dữ liệu/.test(await s.text('chi-tiet-tai-khoan')));
  await s.tapRow('hang-tai-khoan');
  await check('A-09 chạm lại Tài khoản liên kết: thu gọn', !(await s.has('chi-tiet-tai-khoan')));
  const before = await s.patient('p-3');
  await s.tapRow('hang-luu-tru');
  const afterOpen = await s.patient('p-3');
  await check('A-10 mở Lưu trữ hồ sơ chỉ hiện chi tiết, không mở hộp xác nhận, không đổi trạng thái', (await s.has('chi-tiet-luu-tru')) && !(await s.has('hop-luu-tru')) && !afterOpen.archivedAt && JSON.stringify(before) === JSON.stringify(afterOpen));
  await check('A-11 BN003 đang giữ máy: nút Lưu trữ bị khóa, nêu lý do', /Thu hồi máy/.test(await s.text('chi-tiet-luu-tru')));
  await s.tapRow('hang-luu-tru');
  await check('A-12 chạm lại Lưu trữ hồ sơ: thu gọn, trạng thái vẫn đang theo dõi', !(await s.has('chi-tiet-luu-tru')) && !(await s.patient('p-3')).archivedAt && /Hồ sơ đang theo dõi/.test(await s.text('hang-luu-tru')));

  // B. BN004 chưa liên kết.
  await s.go('/patients/p-4?the=quan-ly', 2000);
  await check('B-01 BN004: Chưa liên kết thiết bị, Chưa liên kết tài khoản', /Chưa liên kết thiết bị/.test(await s.text('hang-thiet-bi')) && /Chưa liên kết tài khoản/.test(await s.text('hang-tai-khoan')));
  await s.tapRow('hang-thiet-bi');
  await check('B-02 BN004 mở Thiết bị: chưa giữ máy, nêu điều kiện giao máy', /chưa giữ máy/.test(await s.text('chi-tiet-thiet-bi')) && /phác đồ/.test(await s.text('chi-tiet-thiet-bi')));
  await s.tapRow('hang-tai-khoan');
  await check('B-03 BN004 mở Tài khoản: có nút Cấp mã kích hoạt cho bác sĩ phụ trách', /Cấp mã kích hoạt/.test(await s.text('chi-tiet-tai-khoan')));
  await s.tapRow('hang-luu-tru');
  await check('B-04 BN004 mở Lưu trữ: chưa lưu trữ, hộp xác nhận chưa mở', !(await s.patient('p-4')).archivedAt && !(await s.has('hop-luu-tru')));
  await s.tid('chi-tiet-luu-tru').getByRole('button', { name: /Lưu trữ hồ sơ/ }).first().click(); await s.p.waitForTimeout(700);
  await check('B-05 bấm nút Lưu trữ hồ sơ mới mở luồng xác nhận hiện có, hồ sơ chưa đổi', (await s.has('hop-luu-tru')) && !(await s.patient('p-4')).archivedAt);

  // C. Thông báo: báo cáo mở đúng bệnh nhân và báo cáo.
  await s.go('/notifications', 2000);
  const row = await s.text('tb-bao-cao-r-lk-1');
  await check('C-01 Thông báo có báo cáo bất thường của BN003 (VT02, 08:45 09/12/2026)', /BN003/.test(row) && /VT02/.test(row) && /08:45 09\/12\/2026/.test(row), row.replace(/\n/g, ' | '));
  await s.tid('tb-bao-cao-r-lk-1').click(); await s.p.waitForTimeout(1500);
  await check('C-02 chạm thông báo mở /reports/r-lk-1, đúng mã BN003 và nội dung', /\/reports\/r-lk-1/.test(s.p.url()) && (await s.has('bao-cao-r-lk-1')) && (await s.hasText('Hồ sơ BN003')) && (await s.hasText('đau tăng ở gót chân trái')), s.p.url());
  await check('C-03 báo cáo nêu vết liên quan và mở được', /VT02/.test(await s.text('mo-vet-thuong')));
  await s.tid('mo-vet-thuong').click(); await s.p.waitForTimeout(1500);
  await check('C-04 chạm vết liên quan mở hồ sơ VT02', /\/wounds\/w-4/.test(s.p.url()), s.p.url());
  await s.go('/reports/r-lk-2', 1500);
  await check('C-05 báo cáo sự cố máy nêu thiết bị liên quan TB-003', /TB-003/.test(await s.text('mo-thiet-bi')));
  let banner = 0;
  for (const t of ['vet', 'lan-kham', 'quan-ly']) { await s.go(`/patients/p-3?the=${t}`, 1500); if ((await s.has('bao-cao-can-xem')) || (await s.hasText('báo cáo cần xử lý'))) banner++; }
  await check('C-06 hồ sơ BN003 không còn dải "báo cáo cần xử lý" ở cả ba tab (lối vào báo cáo là Thông báo)', banner === 0, `${banner} tab còn dải`);
  await s.go('/reports/r-lk-1', 1500);
  await s.p.getByRole('button', { name: 'Đánh dấu đã xử lý' }).last().click(); await s.p.waitForTimeout(1000);
  await check('C-07 đánh dấu đã xử lý trên màn báo cáo ghi vào dữ liệu', (await s.report('r-lk-1')).handled === true && (await s.hasText('Đã xử lý')));
  await s.go('/notifications', 1500);
  await check('C-08 báo cáo đã xử lý rời Thông báo', !(await s.has('tb-bao-cao-r-lk-1')));
  await s.b.close();

  // D. Bác sĩ khác (bacsi2) xem BN003: chỉ xem, không có thao tác; không mở được báo cáo.
  s = await session('bacsi2');
  await s.login(true);
  await s.go('/patients/p-3?the=quan-ly', 2000);
  await check('D-01 bác sĩ khác thấy ba hàng với trạng thái', /1 thiết bị liên kết/.test(await s.text('hang-thiet-bi')) && /Lưu trữ hồ sơ/.test(await s.text('hang-luu-tru')));
  await s.tapRow('hang-thiet-bi');
  await check('D-02 bác sĩ khác mở Thiết bị: không có nút Thu hồi/Giao', !/Thu hồi|Giao TB/.test(await s.text('chi-tiet-thiet-bi')) && /Chỉ bác sĩ phụ trách/.test(await s.text('chi-tiet-thiet-bi')));
  await s.tapRow('hang-tai-khoan');
  await check('D-03 bác sĩ khác mở Tài khoản: không thấy tên đăng nhập, không cấp mã', !/@benhnhan3|Cấp mã/.test(await s.text('chi-tiet-tai-khoan')));
  await s.tapRow('hang-luu-tru');
  await check('D-04 bác sĩ khác mở Lưu trữ: không có nút Lưu trữ/Khôi phục', (await s.tid('chi-tiet-luu-tru').getByRole('button', { name: /^Lưu trữ hồ sơ$|Khôi phục/ }).count()) === 0 && /Chỉ bác sĩ phụ trách/.test(await s.text('chi-tiet-luu-tru')));
  await s.go('/reports/r-lk-1', 1500);
  await check('D-05 bác sĩ khác mở đường dẫn báo cáo: Không có quyền', (await s.hasText('Không có quyền')) && !(await s.has('bao-cao-r-lk-1')));
  await s.go('/notifications', 1500);
  await check('D-06 Thông báo của bác sĩ khác không có báo cáo BN003', !(await s.has('tb-bao-cao-r-lk-1')));
  await s.b.close();

  const pass = results.filter((r) => r.ok).length;
  console.log(`\nKết quả: ${pass}/${results.length} đạt`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify({ base: BASE, pass, total: results.length, results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})().catch(async (e) => { console.error(e); if (cur) await cur.p.screenshot({ path: path.join(OUT, 'loi-ngoai-le.png') }).catch(() => {}); process.exit(2); });
