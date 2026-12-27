// Chụp ảnh TRƯỚC (master) và SAU (nhánh tối ưu) phiếu đánh giá 6 bước: 6 bước, Xem lại còn thiếu, Xem lại đủ,
// phiếu nháp khi mở ảnh mới, vùng mô chưa xác nhận. Cùng dữ liệu (du-lieu-danh-gia-6-buoc.cjs), cùng vết BN003 · VT02 (w-4).
// Ảnh chụp từ bản web đang chạy (Chromium), không dựng tay.
// node scripts/chup-anh/chup-danh-gia-toi-uu.cjs <baseURL> <thư mục ảnh> [rộngxcao,...]   (mặc định 360x800,390x844,430x932)
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('../chung/du-lieu-danh-gia-6-buoc.cjs');
const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || './anh-danh-gia-toi-uu';
const SIZES = (process.argv[4] || '360x800,390x844,430x932').split(',').map((s) => s.split('x').map(Number));
const KEY = 'plasmapro.demo.v2';
const NOW = new Date('2026-12-10T09:30:00.000Z');

async function run(W, H) {
  const dir = path.join(OUT, `${W}x${H}`);
  fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, locale: 'vi-VN' });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (u, t = 1800) => {
    await p.goto(BASE + u);
    await p.waitForTimeout(t);
  };
  const patch = (src) =>
    p.evaluate(
      ([k, s]) => {
        const d = JSON.parse(localStorage.getItem(k));
        localStorage.setItem(k, JSON.stringify(new Function('d', s)(d)));
      },
      [KEY, src],
    );
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const clickId = async (id, t = 400) => {
    if (!(await has(id))) return false;
    await tid(id)
      .scrollIntoViewIfNeeded()
      .catch(() => {});
    const ok = await tid(id)
      .click({ timeout: 2500 })
      .then(
        () => true,
        () => false,
      );
    await p.waitForTimeout(t);
    return ok;
  };
  const btn = (re) => vis(p.getByRole('button', { name: re })).last();
  const click = async (re, t = 700) => {
    const l = btn(re);
    if (!(await l.count())) return false;
    const ok = await l.click({ timeout: 2500 }).then(
      () => true,
      () => false,
    );
    await p.waitForTimeout(t);
    return ok;
  };
  const login = async (u) => {
    await go('/', 800);
    await p.evaluate(() => localStorage.clear());
    await go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(u);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click();
    await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) {
      await cb.first().click();
      await p.getByText('Đăng nhập', { exact: true }).last().click();
      await p.waitForTimeout(1200);
    }
    const skip = p.getByText('Bỏ qua');
    if (await skip.count()) {
      await skip.first().click();
      await p.waitForTimeout(500);
    }
  };
  const fresh = async () => {
    await login('bacsi');
    await patch(seed());
    await go('/', 1200);
  };
  const top = async () => {
    await p.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelectorAll('*').forEach((e) => {
        if (e.scrollTop) e.scrollTop = 0;
      });
    });
    await p.waitForTimeout(250);
  };
  const shot = async (name) => {
    await top();
    await p.screenshot({ path: path.join(dir, `${name}.png`) });
    fs.writeFileSync(path.join(dir, `${name}.txt`), await p.evaluate(() => document.body.innerText));
    console.log(`${W}x${H}`, name);
  };
  // Toàn trang: nới chiều cao khung nhìn bằng phần cuộn bên trong rồi chụp, trả lại kích thước cũ.
  const full = async (name) => {
    await top();
    const extra = await p.evaluate(() =>
      Math.max(
        0,
        ...[...document.querySelectorAll('*')]
          .map((e) => e.scrollHeight - e.clientHeight)
          .filter((x) => x > 0 && x < 20000),
      ),
    );
    await p.setViewportSize({ width: W, height: Math.min(H + extra, 7000) });
    await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(dir, `${name}-toan-trang.png`) });
    fs.writeFileSync(path.join(dir, `${name}-toan-trang.txt`), await p.evaluate(() => document.body.innerText));
    await p.setViewportSize({ width: W, height: H });
    await p.waitForTimeout(300);
  };
  const both = async (name) => {
    await shot(name);
    await full(name);
  };
  const next = async () => {
    if (!(await click(/^Tiếp tục$/, 900))) await click(/^Xem lại$/, 900);
  };
  const sheetPick = async (crit, code) => {
    if (await has(`tc-${crit}-mo-bang`)) {
      await clickId(`tc-${crit}-mo-bang`, 400);
      await clickId(`tc-${crit}-${code}`, 400);
      await click(/^Xong$/, 300);
    } else await clickId(`tc-${crit}-${code}`, 300);
  };
  const source = async () => {
    if (await has('nguon-mo-bang')) await clickId('nguon-mo-bang', 400);
    await clickId('nguon-doctor_exam', 400);
  };

  // 01..08: cùng ảnh IMG9303 (đã đo 3,6 cm², hai vùng mô chưa xác nhận).
  await fresh();
  await go('/evaluate/w-4?imageId=IMG9303', 2200);
  await sheetPick('size-edge', 'rolled');
  await both('01-kich-thuoc');
  await next();
  await both('02-thanh-phan-nen');
  // 10: thẻ vùng mô chưa xác nhận (khung nhìn đặt ở thẻ).
  if (await has('thanh-phan-nen')) {
    await top();
    await tid('thanh-phan-nen').scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
  }
  await p.screenshot({ path: path.join(dir, '10-vung-mo-chua-xac-nhan.png') });
  console.log(`${W}x${H}`, '10-vung-mo-chua-xac-nhan');
  await clickId('tc-bed-necrotic-pct-none', 300);
  await next();
  await clickId('tc-exu-amount-low', 400);
  await sheetPick('exu-type', 'serous');
  await both('03-dich-tiet');
  await next();
  await clickId('tc-peri-erythema-yes', 300);
  await both('04-da-quanh');
  await next();
  await source();
  await clickId('tc-sym-pain-3', 300);
  await both('05-trieu-chung');
  await next();
  await both('06-dien-bien');
  await next();
  await both('07-xem-lai-con-thieu');
  // Điền đủ rồi chụp lại Xem lại.
  await clickId('doan-1', 800);
  for (const k of ['length', 'width', 'area']) await clickId(`tc-size-${k}-unable`, 200);
  await clickId('doan-2', 800);
  await clickId('tc-bed-gran-pct-unable', 200);
  await clickId('tc-bed-slough-pct-unable', 200);
  await clickId('tc-bed-epi-pct-unable', 200);
  await clickId('doan-4', 800);
  await sheetPick('peri-skin', 'intact');
  await clickId('tc-peri-edema-no', 200);
  await clickId('doan-5', 800);
  await sheetPick('sym-infection', 'none_observed');
  await clickId('doan-6', 800);
  await clickId('tc-course-progress-improving', 300);
  await click(/^Xem lại$/, 900);
  await clickId('huong-continue', 200);
  await clickId('ngay-undetermined', 200);
  await clickId('chia-se-no', 200);
  await both('08-xem-lai-du');

  // 09: đã có nháp cho ảnh bệnh nhân gửi IMG9309; bác sĩ vừa chụp/chọn ảnh IMG9303 và mở phiếu cho ảnh đó.
  await fresh();
  await go('/evaluate/w-4?imageId=IMG9309', 2200);
  await sheetPick('size-edge', 'attached');
  await click(/^Lưu nháp$/, 900);
  await go('/evaluate/w-4?imageId=IMG9303', 2200);
  await both('09-nhap-khi-mo-anh-moi');
  await b.close();
}

(async () => {
  for (const [w, h] of SIZES) await run(w, h);
})();
