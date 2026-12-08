// 05/12/2026: kiểm thử cập nhật vai trò bác sĩ trên master (nhánh feat/bac-si-quan-ly-theo-ma):
// Trang chủ 2×2 có ô Thiết bị, "Quản lý bệnh nhân theo mã", hai luồng chụp, ảnh mờ, một bệnh nhân hai vết thương,
// biểu mẫu revPWAT ba trường hợp (đủ 8, thiếu 1, có tiêu chí 0), đánh giá cũ, lọc ảnh theo kiểm chứng, giao và thu hồi máy chỉ hiện mã.
// Chạy trên bản web tĩnh với dữ liệu mô phỏng, Playwright Chromium, CAMERA GIẢ (y4m). Không thay cho thử camera và AR trên điện thoại.
// Chạy: node scripts/kiem-thu-quan-ly-theo-ma.cjs <baseURL> <thư mục kết quả> <thư mục media (wound.y4m, blur.y4m, wound.jpg, blur.png)>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8720';
const OUT = process.argv[3] || '.';
const MEDIA = process.argv[4] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
const rec = (id, name, pass, detail = '') => {
  results.push({ id, name, result: pass ? 'ĐẠT' : 'LỖI', detail: String(detail) });
  console.log(pass ? 'ĐẠT ' : 'LỖI ', id, name, detail ? `| ${detail}` : '');
};
// Họ tên, số điện thoại của ba hồ sơ cũ và nhãn trường định danh trong dữ liệu mô phỏng: không được hiện ở giao diện bác sĩ.
const LEGACY = ['Nguyễn Văn A', 'Phạm Thị B', 'Trần Văn M', '09xx xxx 00', 'Năm sinh', 'Ngày sinh', 'Giới tính', 'Số điện thoại'];

