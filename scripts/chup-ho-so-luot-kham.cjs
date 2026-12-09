// 09/12/2026: chụp ảnh trước/sau "hồ sơ và lượt khám" cùng dữ liệu (du-lieu-ho-so-luot-kham.cjs), 390 x 844, Playwright Chromium.
// Ảnh chỉ để duyệt giao diện, không thay kiểm thử trên máy thật.
// node scripts/chup-ho-so-luot-kham.cjs <baseURL> <thư mục ảnh> <thư mục media> <truoc|sau>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('./du-lieu-ho-so-luot-kham.cjs');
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
  await s.go('/patients/p-3'); await s.shot('P1-ho-so-bn-vet-thuong');
  await s.go('/patients/p-3?the=lan-kham'); await s.shot('P2-ho-so-bn-lich-su-kham');
  await s.go('/wounds/w-5', 2000); await s.shot('W1-ho-so-vt03-dau-man');
  await s.scrollTo('lich-su-lan-kham'); await s.scroll(-150); await s.shot('W1b-ho-so-vt03-lich-su');
  await s.go('/wounds/w-4', 2000); await s.scrollTo('lich-su-lan-kham'); await s.scroll(-150); await s.shot('W2-ho-so-vt02-lich-su');
  await s.go('/visits/V-3?patientId=p-3', 2000); await s.shot('V1-lk03-tu-ho-so-bn');
  await s.scroll(700); await s.shot('V1b-lk03-tu-ho-so-bn-cuon');
  await s.go('/visits/V-3?patientId=p-3&woundId=w-5', 2000); await s.shot('V2-lk03-tu-ho-so-vt03');
  await s.scroll(700); await s.shot('V2b-lk03-tu-ho-so-vt03-cuon');
  await s.go('/visits/V-3?patientId=p-3&woundId=w-4', 2000); await s.shot('V3-lk03-vt02-hai-anh');
  await s.b.close();
})().catch((e) => { console.error(e); process.exit(1); });
