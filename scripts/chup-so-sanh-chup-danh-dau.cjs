// 09/12/2026: chụp cùng các màn của luồng chụp trên hai bản (trước: master, sau: nhánh) với cùng dữ liệu mẫu
// (scripts/du-lieu-ho-so-vet.cjs: BN003, VT01, lượt LK02 15:10) và cùng camera giả (wound.y4m).
// node scripts/chup-so-sanh-chup-danh-dau.cjs <baseURL> <thư mục ra> <truoc|sau> <bề rộng> <thư mục media>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const fs = require('fs'), path = require('path');
const seed = require('./du-lieu-ho-so-vet.cjs');
const [BASE, OUT, BAN, W, MEDIA] = [process.argv[2], process.argv[3], process.argv[4], Number(process.argv[5] || 390), process.argv[6] || '/tmp/media'];
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
(async () => {
  const b = await pw.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage(); p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const click = async (l, t = 450) => { await l.click(); await p.waitForTimeout(t); };
  const btn = (n) => vis(p.getByRole('button', { name: n, exact: true })).last();
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const go = async (u, t = 1800) => { await p.goto(BASE + u); await p.waitForTimeout(t); };
  const shot = (n) => p.screenshot({ path: path.join(OUT, `${n}-${W}.png`) });
  const tap = async (id, fx, fy) => { const bb = await tid(id).boundingBox(); await p.mouse.click(bb.x + bb.width * fx, bb.y + bb.height * fy); await p.waitForTimeout(350); };
  await go('/', 800); await p.evaluate(() => localStorage.removeItem('plasmapro.session.v1')); await go('/', 1000);
  await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi'); await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
  { const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); } }
  { const sk = p.getByText('Bỏ qua'); if (await sk.count()) { await sk.first().click(); await p.waitForTimeout(500); } }
  await p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, seed(TODAY)]);
  const shoot = async () => {
    await click(btn('Mở camera'), 1500);
    for (let i = 0; i < 30; i++) { await p.waitForTimeout(500); if (await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()) break; }
    await click(btn('Chụp ảnh'), 4000);
  };
  const open = async () => { await go('/wounds/w-3', 1800); await click(vis(p.getByRole('button', { name: /^Thêm ảnh vào lần khám này \(LK02/ })).last(), 1600); };

  await open();
  await shot('01-man-chup');
  await shoot();
  // Cặp ảnh: 01 chụp, 02 sau khi chụp, 03 phân loại, 04 đánh dấu, 05 kiểm chứng viền, 06 số đo ở Kiểm chứng, 07 đánh giá,
  // 08 vượt khung, 09 sau khi giữ ảnh một phần (bản trước: bước kế tiếp sau Vượt khung).
  if (BAN === 'truoc') {
    await shot('02-sau-khi-chup');
    await click(btn('Tiếp'), 600);
    await shot('03-phan-loai');
    await click(tid('khung-within'), 400); await click(btn('Tiếp'), 600);
    await tap('khung-danh-dau', 0.5, 0.08);
    await shot('04-danh-dau');
    await click(btn('Tiếp'), 600);
    await shot('05-kiem-chung-vien');
    await click(vis(p.getByRole('radio', { name: 'Phù hợp', exact: true })).first(), 300);
    await tid('dien-tich').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    await shot('06-kiem-chung-so-do');
    await click(btn('Tiếp'), 600);
    await shot('07-danh-gia');
    await open(); await shoot(); await click(btn('Tiếp'), 600);
    await click(tid('khung-beyond'), 500);
    await shot('08-vuot-khung');
    await click(btn('Tiếp'), 600);
    await shot('09-giu-anh-mot-phan');
  } else {
    await shot('02-sau-khi-chup');
    await shot('03-phan-loai');
    await click(tid('khung-within'), 400); await click(btn('Tiếp'), 600);
    await tap('anh-chon-vet', 0.47, 0.5);
    await click(btn('Tiếp'), 600);
    await tap('anh-huong-dau', 0.5, 0.08);
    await shot('04-danh-dau');
    await click(btn('Tiếp'), 600);
    await shot('05-kiem-chung-vien');
    await click(btn('Xác nhận đường viền'), 600);
    await tap('anh-duong-dai', 0.33, 0.52); await tap('anh-duong-dai', 0.62, 0.52);
    await click(btn('Xác nhận đường dài'), 600);
    await tap('anh-duong-rong', 0.47, 0.38); await tap('anh-duong-rong', 0.47, 0.66);
    await click(btn('Xác nhận đường rộng'), 700);
    await shot('06-kiem-chung-so-do');
    await click(btn('Tiếp'), 600);
    await shot('07-danh-gia');
    await open(); await shoot();
    await click(tid('khung-beyond'), 500);
    await tid('nhanh-vuot-khung').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    await shot('08-vuot-khung');
    await click(tid('nhanh-vuot-khung').getByRole('button', { name: 'Giữ ảnh một phần', exact: true }), 500);
    await tid('nhanh-vuot-khung').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    await shot('09-giu-anh-mot-phan');
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
