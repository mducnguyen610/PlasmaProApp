// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 09/12/2026: kiểm thử web cho "hồ sơ và lượt khám" của bác sĩ, 390 x 844, Playwright Chromium.
// Dữ liệu: scripts/du-lieu-ho-so-luot-kham.cjs (BN003; LK01 01/12 09:10 VT03; LK02 08/12 08:30 VT02; LK03 08/12 15:00 VT02 + VT03).
// Tình huống a) lượt ở cấp BN và cấp vết, b) chi tiết LK03 hai đường vào và quay lại, c) phác đồ một chạm, d) biểu đồ ngắt và quyền phiếu nháp.
// node scripts/da-bo/kiem-thu-ho-so-luot-kham.cjs <baseURL> <thư mục kết quả> <thư mục media: wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const { quaBoAnh } = require('../lib-hieu-chuan.cjs');
const path = require('path');
const seed = require('../du-lieu-ho-so-luot-kham.cjs');
const BASE = process.argv[2] || 'http://localhost:8094';
const OUT = process.argv[3] || './kiem-thu';
const MEDIA = process.argv[4] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
let cur = null;
const check = async (id, ok, detail = '') => {
  results.push({ id, ok: !!ok, detail });
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${id}${detail ? ` · ${detail}` : ''}`);
  if (!ok && cur) await cur.p.screenshot({ path: path.join(OUT, `loi-${id}.png`) }).catch(() => {});
};

async function session(media) {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, media)}`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (url, t = 1600) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const text = async (id) => (await has(id)) ? (await tid(id).innerText()).replace(/\s+/g, ' ').trim() : '';
  const body = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const btn = (re) => vis(p.getByRole('button', { name: re })).last();
  const hasBtn = async (re) => (await vis(p.getByRole('button', { name: re })).count()) > 0;
  const click = async (re, t = 700) => { const l = btn(re); if (await l.count()) { await l.click(); await p.waitForTimeout(t); return true; } return false; };
  const clickId = async (id, t = 900) => { if (!(await has(id))) return false; await tid(id).click(); await p.waitForTimeout(t); return true; };
  const tap = async (id, fx, fy) => { const box = await tid(id).boundingBox(); if (!box) return; await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await p.waitForTimeout(400); };
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d) ?? d)); }, [KEY, src]);
  const login = async (user = 'bacsi', reseed = true) => {
    await go('/', 800);
    await p.evaluate(() => localStorage.removeItem('plasmapro.session.v1'));
    await go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
    if (reseed) await patch(seed());
  };
  const shoot = async () => {
    await click(/^Mở camera$/, 1500);
    let on = false;
    for (let i = 0; i < 30 && !on; i++) { await p.waitForTimeout(500); on = (await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()) > 0; }
    return on;
  };
  const snap = async () => { await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).last().click(); await p.waitForTimeout(3500); await quaBoAnh(p); };
  /** Mở một tiêu chí trên phiếu (bảng chọn), chọn mục theo tên, đóng bằng "Xong" nếu bảng còn mở. */
  const pick = async (field, name, kind = 'radio') => {
    if (!(await clickId(`dong-tieu-chi-${field}`, 500))) return false;
    const sheet = tid('bang-chon-tieu-chi');
    const opt = vis(sheet.getByRole(kind, { name })).first();
    if (!(await opt.count())) { await click(/^Xong$/, 300); return false; }
    await opt.click(); await p.waitForTimeout(350);
    if (await has('bang-chon-tieu-chi')) await click(/^Xong$/, 400);
    return true;
  };
  const PWAT = ['size', 'depth', 'necroticTissueType', 'necroticTissueAmount', 'granulationTissueType', 'granulationTissueAmount', 'edges'];
  /** Điền đủ phiếu revPWAT + mục bắt buộc (chỉ những tiêu chí còn "Chọn mức"). */
  const fillAll = async (visible = 'Không') => {
    const empty = async (f) => (await text(`dong-tieu-chi-${f}`)).includes('Chọn mức');
    for (const f of PWAT) if (await empty(f)) await pick(f, /^1 điểm:/);
    if (await empty('periwoundSkinViability')) await pick('periwoundSkinViability', 'Phù nề', 'checkbox');
    if (await empty('exudate')) await pick('exudate', 'Ít');
    if (await empty('infection')) await pick('infection', 'Không ghi nhận', 'checkbox');
    if (await empty('pain')) await pick('pain', '3');
    if (await empty('progress')) await pick('progress', /^(Chưa đủ thông tin|Cải thiện)$/);
    if (await empty('symptomSource')) await pick('symptomSource', 'Bác sĩ thăm khám');
    if (await empty('followUp')) await pick('followUp', 'Tiếp tục theo dõi');
    if (await empty('reviewDate')) await pick('reviewDate', /^Sau 7 ngày/);
    if (await empty('visibleToPatient')) await pick('visibleToPatient', visible);
  };
  const s = { b, p, go, tid, has, text, body, btn, hasBtn, click, clickId, tap, store, patch, login, shoot, snap, pick, fillAll };
  cur = s;
  return s;
}


