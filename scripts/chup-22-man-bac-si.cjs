// Chụp 22 màn vai trò bác sĩ của nhánh thuyết trình (tối ưu UI/UX 22 màn, 02/12/2026), cùng dữ liệu mẫu và cùng trạng thái
// cho bản trước và bản sau. Chạy trên bản web (expo export -p web), Chromium với camera giả (video y4m).
// Không thay cho thử trên điện thoại thật.
// Chạy: node scripts/chup-22-man-bac-si.cjs <baseURL> <thư mục ảnh> <video y4m> [bề rộng=390] [hệ số cỡ chữ trình duyệt=1]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [BASE = 'http://localhost:8721', OUT = '.', VIDEO = 'wound.y4m', W = '390', ZOOM = '1'] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const errors = [];

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${VIDEO}`] });
  const ctx = await b.newContext({ viewport: { width: +W, height: 844 }, locale: 'vi-VN', permissions: ['camera'], deviceScaleFactor: 1 });
  if (ZOOM !== '1') await ctx.addInitScript((z) => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${z * 100}%`; }); }, +ZOOM);
  const p = await ctx.newPage();
  p.on('dialog', (d) => d.accept());
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && /key|hook|state update|Maximum/i.test(m.text())) errors.push(m.text().slice(0, 200)); });
  const vis = (l) => l.locator('visible=true');
  const btn = (name) => vis(p.getByRole('button', { name, exact: true })).last();
  const radio = (name) => vis(p.getByRole('radio', { name, exact: true })).first();
  const check = (scope, name) => vis(p.locator(`[data-testid="${scope}"]`)).last().getByRole('checkbox', { name, exact: true }).first();
  const click = async (l, t = 300) => { await l.click(); await p.waitForTimeout(t); };
  const next = () => click(btn('Tiếp'), 450);
  // Màn dùng ScrollView bên trong: kéo cao khung nhìn bằng phần cuộn được để chụp trọn nội dung, rồi trả lại 844.
  const shot = async (name) => {
    await p.waitForTimeout(500);
    const extra = await p.evaluate(() => {
      let best = 0;
      for (const el of document.querySelectorAll('div')) {
        const cs = getComputedStyle(el);
        if (!/(auto|scroll)/.test(cs.overflowY) || el.clientHeight < 100) continue;
        el.scrollTop = 0;
        best = Math.max(best, el.scrollHeight - el.clientHeight);
      }
      return best;
    });
    if (extra > 0) { await p.setViewportSize({ width: +W, height: 844 + extra }); await p.waitForTimeout(600); }
    await p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
    if (extra > 0) { await p.setViewportSize({ width: +W, height: 844 }); await p.waitForTimeout(300); }
    console.log('chụp', name, 844 + extra);
  };
  // Bảng trượt (Modal) phủ cửa sổ: chụp đúng khung nhìn, không kéo dài trang.
  const shotView = async (name) => { await p.screenshot({ path: path.join(OUT, `${name}.png`) }); console.log('chụp', name); };
  const go = async (url, t = 1500) => { await p.goto(BASE + url); await p.waitForTimeout(t); };

  await go('/', 1000);
  await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi');
  await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200);
  const cb = p.getByRole('checkbox');
  if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
  const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }

  await go('/doctor'); await shot('01-bs-trang-chu');
  await click(p.getByTestId('menu-trang-chu').first(), 600); await shot('01b-bs-menu-thiet-bi'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await go('/doctor/patients'); await shot('02-bs-ho-so');
  await click(p.getByTestId('nut-loc'), 600); await shotView('02b-bs-ho-so-bang-loc');
  await click(vis(p.getByTestId('loc-care')).first(), 400); await shotView('02c-bs-ho-so-chon-trang-thai');
  await click(vis(p.getByRole('radio', { name: /^Đang điều trị/ })).first(), 400);
  await click(vis(p.getByRole('button', { name: 'Áp dụng', exact: true })).first(), 600); await shot('02d-bs-ho-so-dang-loc');
  await go('/patients/new'); await shot('03-bs-tao-ho-so');
  await go('/patients/p-1'); await shot('04-bs-benh-nhan');
  await go('/wounds/w-1'); await shot('05-bs-vet-thuong');
  await go('/wound-history/w-1'); await shot('06-bs-lich-su-vet');
  await go('/new-capture'); await shot('07-bs-chon-luong');
  await go('/capture'); await shot('08-bs-luong-b-buoc-1');

  // Luồng B, VT01 của BN001.
  await go('/guided-capture?woundId=w-1');
  await click(btn('Mở camera'), 1500);
  let ok = false;
  for (let i = 0; i < 40 && !ok; i++) { await p.waitForTimeout(500); ok = (await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()) > 0; }
  if (!ok) { console.log('LỖI: cổng điều kiện chụp không đạt với video giả'); await shot('loi-cong-chup'); }
  else {
    await click(btn('Chụp ảnh'), 4500);
    await shot('09-B4-ket-qua');
    await click(btn('Tiếp'), 800);
    await click(radio('Phù hợp'));
    await shot('10-B5-kiem-chung');
    await click(btn('Tiếp'), 800);
    // 02/12/2026 (đánh giá từng bước): Bước 6 là wizard 11 tiêu chí. 11 = tiêu chí 2 Mô nền (chọn nhiều), 12 = tiêu chí 9 Hướng theo dõi (nhóm C).
    await shot('11a-B6-tieu-chi-1-chua-chon');
    await click(radio('Trung bình')); await next();
    await click(check('chon-mo-nen', 'Mô hạt')); await click(check('chon-mo-nen', 'Biểu mô mới'));
    await shot('11-B6-danh-gia-nhom-1-da-chon');
    await next();
    await click(radio('Ít')); await next();
    await click(check('chon-nhiem-trung', 'Đỏ')); await next();
    await click(check('chon-da-quanh', 'Bình thường')); await next();
    await click(radio('3')); await shot('11b-B6-tieu-chi-dau'); await next();
    await click(radio('Cải thiện')); await next();
    await click(radio('Bác sĩ thăm khám')); await next();
    await click(radio('Tiếp tục theo dõi'));
    await shot('12-B6-danh-gia-da-chon');
    await next();
    await click(vis(p.getByRole('radio', { name: /^Sau 7 ngày/ })).first()); await next();
    await click(radio('Không'));
    await click(btn('Tiếp'), 800);
    await shot('13-B7-xem-lai');
  }
  await go('/doctor/images'); await shot('14-bs-hinh-anh');
  // 02/12/2026 (bộ lọc thu gọn): bảng bộ lọc, một danh sách lựa chọn, trạng thái đang lọc, bảng Tổng quan dữ liệu.
  await click(p.getByTestId('nut-loc'), 600); await shotView('14c-bs-hinh-anh-bang-loc');
  await click(vis(p.getByTestId('loc-cause')).first(), 400); await shotView('14d-bs-hinh-anh-chon-nguyen-nhan');
  await click(vis(p.getByRole('radio', { name: 'Chưa ghi nguyên nhân', exact: true })).first(), 400);
  await click(vis(p.getByTestId('loc-range')).first(), 400); await click(vis(p.getByRole('radio', { name: '90 ngày gần nhất', exact: true })).first(), 400);
  await click(vis(p.getByRole('button', { name: 'Áp dụng', exact: true })).first(), 600); await shot('14e-bs-hinh-anh-dang-loc');
  await p.getByTestId('menu-album').click(); await p.waitForTimeout(400);
  await click(p.getByTestId('tong-quan-du-lieu'), 600); await shotView('14f-bs-tong-quan-du-lieu');
  await go('/doctor/images');
  // 02/12/2026 (album ảnh ba tầng): tầng 2 Xem ảnh mở từ ô ảnh đầu tiên.
  await click(vis(p.locator('[data-testid^="anh-IMG"]')).first(), 1500); await shot('14b-bs-xem-anh');
  await go('/images/IMG0003'); await shot('15-bs-chi-tiet-anh');
  await go('/doctor/evaluations'); await shot('16-bs-danh-gia');
  await go('/evaluate/w-1'); await shot('17-bs-danh-gia-moi');
  // Đánh giá mới: điền đủ 11 tiêu chí rồi chụp màn Xem lại.
  await click(radio('Nhẹ')); await next(); await click(check('chon-mo-nen', 'Mô hạt')); await next(); await click(radio('Ít')); await next();
  await click(check('chon-nhiem-trung', 'Không ghi nhận')); await next(); await click(check('chon-da-quanh', 'Bình thường')); await next();
  await click(radio('2')); await next(); await click(radio('Cải thiện')); await next(); await click(radio('Bác sĩ thăm khám')); await next();
  await click(radio('Tiếp tục theo dõi')); await next(); await click(vis(p.getByRole('radio', { name: /^Sau 7 ngày/ })).first()); await next();
  await click(radio('Không')); await next(); await shot('17b-bs-danh-gia-xem-lai');
  await go('/doctor/account'); await shot('18-bs-cai-dat');
  await go('/plan/p-1?woundId=w-1'); await shot('19-bs-phac-do');
  await go('/doctor/devices'); await shot('20-bs-thiet-bi');
  await go('/notifications'); await shot('21-bs-thong-bao');
  await go('/help'); await shot('22-bs-tro-giup');
  fs.writeFileSync(path.join(OUT, 'loi-trang.json'), JSON.stringify(errors, null, 2));
  console.log('lỗi trang:', errors.length);
  await b.close();
})();
