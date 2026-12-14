// 14/12/2026: chụp ảnh TRƯỚC (master) và SAU (nhánh sửa) cho phiếu đánh giá 6 bước và quản trị "Tiêu chí đánh giá".
// Cùng dữ liệu (du-lieu-danh-gia-6-buoc.cjs), cùng vết BN003 · VT02 (w-4), khung 390 x 844. Ảnh chụp từ bản web đang chạy.
// node scripts/chup-danh-gia-6-buoc.cjs <baseURL> <thư mục ảnh> <truoc|sau>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('./du-lieu-danh-gia-6-buoc.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './anh-danh-gia';
const MODE = process.argv[4] || 'truoc';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const NOW = new Date('2026-12-10T09:30:00.000Z');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN' });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (u, t = 1800) => { await p.goto(BASE + u); await p.waitForTimeout(t); };
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, src]);
  const login = async (u) => {
    await go('/', 800); await p.evaluate((k) => { const d = localStorage.getItem(k); localStorage.clear(); if (d) localStorage.setItem(k, d); }, KEY); await go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(u); await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const btn = (name) => vis(p.getByRole('button', { name, exact: true })).last();
  const hasBtn = async (name) => (await vis(p.getByRole('button', { name, exact: true })).count()) > 0;
  const click = async (l, t = 600) => { const ok = await l.click({ timeout: 2500 }).then(() => true, () => false); await p.waitForTimeout(t); return ok; };
  const clickBtn = async (name, t = 700) => ((await hasBtn(name)) ? click(btn(name), t) : (console.log('  không thấy nút', name), false));
  const top = async () => { await p.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await p.waitForTimeout(250); };
  const shot = async (name, scrollTo) => {
    await top();
    if (scrollTo && (await has(scrollTo))) { await tid(scrollTo).scrollIntoViewIfNeeded(); await p.waitForTimeout(300); }
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    fs.writeFileSync(path.join(OUT, `${name}.txt`), await p.evaluate(() => document.body.innerText));
    console.log('ảnh', name);
  };
  // Toàn trang: nới chiều cao khung nhìn bằng phần cuộn bên trong (màn dùng ScrollView riêng), chụp, rồi trả lại 844.
  const full = async (name) => {
    await top();
    const extra = await p.evaluate(() => Math.max(0, ...[...document.querySelectorAll('*')].map((e) => e.scrollHeight - e.clientHeight).filter((x) => x > 0 && x < 20000)));
    await p.setViewportSize({ width: 390, height: Math.min(844 + extra, 6000) }); await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    fs.writeFileSync(path.join(OUT, `${name}.txt`), await p.evaluate(() => document.body.innerText));
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300);
    console.log('ảnh', name);
  };

  await login('bacsi');
  await patch(seed());
  await go('/', 1500);
  if (MODE === 'truoc') {
    await go('/doctor/evaluations');
    await clickBtn('Đánh giá mới', 800);
    await shot('01-danh-sach-chon-thang');
    await go('/new-evaluation/w-4');
    await shot('02-chon-thang-tu-vet');
    await go('/evaluate/w-4?imageId=IMG9303&visitId=V-3', 2200);
    await shot('03-dien-phieu-dau');
    await full('03b-dien-phieu-toan-trang');
    await go('/evaluations/e-lk-2');
    await shot('04-phieu-revpwat-cu');
    await go('/evaluations/e-khoa-1');
    await shot('05-phieu-mau-khoa-cu', 'ket-qua-mau-khoa');
    await go('/dept-templates');
    await shot('06-mau-cua-khoa-bac-si');
    await go('/dept-template-edit');
    await shot('07-bac-si-tao-mau');
    await go('/guided-capture?woundId=w-4&anh=IMG9303', 2500);
    await shot('08-chinh-nhan-anh');
    await login('quantri');
    await go('/admin', 1500);
    await shot('09-quan-tri-trang-chu');
  }
  if (MODE === 'sau') {
    const next = async () => { for (const n of ['Tiếp tục', 'Xem lại', 'Về Xem lại']) if (await hasBtn(n)) return clickBtn(n, 900); return false; };
    await go('/doctor/evaluations');
    await clickBtn('Đánh giá mới', 800);
    await shot('01-danh-sach-chon-vet');
    await go('/new-evaluation/w-4?imageId=IMG9303', 2500);
    await shot('02-buoc-1-kich-thuoc');
    await full('02b-buoc-1-toan-trang');
    await next();
    await shot('03-buoc-2-thanh-phan-nen');
    await full('03b-buoc-2-toan-trang');
    await next();
    await shot('04-buoc-3-dich-tiet');
    await next();
    await shot('05-buoc-4-da-quanh');
    await next();
    await shot('06-buoc-5-trieu-chung');
    await next();
    await shot('07-buoc-6-dien-bien');
    await full('07b-buoc-6-toan-trang');
    await next();
    await shot('08-xem-lai');
    await full('08b-xem-lai-toan-trang');
    await clickBtn('Lưu nháp', 900);
    await go('/guided-capture?woundId=w-4&anh=IMG9303&buoc=outline', 2500);
    await shot('09-chinh-vung-do');
    await go('/guided-capture?woundId=w-4&anh=IMG9303&buoc=tissue', 2500);
    await shot('10-chinh-vung-mo');
    await go('/evaluations/e-khoa-1');
    await shot('11-phieu-mau-khoa-cu', 'ket-qua-mau-khoa');
    await go('/evaluations/e-lk-2');
    await shot('12-phieu-revpwat-cu');
    await go('/dept-templates');
    await shot('13-mau-khoa-da-bo');
    await login('quantri');
    await go('/admin', 1500);
    await shot('14-quan-tri-trang-chu');
    await go('/admin-criteria', 1500);
    await shot('15-quan-tri-tieu-chi');
    await go('/admin-criteria/size-area', 1500);
    await shot('16-sua-tieu-chi-lien-ket');
    await go('/admin-criteria/exu-type', 1500);
    await shot('17-sua-tieu-chi-lua-chon');
    await go('/admin-criteria/moi?nhom=exudate', 1500);
    await p.locator('[data-testid="o-ten"]').fill('Màu dịch');
    await p.getByPlaceholder('Lựa chọn 1').fill('Vàng');
    await p.getByPlaceholder('Lựa chọn 2').fill('Xanh');
    await shot('18-them-tieu-chi');
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
