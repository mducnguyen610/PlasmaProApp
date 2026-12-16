// 16/12/2026 (review PR 101): kiểm thử web (Playwright Chromium, camera giả y4m) cho các lỗi review đã sửa:
// P0-01 diện tích cũ sau khi đổi ảnh đại diện, P0-02 ảnh bổ sung không là nguồn đánh giá, P0-03 một phiếu có hiệu lực mỗi bộ ảnh (phiên bản),
// P1-01 bản đang sửa khảo sát tách khỏi bản đã gửi, P1-02 khóa điều kiện, tỷ lệ phản hồi theo khoa, P1-03 khôi phục nháp bộ ảnh sau khi tải lại.
// Cùng một kịch bản chạy trên bản dựng TRƯỚC khi sửa (để ghi lỗi tái hiện và ảnh "trước") và bản dựng SAU khi sửa; ảnh 01..14 cùng dữ liệu, cùng cỡ.
// Dữ liệu: du-lieu-ho-so-vet.cjs rồi du-lieu-sua-review-pr101.ts (dùng hàm nghiệp vụ của ứng dụng để tạo phiếu và phản hồi khảo sát).
// Không thay kiểm thử trên điện thoại thật (camera thật, phím Back Android, cỡ chữ hệ thống, bộ nhớ tệp native).
// node scripts/kiem-thu-sua-review-pr101.cjs <baseURL> <thư mục kết quả> <thư mục media: wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const seedHsv = require('./du-lieu-ho-so-vet.cjs');
const { quaHieuChuan } = require('./lib-hieu-chuan.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './kq-sua-review-pr101';
const MEDIA = process.argv[4] || '.';
const SHOTS = path.join(OUT, 'anh');
fs.mkdirSync(SHOTS, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const SESSION = 'plasmapro.session.v1';
const TODAY = '2026-12-10';
const GEN = path.join(__dirname, 'du-lieu-sua-review-pr101.ts');
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${id} ${name}${detail ? ` (${detail})` : ''}`); };

async function session(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date('2026-12-10T09:30:00.000Z'));
  p.on('dialog', (d) => d.accept());
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const vis = (l) => l.locator('visible=true');
  const s = {
    p, errors,
    go: async (u, t = 1800) => { await p.goto(BASE + u); await p.waitForTimeout(t); },
    data: () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY),
    put: (d) => p.evaluate(([k, x]) => localStorage.setItem(k, x), [KEY, JSON.stringify(d)]),
    patch: (src) => p.evaluate(([k, x]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', x)(d))); }, [KEY, src]),
    as: (id) => p.evaluate(([k, v]) => localStorage.setItem(k, v), [SESSION, id]),
    tid: (id) => vis(p.locator(`[data-testid="${id}"]`)).last(),
    has: async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0,
    text: async (id) => ((await vis(p.locator(`[data-testid="${id}"]`)).count()) ? (await vis(p.locator(`[data-testid="${id}"]`)).last().innerText()).trim() : ''),
    body: () => p.locator('body').innerText(),
    btn: (name) => vis(p.getByRole('button', { name, exact: true })).last(),
    hasBtn: async (name) => (await vis(p.getByRole('button', { name, exact: true })).count()) > 0,
    shot: (name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`) }),
    el: async (id, name) => { if ((await vis(p.locator(`[data-testid="${id}"]`)).count())) { await vis(p.locator(`[data-testid="${id}"]`)).last().scrollIntoViewIfNeeded(); await p.waitForTimeout(250); } await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }); },
  };
  s.click = async (l, t = 500) => { const ok = await l.click({ timeout: 2500 }).then(() => true, () => false); await p.waitForTimeout(t); return ok; };
  s.clickBtn = async (name, t = 700) => ((await s.hasBtn(name)) ? s.click(s.btn(name), t) : false);
  s.clickId = async (id, t = 500) => ((await s.has(id)) ? s.click(s.tid(id), t) : false);
  s.enabled = async (name) => (await s.hasBtn(name)) && (await s.btn(name).getAttribute('aria-disabled')) !== 'true';
  s.tap = async (id, fx, fy) => { const box = await s.tid(id).boundingBox(); if (!box) return; await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await p.waitForTimeout(400); };
  s.title = () => s.text('ten-buoc');
  s.count = async () => Number(((await s.text('dem-anh')).match(/(\d+)\s*\/\s*5/) || [0, -1])[1]);
  s.login = async (user = 'bacsi') => {
    await s.go('/', 800); await p.evaluate(() => localStorage.clear()); await s.go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user); await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  /** Nạp dữ liệu chung của kịch bản (dữ liệu mẫu hồ sơ vết, bộ ảnh CS-R1 có phiếu, phản hồi khảo sát đã gửi). */
  s.seed = async () => {
    await s.patch(seedHsv(TODAY));
    const out = execFileSync(process.execPath, [GEN], { input: JSON.stringify(await s.data()), maxBuffer: 64 << 20, stdio: ['pipe', 'pipe', 'ignore'] }).toString();
    await s.put(JSON.parse(out));
  };
  s.snap = async (wait = 3500) => {
    if (await s.hasBtn('Mở camera')) await s.clickBtn('Mở camera', 1500);
    for (let k = 0; k < 30 && !(await s.hasBtn('Chụp ảnh')); k++) await p.waitForTimeout(400);
    await s.clickBtn('Chụp ảnh', wait);
  };
  /** Đánh dấu ảnh đại diện tới Xem lại; ở Kiểm chứng ghi diện tích đo bằng thước (area cm²). */
  s.walk = async (area) => {
    for (let k = 0; k < 40; k++) {
      const t = await s.title();
      if (/^Xem lại$/.test(t)) return true;
      if (await s.has('man-so-do-thu-cong')) {
        await p.getByLabel('Diện tích toàn vết (cm²)').last().fill(String(area).replace('.', ','));
        const m = p.getByLabel(/Phương pháp/).last(); if (await m.count()) await m.fill('Thước giấy').catch(() => {});
        const r = p.getByRole('radio', { name: /Thước/ }).locator('visible=true'); if (await r.count()) await r.first().click().catch(() => {});
        await s.clickBtn('Lưu số đo', 700) || await s.clickBtn('Xong', 700) || await s.clickBtn('Lưu', 700);
        continue;
      }
      if (/Kiểm tra ảnh/.test(t)) { await s.clickId('khung-within', 300); await s.clickBtn('Dùng ảnh này', 800); continue; }
      if (/Hiệu chuẩn/.test(t)) { await quaHieuChuan(p); continue; }
      if (/Chọn điểm/.test(t)) { await s.tap('anh-chon-vet', 0.47, 0.52); await s.clickBtn('Xác nhận điểm', 700); continue; }
      if (/hướng/i.test(t)) { await s.tap('anh-huong-dau', 0.5, 0.08); await s.clickBtn('Xác nhận hướng đầu', 700); continue; }
      if (/viền/i.test(t)) { if (!(await s.clickBtn('Xác nhận đường viền', 800))) { await s.clickBtn('Khoanh thủ công', 700); await s.clickBtn('Lưu đường viền', 600); await s.clickBtn('Tiếp', 800); } continue; }
      if (/vùng mô|Chọn mô cho vùng/i.test(t)) { await s.clickId('loai-mo-granulation', 300); await s.click(vis(p.getByRole('button', { name: /^Khoanh vùng mô hạt$/i })).last(), 500); await s.clickBtn('Xác nhận vùng 1', 500); if (!(await s.clickBtn('Tiếp tục', 800))) await s.clickBtn('Tiếp', 800); continue; }
      if (/dài/.test(t)) { await s.tap('anh-duong-dai', 0.33, 0.52); await s.tap('anh-duong-dai', 0.62, 0.52); if (!(await s.clickBtn('Xác nhận đường dài', 800))) await s.clickBtn('Bỏ qua đường dài', 700); continue; }
      if (/rộng/.test(t)) { await s.tap('anh-duong-rong', 0.47, 0.38); await s.tap('anh-duong-rong', 0.47, 0.66); if (!(await s.clickBtn('Xác nhận đường rộng', 800))) await s.clickBtn('Bỏ qua đường rộng', 700); continue; }
      if (/Kiểm chứng/.test(t)) {
        if (area != null && !s._manual) { s._manual = true; if (await s.clickBtn('Ghi số đo thủ công', 800)) continue; }
        await s.clickBtn('Tiếp', 800); continue;
      }
      return false;
    }
    return false;
  };
  return s;
}
const visitArea = (d, woundId, visitId) => {
  const ims = d.images.filter((i) => i.woundId === woundId && i.visitId === visitId);
  return ims;
};

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  let s, d;
  // ================= P0-01, P0-02, P0-03: bộ ảnh có phiếu, đổi ảnh đại diện =================
  s = await session(browser);
  await s.login('bacsi');
  await s.seed();
  await s.go('/wounds/w-4', 2200);
  await s.clickId('mo-bo-CS-R1', 700);
  await s.el('bo-anh-theo-lan-kham', '01-bo-anh-dai-dien-da-do');
  check('R-01', 'Bộ ảnh CS-R1: 3 ảnh, ảnh đại diện đã đo 8 cm²', /3 ảnh/.test(await s.text('bo-CS-R1-tom-tat')) && /8/.test(await s.text('bo-CS-R1-tom-tat')), await s.text('bo-CS-R1-tom-tat'));
  check('UI-02', 'Chụp lại cả bộ có tên và số lượng rõ ràng', /Chụp lại cả bộ/.test(await s.body()) && /Thay toàn bộ 3 ảnh/.test(await s.body()));
  await s.clickId('dat-dai-dien-2', 1400);
  d = await s.data();
  const set1 = d.captureSets.find((x) => x.id === 'CS-R1');
  check('R-02', 'Đổi ảnh đại diện sang ảnh 2 (chưa đo): bộ cần xác nhận lại', set1.representativeImageId === 'IMG9122' && set1.needsReconfirm === true, `${set1.representativeImageId} ${set1.needsReconfirm}`);
  await s.el('bo-anh-theo-lan-kham', '02-doi-anh-dai-dien-co-phieu');
  const sum = await s.text('bo-CS-R1-tom-tat');
  check('P0-01-UI-a', 'Tóm tắt bộ ảnh sau khi đổi: không còn 8 cm² của ảnh cũ ("Chưa có số đo" hoặc "Cần xác nhận lại số đo")', !/8(,0)? ?cm/.test(sum) && /Chưa có số đo|Cần xác nhận lại/.test(sum), sum);
  check('P0-03-UI-a', 'Bộ có phiếu và đã đổi đại diện: hiện trạng thái "Cần xác nhận lại" và ưu tiên đo lại trước khi xác nhận', /Cần xác nhận lại/.test(await s.text('bo-CS-R1-trang-thai')) && (await s.has('do-lai-CS-R1')) && !(await s.has('sua-danh-gia-CS-R1')), await s.text('bo-CS-R1-trang-thai'));
  await s.el('bo-CS-R1', '03-can-xac-nhan-lai');
  // Biểu đồ và lần khám khi ảnh đại diện mới chưa đo.
  await s.go('/wounds/w-4?the=danh-gia', 2200);
  const body4 = await s.body();
  check('UI-03a', 'Tab đánh giá yêu cầu đo lại', await s.has('pending-CS-R1') && await s.hasBtn('Đo lại ảnh đại diện') && !body4.includes('Đã hoàn tất'));
  await s.el('bieu-do-dien-tich', '04-bieu-do-dai-dien-moi-chua-do');
  check('P0-01-UI-b', 'Tab Đánh giá: không có số đo 8 cm² hay 0 cm² cho lần khám LK03 (ảnh đại diện mới chưa đo)', !/8,0 cm²|8 cm²|0 cm²/.test(body4.replace(/10(,0)? cm²/g, '')), (body4.match(/[\d,]+ cm²/g) || []).join(' '));
  d = await s.data();
  // P0-02: mở phiếu bằng ảnh bổ sung (ảnh cũ IMG9121 nay là ảnh bổ sung) không được dùng làm nguồn.
  await s.go('/evaluate/w-4?anh=IMG9121&lan=V-N', 2200);
  const srcProblem = (await s.has('nguon-anh-cu')) || /chỉ để xem tham khảo|Ảnh đại diện của bộ đã đổi/.test(await s.body());
  check('P0-02-UI-a', 'Mở phiếu với ảnh bổ sung làm nguồn: phiếu dùng ảnh đại diện hoặc báo nguồn ảnh không hợp lệ', srcProblem || !(await s.body()).includes('IMG9121'), '');
  // Đo ảnh đại diện mới bằng luồng của ứng dụng: diện tích 6 cm² đo bằng thước.
  await s.go('/wounds/w-4', 2000);
  await s.clickId('mo-bo-CS-R1', 700);
  await s.clickBtn('Đo và gán nhãn ảnh đại diện', 2200);
  const walked = await s.walk(6);
  check('R-03', 'Đo và gán nhãn ảnh đại diện mới tới bước Xem lại', walked, await s.title());
  await s.clickBtn('Lưu nhãn', 2000) || await s.clickBtn('Lưu', 2000) || await s.clickBtn('Lưu ảnh', 2000);
  d = await s.data();
  const im2 = d.images.find((i) => i.id === 'IMG9122');
  check('R-04', 'Ảnh đại diện mới có số đo do bác sĩ ghi (6 cm²)', im2?.areaCm2 === 6, String(im2?.areaCm2));
  await s.go('/wounds/w-4?the=danh-gia', 2200);
  const body5 = await s.body();
  check('UI-03b', 'Đã đo lại, cần xác nhận phiếu', await s.hasBtn('Xác nhận lại đánh giá'));
  await s.go('/wounds/w-4?the=phac-do', 1500);
  check('UI-03c', 'Phác đồ đồng bộ trạng thái', await s.has('pending-CS-R1') && await s.hasBtn('Xác nhận lại đánh giá'));
  await s.go('/wounds/w-4?the=danh-gia', 1500);
  await s.el('bieu-do-dien-tich', '05-bieu-do-sau-khi-do-anh-moi');
  check('P0-01-UI-c', 'Sau khi đo ảnh mới: tab Đánh giá có 6 cm² cho lần khám, không còn 8 cm²', /6(,0)? cm²/.test(body5) && !/(^|[^\d,])8(,0)? cm²/.test(body5), (body5.match(/[\d,]+ cm²/g) || []).join(' '));
  // P0-02: xem ảnh bổ sung trong phiếu không đổi nguồn.
  await s.go('/wounds/w-4', 2000);
  await s.clickId('mo-bo-CS-R1', 700);
  const hadEdit = await s.clickId('sua-danh-gia-CS-R1', 2200);
  if (!hadEdit) await s.go('/evaluate/w-4?lan=V-N', 2200);
  check('UI-04', 'Phiếu theo bộ không cho đổi ảnh trực tiếp', hadEdit && !await s.hasBtn('Đổi ảnh') && !await s.hasBtn('Đổi ảnh đánh giá'));
  const before06 = await s.data();
  const opened = await s.clickId('bo-anh-phieu-1', 1200);
  await s.shot('06-xem-anh-bo-sung-khong-doi-nguon');
  const after06 = await s.data();
  const draft06 = (after06.evaluationDrafts ?? []).find((x) => x.woundId === 'w-4');
  check('P0-02-UI-b', 'Xem ảnh bổ sung trong phiếu: mở trình xem, nguồn phiếu vẫn là ảnh đại diện', (await s.has('xem-anh-tham-khao')) && (!draft06 || draft06.imageId === 'IMG9122'), `mở ${opened}, nháp ${draft06?.imageId ?? 'không có'}`);
  const errA = [...s.errors];
  check('R-05', 'Không có lỗi JavaScript trên trang (nhóm P0)', errA.length === 0, errA.slice(0, 2).join(' | '));
  await s.p.context().close();

  // P0-03: chỉnh sửa phiếu (một phiếu cho bộ), lưu phiên bản. Bộ ảnh chưa đổi ảnh đại diện (ảnh đại diện đủ số đo, dài, rộng).
  // Trường hợp đổi ảnh đại diện rồi xác nhận lại phiếu bằng ảnh mới: kiểm ở captureSetIntegrity.test.ts (P0-01d, P0-03).
  s = await session(browser);
  await s.login('bacsi');
  await s.seed();
  await s.go('/evaluations/E-R1', 2000);
  check('P0-03-UI-b', 'Xem phiếu: có nút "Chỉnh sửa đánh giá"', await s.has('sua-danh-gia'));
  await s.clickId('sua-danh-gia', 2200);
  check('P0-03-UI-c', 'Chỉnh sửa: mở đúng phiếu cũ (thông báo đang sửa phiếu), không tạo phiếu mới', await s.has('dang-sua-phieu'));
  await s.shot('07-chinh-sua-danh-gia');
  for (let i = 0; i < 12; i++) {
    while (await s.clickBtn('Đã kiểm tra, xác nhận lại', 700)) { /* xác nhận số đo, vùng mô mới */ }
    if (await s.clickBtn('Tiếp tục', 900)) continue;
    if (await s.clickBtn('Xem lại', 1000)) continue;
    if (await s.clickBtn('Xác nhận và lưu', 2500)) break;
    break;
  }
  if (process.env.DEBUG_RV) { await s.p.screenshot({ path: path.join(OUT, 'debug-07b.png'), fullPage: true }); }
  d = await s.data();
  const evs = d.evaluations.filter((e) => e.woundId === 'w-4');
  const e1 = evs.find((e) => e.id === 'E-R1');
  check('P0-03-UI-d', 'Lưu phiếu đã sửa: vẫn một phiếu cho bộ (E-R1), phiên bản 2, giữ bản 1 trong lịch sử, nguồn vẫn là ảnh đại diện', evs.length === 1 && e1?.revision === 2 && (d.evaluationRevisions ?? []).some((r) => r.id === 'E-R1' || r.evaluationId === 'E-R1') && e1?.imageId === 'IMG9121',
    `${evs.length} phiếu, phiên bản ${e1?.revision}, nguồn ${e1?.imageId}`);
  check('P0-03-UI-e', 'Bộ ảnh vẫn gắn đúng phiếu E-R1, không có nháp phiếu thứ hai', d.captureSets.find((x) => x.id === 'CS-R1')?.assessmentId === 'E-R1' && !(d.evaluationDrafts ?? []).some((x) => x.woundId === 'w-4'));
  await s.go('/evaluations/E-R1', 2000);
  await s.el('lich-su-phien-ban', '08-lich-su-phien-ban');
  check('P0-03-UI-f', 'Xem phiếu: thẻ lịch sử phiên bản có bản 1', (await s.has('lich-su-phien-ban')) && (await s.has('phien-ban-1')));
  const errB = [...s.errors];
  check('R-09', 'Không có lỗi JavaScript trên trang (chỉnh sửa phiếu)', errB.length === 0, errB.slice(0, 2).join(' | '));
  await s.p.context().close();

  // ================= P1-01, P1-02: khảo sát =================
  s = await session(browser);
  await s.login('bacsi');
  await s.seed();
  await s.go('/criteria-survey', 2000);
  await s.shot('09-khao-sat-da-gui');
  check('R-06', 'Khảo sát: "Đã hoàn thành", có "Xem và sửa câu trả lời"', /Đã hoàn thành/.test(await s.text('khao-sat-nhan-trang-thai')) && (await s.hasBtn('Xem và sửa câu trả lời')));
  await s.clickBtn('Xem và sửa câu trả lời', 1400);
  // Sửa một câu phần B mà không gửi lại.
  if ((await s.text('ks-phan')) !== 'Phần B') await s.click(s.p.getByLabel('Sửa phần B', { exact: true }).locator('visible=true').last(), 1000);
  const first = await s.p.locator('[data-testid^="ks-tc-"]').evaluateAll((es) => es.map((e) => e.getAttribute('data-testid').slice(6)));
  await s.clickId(`ks-${first[0]}-to_extra`, 1200);
  await s.go('/doctor', 1200);
  await s.go('/criteria-survey', 2000);
  await s.shot('10-dang-sua-chua-gui-lai');
  d = await s.data();
  const r1 = d.surveyResponses.find((r) => r.id === 'KS-R1');
  check('P1-01-UI-a', 'Sửa chưa gửi lại: bản đã gửi giữ "giữ cốt lõi", revision 1; thay đổi nằm ở bản đang sửa', r1.criteria[first[0]]?.placement === 'keep_core' && r1.revision === 1 && r1.edit?.criteria?.[first[0]]?.placement === 'to_extra',
    `đã gửi: ${r1.criteria[first[0]]?.placement}, revision ${r1.revision}, đang sửa: ${r1.edit?.criteria?.[first[0]]?.placement ?? 'không có'}`);
  check('P1-01-UI-b', 'Màn khảo sát báo "có thay đổi chưa gửi"', /chưa gửi/i.test(await s.body()));
  const surveyBefore = await s.data();
  // Quản trị viên xem kết quả khi chưa gửi lại.
  const adminView = async (dd, shotName) => {
    await s.put(dd); await s.as('u-qt');
    await s.go('/admin-survey', 2000);
    await s.click(s.p.getByText('Kết quả', { exact: true }).last(), 1000);
    const txt = await s.text(`kq-${first[0]}`);
    await s.el(`kq-${first[0]}`, shotName);
    return txt;
  };
  const kqBefore = await adminView(surveyBefore, '11a-thong-ke-truoc-khi-gui-lai');
  check('P1-01-UI-c', 'Thống kê quản trị khi bác sĩ đang sửa chưa gửi: vẫn "Cốt lõi 1/1"', /Cốt lõi 1\/1/.test(kqBefore), kqBefore.replace(/\n/g, ' '));
  // Bác sĩ gửi lại.
  await s.as('u-bs1');
  await s.go('/criteria-survey', 1800);
  await s.clickBtn('Tiếp tục chỉnh sửa', 1200) || await s.clickBtn('Xem và sửa câu trả lời', 1200);
  for (let k = 0; k < 6 && !(await s.hasBtn('Gửi lại khảo sát')); k++) { if (!(await s.clickBtn('Xem lại', 900))) await s.clickBtn('Tiếp tục', 900); }
  await s.clickBtn('Gửi lại khảo sát', 1500);
  d = await s.data();
  const r2 = d.surveyResponses.find((r) => r.id === 'KS-R1');
  check('P1-01-UI-d', 'Gửi lại: bản chính thức đổi, revision 2, bản 1 vào lịch sử', r2.criteria[first[0]]?.placement === 'to_extra' && r2.revision === 2 && (r2.history ?? []).length === 1, `revision ${r2.revision}, lịch sử ${(r2.history ?? []).length}`);
  const kqAfter = await adminView(d, '11b-thong-ke-sau-khi-gui-lai');
  check('P1-01-UI-e', 'Thống kê quản trị sau khi gửi lại: "Bổ sung 1/1"', /Bổ sung 1\/1/.test(kqAfter), kqAfter.replace(/\n/g, ' '));
  // P1-02: điều kiện khóa sau phản hồi đầu tiên, tỷ lệ theo khoa.
  await s.click(s.p.getByText('Đợt', { exact: true }).last(), 900);
  check('P1-02-UI-a', 'Đợt đã có phản hồi: điều kiện tối thiểu khóa (thông báo, không còn nút Giảm/Tăng)', (await s.has('dot-KS-V1-DOT1-khoa-dieu-kien')) && !(await s.hasBtn('Tăng')) && !(await s.hasBtn('Giảm')));
  await s.el('dot-KS-V1-DOT1-khoa-dieu-kien', '12-khoa-dieu-kien');
  const rate = await s.text('dot-KS-V1-DOT1-ty-le');
  check('P1-02-UI-b', 'Tỷ lệ phản hồi toàn đợt: 1/2 (50%) (bacsi đã gửi, bacsi2 đủ điều kiện chưa gửi)', /1\/2 \(50%\)/.test(rate), rate);
  const kNgth = await s.text('ty-le-khoa-K-NGTH');
  const kCtch = await s.text('ty-le-khoa-K-CTCH');
  check('P1-02-UI-c', 'Tỷ lệ theo khoa: Ngoại tổng hợp 1/1 (100%), Chấn thương chỉnh hình 0/1 (0%)', /1\/1 \(100%\)/.test(kNgth) && /0\/1 \(0%\)/.test(kCtch), `${kNgth} · ${kCtch}`);
  await s.el('dot-KS-V1-DOT1-theo-khoa', '13-ty-le-theo-khoa');
  const errC = [...s.errors];
  check('R-07', 'Không có lỗi JavaScript trên trang (nhóm P1)', errC.length === 0, errC.slice(0, 2).join(' | '));
  await s.p.context().close();

  // ================= P1-03: khôi phục nháp bộ ảnh sau khi tải lại =================
  s = await session(browser);
  await s.login('bacsi');
  await s.seed();
  await s.go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2200);
  await s.snap(); await s.snap();
  check('R-08', 'Chụp 2 ảnh vào bộ', (await s.count()) === 2, await s.text('dem-anh'));
  await s.p.waitForTimeout(1500);
  await s.p.reload(); await s.p.waitForTimeout(3500);
  for (const [width, height] of [[390,844], [320,568]]) {
    await s.p.setViewportSize({ width, height });
    await s.p.waitForTimeout(400);
    const box = await s.tid('camera-actions').boundingBox();
    check('UI-01-' + width, 'Nút camera trong vùng nhìn thấy', !!box && box.y >= 0 && box.y + box.height <= height && box.x >= 0 && box.x + box.width <= width + 1, JSON.stringify(box));
  }
  await s.p.setViewportSize({width:390,height:844});
  await s.p.waitForTimeout(500);
  await s.shot('14-khoi-phuc-nhap-sau-tai-lai');
  const loaded = await s.p.evaluate(() => [...document.querySelectorAll('img')].filter((i) => i.closest('[data-testid^="o-anh-"]')).map((i) => ({ ok: i.complete && i.naturalWidth > 0, src: i.src.slice(0, 20) })));
  d = await s.data();
  const shots = (d.captureDrafts ?? [])[0]?.shots ?? [];
  check('P1-03-UI-a', 'Tải lại trang: vẫn 2/5 ảnh, hai ảnh hiện được (không phải URL tạm đã mất)', (await s.count()) === 2 && loaded.length >= 2 && loaded.every((x) => x.ok), `${await s.text('dem-anh')} · ${JSON.stringify(loaded)}`);
  check('P1-03-UI-b', 'Nháp lưu ảnh vào bộ nhớ bền (IndexedDB "idb:"), không lưu URL blob tạm', shots.length === 2 && shots.every((x) => /^idb:/.test(x.storedUri ?? '') || /^idb:/.test(x.uri ?? '')), shots.map((x) => (x.storedUri ?? x.uri ?? '').slice(0, 24)).join(' '));
  await s.snap();
  check('P1-03-UI-c', 'Sau khi khôi phục chụp tiếp được ảnh 3', (await s.count()) === 3, await s.text('dem-anh'));
  await s.p.context().close();

  await browser.close();
  const pass = results.filter((r) => r.ok).length;
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  console.log(`\nKẾT QUẢ: ${pass}/${results.length} đạt`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
