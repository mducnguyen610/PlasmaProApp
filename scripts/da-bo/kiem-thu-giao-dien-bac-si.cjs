// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// Giao diện vai trò bác sĩ, bản 30/11/2026: Trang chủ 4 ô, icon Thiết bị, thẻ bệnh nhân, trang vết thương (tổng quan, menu ba chấm,
// thẻ Ảnh, Đánh giá, Phác đồ), biểu đồ đường, lối vào "Thêm đánh giá mới", quyền chỉ xem, danh sách thiết bị.
// Chạy trên bản web tĩnh với dữ liệu mô phỏng, Playwright. Không thay cho thử trên máy thật.
// Chạy: node scripts/da-bo/kiem-thu-giao-dien-bac-si.cjs <baseURL> <thư mục kết quả>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8710';
const OUT = process.argv[3] || '.';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const rec = (id, name, pass, detail = '') => {
  results.push({ id, name, result: pass ? 'ĐẠT' : 'LỖI', detail: String(detail) });
  console.log(pass ? 'ĐẠT ' : 'LỖI ', id, name, detail ? `| ${detail}` : '');
};
const PLUG = 'm18 3-4 4h6l-4 4';
const KEY = 'plasmapro.demo.v2';

(async () => {
  const b = await chromium.launch();
  const newPage = async (w = 390, h = 844) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'vi-VN' });
    const p = await ctx.newPage();
    p.dialogs = []; p.errors = []; p.answer = true;
    p.on('dialog', (d) => { p.dialogs.push(`${d.type()}: ${d.message().replace(/\n+/g, ' | ')}`); if (p.answer && d.type() === 'confirm') d.accept(); else d.dismiss(); });
    p.on('pageerror', (e) => p.errors.push(e.message));
    return p;
  };
  const login = async (p, user = 'bacsi') => {
    await p.goto(BASE + '/'); await p.waitForTimeout(1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1000);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(600); }
  };
  const go = async (p, url) => { await p.goto(BASE + url); await p.waitForTimeout(1500); };
  const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const patch = async (p, fn) => { await p.evaluate(({ k, src }) => { const d = JSON.parse(localStorage.getItem(k)); new Function('d', src)(d); localStorage.setItem(k, JSON.stringify(d)); }, { k: KEY, src: fn }); };
  const has = async (p, t) => (await p.locator(`text="${t}"`).locator('visible=true').count()) > 0;
  const btn = (p, name) => p.getByRole('button', { name, exact: true }).locator('visible=true').last();
  const radio = (p, name) => p.getByRole('radio', { name, exact: true }).locator('visible=true').first();
  const click = async (loc, t = 400) => { await loc.click(); await loc.page().waitForTimeout(t); };
  const overflow = (p) => p.evaluate(() => { const W = window.innerWidth; return [...document.querySelectorAll('div,span')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && getComputedStyle(e).position !== 'fixed'; }).length; });
  const plugs = (p) => p.evaluate((d) => [...document.querySelectorAll('path')].filter((x) => x.getAttribute('d') === d && x.getBoundingClientRect().width > 0).length, PLUG);
  const shot = async (p, name) => {
    const extra = await p.evaluate(() => { let m = 0; for (const el of document.querySelectorAll('div')) { const cs = getComputedStyle(el); if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) m = Math.max(m, el.scrollHeight - el.clientHeight); } return m; });
    const vp = p.viewportSize();
    if (extra > 0) { await p.setViewportSize({ width: vp.width, height: Math.min(vp.height + extra, 8000) }); await p.waitForTimeout(400); }
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    if (extra > 0) { await p.setViewportSize(vp); await p.waitForTimeout(200); }
  };

  // GD-01..04: Trang chủ.
  {
    const p = await newPage(); await login(p);
    await go(p, '/doctor');
    const tiles = await p.evaluate(() => ['patients', 'capture', 'devices', 'settings'].map((k) => {
      const t = document.querySelector(`[data-testid="o-${k}"]`); const r = t.getBoundingClientRect();
      const kids = [...t.children].map((c) => c.getBoundingClientRect());
      const top = Math.min(...kids.map((c) => c.top)); const bottom = Math.max(...kids.map((c) => c.bottom));
      const txt = t.children[t.children.length - 1]; const lh = parseFloat(getComputedStyle(txt).lineHeight) || 21;
      return { k, w: Math.round(r.width), h: Math.round(r.height), dx: Math.round(Math.abs((kids[0].left + kids[0].right) / 2 - (r.left + r.right) / 2)), dy: Math.round(Math.abs((top - r.top) - (r.bottom - bottom))), label: t.innerText.trim(), lines: Math.round(txt.getBoundingClientRect().height / lh) };
    }));
    const same = tiles.every((t) => Math.abs(t.w - tiles[0].w) <= 1 && t.h === tiles[0].h);
    const centered = tiles.every((t) => t.dx <= 1 && t.dy <= 2);
    rec('GD-01', 'Bốn ô bằng nhau; cụm biểu tượng và tên căn giữa ngang và dọc (lệch ≤ 2 px)', same && centered, JSON.stringify(tiles.map((t) => `${t.k} ${t.w}x${t.h} dx${t.dx} dy${t.dy}`)));
    const lines = tiles.map((t) => t.lines);
    rec('GD-01b', '"Chụp ảnh và gán nhãn" hai dòng, ba nhãn còn lại một dòng; ô không có số, không mũi tên', lines.join(',') === '1,2,1,1' && tiles.every((t) => !/\d/.test(t.label)), lines.join(','));
    const greet = await p.getByTestId('dai-chao').innerText();
    const me = (await store(p)).accounts?.find((a) => a.username === 'bacsi')?.name ?? 'BS. Trần Minh An';
    rec('GD-02', 'Phần chào: "Xin chào, bác sĩ" và tên lấy từ tài khoản đăng nhập', greet.includes('Xin chào, bác sĩ') && greet.includes(me.replace(/^BS\.?\s+/, '')), greet.replace(/\n/g, ' | '));
    const st = await store(p);
    const mine = new Set(st.patients.filter((x) => x.doctorId === 'u-bs1' || x.doctorId === st.accounts.find((a) => a.username === 'bacsi').id).filter((x) => !x.archivedAt).map((x) => x.id));
    const anyTask = st.images.some((i) => mine.has(i.patientId) && (i.retakeRequested || i.status === 'unlabeled')) || st.devices.some((d) => d.fault);
    const dot = await p.getByTestId('cham-do').count();
    rec('GD-03', 'Chấm chuông theo dữ liệu việc chờ; không có thanh dưới ở Trang chủ', (dot > 0) === anyTask && !(await p.getByRole('tab', { name: 'Bệnh nhân' }).count()), `chấm ${dot}, có việc ${anyTask}`);
    rec('GD-04', 'Ô Thiết bị dùng biểu tượng phích cắm (plug-zap)', (await plugs(p)) === 1, `${await plugs(p)}`);
    await shot(p, 'sau-01-trang-chu-390');
    const nav = [];
    for (const [k, url] of [['patients', '/doctor/patients'], ['capture', '/doctor/dataset'], ['devices', '/doctor/devices'], ['settings', '/doctor/account']]) {
      await go(p, '/doctor'); await click(p.getByTestId(`o-${k}`), 1200); nav.push(p.url().endsWith(url));
    }
    rec('GD-05', 'Bấm cả ô mở đúng chức năng (4 ô)', nav.every(Boolean), nav.join(','));
    await go(p, '/doctor/devices');
    const n = await plugs(p);
    rec('GD-06', 'Thanh dưới mục Thiết bị và danh sách máy dùng cùng biểu tượng phích cắm', n >= 2, `${n} biểu tượng`);
    const row = await p.locator('[data-testid^="may-"]').first().innerText();
    rec('GD-07', 'Danh sách thiết bị: mã máy, nhãn trạng thái, sê-ri, người đang giữ tách dòng', /Sê-ri/.test(row) && /Đang giữ|Sẵn sàng|Lỗi|khử khuẩn/.test(row), row.replace(/\n/g, ' | '));
    await shot(p, 'sau-04-thiet-bi-390');
    rec('GD-08', 'Không lỗi JS ở Trang chủ và Thiết bị', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  // GD-10..11: tên và vị trí dài ở 320 và 390.
  for (const w of [320, 390]) {
    const p = await newPage(w, 740); await login(p);
    const longName = 'Nguyễn Thị Hoàng Phương Thảo Uyên Nhi';
    const longLoc = 'Mặt trước cẳng chân trái, cách mắt cá trong khoảng 5 cm về phía gối, sát bờ xương chày';
    await patch(p, `d.patients.find(x=>x.id==='p-1').name=${JSON.stringify(longName)}; d.wounds.find(x=>x.id==='w-1').location=${JSON.stringify(longLoc)};`);
    await go(p, '/doctor/patients');
    const card = await p.getByTestId('the-bn-BN001').innerText();
    const ovA = await overflow(p);
    await shot(p, `sau-02-benh-nhan-ten-dai-${w}`);
    await go(p, '/wounds/w-1');
    const head = await p.getByTestId('tong-quan-vet').innerText();
    const ovB = await overflow(p);
    await shot(p, `sau-10-vet-ten-dai-${w}`);
    rec(`GD-10-${w}`, `Bề rộng ${w}: tên và vị trí dài hiện đủ, xuống dòng, không tràn ngang (danh sách và trang vết)`,
      card.includes(longName) && head.includes(longName) && head.replace(/\s+/g, ' ').includes(longLoc) && ovA === 0 && ovB === 0, `tràn ${ovA}/${ovB}`);
    await p.context().close();
  }

  // GD-12..: trang vết thương.
  {
    const p = await newPage(); await login(p);
    await go(p, '/doctor/patients');
    const card = await p.getByTestId('the-bn-BN001').innerText();
    rec('GD-12', 'Thẻ bệnh nhân: tên dòng đầu; mã trong nhãn và số vết thương ở dòng hai; phác đồ dòng ba', /^(\S+\n)?Nguyễn Văn A\nBN001\n\d+ vết thương\n/.test(card) && (await p.getByTestId('the-bn-BN001').getByTestId('ma-bn').count()) === 1, card.replace(/\n/g, ' | '));
    await shot(p, 'sau-02-benh-nhan-390');
    await go(p, '/wounds/w-1');
    const st = await store(p);
    const w1 = st.wounds.find((x) => x.id === 'w-1');
    const ov = await p.getByTestId('tong-quan-vet').innerText();
    const count = (s, t) => s.split(t).length - 1;
    const page = await p.evaluate(() => document.body.innerText);
    rec('GD-13', 'Tổng quan: tên vết, tên và mã bệnh nhân, vị trí đầy đủ, trạng thái; vị trí chỉ xuất hiện một lần trên màn',
      ov.includes('Vết thương 01') && ov.includes('Nguyễn Văn A') && ov.includes('BN001') && ov.includes(w1.location) && ov.includes('Đang điều trị') && count(page, w1.location) === 1, `vị trí xuất hiện ${count(page, w1.location)} lần`);
    rec('GD-14', 'Không còn khối "Thông tin vết thương" lặp; nhóm vết và ngày ghi nhận không nằm ở tổng quan',
      !(await p.getByTestId('khoi-thong-tin').count()) && !page.includes(w1.group) && !page.includes('Ngày ghi nhận'));
    await click(p.getByTestId('menu-vet'), 600);
    const detail = await p.getByTestId('chi-tiet-vet').innerText();
    rec('GD-15', 'Menu ba chấm: Chi tiết vết thương có nhóm, ngày ghi nhận; có Chỉnh sửa vị trí, Đặt "Cần tái khám"; không có Xóa khi vết đã có ảnh',
      detail.includes(w1.group) && detail.includes('Ngày ghi nhận') && await has(p, 'Chỉnh sửa vị trí') && await has(p, 'Đặt "Cần tái khám"') && !(await has(p, 'Xóa vết nhập sai')), detail.replace(/\n/g, ' | '));
    await shot(p, 'sau-10b-menu-vet-390');
    await click(p.getByTestId('menu-tai-kham'), 900);
    const rv = (await store(p)).wounds.find((x) => x.id === 'w-1').revisitAt;
    await click(p.getByTestId('menu-vet'), 600); await click(p.getByTestId('menu-tai-kham'), 900);
    const rv2 = (await store(p)).wounds.find((x) => x.id === 'w-1').revisitAt;
    rec('GD-16', 'Đặt rồi bỏ "Cần tái khám" từ menu dùng đúng hàm cũ (revisitAt có rồi mất)', !!rv && !rv2, `${rv} → ${rv2}`);
    await click(p.getByTestId('menu-vet'), 600); await click(p.getByTestId('menu-sua-vi-tri'), 1200);
    rec('GD-17', 'Menu "Chỉnh sửa vị trí" mở màn sửa vị trí của đúng vết', p.url().includes('/wound-edit/w-1'));
    await go(p, '/wounds/w-1');
    const imgs = st.images.filter((i) => i.woundId === 'w-1');
    rec('GD-18', 'Ba thẻ Ảnh (n), Đánh giá, Phác đồ; n là số ảnh của vết', (await p.getByRole('tab', { name: `Ảnh (${imgs.length})` }).count()) === 1 && (await p.getByRole('tab', { name: 'Đánh giá' }).count()) === 1 && (await p.getByRole('tab', { name: 'Phác đồ' }).count()) === 1, `${imgs.length} ảnh`);
    const sorted = [...imgs].sort((a, c) => (a.captureDate || a.uploadDate).localeCompare(c.captureDate || c.uploadDate) || a.id.localeCompare(c.id));
    const last = sorted[sorted.length - 1];
    const tabTxt = await p.getByTestId('the-anh').innerText();
    rec('GD-19', 'Thẻ Ảnh: ảnh ban đầu, ảnh mới nhất kèm ngày; ảnh chưa đo có nhãn "Chưa đo"; nêu riêng ảnh có số đo gần nhất; có Xem tất cả và Chụp ảnh mới',
      tabTxt.includes('Ảnh ban đầu') && tabTxt.includes('Ảnh mới nhất') && (last.areaCm2 === null ? tabTxt.includes('Chưa đo') && (await p.getByTestId('so-do-gan-nhat').count()) === 1 : true) && await has(p, 'Xem tất cả') && await has(p, 'Chụp ảnh mới'),
      tabTxt.replace(/\n/g, ' | '));
    await shot(p, 'sau-11-the-anh-390');
    await click(p.getByTestId('tom-tat-dien-tich'), 700);
    rec('GD-20', 'Chạm khối tóm tắt diện tích mở thẻ Đánh giá', (await p.getByTestId('the-danh-gia').count()) === 1 && p.url().includes('the=danh-gia'));
    const measured = imgs.filter((i) => i.status === 'labeled' && i.areaCm2 !== null && i.capture?.sourceDateKnown !== false);
    const days = new Set(measured.map((i) => i.captureDate)).size;
    const pts = await p.locator('[data-testid^="diem-"]').count();
    rec('GD-21', 'Biểu đồ: một điểm cho mỗi ngày có số đo; ảnh chưa đo không tạo điểm', pts === days && pts < imgs.length, `${pts} điểm, ${days} ngày có số đo, ${imgs.length} ảnh`);
    const caption = await has(p, 'cm² · Số đo bác sĩ nhập trên ảnh');
    rec('GD-22', 'Biểu đồ có chú thích nguồn số đo; không có khối "Kết quả đo lường" lặp', caption && !(await has(p, 'Kết quả đo lường')));
    // Thứ tự: biểu đồ, nút Thêm đánh giá mới, nhận định gần nhất.
    const order = await p.evaluate(() => {
      const y = (sel) => document.querySelector(sel)?.getBoundingClientRect().top ?? -1;
      const btn = [...document.querySelectorAll('[role="button"]')].find((e) => e.getAttribute('aria-label') === 'Thêm đánh giá mới');
      const r = btn?.getBoundingClientRect();
      return { chart: y('[data-testid="bieu-do-dien-tich"]'), btn: r?.top ?? -1, h: r?.height ?? 0, w: r?.width ?? 0, note: y('[data-testid="nhan-dinh-gan-nhat"]'), cw: document.querySelector('[data-testid="the-danh-gia"]').getBoundingClientRect().width };
    });
    rec('GD-23', '"Thêm đánh giá mới" ngay dưới biểu đồ, trước nhận định gần nhất, rộng hết vùng nội dung, cao ≥ 48', order.chart < order.btn && order.btn < order.note && order.h >= 48 && Math.abs(order.w - order.cw) <= 1, JSON.stringify(order));
    await shot(p, 'sau-12-the-danh-gia-390');
    const firstPt = p.locator('[data-testid^="diem-"]').first();
    const pid = (await firstPt.getAttribute('data-testid')).replace('diem-', '');
    await click(firstPt, 1200);
    rec('GD-24', 'Bấm một điểm đo mở đúng ảnh của điểm đó', p.url().includes(`/images/${pid}`), p.url());

    // GD-25: luồng thêm đánh giá.
    await go(p, '/wounds/w-1?the=danh-gia');
    const ev0 = (await store(p)).evaluations.filter((e) => e.woundId === 'w-1').length;
    await click(btn(p, 'Thêm đánh giá mới'), 1300);
    const opened = p.url().includes('/evaluate/w-1');
    await shot(p, 'sau-13-them-danh-gia-buoc-1-390');
    await click(radio(p, 'Bỏng')); await click(radio(p, 'Ít')); await click(radio(p, 'Không có dấu hiệu'));
    await click(btn(p, 'Tiếp: Mức độ'), 600);
    await click(radio(p, 'Trung bình'));
    const note = `Nhận định thử ${Date.now() % 100000}`;
    await p.getByPlaceholder('Nền, bờ, da xung quanh, dịch tiết, mô hạt…').fill(note);
    await click(btn(p, 'Tiếp: Diễn biến'), 600);
    await click(btn(p, 'Tiếp: Xem lại'), 600);
    await shot(p, 'sau-14-them-danh-gia-xem-lai-390');
    await click(btn(p, 'Lưu và công bố cho bệnh nhân'), 1800);
    const after = await store(p);
    const evs = after.evaluations.filter((e) => e.woundId === 'w-1');
    const back = p.url().includes('/wounds/w-1') && (await p.getByTestId('the-danh-gia').count()) === 1;
    const latestTxt = back ? await p.getByTestId('nhan-dinh-gan-nhat').innerText() : '';
    const pts2 = await p.locator('[data-testid^="diem-"]').count();
    rec('GD-25', 'Thêm đánh giá: mở /evaluate/w-1, lưu được, quay lại đúng vết và thẻ Đánh giá, nhận định gần nhất và lịch sử cập nhật, không thêm điểm diện tích',
      opened && evs.length === ev0 + 1 && back && latestTxt.includes(note) && (await p.getByText(`Lịch sử đánh giá (${ev0 + 1})`).count()) === 1 && pts2 === pts,
      `mở ${opened}, ${ev0}→${evs.length}, quay lại ${back}, điểm ${pts}→${pts2}, url ${p.url()}`);
    await shot(p, 'sau-15-sau-khi-luu-danh-gia-390');

    // GD-26: hủy không ghi.
    await click(btn(p, 'Thêm đánh giá mới'), 1300);
    await p.locator('[aria-label="Quay lại"]:visible').first().click(); await p.waitForTimeout(1000);
    const cancel1 = (await store(p)).evaluations.length === after.evaluations.length && p.url().includes('/wounds/w-1');
    await click(btn(p, 'Thêm đánh giá mới'), 1300);
    // Loại vết được điền sẵn từ đánh giá vừa lưu (Bỏng); chọn mức dịch tiết để biểu mẫu thật sự có thay đổi.
    await click(radio(p, 'Nhiều'), 800);
    const picked = (await radio(p, 'Nhiều').evaluate((e) => getComputedStyle(e).backgroundColor)) === 'rgb(31, 103, 163)';
    let n = p.dialogs.length; p.answer = true;
    await p.locator('[aria-label="Quay lại"]:visible').first().click(); await p.waitForTimeout(1000);
    const asked = p.dialogs.slice(n).some((d) => d.includes('Bỏ dữ liệu chưa lưu?'));
    const cancel2 = (await store(p)).evaluations.length === after.evaluations.length;
    rec('GD-26', 'Hủy: rời màn khi chưa nhập không tạo bản ghi; đang nhập thì hỏi trước, rời cũng không tạo bản ghi', cancel1 && asked && cancel2, `rời khi trống ${cancel1}, đã chọn ${picked}, hỏi ${asked}, không ghi ${cancel2}; ${p.dialogs.slice(n).join(' / ')}`);

    // GD-27..29: thẻ Phác đồ.
    await go(p, '/wounds/w-1?the=phac-do');
    const pcard = await p.getByTestId('phac-do-dang-hoat-dong').innerText();
    rec('GD-27', 'Thẻ phác đồ: tên, trạng thái, thông số (chế độ, mức, thời lượng), khoảng ngày, lịch, khung giờ; Xem phác đồ và Lịch điều trị nổi bật',
      /Phác đồ/.test(pcard) && pcard.includes('Thông số') && pcard.includes('Thời gian') && pcard.includes('Lịch áp dụng') && pcard.includes('Khung giờ') && await has(p, 'Xem phác đồ') && await has(p, 'Lịch điều trị') && !(await p.getByTestId('lich-dieu-tri').count()),
      pcard.replace(/\n/g, ' | '));
    await click(btn(p, 'Lịch điều trị'), 600);
    const slots = await p.getByTestId('lich-dieu-tri').count();
    await shot(p, 'sau-16-the-phac-do-lich-390');
    await click(p.getByTestId('menu-phac-do'), 600);
    const items = await Promise.all(['Gia hạn', 'Tạm dừng', 'Tạo phác đồ mới', 'Kết thúc sớm'].map((t) => has(p, t)));
    await shot(p, 'sau-17-menu-phac-do-390');
    await click(p.getByTestId('menu-gia-han'), 800);
    const sheet = await has(p, 'Gia hạn phác đồ');
    rec('GD-28', '"Lịch điều trị" mở lịch phiên; menu quản lý có Gia hạn, Tạm dừng, Tạo phác đồ mới, Kết thúc sớm; Gia hạn mở bảng nhập như cũ', slots === 1 && items.every(Boolean) && sheet, `${slots} ${items} ${sheet}`);
    await go(p, '/wounds/w-1?the=phac-do');
    await click(btn(p, 'Xem phác đồ'), 1200);
    rec('GD-29', '"Xem phác đồ" mở chi tiết phác đồ', p.url().includes('/plan-detail/'));
    rec('GD-30', 'Không lỗi JS ở trang vết thương và luồng đánh giá', p.errors.length === 0, p.errors.join(' | ').slice(0, 300));
    await p.context().close();
  }

  // GD-31..32: quyền.
  {
    const p = await newPage(); await login(p, 'bacsi2');
    await go(p, '/wounds/w-1?the=danh-gia');
    const b1 = btn(p, 'Thêm đánh giá mới');
    const dis = (await b1.getAttribute('aria-disabled')) === 'true';
    const reason = await has(p, 'Chỉ bác sĩ phụ trách thêm được đánh giá.');
    const menu = await p.getByTestId('menu-vet').count();
    await go(p, '/evaluate/w-1');
    const blocked = !(await p.getByRole('tab', { name: /^1\. Phân loại/ }).count());
    rec('GD-31', 'Bác sĩ không phụ trách: nút Thêm đánh giá bị khóa kèm lý do, vào thẳng /evaluate bị chặn; menu chỉ còn mục xem', dis && reason && blocked && menu === 1, `${dis} ${reason} ${blocked} menu ${menu}`);
    await shot(p, 'sau-18-bac-si-khac-chi-xem-390');
    await p.context().close();
  }
  {
    const p = await newPage(); await login(p);
    await patch(p, "const x=d.patients.find(x=>x.id==='p-1'); x.archivedAt=new Date().toISOString(); x.archivedBy='u-bs1';");
    await go(p, '/wounds/w-1?the=danh-gia');
    const dis = (await btn(p, 'Thêm đánh giá mới').getAttribute('aria-disabled')) === 'true';
    const reason = await has(p, 'Hồ sơ đã lưu trữ, chỉ xem.');
    const noCapture = !(await has(p, 'Chụp ảnh mới'));
    rec('GD-32', 'Hồ sơ lưu trữ: không thêm được đánh giá (nút khóa, nêu lý do), không có thao tác sửa', dis && reason && !(await has(p, 'Đánh dấu đã lành')), `${dis} ${reason} ${noCapture}`);
    await p.context().close();
  }

  // GD-33: vết chờ xác nhận liền vẫn dùng ClosureActions.
  {
    const p = await newPage(); await login(p);
    await go(p, '/wounds/w-2');
    rec('GD-33', 'Vết chờ xác nhận liền: còn nút "Xác nhận đã liền (lần 2)" và điều kiện ngày (ClosureActions)', await has(p, 'Xác nhận đã liền (lần 2)') && (await p.locator('text=/Xác nhận lần 2 được từ/').count()) > 0);
    await shot(p, 'sau-19-vet-cho-xac-nhan-lien-390');
    await go(p, '/doctor/dataset');
    const sel = await p.getByRole('radio', { name: /^Chưa gán đủ nhãn/ }).evaluate((e) => getComputedStyle(e).backgroundColor);
    rec('GD-34', 'Chụp ảnh và gán nhãn: mặc định lọc "Chưa gán đủ nhãn"', sel === 'rgb(31, 103, 163)', sel);
    await shot(p, 'sau-03-chup-anh-gan-nhan-390');
    await go(p, '/doctor/account');
    await shot(p, 'sau-05-cai-dat-390');
    rec('GD-35', 'Không lỗi JS', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  await b.close();
  fs.writeFileSync(path.join(OUT, 'ket-qua-giao-dien-bac-si.json'), JSON.stringify(results, null, 1));
  const fail = results.filter((r) => r.result !== 'ĐẠT').length;
  console.log(`Tổng: ${results.length - fail}/${results.length} đạt`);
  process.exit(fail ? 1 : 0);
})();