(async () => {
  const launch = (video) => chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, video)}`] });
  const bWound = await launch('wound.y4m');
  const bBlur = await launch('blur.y4m');
  // Dùng chung một ngữ cảnh trình duyệt cho tài khoản bacsi để dữ liệu tạo ở phần trước (localStorage) còn ở phần sau.
  const shared = new Map();
  const newPage = async (b, w = 390, h = 844, own = false) => {
    let ctx = own ? null : shared.get(b);
    if (!ctx) { ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'vi-VN', permissions: ['camera'] }); if (!own) shared.set(b, ctx); }
    const p = await ctx.newPage();
    p.dialogs = []; p.errors = [];
    p.on('dialog', (d) => { p.dialogs.push(`${d.type()}: ${d.message().replace(/\n+/g, ' | ')}`); d.accept(); });
    p.on('pageerror', (e) => p.errors.push(e.message));
    return p;
  };
  const vis = (l) => l.locator('visible=true');
  // 09/12/2026 (luồng chụp từng bước): chụp xong là màn Phân loại; Chọn vết, Hướng đầu, Đường viền, Dài, Rộng là màn riêng;
  // Kiểm chứng rồi Đánh giá trước khi lưu (Lưu ảnh và đánh giá). toOutline, skipLines đi qua các màn mới.
  const click = async (l, t = 350) => { await l.click(); await l.page().waitForTimeout(t); };
  const toOutline = async (p) => {
    await click(vis(p.locator('[data-testid="khung-within"]')).first(), 300);
    await click(vis(p.getByRole('button', { name: 'Tiếp', exact: true })).last(), 450);
    const fb = await vis(p.locator('[data-testid="anh-chon-vet"]')).last().boundingBox();
    await p.mouse.click(fb.x + fb.width * 0.47, fb.y + fb.height * 0.5); await p.waitForTimeout(300);
    await click(vis(p.getByRole('button', { name: 'Tiếp', exact: true })).last(), 450);
    await click(vis(p.getByRole('button', { name: 'Bỏ qua hướng đầu', exact: true })).last(), 500);
  };
  const skipLines = async (p) => {
    await click(vis(p.getByRole('button', { name: 'Bỏ qua đường dài', exact: true })).last(), 400);
    await click(vis(p.getByRole('button', { name: 'Bỏ qua đường rộng', exact: true })).last(), 500);
    // Màn Kiểm chứng (chưa ghi số đo thủ công): Tiếp sang Đánh giá.
    await click(vis(p.getByRole('button', { name: 'Tiếp', exact: true })).last(), 500);
  };
  const saveBtnOf = (p) => vis(p.getByRole('button', { name: 'Lưu ảnh và đánh giá', exact: true })).last();
  const btn = (p, name) => vis(p.getByRole('button', { name, exact: true })).last();
  const radio = (p, name) => vis(p.getByRole('radio', { name, exact: true })).first();
  const check = (p, scope, name) => vis(p.locator(`[data-testid="${scope}"]`)).last().getByRole('checkbox', { name, exact: true }).first();
  const score = (p, n) => vis(p.getByRole('radio', { name: new RegExp(`^${n} điểm:`) })).first();
  const next = (p) => click(btn(p, 'Tiếp'), 450);
  const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const body = (p) => p.evaluate(() => document.body.innerText);
  const text = async (p, id) => (await vis(p.locator(`[data-testid="${id}"]`)).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const go = async (p, url, t = 1500) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const pathOf = (p) => new URL(p.url()).pathname;
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  const login = async (p, user = 'bacsi') => {
    await go(p, '/', 1000);
    if (!(await p.getByPlaceholder('Nhập tên đăng nhập').count())) return; // đã đăng nhập trong ngữ cảnh dùng chung
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  const openAndShoot = async (p) => {
    await click(btn(p, 'Mở camera'), 1500);
    let enabled = false;
    for (let i = 0; i < 30 && !enabled; i++) { await p.waitForTimeout(500); enabled = await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count() > 0; }
    if (enabled) await click(btn(p, 'Chụp ảnh'), 2500);
    return enabled;
  };
  // pwat: 7 giá trị cho 7 tiêu chí đầu (số điểm hoặc 'NA'), tiêu chí 8 (da quanh) chọn "Phù nề" (1 điểm) hoặc "Không có bất thường" (0).
  const fillAssessment = async (p, { pwat = [2, 1, 1, 1, 1, 2, 1], skin = 'Phù nề', progressLabel = 'Chưa đủ thông tin', review = false } = {}) => {
    for (const n of pwat) { await click(n === 'NA' ? radio(p, 'Chưa đủ thông tin để chấm') : score(p, n)); await next(p); }
    await click(check(p, 'chon-da-quanh', skin)); await next(p);
    await click(radio(p, 'Ít')); await next(p);
    await click(check(p, 'chon-nhiem-trung', 'Không ghi nhận')); await next(p);
    await click(radio(p, '3')); await next(p);
    await click(radio(p, progressLabel)); await next(p);
    await click(radio(p, 'Bác sĩ thăm khám')); await next(p);
    await click(radio(p, 'Tiếp tục theo dõi')); await next(p);
    await click(vis(p.getByRole('radio', { name: /^Sau 7 ngày/ })).first()); await next(p);
    await click(radio(p, 'Không'));
    if (review) await next(p);
  };
  const legacyIn = (t) => LEGACY.filter((s) => t.includes(s));
  // Mở mục thu gọn có tiêu đề title nếu nội dung cần (target) chưa hiện.
  const expand = async (p, title, target) => { if (target && await vis(p.getByRole('button', { name: target, exact: true })).count()) return; const t = vis(p.locator(`[aria-expanded="false"]`).filter({ hasText: title })).last(); if (await t.count()) await click(t, 500); };

  let created = {};
  // ================= Trang chủ, menu, thanh dưới =================
  {
    const p = await newPage(bWound); await login(p);
    await go(p, '/doctor');
    const tiles = await vis(p.locator('[data-testid="o-chuc-nang"] [role="button"]')).evaluateAll((els) => els.map((e) => {
      const r = e.getBoundingClientRect(); return { t: e.innerText.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim(), x: Math.round(r.x), y: Math.round(r.y) };
    }));
    const order = tiles.map((t) => t.t);
    const grid = tiles.length === 4 && tiles[0].y === tiles[1].y && tiles[2].y === tiles[3].y && tiles[2].y > tiles[0].y && tiles[0].x === tiles[2].x;
    const camTop = (await p.getByTestId('chup-anh-moi').boundingBox()).y < tiles[0].y;
    const plug = await p.getByTestId('o-devices').locator('svg').count();
    await shot(p, 'M01-trang-chu');
    rec('M01', 'Trang chủ: "Chụp ảnh mới" phía trên; 4 ô 2×2: Hồ sơ bệnh nhân, Hình ảnh / Đánh giá, Thiết bị (biểu tượng phích cắm)',
      grid && camTop && JSON.stringify(order) === JSON.stringify(['Hồ sơ bệnh nhân', 'Hình ảnh', 'Đánh giá', 'Thiết bị']) && plug > 0, JSON.stringify(order));
    await click(p.getByTestId('o-devices'), 1200);
    const devPath = pathOf(p);
    const devBody = await body(p);
    rec('M02', 'Bấm một lần ô Thiết bị mở thẳng màn quản lý thiết bị; danh sách máy hiện "Bệnh nhân đang giữ máy" bằng mã',
      devPath === '/doctor/devices' && /Bệnh nhân đang giữ máy: BN001/.test(devBody) && legacyIn(devBody).length === 0, `${devPath} | ${legacyIn(devBody).join(',')}`);
    const tabs = await vis(p.getByRole('tab')).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.innerText.trim()));
    rec('M03', 'Thanh dưới vai trò bác sĩ dùng cùng bốn mục với Trang chủ', JSON.stringify(tabs.map((t) => t.replace(/,.*$/, '').trim())) === JSON.stringify(['Hồ sơ bệnh nhân', 'Hình ảnh', 'Đánh giá', 'Thiết bị']), JSON.stringify(tabs));
    await shot(p, 'M02-thiet-bi');
    await go(p, '/doctor');
    const bell = await p.getByTestId('chuong-thong-bao').count();
    await click(p.getByTestId('menu-trang-chu').first(), 600);
    const hasSettings = await vis(p.getByTestId('menu-cai-dat')).count();
    const hasFault = await vis(p.getByTestId('menu-may-loi')).count();
    await shot(p, 'M04-menu');
    await click(vis(p.getByTestId('menu-may-loi')).first(), 1200);
    const faultPath = pathOf(p);
    const faultSel = await vis(p.getByRole('radio', { name: /^Lỗi \(/ })).first().getAttribute('aria-checked').catch(() => null);
    await go(p, '/doctor');
    await click(p.getByTestId('menu-trang-chu').first(), 600);
    await click(vis(p.getByTestId('menu-cai-dat')).first(), 1200);
    rec('M04', 'Chuông thông báo giữ nguyên; menu góc phải có Cài đặt (mở /doctor/account) và Máy báo lỗi (mở Thiết bị, lọc Lỗi)',
      bell === 1 && hasSettings === 1 && hasFault === 1 && faultPath === '/doctor/devices' && pathOf(p) === '/doctor/account' && faultSel !== 'false', `${bell} ${hasSettings} ${hasFault} ${faultPath} ${faultSel} ${pathOf(p)}`);
    rec('M-ERR1', 'Không lỗi JavaScript ở Trang chủ, Thiết bị', p.errors.length === 0, p.errors.join(' | '));
    await p.close();
  }

  // ================= Quản lý bệnh nhân theo mã: tạo từ hai lối vào =================
  {
    const p = await newPage(bWound); await login(p);
    const before = await store(p);
    await go(p, '/doctor/patients');
    await click(btn(p, 'Tạo hồ sơ'), 1200);
    const inputs = await vis(p.locator('input')).count();
    await click(vis(p.getByRole('button', { name: /^Tạo hồ sơ BN-\d{3}$/ })).first(), 1500);
    const mid = await store(p);
    const p1 = mid.patients.find((x) => !before.patients.some((y) => y.id === x.id));
    const noId = p1 && !['name', 'phone', 'birthYear', 'birthDate', 'sex', 'address'].some((k) => k in p1);
    rec('M05', 'Lối "Hồ sơ bệnh nhân": tạo hồ sơ chỉ sinh mã BN-xxx, không có ô nhập, không lưu họ tên, ngày sinh, điện thoại, địa chỉ (kể cả giá trị giả)',
      inputs === 0 && !!p1 && /^BN-\d{3}$/.test(p1.code) && p1.identity === 'code_only' && noId && p1.doctorId === 'u-bs1', `${p1?.code} ô=${inputs} ${JSON.stringify(p1)}`);
    await shot(p, 'M05-tao-ho-so-tu-ho-so');

    // Lối "Chụp ảnh mới" → Vết thương mới: chụp trước, chọn "Tạo hồ sơ mới theo mã", vị trí, nguyên nhân, lưu.
    await go(p, '/doctor');
    await click(p.getByTestId('chup-anh-moi'), 1200);
    await click(p.getByTestId('luong-a'), 1500);
    const okA = await openAndShoot(p);
    await p.waitForTimeout(2500);
    const resA = await text(p, 'ket-qua-phan-tich');
    const detA = /Viền gợi ý Có/.test(resA);
    await toOutline(p);
    await click(btn(p, detA ? 'Xác nhận đường viền' : 'Tiếp tục, chưa có đường viền'), 500);
    await skipLines(p);
    await fillAssessment(p);
    await next(p);
    await click(p.getByTestId('tao-ho-so-moi'));
    await next(p);
    await click(radio(p, 'Chi dưới')); await click(radio(p, 'Gót chân')); await click(radio(p, 'Phải'));
    await click(radio(p, 'Tì đè')); await click(radio(p, 'Áp lực kéo dài')); await click(radio(p, 'Nghi ngờ'));
    await next(p);
    await click(saveBtnOf(p), 2500);
    const after = await store(p);
    const p2 = after.patients.find((x) => !mid.patients.some((y) => y.id === x.id));
    const codes = after.patients.map((x) => x.code);
    const unique = new Set(codes).size === codes.length;
    const w2 = after.wounds.find((w) => w.patientId === p2?.id);
    rec('M06', 'Lối "Chụp ảnh mới" (vết thương mới): cùng quy trình sinh mã, hồ sơ theo mã, gắn đúng ảnh và vết VT01', okA && !!p2 && /^BN-\d{3}$/.test(p2.code) && p2.identity === 'code_only' && !!w2 && w2.code === 'VT01'
      && after.images.some((i) => i.woundId === w2.id && i.patientId === p2.id), `${p2?.code} ${w2?.code} chụp=${okA}`);
    rec('M07', 'Mã không trùng giữa hai lối vào và với hồ sơ cũ', unique && p1?.code !== p2?.code, codes.join(','));
    created = { p1, p2, w2, detA };
    // Hồ sơ cũ còn đủ liên kết, không bị tạo lại hay xóa thông tin.
    const old = after.patients.find((x) => x.id === 'p-1');
    const oldOk = old && old.code === 'BN001' && old.name === 'Nguyễn Văn A' && old.deviceId === 'd-1'
      && after.accounts.some((a) => a.patientId === 'p-1' && a.username === 'benhnhan') && after.wounds.some((w) => w.id === 'w-1' && w.patientId === 'p-1')
      && after.plans.some((x) => x.patientId === 'p-1') && after.images.some((i) => i.patientId === 'p-1') && after.evaluations.some((e) => e.woundId === 'w-1')
      && after.patients.length === before.patients.length + 2;
    rec('M08', 'Hồ sơ cũ BN001 giữ nguyên dữ liệu và liên kết (vết, ảnh, đánh giá, phác đồ, tài khoản, thiết bị); không tạo lại hồ sơ', !!oldOk, `${after.patients.length - before.patients.length} hồ sơ mới`);
    rec('M-ERR2', 'Không lỗi JavaScript khi tạo hồ sơ từ hai lối', p.errors.length === 0, p.errors.join(' | '));
    await p.close();
  }

  // ================= Chỉ hiện mã trên toàn bộ giao diện bác sĩ =================
  {
    const p = await newPage(bWound); await login(p);
    const d = await store(p);
    const im1 = d.images.find((i) => i.patientId === 'p-1');
    const urls = ['/doctor', '/doctor/patients', '/patients/p-1', '/patients/p-2', '/patients/p-3', '/wounds/w-1', '/wounds/w-2', '/doctor/images', '/doctor/evaluations',
      '/doctor/devices', '/devices/d-1', '/devices/d-2', '/notifications', '/plan/p-1', '/wound-history/w-1', `/images/${im1.id}`, '/evaluations/e-1', '/capture'];
    const leaks = [];
    for (const u of urls) {
      await go(p, u, 1300);
      // Mở mọi mục thu gọn để kiểm cả nội dung bên trong.
      const toggles = vis(p.locator('[aria-expanded="false"]'));
      const n = Math.min(await toggles.count(), 12);
      for (let i = 0; i < n; i++) await toggles.first().click().catch(() => {});
      await p.waitForTimeout(300);
      const found = legacyIn(await body(p));
      if (found.length) leaks.push(`${u}: ${found.join(',')}`);
    }
    await go(p, '/patients/p-1');
    await shot(p, 'M09-ho-so-cu-chi-ma');
    const head = await text(p, 'thong-tin-ca-nhan');
    rec('M09', `Giao diện bác sĩ chỉ hiện mã (rà ${urls.length} màn: danh sách, chi tiết, vết thương, ảnh, đánh giá, phác đồ, thông báo, thiết bị); hồ sơ cũ hiện mã có sẵn`,
      leaks.length === 0 && /BN001/.test(head), leaks.join(' || ') || head);
    // Tìm theo mã, cả dạng có và không có gạch; không tìm theo họ tên.
    await go(p, '/doctor/patients');
    const search = p.getByLabel('Tìm bệnh nhân theo mã').locator('visible=true').first();
    const count = async () => vis(p.locator('[data-testid^="the-bn-"]')).count();
    await search.fill('bn-001'); await p.waitForTimeout(600); const c1 = await count();
    await search.fill('Nguyễn'); await p.waitForTimeout(600); const c2 = await count();
    await search.fill(created.p2?.code.replace('-', '') ?? ''); await p.waitForTimeout(600); const c3 = await count();
    rec('M10', 'Tìm hồ sơ theo mã: "bn-001" ra BN001; "Nguyễn" không ra hồ sơ nào; mã mới gõ không gạch vẫn ra', c1 === 1 && c2 === 0 && c3 === 1, `${c1} ${c2} ${c3}`);
    // Quyền vẫn theo tài khoản bác sĩ: bacsi2 không thấy hồ sơ của bacsi trong danh sách và màn chi tiết chỉ xem.
    await p.close();
    const q = await newPage(bWound, 390, 844, true); await login(q, 'bacsi2');
    await go(q, '/doctor/patients');
    const listOther = await vis(q.locator('[data-testid="the-bn-BN001"]')).count();
    await go(q, '/patients/p-1');
    const ro = /chỉ xem|Chỉ xem|không có quyền|Không có quyền/i.test(await body(q));
    await go(q, '/guided-capture?woundId=w-1');
    const capBlocked = await vis(q.getByRole('button', { name: 'Mở camera', exact: true })).count() === 0;
    rec('M11', 'Mã chỉ để tra cứu; quyền theo tài khoản: bác sĩ khác không có hồ sơ trong danh sách, chi tiết chỉ xem, không chụp được', listOther === 0 && ro && capBlocked, `${listOther} ${ro} ${capBlocked}`);
    await q.context().close();
  }

  // ================= Giao, thu hồi, khử khuẩn: chỉ hiện mã =================
  {
    const p = await newPage(bWound); await login(p);
    await go(p, '/patients/p-1?the=quan-ly');
    await expand(p, 'Thiết bị và tài khoản', 'Thu hồi TB-001'); await expand(p, 'Giao máy', 'Thu hồi TB-001');
    p.dialogs = [];
    await click(btn(p, 'Thu hồi TB-001'), 1500);
    const s1 = await store(p);
    await go(p, '/devices/d-1');
    const devBody1 = await body(p);
    await click(btn(p, 'Đã khử khuẩn'), 1500);
    await go(p, '/patients/p-1?the=quan-ly');
    await expand(p, 'Thiết bị và tài khoản', 'Giao TB-001'); await expand(p, 'Giao máy', 'Giao TB-001');
    await click(btn(p, 'Giao TB-001'), 1500);
    const s2 = await store(p);
    await go(p, '/devices/d-1');
    { const h = vis(p.getByText(/^Lịch sử/)).first(); if (await h.count()) await click(h, 500); }
    const devBody2 = await body(p);
    await shot(p, 'M12-thiet-bi-sau-giao-lai');
    const dlg = p.dialogs.join(' || ');
    rec('M12', 'Thu hồi, ghi khử khuẩn, giao lại TB-001: hộp xác nhận, màn máy, lịch sử máy chỉ hiện mã hồ sơ (BN001)',
      !s1.devices.find((x) => x.id === 'd-1').patientId && s2.devices.find((x) => x.id === 'd-1').patientId === 'p-1' && /BN001/.test(dlg) && legacyIn(dlg + devBody1 + devBody2).length === 0 && /BN001/.test(devBody2),
      `${dlg.slice(0, 200)} | rò: ${legacyIn(dlg + devBody1 + devBody2).join(',')}`);
    rec('M-ERR3', 'Không lỗi JavaScript khi giao, thu hồi', p.errors.length === 0, p.errors.join(' | '));
    await p.close();
  }

  // ================= Một bệnh nhân hai vết thương; luồng B có ảnh lần trước =================
  {
    const p = await newPage(bWound); await login(p);
    const before = await store(p);
    const pt = before.patients.find((x) => x.code === created.p2?.code);
    // Luồng A, chọn hồ sơ có sẵn → vết thứ hai VT02.
    await go(p, '/new-capture');
    await click(p.getByTestId('luong-a'), 1500);
    await openAndShoot(p);
    await p.waitForTimeout(2500);
    await toOutline(p);
    // Không phù hợp với viền gợi ý: "Khoanh lại" rồi lưu đường viền (giữ đầu ra AI riêng).
    if (created.detA) { await click(btn(p, 'Khoanh lại'), 600); await click(btn(p, 'Lưu đường viền'), 500); await next(p); }
    else await click(btn(p, 'Tiếp tục, chưa có đường viền'), 500);
    await skipLines(p);
    await fillAssessment(p);
    await next(p);
    await p.getByLabel('Tìm hồ sơ có sẵn theo mã').locator('visible=true').first().fill(pt.code); await p.waitForTimeout(500);
    await click(radio(p, pt.code));
    await next(p);
    const vt = await text(p, 'vet-thuong-moi');
    await click(radio(p, 'Chi dưới')); await click(radio(p, 'Gót chân')); await click(radio(p, 'Trái'));
    await click(radio(p, 'Tì đè')); await click(radio(p, 'Áp lực kéo dài')); await click(radio(p, 'Nghi ngờ'));
    await next(p);
    await click(saveBtnOf(p), 2500);
    const mid = await store(p);
    const wA = mid.wounds.find((w) => w.patientId === pt.id && w.code === 'VT01');
    const wB = mid.wounds.find((w) => w.patientId === pt.id && w.code === 'VT02');
    const imB = mid.images.find((i) => i.woundId === wB?.id);
    rec('M13', 'Luồng A với hồ sơ có sẵn tạo vết thứ hai VT02 cho cùng bệnh nhân; kiểm chứng "Không phù hợp" lưu outline_rejected, đầu ra AI giữ riêng',
      /VT02/.test(vt) && !!wB && imB?.patientId === pt.id && (created.detA ? imB?.verification?.status === 'mismatch' && !!imB?.capture?.wound : imB?.verification?.status === 'no_result'),
      `${vt} ${imB?.verification?.status} ai=${!!imB?.capture?.wound}`);
    // Luồng B từ hồ sơ vết thương VT01: chọn sẵn đúng bệnh nhân và vết, hiện ảnh lần trước của chính VT01.
    await go(p, `/wounds/${wA.id}`);
    await click(btn(p, 'Chụp ảnh mới'), 1500);
    { const c = vis(p.locator('[data-testid="lan-kham-moi"]')); if (await c.count()) await click(c.first(), 400); }
    const ctx = await text(p, 'ngu-canh-chup');
    const prev = await text(p, 'anh-lan-truoc');
    await shot(p, 'M14-luong-b-anh-lan-truoc');
    rec('M14', 'Mở chụp từ hồ sơ vết thương: chọn sẵn đúng mã bệnh nhân và VT01; hiện ảnh lần trước của chính VT01',
      ctx.includes(pt.code) && ctx.includes('VT01') && /Ảnh trước của VT01/.test(prev), `${ctx} | ${prev}`);
    await openAndShoot(p);
    await p.waitForTimeout(2500);
    await toOutline(p);
    await click(btn(p, created.detA ? 'Xác nhận đường viền' : 'Tiếp tục, chưa có đường viền'), 500);
    await skipLines(p);
    await fillAssessment(p);
    await next(p);
    const saveBtn = saveBtnOf(p);
    await Promise.all([saveBtn.click().catch(() => {}), saveBtn.click({ delay: 5 }).catch(() => {})]);
    await p.waitForTimeout(2500);
    const after = await store(p);
    const imgsA = after.images.filter((i) => i.woundId === wA.id).length, imgsB = after.images.filter((i) => i.woundId === wB.id).length;
    const evA = after.evaluations.filter((e) => e.woundId === wA.id).length, evB = after.evaluations.filter((e) => e.woundId === wB.id).length;
    // 09/12/2026: luồng B lưu ảnh và phiếu đánh giá một lần (Lưu ảnh và đánh giá).
    rec('M15', 'Bấm lưu hai lần ở luồng B: chỉ thêm 1 ảnh và 1 đánh giá vào VT01; VT02 không đổi (ảnh, đánh giá không lẫn)',
      imgsA === 2 && imgsB === 1 && evA === 2 && evB === 1 && after.images.length === mid.images.length + 1, `VT01 ảnh ${imgsA} đánh giá ${evA}; VT02 ảnh ${imgsB} đánh giá ${evB}`);
    created.wA = wA; created.wB = wB; created.pt = pt;
    rec('M-ERR4', 'Không lỗi JavaScript ở hai vết thương', p.errors.length === 0, p.errors.join(' | '));
    await p.close();
  }

  // ================= Ảnh mờ: yêu cầu chụp lại, không lưu =================
  {
    const p = await newPage(bBlur); await login(p);
    const before = await store(p);
    await go(p, '/guided-capture?luong=moi');
    await click(btn(p, 'Mở camera'), 1500);
    let enabled = false;
    for (let i = 0; i < 16 && !enabled; i++) { await p.waitForTimeout(500); enabled = await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count() > 0; }
    const gateText = (await body(p)).replace(/\s+/g, ' ');
    await shot(p, 'M16-camera-mo');
    let atResult = false, blurNote = '', nextDisabled = null, backToCam = false;
    if (enabled) {
      await click(btn(p, 'Chụp ảnh'), 3500);
      atResult = true;
      blurNote = await text(p, 'anh-mo');
      nextDisabled = (await vis(p.getByRole('button', { name: 'Tiếp', exact: true })).count()) === 0 ? 'true' : await btn(p, 'Tiếp').getAttribute('aria-disabled');
      await shot(p, 'M16-anh-mo');
      await click(btn(p, 'Chụp lại'), 800);
      backToCam = await vis(p.getByRole('button', { name: 'Mở camera', exact: true })).count() > 0 || await vis(p.getByRole('button', { name: /Chụp ảnh/ })).count() > 0;
    }
    rec('M16', 'Camera nhìn ảnh mờ: hoặc nút chụp khóa vì độ nét (cổng điều kiện), hoặc sau khi chụp hiện "Ảnh bị mờ", khóa Tiếp, Chụp lại về camera',
      enabled ? /Ảnh bị mờ/.test(blurNote) && nextDisabled === 'true' && backToCam : /nét/i.test(gateText), enabled ? `chụp được; ${blurNote.slice(0, 120)} tiếp khóa=${nextDisabled}` : `nút chụp khóa; ${(gateText.match(/[^.]*nét[^.]*/i) || [''])[0].slice(0, 140)}`);
    // Ảnh thư viện bị mờ.
    await go(p, '/guided-capture?luong=moi');
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 8000 }), btn(p, 'Chọn ảnh có sẵn').click()]);
    await fc.setFiles(path.join(MEDIA, 'blur.png')); await p.waitForTimeout(3500);
    const reject = await text(p, 'ly-do-chan');
    const res = await text(p, 'anh-mo');
    const nd = res ? ((await vis(p.getByRole('button', { name: 'Tiếp', exact: true })).count()) === 0 ? 'true' : await btn(p, 'Tiếp').getAttribute('aria-disabled')) : null;
    await shot(p, 'M17-anh-thu-vien-mo');
    const after = await store(p);
    rec('M17', 'Ảnh thư viện bị mờ: bị chặn hoặc hiện "Ảnh bị mờ" và khóa Tiếp; không có ảnh nào được lưu',
      (/nét|mờ/i.test(reject) || (/Ảnh bị mờ/.test(res) && nd === 'true')) && after.images.length === before.images.length, `${reject.slice(0, 120)} | ${res.slice(0, 100)} | tiếp khóa=${nd}`);
    await p.close();
  }

  // ================= revPWAT: đủ 8, thiếu 1, có tiêu chí 0; biểu đồ theo vết =================
  {
    const p = await newPage(bWound); await login(p);
    const wB = created.wB;
    const before = await store(p);
    const runEval = async (pwat, skin) => {
      await go(p, `/evaluate/${wB.id}`);
      await fillAssessment(p, { pwat, skin, progressLabel: 'Cải thiện', review: true });
      const total = await text(p, 'ket-qua-pwat');
      await click(btn(p, 'Hoàn tất'), 2000); // 08/12/2026: nút đổi tên (phiếu nháp)
      return total;
    };
    const tFull = await runEval([3, 2, 1, 1, 1, 2, 1], 'Phù nề');      // 3+2+1+1+1+2+1+1 = 12
    const tMiss = await runEval([3, 'NA', 1, 1, 1, 2, 1], 'Phù nề');   // thiếu độ sâu
    const tZero = await runEval([0, 2, 1, 1, 1, 2, 1], 'Không có bất thường (đã đánh giá)'); // 0+2+1+1+1+2+1+0 = 8
    const after = await store(p);
    const evs = after.evaluations.filter((e) => e.woundId === wB.id && !before.evaluations.some((x) => x.id === e.id)).sort((a, b) => (a.evaluatedAt ?? a.date).localeCompare(b.evaluatedAt ?? b.date));
    const [eF, eM, eZ] = evs.map((e) => e.labels?.pwat);
    rec('M18', 'Đủ 8 tiêu chí: tổng 12/32 do kho tính; thẻ kết quả hiện 12/32', eF?.totalScore === 12 && /12\/32/.test(tFull), `${tFull} | ${eF?.totalScore}`);
    rec('M19', 'Thiếu 1 tiêu chí: tiêu chí đó lưu null, tổng null, hiện "Chưa đủ dữ liệu · 7/8 tiêu chí" (không thành 0)',
      eM?.scores?.depth === null && eM?.totalScore === null && /Chưa đủ dữ liệu/.test(tMiss) && /7\/8/.test(tMiss), `${tMiss} | depth=${eM?.scores?.depth} tổng=${eM?.totalScore}`);
    rec('M20', 'Có tiêu chí chấm 0: 0 là điểm hợp lệ, vẫn tính tổng 8/32', eZ?.scores?.size === 0 && eZ?.totalScore === 8 && /8\/32/.test(tZero), `${tZero} | size=${eZ?.scores?.size} tổng=${eZ?.totalScore}`);
    rec('M21', 'Mục lâm sàng bổ sung và kế hoạch theo dõi lưu riêng, không cộng vào tổng; nguyên nhân vết ở trường riêng của vết thương',
      evs.length === 3 && evs.every((e) => e.labels?.exudate && e.labels?.followUp && e.labels?.pain === 3 && !('cause' in (e.labels ?? {})) && e.labels?.severity === undefined) && !!after.wounds.find((w) => w.id === wB.id)?.cause,
      `${evs.length} đánh giá`);
    // Biểu đồ và lịch sử của VT02 tách khỏi VT01.
    await go(p, `/wounds/${wB.id}`);
    const tabEval = vis(p.getByRole('tab', { name: 'Đánh giá', exact: true })).first();
    if (await tabEval.count()) await click(tabEval, 800);
    const chartNote = await text(p, 'pwat-bi-loai');
    const latest = await text(p, 'pwat-gan-nhat');
    const pts = await vis(p.locator('[data-testid^="diem-pwat-"]')).count();
    await shot(p, 'M22-bieu-do-vt02');
    await go(p, `/wounds/${created.wA.id}`);
    const tabEval2 = vis(p.getByRole('tab', { name: 'Đánh giá', exact: true })).first();
    if (await tabEval2.count()) await click(tabEval2, 800);
    const latestA = await text(p, 'pwat-gan-nhat');
    const noteA = await text(p, 'pwat-bi-loai');
    // Biểu đồ lấy một điểm mỗi ngày (lần đánh giá sau cùng trong ngày, quy tắc của bản thuyết trình); mọi đánh giá thử đều trong hôm nay.
    rec('M22', 'Biểu đồ PWAT theo từng vết: VT02 điểm hôm nay là lần có tiêu chí 0 (8/32, không bị bỏ), lần thiếu ghi "Chưa đủ dữ liệu", không vẽ 0; VT01 có lịch sử riêng (10/32, không có ghi chú thiếu)',
      pts === 1 && /Chưa đủ dữ liệu/.test(chartNote) && /1 đánh giá chưa đủ 8 tiêu chí/.test(chartNote) && /8\/32/.test(latest) && /10\/32/.test(latestA) && !/chưa đủ 8 tiêu chí/.test(noteA),
      `VT02 ${pts} điểm, gần nhất ${latest}; ${chartNote} | VT01 gần nhất ${latestA}; ${noteA}`);
    // Đánh giá cũ: nhãn "Danh mục cũ", mở lại được.
    await go(p, '/doctor/evaluations');
    const add = await text(p, 'them-danh-gia-moi');
    const legacyRow = await text(p, 'danh-gia-e-1');
    await go(p, '/evaluations/e-1');
    const legacyDetail = (await body(p)).replace(/\s+/g, ' ');
    rec('M23', 'Màn Đánh giá có ô "Thêm đánh giá mới"; đánh giá cũ mang nhãn "Danh mục cũ", mở lại đọc được, không quy đổi sang PWAT',
      /Thêm đánh giá mới/.test(add) && /Danh mục cũ/.test(legacyRow) && /(cũ|Danh mục cũ)/.test(legacyDetail) && !/PWAT \d+\/32/.test(legacyRow), `${legacyRow}`);
    rec('M-ERR5', 'Không lỗi JavaScript ở đánh giá', p.errors.length === 0, p.errors.join(' | '));
    await p.close();
  }

  // ================= Hình ảnh: lọc theo trạng thái kiểm chứng =================
  {
    const p = await newPage(bWound); await login(p);
    const d = await store(p);
    const mine = new Set(d.patients.filter((x) => x.doctorId === 'u-bs1' && !x.archivedAt).map((x) => x.id));
    const imgs = d.images.filter((i) => mine.has(i.patientId));
    const exp = { match: imgs.filter((i) => i.verification?.status === 'match').length, mismatch: imgs.filter((i) => i.verification?.status === 'mismatch').length, no_result: imgs.filter((i) => i.verification?.status === 'no_result').length };
    const got = {};
    const labels = { match: 'Phù hợp', mismatch: 'Không phù hợp', no_result: 'Không có kết quả để kiểm chứng' };
    for (const [k, label] of Object.entries(labels)) {
      await go(p, '/doctor/images');
      await click(p.getByTestId('nut-loc'), 500);
      await click(vis(p.getByTestId('loc-verify')).first(), 400);
      await click(vis(p.getByRole('radio', { name: label, exact: true })).first(), 400);
      await click(vis(p.getByRole('button', { name: 'Áp dụng', exact: true })).first(), 700);
      const n = Number(((await text(p, 'dem-anh')).match(/\d+/) || ['-1'])[0]);
      const chip = await vis(p.locator('[data-testid="loc-chip-verify"]')).count();
      got[k] = { n, chip };
      if (k === 'mismatch') await shot(p, 'M24-loc-khong-phu-hop');
    }
    await click(vis(p.locator('[data-testid="loc-chip-verify"]')).first(), 600);
    const cleared = await vis(p.locator('[data-testid="loc-chip-verify"]')).count() === 0;
    rec('M24', 'Hình ảnh: nút Lọc; lọc Phù hợp, Không phù hợp, Không có kết quả ra đúng số ảnh, hiện chip điều kiện, xóa lọc được',
      Object.keys(labels).every((k) => got[k].n === exp[k] && got[k].chip === 1) && exp.mismatch >= 1 && cleared, `${JSON.stringify(got)} / ${JSON.stringify(exp)}`);
    // Chi tiết ảnh: mã bệnh nhân, vết, thời điểm, kiểm chứng AI, đánh giá liên quan.
    const im = d.images.find((i) => i.woundId === created.wB?.id);
    await go(p, `/images/${im.id}`);
    // Ảnh chưa có số đo bác sĩ mở sẵn biểu mẫu đo (UX-11, có từ master); bấm Hủy để về chi tiết ảnh.
    const cancel = vis(p.getByRole('button', { name: 'Hủy', exact: true })).first();
    const autoMeasure = await cancel.count() > 0;
    if (autoMeasure) await click(cancel, 800);
    await expand(p, 'Đánh giá lâm sàng');
    const det = (await body(p)).replace(/\s+/g, ' ');
    await shot(p, 'M25-chi-tiet-anh');
    rec('M25', 'Chi tiết ảnh có mã bệnh nhân, mã vết, thời điểm chụp, kết quả kiểm chứng AI, đánh giá liên quan',
      det.includes(created.pt.code) && /VT02/.test(det) && /(Không phù hợp|Không có kết quả)/.test(det) && /PWAT \d+\/32/.test(det) && legacyIn(det).length === 0,
      `mã=${det.includes(created.pt.code)} vết=${/VT02/.test(det)} kiểm chứng=${/(Không phù hợp|Không có kết quả)/.test(det)} đánh giá=${/(PWAT|Đánh giá)/.test(det)} mở sẵn đo=${autoMeasure} rò=${legacyIn(det).join(',')} | ${det.slice(0, 120)}`);
    rec('M-ERR6', 'Không lỗi JavaScript ở Hình ảnh', p.errors.length === 0, p.errors.join(' | '));
    await p.close();
  }

  await bWound.close(); await bBlur.close();
  fs.writeFileSync(path.join(OUT, 'ket-qua-quan-ly-theo-ma.json'), JSON.stringify(results, null, 2));
  const pass = results.filter((r) => r.result === 'ĐẠT').length;
  console.log(`\nTổng: ${pass}/${results.length} đạt`);
})().catch((e) => { console.error(e); process.exit(1); });
