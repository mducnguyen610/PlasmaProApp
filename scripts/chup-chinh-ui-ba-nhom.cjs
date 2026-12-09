// 08/12/2026: chụp ảnh trước/sau "chỉnh UI/UX ba nhóm" (hồ sơ, chụp và marking, đánh giá) cùng dữ liệu (du-lieu-chinh-ui-ba-nhom.cjs),
// cùng khổ 390 x 844, Playwright Chromium, camera giả (y4m). Ảnh chỉ để duyệt giao diện, không thay kiểm thử trên máy thật.
// node scripts/chup-chinh-ui-ba-nhom.cjs <baseURL> <thư mục ảnh> <thư mục media: wound.y4m, blur.y4m> <truoc|sau>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('./du-lieu-chinh-ui-ba-nhom.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './anh';
const MEDIA = process.argv[4] || '.';
const MODE = process.argv[5] || 'sau';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

async function session(media) {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, media)}`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (url, t = 1800) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const shot = async (name) => { await p.screenshot({ path: path.join(OUT, `${name}.png`) }); console.log('ảnh', name); };
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const btnRe = (re) => vis(p.getByRole('button', { name: re })).last();
  const tryClick = async (re, t = 700) => { const l = btnRe(re); if (await l.count()) { await l.click(); await p.waitForTimeout(t); return true; } return false; };
  const scroll = async (dy) => { await p.mouse.move(195, 500); await p.mouse.wheel(0, dy); await p.waitForTimeout(500); };
  const scrollTo = async (id) => { if (await has(id)) { await tid(id).scrollIntoViewIfNeeded(); await p.waitForTimeout(400); } };
  const tap = async (id, fx, fy) => { const box = await tid(id).boundingBox(); if (!box) return; await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await p.waitForTimeout(400); };
  const login = async () => {
    await go('/', 800);
    await p.evaluate(() => localStorage.removeItem('plasmapro.session.v1'));
    await go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi');
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
    await p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, seed(TODAY)]);
  };
  const shoot = async () => {
    await tryClick(/^Mở camera$/, 1500);
    let on = false;
    for (let i = 0; i < 30 && !on; i++) { await p.waitForTimeout(500); on = (await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()) > 0; }
    return on;
  };
  const snap = async () => { await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).last().click(); await p.waitForTimeout(3500); };
  return { b, p, go, shot, tid, has, tryClick, scroll, scrollTo, tap, login, shoot, snap };
}

(async () => {
  // ===== 1. Quản lý hồ sơ =====
  let s = await session('wound.y4m');
  await s.login();
  await s.go('/patients/p-3'); await s.shot('H1-ho-so-benh-nhan-vet-thuong');
  await s.go('/patients/p-3?the=lan-kham'); await s.shot('H2-ho-so-benh-nhan-lan-kham');
  await s.go('/patients/p-3?the=quan-ly'); await s.shot('H3-ho-so-benh-nhan-quan-ly');
  await s.go('/wounds/w-4'); await s.shot('H4-ho-so-vt02-dau-man');
  await s.scrollTo('the-lich-su-lan-kham'); await s.shot('H4b-ho-so-vt02-lich-su');
  await s.scroll(1600); await s.shot('H4c-ho-so-vt02-cuoi-man');
  await s.go('/visits/V-4?patientId=p-3'); await s.shot('H5-lan-kham-lk04-tu-ho-so-bn');
  await s.go('/visits/V-3?patientId=p-3'); await s.shot('H5b-lan-kham-lk03-hai-vet');
  await s.go('/visits/V-4?patientId=p-3&woundId=w-4'); await s.shot('H6-lan-kham-lk04-tu-vt02');
  await s.go('/compare/w-4'); await s.shot('H7-so-sanh-hai-lan-kham');

  // ===== 3. Đánh giá =====
  if (MODE === 'truoc') {
    await s.go('/wounds/w-4?the=danh-gia'); await s.scrollTo('the-danh-gia'); await s.shot('D1-xem-danh-gia');
  } else {
    await s.go('/wound-assessments/w-4'); await s.shot('D1-xem-danh-gia');
    await s.scroll(900); await s.shot('D1b-xem-danh-gia-lich-su');
  }
  await s.go('/evaluate/w-4'); await s.shot('D2-dien-phieu');
  await s.scroll(700); await s.shot('D2b-dien-phieu-cuon');
  await s.go('/evaluations/e-ui-3'); await s.shot('D3-phieu-da-hoan-tat-lk03');
  await s.b.close();

  // ===== 2. Chụp ảnh và marking (ảnh đạt) =====
  s = await session('wound.y4m');
  await s.login();
  await s.go('/guided-capture?woundId=w-4&visitId=V-4', 2000);
  await s.shoot(); await s.shot('C1-chup-anh');
  await s.snap(); await s.shot('C2-kiem-tra-anh');
  if (await s.has('khung-within')) { await s.tid('khung-within').click(); await s.p.waitForTimeout(400); }
  await s.shot('C2b-kiem-tra-anh-da-chon');
  await s.tryClick(/^(Dùng ảnh này|Tiếp)$/, 900);
  await s.shot('C3-chon-diem');
  await s.tap('anh-chon-vet', 0.5, 0.5); await s.shot('C3b-chon-diem-da-cham');
  await s.tryClick(/^(Xác nhận điểm|Tiếp)$/, 900);
  await s.tap('anh-huong-dau', 0.5, 0.08); await s.shot('C4-huong-dau');
  await s.tryClick(/^(Xác nhận hướng đầu|Tiếp)$/, 900);
  await s.shot('C5-duong-vien');
  await s.b.close();

  // ===== Ảnh vượt khung, lưu ảnh một phần =====
  s = await session('wound.y4m');
  await s.login();
  await s.go('/guided-capture?woundId=w-4&visitId=V-4', 2000);
  await s.shoot(); await s.snap();
  if (await s.has('khung-beyond')) { await s.tid('khung-beyond').click(); await s.p.waitForTimeout(500); }
  await s.shot('C6-vuot-khung');
  await s.scroll(1400); await s.shot('C6b-vuot-khung-lua-chon');
  await s.tryClick(MODE === 'truoc' ? /^(Lưu ảnh một phần|Giữ ảnh một phần)$/ : /^Lưu ảnh$/, 900);
  await s.shot('C7-sau-khi-giu-anh-mot-phan');
  if (MODE === 'truoc') await s.tryClick(/^Đánh dấu trên ảnh$/, 900);
  await s.tap('anh-chon-vet', 0.55, 0.5); await s.shot('C8-anh-mot-phan-chon-diem');
  await s.tryClick(/^(Xác nhận điểm|Tiếp)$/, 900);
  await s.tap('anh-huong-dau', 0.5, 0.08); await s.shot('C9-anh-mot-phan-huong-dau');
  await s.b.close();

  // ===== Ảnh mờ =====
  s = await session('blur.y4m');
  await s.login();
  await s.go('/guided-capture?woundId=w-4&visitId=V-4', 2000);
  await s.shoot(); await s.snap(); await s.shot('C10-anh-mo');
  await s.b.close();
})().catch((e) => { console.error(e); process.exit(1); });
