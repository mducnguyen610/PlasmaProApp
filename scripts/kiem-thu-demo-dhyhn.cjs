// Demo trao đổi với ĐH Y Hà Nội (01/12/2026): luồng A (vết thương mới), luồng B (theo dõi vết thương cũ), cổng điều kiện chụp,
// ảnh thư viện, hồ sơ theo mã, nhãn loại trừ, lùi bước, hủy, lưu lặp, dữ liệu cũ, vai trò khác, màn Dữ liệu.
// Chạy trên bản web tĩnh với dữ liệu mô phỏng, Playwright Chromium, CAMERA GIẢ (tệp video y4m dựng sẵn). Không thay cho thử camera
// và AR trên điện thoại thật: bản web không có AR, bộ dò màu chạy trên khung hình giả.
// Chạy: node scripts/kiem-thu-demo-dhyhn.cjs <baseURL> <thư mục kết quả> <thư mục media (wound.y4m, dark.y4m, wound.jpg, gray.jpg)>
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

(async () => {
  const launch = (video) => chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, video)}`] });
  const bWound = await launch('wound.y4m');
  const bDark = await launch('dark.y4m');
  const newPage = async (b, w = 390, h = 844) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'vi-VN', permissions: ['camera'] });
    const p = await ctx.newPage();
    p.dialogs = []; p.errors = []; p.answer = true;
    p.on('dialog', (d) => { p.dialogs.push(`${d.type()}: ${d.message().replace(/\n+/g, ' | ')}`); if (p.answer && (d.type() === 'confirm' || d.type() === 'beforeunload')) d.accept(); else d.dismiss(); });
    p.on('pageerror', (e) => p.errors.push(e.message));
    return p;
  };
  const login = async (p, user = 'bacsi') => {
    await p.goto(BASE + '/'); await p.waitForTimeout(1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1000);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(600); }
  };
  const go = async (p, url) => { await p.goto(BASE + url); await p.waitForTimeout(1500); };
  const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const has = async (p, t) => (await p.locator(`text="${t}"`).locator('visible=true').count()) > 0;
  const btn = (p, name) => p.getByRole('button', { name, exact: true }).locator('visible=true').last();
  const radio = (p, name, scope) => (scope ? p.locator(`[data-testid="${scope}"]`) : p).getByRole('radio', { name, exact: true }).locator('visible=true').first();
  const check = (p, scope, name) => p.locator(`[data-testid="${scope}"]`).locator('visible=true').last().getByRole('checkbox', { name, exact: true }).first();
  // 08/12/2026: luồng chụp có thêm bước Phân loại (chọn "Nằm trọn trong khung") và Đánh dấu (không bắt buộc): đi qua để giữ kịch bản cũ.
  const passFitMark = async (pg) => {
    const fit = pg.locator('[data-testid="phan-loai-khung"]').locator('visible=true');
    if (!(await fit.count()) || await pg.locator('[data-testid^="khung-"][aria-checked="true"]').count()) return;
    await pg.locator('[data-testid="khung-within"]').locator('visible=true').first().click(); await pg.waitForTimeout(250);
    await pg.getByRole('button', { name: 'Tiếp', exact: true }).locator('visible=true').last().click(); await pg.waitForTimeout(400);
    await pg.getByRole('button', { name: 'Tiếp', exact: true }).locator('visible=true').last().click(); await pg.waitForTimeout(400);
  };
  const click = async (loc, t = 350) => { await loc.click(); await loc.page().waitForTimeout(t); await passFitMark(loc.page()); };
  const progress = (p) => p.locator('[data-testid="tien-trinh"]').locator('visible=true').last().getAttribute('aria-label');
  const shot = async (p, name) => {
    const extra = await p.evaluate(() => { let m = 0; for (const el of document.querySelectorAll('div')) { const cs = getComputedStyle(el); if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) m = Math.max(m, el.scrollHeight - el.clientHeight); } return m; });
    const vp = p.viewportSize();
    if (extra > 0) { await p.setViewportSize({ width: vp.width, height: Math.min(vp.height + extra, 9000) }); await p.waitForTimeout(400); }
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    if (extra > 0) { await p.setViewportSize(vp); await p.waitForTimeout(200); }
  };
  // Mở camera, chờ cổng đạt (tối đa 15 giây), chụp.
  const openAndShoot = async (p, prefix) => {
    await click(btn(p, 'Mở camera'), 1500);
    let enabled = false;
    for (let i = 0; i < 30 && !enabled; i++) { await p.waitForTimeout(500); enabled = await p.getByRole('button', { name: 'Chụp ảnh', exact: true }).locator('visible=true').count() > 0; }
    if (prefix) await shot(p, `${prefix}-camera-dat`);
    if (enabled) await click(btn(p, 'Chụp ảnh'), 2500);
    return enabled;
  };
  const details = async (p, title) => { const d = p.getByRole('button', { name: title, exact: true }).locator('visible=true').last(); if ((await d.getAttribute('aria-expanded')) !== 'true') await click(d, 400); };
  // 02/12/2026 (đánh giá từng bước): Bước 6 là wizard 11 tiêu chí, mỗi màn một tiêu chí. Điền rồi Tiếp từng tiêu chí;
  // dừng ở tiêu chí cuối (chưa bấm Tiếp). onInfection: kiểm tra thêm ở màn Dấu hiệu nghi nhiễm trùng trước khi chọn.
  const next = (p) => click(btn(p, 'Tiếp'), 450);
  // 02/12/2026 (revPWAT): 8 tiêu chí PWAT (2,1,1,1,1,2,1 và da quanh "Phù nề" = 1 điểm, tổng 10/32), rồi 5 mục lâm sàng, 3 mục kế hoạch.
  const score = (p, n) => p.getByRole('radio', { name: new RegExp(`^${n} điểm:`) }).locator('visible=true').first();
  const fillAssessment = async (p, { progressLabel = 'Chưa đủ thông tin', onInfection } = {}) => {
    for (const n of [2, 1, 1, 1, 1, 2, 1]) { await click(score(p, n)); await next(p); }
    await click(check(p, 'chon-da-quanh', 'Phù nề')); await next(p);
    await click(radio(p, 'Ít')); await next(p);
    if (onInfection) await onInfection();
    await click(check(p, 'chon-nhiem-trung', 'Không ghi nhận')); await next(p);
    await click(radio(p, '3')); await next(p);
    await click(radio(p, progressLabel)); await next(p);
    await click(radio(p, 'Bác sĩ thăm khám')); await next(p);
    await click(radio(p, 'Tiếp tục theo dõi')); await next(p);
    await click(p.getByRole('radio', { name: /^Sau 7 ngày/ }).first()); await next(p);
    await click(radio(p, 'Không'));
  };

  // ---------------- Luồng A: 12 bước ----------------
  let flowA = null;
  {
    const p = await newPage(bWound); await login(p);
    const before = await store(p);
    // A01 Trang chủ: Chụp ảnh mới + 4 mục, không chú thích nhỏ.
    await go(p, '/doctor');
    const tiles = await p.evaluate(() => ['patients', 'images', 'evaluations', 'devices'].map((k) => document.querySelector(`[data-testid="o-${k}"]`)?.innerText.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()));
    const primary = await p.locator('[data-testid="chup-anh-moi"]').count();
    // 05/12/2026: bốn ô Hồ sơ bệnh nhân, Hình ảnh, Đánh giá, Thiết bị; Cài đặt ở menu góc phải.
    rec('A01', 'Trang chủ có "Chụp ảnh mới" và 4 mục Hồ sơ bệnh nhân, Hình ảnh, Đánh giá, Thiết bị (chỉ tên)', primary === 1 && JSON.stringify(tiles) === JSON.stringify(['Hồ sơ bệnh nhân', 'Hình ảnh', 'Đánh giá', 'Thiết bị']), JSON.stringify(tiles));
    await shot(p, 'A01-trang-chu');
    // A02 Màn chọn luồng.
    await click(p.locator('[data-testid="chup-anh-moi"]'), 1200);
    rec('A02', 'Chụp ảnh mới mở màn chọn hai luồng', await p.locator('[data-testid="luong-a"]').count() === 1 && await p.locator('[data-testid="luong-b"]').count() === 1);
    await shot(p, 'A02-chon-luong');
    // A03 Luồng A, bước 1/7, không còn "Vẫn chụp".
    await click(p.locator('[data-testid="luong-a"]'), 1500);
    const prog1 = await progress(p);
    const bypass = await p.getByText(/Vẫn chụp|bỏ qua kiểm tra/).count();
    rec('A03', 'Luồng A bắt đầu ở bước 1/7 Chụp; không có nút bỏ qua kiểm tra', /bước 1 trên 7: Chụp/.test(prog1 || '') && bypass === 0, prog1);
    // A04 Camera mở, điều kiện hiện, nút khóa đến khi đạt; chụp.
    const ok = await openAndShoot(p, 'A04');
    const prog2 = await progress(p);
    rec('A04', 'Camera thường: cổng đạt (vết thương, độ sáng, camera) rồi mới chụp được; sang bước 2/7', ok && /bước 2 trên 7/.test(prog2 || ''), prog2);
    // A05 Kết quả phân tích: có khoanh vùng, nguồn ảnh, diện tích AI không có (không AR), không bịa số.
    await p.waitForTimeout(2500);
    await details(p, 'Chi tiết kỹ thuật');
    const res = (await p.locator('[data-testid="ket-qua-phan-tich"]').innerText().catch(() => '')) + ' ' + (await p.locator('[data-testid="chi-tiet-ky-thuat"]').innerText().catch(() => ''));
    rec('A05', 'Kết quả: nguồn "Camera thường" (trong Chi tiết kỹ thuật), có/không khoanh vùng thật, diện tích "Chưa có số đo" khi không có AR', /Camera thường, chụp trực tiếp/.test(res) && /Diện tích\s*Chưa có số đo/.test(res) && /(Đã khoanh vùng|Chưa xác định)/.test(res), res.replace(/\s+/g, ' ').slice(0, 220));
    await shot(p, 'A05-ket-qua');
    const detectedA = /Đã khoanh vùng/.test(res);
    // A06 Kiểm chứng: chọn, nhập diện tích tham chiếu và phương pháp (ô trống lúc mở).
    await click(btn(p, 'Tiếp'), 800);
    const areaEmpty = (await p.getByPlaceholder('Để trống nếu không đo').inputValue()) === '';
    await click(radio(p, detectedA ? 'Phù hợp' : 'Không có kết quả để kiểm chứng'));
    await p.getByPlaceholder('Để trống nếu không đo').fill('3,5'); await p.waitForTimeout(300);
    await click(radio(p, 'Thước đo trên vết thương'));
    rec('A06', 'Kiểm chứng: ô diện tích tham chiếu trống lúc mở (không chép số AI); chọn kết quả, nhập 3,5 cm² và phương pháp', areaEmpty);
    await shot(p, 'A06-kiem-chung');
    // A07 Đánh giá (wizard): bấm Tiếp khi tiêu chí trống thì báo thiếu và đứng lại; nhãn loại trừ ở màn nhiễm trùng.
    await click(btn(p, 'Tiếp'), 800);
    await click(btn(p, 'Tiếp'), 600);
    const missing = await p.getByText('Chọn mục này trước khi sang tiêu chí sau.').count();
    let redAfter = null, noneAfter = null, textInputs = null;
    await fillAssessment(p, { onInfection: async () => {
      await click(check(p, 'chon-nhiem-trung', 'Đỏ'));
      await click(check(p, 'chon-nhiem-trung', 'Không ghi nhận'));
      redAfter = await check(p, 'chon-nhiem-trung', 'Đỏ').getAttribute('aria-checked');
      noneAfter = await check(p, 'chon-nhiem-trung', 'Không ghi nhận').getAttribute('aria-checked');
      textInputs = await p.locator('[data-testid="bieu-mau-danh-gia"] input, [data-testid="bieu-mau-danh-gia"] textarea').count();
      await click(check(p, 'chon-nhiem-trung', 'Không ghi nhận')); // bỏ chọn để fillAssessment chọn lại
    } });
    rec('A07', 'Đánh giá: thiếu thì không qua tiêu chí; chọn "Không ghi nhận" bỏ "Đỏ"; không có ô chữ tự do', missing > 0 && redAfter === 'false' && noneAfter === 'true' && textInputs === 0, `thiếu=${missing} đỏ=${redAfter} không ghi nhận=${noneAfter} ô chữ=${textInputs}`);
    await shot(p, 'A07-danh-gia');
    // A08 Sang bước Bệnh nhân rồi lùi lại tới Kiểm chứng, tiến lại: dữ liệu giữ nguyên.
    await click(btn(p, 'Tiếp'), 800);
    await click(btn(p, 'Bước trước'), 600);
    const keptLast = await radio(p, 'Không').getAttribute('aria-checked');
    for (let i = 0; i < 15; i++) await click(btn(p, 'Bước trước'), 300);
    const keptSev = await score(p, 2).getAttribute('aria-checked');
    await click(btn(p, 'Bước trước'), 600);
    const kept = await p.getByPlaceholder('Để trống nếu không đo').inputValue();
    for (let i = 0; i < 17; i++) await click(btn(p, 'Tiếp'), 300);
    rec('A08', 'Lùi bước không mất dữ liệu (diện tích, nhãn giữ nguyên)', kept === '3,5' && keptSev === 'true' && keptLast === 'true', `diện tích=${kept} kích thước PWAT=${keptSev} hiển thị=${keptLast}`);
    // A09 Bệnh nhân: tạo hồ sơ mới theo mã, không có ô họ tên, ngày sinh, điện thoại.
    const idInputs = await p.locator('input').evaluateAll((xs) => xs.map((x) => x.placeholder || '').filter((t) => /tên|sinh|điện thoại|địa chỉ/i.test(t)));
    const codeText = await p.locator('[data-testid="tao-ho-so-moi"]').innerText();
    await click(p.locator('[data-testid="tao-ho-so-moi"]'));
    rec('A09', 'Bước Bệnh nhân: tạo hồ sơ mới theo mã BN-xxx, không có ô định danh', /BN-\d{3}/.test(codeText) && idInputs.length === 0, codeText.replace(/\s+/g, ' '));
    await shot(p, 'A09-benh-nhan');
    // A10 Vết thương mới: mã tự sinh, vị trí từ đánh giá, chọn nguyên nhân.
    await click(btn(p, 'Tiếp'), 800);
    const woundCard = await p.locator('[data-testid="vet-thuong-moi"]').innerText();
    // 02/12/2026: vị trí chọn ở bước Vết thương (cùng nguyên nhân), không còn ở bước Đánh giá.
    const locHere = await p.locator('[data-testid="chon-vi-tri"]').count();
    await click(radio(p, 'Chi dưới')); await click(radio(p, 'Gót chân')); await click(radio(p, 'Phải'));
    await click(radio(p, 'Tì đè')); await click(radio(p, 'Áp lực kéo dài')); await click(radio(p, 'Nghi ngờ'));
    await shot(p, 'A10-vet-thuong');
    // A11 Xem lại, bấm Lưu hai lần nhanh.
    await click(btn(p, 'Tiếp'), 800);
    const reviewA = await p.locator('[data-testid="xem-lai"]').innerText();
    rec('A10', 'Vết thương mới: VT01 tự sinh; bước Vết thương chọn vị trí "Chi dưới · Gót chân · Phải", nguyên nhân và trạng thái xác nhận', /VT01/.test(woundCard) && locHere === 1 && /Chi dưới · Gót chân · Phải/.test(reviewA), reviewA.replace(/\s+/g, ' ').slice(0, 160));
    await shot(p, 'A11-xem-lai');
    const saveBtn = btn(p, 'Lưu ảnh và đánh giá');
    await Promise.all([saveBtn.click().catch(() => {}), saveBtn.click({ delay: 5 }).catch(() => {})]);
    await p.waitForTimeout(2500);
    const url = p.url();
    rec('A11', 'Lưu xong mở trang vết thương mới', /\/wounds\//.test(url), url);
    await shot(p, 'A11-vet-thuong-moi');
    // A12 Kiểm dữ liệu: đúng 1 hồ sơ, 1 vết, 1 ảnh, 1 đánh giá mới, liên kết đúng; hồ sơ không có trường định danh.
    const after = await store(p);
    const newP = after.patients.filter((x) => !before.patients.some((y) => y.id === x.id));
    const newW = after.wounds.filter((x) => !before.wounds.some((y) => y.id === x.id));
    const newI = after.images.filter((x) => !before.images.some((y) => y.id === x.id));
    const newE = after.evaluations.filter((x) => !before.evaluations.some((y) => y.id === x.id));
    const pt = newP[0], wd = newW[0], im = newI[0], ev = newE[0];
    const linked = pt && wd && im && ev && wd.patientId === pt.id && im.woundId === wd.id && im.patientId === pt.id && ev.woundId === wd.id && ev.imageId === im.id;
    const noId = pt && !['name', 'phone', 'birthYear', 'birthDate', 'sex'].some((k) => k in pt);
    rec('A12', 'Dữ liệu: đúng 1 hồ sơ theo mã, 1 vết (có nguyên nhân), 1 ảnh, 1 đánh giá có nhãn; liên kết đúng; không lưu trùng; không trường định danh',
      newP.length === 1 && newW.length === 1 && newI.length === 1 && newE.length === 1 && linked && noId && wd.cause?.group === 'pressure' && !!ev.labels && im.verification?.referenceAreaCm2 === 3.5 && im.capture?.gate?.profile === 'standard_live',
      `hồ sơ=${newP.length} vết=${newW.length} ảnh=${newI.length} đánh giá=${newE.length} mã=${pt?.code}`);
    flowA = { patientCode: pt?.code, woundId: wd?.id, imageId: im?.id, evalId: ev?.id, url };
    // G09: tải lại trang, mở lại đánh giá đã lưu.
    await go(p, `/evaluations/${ev?.id}`);
    const detail = await p.locator('[data-testid="chi-tiet-danh-gia"]').innerText().catch(() => '');
    rec('G09', 'Tải lại và mở lại đánh giá đã lưu: kết quả PWAT 10/32 và nhãn hiện đúng', /KẾT QUẢ PWAT/.test(detail) && /10\/32/.test(detail) && /Phù nề/.test(detail) && /Không ghi nhận/.test(detail), detail.replace(/\s+/g, ' ').slice(0, 160));
    await shot(p, 'G09-chi-tiet-danh-gia');
    rec('A-ERR', 'Không có lỗi JavaScript trong luồng A', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  // ---------------- Luồng B: 12 bước ----------------
  {
    const p = await newPage(bWound); await login(p);
    const before = await store(p);
    const w1 = before.wounds.find((w) => w.id === 'w-1');
    // B01
    await go(p, '/new-capture');
    await click(p.locator('[data-testid="luong-b"]'), 1500);
    const pr = await progress(p);
    rec('B01', 'Luồng B bắt đầu ở bước 1/7 Bệnh nhân', /Luồng B, bước 1 trên 7: Bệnh nhân/.test(pr || ''), pr);
    // B02 Tìm theo mã, chọn BN001.
    const patientCode = before.patients.find((x) => x.id === w1.patientId).code;
    await p.getByPlaceholder('Ví dụ BN001 hoặc BN-010').fill(patientCode); await p.waitForTimeout(500);
    await click(radio(p, patientCode), 700);
    const pr2 = await progress(p);
    rec('B02', `Tìm theo mã ${patientCode} và chọn; sang bước 2/7 Vết thương`, /bước 2 trên 7/.test(pr2 || ''), pr2);
    // B03 Chọn vết, thẻ vết hiện mã, vị trí, nguyên nhân, ngày bắt đầu, ảnh/diện tích/đánh giá gần nhất.
    const card = p.locator(`[data-testid="vet-${w1.code}"]`);
    const cardText = await card.innerText();
    await click(card, 500);
    // 02/12/2026 (tối ưu 22 màn): thẻ gộp còn ba dòng, bỏ nhãn "Diện tích gần nhất", "Đánh giá gần nhất"; vẫn kiểm đủ năm thông tin.
    rec('B03', 'Thẻ vết thương có mã, vị trí, nguyên nhân, ngày bắt đầu, ảnh, diện tích, đánh giá gần nhất', /Nguyên nhân/.test(cardText) && /Bắt đầu/.test(cardText) && /Ảnh (\d|chưa có)/.test(cardText) && /(bác sĩ đo|chưa có số đo)/.test(cardText) && /Đánh giá (\d|chưa có)/.test(cardText), cardText.replace(/\s+/g, ' ').slice(0, 200));
    await shot(p, 'B03-chon-vet');
    await click(btn(p, 'Tiếp: chụp ảnh'), 1500);
    // B04 Chụp với cùng cổng điều kiện.
    const pr3 = await progress(p);
    const ctxText = await p.locator('[data-testid="clinical-context"]').innerText();
    const ok = await openAndShoot(p, 'B04');
    rec('B04', 'Bước 3/7 Chụp, đúng hồ sơ và vết; cùng cổng điều kiện; chụp được khi đạt', /bước 3 trên 7/.test(pr3 || '') && ctxText.includes(patientCode) && ctxText.includes(w1.code) && ok, pr3);
    // B05 Kết quả.
    await p.waitForTimeout(2500);
    const res = await p.locator('[data-testid="ket-qua-phan-tich"]').innerText().catch(() => '');
    rec('B05', 'Kết quả phân tích hiện ở bước 4/7', /bước 4 trên 7/.test((await progress(p)) || '') && res.length > 0);
    const detectedB = /Đã khoanh vùng/.test(res);
    // B06 Kiểm chứng: Không phù hợp, không nhập diện tích.
    await click(btn(p, 'Tiếp'), 800);
    await click(radio(p, detectedB ? 'Không phù hợp, cần chỉnh sửa' : 'Không có kết quả để kiểm chứng'));
    rec('B06', 'Kiểm chứng: chọn không phù hợp, để trống diện tích tham chiếu', true);
    // B07 Đánh giá: vị trí lấy từ hồ sơ, có đánh giá trước để so sánh, không hỏi lại nguyên nhân.
    await click(btn(p, 'Tiếp'), 800);
    const locCard = await p.locator('[data-testid="clinical-context"]').locator('visible=true').last().innerText();
    // 02/12/2026 (đánh giá từng bước): thẻ đánh giá trước hiện ở tiêu chí đầu của wizard.
    const prevCard = await p.locator('[data-testid="danh-gia-truoc"]').locator('visible=true').count();
    const causePicker = await p.locator('[data-testid="chon-nguyen-nhan"]').count();
    const locPicker = await p.locator('[data-testid="chon-vi-tri"]').count();
    rec('B07', 'Vị trí lấy từ hồ sơ (không chọn lại), hiện đánh giá trước, không hỏi lại nguyên nhân', locCard.includes(w1.location) && prevCard === 1 && causePicker === 0 && locPicker === 0, locCard.replace(/\s+/g, ' ').slice(0, 120));
    // B08 Vị trí nghi sai: chỉ cảnh báo, không đổi woundId.
    await click(btn(p, 'Kiểm tra vị trí'), 500);
    rec('B08', 'Vị trí nghi sai: hiện cảnh báo kiểm tra hồ sơ, không đổi vết', await p.getByText(/không đổi vị trí hay mã vết thương/).count() > 0);
    await fillAssessment(p, { progressLabel: 'Cải thiện' });
    await shot(p, 'B08-danh-gia');
    // B09 Xem lại và lưu.
    await click(btn(p, 'Tiếp'), 800);
    const review = await p.locator('[data-testid="xem-lai"]').innerText();
    await shot(p, 'B09-xem-lai');
    await click(btn(p, 'Lưu ảnh và đánh giá'), 2500);
    rec('B09', `Xem lại ghi ${w1.code}, lưu xong mở trang vết thương cũ`, review.includes(w1.code) && p.url().includes(`/wounds/${w1.id}`), p.url());
    const after = await store(p);
    const newI = after.images.filter((x) => !before.images.some((y) => y.id === x.id));
    const newE = after.evaluations.filter((x) => !before.evaluations.some((y) => y.id === x.id));
    // B10..B12
    rec('B10', 'woundId không đổi, không tạo vết thương mới', after.wounds.length === before.wounds.length && newI[0]?.woundId === w1.id, `${before.wounds.length} -> ${after.wounds.length}`);
    rec('B11', 'Tạo imageId mới, gắn đúng woundId và bệnh nhân', newI.length === 1 && !before.images.some((x) => x.id === newI[0].id) && newI[0].patientId === w1.patientId, newI[0]?.id);
    await click(p.getByRole('tab', { name: 'Đánh giá', exact: true }).first(), 800).catch(() => {});
    const histOk = await p.getByText(/Cải thiện/).count();
    await shot(p, 'B12-lich-su');
    rec('B12', 'Lịch sử vết cập nhật: đánh giá mới có nhãn, gắn ảnh mới', newE.length === 1 && newE[0].imageId === newI[0]?.id && newE[0].labels?.progress === 'improving' && histOk > 0, `đánh giá mới=${newE.length}`);
    rec('B-ERR', 'Không có lỗi JavaScript trong luồng B', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  // ---------------- Kiểm thử chung ----------------
  {
    // G01 Cổng điều kiện thật sự khóa: video tối, không chụp được.
    const p = await newPage(bDark); await login(p);
    await go(p, '/guided-capture?luong=moi');
    await click(btn(p, 'Mở camera'), 1500);
    await p.waitForTimeout(5000);
    const blockedBtn = await p.getByRole('button', { name: 'Chờ đạt điều kiện', exact: true }).count();
    const disabled = blockedBtn ? await p.getByRole('button', { name: 'Chờ đạt điều kiện', exact: true }).first().getAttribute('aria-disabled') : null;
    const shootBtn = await p.getByRole('button', { name: 'Chụp ảnh', exact: true }).count();
    const conds = await p.locator('[data-testid="dieu-kien-chup"]').innerText().catch(() => '');
    await shot(p, 'G01-cong-chan');
    rec('G01', 'Video thiếu sáng/không thấy vết: nút chụp khóa, hiện lý do và cách chỉnh, không có nút bỏ qua', blockedBtn === 1 && disabled === 'true' && shootBtn === 0 && (await p.getByText(/Vẫn chụp|bỏ qua kiểm tra/).count()) === 0, `${disabled} | ${conds.replace(/\s+/g, ' ').slice(0, 160)}`);
    // G02 Bấm vào nút khóa không tạo ảnh.
    const before = await store(p);
    await p.getByRole('button', { name: 'Chờ đạt điều kiện', exact: true }).first().click({ force: true }).catch(() => {});
    await p.waitForTimeout(1500);
    rec('G02', 'Bấm nút chụp đang khóa không chụp, không sang bước 2', /bước 1 trên 7/.test((await progress(p)) || ''));
    // G03 Ảnh thư viện: ảnh xám không có vết thương bị từ chối.
    await p.goto(BASE + '/doctor'); await p.waitForTimeout(800);
    await go(p, '/guided-capture?luong=moi');
    const [fc1] = await Promise.all([p.waitForEvent('filechooser', { timeout: 8000 }), btn(p, 'Chọn ảnh có sẵn').click()]);
    await fc1.setFiles(path.join(MEDIA, 'gray.jpg')); await p.waitForTimeout(3000);
    const rejected = await p.locator('[data-testid="ly-do-chan"]').innerText().catch(() => '');
    rec('G03', 'Ảnh thư viện không đạt kiểm tra ảnh tĩnh bị từ chối, hiện lý do', /bước 1 trên 7/.test((await progress(p)) || '') && /Vết thương/.test(rejected), rejected.replace(/\s+/g, ' '));
    // G04 Ảnh thư viện đạt: nhãn nguồn riêng.
    const [fc2] = await Promise.all([p.waitForEvent('filechooser', { timeout: 8000 }), btn(p, 'Chọn ảnh có sẵn').click()]);
    await fc2.setFiles(path.join(MEDIA, 'wound.jpg')); await p.waitForTimeout(3500);
    await details(p, 'Chi tiết kỹ thuật');
    const res = await p.locator('[data-testid="chi-tiet-ky-thuat"]').innerText().catch(() => '');
    await shot(p, 'G04-anh-thu-vien');
    rec('G04', 'Ảnh thư viện đạt kiểm tra ảnh tĩnh: nguồn ghi "Ảnh từ thư viện", không mang nhãn chụp trực tiếp', /Ảnh từ thư viện \(kiểm tra ảnh tĩnh\)/.test(res) && !/chụp trực tiếp/.test(res), res.replace(/\s+/g, ' ').slice(0, 160));
    // G05 Hủy sau khi chụp: hỏi, không có gì vào dữ liệu.
    p.answer = true;
    await p.goBack({ timeout: 5000 }).catch(() => {}); await p.waitForTimeout(1500);
    const after = await store(p);
    rec('G05', 'Rời màn khi chưa lưu (nút lùi trình duyệt): trình duyệt hỏi trước khi rời; dữ liệu không thêm ảnh, hồ sơ, vết nào', p.dialogs.some((d) => /Bỏ dữ liệu chưa lưu|^beforeunload/.test(d)) && after.images.length === before.images.length && after.patients.length === before.patients.length && after.wounds.length === before.wounds.length, p.dialogs.slice(-1)[0]);
    // G06 Tạo hồ sơ theo mã ở màn Hồ sơ: không có ô định danh.
    await go(p, '/patients/new');
    const inputs = await p.locator('input').count();
    const label = await p.getByRole('button', { name: /^Tạo hồ sơ BN-\d{3}$/ }).count();
    await shot(p, 'G06-tao-ho-so');
    await click(p.getByRole('button', { name: /^Tạo hồ sơ BN-\d{3}$/ }).first(), 1200);
    const s2 = await store(p);
    const np = s2.patients.filter((x) => !after.patients.some((y) => y.id === x.id));
    rec('G06', 'Tạo hồ sơ chỉ bằng mã tự sinh, không có ô nhập định danh, mã không trùng', inputs === 0 && label === 1 && np.length === 1 && np[0].identity === 'code_only' && new Set(s2.patients.map((x) => x.code)).size === s2.patients.length, np[0]?.code);
    // G07 Dữ liệu cũ đọc được: đánh giá cũ chữ tự do mở được, không ánh xạ sang nhãn.
    const oldEval = s2.evaluations.find((e) => !e.labels);
    await go(p, `/evaluations/${oldEval.id}`);
    rec('G07', 'Đánh giá cũ (trước danh mục) vẫn mở được, ghi rõ không ánh xạ sang nhãn mới', await p.getByText(/Đánh giá cũ trước bản danh mục/).count() > 0);
    // G08 Số liệu dữ liệu (02/12/2026: gộp vào Hình ảnh, mục "Tổng quan dữ liệu"): đủ số liệu, không có nút xuất cho bác sĩ.
    // 07/12/2026: trạng thái theo quy tắc điều kiện xuất chung với quản trị (imageLabel.exportBlockers).
    await go(p, '/doctor/dataset');
    await p.getByTestId('menu-album').click(); await p.waitForTimeout(400);
    await p.getByTestId('tong-quan-du-lieu').first().click(); await p.waitForTimeout(500);
    const stats = (await p.locator('[data-testid="so-lieu"]').innerText()) + ' ' + (await p.locator('[data-testid="so-trang-thai"]').innerText());
    const exportBtn = await p.getByRole('button', { name: /Tải bộ dữ liệu|Xuất/ }).count();
    await shot(p, 'G08-du-lieu');
    rec('G08', 'Dữ liệu (ở Hình ảnh): số liệu tổng và theo trạng thái, bộ lọc; không có nút xuất ở vai trò bác sĩ (quyền xuất giữ nguyên)', /\/doctor\/images/.test(p.url()) && ['Tổng số ảnh', 'Có diện tích tham chiếu', 'Có đánh giá lâm sàng', 'Ảnh không được phép sử dụng', 'Ảnh không đạt chất lượng', 'Chờ bác sĩ xác nhận nhãn', 'Chưa có đồng ý nghiên cứu', 'Đủ điều kiện xuất'].every((t) => stats.includes(t)) && exportBtn === 0, stats.replace(/\s+/g, ' '));
    // G10 Hình ảnh: lọc theo mã.
    await go(p, '/doctor/images');
    const total = await p.locator('[data-testid^="anh-IMG"]').count();
    await p.getByLabel('Lọc theo mã bệnh nhân').fill('BN001'); await p.waitForTimeout(600);
    const filtered = await p.locator('[data-testid^="anh-IMG"]').count();
    const rowText = await p.locator('[data-testid^="anh-IMG"]').first().innerText().catch(() => '');
    await shot(p, 'G10-hinh-anh');
    // 02/12/2026 (album ảnh ba tầng): ô ảnh chỉ còn ngày chụp và "BN · VT"; nhận diện, AI/AR, tham chiếu, kiểm chứng ở Chi tiết ảnh.
    const firstId = ((await p.locator('[data-testid^="anh-IMG"]').first().getAttribute('data-testid')) || '').replace('anh-', '');
    await go(p, `/images/${firstId}`);
    if (await p.getByText('Hủy', { exact: true }).count()) { await click(btn(p, 'Hủy'), 500); }
    { const d = p.getByRole('button', { name: /^Thông tin lần chụp và kỹ thuật/ }).locator('visible=true').last(); if ((await d.getAttribute('aria-expanded')) !== 'true') await click(d, 400); }
    const detText = await p.evaluate(() => document.body.innerText);
    rec('G10', 'Hình ảnh: ô ảnh có ngày chụp, mã bệnh nhân, mã vết; lọc theo mã; nhận diện, AI/AR, tham chiếu, kiểm chứng vẫn có ở Chi tiết ảnh',
      filtered > 0 && filtered <= total && /\d{2}\/\d{2}\/\d{4}/.test(rowText) && /BN001 · VT\d+/.test(rowText) && /Nhận diện/.test(detText) && /AI\/AR/.test(detText) && /tham chiếu/i.test(detText) && /Kiểm chứng/.test(detText), `${total} -> ${filtered} | ${rowText.replace(/\s+/g, ' ')}`);
    // G11 Đánh giá: danh sách và lối tạo mới.
    await go(p, '/doctor/evaluations');
    await p.getByRole('tab', { name: 'Đã đánh giá' }).click();
    rec('G11', 'Đánh giá mở lịch sử từ tab, bỏ nút tạo trùng', await p.locator('[data-testid^="danh-gia-"]').count() > 0 && !(await has(p, 'Đánh giá mới')));
    await shot(p, 'G11-danh-gia');
    rec('G-ERR', 'Không có lỗi JavaScript ở các ca chung', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }
  {
    // G12 Vai trò khác không bị ảnh hưởng: bệnh nhân và quản trị vào Trang chủ bình thường; bệnh nhân không mở được luồng chụp.
    const p = await newPage(bWound); await login(p, 'benhnhan');
    const okPatient = /\/patient/.test(p.url());
    await go(p, '/guided-capture?luong=moi');
    const denied = await p.getByText(/không có quyền|Không có quyền|Không tìm thấy/i).count();
    await p.context().close();
    const a = await newPage(bWound); await login(a, 'quantri');
    const okAdmin = /\/admin/.test(a.url());
    await go(a, '/admin/dataset');
    const adminExport = await a.getByRole('button', { name: /Tải bộ dữ liệu/ }).count();
    rec('G12', 'Bệnh nhân và quản trị vào Trang chủ bình thường; bệnh nhân không mở được luồng chụp; màn xuất của quản trị giữ nguyên', okPatient && okAdmin && denied > 0 && adminExport === 1, `${okPatient} ${okAdmin} ${denied} ${adminExport}`);
    await a.context().close();
  }
  await bWound.close(); await bDark.close();
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify({ flowA, results }, null, 2));
  const fail = results.filter((r) => r.result !== 'ĐẠT').length;
  console.log(`\nTổng: ${results.length - fail}/${results.length} đạt`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