(async () => {
  let s, t, u;
  const url = () => decodeURIComponent(s.p.url());
  const back = async (ms = 1300) => { await s.p.goBack(); await s.p.waitForTimeout(ms); };
  const label = async (id) => (await s.has(id)) ? (await s.tid(id).getAttribute('aria-label')) ?? '' : '';
  s = await session('wound.y4m');
  await s.login();

  // ================= a) Lượt ở cấp bệnh nhân và cấp vết =================
  await s.go('/patients/p-3?the=lan-kham');
  const r3 = await s.text('lan-kham-LK03'), r2 = await s.text('lan-kham-LK02'), r1 = await s.text('lan-kham-LK01');
  await check('a-01 tab "Lịch sử khám" có đủ ba lượt', !!r3 && !!r2 && !!r1 && (await s.body()).includes('Lịch sử khám'), `${r3} | ${r2} | ${r1}`);
  const g8 = await s.text('ngay-kham-2026-12-08'), g1 = await s.text('ngay-kham-2026-12-01');
  const y3 = (await s.tid('lan-kham-LK03').boundingBox())?.y ?? 0, y2 = (await s.tid('lan-kham-LK02').boundingBox())?.y ?? 0, y1 = (await s.tid('lan-kham-LK01').boundingBox())?.y ?? 0;
  await check('a-02 nhóm theo ngày, mới nhất trước; sáng và chiều cùng ngày là hai dòng', g8.startsWith('08/12/2026') && g8.includes('LK03') && g8.includes('LK02') && g1.includes('LK01') && y3 < y2 && y2 < y1);
  await check('a-03 dòng lượt: giờ, vị trí các vết, mã lượt, tổng ảnh (cấp BN: LK03 3 ảnh)', r3.includes('15:00') && r3.includes('Gót chân trái, cổ chân phải') && r3.includes('LK03 · 3 ảnh') && r2.includes('08:30') && r2.includes('LK02 · 2 ảnh') && r1.includes('09:10') && r1.includes('LK01 · 1 ảnh'));
  await check('a-04 tab không có lời dặn, đặt lịch hay xác nhận tái khám', !/Lời dặn|Đặt lịch|Xác nhận tái khám/.test(await s.body()));
  await s.go('/wounds/w-5', 1800);
  t = await s.text('lich-su-lan-kham');
  await check('a-05 hồ sơ VT03 chỉ có LK03 và LK01 (LK02 chỉ khám VT02 nên bị loại)', t.includes('LK03') && t.includes('LK01') && !t.includes('LK02'), t.slice(0, 120));
  await check('a-06 cùng LK03, cấp VT03 hiện 1 ảnh', (await s.text('dong-lan-kham-LK03')).includes('08/12/2026 · 15:00') && (await s.text('dong-lan-kham-LK03')).includes('LK03 · 1 ảnh'), await s.text('dong-lan-kham-LK03'));
  await s.go('/wounds/w-5?the=danh-gia', 1800); // 09/12/2026: biểu đồ ở tab Đánh giá
  await check('a-07 biểu đồ VT03 chỉ có LK01 và LK03', (await s.has('diem-dien-tich-LK01')) && (await s.has('diem-dien-tich-LK03')) && !(await s.has('diem-dien-tich-LK02')) && !(await s.has('moc-chua-do-LK02')));

  // ================= b) Chi tiết LK03: ba vùng chạm, hai đường vào, quay lại =================
  await s.go('/patients/p-3?the=lan-kham');
  await s.clickId('lan-kham-LK03', 1600);
  t = await s.body();
  await check('b-01 mở từ hồ sơ BN: "Lần khám LK03", mã BN, ngày, giờ; nhóm theo vết', /\/visits\/V-3/.test(url()) && !/woundId/.test(url()) && t.includes('Lần khám LK03') && t.includes('BN003 · 08/12/2026 · 15:00') && (await s.has('nhom-vet-VT02')) && (await s.has('nhom-vet-VT03')), url());
  await check('b-02 hàng tên vết có dấu › và là vùng chạm riêng', (await s.text('ten-vet-VT03')).includes('Cổ chân phải') && (await s.text('ten-vet-VT03')).includes('VT03 · 1 ảnh') && (await s.tid('ten-vet-VT03').locator('svg, [data-testid], div').count()) > 0);
  await s.clickId('ten-vet-VT03', 1600);
  await check('b-03 chạm tên VT03 mở hồ sơ VT03', /\/wounds\/w-5/.test(url()), url());
  await back();
  await check('b-04 quay lại về đúng chi tiết LK03 (cả lượt)', /\/visits\/V-3/.test(url()) && (await s.has('nhom-vet-VT02')), url());
  await s.clickId('anh-IMG9306', 1600);
  const fromPatient = await label('anh-dang-xem');
  await check('b-05 chạm ảnh VT03 mở lớn chính ảnh đó, đúng vết và lượt', /woundId=w-5/.test(url()) && /anh=IMG9306/.test(url()) && fromPatient.includes('IMG9306') && (await s.text('so-thu-tu-anh')) === 'Ảnh 1/1' && (await s.body()).includes('LK03 · 08/12/2026 · 15:00'), url());
  await check('b-06 số đo và phiếu đặt gần ảnh', (await s.text('dien-tich-anh')).includes('2,8') && (await s.text('the-phieu-VT03')).includes('Đã hoàn tất') && (await s.text('the-phieu-VT03')).includes('revPWAT'), await s.text('dien-tich-anh'));
  await back();
  await check('b-07 quay lại từ ảnh về chi tiết LK03', /\/visits\/V-3/.test(url()) && !/woundId/.test(url()), url());
  await s.clickId('xem-phieu-VT03', 1600);
  await check('b-08 "Xem phiếu đánh giá VT03" mở phiếu của VT03 trong LK03 (chế độ xem)', /\/evaluations\/e-lk-3/.test(url()) && (await s.text('phieu-dang-xem')).includes('LK03') && !(await s.hasBtn(/^Hoàn tất đánh giá$/)), url());
  await back();
  await check('b-09 quay lại từ phiếu về chi tiết LK03', /\/visits\/V-3/.test(url()));
  // Đường vào thứ hai: từ hồ sơ VT03.
  await s.go('/wounds/w-5', 1800);
  await s.clickId('dong-lan-kham-LK03', 1600);
  const fromWound = await label('anh-dang-xem');
  await check('b-10 từ hồ sơ VT03 mở lượt 15:00: vào thẳng ảnh, số đo, phiếu của VT03', /\/visits\/V-3/.test(url()) && /woundId=w-5/.test(url()) && !(await s.has('nhom-vet-VT02')) && (await s.text('dien-tich-anh')).includes('2,8'), url());
  await check('b-11 cùng ảnh với đường vào từ hồ sơ BN', fromWound === fromPatient && fromWound.includes('IMG9306'), `${fromWound} | ${fromPatient}`);
  await s.clickId('xem-phieu-VT03', 1600);
  await check('b-12 cùng phiếu e-lk-3', /\/evaluations\/e-lk-3/.test(url()), url());
  await back(); await back();
  await check('b-13 quay lại hai lần về đúng hồ sơ VT03', /\/wounds\/w-5/.test(url()), url());
  // Chuyển ảnh trong cùng lượt (VT02 có 2 ảnh trong LK03).
  await s.go('/visits/V-3?patientId=p-3', 1600);
  await s.clickId('anh-IMG9304', 1600);
  await check('b-14 chạm ảnh thứ hai của VT02 mở đúng ảnh đó', (await label('anh-dang-xem')).includes('IMG9304') && (await s.text('so-thu-tu-anh')) === 'Ảnh 2/2' && (await s.tid('anh-lan-kham-IMG9304').getAttribute('aria-checked')) === 'true');
  await s.clickId('anh-lan-kham-IMG9303', 600);
  await check('b-15 chuyển ảnh bằng ảnh thu nhỏ: ảnh đang chọn, số đo theo ảnh', (await label('anh-dang-xem')).includes('IMG9303') && (await s.text('so-thu-tu-anh')) === 'Ảnh 1/2' && (await s.text('dien-tich-anh')).includes('3,6') && (await s.tid('anh-lan-kham-IMG9303').getAttribute('aria-checked')) === 'true');
  await s.go('/images/IMG9307', 1500);
  await check('b-16 ảnh bệnh nhân gửi có nhãn nguồn riêng', (await s.text('nguon-anh')).includes('Bệnh nhân gửi'));
  await s.go('/images/IMG9308', 1500);
  await check('b-17 ảnh cũ chưa xác định lượt có nhãn nguồn riêng', (await s.text('nguon-anh')).includes('chưa xác định lượt'));

  // ================= c) Phác đồ một chạm, hồ sơ vết không cần đổi tab =================
  await s.go('/patients/p-3');
  await check('c-01 nhãn phác đồ theo trạng thái', (await s.text('dong-phac-do-VT02')).includes('Phác đồ đang áp dụng') && (await s.text('dong-phac-do-VT01')).includes('Tiếp tục phác đồ nháp') && (await s.text('dong-phac-do-VT03')).includes('Tạo phác đồ'));
  await s.clickId('dong-phac-do-VT02', 1500);
  await check('c-02 một chạm mở đúng phác đồ VT02', /\/plan-detail\/pr-lk-1/.test(url()), url());
  await s.go('/patients/p-3');
  await s.clickId('dong-phac-do-VT03', 1500);
  await check('c-03 "Tạo phác đồ" mở màn tạo đã chọn sẵn VT03', /\/plan\/p-3/.test(url()) && /woundId=w-5/.test(url()), url());
  await s.go('/patients/p-3');
  await s.p.locator('[data-testid="dong-vet"]', { hasText: 'Cổ chân phải' }).first().click(); await s.p.waitForTimeout(1600);
  await check('c-04 chạm hàng "Cổ chân phải · VT03" mở hồ sơ VT03', /\/wounds\/w-5/.test(url()), url());
  // 09/12/2026: hồ sơ vết ba tab Ảnh → Đánh giá → Phác đồ; phác đồ ở tab Phác đồ, biểu đồ ở tab Đánh giá.
  await check('c-05 hồ sơ vết ba tab, mặc định Ảnh', (await s.has('tab-ho-so-vet')) && (await s.has('tab-anh')));
  // 09/12/2026: thứ tự trong tab: Đánh giá có biểu đồ trên danh sách phiếu; Phác đồ có phác đồ hiện tại; lịch sử lần khám ở tab Ảnh.
  await s.go('/wounds/w-4?the=danh-gia', 1800);
  const c6a = ((await s.tid('bieu-do-dien-tich').boundingBox())?.y ?? 9e9) < ((await s.tid('danh-sach-phieu').boundingBox())?.y ?? 0);
  await s.go('/wounds/w-4?the=phac-do', 1800);
  const c6b = await s.has('the-phac-do-VT02');
  await s.go('/wounds/w-4', 1800);
  await check('c-06 tab Đánh giá: biểu đồ trên danh sách phiếu; tab Phác đồ: phác đồ hiện tại; tab Ảnh: lịch sử lần khám', c6a && c6b && (await s.has('lich-su-lan-kham')));

  // ================= d) Biểu đồ ngắt ở lượt thiếu số đo; quyền phiếu nháp =================
  await s.patch(`d.visits.push({ id: 'V-4', patientId: 'p-3', code: 'LK04', startedAt: '2026-12-09T01:00:00.000Z', startedBy: 'u-bs1' }, { id: 'V-5', patientId: 'p-3', code: 'LK05', startedAt: '2026-12-09T03:00:00.000Z', startedBy: 'u-bs1' });
    const b = d.images.find((i) => i.id === 'IMG9303');
    d.images = d.images.map((i) => i.id === 'IMG9303' ? { ...i, areaCm2: null, status: 'unlabeled' } : i).concat([{ ...b, id: 'IMG9311', visitId: 'V-4', areaCm2: 3.0, status: 'labeled', captureDate: '2026-12-09', uploadDate: '2026-12-09' }, { ...b, id: 'IMG9312', visitId: 'V-5', areaCm2: 2.5, status: 'labeled', captureDate: '2026-12-09', uploadDate: '2026-12-09' }]);
    d.evaluations = d.evaluations.map((e) => e.id === 'e-lk-2' ? { ...e, areaCm2: null } : e); return d;`);
  await s.go('/wounds/w-4?the=danh-gia', 1800);
  const segs = await s.p.evaluate(() => { const g = document.querySelector('[data-testid="bieu-do-dien-tich"]'); return g ? [...g.querySelectorAll('polyline')].map((e) => (e.getAttribute('points') || '').trim().split(/\s+/).length) : null; });
  await check('d-01 LK03 thiếu số đo giữa LK02 và LK04: mốc "Chưa đo", không có điểm', (await s.has('moc-chua-do-LK03')) && !(await s.has('diem-dien-tich-LK03')) && (await s.has('diem-dien-tich-LK02')) && (await s.has('diem-dien-tich-LK04')));
  await check('d-02 đường ngắt tại LK03 (chỉ nối LK04 với LK05, LK02 đứng riêng)', JSON.stringify(segs) === '[2]', JSON.stringify(segs));
  await s.clickId('moc-chua-do-LK03', 1600);
  await check('d-03 chạm mốc "Chưa đo" mở chi tiết lượt của vết', /\/visits\/V-3/.test(url()) && /woundId=w-4/.test(url()), url());
  await s.go('/visits/V-3?patientId=p-3', 1600);
  await check('d-04 bác sĩ phụ trách thấy phiếu nháp VT02 của LK03', await s.has('phieu-nhap-VT02'));
  await s.patch(`const a = d.accounts.find((x) => x.id === 'u-bn1'); if (a) a.patientId = 'p-3'; return d;`);
  u = await s.store();
  await s.b.close();
  s = await session('wound.y4m');
  await s.go('/', 600);
  await s.p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(u)]);
  await s.login('bacsi2', false);
  await s.go('/visits/V-3?patientId=p-3', 1600);
  await check('d-05 bác sĩ khác không thấy phiếu nháp', !(await s.has('phieu-nhap-VT02')) && !(await s.has('dien-phieu-VT03')));
  await s.login('benhnhan', false);
  await s.go('/wound-assessments/w-4', 1600);
  t = await s.body();
  await check('d-06 bệnh nhân không thấy phiếu nháp ở Xem đánh giá', !(await s.has('the-phieu-nhap')) && !t.includes('Tiếp tục phiếu'));
  await s.go('/visits/V-3?patientId=p-3', 1600);
  await check('d-07 bệnh nhân không thấy phiếu nháp ở chi tiết lượt', !(await s.has('phieu-nhap-VT02')) && !(await s.has('dien-phieu-VT02')));
  await s.b.close();

  const pass = results.filter((r) => r.ok).length;
  console.log(`\nKết quả: ${pass}/${results.length} đạt`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify({ base: BASE, pass, total: results.length, results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})().catch(async (e) => { console.error(e); if (cur) await cur.p.screenshot({ path: path.join(OUT, 'loi-ngoai-le.png') }).catch(() => {}); process.exit(2); });
