// 09/12/2026: chụp ảnh trước/sau hồ sơ vết ba tab và gán vùng mô, cùng dữ liệu (du-lieu-vung-mo.cjs), 390 x 844, Playwright Chromium.
// Ảnh chỉ để duyệt giao diện, không thay kiểm thử trên máy thật.
// node scripts/chup-vung-mo.cjs <baseURL> <thư mục ảnh> <thư mục media> <truoc|sau>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('./du-lieu-vung-mo.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './anh';
const MEDIA = process.argv[4] || '.';
const MODE = process.argv[5] || 'sau';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (url, t = 1800) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const shot = async (name, full) => { await p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: !!full }); console.log('ảnh', name); };
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const scroll = async (dy) => { await p.mouse.move(195, 500); await p.mouse.wheel(0, dy); await p.waitForTimeout(500); };
  await go('/', 800);
  await p.evaluate(() => localStorage.removeItem('plasmapro.session.v1'));
  await go('/', 1000);
  await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi');
  await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
  const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
  const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  await p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, seed()]);

  // V1: danh sách vết của BN003 (ảnh bìa).
  await go('/patients/p-3', 2200); await shot('V1-bn003-danh-sach-vet');
  if (MODE === 'truoc') {
    // T1..T3: hồ sơ vết VT02 một trang dài (trước sửa).
    await go('/wounds/w-4', 2200); await shot('T1-ho-so-vet-dau');
    await scroll(700); await shot('T2-ho-so-vet-giua');
    await scroll(900); await shot('T3-ho-so-vet-cuoi');
    await go('/wound-assessments/w-4', 2000); await shot('T4-xem-danh-gia');
    await go('/images/IMG9309', 2200); await shot('T5-anh-benh-nhan-gui');
    await scroll(700); await shot('T5b-anh-benh-nhan-gui-cuon');
  } else {
    await go('/wounds/w-4', 2200); await shot('S1-tab-anh');
    await scroll(600); await shot('S1b-tab-anh-cuon');
    await go('/wounds/w-4?the=danh-gia', 2200); await shot('S2-tab-danh-gia');
    await scroll(600); await shot('S2b-tab-danh-gia-cuon');
    await go('/wounds/w-4?the=phac-do', 2200); await shot('S3-tab-phac-do');
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
