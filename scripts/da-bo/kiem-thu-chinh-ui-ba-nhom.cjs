// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 08/12/2026: kiểm thử web cho "chỉnh UI/UX ba nhóm" (hồ sơ, chụp và đánh dấu, đánh giá), 390 x 844, Playwright Chromium, camera giả (y4m).
// Dữ liệu: scripts/du-lieu-chinh-ui-ba-nhom.cjs (BN003, VT01..VT03, LK01..LK04; LK03 08:30 và LK04 15:00 cùng ngày; LK02 VT02 chưa đo).
// Bốn kịch bản theo yêu cầu: K1 hồ sơ và phác đồ một chạm, K2 lần khám, so sánh, biểu đồ đứt quãng, K3 chụp (đạt, mờ, quá lớn, ảnh một phần), K4 Xem đánh giá và Điền phiếu (nháp, hoàn tất, quyền).
// node scripts/da-bo/kiem-thu-chinh-ui-ba-nhom.cjs <baseURL> <thư mục kết quả> <thư mục media: wound.y4m, blur.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const { quaHieuChuan, quaBoAnh } = require('../lib-hieu-chuan.cjs');
const seed = require('../du-lieu-chinh-ui-ba-nhom.cjs');
const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || './kiem-thu';
const MEDIA = process.argv[4] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const DM = `${TODAY.slice(8, 10)}/${TODAY.slice(5, 7)}`;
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
    if (reseed) await patch(seed(TODAY));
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
  let s, d, t;
  // ================= K1. Hồ sơ bệnh nhân: mở vết, phác đồ một chạm; hồ sơ vết có phác đồ và biểu đồ ngay, không tab =================
  s = await session('wound.y4m');
  await s.login();
  await s.go('/patients/p-3');
  t = await s.body();
  await check('K1-01 thẻ vết: tên vị trí và mã, ngày đo hoặc ngày khám gần nhất (15/12/2026: ngày theo nguồn số đo)', /Gót chân trái/.test(t) && /VT02 · (Đo ngày|Khám gần nhất) \d\d\/\d\d\/\d{4}/.test(t), '');
  await check('K1-02 không có sơ đồ cơ thể ở hồ sơ BN', !(await s.has('so-do-co-the')) && !(await s.has('body-map')));
  await check('K1-03 nhãn phác đồ theo trạng thái', (await s.text('dong-phac-do-VT02')).includes('Phác đồ đang áp dụng') && (await s.text('dong-phac-do-VT01')).includes('Tiếp tục phác đồ nháp') && (await s.text('dong-phac-do-VT03')).includes('Tạo phác đồ'),
    `${await s.text('dong-phac-do-VT02')} | ${await s.text('dong-phac-do-VT01')} | ${await s.text('dong-phac-do-VT03')}`);
  await s.clickId('dong-phac-do-VT02', 1500);
  await check('K1-04 một chạm vào phác đồ đang áp dụng của VT02', /\/plan-detail\//.test(s.p.url()), s.p.url());
  await s.go('/patients/p-3');
  await s.clickId('dong-phac-do-VT03', 1500);
  await check('K1-05 "Tạo phác đồ" chọn sẵn vết VT03', /\/plan\/p-3/.test(s.p.url()) && /woundId=w-5/.test(s.p.url()), s.p.url());
  await s.go('/patients/p-3');
  await s.clickId('dong-vet', 1500);
  await check('K1-06 chạm tên vết mở hồ sơ vết (vùng chạm riêng)', /\/wounds\/w-/.test(s.p.url()), s.p.url());
  await s.go('/wounds/w-4', 1800);
  t = await s.body();
  // 09/12/2026: hồ sơ vết ba tab (Ảnh, Đánh giá, Phác đồ); đầu màn "Gót chân trái" và "Bệnh nhân BN003", mã vết ở Chi tiết.
  await check('K1-07 hồ sơ vết: vị trí, mã BN ở đầu', (await s.text('vi-tri-vet')) === 'Gót chân trái' && /^BN003 · VT\d\d$/.test(await s.text('dong-benh-nhan')));
  const nut = await s.text('nut-chup-anh');
  await check('K1-08 tab Ảnh: LK04 đã có ảnh VT02 nên nút là "Chụp lại · LK04"', nut.includes('Chụp lại · LK04') && nut.includes('Bắt đầu lần khám mới'), nut);
  await s.go('/wounds/w-4?the=phac-do', 1800);
  await check('K1-09 tab Phác đồ có phác đồ hiện tại; tab Đánh giá có biểu đồ', (await s.has('the-phac-do-VT02')) && (await s.has('tab-ho-so-vet')));
  await s.go('/wounds/w-4?the=danh-gia', 1800);
  // 10/12/2026 (nền trắng, rút gọn chữ): tóm tắt theo mẫu nghiệm thu "Đã đo X trong Y lần khám".
  await check('K1-10 tóm tắt diện tích: đã đo X trong Y lần khám, so với lần trước/đầu khi đủ số đo', /Đã đo 3 trong 4 lần khám/.test(await s.text('tom-tat-dien-tich')) && /So với lần (đo )?trước/.test(await s.text('tom-tat-dien-tich')) && (await s.has('bieu-do-dien-tich')), await s.text('tom-tat-dien-tich'));
  await check('K1-11 phiếu nháp nằm ở tab Đánh giá của hồ sơ vết', (await s.text('dong-phieu-nhap')).includes(`Lưu ${DM} lúc 15:20`), await s.text('dong-phieu-nhap'));
  await s.go('/wounds/w-4', 1800);
  await s.click(/^Chụp lại · LK04$/, 1800);
  await check('K1-12 "Chụp lại · LK04" mang đúng lượt và ảnh cần thay vào luồng chụp', /guided-capture/.test(s.p.url()) && /visitId=V-4/.test(s.p.url()) && /thay=IMG/.test(s.p.url()), s.p.url());
  await s.go('/patients/p-3?the=quan-ly');
  // 09/12/2026 (tab Quản lý): nhóm báo cáo rời tab Quản lý; ba hàng Thiết bị, Tài khoản liên kết, Lưu trữ hồ sơ đứng đầu.
  const yTb = (await s.has('hang-thiet-bi')) ? (await s.tid('hang-thiet-bi').boundingBox())?.y ?? 9999 : 9999;
  const yLuu = (await s.has('hang-luu-tru')) ? (await s.tid('hang-luu-tru').boundingBox())?.y ?? 0 : 0;
  await check('K1-13 tab Quản lý: ba hàng đứng đầu, không còn nhóm báo cáo', yTb < yLuu && !(await s.has('bao-cao-can-xu-ly')), `${yTb} < ${yLuu}`);
  await s.go('/patients/p-3');
  await check('K1-14 hồ sơ không còn dải báo cáo cần xử lý (báo cáo mở từ Thông báo)', !(await s.has('bao-cao-can-xem')));

  // ================= K2. Lần khám cùng ngày, từ hai lối vào; so sánh; biểu đồ đứt quãng =================
  await s.go('/patients/p-3?the=lan-kham');
  const r3 = await s.text('lan-kham-LK03'); const r4 = await s.text('lan-kham-LK04');
  // 09/12/2026: tab đổi tên "Lịch sử khám"; dòng lượt: giờ, vị trí các vết, "LK03 · n ảnh".
  await check('K2-01 tab Lịch sử khám phân biệt 08:30 LK03 và 15:00 LK04', r3.includes('08:30') && r3.includes('LK03') && r4.includes('15:00') && r4.includes('LK04'), `${r3} | ${r4}`);
  await check('K2-02 lượt LK03 liệt kê hai vết', r3.includes('Gót chân trái') && r3.includes('cẳng chân phải'), r3);
  await s.clickId('lan-kham-LK03', 1500);
  await check('K2-03 mở từ BN: nhóm theo vết (VT02 và VT01)', (await s.has('nhom-vet-VT02')) && (await s.has('nhom-vet-VT01')));
  t = await s.body();
  await check('K2-04 đầu màn giữ ngày, giờ, mã', t.includes('Lần khám LK03') && t.includes(`${DM}/${TODAY.slice(0, 4)} · 08:30`));
  await s.go('/wounds/w-4', 1800);
  await s.clickId('dong-lan-kham-LK03', 1500);
  await check('K2-05 mở từ VT02: chỉ nhóm VT02 của lượt', (await s.has('nhom-vet-VT02')) && !(await s.has('nhom-vet-VT01')) && /woundId=w-4/.test(s.p.url()), s.p.url());
  await s.go('/visits/V-4?patientId=p-3&woundId=w-4', 1600);
  if (!(await s.has('nhom-vet-VT02'))) { await s.go('/wounds/w-4', 1500); await s.clickId('dong-lan-kham-LK04', 1500); }
  await check('K2-06 ảnh đang xem nổi bật, có dải ảnh nhỏ', (await s.has('anh-dang-xem')) && (await s.has('dai-anh')));
  await s.clickId('anh-lan-kham-IMG9207', 600);
  await check('K2-07 chạm ảnh nhỏ đổi ảnh đang xem và đánh dấu', (await s.tid('anh-lan-kham-IMG9207').getAttribute('aria-checked')) === 'true' && ((await s.tid('anh-dang-xem').getAttribute('aria-label')) ?? '').includes('IMG9207'), await s.text('so-thu-tu-anh'));
  await s.clickId('so-sanh-hai-anh', 1500);
  t = await s.body();
  await check('K2-08 so sánh hai ảnh trong một lượt vẫn dùng được', /kieu=anh/.test(s.p.url()) && t.includes('So sánh hai ảnh'), s.p.url());
  await s.p.goBack(); await s.p.waitForTimeout(1200);
  await s.clickId('so-sanh-hai-lan', 1500);
  t = await s.body();
  await check('K2-09 so sánh hai lần khám, chọn theo ngày/giờ/mã', /kieu=lan-kham/.test(s.p.url()) && t.includes('So sánh hai lần khám') && /LK0\d/.test(t), s.p.url());
  await s.go('/wounds/w-4?the=danh-gia', 1800);
  await check('K2-10 biểu đồ: LK02 là mốc "Chưa đo", không có điểm đo', (await s.has('moc-chua-do-LK02')) && !(await s.has('diem-dien-tich-LK02')) && (await s.has('diem-dien-tich-LK03')));
  const segs = await s.p.evaluate(() => { const g = document.querySelector('[data-testid="bieu-do-dien-tich"]'); return g ? [...g.querySelectorAll('polyline')].map((e) => (e.getAttribute('points') || '').trim().split(/\s+/).length) : null; });
  await check('K2-11 đường nối bị ngắt ở mốc chưa đo (chỉ nối LK03 với LK04, LK01 đứng riêng)', Array.isArray(segs) && segs.length === 1 && segs[0] === 2, JSON.stringify(segs));
  await s.clickId('moc-chua-do-LK02', 1500);
  await check('K2-12 chạm mốc chưa đo mở lượt khám', /\/visits\//.test(s.p.url()), s.p.url());
  await s.go('/wounds/w-4?the=danh-gia', 1800);
  await s.clickId('diem-dien-tich-LK04', 1500);
  await check('K2-13 chạm điểm đo mở ảnh hoặc phiếu nguồn', /\/(images|evaluations|visits)\//.test(s.p.url()), s.p.url());
  await s.go('/wounds/w-5', 1800);
  await check('K2-14 vết không đủ 2 lượt có ảnh thì không hiện "So sánh hai lần khám"', !(await s.body()).includes('So sánh hai lần khám'));
  await s.go('/wounds/w-4', 1800);
  t = await s.text('lich-su-lan-kham');
  await check('K2-15 lịch sử: 3 lượt gần nhất + "Xem tất cả"', t.includes('LK04') && t.includes('LK02') && !t.includes('LK01') && (await s.has('xem-tat-ca-lan-kham')), t.slice(0, 120));

  // ================= K4. Xem đánh giá, Điền phiếu, nháp, hoàn tất =================
  d = await s.store();
  const nEv0 = d.evaluations.filter((e) => e.woundId === 'w-4').length;
  const nDr0 = (d.evaluationDrafts ?? []).length;
  await s.go('/wound-assessments/w-4', 1600);
  const latest = await s.text('danh-gia-gan-nhat');
  await check('K4-01 Xem đánh giá giữ lượt, giờ và mẫu, ẩn tổng điểm', latest.includes('LK04') && latest.includes('15:00') && latest.includes('revPWAT') && !/\/32|điểm/.test(latest), latest);
  await check('K4-02 Không còn biểu đồ điểm', !(await s.has('dien-bien-diem')));
  const draftRow = await s.text('the-phieu-nhap');
  await check('K4-03 thẻ nháp có giờ lưu và lượt', draftRow.includes('LK04') && draftRow.includes('15:20'), draftRow);
  d = await s.store();
  await check('K4-04 mở Xem đánh giá không tạo phiếu hay nháp mới', d.evaluations.filter((e) => e.woundId === 'w-4').length === nEv0 && (d.evaluationDrafts ?? []).length === nDr0);
  await s.go('/patients/p-3?the=lan-kham'); await s.clickId('lan-kham-LK03', 1500);
  await s.clickId('xem-phieu-VT02', 1500);
  await check('K4-05 mở phiếu từ ảnh của LK03 giữ đúng lượt dù có phiếu mới hơn', (await s.text('phieu-dang-xem')).includes(`LK03 · ${DM} · 08:30`) && (await s.has('co-phieu-moi-hon')), await s.text('phieu-dang-xem'));
  await s.go('/wound-assessments/w-4', 1600);
  await s.click(/^Tiếp tục phiếu đánh giá nháp/, 1800);
  await check('K4-06 tiếp tục nháp: đầu phiếu có lượt và giờ, ảnh đối chiếu đúng', /\/evaluate\/w-4/.test(s.p.url()) && (await s.text('dau-phieu')).includes(`LK04 · ${DM} · 15:00`) && (await s.body()).includes('IMG9207'), await s.text('dau-phieu'));
  await check('K4-07 phiếu gom tiêu chí trên một màn, mẫu revPWAT', (await s.has('nhom-phieu-pwat')) && (await s.has('nhom-phieu-plan')) && (await s.text('mau-dang-dung')).includes('revPWAT'));
  const sizeTxt = await s.text('dong-tieu-chi-size');
  await check('K4-08 khôi phục dữ liệu nháp', !sizeTxt.includes('Chọn mức'), sizeTxt);
  await s.pick('necroticTissueType', /^2 điểm:/);
  await s.click(/^Lưu nháp$/, 1200);
  d = await s.store();
  const dr = (d.evaluationDrafts ?? []).find((x) => x.woundId === 'w-4');
  await check('K4-09 lưu nháp giữ tiêu chí mới, lượt và ảnh', dr && dr.draft?.necroticTissueType === 2 && dr.visitId === 'V-4' && dr.imageId === 'IMG9207', dr ? JSON.stringify({ n: dr.draft?.necroticTissueType, v: dr.visitId, i: dr.imageId }) : 'không có nháp');
  await s.go('/wounds/w-4', 1500);
  await s.go('/wound-assessments/w-4', 1500);
  await s.click(/^Tiếp tục phiếu đánh giá nháp/, 1800);
  await check('K4-10 thoát rồi mở lại: tiêu chí đã lưu còn nguyên', (await s.text('dong-tieu-chi-necroticTissueType')).includes('2 điểm'), await s.text('dong-tieu-chi-necroticTissueType'));
  await s.click(/^Hoàn tất đánh giá$/, 1200);
  d = await s.store();
  await check('K4-11 hoàn tất khi thiếu tiêu chí: báo lỗi, không tạo phiếu', (await s.has('loi-phieu')) && d.evaluations.filter((e) => e.woundId === 'w-4').length === nEv0);
  await s.fillAll('Không');
  await s.click(/^Hoàn tất đánh giá$/, 2200);
  d = await s.store();
  const evs = d.evaluations.filter((e) => e.woundId === 'w-4');
  const newest = evs.find((e) => !['e-ui-1', 'e-ui-2', 'e-ui-3', 'e-ui-4'].includes(e.id));
  await check('K4-12 hoàn tất: tạo đúng một phiếu, xóa nháp, về Xem đánh giá', evs.length === nEv0 + 1 && !(d.evaluationDrafts ?? []).some((x) => x.woundId === 'w-4') && /\/wound-assessments\/w-4/.test(s.p.url()), s.p.url());
  const img = newest && d.images.find((i) => i.id === newest.imageId);
  await check('K4-13 phiếu mới gắn đúng BN, vết, lượt LK04', newest && newest.patientId === 'p-3' && (newest.visitId === 'V-4' || img?.visitId === 'V-4'), newest ? JSON.stringify({ v: newest.visitId, i: newest.imageId, iv: img?.visitId }) : 'không có');
  await check('K4-14 không suy ra mức độ nặng', newest && newest.severity === undefined, newest ? String(newest.severity) : '');
  await s.go('/new-evaluation/w-4', 1500);
  t = await s.body();
  await check('K4-15 chọn thang: giữ PUSH/revPWAT/Mẫu của khoa', t.includes('revPWAT') && t.includes('PUSH') && t.includes('Mẫu của khoa'));
  await s.go('/evaluate/w-4', 1600);
  await check('K4-16 phiếu mới (không nháp) cho đổi mẫu', (await s.text('mau-dang-dung')).includes('Đổi mẫu'));
  // Quyền: bác sĩ khác không thấy nháp, không thêm phiếu.
  await s.patch(`d.evaluationDrafts = [{ id: 'nhap-ui-2', woundId: 'w-4', patientId: 'p-3', doctorId: 'u-bs1', createdAt: '${TODAY}T08:00:00.000Z', updatedAt: '${TODAY}T08:30:00.000Z', draft: { size: 1 }, prefill: null, catalogVersion: 'dhyhn-pwat-2026-12-02', evaluationId: 'e-ui-6', visitId: 'V-4', imageId: 'IMG9207' }]; d.evaluations = d.evaluations.map((e) => e.id === 'e-ui-1' ? { ...e, visibleToPatient: false } : e); const a = d.accounts.find((x) => x.id === 'u-bn1'); if (a) a.patientId = 'p-3'; return d;`);
  const snapshot = await s.store();
  await s.b.close();

  s = await session('wound.y4m');
  await s.go('/', 600);
  await s.p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(snapshot)]);
  await s.login('bacsi2', false);
  await s.go('/wound-assessments/w-4', 1600);
  t = await s.body();
  await check('K4-17 bác sĩ khác: không thấy nháp, không thêm phiếu', !(await s.has('the-phieu-nhap')) && !(await s.hasBtn(/^Tiếp tục phiếu đánh giá nháp/)), t.slice(0, 80));
  await s.login('benhnhan', false);
  await s.go('/wound-assessments/w-4', 1600);
  t = await s.body();
  const rows = await s.p.locator('[data-testid^="dong-danh-gia-"]').count();
  await check('K4-18 bệnh nhân: chỉ phiếu được phép xem, không nháp, không thêm', !(await s.has('the-phieu-nhap')) && !t.includes('Thêm đánh giá mới') && !(await s.has('dong-danh-gia-e-ui-1')), `${rows} dòng`);
  await s.b.close();

  // ================= K3. Chụp: ảnh đạt, các bước một việc một màn =================
  s = await session('wound.y4m');
  await s.login();
  await s.go('/guided-capture?woundId=w-4&visitId=V-4', 2000);
  await check('K3-01 khối nhận diện: vị trí, mã BN · mã vết (15/12: lần khám ghi ở Xem lại)', (await s.text('ngu-canh-chup')).includes('Gót chân trái') && (await s.text('ngu-canh-chup')).includes('BN003 · VT02'), await s.text('ngu-canh-chup'));
  const on = await s.shoot();
  await check('K3-02 hướng dẫn chụp nằm ngoài khung camera', on && /^(Lấy trọn vết thương và nhãn dán trong ảnh|Đặt vết thương và nhãn dán vào giữa khung|Đặt vết thương và tem chuẩn vào khung)$/.test(await s.text('huong-dan-chup')) && (await s.has('trang-thai-dieu-kien')));
  await s.snap();
  await check('K3-03 Kiểm tra ảnh: lời nhắc nhãn dán', (await s.text('ten-buoc')) === 'Kiểm tra ảnh' && (await s.has('kiem-tra-nhan')));
  if (await s.has('khung-within')) await s.clickId('khung-within', 500);
  await check('K3-04 ảnh đạt: nút "Dùng ảnh này"', await s.hasBtn(/^Dùng ảnh này$/));
  await s.click(/^Dùng ảnh này$/, 900);
  await quaHieuChuan(s.p);
  await check('K3-05 màn "Chọn điểm trên vết"', (await s.text('ten-buoc')) === 'Chọn điểm trên vết' && (await s.hasBtn(/^Xác nhận điểm$/)));
  const box1 = await s.tid('anh-chon-vet').boundingBox();
  await s.tap('anh-chon-vet', 0.55, 0.5);
  const box2 = await s.tid('anh-chon-vet').boundingBox();
  await check('K3-06 vị trí ảnh không xê dịch khi chạm', box1 && box2 && Math.abs(box1.y - box2.y) < 2 && Math.abs(box1.height - box2.height) < 2);
  await s.click(/^Xác nhận điểm$/, 900);
  await check('K3-07 màn "Xác định hướng đầu"', (await s.text('ten-buoc')) === 'Xác định hướng đầu' && (await s.hasBtn(/^Xác nhận hướng đầu$/)));
  await s.tap('anh-huong-dau', 0.5, 0.08);
  await s.click(/^Xác nhận hướng đầu$/, 1200);
  await check('K3-08 màn "Đường viền" có xác nhận và nhập diện tích thủ công thu gọn', (await s.text('ten-buoc')) === 'Đường viền' && (await s.hasBtn(/^Xác nhận đường viền$/)) && (await s.has('mo-nhap-dien-tich')));
  await s.clickId('mo-nhap-dien-tich', 900);
  t = await s.body();
  await check('K3-09 nhập diện tích thủ công mở màn riêng có phương pháp', /Phương pháp|phương pháp/.test(t) && /cm²|cm2/.test(t));
  await s.b.close();

  // ================= K3. Ảnh mờ =================
  s = await session('blur.y4m');
  await s.login();
  await s.go('/guided-capture?woundId=w-4&visitId=V-4', 2000);
  await s.shoot(); await s.snap();
  t = await s.body();
  // 16/12/2026 (bộ ảnh): ảnh mờ bị từ chối ngay trong buồng chụp, không vào bộ, camera mở lại để chụp lại; không có "Dùng ảnh này".
  await check('K3-10 ảnh mờ: chụp lại ngay, không có "Dùng ảnh này"', /bị mờ/.test(t) && /0\/5 ảnh/.test(t) && !(await s.hasBtn(/^Dùng ảnh này$/)));
  await s.b.close();

  // ================= K3. Vết thương quá lớn, lưu ảnh một phần, không điểm diện tích =================
  s = await session('wound.y4m');
  await s.login();
  d = await s.store();
  const nImg0 = d.images.filter((i) => i.woundId === 'w-4').length;
  // 09/12/2026: mỗi vết một ảnh mới trong một lượt; LK04 đã có ảnh VT02 nên ảnh một phần chụp ở lượt mới.
  await s.go('/guided-capture?woundId=w-4&lanKham=moi', 2000);
  await s.shoot(); await s.snap();
  await s.clickId('khung-beyond', 600);
  t = await s.body();
  await check('K3-11 quá lớn: tiêu đề, giải thích, "Lưu ảnh" chính, "Chụp lại" phụ', t.includes('Vết thương quá lớn') && t.includes('quá lớn để chụp trọn') && (await s.hasBtn(/^Chụp lại$/)) && (await s.hasBtn(/^Lưu ảnh$/)) && !(await s.hasBtn(/^Dùng ảnh này$/)));
  await s.click(/^Lưu ảnh$/, 900);
  await check('K3-12 ảnh một phần vẫn chọn điểm, có nhãn "Vết thương quá lớn", không còn dòng "Bước tiếp theo" (14/12/2026)', (await s.text('ten-buoc')) === 'Chọn điểm trên vết' && (await s.text('chip-anh-mot-phan')).includes('Vết thương quá lớn') && !(await s.has('buoc-tiep-theo')));
  await s.tap('anh-chon-vet', 0.55, 0.5);
  await s.click(/^Xác nhận điểm$/, 900);
  await check('K3-13 ảnh một phần: hướng đầu', (await s.text('ten-buoc')) === 'Xác định hướng đầu');
  await s.tap('anh-huong-dau', 0.5, 0.08);
  await s.click(/^Xác nhận hướng đầu$/, 1000);
  const seen = [];
  for (let i = 0; i < 6; i++) {
    const name = await s.text('ten-buoc'); seen.push(name);
    if (name === 'Đường viền' || name === 'Chiều dài') break;
    if (name === 'Đánh giá') { await s.fillAll('Không'); await s.click(/^(Tiếp|Xem lại)$/, 1000); continue; }
    if (name === 'Xem lại') { await s.click(/^Lưu và đánh giá$/, 2500); break; }
    if (!(await s.click(/^(Tiếp|Tiếp tục|Xác nhận.*)$/, 1000))) break;
  }
  await check('K3-14 ảnh một phần bỏ qua viền, dài, rộng', !seen.includes('Đường viền') && !seen.includes('Chiều dài'), seen.join(' > '));
  d = await s.store();
  // 16/12/2026: chụp mới lưu một bộ 3 ảnh; chỉ đếm ảnh không phải ảnh hỗ trợ.
  const imgs = d.images.filter((i) => i.woundId === 'w-4' && i.setRole !== 'supporting');
  const part = imgs.find((i) => i.frameFit === 'beyond');
  await check('K3-15 lưu ảnh một phần: trạng thái "Vết thương quá lớn", không diện tích từ ảnh', imgs.length === nImg0 + 1 && part && !part.areaCm2 && !(part.measurement?.areaCm2) && !!part.visitId && part.visitId !== 'V-4', part ? JSON.stringify({ fit: part.frameFit, a: part.areaCm2 ?? null, v: part.visitId }) : `ảnh ${imgs.length}/${nImg0}`);
  await s.go('/wounds/w-4?the=danh-gia', 1800);
  await check('K3-16 không thêm điểm diện tích cho ảnh một phần (LK04 vẫn 2,9)', (await s.text('bieu-do-dien-tich')).includes('2,9'), (await s.text('bieu-do-dien-tich')).slice(0, 80));
  await s.b.close();

  const pass = results.filter((r) => r.ok).length;
  console.log(`\nKết quả: ${pass}/${results.length} đạt`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify({ base: BASE, date: TODAY, pass, total: results.length, results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})().catch(async (e) => { console.error(e); if (cur) await cur.p.screenshot({ path: path.join(OUT, 'loi-ngoai-le.png') }).catch(() => {}); process.exit(2); });
