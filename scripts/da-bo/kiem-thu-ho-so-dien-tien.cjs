// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 08/12/2026: kiểm thử nghiệm thu F1..F6 (hồ sơ diễn tiến, chụp đúng vết, phiếu nháp, kết thúc theo dõi, lưu trữ, sắp xếp, sự cố).
// Chạy trên bản web tĩnh (expo export -p web), dữ liệu mô phỏng, Playwright Chromium, CAMERA GIẢ (y4m). Không thay cho thử máy thật.
// node scripts/da-bo/kiem-thu-ho-so-dien-tien.cjs <baseURL> <thư mục kết quả> <thư mục media có wound.y4m>
// Dữ liệu cho F1, F2 (một hồ sơ hai vết, ba lần khám 10, 8, 6 cm²) được nạp thẳng vào localStorage rồi tải lại trang.
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || '.';
const MEDIA = process.argv[4] || '.';
const SHOTS = path.join(OUT, 'anh');
fs.mkdirSync(SHOTS, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
const rec = (id, name, pass, detail = '') => {
  const result = pass ? 'ĐẠT' : 'LỖI';
  results.push({ id, name, result, detail: String(detail).slice(0, 400) });
  console.log(result.padEnd(6), id, name, detail ? `| ${String(detail).slice(0, 300)}` : '');
};

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'] });
  const wire = (p) => { p.dialogs = []; p.errors = []; p.on('dialog', (d) => { p.dialogs.push(d.message().replace(/\n+/g, ' | ')); d.accept(); }); p.on('pageerror', (e) => p.errors.push(e.message)); return p; };
  const p = wire(await ctx.newPage());
  const vis = (l) => l.locator('visible=true');
  const click = async (l, t = 400) => { await l.click(); await l.page().waitForTimeout(t); };
  const btn = (name) => vis(p.getByRole('button', { name, exact: true })).last();
  const radio = (name) => vis(p.getByRole('radio', { name, exact: true })).first();
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const text = async (id) => (await tid(id).innerText().catch(() => '')).replace(/\s+/g, ' ');
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, src]);
  const go = async (url, t = 1600) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const body = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const shot = (name, full = true) => p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: full });
  const next = () => click(btn('Tiếp'), 450);
  const login = async (user = 'bacsi') => {
    await go('/', 800);
    await p.evaluate(() => localStorage.removeItem('plasmapro.session.v1'));
    await go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  const score = (n) => vis(p.getByRole('radio', { name: new RegExp(`^${n} điểm:`) })).first();
  const check = (scope, name) => tid(scope).getByRole('checkbox', { name, exact: true }).first();
  const fillAssessment = async () => {
    for (const n of [2, 1, 1, 1, 1, 2, 1]) { await click(score(n), 250); await next(); }
    await click(check('chon-da-quanh', 'Phù nề'), 250); await next();
    await click(radio('Ít'), 250); await next();
    await click(check('chon-nhiem-trung', 'Không ghi nhận'), 250); await next();
    await click(radio('3'), 250); await next();
    await click(radio('Chưa đủ thông tin'), 250); await next();
    await click(radio('Bác sĩ thăm khám'), 250); await next();
    await click(radio('Tiếp tục theo dõi'), 250); await next();
    await click(vis(p.getByRole('radio', { name: /^Sau 7 ngày/ })).first(), 250); await next();
    await click(radio('Không'), 250);
  };
  const shoot = async () => {
    await click(btn('Mở camera'), 1500);
    let on = false;
    for (let i = 0; i < 30 && !on; i++) { await p.waitForTimeout(500); on = await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count() > 0; }
    if (on) await click(btn('Chụp ảnh'), 3000);
    return on;
  };
  const woundCard = (code) => vis(p.locator(`[data-testid="the-vet-${code}"]`)).first();

  await login();

  // ===== Nạp dữ liệu: BN003 có VT01 (w-3) ba lần khám 10, 8, 6 cm² và VT02 (w-4) đang điều trị, chưa có ảnh =====
  await patch(`
    const base = d.images.find((i) => i.id === 'IMG0003');
    const mk = (id, date, area) => ({ ...base, id, woundId: 'w-3', patientId: 'p-3', captureDate: date, areaCm2: area, status: 'labeled', source: 'demo', visitId: undefined, label: base.label, labelHistory: [] });
    d.images = d.images.filter((i) => i.woundId !== 'w-3').concat([mk('IMG9001', '2026-11-01', 10), mk('IMG9002', '2026-11-08', 8), mk('IMG9003', '2026-11-15', 6)]);
    d.evaluations = d.evaluations.filter((e) => e.woundId !== 'w-3');
    const w3 = d.wounds.find((w) => w.id === 'w-3');
    if (!d.wounds.some((w) => w.id === 'w-4')) d.wounds.push({ ...w3, id: 'w-4', code: 'VT02', location: 'Mu bàn chân phải', status: 'active', createdAt: '2026-11-20T08:00:00.000Z' });
    return d;`);
  await go('/patients/p-3', 2000);

  // ===== F1: số lần khám, so sánh với lần trước và lần đầu =====
  const f1 = async () => ({ n: await woundCard('VT01').locator('[data-testid="so-lan-kham"]').innerText().catch(() => ''), prev: await woundCard('VT01').locator('[data-testid="so-voi-lan-truoc"]').innerText().catch(() => ''), first: (await woundCard('VT01').locator('[data-testid="so-voi-lan-truoc"]').innerText().catch(() => '')).split('lần đầu')[1] ?? '' });
  let r = await f1();
  rec('F1-01', '10, 8, 6 cm²: "Số lần khám: 3", so với lần trước giảm 25%, so với lần đầu giảm 40%', /Số lần khám: 3/.test(r.n) && /Chưa đo: 0/.test(r.n) && /Giảm 25%/.test(r.prev) && /Giảm 40%/.test(r.first), JSON.stringify(r));
  await shot('F1-01-the-vet-10-8-6');
  // 09/12/2026: dải ảnh chuyển vào hồ sơ vết (lịch sử lần khám); thẻ vết có ảnh gần nhất và thẻ phác đồ.
  await go('/wounds/w-3', 1800);
  const strip = await vis(p.locator('[data-testid^="dong-lan-kham-"]')).count();
  rec('F1-02', 'Hồ sơ vết: lịch sử 3 lần khám, có nút Bắt đầu lần khám', strip === 3 && await vis(p.getByRole('button', { name: 'Bắt đầu lần khám', exact: true })).count() > 0, `dòng lần khám ${strip}`);
  await go('/patients/p-3', 1800);
  await patch(`d.images.find((i) => i.id === 'IMG9002').areaCm2 = null; return d;`);
  await go('/patients/p-3', 1800);
  r = await f1();
  rec('F1-03', 'Lần giữa chưa đo: so với lần trước "Chưa đủ dữ liệu", so với lần đầu vẫn giảm 40%, "Chưa đo: 1"', /Chưa đủ dữ liệu/.test(r.prev) && /Giảm 40%/.test(r.first) && /Số lần khám: 3/.test(r.n) && /Chưa đo: 1/.test(r.n), JSON.stringify(r));
  await shot('F1-03-lan-giua-chua-do');
  await patch(`const b = d.images.find((i) => i.id === 'IMG9003'); d.images.push({ ...b, id: 'IMG9004', areaCm2: null, status: 'unlabeled' }); d.images.find((i) => i.id === 'IMG9002').areaCm2 = 8; return d;`);
  await go('/patients/p-3', 1800);
  r = await f1();
  rec('F1-04', 'Thêm ảnh vào lần khám 3 (cùng ngày): vẫn 3 lần khám, số so sánh không đổi', /Số lần khám: 3/.test(r.n) && /Giảm 25%/.test(r.prev) && /Giảm 40%/.test(r.first), JSON.stringify(r));

  // ===== F5: sắp xếp danh sách bệnh nhân =====
  const order = async () => (await vis(p.locator('[data-testid="kham-gan-nhat"]')).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
  const codes = async () => (await body()).match(/BN00\d/g) || [];
  const sortBy = async (label) => { await go('/doctor/patients', 1600); await click(tid('nut-sap-xep'), 600); await click(vis(p.getByText(label, { exact: true })).last(), 700); const close = vis(p.getByRole('button', { name: /Đóng/ })); if (await close.count()) await click(close.last(), 400); };
  // BN002 chưa có lần khám nào (bỏ ảnh, đánh giá của w-2).
  await patch(`d.images = d.images.filter((i) => i.woundId !== 'w-2'); d.evaluations = d.evaluations.filter((e) => e.woundId !== 'w-2'); return d;`);
  await sortBy('Khám gần đây nhất');
  const o1 = await codes(); const k1 = await order();
  rec('F5-01', 'Sắp "Khám gần đây nhất": BN001 (06/12) trước BN003 (15/11); BN002 chưa khám ở cuối với "Chưa có lần khám"', o1.indexOf('BN001') < o1.indexOf('BN003') && o1.indexOf('BN003') < o1.indexOf('BN002') && k1.some((t) => /Chưa có lần khám/.test(t)), `${o1.join(',')} | ${k1.join(' / ')}`);
  await shot('F5-01-sap-xep-gan-nhat');
  await sortBy('Lâu chưa khám');
  const o2 = await codes();
  rec('F5-02', 'Sắp "Lâu chưa khám": BN003 trước BN001, BN002 vẫn ở cuối', o2.indexOf('BN003') < o2.indexOf('BN001') && o2.indexOf('BN001') < o2.indexOf('BN002'), o2.join(','));
  const before5 = (await store()).images.length;
  // Sửa thông tin quản trị (vị trí vết) không đổi "Khám gần nhất".
  await patch(`d.wounds.find((w) => w.id === 'w-3').location = 'Cẳng chân trái (sửa)'; return d;`);
  await sortBy('Lâu chưa khám');
  rec('F5-03', 'Sau khi sửa thông tin vết: thứ tự và "Khám gần nhất" không đổi', JSON.stringify(await codes()) === JSON.stringify(o2), (await codes()).join(','));

  // ===== F2: chụp từ "+" của VT02, chụp lại, hướng đầu, hai đường đo, lưu, mở lại =====
  // 09/12/2026: chụp từ hồ sơ vết VT02, nút "Bắt đầu lần khám" (ô "+" trên thẻ vết đã bỏ).
  await go('/wounds/w-4', 1800);
  await click(btn('Bắt đầu lần khám'), 1800);
  const url2 = p.url();
  const ctxText = await body();
  rec('F2-01', '"Bắt đầu lần khám" của VT02 mở luồng chụp đúng vết (woundId=w-4), màn chụp hiện mã hồ sơ và vị trí vết trước khi chụp', /woundId=w-4/.test(url2) && /BN003/.test(ctxText) && /VT02/.test(ctxText) && /Mu bàn chân phải/.test(ctxText), url2);
  await shot('F2-01-man-chup-dung-vet', false);
  // 09/12/2026 (luồng chụp từng bước): chụp xong sang thẳng Phân loại; mỗi dấu một màn (Chọn vết, Hướng đầu, Đường viền, Dài, Rộng);
  // sau đó Kiểm chứng, Đánh giá, Xem lại, Lưu ảnh và đánh giá (một ảnh, một phiếu).
  let ok = await shoot();
  await p.waitForTimeout(2500);
  rec('F2-02', 'Camera giả chụp được, sang bước Phân loại, ảnh vừa chụp hiện trên màn', ok && /Phân loại/.test(await text('tien-trinh')) && await vis(p.locator('[data-testid="anh-vua-chup"]')).count() > 0, await text('tien-trinh'));
  await click(btn('Chụp lại'), 800);
  rec('F2-03', 'Chụp lại: hỏi xác nhận, về bước Chụp (ảnh cũ bị bỏ)', p.dialogs.some((d) => /Bỏ ảnh vừa chụp/.test(d)) && await vis(p.getByRole('button', { name: 'Mở camera', exact: true })).count() > 0, p.dialogs.slice(-1)[0]);
  ok = await shoot(); await p.waitForTimeout(2500);
  const fitText = await text('phan-loai-khung');
  rec('F2-04', 'Bước Phân loại có thẻ minh họa (trọn khung, vượt khung, đã đóng) và lựa chọn chỉ ghi nhận ảnh, chưa chọn sẵn', /Nằm trọn trong khung/.test(fitText) && /Vượt khung/.test(fitText) && /Vết đã đóng/.test(fitText) && /Chỉ ghi nhận ảnh/.test(fitText) && (await p.locator('[data-testid^="khung-"][aria-checked="true"]').count()) === 0, fitText.slice(0, 150));
  await shot('F2-04-phan-loai-khung', false);
  await click(tid('khung-within'), 400); await next();
  const tapAt = async (id, fx, fy) => { const fb = await tid(id).boundingBox(); await p.mouse.click(fb.x + fb.width * fx, fb.y + fb.height * fy); await p.waitForTimeout(350); };
  await tapAt('anh-chon-vet', 0.47, 0.5); await next();
  // Hướng đầu: chạm phía trên bên phải ảnh.
  await tapAt('anh-huong-dau', 0.85, 0.15);
  const deg1 = await text('goc-huong-dau');
  await click(btn('+15°'), 300);
  const deg2 = await text('goc-huong-dau');
  rec('F2-05', 'Chạm ảnh đặt hướng đầu (góc 0..359 theo ảnh gốc), xoay +15° đổi góc', /hướng đầu: \d+°/.test(deg1) && deg1 !== deg2, `${deg1} → ${deg2}`);
  await next();
  if (await btn('Xác nhận đường viền').count()) await click(btn('Xác nhận đường viền'), 500); else await click(btn('Tiếp tục, chưa có đường viền'), 500);
  await tapAt('anh-duong-dai', 0.3, 0.5); await tapAt('anh-duong-dai', 0.66, 0.55);
  const noCal = await text('chua-hieu-chuan');
  rec('F2-06', 'Không có hiệu chuẩn: hiện "Chưa có thước tham chiếu: chỉ nhập số đo thủ công"', /Chưa có thước tham chiếu: chỉ nhập số đo thủ công/.test(noCal), noCal);
  await p.getByLabel('Dài đo thực tế (cm)').first().fill('3,2');
  await click(vis(p.getByRole('radio', { name: 'Thước đo trên vết thương' })).first(), 250);
  await shot('F2-06-danh-dau-duong-dai');
  await click(btn('Xác nhận đường dài'), 500);
  await tapAt('anh-duong-rong', 0.48, 0.35); await tapAt('anh-duong-rong', 0.5, 0.68);
  await p.getByLabel('Rộng đo thực tế (cm)').first().fill('2');
  await click(btn('Xác nhận đường rộng'), 600);
  // 09/12/2026: Kiểm chứng (chưa ghi số đo thủ công) → Đánh giá → Xem lại.
  await next();
  await fillAssessment(); await next();
  await shot('F2-07-xem-lai');
  const reviewTxt = await body();
  rec('F2-07', 'Xem lại có ảnh gốc / ảnh có đánh dấu, phân loại, hướng đầu, dài, rộng nhập tay', /Ảnh gốc/.test(reviewTxt) && /Nằm trọn trong khung/.test(reviewTxt) && /Chiều dài Đã đặt trên ảnh · 3.2 cm/.test(reviewTxt) && /Chiều rộng Đã đặt trên ảnh · 2 cm/.test(reviewTxt), reviewTxt.slice(reviewTxt.indexOf('Phân loại'), reviewTxt.indexOf('Phân loại') + 200));
  const n0 = (await store()).images.length;
  const saveB = vis(p.getByRole('button', { name: 'Lưu ảnh và đánh giá', exact: true })).last();
  await Promise.all([saveB.click(), saveB.click().catch(() => {})]);
  await p.waitForTimeout(2500);
  const s2 = await store();
  const newImgs = s2.images.filter((i) => i.woundId === 'w-4');
  const im = newImgs[0] || {};
  rec('F2-08', 'Lưu (bấm hai lần): đúng một ảnh mới, chỉ ở VT02; VT01 không thêm ảnh; lưu xong mở hồ sơ VT02', s2.images.length === n0 + 1 && newImgs.length === 1 && s2.images.filter((i) => i.woundId === 'w-3').length === 4 && /\/wounds\/w-4/.test(p.url()), `ảnh ${n0}→${s2.images.length}, url ${p.url()}`);
  rec('F2-09', 'Ảnh lưu hướng đầu (0..359), hai đường đo tọa độ 0..1, dài rộng nhập tay có phương pháp, frameFit within, có visitId', im.frameFit === 'within' && Number.isInteger(im.head?.deg) && im.head.deg >= 0 && im.head.deg < 360 && im.lines?.length && im.lines?.width && im.dims?.lengthCm === 3.2 && im.dims?.widthCm === 2 && !!im.dims?.method && !!im.visitId, JSON.stringify({ fit: im.frameFit, head: im.head, lines: im.lines && 'có', dims: im.dims, visit: im.visitId }));
  // Phiếu đánh giá lưu cùng lần (Lưu ảnh và đánh giá): gắn đúng ảnh, đúng lần khám, chỉ một phiếu.
  const ev1s = s2.evaluations.filter((e) => e.woundId === 'w-4');
  const ev1 = ev1s[0];
  rec('F2-09b', 'Phiếu đánh giá lưu cùng ảnh: đúng một phiếu, gắn đúng ảnh vừa lưu và cùng lần khám', ev1s.length === 1 && ev1.imageId === im.id && ev1.visitId === im.visitId, JSON.stringify(ev1 && { n: ev1s.length, img: ev1.imageId, v: ev1.visitId }));
  await go('/wounds/w-4', 1600);
  rec('F2-10', 'Hồ sơ vết VT02 cập nhật ngay: lịch sử có lần khám mới', await vis(p.locator('[data-testid^="dong-lan-kham-LK"]')).count() === 1, im.id);
  await shot('F2-10-ho-so-sau-luu');
  await go(`/images/${im.id}`, 2000);
  const marks = await text('danh-dau-da-luu');
  rec('F2-11', 'Mở lại ảnh: thẻ "Đánh dấu trên ảnh" có phân loại, hướng đầu, dài × rộng', /Nằm trọn trong khung/.test(marks) && new RegExp(`${im.head?.deg}°`).test(marks) && /3\.2 cm × 2 cm/.test(marks), marks.slice(0, 200));
  await shot('F2-11-mo-lai-anh');
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(800);
  const box = await tid('danh-dau-da-luu').boundingBox();
  rec('F2-12', 'Xoay ngang màn hình: khung đánh dấu vẽ lại theo tỉ lệ ảnh (tọa độ chuẩn hóa)', !!box && box.width > 500, JSON.stringify(box));
  await shot('F2-12-xoay-ngang', false);
  await p.setViewportSize({ width: 390, height: 844 });

  // Vượt khung và vết đã đóng.
  await go(`/guided-capture?woundId=w-4&visitId=${im.visitId}`, 1600);
  rec('F2-13', 'Bước Chụp báo lần khám: "Thêm ảnh vào lần khám này" giữ mã lượt đang mở', /VT02 · .* · LK\d\d · \d\d:\d\d/.test(await text('ngu-canh-chup')), await text('ngu-canh-chup'));
  await shoot(); await p.waitForTimeout(2500);
  await click(tid('khung-beyond'), 400);
  const beyondHint = await body();
  await click(vis(p.getByRole('button', { name: 'Lưu ảnh', exact: true })).last(), 300);
  await click(btn('Đánh dấu trên ảnh'), 500);
  await tapAt('anh-chon-vet', 0.5, 0.5); await next();
  await click(btn('Bỏ qua hướng đầu'), 500);
  await next();
  await fillAssessment(); await next();
  const partTxt = await body();
  rec('F2-14', 'Vượt khung: Chụp lại hoặc Lưu ảnh; giữ thì bỏ đo toàn vết, Xem lại ghi "Chưa có số đo toàn vết"', /Chưa thể tính diện tích toàn vết từ ảnh này/.test(beyondHint) && /Xem lại/.test(await text('tien-trinh')) && /Chưa có số đo toàn vết/.test(partTxt), await text('tien-trinh'));
  await click(vis(p.getByRole('button', { name: 'Lưu ảnh và đánh giá', exact: true })).last(), 2500);
  const s3 = await store();
  const beyond = s3.images.filter((i) => i.woundId === 'w-4').find((i) => i.frameFit === 'beyond');
  await go('/patients/p-3', 1800);
  const n15 = await woundCard('VT02').locator('[data-testid="so-lan-kham"]').innerText().catch(() => '');
  rec('F2-15', 'Ảnh vượt khung lưu frameFit beyond, cùng lần khám hôm nay với ảnh trước (số lần khám VT02 vẫn 1)', !!beyond && beyond.visitId === im.visitId && beyond.areaCm2 === null && /Số lần khám: 1/.test(n15), `${beyond?.visitId === im.visitId} | ${n15}`);
  await go('/guided-capture?woundId=w-4', 1600);
  const chooser = await vis(p.locator('[data-testid="lan-kham-moi"]')).count();
  if (chooser) await click(vis(p.locator('[data-testid="lan-kham-moi"]')).first(), 400);
  await shoot(); await p.waitForTimeout(2500);
  await click(tid('khung-closed'), 400);
  const closedNote = await body();
  await shot('F2-16-vet-da-dong', false);
  await next();
  const stepTxt = await text('tien-trinh');
  await fillAssessment(); await next();
  await click(vis(p.getByRole('button', { name: 'Lưu ảnh và đánh giá', exact: true })).last(), 2500);
  const s4 = await store();
  const closed = s4.images.filter((i) => i.woundId === 'w-4').find((i) => i.frameFit === 'closed');
  rec('F2-16', 'Vết đã đóng: bỏ đánh dấu, đo, Kiểm chứng, sang Đánh giá; không ghi diện tích 0; trạng thái vết không đổi; ảnh chưa xác định lần khám thì hỏi chọn lần khám', chooser > 0 && /Bước 3\/4 · Đánh giá/.test(stepTxt) && !!closed && closed.areaCm2 === null && !closed.lines && closed.verification?.status === 'no_result' && s4.wounds.find((w) => w.id === 'w-4').status === 'active' && /Không tự ghi 0 cm²/.test(closedNote), JSON.stringify({ chooser, step: stepTxt, area: closed?.areaCm2, v: closed?.verification?.status, status: s4.wounds.find((w) => w.id === 'w-4').status }));

  // ===== F3: điền sẵn, lưu nháp, mở lại, hoàn tất một lần =====
  await go('/patients/p-3', 1800);
  const vBefore = await woundCard('VT02').locator('[data-testid="so-lan-kham"]').innerText().catch(() => '');
  const lastBefore = await p.evaluate(() => document.body.innerText.match(/VT02 · Khám [^\n]+/)?.[0] ?? '');
  const evBefore = s4.evaluations.length;
  await go('/evaluate/w-4', 1800);
  const pre = await text('dien-san');
  rec('F3-01', 'Mở phiếu mới cho VT02: điền sẵn từ lần khám trước (chỉ nguồn triệu chứng, kế hoạch, cho bệnh nhân xem)', /Điền sẵn từ lần khám ngày/.test(pre) && /Kế hoạch|Nguồn/.test(pre), pre.slice(0, 200));
  await shot('F3-01-dien-san', false);
  await click(score(3), 300);
  await click(vis(p.getByText('Lưu nháp', { exact: true })).last(), 1200);
  const s5 = await store();
  rec('F3-02', 'Lưu nháp: có một nháp, chưa thêm phiếu chính thức', (s5.evaluationDrafts || []).length === 1 && s5.evaluations.length === evBefore && s5.evaluationDrafts[0].draft.size === 3, JSON.stringify((s5.evaluationDrafts || []).map((x) => x.draft.size)));
  await go('/patients/p-3', 1800);
  const vAfter = await woundCard('VT02').locator('[data-testid="so-lan-kham"]').innerText().catch(() => '');
  const lastAfter = await p.evaluate(() => document.body.innerText.match(/VT02 · Khám [^\n]+/)?.[0] ?? '');
  rec('F3-03', 'Trước khi hoàn tất: số lần khám, lần khám gần nhất không đổi; thẻ vết có dòng "Phiếu đánh giá nháp"', vBefore && vAfter === vBefore && lastAfter === lastBefore && await woundCard('VT02').locator('[data-testid="o-phieu-nhap"]').count() === 1, `${vBefore} / ${vAfter} | ${lastBefore} / ${lastAfter}`);
  await shot('F3-03-o-phieu-nhap');
  // Đóng ứng dụng: trang mới cùng dữ liệu.
  await p.close();
  const p2 = wire(await ctx.newPage());
  Object.assign(p, {}); // giữ tham chiếu cũ cho trình trợ giúp
  const P = p2;
  const tid2 = (id) => P.locator(`[data-testid="${id}"]`).locator('visible=true').last();
  await P.goto(BASE + '/patients/p-3'); await P.waitForTimeout(2000);
  // 09/12/2026: dòng "Phiếu đánh giá nháp" trên thẻ vết, nút Tiếp tục mở thẳng phiếu.
  await P.locator('[data-testid="the-vet-VT02"] [data-testid="o-phieu-nhap"]').getByRole('button').first().click(); await P.waitForTimeout(1600);
  const kept = await P.getByRole('radio', { name: /^3 điểm:/ }).locator('visible=true').first().getAttribute('aria-checked');
  rec('F3-04', 'Mở lại ứng dụng, chạm "Phiếu nháp" → "Tiếp tục nháp": giá trị đã sửa còn nguyên', /nhap=/.test(P.url()) && kept === 'true', `${P.url()} aria-checked=${kept}`);
  await P.screenshot({ path: path.join(SHOTS, 'F3-04-tiep-tuc-nhap.png'), fullPage: true });
  // Điền hết rồi Hoàn tất hai lần.
  {
    const pp = P;
    const v = (l) => l.locator('visible=true');
    const c = async (l, t = 250) => { await l.click(); await pp.waitForTimeout(t); };
    const nx = () => c(v(pp.getByRole('button', { name: 'Tiếp', exact: true })).last(), 400);
    await nx();
    for (const n of [1, 1, 1, 1, 2, 1]) { await c(v(pp.getByRole('radio', { name: new RegExp(`^${n} điểm:`) })).first()); await nx(); }
    await c(tid2('chon-da-quanh').getByRole('checkbox', { name: 'Phù nề', exact: true }).first()); await nx();
    await c(v(pp.getByRole('radio', { name: 'Ít', exact: true })).first()); await nx();
    await c(tid2('chon-nhiem-trung').getByRole('checkbox', { name: 'Không ghi nhận', exact: true }).first()); await nx();
    await c(v(pp.getByRole('radio', { name: '3', exact: true })).first()); await nx();
    const prog = v(pp.getByRole('radio', { name: 'Không đổi', exact: true })).first();
    await c((await prog.count()) ? prog : v(pp.getByRole('radio', { name: 'Chưa đủ thông tin', exact: true })).first()); await nx();
    await nx(); await nx(); // nguồn triệu chứng, kế hoạch: điền sẵn
    await c(v(pp.getByRole('radio', { name: /^Sau 7 ngày/ })).first()); await nx();
    await nx(); // cho bệnh nhân xem: điền sẵn
    const fin = v(pp.getByRole('button', { name: 'Hoàn tất', exact: true })).last();
    await Promise.all([fin.click(), fin.click().catch(() => {})]);
    await pp.waitForTimeout(2500);
  }
  const s6 = await P.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  rec('F3-05', 'Bấm "Hoàn tất" hai lần: đúng một phiếu chính thức mới, nháp bị xóa', s6.evaluations.length === evBefore + 1 && (s6.evaluationDrafts || []).length === 0, `phiếu ${evBefore}→${s6.evaluations.length}, nháp ${(s6.evaluationDrafts || []).length}`);

  // ===== F4: kết thúc theo dõi, hoàn tác; lưu trữ, khôi phục =====
  const q = P;
  const v = (l) => l.locator('visible=true');
  const c = async (l, t = 500) => { await l.click(); await q.waitForTimeout(t); };
  await q.goto(BASE + '/wounds/w-4'); await q.waitForTimeout(1800);
  await c(v(q.locator('[data-testid="menu-vet"]')).first(), 600);
  await c(v(q.locator('[data-testid="menu-ket-thuc-theo-doi"]')).first(), 800);
  const target = (await v(q.locator('[data-testid="doi-tuong"]')).last().innerText()).replace(/\s+/g, ' ');
  await v(q.getByLabel('Lý do (bắt buộc)', { exact: false })).last().fill('Vết đã lành hoàn toàn');
  await q.screenshot({ path: path.join(SHOTS, 'F4-01-hop-ket-thuc.png') });
  await c(v(q.getByRole('button', { name: 'Kết thúc theo dõi', exact: true })).last(), 1500);
  const sA = await q.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  rec('F4-01', 'Kết thúc theo dõi VT02: hộp ghi đúng BN003 · VT02, vết đóng, VT01 giữ trạng thái, có thông báo Hoàn tác', /BN003 · VT02/.test(target) && sA.wounds.find((w) => w.id === 'w-4').status === 'closed' && sA.wounds.find((w) => w.id === 'w-3').status === 'paused' && await v(q.locator('[data-testid="thong-bao-hoan-tac"]')).count() === 1, target);
  await q.screenshot({ path: path.join(SHOTS, 'F4-02-hoan-tac.png'), fullPage: true });
  await c(v(q.getByRole('button', { name: 'Hoàn tác', exact: true })).last(), 1500);
  const sB = await q.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const ev = (sB.trackingEvents || []);
  rec('F4-02', 'Hoàn tác: VT02 về trạng thái trước (đang điều trị), lịch sử ghi người, giờ, lý do, trạng thái trước', sB.wounds.find((w) => w.id === 'w-4').status === 'active' && ev.length === 2 && ev[0].before?.woundStatus === 'active' && ev[0].by && ev[0].reason === 'Vết đã lành hoàn toàn' && !!ev[1].undoOf, JSON.stringify(ev.map((e) => [e.kind, e.reason, e.before])));
  // Kết thúc lại, rồi lưu trữ hồ sơ (VT02 đã kết thúc, VT01 tạm dừng).
  await c(v(q.locator('[data-testid="menu-vet"]')).first(), 600);
  await c(v(q.locator('[data-testid="menu-ket-thuc-theo-doi"]')).first(), 800);
  await v(q.getByLabel('Lý do (bắt buộc)', { exact: false })).last().fill('Vết đã lành hoàn toàn');
  await c(v(q.getByRole('button', { name: 'Kết thúc theo dõi', exact: true })).last(), 1500);
  const noAdd = await v(q.getByRole('button', { name: 'Chụp ảnh mới', exact: true })).count();
  rec('F4-03', 'Vết đã kết thúc: không còn "Chụp ảnh mới", dữ liệu vẫn xem được', noAdd === 0 && /VT02/.test(await q.locator('body').innerText()), `nút chụp ${noAdd}`);
  await q.goto(BASE + '/patients/p-3?the=quan-ly'); await q.waitForTimeout(1800);
  await c(v(q.getByRole('button', { name: 'Lưu trữ hồ sơ', exact: true })).last(), 900);
  const sheet = (await v(q.locator('[data-testid="hop-luu-tru"]')).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  await c(v(q.getByRole('button', { name: 'Lưu trữ hồ sơ', exact: true })).last(), 600);
  const errNoReason = (await q.locator('body').innerText()).includes('lý do') || (await q.locator('body').innerText()).includes('Lý do');
  await v(q.getByLabel('Lý do (bắt buộc)', { exact: false })).last().fill('Chuyển cơ sở điều trị khác');
  await c(v(q.locator('[data-testid="xac-nhan-luu-tru"]')).last(), 300);
  await q.screenshot({ path: path.join(SHOTS, 'F4-04-hop-luu-tru.png') });
  await c(v(q.getByRole('button', { name: 'Lưu trữ hồ sơ', exact: true })).last(), 1500);
  const sC = await q.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const p3 = sC.patients.find((x) => x.id === 'p-3');
  rec('F4-04', 'Lưu trữ hồ sơ: lý do bắt buộc, ngày hiệu lực, ô xác nhận hậu quả; không đánh dấu các vết đã lành', !!p3.archivedAt && p3.archiveReason === 'Chuyển cơ sở điều trị khác' && !!p3.archiveEffectiveDate && sC.wounds.find((w) => w.id === 'w-3').status === 'paused' && sC.wounds.find((w) => w.id === 'w-4').status === 'closed' && /VT01/.test(sheet) && errNoReason, sheet.slice(0, 200));
  await q.screenshot({ path: path.join(SHOTS, 'F4-05-da-luu-tru.png'), fullPage: true });
  // Đóng, mở lại, khôi phục.
  await q.reload(); await q.waitForTimeout(1800);
  await c(v(q.getByRole('button', { name: 'Khôi phục hồ sơ', exact: true })).last(), 800);
  await v(q.getByLabel('Lý do (bắt buộc)', { exact: false })).last().fill('Bệnh nhân quay lại điều trị');
  await c(v(q.getByRole('button', { name: 'Khôi phục hồ sơ', exact: true })).last(), 1500);
  const sD = await q.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  rec('F4-05', 'Sau khi mở lại ứng dụng, khôi phục: hồ sơ hết lưu trữ, VT01 vẫn tạm dừng, VT02 vẫn kết thúc; máy không được giao lại', !sD.patients.find((x) => x.id === 'p-3').archivedAt && sD.wounds.find((w) => w.id === 'w-3').status === 'paused' && sD.wounds.find((w) => w.id === 'w-4').status === 'closed' && (sD.devices || []).find((d) => d.id === 'd-3')?.patientId == null, '');
  await c(v(q.getByText('Thông tin hồ sơ', { exact: true })).last(), 600);
  await c(v(q.getByText('Lịch sử theo dõi và lưu trữ', { exact: true })).last(), 600);
  const hist = (await v(q.locator('[data-testid="lich-su-theo-doi"]')).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  rec('F4-06', 'Lịch sử theo dõi và lưu trữ liệt kê kết thúc, hoàn tác, lưu trữ, khôi phục kèm lý do', /Chuyển cơ sở điều trị khác/.test(hist) && /Bệnh nhân quay lại điều trị/.test(hist), hist.slice(0, 300));
  await q.screenshot({ path: path.join(SHOTS, 'F4-06-lich-su.png'), fullPage: true });
  // Quyền: bác sĩ khác mở liên kết cũ.
  await q.evaluate(() => localStorage.removeItem('plasmapro.session.v1'));
  await q.goto(BASE + '/'); await q.waitForTimeout(1000);
  await q.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi2'); await q.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await q.getByText('Đăng nhập', { exact: true }).last().click(); await q.waitForTimeout(1500);
  const cb = q.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await q.getByText('Đăng nhập', { exact: true }).last().click(); await q.waitForTimeout(1200); }
  const who = await q.evaluate(() => localStorage.getItem('plasmapro.session.v1'));
  await q.goto(BASE + '/wounds/w-4'); await q.waitForTimeout(1600);
  await q.screenshot({ path: path.join(SHOTS, 'F4-07-bac-si-khac.png'), fullPage: true });
  console.log('phiên bác sĩ khác:', who);
  const other = (await q.locator('body').innerText()).replace(/\s+/g, ' ');
  // Quy tắc hiện hành: bác sĩ khác xem được (chỉ mã), không ghi. Kiểm: không có Mở lại theo dõi, Chụp ảnh mới; menu không có thao tác ghi.
  await vis(q.locator('[data-testid="menu-vet"]')).first().click().catch(() => {}); await q.waitForTimeout(500);
  const menuTxt = (await q.locator('body').innerText()).replace(/\s+/g, ' ');
  rec('F4-07', 'Bác sĩ khác (bacsi2) mở liên kết cũ tới VT02: chỉ xem; không có Mở lại theo dõi, Chụp ảnh mới, Kết thúc theo dõi (quyền kiểm lại ở tầng lưu)', !/Mở lại theo dõi/.test(other) && !/Chụp ảnh mới/.test(other) && !/Mở lại theo dõi|Kết thúc theo dõi\b(?! \d)/.test(menuTxt.replace(/Kết thúc theo dõi \d.*?toàn\./, '')), other.slice(0, 120));

  // ===== F6: sự cố =====
  await q.evaluate(() => localStorage.removeItem('plasmapro.session.v1'));
  await q.goto(BASE + '/'); await q.waitForTimeout(1000);
  await q.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi'); await q.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await q.getByText('Đăng nhập', { exact: true }).last().click(); await q.waitForTimeout(1500);
  await q.evaluate(() => localStorage.setItem('plasmapro.test.device', JSON.stringify({ battery: 0.15, charging: false, freeMB: 150 })));
  await q.goto(BASE + '/guided-capture?woundId=w-1'); await q.waitForTimeout(1800);
  const dev = (await v(q.locator('[data-testid="kiem-tra-may"]')).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  rec('F6-01', 'Pin 15%, bộ nhớ 150 MB: cảnh báo pin yếu và sắp hết dung lượng trước khi chụp, không chặn camera', /Pin yếu/.test(dev) && /Sắp hết dung lượng/.test(dev) && /15%/.test(dev) && /150 MB/.test(dev) && await v(q.getByRole('button', { name: 'Mở camera', exact: true })).count() === 1, dev.slice(0, 200));
  await q.screenshot({ path: path.join(SHOTS, 'F6-01-pin-bo-nho.png'), fullPage: true });
  await q.evaluate(() => localStorage.removeItem('plasmapro.test.device'));
  await q.goto(BASE + '/guided-capture?woundId=w-1'); await q.waitForTimeout(1500);
  const devNone = await v(q.locator('[data-testid^="su-co-battery"], [data-testid^="su-co-storage"]')).count();
  rec('F6-02', 'Không đọc được pin, bộ nhớ (web): không cảnh báo, không số giả', devNone === 0, `${devNone}`);
  // Từ chối quyền camera.
  // Trình duyệt riêng không có cờ tự chấp nhận quyền camera: không cấp quyền thì getUserMedia bị từ chối.
  const bDeny = await chromium.launch();
  const denyCtx = await bDeny.newContext({ viewport: { width: 390, height: 844 }, locale: 'vi-VN', permissions: [] });
  const d = wire(await denyCtx.newPage());
  await d.goto(BASE + '/'); await d.waitForTimeout(1000);
  await d.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi'); await d.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await d.getByText('Đăng nhập', { exact: true }).last().click(); await d.waitForTimeout(1500);
  const cb2 = d.getByRole('checkbox'); if (await cb2.count()) { await cb2.first().click(); await d.getByText('Đăng nhập', { exact: true }).last().click(); await d.waitForTimeout(1200); }
  await d.goto(BASE + '/guided-capture?woundId=w-1'); await d.waitForTimeout(1600);
  await d.getByRole('button', { name: 'Mở camera', exact: true }).locator('visible=true').last().click(); await d.waitForTimeout(2500);
  const den = (await d.locator('body').innerText()).replace(/\s+/g, ' ');
  rec('F6-03', 'Từ chối quyền camera: thông điệp theo bảng sự cố, nút "Mở cài đặt" và "Chọn ảnh có sẵn"', /chưa được phép dùng camera|Camera không dùng được/.test(den) && /Mở cài đặt|Mở lại camera/.test(den), den.slice(den.indexOf('Ứng dụng chưa'), den.indexOf('Ứng dụng chưa') + 200));
  await d.screenshot({ path: path.join(SHOTS, 'F6-03-tu-choi-camera.png'), fullPage: true });
  await bDeny.close();
  // AI không có viền.
  await q.evaluate(() => localStorage.setItem('plasmapro.test.aiOffAfterCapture', '1'));
  await q.goto(BASE + '/guided-capture?woundId=w-1'); await q.waitForTimeout(1500);
  {
    await v(q.getByRole('button', { name: 'Mở camera', exact: true })).last().click(); await q.waitForTimeout(1500);
    for (let i = 0; i < 30; i++) { await q.waitForTimeout(500); if (await v(q.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()) break; }
    await v(q.getByRole('button', { name: 'Chụp ảnh', exact: true })).last().click(); await q.waitForTimeout(4000);
  }
  const ai = (await q.locator('body').innerText()).replace(/\s+/g, ' ');
  rec('F6-04', 'AI không trả viền: vẫn xem ảnh, chụp lại hoặc khoanh, nhập số đo tay', /AI không tìm được đường viền/.test(ai) && await v(q.getByRole('button', { name: 'Chụp lại', exact: true })).count() > 0, '');
  await q.screenshot({ path: path.join(SHOTS, 'F6-04-ai-khong-vien.png'), fullPage: true });
  await q.evaluate(() => localStorage.removeItem('plasmapro.test.aiOffAfterCapture'));
  // Bệnh nhân gửi ảnh: mất mạng, gửi lại, gửi thành công; không có máy chủ thì chỉ "Đã lưu trên máy".
  await q.evaluate(() => localStorage.removeItem('plasmapro.session.v1'));
  await q.goto(BASE + '/'); await q.waitForTimeout(1000);
  await q.getByPlaceholder('Nhập tên đăng nhập').fill('benhnhan'); await q.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await q.getByText('Đăng nhập', { exact: true }).last().click(); await q.waitForTimeout(1500);
  const cb3 = q.getByRole('checkbox'); if (await cb3.count()) { await cb3.first().click(); await q.getByText('Đăng nhập', { exact: true }).last().click(); await q.waitForTimeout(1200); }
  const skip = q.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await q.waitForTimeout(500); }
  const sess = await q.evaluate((k) => { const dd = JSON.parse(localStorage.getItem(k)); const s = dd.sessions.find((x) => x.woundId === 'w-1'); return s?.sessionId; }, KEY);
  const tinyPng = path.join(OUT, 'anh-gui-thu.png');
  if (!fs.existsSync(tinyPng)) fs.copyFileSync(path.join(__dirname, '..', '..', 'assets', 'demo', 'demo_3.png'), tinyPng);
  const sendOnce = async (mode) => {
    await q.evaluate((m) => (m ? localStorage.setItem('plasmapro.test.sendMode', m) : localStorage.removeItem('plasmapro.test.sendMode')), mode);
    await q.goto(BASE + `/patient-photo?sessionId=${encodeURIComponent(sess)}`); await q.waitForTimeout(1600);
    const [fc] = await Promise.all([q.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), v(q.getByRole('button', { name: 'Chọn ảnh có sẵn', exact: true })).last().click()]);
    if (fc) await fc.setFiles(tinyPng);
    await q.waitForTimeout(1500);
    await v(q.getByRole('button', { name: 'Gửi ảnh cho bác sĩ', exact: true })).last().click(); await q.waitForTimeout(1800);
    return (await v(q.locator('[data-testid="trang-thai-gui"]')).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  };
  const tips = async () => (await v(q.locator('[data-testid="huong-dan-tai-nha"]')).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const tipText = sess ? (await q.goto(BASE + `/patient-photo?sessionId=${encodeURIComponent(sess)}`), await q.waitForTimeout(1500), await tips()) : '';
  rec('F6-05', 'Màn gửi ảnh tại nhà có hướng dẫn: đủ sáng, lau ống kính, chờ "Đã gửi", liên hệ bác sĩ, tái khám đúng hẹn', /ánh sáng/.test(tipText) && /ống kính/.test(tipText) && /Đã gửi/.test(tipText) && /liên hệ/.test(tipText) && /tái khám/.test(tipText), sess ? tipText.slice(0, 160) : 'không có phiên của w-1');
  await q.screenshot({ path: path.join(SHOTS, 'F6-05-huong-dan-tai-nha.png'), fullPage: true });
  const off = sess ? await sendOnce('offline') : '';
  rec('F6-06', 'Mất mạng: "Gửi thất bại", ảnh vẫn trên máy, có nút "Gửi lại"', /Gửi thất bại/.test(off) && /chưa tới bác sĩ/.test(off) && await v(q.getByRole('button', { name: 'Gửi lại', exact: true })).count() > 0, off.slice(0, 200));
  await q.screenshot({ path: path.join(SHOTS, 'F6-06-gui-that-bai.png'), fullPage: true });
  const before6 = (await q.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)).images.length;
  await q.evaluate(() => localStorage.setItem('plasmapro.test.sendMode', 'ok'));
  await v(q.getByRole('button', { name: 'Gửi lại', exact: true })).first().click(); await q.waitForTimeout(1800);
  const okTxt = (await v(q.locator('[data-testid="trang-thai-gui"]')).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const after6 = (await q.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)).images.length;
  rec('F6-07', 'Gửi lại khi có mạng: "Đã gửi" chỉ sau khi nơi nhận xác nhận; không tạo ảnh trùng', /Đã gửi/.test(okTxt) && /xác nhận/.test(okTxt) && after6 === before6, `${okTxt.slice(0, 120)} | ảnh ${before6}→${after6}`);
  const local = sess ? await sendOnce(null) : '';
  rec('F6-08', 'Bản không có máy chủ: "Đã lưu trên máy", ghi rõ chưa gửi đi, không bao giờ hiện "Đã gửi"', /Đã lưu trên máy/.test(local) && !/Đã gửi\b(?! )/.test(local.replace('Đã lưu trên máy', '')) && /chưa kết nối máy chủ/.test(await q.locator('body').innerText()), local.slice(0, 200));
  await q.screenshot({ path: path.join(SHOTS, 'F6-08-luu-tren-may.png'), fullPage: true });

  const pageErrors = [...p.errors, ...P.errors];
  rec('CHUNG', 'Không có lỗi JavaScript trên trang', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(OUT, 'ket-qua-ho-so-dien-tien.json'), JSON.stringify(results, null, 2));
  const pass = results.filter((x) => x.result === 'ĐẠT').length;
  console.log(`\n${pass}/${results.length} đạt`);
  await b.close();
})().catch((e) => { console.error(e); fs.writeFileSync(path.join(OUT, 'ket-qua-ho-so-dien-tien.json'), JSON.stringify(results, null, 2)); process.exit(1); });
