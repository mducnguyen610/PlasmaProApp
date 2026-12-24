// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 09/12/2026: kiểm thử "hồ sơ bệnh nhân, hồ sơ vết: phác đồ một chạm, biểu đồ diện tích theo lần khám, lần khám, chọn vị trí".
// Chạy trên bản web tĩnh (expo export -p web), Playwright Chromium, CAMERA GIẢ (y4m), dữ liệu mẫu scripts/du-lieu-ho-so-vet.cjs.
// Không thay cho thử trên máy ảo hay máy thật.
// node scripts/da-bo/kiem-thu-ho-so-vet-phac-do.cjs <baseURL> <thư mục kết quả> <thư mục media có wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('../du-lieu-ho-so-vet.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || '.';
const MEDIA = process.argv[4] || '.';
const SHOTS = path.join(OUT, 'anh');
fs.mkdirSync(SHOTS, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const results = [];
const rec = (id, name, pass, detail = '') => {
  const result = pass ? 'ĐẠT' : 'LỖI';
  results.push({ id, name, result, detail: String(detail).slice(0, 400) });
  console.log(result.padEnd(6), id, name, detail ? `| ${String(detail).slice(0, 300)}` : '');
};

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  p.dialogs = []; p.errors = [];
  p.on('dialog', (d) => { p.dialogs.push(d.message().replace(/\n+/g, ' | ')); d.accept(); });
  p.on('pageerror', (e) => p.errors.push(e.message));
  const vis = (l) => l.locator('visible=true');
  const click = async (l, t = 400) => { await l.click(); await l.page().waitForTimeout(t); };
  const btn = (name) => vis(p.getByRole('button', { name, exact: true })).last();
  const radio = (name) => vis(p.getByRole('radio', { name, exact: true })).first();
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const text = async (id) => (await tid(id).innerText().catch(() => '')).replace(/\s+/g, ' ');
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, src]);
  const go = async (url, t = 1600) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const body = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const shot = (name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  const next = () => click(btn('Tiếp'), 450);
  const path0 = () => decodeURIComponent(new URL(p.url()).pathname + new URL(p.url()).search);
  const login = async (user = 'bacsi') => {
    await go('/', 800);
    await p.evaluate(() => localStorage.removeItem('plasmapro.session.v1'));
    await go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  const score = (n) => vis(p.getByRole('radio', { name: new RegExp(`^${n} điểm:`) })).first();
  const check = (scope, name) => tid(scope).getByRole('checkbox', { name, exact: true }).first();
  const fillAssessment = async () => {
    for (const n of [2, 1, 1, 1, 1, 2, 1]) { await click(score(n), 250); await next(); }
    await click(check('chon-da-quanh', 'Phù nề'), 250); await next();
    await click(radio('Ít'), 250); await next();
    await click(check('chon-nhiem-trung', 'Không ghi nhận'), 250); await next();
    await click(radio('3'), 250); await next();
    await click(radio('Chưa đủ thông tin'), 250); await next();
    await click(radio('Bác sĩ thăm khám'), 250); await next();
    await click(radio('Tiếp tục theo dõi'), 250); await next();
    await click(vis(p.getByRole('radio', { name: /^Sau 7 ngày/ })).first(), 250); await next();
    await click(radio('Không'), 250);
  };
  const shoot = async () => {
    await click(btn('Mở camera'), 1500);
    let on = false;
    for (let i = 0; i < 30 && !on; i++) { await p.waitForTimeout(500); on = await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count() > 0; }
    if (on) await click(btn('Chụp ảnh'), 3000);
    return on;
  };
  const card = (code) => vis(p.locator(`[data-testid="the-vet-${code}"]`)).first();
  const planBtn = (code, name) => card(code).locator(`[data-testid="the-phac-do-${code}"]`).getByRole('button', { name, exact: true });
  const reseed = async () => { await patch(seed(TODAY)); };

  await login();
  await reseed();

  // ===== 1. Hồ sơ bệnh nhân =====
  await go('/patients/p-3', 1800);
  let t = await body();
  rec('HS-01', 'Hồ sơ mở tab Vết thương mặc định, có ba tab Vết thương, Lần khám, Quản lý', await vis(p.getByRole('tab', { name: 'Vết thương' })).count() + await vis(p.getByText('Vết thương', { exact: true })).count() > 0 && /Lần khám/.test(t) && /Quản lý/.test(t) && /Vết thương \(2\)/.test(t), t.slice(0, 160));
  rec('HS-02', 'Dòng "Khám gần nhất · dd/mm/yyyy lúc 15:10" (lượt chiều)', new RegExp(`Khám gần nhất · ${TODAY.slice(8, 10)}/${TODAY.slice(5, 7)}/${TODAY.slice(0, 4)} lúc 15:10`).test(await text('kham-gan-nhat')), await text('kham-gan-nhat'));
  rec('HS-03', 'Báo cáo chờ xem hiện gần đầu trang, chạm mở tab Quản lý', /1 báo cáo của bệnh nhân cần xem/.test(await text('bao-cao-can-xem')), await text('bao-cao-can-xem'));
  const c1 = (await card('VT01').innerText()).replace(/\s+/g, ' ');
  const c2 = (await card('VT02').innerText()).replace(/\s+/g, ' ');
  rec('HS-04', 'Thẻ VT01: vị trí, mã, lần khám gần nhất; thẻ phác đồ "Phác đồ 01 · Đang áp dụng · Phiên bản 2 · Buổi kế tiếp … lúc 08:30" và nút Xem phác đồ', /mu bàn tay/.test(c1) && /VT01 · Khám \d\d\/\d\d lúc 15:10/.test(c1) && /Phác đồ 01/.test(c1) && /Đang áp dụng · Phiên bản 2/.test(c1) && /Buổi kế tiếp · \d\d\/\d\d lúc 08:30/.test(c1) && /Xem phác đồ/.test(c1), c1.slice(0, 220));
  rec('HS-05', 'Thẻ VT02: "Chưa có phác đồ / Vết VT02" và nút Tạo phác đồ', /Chưa có phác đồ/.test(c2) && /Vết VT02/.test(c2) && /Tạo phác đồ/.test(c2), c2.slice(0, 200));
  await shot('HS-01-ho-so-390');
  await click(tid('bao-cao-can-xem'), 800);
  rec('HS-06', 'Chạm báo cáo: sang tab Quản lý, thấy báo cáo chưa xử lý', /the=quan-ly/.test(p.url()) && await vis(p.locator('[data-testid="bao-cao-chua-xu-ly"]')).count() > 0, p.url());
  await click(vis(p.getByText('Lần khám', { exact: true })).first(), 800);
  t = await body();
  rec('HS-07', 'Tab Lần khám: lượt LK02 (15:10, VT01) và LK01 (09:00, VT01 và VT02), mới trước', /15:10 · LK02/.test(t) && /09:00 · LK01/.test(t) && t.indexOf('LK02') < t.indexOf('LK01') && /VT01 \(1 ảnh\) · VT02 \(1 ảnh\)/.test(t), t.slice(t.indexOf('Lần khám ('), t.indexOf('Lần khám (') + 260));
  await shot('HS-07-tab-lan-kham');

  // ===== 2. Một chạm từ thẻ vết =====
  await go('/patients/p-3', 1600);
  await click(planBtn('VT01', 'Xem phác đồ'), 1600);
  rec('PD-01', 'Một chạm từ thẻ VT01 mở đúng phác đồ (plan-detail/pr-3)', /\/plan-detail\/pr-3/.test(p.url()) && /Phác đồ 01/.test(await body()), p.url());
  t = await body();
  rec('PD-02', 'Chi tiết phác đồ: lịch, phiên bản, trạng thái bệnh nhân xác nhận, thao tác được phép', /Lịch điều trị/.test(t) && /Lịch sử thay đổi/.test(t) && /Bệnh nhân xác nhận đã đọc Chưa xác nhận/.test(t) && /Đổi thông số/.test(t) && /Tạm dừng, gia hạn hoặc kết thúc/.test(t), '');
  await go('/patients/p-3', 1600);
  await click(planBtn('VT02', 'Tạo phác đồ'), 1600);
  rec('PD-03', 'Một chạm từ thẻ VT02 mở biểu mẫu tạo phác đồ đã điền sẵn hồ sơ và vết (patientId=p-3, woundId=w-4)', /\/plan\/p-3\?woundId=w-4/.test(path0()) && /Tạo phác đồ mới/.test(await body()) && /VT02/.test(await body()), path0());
  await shot('PD-03-tao-phac-do-vt02');
  // Lưu nháp, thoát, mở lại.
  const titleField = vis(p.getByPlaceholder(/Phác đồ/)).first();
  const hasTitle = await titleField.count();
  if (hasTitle) await titleField.fill('Phác đồ VT02 nháp');
  await click(vis(p.getByRole('button', { name: /Lưu nháp phác đồ/ })).first(), 900);
  let s = await store();
  rec('PD-04', 'Lưu nháp: một bản nháp cho đúng VT02 (w-4), không tạo phiên bản phác đồ', (s.planDrafts || []).length === 1 && s.planDrafts[0].woundId === 'w-4' && s.plans.filter((x) => x.patientId === 'p-3').length === 2, JSON.stringify((s.planDrafts || []).map((x) => [x.woundId, x.form.title])));
  await go('/patients/p-3', 1600);
  const c2b = (await card('VT02').innerText()).replace(/\s+/g, ' ');
  const c1b = (await card('VT01').innerText()).replace(/\s+/g, ' ');
  rec('PD-05', 'Thoát ra hồ sơ: VT02 hiện "Tiếp tục bản nháp"; VT01 không đổi (vẫn Xem phác đồ, Phiên bản 2)', /Tiếp tục bản nháp/.test(c2b) && /Xem phác đồ/.test(c1b) && /Phiên bản 2/.test(c1b) && !/nháp/i.test(c1b.replace('Phiếu đánh giá nháp', '')), `${c2b.slice(0, 120)} || ${c1b.slice(0, 80)}`);
  await click(planBtn('VT02', 'Tiếp tục bản nháp'), 1600);
  const reopened = hasTitle ? await vis(p.getByPlaceholder(/Phác đồ/)).first().inputValue() : '(không có ô tên)';
  rec('PD-06', 'Mở lại bản nháp: vẫn VT02, giữ giá trị đã nhập', /woundId=w-4/.test(path0()) && /VT02/.test(await body()) && (!hasTitle || reopened === 'Phác đồ VT02 nháp') && /Nháp lưu lúc/.test(await body()), `${path0()} | ${reopened}`);
  s = await store();
  rec('PD-07', 'VT01 không đổi sau khi lưu nháp VT02 (2 phiên bản, đang áp dụng phiên bản 2)', s.plans.filter((x) => x.woundId === 'w-3').length === 2 && s.plans.find((x) => x.id === 'pl-3b').status === 'active', '');

  // ===== 3. Hồ sơ vết =====
  await go('/wounds/w-3', 1800);
  const y = async (id) => (await tid(id).boundingBox())?.y ?? -1;
  const order = [await y('tong-quan-vet'), await y('the-phac-do-VT01'), await y('dien-bien-dien-tich'), await y('the-lich-su-lan-kham')];
  rec('VT-01', 'Thứ tự đầu hồ sơ vết: mã BN và vị trí → phác đồ → biểu đồ diện tích → lịch sử lần khám', order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), order.join(' < '));
  t = await text('tong-quan-vet');
  rec('VT-02', 'Tổng quan: "BN003 · VT01" và vị trí', /BN003 · VT01/.test(t) && /mu bàn tay/.test(t), t.slice(0, 120));
  const links = await text('lien-ket-lan-do');
  rec('VT-03', 'Biểu đồ: sáng và chiều là hai điểm riêng (LK01 · 09:00, LK02 · 15:10); lần chưa đo ghi "Chưa có số đo", không thành 0', /LK01 · 09:00/.test(links) && /LK02 · 15:10/.test(links) && /Chưa có số đo/.test(links), links);
  await shot('VT-01-ho-so-vet-390');
  await click(tid('lan-do-LK01'), 1500);
  rec('VT-04', 'Chạm LK01 mở đúng ảnh gốc của lượt sáng (IMG9101)', /\/images\/IMG9101/.test(p.url()), p.url());
  await go('/wounds/w-3', 1800);
  await click(tid('lan-do-LK02'), 1500);
  rec('VT-05', 'Chạm LK02 mở đúng ảnh gốc của lượt chiều (IMG9103)', /\/images\/IMG9103/.test(p.url()), p.url());
  await go('/wounds/w-3', 1800);
  const pt = vis(p.locator('[data-testid="diem-dien-tich-LK02"]')).first();
  if (await pt.count()) { await click(pt, 1500); }
  rec('VT-06', 'Chạm điểm LK02 trên biểu đồ mở ảnh IMG9103', /\/images\/IMG9103/.test(p.url()), p.url());
  await go('/wounds/w-3', 1800);
  await click(vis(p.getByText(/Ảnh ngoài lần khám \(2\)/)).first(), 600);
  t = await text('anh-ngoai-lan-kham');
  rec('VT-07', 'Ảnh ngoài lần khám: bệnh nhân gửi (1) và ảnh cũ chưa xác định lần khám (1), tách khỏi biểu đồ', /Bệnh nhân gửi từ nhà \(1\)/.test(t) && /Chưa xác định lần khám \(1\)/.test(t), t.slice(0, 200));
  await shot('VT-07-anh-ngoai-lan-kham');
  t = await body();
  rec('VT-08', 'Đánh giá vẫn ở thẻ Đánh giá: biểu đồ PWAT, Thêm đánh giá mới', await (async () => { await click(vis(p.getByText('Đánh giá', { exact: true })).first(), 800); const x = await body(); return /Diễn biến điểm PWAT/.test(x) && /Thêm đánh giá mới/.test(x); })(), '');
  await go('/wounds/w-4', 1800);
  rec('VT-09', 'VT02 chỉ có lần khám chưa đo: biểu đồ ghi "Chưa có số đo", không vẽ 0', /Chưa có số đo/.test(await text('lien-ket-lan-do')) && (await p.locator('[data-testid^="diem-dien-tich-"]').count()) === 0, await text('lien-ket-lan-do'));

  // ===== 4. Lần khám =====
  await go('/visits/V-S?patientId=p-3', 1600);
  t = await body();
  rec('LK-01', 'Lượt sáng LK01 nhóm ảnh theo vết: VT01 và VT02 tách riêng, số đo đại diện truy về ảnh', await tid('nhom-vet-VT01').count() && await tid('nhom-vet-VT02').count() && /Từ ảnh IMG9101/.test(await text('so-do-dai-dien-VT01')) && /Chưa có số đo/.test(await text('so-do-dai-dien-VT02')), '');
  await shot('LK-01-luot-sang-hai-vet');
  await go('/visits/V-S?patientId=p-3&woundId=w-3', 1600);
  rec('LK-02', 'Mở từ VT01: chỉ ảnh và số đo của VT01', await tid('nhom-vet-VT01').count() === 1 && await vis(p.locator('[data-testid="nhom-vet-VT02"]')).count() === 0 && /Chỉ ảnh và số đo của VT01/.test(await body()), '');
  // Thêm ảnh vào lượt sáng.
  const before = await store();
  await click(btn('Thêm ảnh vào lần khám này'), 1800);
  rec('LK-03', 'Nút "Thêm ảnh vào lần khám này" mở luồng chụp kèm mã lượt, màn chụp báo đúng lượt LK01', /visitId=V-S/.test(path0()) && /LK01 · 09:00/.test(await text('ngu-canh-chup')), `${path0()} | ${await text('ngu-canh-chup')}`);
  // 09/12/2026 (luồng chụp từng bước): chụp xong sang Phân loại; vết đã đóng bỏ đánh dấu, đo; Đánh giá rồi Lưu ảnh và đánh giá.
  const on = await shoot(); await p.waitForTimeout(2500);
  await click(tid('khung-closed'), 400); await next();
  await fillAssessment(); await next();
  await click(btn('Lưu ảnh và đánh giá'), 2800);
  const after = await store();
  const added = after.images.find((i) => !before.images.some((x) => x.id === i.id));
  rec('LK-04', 'Thêm ảnh vào lượt sáng: ảnh mới mang mã V-S, không tạo lượt thứ ba (vẫn 2 bản ghi lượt)', on && !!added && added.visitId === 'V-S' && added.woundId === 'w-3' && (after.visits || []).length === 2, JSON.stringify({ on, id: added?.id, visit: added?.visitId, visits: (after.visits || []).length }));
  await go('/wounds/w-3', 1800);
  rec('LK-05', 'Số lần khám có mã của VT01 không tăng (LK01, LK02), LK01 vẫn lấy số đo 8,0 từ IMG9101', /LK01 · 09:00/.test(await text('lien-ket-lan-do')) && !/LK03/.test(await text('lien-ket-lan-do')) && /09:00 · LK01 2 ảnh/.test(await text('lich-su-lan-kham').then((x) => x.replace(/ · \d phiếu/, ''))), await text('lich-su-lan-kham'));
  // Bắt đầu lần khám mới: luồng chụp báo lượt mới LK03.
  await click(btn('Bắt đầu lần khám'), 1600);
  rec('LK-06', '"Bắt đầu lần khám" mở luồng chụp không kèm mã lượt, báo sẽ bắt đầu lượt mới LK03', !/visitId/.test(path0()) && /LK03 \(lần khám mới\)/.test(await text('ngu-canh-chup')), await text('ngu-canh-chup'));

  // ===== 5. Chọn vị trí =====
  await reseed();
  await go('/wound-new/p-3', 1600);
  await click(radio('Chi trên'), 300); await click(radio('Bàn tay'), 300); await click(radio('Trái'), 400);
  t = await body();
  rec('VI-01', 'Chọn Chi trên · Bàn tay · Trái: hiện trùng vị trí với VT01, có lối "Mở VT01" và nút "Tạo mã vết mới"', /Vị trí này đã có VT01/.test(t) && await vis(p.getByRole('button', { name: 'Mở vết cũ VT01' })).count() > 0 && await btn('Tạo mã vết mới').count() > 0, '');
  await shot('VI-01-trung-vi-tri');
  await click(btn('Tạo mã vết mới'), 600);
  rec('VI-02', 'Trùng vị trí mà chưa có mô tả: không tạo, báo cần mô tả phân biệt', /nhập mô tả để phân biệt vết mới/.test(await body()) && (await store()).wounds.filter((w) => w.patientId === 'p-3').length === 2, '');
  await vis(p.getByPlaceholder(/mu bàn tay/)).first().fill('lòng bàn tay');
  await click(btn('Tạo mã vết mới'), 1600);
  s = await store();
  const nw = s.wounds.find((w) => w.patientId === 'p-3' && w.code === 'VT03');
  rec('VI-03', 'Có mô tả: tạo VT03 "Chi trên · Bàn tay · Trái · lòng bàn tay", lưu mã vị trí, mở hồ sơ vết mới', !!nw && nw.location === 'Chi trên · Bàn tay · Trái · lòng bàn tay' && nw.locationCode?.site === 'hand' && /\/wounds\//.test(p.url()), JSON.stringify(nw && { l: nw.location, c: nw.locationCode }));
  await go('/patients/p-3', 1500);
  await click(vis(p.getByRole('button', { name: 'Mở vết cũ VT01' })).first().or(card('VT01').locator('[data-testid="dong-vet"]')).first(), 1200);
  await go('/wound-new/p-3', 1500);
  await click(radio('Chi trên'), 300); await click(radio('Bàn tay'), 300); await click(radio('Trái'), 400);
  await click(vis(p.getByRole('button', { name: 'Mở vết cũ VT01' })).first(), 1500);
  rec('VI-04', '"Mở VT01" mở vết cũ thay vì tạo vết mới', /\/wounds\/w-3/.test(p.url()), p.url());
  await go('/wound-edit/w-3', 1500);
  rec('VI-05', 'Sửa vị trí dùng cùng bộ chọn (sơ đồ cơ thể + danh sách), giữ mô tả cũ', await tid('chon-vi-tri-so-do').count() > 0 && await vis(p.getByPlaceholder(/mu bàn tay/)).first().inputValue() === 'mu bàn tay', '');
  rec('VI-06', 'Ghi chú trái/phải theo người bệnh', /Trái, phải tính theo người bệnh/.test(await body()), '');

  // ===== 6. Màn hẹp, tên vị trí dài =====
  await reseed();
  await patch(`d.wounds = d.wounds.map((w) => w.id === 'w-4' ? { ...w, location: 'Chi dưới · Cẳng chân · Phải · mặt trước ngoài, cách mắt cá ngoài khoảng năm xăng-ti-mét, sát bờ xương chày' } : w); return d;`);
  for (const W of [360, 390]) {
    await p.setViewportSize({ width: W, height: 800 });
    await go('/patients/p-3', 1600);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const boxes = [];
    for (const [code, name] of [['VT01', 'Xem phác đồ'], ['VT02', 'Tạo phác đồ']]) {
      const l = planBtn(code, name); await l.scrollIntoViewIfNeeded(); boxes.push(await l.boundingBox());
    }
    rec(`MH-${W}`, `Rộng ${W} px, vị trí dài: không tràn ngang, nút phác đồ đủ vùng chạm (≥ 44 px) và nằm trong màn`, overflow <= 0 && boxes.every((bx) => bx && bx.height >= 44 && bx.width >= 44 && bx.x >= 0 && bx.x + bx.width <= W), JSON.stringify({ overflow, boxes: boxes.map((bx) => bx && [Math.round(bx.x), Math.round(bx.width), Math.round(bx.height)]) }));
    await p.setViewportSize({ width: W, height: 1500 });
    await go('/patients/p-3', 1400); await shot(`MH-${W}-ho-so`);
    await go('/wounds/w-4', 1400); await shot(`MH-${W}-ho-so-vet-ten-dai`);
    await click(planBtn('VT02', 'Tạo phác đồ').or(vis(p.getByRole('button', { name: 'Tạo phác đồ' }))).first(), 1400).catch(() => {});
  }
  await p.setViewportSize({ width: 390, height: 844 });

  // ===== 7. Vai trò =====
  await reseed();
  await patch(`d.patients = d.patients.map((x) => x.id === 'p-3' ? { ...x, archivedAt: '${TODAY}T03:00:00.000Z', archivedBy: 'u-bs1', archiveReason: 'Kiểm thử' } : x); d.devices = d.devices.map((x) => x.patientId === 'p-3' ? { ...x, patientId: undefined } : x); return d;`);
  await go('/patients/p-3', 1600);
  t = await body();
  rec('VT-10', 'Hồ sơ lưu trữ: chỉ xem, không có Tạo phác đồ, Thêm vết thương; VT01 vẫn Xem phác đồ', !/Tạo phác đồ/.test(t) && !/Thêm vết thương/.test(t) && /Xem phác đồ/.test(t), '');
  await reseed();
  await login('bacsi2');
  await go('/patients/p-3', 1600);
  t = await body();
  rec('VT-11', 'Bác sĩ khác: thấy phác đồ đang áp dụng, không có nút tạo, không thấy nháp', /Xem phác đồ/.test(t) && !/Tạo phác đồ/.test(t) && !/Tiếp tục bản nháp/.test(t), '');
  await login('benhnhan');
  await go('/wounds/w-1', 1800);
  t = await body();
  rec('BN-01', 'Bệnh nhân: thẻ phác đồ của đúng vết, nút Xem phác đồ, không có nút tạo', /Xem phác đồ/.test(t) && !/Tạo phác đồ/.test(t), '');
  await click(vis(p.getByRole('button', { name: 'Xem phác đồ', exact: true })).first(), 1600);
  rec('BN-02', 'Bệnh nhân mở phác đồ của đúng vết (woundId=w-1), xem lịch', /\/plan\/p-1\?woundId=w-1/.test(path0()) && /LỊCH THEO GIAI ĐOẠN/.test(await body()), path0());
  await shot('BN-02-benh-nhan-phac-do');

  rec('ERR', 'Không có lỗi JavaScript trên trang', p.errors.length === 0, p.errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify({ base: BASE, today: TODAY, results }, null, 2));
  const pass = results.filter((r) => r.result === 'ĐẠT').length;
  console.log(`\n${pass}/${results.length} đạt`);
  await b.close();
})();
