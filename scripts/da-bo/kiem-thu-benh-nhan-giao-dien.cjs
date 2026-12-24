// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// Kiểm thử đầu cuối giao diện bệnh nhân (30/11/2026) trên bản web, cỡ điện thoại 390 x 844, THIẾT BỊ GIẢ LẬP, dữ liệu mô phỏng.
// Ca: điều hướng 4 mục theo mẫu bác sĩ, Việc hôm nay với hai vết cùng ngày, Lịch điều trị, Hồ sơ vết, Thiết bị, biểu mẫu báo cáo theo
// nơi mở, màn chuẩn bị phiên 4 trạng thái, lý do chưa bắt đầu, ảnh sau phiên khi đổi máy, báo sự cố sau khi thu hồi máy, trạng thái rỗng,
// chuyển hướng tuyến cũ, kiểm nhanh Trang chủ và thanh dưới của bác sĩ. Không thay cho thử trên máy thật hay review lâm sàng.
// Chạy: node scripts/da-bo/kiem-thu-benh-nhan-giao-dien.cjs <baseURL> <thư mục kết quả>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8722';
const OUT = process.argv[3] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
const rec = (id, name, pass, detail = '') => {
  const result = pass ? 'ĐẠT' : 'LỖI';
  results.push({ id, name, result, detail });
  console.log(result === 'ĐẠT' ? 'ĐẠT ' : 'LỖI ', id, name, detail ? `| ${detail}` : '');
};
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const TABS = ['Lịch điều trị', 'Hồ sơ và lịch sử', 'Thiết bị', 'Cài đặt'];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on('dialog', (d) => d.accept());
  const login = async (user) => {
    await p.goto(BASE + '/'); await p.waitForTimeout(800);
    await p.evaluate((k) => { for (const x of Object.keys(localStorage)) if (x !== k) localStorage.removeItem(x); sessionStorage.clear(); }, KEY);
    await p.goto(BASE + '/'); await p.waitForTimeout(1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1000);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(600); }
  };
  const go = async (url) => { await p.goto(BASE + url); await p.waitForTimeout(1500); };
  const body = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const patch = (fn, arg) => p.evaluate(([k, src, a]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', 'a', src)(d, a))); }, [KEY, fn, arg]);
  const btn = (name) => p.getByRole('button', { name, exact: typeof name === 'string' }).locator('visible=true');
  const click = async (loc, t = 600) => { await loc.first().click(); await p.waitForTimeout(t); };
  const footer = () => p.locator('[data-testid="screen-footer"]:visible').last();
  const inFooter = (name) => footer().getByRole('button', { name, exact: typeof name === 'string' });
  const shot = (name) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  // Bỏ ký tự biểu tượng (Ionicons) và số huy hiệu, chỉ giữ chữ.
  const clean = (x) => x.replace(/[^\p{L} ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const tabs = async () => (await p.getByRole('tab').locator('visible=true').allInnerTexts()).map(clean);
  // Điều hướng trong ứng dụng (không tải lại trang) để giữ trạng thái máy giả lập.
  const spa = async (url) => { await p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate', { state: history.state })); }, url); await p.waitForTimeout(1500); };
  const safe = async (id, name, f) => { try { await f(); } catch (e) { rec(id, name + ' (không chạy được)', false, String(e.message || e).slice(0, 160)); } };

  await login('benhnhan');
  await go('/patient');
  // Cùng dữ liệu kịch bản với kiem-thu-benh-nhan-logic.cjs: hai vết (VT01, VT02) cùng có phiên hôm nay; VT01 có khung giờ do bác sĩ đặt.
  await patch(`
    const T = a.today, add = (n) => new Date(new Date(T + 'T00:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);
    const base = d.plans.filter((x) => x.patientId === 'p-1' && x.woundId === 'w-1' && x.status === 'active' && x.confirmed).sort((x, y) => y.version - x.version)[0];
    const phases = [{ from: add(-3), to: add(10), pattern: 'daily', n: 1 }];
    d.plans = d.plans.map((x) => x.id === base.id ? { ...x, phases, startDate: add(-3), endDate: add(10), durationSec: 60, timeWindow: { from: '07:00', to: '09:00' } } : x);
    const w = d.wounds.find((x) => x.id === 'w-1');
    d.wounds.push({ ...w, id: 'w-B', code: 'VT02', location: 'Mu bàn chân phải', startDate: add(-3) });
    const ack = new Date(Date.now() - 3600000).toISOString();
    d.plans.push({ ...base, id: 'pl-B1', woundId: 'w-B', protocolId: 'pr-B', version: 1, phases, startDate: add(-3), endDate: add(10), durationSec: 60, patientAckAt: ack, extensions: undefined, statusLog: undefined, timeWindow: undefined, effectiveFrom: undefined });
    return d;`, { today });

  // ===== Trang chủ =====
  await safe('GD-01', 'Trang chủ', async () => {
    await go('/patient');
    const t = await body();
    const tiles = (await p.locator('[data-testid^="o-"]').locator('visible=true').allInnerTexts()).map(clean);
    const viec = t.indexOf('Việc hôm nay'), lich = t.indexOf('Lịch hẹn gần nhất');
    rec('GD-01', 'Trang chủ: "Việc hôm nay" đứng đầu (trước lịch hẹn và 4 ô), không có thanh dưới, không có nút nổi',
      viec > 0 && (lich < 0 || viec < lich) && (await tabs()).length === 0 && (await btn('Lịch trình điều trị').count()) === 0, `tabs=${(await tabs()).length}`);
    rec('GD-02', '4 ô Trang chủ đúng thứ tự Lịch điều trị, Hồ sơ và lịch sử, Thiết bị, Cài đặt', JSON.stringify(tiles.filter((x) => TABS.includes(x))) === JSON.stringify(TABS), tiles.join(' | '));
    const a = (await p.getByTestId('viec-VT01').innerText()).replace(/\s+/g, ' ');
    const bb = (await p.getByTestId('viec-VT02').innerText()).replace(/\s+/g, ' ');
    rec('GD-03', 'Hai vết cùng ngày: hai khối riêng, mỗi khối có vị trí vết, khung giờ, trạng thái, bước tiếp theo và nút',
      /VT01:/.test(a) && /Khung giờ 07:00 đến 09:00/.test(a) && /Đến lịch hôm nay/.test(a) && /Bước tiếp theo: Nạp phác đồ/.test(a)
      && /VT02: Mu bàn chân phải/.test(bb) && /Bác sĩ chưa đặt khung giờ/.test(bb) && /Bước tiếp theo: Nạp phác đồ/.test(bb), `${a} || ${bb}`);
    await shot('01-trang-chu');
    await click(p.getByTestId('viec-VT02').getByRole('button', { name: 'Nạp phác đồ' }), 1500);
    const url = decodeURIComponent(p.url());
    rec('GD-04', 'Chạm "Nạp phác đồ" của VT02: mở màn chuẩn bị phiên đúng vết, phiên bản, ngày', /connect-device/.test(url) && /woundId=w-B/.test(url) && /planId=pl-B1/.test(url) && url.includes(`date=${today}`), url.replace(BASE, ''));
  });

  // ===== Màn chuẩn bị phiên =====
  await safe('GD-05', 'Chuẩn bị phiên', async () => {
    const t = await body();
    rec('GD-05', 'Chuẩn bị phiên: thấy ngay vết và phác đồ đang chuẩn bị ở bước đầu; 4 trạng thái Đọc phác đồ, Nạp phác đồ, Máy đã nhận cấu hình, Đang thực hiện',
      (await p.getByTestId('phien-chuan-bi').count()) === 1 && /VT02: Mu bàn chân phải/.test(t) && /Phiên bản 1, đã xác nhận đã đọc/.test(t)
      && ['Đọc phác đồ', 'Nạp phác đồ', 'Máy đã nhận cấu hình', 'Đang thực hiện'].every((x) => t.includes(x)), t.slice(0, 300));
    await shot('05-chuan-bi-phien');
    if (await inFooter('Kết nối').count()) await click(inFooter('Kết nối'), 2000);
    await click(inFooter('Nạp phác đồ vào máy'), 3000);
    const t2 = await body();
    rec('GD-06', 'Sau ACK: bước hiện tại là "Máy đã nhận cấu hình"', /Bước 3 trên 4: Máy đã nhận cấu hình/.test(await p.locator('[role="progressbar"]').first().getAttribute('aria-label') || '') || /✓ Nạp phác đồ/.test(t2), (await p.locator('[role="progressbar"]').first().getAttribute('aria-label')) || '');
    // Máy giả lập đang giữ cấu hình VT02; mở Theo dõi phiên của VT01 trong ứng dụng (không tải lại) để máy vẫn giữ cấu hình.
    await spa('/session-monitor?woundId=w-1');
    const why = p.getByTestId('ly-do-chua-bat-dau');
    const tw = await body();
    rec('GD-08', 'Theo dõi phiên VT01 khi máy đang giữ phác đồ VT02: nút Bắt đầu khóa, có lý do cạnh nút', (await why.count()) > 0 && /Hãy nạp phác đồ trước khi bắt đầu/.test(tw), (/[^.]*\. Hãy nạp phác đồ trước khi bắt đầu\./.exec(tw) || [p.url()])[0]);
    await shot('06-ly-do-chua-bat-dau');
    await spa('/session-monitor?woundId=w-B');
    rec('GD-08b', 'Theo dõi phiên VT02 (đúng phác đồ máy giữ): nút Bắt đầu điều trị bấm được', (await p.getByTestId('ly-do-chua-bat-dau').count()) === 0 && (await btn('Bắt đầu điều trị').count()) > 0, '');
    await go('/patient');
    const bb = (await p.getByTestId('viec-VT02').innerText()).replace(/\s+/g, ' ');
    const a = (await p.getByTestId('viec-VT01').innerText()).replace(/\s+/g, ' ');
    rec('GD-07', 'Trang chủ sau khi nạp VT02: VT02 "Máy đã nhận cấu hình" (nút Bắt đầu điều trị), VT01 vẫn "Nạp phác đồ"', /Bước tiếp theo: Máy đã nhận cấu hình/.test(bb) && /Bắt đầu điều trị/.test(bb) && /Bước tiếp theo: Nạp phác đồ/.test(a), `${bb} || ${a}`);
  });

  // ===== Lịch điều trị và thanh dưới =====
  await safe('GD-09', 'Lịch điều trị', async () => {
    await go('/patient');
    await click(p.getByTestId('o-schedule'), 1500);
    const t = await body();
    const tb = await tabs();
    rec('GD-09', 'Ô Lịch điều trị mở tab Lịch điều trị; thanh dưới 4 mục cùng thứ tự với 4 ô; có nút "Trang chủ"', /\/patient\/schedule/.test(p.url()) && JSON.stringify(tb) === JSON.stringify(TABS) && /Trang chủ/.test(t) && /Phiên theo lịch/.test(t), tb.join(' | '));
    await shot('02-lich-dieu-tri');
    await click(btn('Về Trang chủ'), 1200);
    rec('GD-10', 'Nút "Trang chủ" về đúng Trang chủ bệnh nhân', /\/patient\/?$/.test(p.url()) && (await p.getByTestId('viec-hom-nay').count()) === 1, p.url().replace(BASE, ''));
    await go('/schedule?sessionId=abc');
    rec('GD-11', 'Tuyến cũ /schedule chuyển sang /patient/schedule, giữ tham số', /\/patient\/schedule/.test(p.url()) && /sessionId=abc/.test(p.url()), p.url().replace(BASE, ''));
  });

  // ===== Hồ sơ và lịch sử, hồ sơ vết =====
  await safe('GD-12', 'Hồ sơ vết', async () => {
    await go('/patient/history');
    const t0 = await body();
    rec('GD-12', 'Tab "Hồ sơ và lịch sử": tiêu đề đúng, liệt kê VT01, VT02', /Hồ sơ và lịch sử/.test(t0) && (await p.getByTestId('ho-so-VT01').count()) === 1 && (await p.getByTestId('ho-so-VT02').count()) === 1);
    await click(p.getByTestId('ho-so-VT01'), 1500);
    const t = await body();
    const ses = await p.getByTestId('ket-qua-phien-vet').innerText();
    rec('GD-13', 'Hồ sơ VT01: ảnh bác sĩ cho xem, đánh giá đã công bố có ngày, kết quả các phiên của riêng vết, nút báo bất thường vết',
      /Ảnh \(\d+\)/.test(t) && /Nhận xét của bác sĩ/.test(t) && /\d{2}\/\d{2}\/\d{4} · /.test(t) && /Kết quả các phiên của vết này/.test(ses) && (await btn('Báo bất thường vết thương').count()) === 1, ses.replace(/\s+/g, ' ').slice(0, 200));
    await shot('03-ho-so-vet');
    await p.goBack(); await p.waitForTimeout(1200);
    rec('GD-14', 'Quay lại từ hồ sơ vết về đúng màn cha (Hồ sơ và lịch sử)', /\/patient\/history/.test(p.url()), p.url().replace(BASE, ''));
    await go('/wounds/w-B');
    const tb = await body();
    rec('GD-15', 'Hồ sơ VT02 chưa có đánh giá: ghi "Chưa có đánh giá của bác sĩ"; chưa có phiên: câu trạng thái rỗng', /Chưa có đánh giá của bác sĩ/.test(tb) && /Chưa có phiên nào được ghi cho vết này/.test(tb));
    await click(btn('Báo bất thường vết thương'), 1500);
    const tr = await body();
    rec('GD-16', 'Báo bất thường từ hồ sơ vết: tiêu đề "Báo bất thường vết thương", gắn VT02, không cho đổi loại', /Báo bất thường vết thương/.test(tr) && /VT02: Mu bàn chân phải/.test(tr) && (await p.getByRole('tab', { name: 'Sự cố thiết bị' }).count()) === 0 && (await p.getByText('Sự cố thiết bị', { exact: true }).locator('visible=true').count()) === 0, tr.slice(0, 200));
    await click(p.getByRole('radio', { name: /^Mức đau 3/ }), 300);
    await click(inFooter('Gửi'), 1500);
    const r = (await store()).reports[0];
    rec('GD-17', 'Báo cáo lưu loại triệu chứng, gắn vết w-B, không gắn máy', r.kind === 'symptom' && r.woundId === 'w-B' && !r.deviceId, JSON.stringify(r).slice(0, 200));
  });

  // ===== Thiết bị =====
  await safe('GD-18', 'Thiết bị', async () => {
    await go('/patient/device');
    const t = await body();
    const tb = await tabs();
    rec('GD-18', 'Tab Thiết bị: máy được giao TB-001, trạng thái kết nối, phiên hôm nay, nút báo sự cố; thanh dưới 4 mục', /Máy được giao/.test(t) && /TB-001/.test(t) && /Chưa kết nối cáp|Đã kết nối cáp/.test(t) && /Kết nối cáp gần nhất/.test(t) && /Phiên hôm nay/.test(t) && (await btn('Báo sự cố thiết bị').count()) === 1 && JSON.stringify(tb) === JSON.stringify(TABS), t.slice(0, 260));
    await shot('04-thiet-bi');
    await click(btn('Báo sự cố thiết bị'), 1500);
    const tr = await body();
    rec('GD-19', 'Báo sự cố từ Thiết bị: tiêu đề "Báo sự cố thiết bị", ghi máy TB-001', /Báo sự cố thiết bị/.test(tr) && /TB-001 \(máy đang giữ\)/.test(tr), tr.slice(0, 200));
    await shot('07-bao-su-co');
    await p.getByPlaceholder(/Không bật được/).fill('Máy không lên đèn');
    await click(inFooter('Gửi'), 1500);
    const r = (await store()).reports[0];
    rec('GD-20', 'Báo cáo lưu loại thiết bị, mã máy d-1 lúc báo', r.kind === 'device' && r.deviceId === 'd-1' && !r.woundId, JSON.stringify(r).slice(0, 200));
  });

  // ===== Cài đặt =====
  await safe('GD-21', 'Cài đặt', async () => {
    await go('/patient/account');
    const t = await body();
    rec('GD-21', 'Tab Cài đặt: tiêu đề "Cài đặt", có nút Trang chủ', /Cài đặt/.test(t) && (await btn('Về Trang chủ').count()) === 1);
  });

  // ===== Đổi máy: ảnh sau phiên; báo sự cố sau khi thu hồi =====
  await safe('GD-22', 'Đổi máy', async () => {
    await patch(`
      const now = new Date().toISOString();
      d.sessions.push({ sessionId: 'GD-OLD', deviceId: 'd-1', patientId: 'p-1', woundId: 'w-B', protocolId: 'pr-B', planId: 'pl-B1', planVersion: 1, start: new Date(Date.now() - 2 * 3600000).toISOString(), durationMin: 1, energyWh: null, status: 'completed', source: 'simulated' });
      d.sessions.push({ sessionId: 'GD-NOW', deviceId: 'd-1', patientId: 'p-1', start: new Date(Date.now() - 3600000).toISOString(), durationMin: 1, energyWh: null, status: 'completed', source: 'simulated', linkIssue: 'no_load' });
      d.devices = d.devices.map((x) => x.id === 'd-1' ? { ...x, patientId: 'p-2', assignedAt: now } : x.id === 'd-2' ? { ...x, patientId: undefined } : x);
      d.patients = d.patients.map((x) => x.id === 'p-1' ? { ...x, deviceId: undefined } : x.id === 'p-2' ? { ...x, deviceId: 'd-1' } : x);
      d.deviceEvents = [...(d.deviceEvents || []),
        { id: 'gd-r1', deviceId: 'd-1', at: now, by: 'u-bs', kind: 'return', patientId: 'p-1' },
        { id: 'gd-a1', deviceId: 'd-1', at: new Date(Date.now() + 1000).toISOString(), by: 'u-bs', kind: 'assign', patientId: 'p-2' }];
      return d;`, {});
    await go('/patient-photo?sessionId=GD-OLD');
    const t = await body();
    rec('GD-22', 'Sau khi trả máy, chủ phiên vẫn mở được màn gửi ảnh cho phiên cũ, gắn đúng vết VT02', /VT02/.test(t) && !/Không có quyền|Không tìm thấy/.test(t), t.slice(0, 200));
    await go('/patient-photo?sessionId=GD-NOW');
    const t2 = await body();
    rec('GD-23', 'Phiên chưa xác định vết: không cho gửi ảnh, nêu chờ bác sĩ đối soát', /đối soát/.test(t2), t2.slice(0, 200));
    await go('/report?kind=device');
    const tr = await body();
    rec('GD-24', 'Báo sự cố khi đã bị thu hồi máy: ghi "Chưa xác định"', /Chưa xác định \(hiện không giữ máy nào\)/.test(tr));
    await p.getByPlaceholder(/Không bật được/).fill('Máy cũ bị lỗi trước khi trả');
    await click(inFooter('Gửi'), 1500);
    const r = (await store()).reports[0];
    rec('GD-25', 'Báo cáo sau thu hồi lưu không có mã máy (không gán cho máy đã giao người khác)', r.kind === 'device' && !r.deviceId, JSON.stringify(r).slice(0, 160));
    await go('/patient');
    await shot('08-trang-chu-khong-co-may');
    rec('GD-26', 'Trang chủ khi không còn máy: nút Nạp phác đồ khóa, lý do "Chưa được giao máy" cạnh nút', /Chưa được giao máy điều trị/.test(await body()));
    // Người giữ máy mới mở phiên cũ và màn gửi ảnh.
    await login('benhnhan2');
    await go('/patient-photo?sessionId=GD-OLD');
    const tq = await body();
    rec('GD-27', 'Người giữ máy mới (Q) không mở được màn gửi ảnh của phiên cũ', /Không có quyền|Không tìm thấy/.test(tq), tq.slice(0, 120));
    await go('/session-detail/GD-OLD');
    rec('GD-28', 'Người giữ máy mới (Q) mở chi tiết phiên cũ của P: bị chặn', /Không có quyền|Không tìm thấy/.test(await body()));
    await go('/patient');
    const tqh = await body();
    rec('GD-29', 'Trang chủ không có phiên hôm nay: câu trạng thái ngắn và lối sang Lịch điều trị', (await p.getByTestId('viec-hom-nay-trong').count()) === 1 && (/Xem Lịch điều trị/.test(tqh) || (await p.getByTestId('o-schedule').count()) === 1), tqh.slice(0, 200));
    await shot('09-trang-chu-trong');
  });

  // ===== Bác sĩ: báo cáo theo mã máy; Trang chủ và thanh dưới không đổi =====
  await safe('GD-30', 'Bác sĩ', async () => {
    await login('bacsi');
    await go('/patients/p-1');
    const t = await body();
    rec('GD-30', 'Bác sĩ phụ trách thấy cả báo cáo vết (Vết: VT02) và thiết bị (Máy: TB-001, Máy: chưa xác định)', /Vết: VT02/.test(t) && /Máy: TB-001/.test(t) && /Máy: chưa xác định/.test(t), '');
    await go('/doctor');
    const tiles = await p.locator('[data-testid^="o-"]').locator('visible=true').count();
    rec('GD-31', 'Trang chủ bác sĩ: 4 ô, không có thanh dưới', tiles >= 4 && (await tabs()).length === 0, `tiles=${tiles}`);
    await click(p.getByTestId('o-patients'), 1500);
    const tb = await tabs();
    rec('GD-32', 'Bác sĩ vào Bệnh nhân: thanh dưới 4 mục như trước', JSON.stringify(tb) === JSON.stringify(['Bệnh nhân', 'Chụp ảnh và gán nhãn', 'Thiết bị', 'Cài đặt']), tb.join(' | '));
    await shot('10-bac-si-benh-nhan');
  });
  await safe('GD-33', 'Quản trị', async () => {
    await login('quantri');
    await go('/devices/d-1');
    const t = await body();
    rec('GD-33', 'Quản trị xem máy TB-001: thấy sự cố gửi lúc máy còn do P giữ (người giữ máy trước)', /Máy không lên đèn/.test(t) && !/Máy cũ bị lỗi trước khi trả/.test(t), '');
  });
  rec('GD-z', 'Không có lỗi JS', p.errors.length === 0, p.errors.join(' | ').slice(0, 200));

  fs.writeFileSync(path.join(OUT, 'ket-qua-giao-dien.json'), JSON.stringify({ base: BASE, today, results }, null, 2));
  const fail = results.filter((r) => r.result === 'LỖI').length;
  console.log(`\nTổng: ${results.length} ca, ${results.length - fail} đạt, ${fail} lỗi`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
