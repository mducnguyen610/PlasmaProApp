// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 14/12/2026: kiểm thử web cho nền tối của buồng chụp bác sĩ (từ "Chụp và đánh dấu" tới hết "Xem lại") và các sửa ở Chọn vết,
// Gán vùng mô, Kiểm chứng. Playwright Chromium, 390 x 844, camera giả (y4m), thao tác bằng chuột qua giao diện ứng dụng đang chạy.
// Dữ liệu: scripts/du-lieu-ho-so-vet.cjs (BN003 · VT01, lượt LK02; ảnh bệnh nhân gửi IMG9105).
// N1 phạm vi nền tối (vào, thoát, sang phiếu đánh giá, luồng A giữ nền trắng); N2 khung ngắm; N3 ảnh gốc, tọa độ ở mép và khi đổi khổ;
// N4 câu nhắc dưới ảnh, ảnh không dời; N5 Gán vùng mô (Mô hạt → Xong → Thêm vùng khác → Giả mạc → lưu → mở lại); N6 phóng to;
// N7 Kiểm chứng; N8 Xem lại và chân màn; N9 quay lại, hủy chỉnh sửa, thoát buồng chụp.
// node scripts/da-bo/kiem-thu-nen-toi-buong-chup.cjs <baseURL> <thư mục kết quả> <thư mục media: wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const { quaHieuChuan, quaBoAnh } = require('../lib-hieu-chuan.cjs');
const seedHsv = require('../du-lieu-ho-so-vet.cjs');
const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || './kiem-thu-nen-toi';
const MEDIA = process.argv[4] || '/tmp/media';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const DARK = 'rgb(18, 20, 23)';
const WHITE = 'rgb(255, 255, 255)';
const results = [];
let cur = null;
const check = async (id, ok, detail = '') => {
  results.push({ id, ok: !!ok, detail });
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${id}${detail ? ` · ${detail}` : ''}`);
  if (!ok && cur) await cur.p.screenshot({ path: path.join(OUT, `loi-${id}.png`) }).catch(() => {});
};

async function session() {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date('2026-12-10T09:30:00.000Z'));
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (url, t = 1800) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const text = async (id) => (await has(id)) ? (await tid(id).innerText()).replace(/\s+/g, ' ').trim() : '';
  const body = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const btn = (re) => vis(p.getByRole('button', { name: re })).last();
  const click = async (re, t = 700) => { const l = btn(re); if (await l.count()) { const ok = await l.click({ timeout: 2500 }).then(() => true, () => false); await p.waitForTimeout(t); return ok; } return false; };
  const clickId = async (id, t = 600) => { if (!(await has(id))) return false; const ok = await tid(id).click({ timeout: 2500 }).then(() => true, () => false); await p.waitForTimeout(t); return ok; };
  const box = async (id) => tid(id).boundingBox();
  const tap = async (id, fx, fy) => { const r = await box(id); await p.mouse.click(r.x + r.width * fx, r.y + r.height * fy); await p.waitForTimeout(400); };
  const drag = async (locator, dx, dy) => {
    await locator.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(250);
    const r = await locator.boundingBox(); if (!r) return false;
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await p.mouse.move(x + dx, y + dy, { steps: 4 }); await p.mouse.up();
    await p.waitForTimeout(400); return true;
  };
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d) ?? d)); }, [KEY, src]);
  /** Màu nền thật (phần tử tổ tiên đầu tiên có nền không trong suốt) tại một điểm của màn hình. */
  const bgAt = (x, y) => p.evaluate(([x, y]) => { let e = document.elementFromPoint(x, y); while (e) { const c = getComputedStyle(e).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c; e = e.parentElement; } return ''; }, [x, y]);
  const bgOf = (id) => p.evaluate((id) => { const all = [...document.querySelectorAll(`[data-testid="${id}"]`)].filter((e) => e.offsetParent !== null); let e = all[all.length - 1]; while (e) { const c = getComputedStyle(e).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c; e = e.parentElement; } return ''; }, id);
  /** Nền trang: lề trái (ngoài thẻ) giữa màn và thanh tiêu đề. */
  const pageBg = async () => { const a = await bgAt(3, 500), h = await bgAt(195, 30); return a === h ? a : `${a} / tiêu đề ${h}`; };
  const colorOf = (id) => p.evaluate((id) => { const all = [...document.querySelectorAll(`[data-testid="${id}"]`)].filter((e) => e.offsetParent !== null); const e = all[all.length - 1]; return e ? getComputedStyle(e).color : ''; }, id);
  await go('/', 800); await p.evaluate(() => localStorage.clear()); await go('/', 1000);
  await require('../chon-vai-tro.cjs')(p, 'bacsi');
  const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  await patch(seedHsv('2026-12-10'));
  const step = async () => text('ten-buoc');
  const clean = (x) => x.replace(/^[^\p{L}]+/u, '');
  const prompt = async () => clean(await text('cau-nhac'));
  const tissuePrompt = async () => clean(await text('cau-nhac-vung-mo'));
  const inFooter = async (re) => (await vis(p.locator('[data-testid="screen-footer"]').getByRole('button', { name: re })).count()) > 0;
  const s = { b, p, vis, go, tid, has, text, body, btn, click, clickId, box, tap, drag, store, patch, step, prompt, tissuePrompt, bgAt, bgOf, pageBg, colorOf, inFooter };
  cur = s;
  return s;
}

/** Mở buồng chụp từ hồ sơ VT01, mở camera, chụp, phân loại nằm trọn khung. */
async function captureNew(s, fit = 'khung-within') {
  await s.go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2000);

  for (let k = 0; k < 30 && !(await s.vis(s.p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()); k++) await s.p.waitForTimeout(500);
  await s.p.waitForTimeout(500);
  const live = await s.has('khung-ngam');
  await s.click(/^Chụp ảnh$/, 3500); await quaBoAnh(s.p);
  await s.clickId(fit, 400);
  return live;
}
const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;
const centerOf = (r) => [r.x + r.width / 2, r.y + r.height / 2];

/** Đổi lựa chọn trên cùng ảnh. Chạy độc lập với các dữ liệu đã lưu của nhóm N1 đến N9. */
async function checkRevisions() {
  const s = await session();
  const button = async re => {
    if (!await s.click(re, 550)) throw Error('Không bấm được ' + re + ' tại ' + await s.step());
  };
  const id = async key => {
    if (!await s.clickId(key, 500)) throw Error('Không bấm được ' + key);
  };
  const back = () => id('lui-buoc-chup');
  const area = s.p.getByPlaceholder('Ví dụ 5,5');
  const methods = s.vis(s.p.locator('[data-testid="man-so-do-thu-cong"] [role="radio"]'));
  const confirm = s.p.getByRole('checkbox', { name: /Đây là kết quả đo độc lập/ }).last();
  await captureNew(s);
  await button(/^Dùng ảnh này$/);
  await quaHieuChuan(s.p);
  await s.tap('anh-chon-vet', 0.47, 0.52);
  await button(/^Xác nhận điểm$/);
  await button(/^Bỏ qua hướng đầu$/);
  await button(/^Xác nhận đường viền$/);
  await check('R7 · Bỏ qua gán vùng mô ngay tại chân màn', await s.inFooter(/^Bỏ qua gán vùng mô$/));
  await button(/^Bỏ qua gán vùng mô$/);
  await check('R7 · Bỏ qua tới Kiểm chứng', await s.step() === 'Kiểm chứng');
  await back();
  await id('loai-mo-granulation');
  await button(/^Khoanh vùng mô hạt$/);
  await button(/^Xác nhận vùng 1$/);
  await check('R7 · Không bỏ qua khi đã có nhãn', !(await s.btn(/^Bỏ qua gán vùng mô$/).count()));
  await button(/^Tiếp tục$/);
  await id('dau-head');
  await button(/^Bỏ qua hướng đầu$/);
  await check('R5 · Sửa từ Kiểm chứng trở về Kiểm chứng', await s.step() === 'Kiểm chứng');
  await button(/^Ghi số đo thủ công$/);
  await area.fill('6,5');
  await methods.first().click();
  await button(/^Lưu số đo$/);
  await button(/^Tiếp$/);
  await button(/^Phân loại:.*Sửa/);
  await id('khung-beyond');
  await button(/^Lưu ảnh$/);
  await button(/^Bỏ qua chọn vết$/);
  await button(/^Bỏ qua hướng đầu$/);
  await check('R2 · Không dùng diện tích ảnh trọn cho ảnh một phần', !(await s.text('trang-thai-so-do')).includes('6,5'));
  await button(/^Ghi số đo thủ công$/);
  await area.fill('5');
  await methods.first().click();
  await confirm.click();
  await button(/^Lưu số đo$/);
  await button(/^Sửa số đo thủ công$/);
  await area.fill('17');
  await button(/^Lưu số đo$/);
  await check('R3 · Sửa số đo phải xác nhận lại', !await confirm.isChecked() && (await s.body()).includes('Xác nhận đây là kết quả đo độc lập'));
  await confirm.click();
  await methods.last().click();
  await check('R3 · Đổi phương pháp phải xác nhận lại', !await confirm.isChecked());
  await confirm.click();
  await button(/^Lưu số đo$/);
  await button(/^Tiếp$/);
  await button(/^Phân loại:.*Sửa/);
  await id('khung-within');
  await id('khung-beyond');
  await button(/^Lưu ảnh$/);
  await button(/^Bỏ qua chọn vết$/);
  await button(/^Bỏ qua hướng đầu$/);
  await check('R2 · Giữ số đo độc lập khi đổi qua lại', (await s.text('trang-thai-so-do')).includes('17,0'));
  await button(/^Tiếp$/);
  await button(/^Phân loại:.*Sửa/);
  await id('khung-within');
  await button(/^Dùng ảnh này$/);
  await button(/^Tiếp$/);
  await button(/^Xác nhận điểm$/);
  await button(/^Bỏ qua hướng đầu$/);
  await check('R2 · Khôi phục đường viền', await s.btn(/^Chỉnh đường viền$/).isVisible());
  await button(/^Tiếp$/);
  await button(/^Tiếp tục$/);
  await check('R2 · Khôi phục vùng mô và số đo đúng nhánh', /1 vùng/.test(await s.text('dau-tissue')) && /6,5/.test(await s.text('trang-thai-so-do')));
  await button(/^Tiếp$/);
  await button(/^Hướng đầu:.*Sửa/);
  await button(/^Bỏ qua hướng đầu$/);
  await check('R5 · Sửa từ Xem lại trở về Xem lại', await s.step() === 'Xem lại');
  await button(/^Chọn vết:.*Sửa/);
  await s.tap('anh-chon-vet', 0.08, 0.08);
  await button(/^Xác nhận điểm$/);
  await check('R1 · Đổi điểm bắt buộc kiểm tra viền', await s.step() === 'Đường viền' && await s.has('can-kiem-lai'));
  await check('R6 · Giữ đúng nhãn khoanh tay', await s.inFooter(/^Khoanh thủ công$/) && !(await s.inFooter(/^Xong, về Xem lại$/)));
  await button(/^Khoanh thủ công$/);
  await check('R6 · Mở đúng trình vẽ', await s.has('man-khoanh-tay'));
  await back();
  await button(/^Bỏ thay đổi$/);
  await button(/^Tiếp tục, chưa có đường viền$/);
  await check('R1 · Giữ nhãn để duyệt lại, không chuyển thẳng sang lưu', await s.has('buoc-vung-mo') && await s.inFooter(/^Xác nhận lại vùng mô$/));
  await button(/^Xác nhận lại vùng mô$/);
  await check('R1 · Sau xác nhận mới trở lại Xem lại', await s.step() === 'Xem lại');
  await button(/^Chọn vết:.*Sửa/);
  await s.tap('anh-chon-vet', 0.47, 0.52);
  await button(/^Xác nhận điểm$/);
  await button(/^Xác nhận đường viền$/);
  await button(/^Xác nhận lại vùng mô$/);
  await button(/^Đường viền:.*Sửa/);
  await button(/^Bỏ đường viền$/);
  await button(/^Giữ lại$/);
  await check('R4 · Hủy bỏ viền giữ được viền cũ', await s.btn(/^Bỏ đường viền$/).isVisible());
  await button(/^Bỏ đường viền$/);
  await button(/^Bỏ đường viền$/);
  await check('R4 · Bỏ viền cho chọn lại gợi ý, chỉnh hoặc tiếp tục không viền',
    await s.btn(/^Xác nhận đường viền$/).isVisible() && await s.btn(/^Chỉnh đường viền$/).isVisible() && await s.btn(/^Tiếp tục, chưa có đường viền$/).isVisible());
  await button(/^Tiếp tục, chưa có đường viền$/);
  await button(/^Xác nhận lại vùng mô$/);
  await check('R4 · Xem lại ghi đúng trạng thái không viền', (await s.body()).includes('Chưa có đường viền'));
  await s.b.close();
}

(async () => {
  let s, t, r;
  // ================= N1, N2: phạm vi nền tối, màn camera =================
  s = await session();
  await s.go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2000);
  await check('N1-01 mở buồng chụp: thanh tiêu đề, vùng quanh nội dung nền #121417', (await s.bgAt(195, 30)) === DARK && (await s.bgOf('ngu-canh-chup')) === DARK, `${await s.bgAt(195, 30)} | ${await s.bgOf('ngu-canh-chup')}`);
  await check('N1-02 tiêu đề và câu hướng dẫn chữ trắng', (await s.colorOf('ten-buoc')) === 'rgb(255, 255, 255)' && (await s.colorOf('huong-dan-chup')) === 'rgb(255, 255, 255)', await s.colorOf('huong-dan-chup'));
  await check('N1-03 dải ảnh thay thanh tiến trình, khối nhận diện gọn với mã BN · mã vết (15/12: lượt khám ở Xem lại)', (await s.has('dai-anh')) && /VT01/.test(await s.text('ngu-canh-chup')) && (await s.box('ngu-canh-chup')).height <= 52, `${await s.text('ngu-canh-chup')} · cao ${(await s.box('ngu-canh-chup')).height}`);
  const mo = await s.box('huong-dan-chup');
  const openBtn = s.tid("nut-chup-bo");
  const ob = await openBtn.boundingBox();
  await check('N2-01 đã cấp quyền, tự mở khung ngắm và hiện nút chụp không cần cuộn', await s.has("khung-ngam") && !!ob && ob.y + ob.height <= 844 && mo.y > 300, `nút y=${ob && Math.round(ob.y)}`);

  for (let k = 0; k < 30 && !(await s.vis(s.p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()); k++) await s.p.waitForTimeout(500);
  await check('N2-02 camera đang ngắm: có khung bốn góc và lớp tối ngoài khung (chỉ trên màn hình, không nhận chạm)', (await s.has('khung-ngam')) && (await s.p.evaluate(() => { const e = [...document.querySelectorAll('[data-testid="khung-ngam"]')].pop(); return e ? getComputedStyle(e).pointerEvents : ''; })) === 'none');
  await s.click(/^Chụp ảnh$/, 3500); await quaBoAnh(s.p);
  await check('N2-03 ảnh đã chụp không chứa lớp phủ: màn Kiểm tra ảnh không còn khung ngắm', (await s.step()) === 'Kiểm tra ảnh' && !(await s.has('khung-ngam')));
  // ================= N3: ảnh gốc, tỷ lệ, tọa độ ở mép, đổi khổ =================
  await check('N2-04 Chưa phân loại thì chưa dùng được ảnh, không hiện thông tin tem', await s.btn(/^Dùng ảnh này$/).isDisabled() && !(await s.has('kiem-tra-nhan')) && await s.has('khung-beyond'));
  r = await s.box('anh-vua-chup');
  await check('N3-01 Kiểm tra ảnh: hiện trọn ảnh gốc theo tỷ lệ 640:480, không cắt', near(r.width / r.height, 640 / 480, 0.01), (r.width / r.height).toFixed(3));
  await s.clickId('khung-within', 400);
  await s.click(/^Dùng ảnh này$/, 900);
  await check('Hiện cỡ tem cố định trước khi xác nhận', /15 × 15\s+mm/.test(await s.body()));
  await check('Có thể chọn hiệu chuẩn thủ công', await s.click(/^Chỉnh thủ công$/, 600));
  const stamp = 'khung-hieu-chuan';
  const frameBox = () => s.box('vung-anh-chung');
  const viewport = await frameBox();
  const original = await s.box(stamp);
  await s.clickId('phong-to-tem', 300);
  const doubled = await s.box(stamp);
  await s.clickId('phong-to-tem', 300);
  const enlarged = await s.box(stamp);
  const zoomed = await frameBox();
  await check('Hiệu chuẩn: khung theo tỷ lệ ảnh không đổi khi zoom', near(viewport.width / viewport.height, 640 / 480, 0.01) && near(zoomed.height, viewport.height) && near(zoomed.width, viewport.width));
  await check('Tem 1×, 2×, 3×, không yêu cầu chọn kích thước', !await s.has('kich-thuoc-tem') && near(doubled.width, original.width * 2) && near(enlarged.width, original.width * 3));
  for (const [x, y] of [[0.1, 0.1], [0.16, 0.1], [0.16, 0.18], [0.1, 0.18]]) await s.tap(stamp, x, y);
  await check('Đặt đủ bốn góc ở mức 3×', await s.has('vung-tem') && await s.has('goc-tem-4'));
  await s.clickId('phong-to-tem', 300);
  const restored = await s.box(stamp);
  const corner = centerOf(await s.box('goc-tem-3'));
  await check('Trở về 1× giữ tọa độ góc trên ảnh gốc', near(restored.width, original.width) &&
    near(corner[0], restored.x + restored.width * 0.16) && near(corner[1], restored.y + restored.height * 0.18));
  await s.click(/^Xác nhận tem$/, 700);
  await check('Xác nhận tem 15 × 15 mm chuyển sang chọn điểm', await s.has('anh-chon-vet'));
  await s.click(/^Bước trước$/, 500);
  // quaHieuChuan chọn "Không có tem" khi có nút bỏ qua. Ở đây phải giữ tem vừa xác nhận.
  const keepStamp = async () => {
    await check('Giữ tem đã xác nhận khi quay lại', /15 × 15\s+mm/.test(await s.text('tem-da-xac-nhan')));
    await s.click(/^Tiếp$/, 700);
  };
  await keepStamp();
  r = await s.box('anh-chon-vet');
  await check('N3-02 Chọn vết: khung ảnh đúng tỷ lệ gốc, ảnh ở giữa', near(r.width / r.height, 640 / 480, 0.01) && near(r.x, 390 - r.x - r.width, 1), `${(r.width / r.height).toFixed(3)} x=${r.x}`);
  // N4: câu nhắc dưới ảnh, đổi theo thao tác, ảnh không dời
  const mark = await frameBox();
  await check('Khung chọn vết cùng kích thước với hiệu chuẩn', near(mark.height, viewport.height) && near(mark.width, viewport.width));
  const pb = await s.box('cau-nhac');
  await check('N4-01 câu nhắc chính chữ trắng ngay dưới ảnh', (await s.prompt()) === 'Chạm một điểm bên trong vết thương' && pb.y >= mark.y + mark.height - 1 && pb.y - (mark.y + mark.height) < 24 && (await s.colorOf('cau-nhac-todo')) === 'rgb(255, 255, 255)', await s.prompt());
  await check('N4-02 không còn dòng "Bước tiếp theo: xác định hướng đầu"', !(await s.has('buoc-tiep-theo')) && !(await s.body()).includes('Bước tiếp theo'));
  await check('Chưa chọn điểm thì chưa thể xác nhận', await s.btn(/^Xác nhận điểm$/).isDisabled());
  await s.tap('anh-chon-vet', 0.985, 0.02);
  let dot = await s.box('dau-chon-vet');
  let [cx, cy] = centerOf(dot);
  await check('N3-03 chạm sát mép phải trên: dấu chọn vết đúng điểm chạm (tọa độ ảnh gốc)', near(cx, r.x + r.width * 0.985) && near(cy, r.y + r.height * 0.02), `${cx.toFixed(1)},${cy.toFixed(1)}`);
  await check('N4-03 sau khi chạm: "Đã chọn điểm. Chạm nơi khác để đổi", vòng 22 dp, ảnh không dời', (await s.prompt()) === 'Đã chọn điểm. Chạm nơi khác để đổi' && (dot.width === 22) && near((await s.box('anh-chon-vet')).y, r.y, 0.5), await s.prompt());
  await s.p.setViewportSize({ width: 360, height: 844 }); await s.p.waitForTimeout(700);
  r = await s.box('anh-chon-vet'); dot = await s.box('dau-chon-vet'); [cx, cy] = centerOf(dot);
  await check('N3-04 đổi khổ 360: dấu vẫn ở 0,985 × 0,02 của ảnh', near(cx, r.x + r.width * 0.985) && near(cy, r.y + r.height * 0.02), `${((cx - r.x) / r.width).toFixed(3)},${((cy - r.y) / r.height).toFixed(3)}`);
  await s.p.setViewportSize({ width: 390, height: 844 }); await s.p.waitForTimeout(700);
  await s.tap('anh-chon-vet', 0.47, 0.52);
  // N9: Bước trước giữ dấu
  // 15/12/2026 (PR 98, mục 6.1): bước Hiệu chuẩn nằm giữa Kiểm tra ảnh và Chọn vết, nên lùi hai lần mới về Kiểm tra ảnh.
  await s.click(/^Bước trước$/, 700);
  const backTo = await s.step();
  await s.click(/^Bước trước$/, 700);
  await check('N9-01 Bước trước về Hiệu chuẩn rồi Kiểm tra ảnh, vẫn nền tối', backTo === 'Hiệu chuẩn' && (await s.step()) === 'Kiểm tra ảnh' && (await s.bgOf('ten-buoc')) === DARK, backTo);
  await s.click(/^Dùng ảnh này$/, 800);
  await keepStamp();
  await check('N9-02 đi lại: dấu chọn vết còn nguyên', (await s.step()) === 'Chọn điểm trên vết' && (await s.has('dau-chon-vet')));
  await s.click(/^Xác nhận điểm$/, 800);
  await check('N4-04 Hướng đầu: "Chạm trên ảnh về phía đầu bệnh nhân" dưới ảnh, có xác nhận và bỏ qua', (await s.prompt()) === 'Chạm trên ảnh về phía đầu bệnh nhân' && (await s.inFooter(/^Xác nhận hướng$/)) && (await s.btn(/^Bỏ qua hướng đầu$/).count()) > 0, await s.prompt());
  await check('Chưa chọn hướng thì chưa thể xác nhận', await s.btn(/^Xác nhận hướng$/).isDisabled());
  await s.tap('anh-huong-dau', 0.5, 0.08);
  await s.click(/^Xác nhận hướng$/, 800);
  await check('N4-05 Đường viền: nút chính "Xác nhận đường viền" cố định ở chân màn, "Chỉnh đường viền" là nút phụ trong màn', (await s.inFooter(/^Xác nhận đường viền$/)) && !(await s.inFooter(/^Chỉnh đường viền$/)) && (await s.btn(/^Chỉnh đường viền$/).count()) > 0);
  await s.click(/^Chỉnh đường viền$/, 800);
  await check('N4-06 Khoanh bờ vết: "Lưu đường viền" ở chân màn, câu nhắc dưới ảnh', (await s.inFooter(/^Lưu đường viền$/)) && (await s.prompt()) === 'Kéo các điểm sát mép vết thương' && (await s.box('cau-nhac')).y >= (await s.box('khung-vien')).y + (await s.box('khung-vien')).height - 1);
  await s.click(/^Khoanh bằng điểm$/, 300);
  await check('Không lưu viền cũ trong khi khoanh mới', await s.btn(/^Lưu đường viền$/).isDisabled());
  for (const [x, y] of [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]]) await s.tap('ve-vien-moi', x, y);
  await s.click(/^Khép viền$/, 300);
  const handles = () => s.p.locator('[aria-label^="Điểm viền "]:visible').count();
  await check('Khép viền bốn điểm, cho phép kéo chỉnh', (await handles()) === 4);
  await s.click(/^Hoàn tác$/, 300);
  await s.click(/^Vẽ tự do$/, 300);
  const boxDraw = await s.box('ve-vien-moi');
  for (let i = 0; i <= 48; i++) {
    const a = Math.PI * i / 24;
    await s.p.mouse.move(boxDraw.x + (0.47 + 0.14 * Math.cos(a)) * boxDraw.width, boxDraw.y + (0.52 + 0.18 * Math.sin(a)) * boxDraw.height);
    if (!i) await s.p.mouse.down();
  }
  await s.p.mouse.up(); await s.p.waitForTimeout(400);
  await check('Vẽ tự do chuyển thành viền có điểm kéo', !(await s.has('ve-vien-moi')) && (await handles()) >= 3);
  await s.click(/^Hủy chỉnh sửa$/, 600);
  await check('Hỏi trước khi bỏ phần chỉnh đường viền', await s.click(/^Bỏ thay đổi$/, 500));
  await s.click(/^Xác nhận đường viền$/, 900);
  await check('Từ đường viền chuyển thẳng sang chọn mô', await s.has('chon-mot-loai-mo') && !(await s.has('anh-duong-dai')) && !(await s.has('anh-duong-rong')));
  // ================= N5, N6: Gán vùng mô =================
  await check('N5-01 bắt buộc chọn một loại mô dưới ảnh, có Bước trước', (await s.step()) === 'Chọn mô cho vùng 1' && (await s.btn(/^Khoanh vùng$/).isDisabled()) && (await s.inFooter(/^Bước trước$/)) && (await s.box('chon-mot-loai-mo')).y >= (await s.box('khung-vung-mo')).y + (await s.box('khung-vung-mo')).height - 1);
  await check('N9-05 gán nhãn có nút quay lại và Bước trước', (await s.has('lui-buoc-chup')) && (await s.inFooter(/^Bước trước$/)));
  await s.clickId('menu-gan-nhan');
  await check('N9-05b tùy chọn gán nhãn có nút thoát', await s.has('thoat-quy-trinh'));
  await s.click(/^Đóng$/);
  const tissueFrame = await frameBox();
  await check('Khung mô cùng kích thước với hiệu chuẩn', near(tissueFrame.height, viewport.height) && near(tissueFrame.width, viewport.width));
  const fy = (await s.box('khung-vung-mo')).y;
  await s.clickId('loai-mo-granulation', 300);
  await s.click(/^Khoanh vùng mô hạt$/, 500);
  await check('N5-02 số trên ảnh, tên mô và chỉ dẫn, Xóa trái và Thêm phải', (await s.tissuePrompt()) === 'Kéo các điểm sát bờ mô' && (await s.text('ten-vung-dang-chon')) === '1' && (await s.body()).includes('Mô hạt') && (await s.box('xoa-diem-vung')).x < (await s.box('them-diem-vung')).x);
  await check('N5-03 ảnh giữ vị trí khi đổi trạng thái', near((await s.box('khung-vung-mo')).y, fy, 0.5));
  await s.click(/^Khoanh bằng điểm$/, 300);
  await check('Chưa khép viền mô thì không xác nhận vùng', await s.btn(/^Xác nhận vùng 1$/).isDisabled());
  for (const [x, y] of [[0.4, 0.4], [0.6, 0.4], [0.6, 0.6], [0.4, 0.6]]) await s.tap('ve-vien-moi', x, y);
  await s.click(/^Khép viền$/, 300);
  const tissueHandles = () => s.p.locator('[aria-label^="Vùng 1 · Mô hạt, điểm"]:visible').count();
  await check('Khép viền mô thành bốn điểm', await tissueHandles() === 4);
  await s.clickId('hoan-tac-vung', 300);
  await s.click(/^Vẽ tự do$/, 300);
  const tissueBox = await s.box('ve-vien-moi');
  for (let i = 0; i <= 48; i++) {
    const a = Math.PI * i / 24;
    await s.p.mouse.move(tissueBox.x + (0.47 + 0.1 * Math.cos(a)) * tissueBox.width, tissueBox.y + (0.52 + 0.12 * Math.sin(a)) * tissueBox.height);
    if (!i) await s.p.mouse.down();
  }
  await s.p.mouse.up(); await s.p.waitForTimeout(400);
  await check('Vẽ mô tự do cho ra các điểm chỉnh được', !(await s.has('ve-vien-moi')) && await tissueHandles() > 4);
  await s.clickId('hoan-tac-vung', 300);
  // N6: phóng 2x, điểm khớp tọa độ; kéo sát mép phải
  const hloc = s.vis(s.p.locator('[aria-label^="Vùng 1 · Mô hạt, điểm 1"]')).first();
  let f = await s.box('khung-vung-mo'); let hb = await hloc.boundingBox();
  const rel1 = [(centerOf(hb)[0] - f.x) / f.width, (centerOf(hb)[1] - f.y) / f.height];
  await s.clickId('phong-to', 500);
  f = await s.box('khung-vung-mo'); hb = await hloc.boundingBox();
  const rel2 = [(centerOf(hb)[0] - f.x) / f.width, (centerOf(hb)[1] - f.y) / f.height];
  await check('N6-01 phóng 2×: điểm kéo vẫn ở cùng tọa độ tương đối trên ảnh', near(rel1[0], rel2[0], 0.005) && near(rel1[1], rel2[1], 0.005), `${rel1.map((x) => x.toFixed(3))} → ${rel2.map((x) => x.toFixed(3))}`);
  await s.clickId('phong-to', 300); await s.clickId('phong-to', 400);
  await s.drag(s.vis(s.p.locator('[aria-label^="Vùng 1 · Mô hạt, điểm 2"]')).first(), 400, 0);
  f = await s.box('khung-vung-mo'); hb = await s.vis(s.p.locator('[aria-label^="Vùng 1 · Mô hạt, điểm 2"]')).first().boundingBox();
  await check('N6-02 kéo điểm ra ngoài mép phải: điểm dừng đúng mép ảnh (tọa độ 1,0)', near(centerOf(hb)[0], f.x + f.width, 2), `${(centerOf(hb)[0] - f.x - f.width).toFixed(1)} px`);
  for (let k = 0; k < 3 && (await s.btn(/^Hoàn tác$/).isEnabled().catch(() => false)); k++) { await s.clickId('hoan-tac-vung', 200); if ((await s.text('ten-vung-dang-chon')) !== '1') break; }
  if (!(await s.has('ten-vung-dang-chon'))) { await s.clickId('loai-mo-granulation', 300); await s.click(/^Khoanh vùng mô hạt$/, 500); }
  await s.drag(s.vis(s.p.locator('[aria-label^="Vùng 1 · Mô hạt, điểm 1"]')).first(), 10, 6);
  await s.click(/^Xác nhận vùng 1$/, 500);
  const themBg = await s.p.evaluate(() => { const e = [...document.querySelectorAll('[data-testid="them-vung-khac"]')].pop(); return e ? getComputedStyle(e).backgroundColor : ''; });
  await check('N5-04 đã khoanh vùng 1, thu điểm kéo và công cụ, có Thêm vùng', (await s.step()) === 'Xem lại 1 vùng mô' && (await s.vis(s.p.locator('[aria-label^="Vùng 1 · Mô hạt, điểm"]')).count()) === 0 && !(await s.has('cong-cu-vung-mo')) && (await s.text('them-vung-khac')).endsWith('Thêm vùng mô'));
  await check('N5-05 "Tiếp tục" là nút chính ở chân màn, "Thêm vùng" là nút phụ (không nền đặc)', (await s.inFooter(/^Tiếp tục$/)) && (themBg === 'rgba(0, 0, 0, 0)' || themBg === 'transparent'), themBg);
  await s.clickId('them-vung-khac', 400);
  await check('N5-06 Thêm vùng: thoát sửa vùng 1 trước khi chọn loại mô mới', (await s.step()) === 'Chọn mô cho vùng 2' && (await s.btn(/^Khoanh vùng$/).isDisabled()) && !(await s.has('ten-vung-dang-chon')));
  await s.clickId('loai-mo-slough', 300);
  await check('N5-07 chọn Giả mạc không đổi loại vùng 1', (await s.text('vung-R1')).includes('Mô hạt') && (await s.btn(/^Khoanh vùng giả mạc$/).count()) > 0, await s.text('vung-R1'));
  await s.click(/^Khoanh vùng giả mạc$/, 500);
  await s.drag(s.vis(s.p.locator('[aria-label^="Vùng 2 · Giả mạc, điểm 3"]')).first(), -8, 10);
  await s.click(/^Xác nhận vùng 2$/, 500);
  await check('N5-08 hai vùng: Vùng 1 · Mô hạt, Vùng 2 · Giả mạc', (await s.step()) === 'Xem lại 2 vùng mô' && (await s.text('vung-R2')).includes('Giả mạc'));
  await s.click(/^Tiếp tục$/, 900);
  // ================= N7: Kiểm chứng =================
  await check('N7-01 Kiểm chứng chưa có số đo: "Chưa có số đo. Có thể tiếp tục."; không còn câu cũ', (await s.step()) === 'Kiểm chứng' && (await s.text('trang-thai-so-do')) === 'Chưa có số đo. Có thể tiếp tục.' && !(await s.body()).includes('Chưa đo vẫn sang Đánh giá được'), await s.text('trang-thai-so-do'));
  await s.click(/^Ghi số đo thủ công$/, 700);
  await check('N7-02 Ghi số đo thủ công: "Lưu số đo" ở chân màn', await s.inFooter(/^Lưu số đo$/));
  await s.p.getByPlaceholder('Ví dụ 5,5').fill('6,5');
  await s.vis(s.p.locator('[data-testid="man-so-do-thu-cong"] [role="radio"]')).first().click(); await s.p.waitForTimeout(200);
  await s.click(/^Lưu số đo$/, 700);
  await check('N7-03 đã có số đo: không còn câu "Chưa có số đo. Có thể tiếp tục."', /6,5 cm²/.test(await s.text('trang-thai-so-do')) && !(await s.body()).includes('Có thể tiếp tục'), await s.text('trang-thai-so-do'));
  await s.click(/^Tiếp$/, 900);
  // ================= N8: Xem lại, chân màn =================
  await check('N8-01 Xem lại ảnh chụp lại có hai nút nêu rõ thao tác thay ảnh, vẫn nền tối', (await s.step()) === 'Xem lại' && (await s.inFooter(/^Lưu ảnh chụp lại và đánh giá$/)) && (await s.inFooter(/^Thay ảnh, đánh giá sau$/)) && (await s.bgOf('ten-buoc')) === DARK);
  const last = (await s.has('thay-anh-cu')) ? 'thay-anh-cu' : 'tom-tat-danh-gia';
  await s.tid(last).scrollIntoViewIfNeeded(); await s.p.waitForTimeout(300);
  const lb = await s.box(last); const fb = await s.box('screen-footer');
  await check('N8-02 cuộn hết: nội dung cuối nằm trên chân màn, không bị che', lb.y + lb.height <= fb.y + 1 && (await s.bgOf('screen-footer')) === DARK, `${Math.round(lb.y + lb.height)} ≤ ${Math.round(fb.y)}`);
  const reviewWithoutConfirmation = async () => (await s.has('xem-lai-vung-mo')) &&
    !(await s.p.getByRole('checkbox', { name: /xác nhận.*mô/i }).count());
  await check('Xem lại vùng mô mà không cần tích xác nhận', await reviewWithoutConfirmation());
  let d0 = await s.store();
  const before = new Set(d0.images.map((i) => i.id));
  await s.click(/^Thay ảnh, đánh giá sau$/, 500);
  await check('N8-04 Mở thẳng bằng mã lượt phải xác nhận trước khi thay ảnh', /Khi lưu, ảnh mới sẽ thay ảnh đang dùng/.test(await s.body()) && (await s.store()).images.length === before.size);
  await s.click(/^Chụp lại ảnh$/, 1800);
  let d = await s.store();
  const saved = d.images.find((i) => !before.has(i.id));
  await check('Lưu tem 15 × 15 mm, phép quy đổi và nguồn thủ công', saved?.stamp?.size?.kind === '15x15' &&
    saved.stamp.size.widthMm === 15 && saved.stamp.size.heightMm === 15 && saved.stamp.method === 'manual' &&
    saved.stamp.methodValidated === false && !!saved.stamp.homography);
  const regs = saved?.tissue?.regions ?? [];
  await check('Lưu mới không tự xác nhận nhãn mô', !!saved?.tissue && saved.tissue.confirmedVersion == null);
  await check('N5-09 lưu: hai vùng đúng loại mô (Mô hạt, Giả mạc), hai đường bao khác nhau', regs.length === 2 && regs[0].tissue === 'granulation' && regs[1].tissue === 'slough' && JSON.stringify(regs[0].polygon) !== JSON.stringify(regs[1].polygon), JSON.stringify(regs.map((x) => x.tissue)));
  // 15/12/2026: "Chỉ lưu ảnh" mở màn "Đã lưu ảnh" nền trắng (Chụp vết thương khác / Về hồ sơ vết thương).
  const doneOk = (await s.has('da-luu-anh')) && (await s.pageBg()) === WHITE;
  await s.click(/^Về hồ sơ vết thương$/, 1500);
  await check('N1-04 "Thay ảnh, đánh giá sau": màn Đã lưu ảnh nền trắng, rồi về hồ sơ vết', doneOk && /\/wounds\//.test(s.p.url()) && (await s.pageBg()) === WHITE, `${s.p.url().replace(BASE, '')} ${await s.pageBg()}`);
  // Mở lại ảnh vừa lưu để chỉnh nhãn: hai vùng giữ đúng loại, đường bao và vị trí.
  await s.go(`/guided-capture?woundId=w-3&anh=${saved.id}`, 2200);
  await check('N1-05 mở ảnh đã có để chỉnh nhãn: nền tối', (await s.bgOf('ten-buoc')) === DARK && (await s.step()) === 'Kiểm tra ảnh');
  for (let i = 0; i < 9 && (await s.step()) !== 'Xem lại 2 vùng mô'; i++) {
    const st = await s.step();
    if (st === 'Kiểm tra ảnh') await s.click(/^Dùng ảnh này$/, 800);
    else if (st === 'Hiệu chuẩn') await keepStamp();
    else if (st === 'Chọn điểm trên vết') await s.click(/^Xác nhận điểm$/, 800);
    else if (st === 'Xác định hướng đầu') await s.click(/^Xác nhận hướng$/, 800);
    else if (st === 'Đường viền') { if (!(await s.click(/^Tiếp$/, 800))) await s.click(/^Xác nhận đường viền$/, 800); }
    else break;
  }
  f = await s.box('khung-vung-mo');
  const pos = [];
  for (const rg of regs) {
    const tb = await s.box(`nhan-vung-${rg.id}`);
    const ax = rg.polygon.reduce((a, q) => a + q[0], 0) / rg.polygon.length, ay = rg.polygon.reduce((a, q) => a + q[1], 0) / rg.polygon.length;
    pos.push(tb ? Math.hypot(centerOf(tb)[0] - (f.x + ax * f.width), centerOf(tb)[1] - (f.y + ay * f.height)) : 99);
  }
  await check('N5-10 mở lại: hai vùng hiện đúng vị trí trên ảnh (nhãn số ở tâm đường bao đã lưu, lệch ≤ 3 px)', (await s.step()) === 'Xem lại 2 vùng mô' && pos.length === 2 && pos.every((x) => x <= 3), pos.map((x) => x.toFixed(1)).join(', '));
  await check('N5-11 mở lại: danh sách Vùng 1 · Mô hạt, Vùng 2 · Giả mạc', (await s.text(`vung-${regs[0].id}`)).includes('Mô hạt') && (await s.text(`vung-${regs[1].id}`)).includes('Giả mạc'));
  // 15/12/2026: mở lại ảnh đã có vùng ở trạng thái xem và chỉnh (không tự sang tạo vùng mới); "Tiếp tục" là nút chính ở chân màn.
  await check('N5-13 mở lại ảnh đã có vùng: chạm từng vùng để sửa, nút chính "Tiếp tục", có "Thêm vùng", không hiện chọn loại mô', (await s.btn(/^Sửa Vùng 1/).count()) === 1 && (await s.inFooter(/^Tiếp tục$/)) && (await s.has('them-vung-khac')) && !(await s.has('loai-mo-granulation')) && !(await s.has('tiep-vung-mo')), await s.tissuePrompt());
  await s.click(/^Tiếp tục$/, 900);
  for (let i = 0; i < 4 && (await s.step()) !== 'Xem lại'; i++) { if (!(await s.click(/^(Tiếp|Bỏ qua)$/, 800))) break; }
  await check('N8-03 Xem lại (chỉnh nhãn): nút chân màn "Lưu nhãn", không có "Chỉ lưu ảnh"', (await s.step()) === 'Xem lại' && (await s.inFooter(/^Lưu nhãn$/)) && !(await s.inFooter(/^Chỉ lưu ảnh$/)), await s.step());
  await check('Mở lại nhãn mô không hiện ô xác nhận', await reviewWithoutConfirmation());
  await s.click(/^Lưu nhãn$/, 1500);
  d = await s.store();
  const reopened = d.images.find(i => i.id === saved.id);
  await check('Lưu lại giữ hiệu chuẩn và ước tính riêng với số đo tay', !!saved.stamp &&
    JSON.stringify(reopened?.stamp) === JSON.stringify(saved.stamp) && reopened?.stampEstimate?.areaCm2 > 0 &&
    reopened.stampEstimate.validated === false && reopened.areaCm2 === 6.5);
  const savedTissue = d.images.find((i) => i.id === saved.id)?.tissue;
  await check('Lưu lại không tự xác nhận nhãn mô', !!savedTissue && savedTissue.confirmedVersion == null);
  const again = d.images.find((i) => i.id === saved.id)?.tissue?.regions ?? [];
  await check('N5-12 lưu lại không sửa: hai đường bao, loại mô giữ nguyên từng tọa độ', JSON.stringify(again.map((x) => [x.tissue, x.polygon])) === JSON.stringify(regs.map((x) => [x.tissue, x.polygon])));
  await s.b.close();

  // ================= N1, N9: ảnh bệnh nhân gửi, hủy chỉnh sửa, thoát; sang phiếu đánh giá; luồng A =================
  s = await session();
  const im05Before = (await s.store()).images.find((i) => i.id === 'IMG9105');
  await s.go('/guided-capture?woundId=w-3&anh=IMG9105&tu=ho-so', 2200);
  await check('N1-06 ảnh bệnh nhân gửi, chỉnh nhãn: nền tối, dòng nhận diện ghi "Bệnh nhân gửi" và mã BN', (await s.bgOf('ten-buoc')) === DARK && /Bệnh nhân gửi/.test(await s.text('ngu-canh-chup')) && /BN003/.test(await s.text('ngu-canh-chup')), await s.text('ngu-canh-chup'));
  await s.clickId('khung-within', 300); await s.click(/^Dùng ảnh này$/, 800);
  // Chỉ mô phỏng lỗi ghi nháp trong trình duyệt thử nghiệm cho tới khi bác sĩ thử lại.
  await s.p.evaluate(k => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === k && JSON.parse(value).labelDrafts?.some(x => x.imageId === 'IMG9105')) {
        Storage.prototype.setItem = write;
        throw new DOMException('Bộ nhớ đầy', 'QuotaExceededError');
      }
      return write.call(this, key, value);
    };
  }, KEY);
  await quaHieuChuan(s.p);
  await check('N9-07 lỗi tự lưu nháp được báo ngay trên màn gán nhãn', await s.btn(/^Thử lưu lại$/).count() === 1);
  await s.click(/^Thử lưu lại$/, 800);
  await check('N9-08 thử lại ghi đúng nháp và tắt cảnh báo', !(await s.btn(/^Thử lưu lại$/).count()) &&
    (await s.store()).labelDrafts?.some(x => x.imageId === 'IMG9105' && x.step === 'target'));
  await s.tap('anh-chon-vet', 0.5, 0.5);
  await s.clickId('menu-gan-nhan', 400);
  await check('N9-06 từ Chọn điểm có thể lưu nháp hoặc làm lại', (await s.btn(/^Lưu nháp và thoát$/).count()) === 1 && (await s.btn(/^Làm lại từ đầu$/).count()) === 1);
  await s.click(/^Hủy chỉnh nhãn$/, 500);
  await check('Xác nhận bỏ thay đổi trên ảnh bệnh nhân gửi', await s.click(/^Hủy chỉnh nhãn$/, 1500));
  t = s.p.url();
  d = await s.store();
  const im05 = d.images.find((i) => i.id === 'IMG9105');
  await check('N9-03 Hủy chỉnh nhãn: về hồ sơ vết nền trắng, nhãn ảnh không đổi', /\/wounds\//.test(t) && (await s.pageBg()) === WHITE && JSON.stringify(im05) === JSON.stringify(im05Before), `${t.replace(BASE, '')} ${await s.pageBg()}`);
  await s.go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2000);
  await s.clickId('lui-buoc-chup', 1500);
  await check('N9-04 thoát buồng chụp chưa chụp: về hồ sơ vết nền trắng', /\/wounds\//.test(s.p.url()) && (await s.pageBg()) === WHITE, s.p.url().replace(BASE, ''));
  // Ảnh chỉ chụp được một phần vết: cảnh báo riêng ở Kiểm chứng.
  await captureNew(s, 'khung-beyond');
  const fitSelected = async (partial) => {
    if (!(await s.has('khung-within')) || !(await s.has('khung-beyond'))) return false;
    return (await s.tid('khung-within').getAttribute('aria-checked')) === String(!partial)
      && (await s.tid('khung-beyond').getAttribute('aria-checked')) === String(partial)
      && (await s.has('nhanh-vuot-khung')) === partial;
  };
  await check('Khung 01 · Ảnh một phần vẫn hiện hai thẻ, cảnh báo và hai thao tác',
    await fitSelected(true) && await s.btn(/^Lưu ảnh$/).isVisible() && await s.btn(/^Chụp lại$/).isVisible()
    && !(await s.btn(/^Thay đổi phân loại$/).count()));
  await s.clickId('khung-within', 300);
  await check('Khung 02 · Đổi sang nằm trọn, bỏ cảnh báo và cho dùng ảnh',
    await fitSelected(false) && await s.btn(/^Dùng ảnh này$/).isEnabled());
  await s.clickId('khung-beyond', 300);
  await check('Khung 03 · Chọn lại ảnh một phần', await fitSelected(true));
  await s.click(/^Lưu ảnh$/, 800);
  await s.clickId('lui-buoc-chup', 500);
  await check('Khung 04 · Quay lại từ Chọn vết vẫn giữ lựa chọn', await fitSelected(true));
  await s.clickId('khung-within', 300);
  await s.click(/^Dùng ảnh này$/, 800);
  await check('Khung 05 · Đổi về nằm trọn đi qua Hiệu chuẩn', (await s.step()) === 'Hiệu chuẩn');
  await s.click(/^Bước trước$/, 500);
  await check('Khung 06 · Lùi từ Hiệu chuẩn vẫn chọn nằm trọn', await fitSelected(false));
  await s.clickId('khung-beyond', 300);
  await s.click(/^Lưu ảnh$/, 800);
  await s.click(/^Bỏ qua chọn vết$/, 800);
  await s.click(/^Bỏ qua hướng đầu$/, 800);
  await check('N7-04 ảnh một phần: giữ cảnh báo riêng, kèm "Chưa có số đo. Có thể tiếp tục."', (await s.step()) === 'Kiểm chứng' && (await s.has('canh-bao-anh-mot-phan')) && (await s.text('trang-thai-so-do')) === 'Chưa có số đo. Có thể tiếp tục.', await s.text('trang-thai-so-do'));
  await s.click(/^Tiếp$/, 900);
  await s.click(/^Lưu (ảnh chụp lại |bộ ảnh mới )?và đánh giá$/, 500);
  await check('N8-05 Chụp lại và đánh giá cũng phải xác nhận thay ảnh', /Khi lưu, ảnh mới sẽ thay/.test(await s.body()));
  await s.click(/^Chụp lại (ảnh|cả bộ)$/, 2200);
  await check('N1-07 "Lưu và đánh giá" mở phiếu đánh giá nền trắng', /\/evaluate\//.test(s.p.url()) && (await s.pageBg()) === WHITE && (await s.bgAt(195, 30)) !== DARK, `${s.p.url().replace(BASE, '')} ${await s.pageBg()}`);
  // 15/12/2026: luồng A vào buồng chụp sau khi đã chọn vị trí, dùng chung nền tối với luồng B.
  const pidA = (await s.store()).wounds.find((x) => x.id === 'w-3').patientId;
  await s.go(`/guided-capture?luong=moi&bn=${pidA}&vung=ban_chan&kv=lower_limb&vt=heel&ben=left`, 2000);
  await check('N1-08 luồng A (vết thương mới) dùng chung nền tối buồng chụp', (await s.bgOf('ngu-canh-chup')) === DARK, await s.bgOf('ngu-canh-chup'));
  await s.b.close();

  await checkRevisions();
  const ok = results.filter((x) => x.ok).length;
  console.log(`\nTỔNG: ${ok}/${results.length} đạt`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  process.exit(ok === results.length ? 0 : 1);
})().catch(async (e) => { console.error(e); if (cur) await cur.p.screenshot({ path: path.join(OUT, 'loi-ngoai-le.png') }).catch(() => {}); process.exit(2); });

