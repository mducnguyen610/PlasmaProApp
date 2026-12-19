// 02/12/2026: kiểm thử "Cập nhật dashboard và điều hướng bác sĩ" trên nhánh thuyết trình.
// Trang chủ bác sĩ có bốn ô chức năng và năm tab, gồm cả Trang chủ.
// màn Dữ liệu cũ gộp vào Hình ảnh (bộ lọc, trạng thái dữ liệu, số liệu); bệnh nhân và quản trị không đổi.
// Chạy trên bản web tĩnh, dữ liệu mô phỏng, Playwright Chromium. Không thay cho thử trên điện thoại thật.
// Chạy: node scripts/kiem-thu-dashboard-cai-dat.cjs <baseURL> <thư mục kết quả>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8803';
const OUT = process.argv[3] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
const rec = (id, name, pass, detail = '') => {
  const result = pass ? 'ĐẠT' : 'LỖI';
  results.push({ id, name, result, detail: String(detail) });
  console.log(result.padEnd(6), id, name, detail ? `| ${detail}` : '');
};

(async () => {
  const b = await chromium.launch();
  const newPage = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'vi-VN' });
    const p = await ctx.newPage();
    p.errors = [];
    p.on('dialog', (d) => d.accept());
    p.on('pageerror', (e) => p.errors.push(e.message));
    return p;
  };
  const vis = (l) => l.locator('visible=true');
  const click = async (l, t = 400) => { await l.click(); await l.page().waitForTimeout(t); };
  const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  const go = async (p, url, t = 1500) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const path_ = (p) => new URL(p.url()).pathname.replace(/\/$/, '');
  const login = async (p, user = 'bacsi') => {
    await go(p, '/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  // Hai tab lọc phiếu đánh giá nằm bên trong màn, không thuộc thanh điều hướng.
  const tabs = async (p) => vis(p.getByRole('tab')).evaluateAll((els) => els.map((e) => ({
    name: (e.getAttribute('aria-label') || '').split(',')[0],
    on: e.getAttribute('aria-selected') === 'true',
  })).filter(t => !['Cần đánh giá', 'Đã đánh giá'].includes(t.name)));
  const tileCount = (p) => vis(p.locator('[data-testid^="anh-IMG"]')).count();

  {
    const p = await newPage(); await login(p);
    // D01 Trang chủ
    await go(p, '/doctor');
    const tiles = await vis(p.locator('[data-testid="o-chuc-nang"] [role="button"]')).evaluateAll((els) => els.map((e) => {
      const r = e.getBoundingClientRect(); return { t: e.innerText.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim(), w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) };
    }));
    const primary = await vis(p.getByTestId('quet-ma-bn')).count();
    const sameSize = tiles.every((t) => Math.abs(t.w - tiles[0].w) <= 1 && t.h === tiles[0].h);
    const grid = tiles.length === 4 && tiles[0].y === tiles[1].y && tiles[2].y === tiles[3].y && tiles[2].y > tiles[0].y && tiles[0].x === tiles[2].x;
    const homeBody = await p.evaluate(() => document.body.innerText);
    await shot(p, 'D01-trang-chu');
    // 05/12/2026: ô thứ tư là Thiết bị (mở thẳng quản lý thiết bị); Cài đặt chuyển vào menu góc phải.
    rec('D01', 'Trang chủ: một nút Quét mã bệnh nhân, đúng 4 ô 2×2 cùng cỡ theo thứ tự Hồ sơ, Hình ảnh, Đánh giá, Thiết bị; không có Dữ liệu',
      primary === 1 && JSON.stringify(tiles.map((t) => t.t)) === JSON.stringify(['Hồ sơ', 'Hình ảnh', 'Đánh giá', 'Thiết bị']) && sameSize && grid && !/Dữ liệu/.test(homeBody),
      JSON.stringify(tiles));
    const homeTabs = await tabs(p);
    rec('D02', 'Trang chủ có năm tab và chỉ chọn Trang chủ', homeTabs.length === 5 && homeTabs[0].name === 'Trang chủ' && homeTabs[0].on && !homeTabs.slice(1).some(t => t.on), JSON.stringify(homeTabs));

    // D03 Mỗi ô mở đúng màn, mục tương ứng trên thanh dưới đang chọn; quay lại về Trang chủ
    const want = { 'Hồ sơ bệnh nhân': '/doctor/patients', 'Hình ảnh': '/doctor/images', 'Đánh giá': '/doctor/evaluations', 'Thiết bị': '/doctor/devices' };
    const got = [];
    for (const [name, url] of Object.entries(want)) {
      await go(p, '/doctor');
      await click(vis(p.getByTestId('o-chuc-nang').getByRole('button', { name, exact: true })).first(), 1200);
      const at = path_(p);
      const t = await tabs(p);
      const sel = t.filter((x) => x.on).map((x) => x.name);
      await click(vis(p.getByRole('tab', { name: 'Trang chủ', exact: true })).first(), 1000);
      got.push({ name, at, tabs: t.map((x) => x.name).join(','), sel: sel.join(','), back: path_(p) });
    }
    rec('D03', 'Chạm từng ô mở đúng màn; mục đó sáng trên thanh dưới; quay lại về Trang chủ',
      got.every((g) => g.at === want[g.name] && g.sel === g.name && g.back === '/doctor'), JSON.stringify(got));
    rec('D04', 'Thanh dưới đúng 5 mục Trang chủ | Hồ sơ bệnh nhân | Hình ảnh | Đánh giá | Thiết bị, không có Dữ liệu, Cài đặt',
      got.every((g) => g.tabs === 'Trang chủ,Hồ sơ bệnh nhân,Hình ảnh,Đánh giá,Thiết bị'), got[0]?.tabs);

    // D05 Chuyển giữa các mục bằng thanh dưới
    await go(p, '/doctor/patients');
    await click(vis(p.getByRole('tab', { name: 'Thiết bị', exact: true })).first(), 1200);
    const atSettings = path_(p);
    const settingsSel = (await tabs(p)).find((x) => x.on)?.name;
    const gearOn = await vis(p.getByRole('tab', { name: 'Thiết bị', exact: true })).first().innerHTML();
    await shot(p, 'D05-cai-dat-thanh-duoi');
    await click(vis(p.getByRole('tab', { name: 'Hình ảnh', exact: true })).first(), 1200);
    const atImages = path_(p);
    rec('D05', 'Thanh dưới: Thiết bị mở màn quản lý thiết bị hiện có (/doctor/devices), mục sáng rõ; chuyển sang Hình ảnh được',
      atSettings === '/doctor/devices' && settingsSel === 'Thiết bị' && atImages === '/doctor/images', `${atSettings} ${settingsSel} ${atImages} svg=${/svg/.test(gearOn)}`);

    // D06 Quét mã bệnh nhân
    await go(p, '/doctor');
    await click(p.getByTestId('quet-ma-bn'), 1200);
    rec('D06', 'Quét mã mở bước nhận diện bệnh nhân trước khi chụp', path_(p) === '/patients/new', path_(p));

    // D07 Menu Thiết bị
    await go(p, '/doctor');
    await click(p.getByTestId('menu-trang-chu').first(), 600);
    const devItem = await vis(p.getByTestId('menu-thiet-bi')).count();
    const setItem = await vis(p.getByTestId('menu-cai-dat')).count();
    const faultItem = await vis(p.getByTestId('menu-may-loi')).count();
    await shot(p, 'D07-menu-cai-dat');
    await click(vis(p.getByTestId('menu-cai-dat')).first(), 1200);
    rec('D07', 'Menu góc phải có Cài đặt (mở /doctor/account) và Máy báo lỗi; Thiết bị không lặp trong menu vì đã có ô riêng', devItem === 0 && setItem === 1 && faultItem === 1 && path_(p) === '/doctor/account', `${devItem} ${setItem} ${faultItem} ${path_(p)}`);

    // D08 Cài đặt giữ đủ chức năng
    await go(p, '/doctor/account');
    await click(vis(p.getByTestId('cai-dat-ca-nhan').getByRole('button')).first(), 450);
    await click(vis(p.getByTestId('cai-dat-thong-tin').getByRole('button')).first(), 450);
    const sBody = await p.evaluate(() => document.body.innerText);
    const need = ['@bacsi', 'Email', 'Quyền nghiên cứu', 'Đổi mật khẩu', 'Thông báo', 'Giao diện', 'Thông tin ứng dụng', 'Plasma Pro', 'Điều khoản', 'Đăng xuất'];
    const missing = need.filter((t) => !sBody.includes(t));
    await click(vis(p.getByRole('button', { name: 'Đăng xuất', exact: true })).first(), 600);
    const askLogout = await vis(p.getByTestId('hoi-dang-xuat')).count();
    await shot(p, 'D08-cai-dat');
    rec('D08', 'Cài đặt: tài khoản, đổi mật khẩu, thông báo, giao diện, thông tin ứng dụng, đăng xuất (có hộp xác nhận)', missing.length === 0 && !sBody.includes('Hướng dẫn sử dụng') && askLogout > 0, missing.join(','));

    // D09 Liên kết cũ /doctor/dataset chuyển sang Hình ảnh
    await go(p, '/doctor/dataset', 2000);
    rec('D09', 'Liên kết cũ /doctor/dataset không hỏng: chuyển sang Hình ảnh', path_(p) === '/doctor/images', path_(p));

    // 02/12/2026 (bộ lọc thu gọn): bộ lọc mở trong bảng; mỗi tiêu chí một hàng, chọn trong danh sách riêng, Áp dụng mới lọc.
    const openF = async () => { await click(p.getByTestId('nut-loc'), 500); };
    const pick = async (key, name) => { await click(vis(p.getByTestId(`loc-${key}`)).first(), 400); await click(vis(p.getByRole('radio', { name, exact: true })).first(), 400); };
    const apply = async () => { await click(vis(p.getByRole('button', { name: 'Áp dụng', exact: true })).first(), 600); };
    // D10 Album: đủ bộ lọc gộp từ Dữ liệu
    await go(p, '/doctor/images');
    const d = await store(p);
    const me = d.accounts?.find((a) => a.username === 'bacsi')?.id || 'u-bs1';
    const mine = d.patients.filter((x) => x.doctorId === me && !x.archivedAt).map((x) => x.id);
    const imgs = d.images.filter((im) => mine.includes(im.patientId));
    const total = await tileCount(p);
    await openF();
    const fBody = await vis(p.getByTestId('bang-loc')).first().innerText();
    // 07/12/2026: tiêu chí "Dữ liệu" đổi tên "Điều kiện xuất" (quy tắc chung với quản trị).
    const groups = ['Ngày chụp', 'Vết thương', 'Nguyên nhân', 'Kiểm chứng', 'Điều kiện xuất'].filter((t) => fBody.includes(t));
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    rec('D10', 'Hình ảnh có đủ bộ lọc của màn Dữ liệu cũ: ngày, vết thương, nguyên nhân, kiểm chứng, trạng thái dữ liệu; một danh sách ảnh', groups.length === 5 && total === imgs.length && await vis(p.getByTestId('danh-sach-du-lieu')).count() === 0, `${groups.join(',')} | ${total}/${imgs.length}`);

    // D11 Lọc Chưa kiểm chứng
    await openF(); await pick('verify', 'Chưa kiểm chứng'); await apply();
    const unver = await tileCount(p);
    const expUnver = imgs.filter((im) => !im.verification).length;
    rec('D11', 'Lọc "Chưa kiểm chứng" ra đúng số ảnh chưa có kiểm chứng', unver === expUnver, `${unver}/${expUnver}`);
    await click(vis(p.getByTestId('loc-chip-verify')).first(), 600);

    // D12 Lọc Chưa ghi nguyên nhân
    await openF(); await pick('cause', 'Chưa ghi nguyên nhân'); await apply();
    const noCause = await tileCount(p);
    const expNoCause = imgs.filter((im) => !d.wounds.find((w) => w.id === im.woundId)?.cause).length;
    rec('D12', 'Lọc "Chưa ghi nguyên nhân" ra đúng số ảnh', noCause === expNoCause, `${noCause}/${expNoCause}`);
    await click(vis(p.getByTestId('loc-chip-cause')).first(), 600);
    const cleared = await tileCount(p);

    // D13 Tổng quan dữ liệu: số theo trạng thái cộng lại bằng tổng; chạm số lọc đúng bấy nhiêu ảnh
    await p.getByTestId('menu-album').click(); await p.waitForTimeout(400);
    await click(p.getByTestId('tong-quan-du-lieu'), 600);
    const stats = await vis(p.locator('[data-testid^="so-"][role="button"]')).evaluateAll((els) => els.map((e) => ({ id: e.getAttribute('data-testid'), n: Number(e.innerText.split('\n')[0]) })));
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    const sum = stats.reduce((a, s) => a + s.n, 0);
    const checks = [];
    for (const s of stats.filter((x) => x.n > 0)) {
      await p.getByTestId('menu-album').click(); await p.waitForTimeout(400);
      await click(p.getByTestId('tong-quan-du-lieu'), 600);
      await click(vis(p.getByTestId(s.id)).first(), 600);
      checks.push({ id: s.id, n: s.n, shown: await tileCount(p) });
      await click(vis(p.getByTestId('loc-chip-status')).first(), 600);
    }
    await p.getByTestId('menu-album').click(); await p.waitForTimeout(400);
    await click(p.getByTestId('tong-quan-du-lieu'), 600);
    await shot(p, 'D13-tong-quan-du-lieu');
    const exportBtn = await p.getByRole('button', { name: /Tải bộ dữ liệu|Xuất/ }).count();
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    rec('D13', 'Tổng quan dữ liệu: số theo trạng thái cộng lại bằng tổng ảnh; chạm một số lọc đúng bấy nhiêu ảnh; không có nút xuất ở bác sĩ',
      cleared === imgs.length && sum === imgs.length && checks.length > 0 && checks.every((c) => c.n === c.shown) && exportBtn === 0, `${sum}/${imgs.length} ${JSON.stringify(checks)}`);

    // D14 Album -> Xem ảnh -> Chi tiết -> quay lại hai lần về album, bộ lọc còn
    await openF(); await pick('range', '90 ngày gần nhất'); await apply();
    const n90 = await tileCount(p);
    await click(vis(p.locator('[data-testid^="anh-IMG"]')).first(), 1500);
    const atPrev = /\/wound-history\/[^/]+\/anh\//.test(path_(p));
    await click(vis(p.getByTestId('anh-xem-truoc')).first(), 1500);
    const atDet = /^\/images\//.test(path_(p));
    await p.goBack(); await p.waitForTimeout(1000); await p.goBack(); await p.waitForTimeout(1200);
    rec('D14', 'Album -> Xem ảnh -> Chi tiết; quay lại về album, bộ lọc giữ nguyên', atPrev && atDet && path_(p) === '/doctor/images' && await tileCount(p) === n90 && await vis(p.getByTestId('loc-chip-range')).count() === 1, `${atPrev} ${atDet} ${path_(p)} ${n90}`);

    // D15 Không còn liên kết tới /doctor/dataset trên các màn bác sĩ
    const pages = ['/doctor', '/doctor/patients', '/doctor/images', '/doctor/evaluations', '/doctor/account', '/doctor/devices', '/notifications', '/help', '/images/IMG0003', '/wounds/w-1'];
    const bad = [];
    for (const u of pages) {
      await go(p, u, 1200);
      const hit = await p.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => /doctor\/dataset/.test(h)).length + (/(^|\n)Dữ liệu(\n|$)/.test(document.body.innerText) ? 100 : 0));
      if (hit) bad.push(`${u}:${hit}`);
    }
    rec('D15', 'Không còn liên kết hoặc mục "Dữ liệu" độc lập trên các màn bác sĩ', bad.length === 0, bad.join(' '));
    rec('D-ERR', 'Không có lỗi JavaScript ở vai trò bác sĩ', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  // D16 Bệnh nhân và quản trị không đổi
  {
    const p = await newPage(); await login(p, 'benhnhan');
    await go(p, '/patient');
    const pt = await vis(p.locator('[data-testid="o-chuc-nang"] [role="button"]')).evaluateAll((els) => els.map((e) => e.innerText.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()));
    await click(vis(p.getByTestId('o-chuc-nang').getByRole('button')).first(), 1200);
    const ptTabs = (await tabs(p)).map((x) => x.name).join(',');
    await p.context().close();
    const a = await newPage(); await login(a, 'quantri');
    await go(a, '/admin');
    const at = await vis(a.locator('[data-testid="o-chuc-nang"] [role="button"]')).evaluateAll((els) => els.map((e) => e.innerText.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()));
    await go(a, '/admin/dataset');
    const adminExport = await a.getByRole('button', { name: /Tải bộ dữ liệu/ }).count();
    rec('D16', 'Bệnh nhân và quản trị giữ nguyên ô Trang chủ, thanh dưới; quản trị vẫn có Dữ liệu và nút xuất',
      JSON.stringify(pt) === JSON.stringify(['Lịch điều trị', 'Hồ sơ và lịch sử', 'Thiết bị', 'Cài đặt']) && ptTabs === 'Lịch điều trị,Hồ sơ và lịch sử,Thiết bị,Cài đặt'
      && at.includes('Dữ liệu') && adminExport === 1, `${pt.join('|')} / ${ptTabs} / ${at.join('|')} / ${adminExport}`);
    await a.context().close();
  }

  await b.close();
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  const fail = results.filter((r) => r.result !== 'ĐẠT').length;
  console.log(`\nTổng: ${results.length - fail}/${results.length} đạt`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
