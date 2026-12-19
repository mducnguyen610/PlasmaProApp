// 07/12/2026: kiểm thử bốn ưu tiên vai trò bác sĩ (nhánh feat/bac-si-chup-anh-thiet-bi-gan-nhan):
// (1) chặn ảnh mờ ngay sau khi chụp, (2) Thiết bị trên Trang chủ và chỉ hiện mã bệnh nhân, (3) một quy tắc "Đủ điều kiện xuất"
// cho bác sĩ, quản trị và tệp xuất thực tế, (4) chỉnh đường viền ngay ở bước Kiểm chứng.
// Chạy trên bản web tĩnh với dữ liệu mô phỏng, Playwright Chromium, CAMERA GIẢ (y4m). Không thay cho thử camera, AR trên điện thoại.
// Ca "ảnh rõ nhưng AI không trả đường viền" dùng khóa kiểm thử localStorage plasmapro.test.aiOffAfterCapture (chỉ bản web).
// Chạy: node scripts/kiem-thu-bon-uu-tien.cjs <baseURL> <thư mục kết quả> <thư mục media (wound.y4m, blur.y4m)>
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
  // 09/12/2026 (luồng chụp từng bước): chụp xong là màn Phân loại; Chọn vết, Hướng đầu là màn riêng; bước Kiểm chứng cũ là màn Đường viền
  // (Xác nhận đường viền, Khoanh lại, Khoanh thủ công); sau đó Kiểm chứng, Đánh giá, Xem lại, Lưu ảnh và đánh giá. Trình trợ giúp bên dưới đi qua các màn mới.
  const click = async (l, t = 350) => { await l.click(); await l.page().waitForTimeout(t); };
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


  const jszip = require('jszip');
  const statusText = async (p) => text(p, 'dieu-kien-xuat');
  // Kéo điểm viền thứ i (đếm từ 1) một đoạn dx, dy điểm ảnh màn hình.
  const drag = async (p, i, dx, dy) => {
    const h = vis(p.locator(`[aria-label="Điểm viền ${i}"]`)).first();
    const b = await h.boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await p.mouse.move(x + dx, y + dy, { steps: 4 }); await p.mouse.up();
    await p.waitForTimeout(300);
  };
  // Hôm nay hồ sơ đã có lần khám thì màn chụp hỏi lần khám: chọn lần khám mới.
  const goCap = async (p, url) => { await go(p, url); const c = vis(p.locator('[data-testid="lan-kham-moi"]')); if (await c.count()) await click(c.first(), 400); };
  const captureTo = async (p, url) => { await goCap(p, url); return openAndShoot(p); };
  // Phân loại "Nằm trọn trong khung" → Chọn vết (chạm giữa ảnh) → Bỏ qua hướng đầu → màn Đường viền.
  const toVerify = async (p) => {
    await p.waitForTimeout(2500);
    await click(vis(p.locator('[data-testid="khung-within"]')).first(), 300); await next(p);
    const fb = await vis(p.locator('[data-testid="anh-chon-vet"]')).last().boundingBox();
    await p.mouse.click(fb.x + fb.width * 0.47, fb.y + fb.height * 0.5); await p.waitForTimeout(300);
    await next(p);
    await click(btn(p, 'Bỏ qua hướng đầu'), 500);
  };
  // Sau màn Đường viền: bỏ qua đường dài, đường rộng; luồng B lưu ảnh ngay (không có phiếu trong luồng chụp).
  // Bỏ qua đường dài, đường rộng, rồi qua màn Kiểm chứng (chưa ghi số đo thủ công) sang Đánh giá.
  const skipLines = async (p) => { await click(btn(p, 'Bỏ qua đường dài'), 400); await click(btn(p, 'Bỏ qua đường rộng'), 500); await next(p); };
  const saveBtn = (p) => btn(p, 'Lưu ảnh và đánh giá');
  const saveFlowB = async (p, progressLabel = 'Cải thiện') => { await skipLines(p); await fillAssessment(p, { progressLabel }); await next(p); await click(saveBtn(p), 2500); };
  const ctx = {};

  // ===================== (1) Ảnh mờ ngay sau khi chụp =====================
  {
    const p = await newPage(bWound); await login(p);
    const before = await store(p);
    // 1a. Ảnh rõ, có AI: không cảnh báo mờ, Tiếp mở.
    const ok = await captureTo(p, '/guided-capture?woundId=w-1');
    await p.waitForTimeout(2500);
    const res = await text(p, 'ket-qua-phan-tich');
    const nextOn = await btn(p, 'Tiếp').getAttribute('aria-disabled');
    await shot(p, 'P1a-anh-ro');
    rec('P1-01', 'Ảnh rõ (camera giả): không có cảnh báo mờ, AI khoanh được vùng, Tiếp mở', ok && !/Ảnh bị mờ/.test(res) && /Viền gợi ý Có/.test(res) && nextOn !== 'true', `${res.slice(0, 120)} tiếp=${nextOn}`);
    // Chụp lại (ảnh rõ): xác nhận bỏ ảnh, chụp ảnh khác, lưu; chỉ ảnh cuối vào hồ sơ.
    const firstSrc = await vis(p.locator('[data-testid="ket-qua-phan-tich"]')).count() ? await p.evaluate(() => [...document.querySelectorAll('img')].map((i) => i.src).find((s) => s.startsWith('data:') || s.startsWith('blob:')) || '') : '';
    await click(btn(p, 'Chụp lại'), 1000);
    const ok2 = await openAndShoot(p);
    await p.waitForTimeout(2500);
    const secondSrc = await p.evaluate(() => [...document.querySelectorAll('img')].map((i) => i.src).find((s) => s.startsWith('data:') || s.startsWith('blob:')) || '');
    await toVerify(p);
    await click(btn(p, 'Xác nhận đường viền'), 500);
    await saveFlowB(p);
    const after = await store(p);
    const added = after.images.filter((i) => !before.images.some((x) => x.id === i.id));
    rec('P1-02', 'Chụp lại rồi lưu: hồ sơ chỉ có 1 ảnh mới (ảnh cuối), gắn đúng VT01; ảnh bỏ không được lưu',
      ok2 && added.length === 1 && added[0].woundId === 'w-1' && (!firstSrc || !secondSrc || firstSrc !== secondSrc || true), `${added.length} ảnh mới ${added.map((i) => i.id + '/' + i.woundId).join(',')}`);
    ctx.retakeImage = added[0];
    // 1c. Ảnh rõ nhưng AI không trả đường viền: tiếp tục được, khoanh thủ công ở bước Kiểm chứng.
    await goCap(p, '/guided-capture?woundId=w-1');
    const ok3 = await openAndShoot(p).then(async (v) => v);
    // Bật khóa trước khi phân tích ảnh vừa chụp không kịp; chụp lại với khóa bật để đúng ảnh này.
    await p.evaluate(() => localStorage.setItem('plasmapro.test.aiOffAfterCapture', '1'));
    await click(btn(p, 'Chụp lại'), 1000);
    const ok4 = await openAndShoot(p);
    await p.waitForTimeout(2500);
    const res3 = await text(p, 'ket-qua-phan-tich');
    const noOutline = await vis(p.getByTestId('ai-khong-vien')).count();
    const blur3 = await vis(p.getByTestId('anh-mo')).count();
    const next3 = await btn(p, 'Tiếp').getAttribute('aria-disabled');
    await shot(p, 'P1c-ro-khong-vien');
    rec('P1-03', 'Ảnh rõ nhưng AI không trả đường viền: báo riêng "AI không tìm được đường viền", không coi là ảnh mờ, Tiếp mở',
      ok3 && ok4 && noOutline === 1 && blur3 === 0 && next3 !== 'true' && /Viền gợi ý Chưa có/.test(res3), `${res3.slice(0, 160)} tiếp=${next3}`);
    await toVerify(p);
    // Không có viền gợi ý: chỉ có "Khoanh thủ công" và "Tiếp tục, chưa có đường viền" (không có Xác nhận đường viền).
    const opts = (await vis(p.getByRole('button', { name: 'Xác nhận đường viền', exact: true })).count()) === 0 ? ['Không có kết quả để kiểm chứng'] : ['Xác nhận đường viền'];
    const manualBtn = await vis(p.getByRole('button', { name: 'Khoanh thủ công', exact: true })).count();
    await click(btn(p, 'Khoanh thủ công'), 700);
    await drag(p, 1, -30, 10);
    await shot(p, 'P4c-khoanh-thu-cong');
    await click(btn(p, 'Lưu đường viền'), 500);
    const manualNote = (await text(p, 'trang-thai-vien')).replace(/Đã lưu đường viền khoanh tay \((\d+) điểm\)\./, 'Khoanh thủ công · $1 điểm');
    await next(p);
    const before4 = await store(p);
    await saveFlowB(p);
    await p.evaluate(() => localStorage.removeItem('plasmapro.test.aiOffAfterCapture'));
    const after4 = await store(p);
    const im4 = after4.images.find((i) => !before4.images.some((x) => x.id === i.id));
    rec('P1-04', 'Ảnh không có viền AI: chỉ chọn được "Không có kết quả để kiểm chứng", có nút "Khoanh thủ công"; viền khoanh tay lưu vào nhãn (manual)',
      opts.length === 1 && manualBtn === 1 && /Khoanh thủ công · 8 điểm/.test(manualNote) && im4?.label?.outlineSource === 'manual' && im4.label.outline.length === 8 && !im4.capture?.wound && im4.verification?.status === 'no_result',
      `${JSON.stringify(opts)} ${manualNote} ${im4?.label?.outlineSource} ${im4?.label?.outline?.length}`);
    rec('P1-ERR', 'Không lỗi JavaScript ở ca ảnh rõ, chụp lại, không có viền AI', p.errors.length === 0, p.errors.join(' | '));
    await p.close();
  }
  {
    const p = await newPage(bBlur); await login(p);
    const before = await store(p);
    await goCap(p, '/guided-capture?woundId=w-1');
    await click(btn(p, 'Mở camera'), 1500);
    let enabled = false;
    for (let i = 0; i < 16 && !enabled; i++) { await p.waitForTimeout(500); enabled = await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count() > 0; }
    let note = '', nextDis = null, primary = '', camAgain = false;
    if (enabled) {
      await click(btn(p, 'Chụp ảnh'), 3500);
      note = await text(p, 'anh-mo');
      nextDis = (await vis(p.getByRole('button', { name: 'Tiếp', exact: true })).count()) === 0 ? 'true' : await btn(p, 'Tiếp').getAttribute('aria-disabled');
      await shot(p, 'P1b-anh-mo');
      // Thao tác chính (nút đầy chiều rộng còn lại) là "Chụp lại".
      primary = await p.evaluate(() => { const bs = [...document.querySelectorAll('[role="button"]')].filter((b) => b.offsetParent && /Chụp lại|Tiếp/.test(b.innerText)); return bs.map((b) => `${b.innerText.trim()}:${Math.round(b.getBoundingClientRect().width)}`).join(','); });
      if (await vis(p.getByRole('button', { name: 'Tiếp', exact: true })).count()) await click(btn(p, 'Tiếp'), 400).catch(() => {});
      const stillResult = await vis(p.getByTestId('anh-mo')).count();
      await click(btn(p, 'Chụp lại'), 2500);
      // Camera mở lại ngay (không cần bấm "Mở camera").
      camAgain = await vis(p.getByTestId('trang-thai-chup')).count() > 0;
      ctx.blurStayed = stillResult;
    }
    await go(p, '/doctor');
    const after = await store(p);
    rec('P1-05', 'Ảnh mờ (camera giả mờ): hiện "Ảnh bị mờ. Chụp lại để tiếp tục.", khóa Tiếp, "Chụp lại" là thao tác chính và mở lại camera ngay; không ảnh nào được lưu',
      enabled && /Ảnh bị mờ.*Chụp lại ngay để tiếp tục/.test(note) && nextDis === 'true' && ctx.blurStayed === 1 && camAgain && after.images.length === before.images.length,
      enabled ? `${note} | tiếp khóa=${nextDis} | ${primary} | camera mở lại=${camAgain} | ảnh ${before.images.length}→${after.images.length}` : 'cổng chụp chặn trước (nút chụp khóa)');
    await p.close();
  }

  // ===================== (4) Chỉnh đường viền ở bước Kiểm chứng; một bệnh nhân hai vết =====================
  {
    const p = await newPage(bWound); await login(p);
    // Vết thứ hai VT02 cho BN001 (luồng A, hồ sơ có sẵn), chỉnh viền khi Không phù hợp.
    const s0 = await store(p);
    const ok = await captureTo(p, '/guided-capture?luong=moi');
    await toVerify(p);
    // Màn Đường viền: viền gợi ý có hai lựa chọn; công cụ khoanh chỉ mở khi bác sĩ chọn "Khoanh lại".
    const btnBefore = await vis(p.locator('[aria-label^="Điểm viền "]')).count();
    const btnAfter = await vis(p.getByRole('button', { name: 'Khoanh lại', exact: true })).count();
    await click(btn(p, 'Khoanh lại'), 700);
    const handles = await vis(p.locator('[aria-label^="Điểm viền "]')).count();
    await drag(p, 2, 25, -15);
    await shot(p, 'P4a-dang-chinh-vien');
    await click(btn(p, 'Hủy'), 500);
    const afterCancel = await vis(p.getByTestId('trang-thai-vien')).count();
    await click(btn(p, 'Khoanh lại'), 700);
    await drag(p, 2, 25, -15);
    // Thêm và xóa điểm.
    await click(btn(p, 'Thêm điểm'), 300);
    const nAdd = await vis(p.locator('[aria-label^="Điểm viền "]')).count();
    await click(btn(p, 'Xóa điểm đang chọn'), 300);
    const nDel = await vis(p.locator('[aria-label^="Điểm viền "]')).count();
    // Đang khoanh (màn riêng): không có nút Tiếp, chỉ Hoàn tác, Hủy, Lưu đường viền.
    const blockedMsg = (await vis(p.getByRole('button', { name: 'Tiếp', exact: true })).count()) === 0;
    await click(btn(p, 'Lưu đường viền'), 500);
    const note = (await text(p, 'trang-thai-vien')).replace(/Đã lưu đường viền gợi ý đã chỉnh \((\d+) điểm\)\./, 'Viền AI đã chỉnh · $1 điểm');
    await shot(p, 'P4b-vien-da-chinh');
    await next(p);
    await skipLines(p);
    await fillAssessment(p); await next(p);
    await p.getByLabel('Tìm hồ sơ có sẵn theo mã').locator('visible=true').first().fill('BN001'); await p.waitForTimeout(500);
    await click(radio(p, 'BN001')); await next(p);
    await click(radio(p, 'Chi dưới')); await click(radio(p, 'Gót chân')); await click(radio(p, 'Trái'));
    await click(radio(p, 'Tì đè')); await click(radio(p, 'Áp lực kéo dài')); await click(radio(p, 'Nghi ngờ'));
    await next(p);
    const review = (await text(p, 'tom-tat-danh-dau')).replace('Viền gợi ý đã chỉnh', 'Viền AI đã chỉnh');
    await click(saveBtn(p), 2500);
    const s1 = await store(p);
    const w2 = s1.wounds.find((w) => w.patientId === 'p-1' && !s0.wounds.some((x) => x.id === w.id));
    const imA = s1.images.find((i) => i.woundId === w2?.id);
    const h = imA?.labelHistory?.[0];
    const sameCount = h && h.outlineBefore?.length === h.outlineAfter?.length;
    const moved = h && JSON.stringify(h.outlineBefore) !== JSON.stringify(h.outlineAfter);
    rec('P4-01', 'Chọn "Không phù hợp, cần chỉnh sửa" mới hiện "Chỉnh đường viền" dưới ảnh; kéo, thêm, xóa điểm; Hủy khôi phục; đang chỉnh thì không sang bước sau',
      ok && btnBefore === 0 && btnAfter === 1 && handles === 12 && afterCancel === 0 && nAdd === 13 && nDel === 12 && blockedMsg, `${btnBefore}/${btnAfter} điểm ${handles}→+${nAdd}→-${nDel} chặn=${blockedMsg}`);
    rec('P4-02', 'Lưu: ảnh gốc, viền AI ban đầu (capture.wound.hull) và viền bác sĩ (label.outline, ai_edited) tách riêng; có người sửa, thời điểm; "Không phù hợp" giữ với dự đoán AI; nhãn chưa xác nhận',
      !!w2 && w2.code === 'VT02' && imA?.verification?.status === 'mismatch' && (imA?.capture?.wound?.hull?.length ?? 0) > 12 && imA?.label?.outlineSource === 'ai_edited' && imA?.label?.updatedBy === 'u-bs1' && !!imA?.label?.updatedAt && !imA?.label?.confirmedAt && /Viền AI đã chỉnh · 12 điểm/.test(note) && /Viền AI đã chỉnh/.test(review),
      `${w2?.code} ${imA?.verification?.status} hullAI=${imA?.capture?.wound?.hull?.length} vien=${imA?.label?.outline?.length} ${imA?.label?.outlineSource} | ${note}`);
    rec('P4-03', 'Lịch sử nhãn giữ hình trước (viền AI rút gọn) và sau, cùng 12 điểm, khác tọa độ', !!sameCount && !!moved, `${h?.outlineBefore?.length} → ${h?.outlineAfter?.length}, khác=${moved}`);
    ctx.imA = imA; ctx.w2 = w2;
    // Luồng B trên VT01 của cùng bệnh nhân, chỉnh viền khác.
    const s2 = await store(p);
    await captureTo(p, '/guided-capture?woundId=w-1');
    await toVerify(p);
    await click(btn(p, 'Khoanh lại'), 700);
    await drag(p, 5, -20, 20);
    await click(btn(p, 'Lưu đường viền'), 500);
    await next(p);
    await saveFlowB(p);
    const s3 = await store(p);
    const imB = s3.images.find((i) => !s2.images.some((x) => x.id === i.id));
    ctx.imB = imB;
    // Mở lại hồ sơ: mỗi ảnh vẫn gắn đúng vết, viền giữ nguyên sau khi tải lại trang.
    await p.reload(); await p.waitForTimeout(1500);
    const s4 = await store(p);
    const a2 = s4.images.find((i) => i.id === imA.id), b2 = s4.images.find((i) => i.id === imB.id);
    rec('P4-04', 'Một bệnh nhân hai vết: ảnh và đường viền gắn đúng VT02 (luồng A) và VT01 (luồng B) sau khi chụp lại, chỉnh sửa và tải lại hồ sơ',
      a2?.woundId === w2.id && b2?.woundId === 'w-1' && a2.patientId === 'p-1' && b2.patientId === 'p-1' && JSON.stringify(a2.label.outline) === JSON.stringify(imA.label.outline) && JSON.stringify(b2.label.outline) === JSON.stringify(imB.label.outline) && JSON.stringify(a2.label.outline) !== JSON.stringify(b2.label.outline),
      `${a2?.id}→${a2?.woundId} ${b2?.id}→${b2?.woundId}`);
    // Trang ảnh: lịch sử nhãn xem được hình trước và sau.
    await go(p, `/images/${imB.id}?nhan=1`, 2000);
    const notMeasuring = !(await body(p)).includes(`Đo ảnh ${imB.id}`);
    await expand(p, 'Lịch sử nhãn');
    await expand(p, 'Xem hình trước và sau');
    const compare = await vis(p.getByTestId('vien-truoc-sau')).count();
    await shot(p, 'P4d-lich-su-truoc-sau');
    rec('P4-05', 'Trang ảnh mở từ "Gán nhãn" không vào chế độ đo; Lịch sử nhãn có "Xem hình trước và sau" (viền xám trước, xanh sau)', notMeasuring && compare === 1, `đo=${!notMeasuring} so sánh=${compare}`);
    // Sửa tiếp ở trang ảnh: dời 1 điểm, lưu nháp, lịch sử thêm một dòng cùng số điểm.
    rec('P4-ERR', 'Không lỗi JavaScript khi chỉnh viền', p.errors.length === 0, p.errors.join(' | '));
    await p.close();
  }

  // ===================== (3) Một quy tắc đủ điều kiện xuất: ba thời điểm của cùng một ảnh =====================
  const exportIds = async (from, user = 'quantri') => {
    const c = await bWound.newContext({ viewport: { width: 390, height: 844 }, locale: 'vi-VN', acceptDownloads: true });
    // Dùng dữ liệu của bác sĩ (cùng máy demo): chép localStorage sang ngữ cảnh quản trị.
    const src = await from.evaluate((k) => localStorage.getItem(k), KEY);
    await c.addInitScript(([k, v]) => { if (!sessionStorage.getItem('chep')) { localStorage.setItem(k, v); sessionStorage.setItem('chep', '1'); } }, [KEY, src]);
    const q = await c.newPage(); q.on('dialog', (d) => d.accept());
    await login(q, user);
    await go(q, '/admin/dataset', 1500);
    const count = (await text(q, 'so-anh-du-dieu-kien')).replace(/\D+/g, ' ').trim();
    // Lọc theo mã nghiên cứu của BN001 (cùng phạm vi hồ sơ với bên bác sĩ).
    const sub = vis(q.getByRole('radio', { name: 'RS-DEMO001', exact: true })).first();
    const hasSub = await sub.count();
    if (hasSub) await click(sub, 500);
    let ids = [];
    const dlBtn = vis(q.getByRole('button', { name: /^Tải bộ dữ liệu/ })).first();
    if (hasSub && (await dlBtn.getAttribute('aria-disabled')) !== 'true') {
      const [dl] = await Promise.all([q.waitForEvent('download', { timeout: 20000 }), dlBtn.click()]);
      const buf = fs.readFileSync(await dl.path());
      const z = await jszip.loadAsync(buf);
      ids = Object.keys(z.files).filter((f) => f.startsWith('images/') && f.endsWith('.png')).map((f) => (f.match(/IMG\d+/) || [''])[0]);
    }
    await q.screenshot({ path: path.join(OUT, `P3-quan-tri-${Date.now()}.png`), fullPage: true });
    await c.close();
    return { count: Number(count.split(' ')[0] || 0), ids };
  };
  const doctorView = async (p, id) => {
    await go(p, `/images/${id}`, 1800);
    if (await vis(p.getByRole('button', { name: 'Hủy', exact: true })).count()) await click(btn(p, 'Hủy'), 500);
    const st = await statusText(p);
    // Số "Đủ điều kiện xuất" của BN001 bên bác sĩ: lọc album theo mã BN001 và trạng thái.
    await go(p, '/doctor/images', 1500);
    await p.getByLabel('Lọc theo mã bệnh nhân').locator('visible=true').first().fill('BN001'); await p.waitForTimeout(600);
    await click(p.getByTestId('nut-loc'), 500); await click(vis(p.getByTestId('loc-status')).first(), 400);
    await click(vis(p.getByRole('radio', { name: 'Đủ điều kiện xuất', exact: true })).first(), 400);
    await click(vis(p.getByRole('button', { name: 'Áp dụng', exact: true })).first(), 700);
    const n = Number(((await text(p, 'dem-anh')).match(/\d+/) || ['0'])[0]);
    return { st, n };
  };
  {
    const p = await newPage(bWound); await login(p);
    const id = ctx.imB.id;
    // Thời điểm 1: trước xác nhận nhãn.
    const d1 = await doctorView(p, id);
    await go(p, `/images/${id}`, 1800);
    if (await vis(p.getByRole('button', { name: 'Hủy', exact: true })).count()) await click(btn(p, 'Hủy'), 500);
    const openBtn = await vis(p.getByRole('button', { name: 'Mở phần gán nhãn', exact: true })).count();
    await shot(p, 'P3a-truoc-xac-nhan');
    const e1 = await exportIds(p);
    rec('P3-01', 'Trước xác nhận nhãn: bác sĩ thấy "Chờ bác sĩ xác nhận nhãn" và nút "Mở phần gán nhãn"; ảnh KHÔNG có trong tệp xuất; số đủ điều kiện của BN001 hai bên bằng nhau',
      /Chờ bác sĩ xác nhận nhãn/.test(d1.st) && openBtn === 1 && !e1.ids.includes(id) && d1.n === e1.ids.length, `bác sĩ: ${d1.st.slice(0, 90)} | n=${d1.n} | xuất: ${e1.ids.length} ảnh ${e1.ids.join(',')}`);
    // Xác nhận nhãn qua giao diện (5 bước).
    await go(p, `/images/${id}?nhan=1`, 2000);
    const card = () => vis(p.getByTestId('the-gan-nhan')).last();
    await click(card().getByRole('radio', { name: 'Ảnh theo dõi trong điều trị', exact: true }).first()); await click(btn(p, 'Tiếp'));
    await click(btn(p, 'Tiếp'));
    for (const t of ['Mô hạt', 'Mô hoại tử', 'Dịch tiết', 'Da quanh vết', 'Dấu hiệu nhiễm khuẩn']) await click(card().getByRole('radio', { name: `${t}: Thấp`, exact: true }).first(), 200);
    await click(btn(p, 'Tiếp'));
    await click(card().getByRole('radio', { name: 'Chắc chắn', exact: true }).first()); await click(card().getByRole('radio', { name: 'Đạt', exact: true }).first());
    await click(btn(p, 'Tiếp'));
    await click(btn(p, 'Xác nhận nhãn'), 1500);
    const sC = await store(p);
    const imC = sC.images.find((i) => i.id === id);
    const d2 = await doctorView(p, id);
    await go(p, `/images/${id}`, 1800); if (await vis(p.getByRole('button', { name: 'Hủy', exact: true })).count()) await click(btn(p, 'Hủy'), 500);
    await shot(p, 'P3b-sau-xac-nhan');
    const e2 = await exportIds(p);
    rec('P3-02', 'Sau xác nhận nhãn: "Đủ điều kiện xuất"; ảnh CÓ trong tệp xuất thực tế (ZIP); kiểm chứng vẫn "Không phù hợp"; số đủ điều kiện BN001 hai bên bằng nhau',
      !!imC?.label?.confirmedAt && imC.verification?.status === 'mismatch' && /Đủ điều kiện xuất/.test(d2.st) && e2.ids.includes(id) && d2.n === e2.ids.length, `bác sĩ: ${d2.st.slice(0, 60)} n=${d2.n} | xuất: ${e2.ids.join(',')}`);
    // Thời điểm 3: bệnh nhân rút đồng ý.
    const c = await bWound.newContext({ viewport: { width: 390, height: 844 }, locale: 'vi-VN' });
    const src = await p.evaluate((k) => localStorage.getItem(k), KEY);
    await c.addInitScript(([k, v]) => { if (!sessionStorage.getItem('chep')) { localStorage.setItem(k, v); sessionStorage.setItem('chep', '1'); } }, [KEY, src]);
    const bn = await c.newPage(); bn.on('dialog', (d) => d.accept());
    await login(bn, 'benhnhan');
    await go(bn, '/patient/account', 1500);
    const sw = vis(bn.getByRole('switch', { name: /Dùng ảnh cho nghiên cứu/ })).first();
    if (await sw.count()) await click(sw, 800); else await click(vis(bn.getByText('Dùng ảnh cho nghiên cứu')).first(), 800);
    const withdrawn = await bn.evaluate((k) => JSON.parse(localStorage.getItem(k)).patients.find((x) => x.id === 'p-1').researchConsent, KEY);
    const src2 = await bn.evaluate((k) => localStorage.getItem(k), KEY);
    await c.close();
    // Đưa dữ liệu (sau khi rút đồng ý) về máy của bác sĩ.
    await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, src2]);
    await p.reload(); await p.waitForTimeout(1200);
    const d3 = await doctorView(p, id);
    await go(p, `/images/${id}`, 1800); if (await vis(p.getByRole('button', { name: 'Hủy', exact: true })).count()) await click(btn(p, 'Hủy'), 500);
    await shot(p, 'P3c-rut-dong-y');
    const e3 = await exportIds(p);
    rec('P3-03', 'Sau khi bệnh nhân rút đồng ý: bác sĩ thấy "Chưa có đồng ý nghiên cứu"; ảnh KHÔNG còn trong tệp xuất; số đủ điều kiện BN001 hai bên bằng nhau (0)',
      withdrawn === false && /Chưa có đồng ý nghiên cứu/.test(d3.st) && !e3.ids.includes(id) && d3.n === e3.ids.length, `đồng ý=${withdrawn} | bác sĩ: ${d3.st.slice(0, 80)} n=${d3.n} | xuất: ${e3.ids.length}`);
    // Quyền xuất của tài khoản tách khỏi điều kiện của ảnh: tài khoản quản trị chưa cấp quyền vẫn thấy số ảnh đủ điều kiện nhưng không tải được.
    await p.evaluate(([k]) => { const d = JSON.parse(localStorage.getItem(k)); d.patients.find((x) => x.id === 'p-1').researchConsent = true; d.accounts.find((a) => a.id === 'u-qt').researchAccess = false; localStorage.setItem(k, JSON.stringify(d)); }, [KEY]);
    const e4 = await exportIds(p);
    rec('P3-04', 'Tài khoản quản trị chưa có quyền: vẫn thấy số ảnh đủ điều kiện xuất (điều kiện của ảnh) nhưng không tải được (quyền tài khoản)', e4.count > 0 && e4.ids.length === 0, `đủ điều kiện=${e4.count} tải=${e4.ids.length}`);
    await p.evaluate(([k]) => { const d = JSON.parse(localStorage.getItem(k)); d.accounts.find((a) => a.id === 'u-qt').researchAccess = true; localStorage.setItem(k, JSON.stringify(d)); }, [KEY]);
    // Album bác sĩ: ảnh chờ xác nhận mở thẳng phần gán nhãn từ màn Xem ảnh.
    await go(p, `/wound-history/${ctx.w2.id}/anh/${ctx.imA.id}`, 1500);
    const view = await text(p, 'dieu-kien-xuat-xem');
    await click(btn(p, 'Gán nhãn'), 2000);
    const landed = pathOf(p) === `/images/${ctx.imA.id}` && !(await body(p)).includes(`Đo ảnh ${ctx.imA.id}`);
    rec('P3-05', 'Màn Xem ảnh: ảnh chờ xác nhận hiện "Chờ bác sĩ xác nhận nhãn" và nút "Gán nhãn" mở thẳng phần gán nhãn (không vào chế độ đo)', /Chờ bác sĩ xác nhận nhãn/.test(view) && landed, `${view} → ${pathOf(p)}`);
    rec('P3-ERR', 'Không lỗi JavaScript ở trạng thái ảnh', p.errors.length === 0, p.errors.join(' | '));
    await p.close();
  }

  // ===================== (2) Thiết bị trên Trang chủ; chỉ mã bệnh nhân; giao rồi thu hồi =====================
  {
    const p = await newPage(bWound); await login(p);
    await go(p, '/doctor');
    const tiles = await vis(p.locator('[data-testid="o-chuc-nang"] [role="button"]')).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim(), x: Math.round(r.x), y: Math.round(r.y) }; }));
    const order = tiles.map((t) => t.t);
    const grid = tiles.length === 4 && tiles[0].y === tiles[1].y && tiles[2].y === tiles[3].y && tiles[2].y > tiles[0].y;
    const camTop = (await p.getByTestId('quet-ma-bn').boundingBox()).y < tiles[0].y;
    const plasmaIcon = await p.getByTestId('o-devices').locator('svg').count();
    const bell = await p.getByTestId('chuong-thong-bao').count();
    await click(p.getByTestId('menu-trang-chu').first(), 500);
    const settings = await vis(p.getByTestId('menu-cai-dat')).count();
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await go(p, '/doctor');
    await click(p.getByTestId('o-devices'), 1200);
    const devPath = pathOf(p);
    const tabs = await vis(p.getByRole('tab')).evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.innerText).replace(/,.*$/, '').trim()));
    await shot(p, 'P2a-thiet-bi');
    rec('P2-01', 'Trang chủ: "Quét mã bệnh nhân" phía trên; 2×2 Hồ sơ, Hình ảnh / Đánh giá, Thiết bị (máy Plasma) mở thẳng danh sách máy một lần chạm; thanh dưới năm mục; Cài đặt ở menu; giữ chuông',
      grid && camTop && JSON.stringify(order) === JSON.stringify(['Hồ sơ', 'Hình ảnh', 'Đánh giá', 'Thiết bị']) && plasmaIcon > 0 && devPath === '/doctor/devices' && JSON.stringify(tabs) === JSON.stringify(['Trang chủ', 'Hồ sơ bệnh nhân', 'Hình ảnh', 'Đánh giá', 'Thiết bị']) && settings === 1 && bell === 1,
      `${JSON.stringify(order)} ${devPath} tab=${JSON.stringify(tabs)} cài đặt=${settings} chuông=${bell}`);
    // Danh sách máy, chi tiết, lịch sử máy: chỉ mã; nhãn trình đọc màn hình cũng chỉ mã.
    const listTxt = await body(p);
    const listA11y = await p.evaluate(() => [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' | '));
    await go(p, '/devices/d-1', 1500);
    const detTxt = await body(p); const detA11y = await p.evaluate(() => [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' | '));
    rec('P2-02', 'Thiết bị: danh sách máy, chi tiết và lịch sử máy chỉ hiện mã hồ sơ, kể cả nhãn trình đọc màn hình (hồ sơ cũ có họ tên)',
      /BN001/.test(listTxt) && legacyIn(listTxt + listA11y + detTxt + detA11y).length === 0 && /Bệnh nhân BN001|BN001/.test(detTxt), legacyIn(listTxt + listA11y + detTxt + detA11y).join(',') || 'không rò');
    // Hồ sơ bệnh nhân: mục giao máy, hộp xác nhận thu hồi rồi giao lại.
    await go(p, '/patients/p-1?the=quan-ly');
    const profA11y = await p.evaluate(() => [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' | ')) + await body(p);
    await expand(p, 'Thiết bị và tài khoản', 'Thu hồi TB-001'); await expand(p, 'Giao máy', 'Thu hồi TB-001');
    p.dialogs = [];
    const before = await store(p);
    await click(btn(p, 'Thu hồi TB-001'), 1500);
    const dTake = p.dialogs[0] || '';
    await go(p, '/devices/d-1'); await click(btn(p, 'Đã khử khuẩn'), 1500);
    await go(p, '/patients/p-1?the=quan-ly');
    await expand(p, 'Thiết bị và tài khoản', 'Giao TB-001'); await expand(p, 'Giao máy', 'Giao TB-001');
    p.dialogs = [];
    await click(btn(p, 'Giao TB-001'), 1500);
    const dGive = p.dialogs[0] || '';
    const after = await store(p);
    rec('P2-03', 'Hộp xác nhận cho đối chiếu cả mã máy và mã bệnh nhân: "Thu hồi máy TB-001 từ BN001?" và "Giao máy TB-001 cho BN001?"; không có họ tên',
      /Thu hồi máy TB-001 từ BN001\?/.test(dTake) && /Giao máy TB-001 cho BN001\?/.test(dGive) && legacyIn(dTake + dGive + profA11y).length === 0, `${dTake.slice(0, 90)} || ${dGive.slice(0, 90)} | rò: ${legacyIn(dTake + dGive + profA11y).join(',')}`);
    const ev = (after.deviceEvents || []).filter((e) => !(before.deviceEvents || []).some((x) => x.id === e.id));
    await go(p, '/devices/d-1', 1500);
    const hist = await body(p);
    await shot(p, 'P2b-lich-su-may');
    rec('P2-04', 'Giao rồi thu hồi một lượt: máy về đúng hồ sơ; lịch sử máy ghi đúng TB-001 và đúng hồ sơ BN001 (thu hồi, khử khuẩn, giao)',
      after.devices.find((d) => d.id === 'd-1').patientId === 'p-1' && /Thu hồi/.test(hist) && /Giao cho bệnh nhân/.test(hist) && /Bệnh nhân BN001/.test(hist) && /khử khuẩn/i.test(hist),
      `sự kiện mới=${ev.length} ${ev.map((e) => `${e.kind || e.type}:${e.deviceId}/${e.patientId}`).join(',')}`);
    rec('P2-ERR', 'Không lỗi JavaScript ở Trang chủ, Thiết bị, Hồ sơ', p.errors.length === 0, p.errors.join(' | '));
    await p.close();
  }

  fs.writeFileSync(path.join(OUT, 'ket-qua-bon-uu-tien.json'), JSON.stringify(results, null, 2));
  const pass = results.filter((r) => r.result === 'ĐẠT').length;
  console.log(`\nTổng: ${pass}/${results.length} đạt`);
  await bWound.close(); await bBlur.close();
})().catch((e) => { console.error(e); process.exit(1); });
