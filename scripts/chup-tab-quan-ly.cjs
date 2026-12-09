// 09/12/2026: chụp ảnh trước/sau tab "Quản lý" hồ sơ bệnh nhân cùng dữ liệu (du-lieu-tab-quan-ly.cjs), 390 x 844, Playwright Chromium.
// Ảnh chỉ để duyệt giao diện, không thay kiểm thử trên máy thật.
// node scripts/chup-tab-quan-ly.cjs <baseURL> <thư mục ảnh> <thư mục media> <truoc|sau>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('./du-lieu-tab-quan-ly.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './anh';
const MEDIA = process.argv[4] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';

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
    await p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, seed()]);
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
  const s = await session('wound.y4m');
  await s.login();
  // Q1: tab Quản lý của BN003 (có máy, có tài khoản, có báo cáo chờ). Q1b: cuộn xuống. Q2: BN004 (chưa liên kết).
  await s.go('/patients/p-3?the=quan-ly', 2000); await s.scrollTo('the-ho-so'); await s.shot('Q1-bn003-quan-ly');
  await s.scroll(700); await s.shot('Q1b-bn003-quan-ly-cuon');
  await s.go('/patients/p-4?the=quan-ly', 2000); await s.shot('Q2-bn004-quan-ly');
  // Q3: mở rộng một mục (chỉ có ở bản sau).
  await s.go('/patients/p-3?the=quan-ly', 2000);
  if (await s.has('hang-thiet-bi')) { await s.tap('hang-thiet-bi', 0.5, 0.05); await s.shot('Q3-bn003-mo-thiet-bi'); }
  if (await s.has('hang-luu-tru')) { await s.go('/patients/p-3?the=quan-ly', 2000); await s.tap('hang-luu-tru', 0.5, 0.05); await s.shot('Q3b-bn003-mo-luu-tru'); }
  // Q4: Thông báo; Q5: báo cáo mở từ thông báo (chỉ có ở bản sau).
  await s.go('/notifications', 2000); await s.shot('Q4-thong-bao');
  if (await s.has('tb-bao-cao-r-lk-1')) { await s.tid('tb-bao-cao-r-lk-1').click(); await s.p.waitForTimeout(1500); await s.shot('Q5-bao-cao-tu-thong-bao'); }
  // Q6: tab Vết thương có dải "báo cáo cần xử lý".
  await s.go('/patients/p-3', 2000); await s.shot('Q6-bn003-vet-thuong');
  await s.b.close();
})().catch((e) => { console.error(e); process.exit(1); });
