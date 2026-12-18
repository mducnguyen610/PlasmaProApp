// 09/12/2026: kiểm thử web cho "gán vùng mô" và hồ sơ vết ba tab, 390 x 844, Playwright Chromium, camera giả (y4m), qua giao diện ứng dụng đang chạy.
// Dữ liệu: scripts/du-lieu-vung-mo.cjs (BN003, Gót chân trái VT02: LK02 08:30 IMG9301, LK03 15:00 IMG9303, ảnh bệnh nhân tự chụp IMG9309 09/12 08:00;
// VT01 có hai ảnh cùng lượt LK01 là dữ liệu lịch sử).
// Kịch bản: V1 tab Ảnh và ảnh bìa; V2 gán 2 mô hạt + 1 mô hoại tử trên ảnh bệnh nhân gửi, mở lại, sửa một vùng; V3 xuất dữ liệu và dựng lại lớp vùng;
// V4 nhãn cũ chỉ có viền, nháp làm dở, quyền xuất; V5 chụp mới, chụp lại, hủy thay thế, lượt lịch sử nhiều ảnh; V6 tab Đánh giá, Phác đồ.
// 14/12/2026: cập nhật theo ba trạng thái Gán vùng mô (Thêm vùng ... → Xong vùng này → Thêm vùng khác).
// node scripts/kiem-thu-vung-mo.cjs <baseURL> <thư mục kết quả> <thư mục media: wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const { quaHieuChuan, quaBoAnh } = require('./lib-hieu-chuan.cjs');
const JSZip = require('jszip');
const seed = require('./du-lieu-vung-mo.cjs');
const BASE = process.argv[2] || 'http://localhost:8092';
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
const shotDir = path.join(OUT, 'anh');
fs.mkdirSync(shotDir, { recursive: true });

async function session() {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'], acceptDownloads: true });
  const p = await ctx.newPage();
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (url, t = 1700) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const text = async (id) => (await has(id)) ? (await tid(id).innerText()).replace(/\s+/g, ' ').trim() : '';
  const body = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const btn = (re) => vis(p.getByRole('button', { name: re })).last();
  const click = async (re, t = 700) => { const l = btn(re); if (await l.count()) { await l.click(); await p.waitForTimeout(t); return true; } return false; };
  const clickId = async (id, t = 800) => { if (!(await has(id))) return false; await tid(id).click(); await p.waitForTimeout(t); return true; };
  const tap = async (id, fx, fy) => { const box = await tid(id).boundingBox(); if (!box) return; await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await p.waitForTimeout(400); };
  const shot = async (name) => { await p.screenshot({ path: path.join(shotDir, `${name}.png`) }); };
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
    if (on) { await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).last().click(); await p.waitForTimeout(3500); await quaBoAnh(p); }
    return on;
  };
  const step = async () => (await text('ten-buoc'));
  /** Đi qua các bước đánh dấu tới Gán vùng mô (ảnh nằm trọn khung). */
  const marksToTissue = async () => {
    if (await has('khung-within')) await clickId('khung-within', 500);
    await click(/^Dùng ảnh này$/, 900);
    await quaHieuChuan(p);
    if ((await step()) === 'Chọn điểm trên vết') { await tap('anh-chon-vet', 0.5, 0.5); await click(/^Xác nhận điểm$/, 800); }
    if ((await step()) === 'Xác định hướng đầu') await click(/^Bỏ qua hướng đầu$/, 800);
    if ((await step()) === 'Đường viền') {
      if (await click(/^Xác nhận đường viền$/, 900)) { /* viền AI */ }
      else if (await click(/^Khoanh thủ công$/, 900)) { await click(/^Lưu đường viền$/, 700); await click(/^Tiếp$/, 900); }
      else await click(/^Tiếp$/, 900);
    }
    return step();
  };
  /** Từ Gán vùng mô tới Xem lại (bỏ qua dài, rộng; Kiểm chứng Tiếp). */
  const tissueToReview = async (assess) => {
    // 14/12/2026: Gán vùng mô ba trạng thái: đang khoanh thì bấm "Xong vùng này" trước khi sang bước sau.
    await click(/^Xong vùng này$/, 400);
    await click(/^Tiếp/, 900);
    if ((await step()) === 'Chiều dài') await click(/^Bỏ qua đường dài$/, 800);
    if ((await step()) === 'Chiều rộng') await click(/^Bỏ qua đường rộng$/, 800);
    if ((await step()) === 'Kiểm chứng') await click(/^Tiếp$/, 900);
    if ((await step()) === 'Đánh giá' && assess) { await assess(); await click(/^Tiếp$/, 900); }
    return step();
  };
  // 14/12/2026: mỗi vùng: chọn loại mô → "Thêm vùng ..." → "Xong vùng này"; vùng sau bắt đầu bằng "Thêm vùng khác".
  const addOne = async (code, word) => {
    await clickId('them-vung-khac', 300);
    await clickId(`loai-mo-${code}`, 300);
    await click(new RegExp(`^Thêm vùng ${word}$`), 400);
    await click(/^Xong vùng này$/, 400);
  };
  const addRegions = async () => {
    await addOne('granulation', 'mô hạt');
    await addOne('granulation', 'mô hạt');
    await addOne('necrotic', 'mô hoại tử');
  };
  const s = { b, p, go, tid, has, text, body, btn, click, clickId, tap, shot, store, patch, login, shoot, step, marksToTissue, tissueToReview, addRegions, addOne };
  cur = s;
  return s;
}

// Điền phiếu revPWAT tối thiểu (như kiem-thu-chinh-ui-ba-nhom.cjs).
async function fillAll(s) {
  const pick = async (field, name, kind = 'radio') => {
    if (!(await s.clickId(`dong-tieu-chi-${field}`, 500))) return;
    const sheet = s.tid('bang-chon-tieu-chi');
    const opt = sheet.getByRole(kind, { name }).locator('visible=true').first();
    if (await opt.count()) { await opt.click(); await s.p.waitForTimeout(350); }
    if (await s.has('bang-chon-tieu-chi')) await s.click(/^Xong$/, 400);
  };
  const empty = async (f) => (await s.text(`dong-tieu-chi-${f}`)).includes('Chọn mức');
  for (const f of ['size', 'depth', 'necroticTissueType', 'necroticTissueAmount', 'granulationTissueType', 'granulationTissueAmount', 'edges']) if (await empty(f)) await pick(f, /^1 điểm:/);
  if (await empty('periwoundSkinViability')) await pick('periwoundSkinViability', 'Phù nề', 'checkbox');
  if (await empty('exudate')) await pick('exudate', 'Ít');
  if (await empty('infection')) await pick('infection', 'Không ghi nhận', 'checkbox');
  if (await empty('pain')) await pick('pain', '3');
  if (await empty('progress')) await pick('progress', /^(Chưa đủ thông tin|Cải thiện)$/);
  if (await empty('symptomSource')) await pick('symptomSource', 'Bác sĩ thăm khám');
  if (await empty('followUp')) await pick('followUp', 'Tiếp tục theo dõi');
  if (await empty('reviewDate')) await pick('reviewDate', /^Sau 7 ngày/);
  if (await empty('visibleToPatient')) await pick('visibleToPatient', 'Không');
}

const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a) / 2; };

(async () => {
  let s, d, t;
  // ================= V1. Tab Ảnh: vuốt ba ảnh, nguồn, lượt, nhãn; ảnh bìa không đổi =================
  s = await session();
  await s.login();
  const coverSrc = async () => s.p.evaluate(() => { const el = document.querySelector('[data-testid="the-vet-VT02"] [data-testid="anh-dai-dien-vet"] img'); return el ? el.getAttribute('src') : null; });
  await s.go('/patients/p-3', 2000);
  const cover0 = await coverSrc();
  await s.go('/wounds/w-4', 2200);
  await check('V1-01 tab mặc định là Ảnh, thứ tự Ảnh → Đánh giá → Phác đồ', (await s.has('tab-anh')) && /Ảnh \(3\).*Đánh giá \(2\).*Phác đồ/.test(await s.text('tab-ho-so-vet')), await s.text('tab-ho-so-vet'));
  await check('V1-02 đầu màn: "Gót chân trái", "Bệnh nhân BN003"', (await s.text('vi-tri-vet')) === 'Gót chân trái' && /^BN003 · VT\d\d$/.test(await s.text('dong-benh-nhan')), `${await s.text('vi-tri-vet')} | ${await s.text('dong-benh-nhan')}`);
  await check('V1-03 ảnh mặc định là ảnh bìa: bệnh nhân tự chụp 09/12/2026 08:00', (await s.text('nguon-anh-dang-xem')) === 'Bệnh nhân tự chụp · 09/12/2026 · 08:00', await s.text('nguon-anh-dang-xem'));
  await check('V1-04 không còn thẻ "Ảnh ngoài lần khám" và "Tất cả ảnh"', !(await s.body()).includes('Ảnh ngoài lần khám') && !(await s.body()).includes('Tất cả ảnh ('));
  // Vuốt: cuộn ngang khung ảnh lớn một trang mỗi lần.
  const swipe = async () => { await s.p.evaluate(() => { const sc = document.querySelector('[data-testid="vuot-anh"]'); if (sc) sc.scrollBy({ left: sc.clientWidth, behavior: 'instant' }); }); await s.p.waitForTimeout(900); };
  const seen = [];
  const sel = async () => s.p.evaluate(() => [...document.querySelectorAll('[data-testid^="thumb-IMG"]')].filter((e) => e.getAttribute('aria-checked') === 'true').map((e) => e.getAttribute('data-testid').slice(6)));
  seen.push({ src: await s.text('nguon-anh-dang-xem'), sel: await sel(), nhan: await s.text('nhan-anh-dang-xem') });
  await s.shot('V1-anh-1');
  await swipe(); seen.push({ src: await s.text('nguon-anh-dang-xem'), sel: await sel(), nhan: await s.text('nhan-anh-dang-xem') }); await s.shot('V1-anh-2');
  await swipe(); seen.push({ src: await s.text('nguon-anh-dang-xem'), sel: await sel(), nhan: await s.text('nhan-anh-dang-xem') }); await s.shot('V1-anh-3');
  await check('V1-05 vuốt ba ảnh: nguồn, giờ, mã lượt đúng theo ảnh', seen[1].src === 'Ảnh lần khám · 08/12/2026 · 15:00 · LK03' && seen[2].src === 'Ảnh lần khám · 08/12/2026 · 08:30 · LK02', seen.map((x) => x.src).join(' | '));
  await check('V1-06 viền xanh chỉ ở ảnh đang xem, đổi cùng ảnh', JSON.stringify(seen.map((x) => x.sel)) === JSON.stringify([['IMG9309'], ['IMG9303'], ['IMG9301']]), JSON.stringify(seen.map((x) => x.sel)));
  await check('V1-07 trạng thái nhãn theo ảnh (chưa gán vùng mô ở cả ba)', seen.every((x) => x.nhan.includes('Chưa gán vùng mô')), seen.map((x) => x.nhan.slice(0, 40)).join(' | '));
  await s.clickId('thumb-IMG9303', 900);
  await check('V1-08 chạm ảnh nhỏ đổi ảnh đang xem', (await s.text('nguon-anh-dang-xem')).includes('LK03') && JSON.stringify(await sel()) === '["IMG9303"]');
  await s.go('/patients/p-3', 2000);
  await check('V1-09 ảnh bìa ở danh sách vết không đổi sau khi vuốt', cover0 !== null && cover0 === (await coverSrc()), `${cover0?.slice(-30)}`);
  await s.go('/wounds/w-3', 2000);
  await check('V1-10 lượt lịch sử nhiều ảnh (VT01, LK01): ảnh vẫn tra cứu được, không tự xóa', (await s.has('thumb-IMG9310')) && (await s.has('thumb-IMG9311')) && (await s.store()).images.filter((i) => i.visitId === 'V-1' && i.woundId === 'w-3').length >= 2);

  // ================= V2. Ảnh bệnh nhân gửi: 2 mô hạt + 1 mô hoại tử, lưu, mở lại, sửa một vùng =================
  d = await s.store();
  const nVisits0 = (d.visits ?? []).length, nEv0 = d.evaluations.length;
  await s.go('/wounds/w-4?anh=IMG9309', 2200);
  await check('V2-01 ảnh chưa gán: nút "Gán nhãn"', !!(await s.btn(/^Gán nhãn$/).count()));
  await s.click(/^Gán nhãn$/, 2200);
  await check('V2-02 luồng gán nhãn bắt đầu ở Kiểm tra ảnh, nạp đúng ảnh', /anh=IMG9309/.test(s.p.url()) && (await s.step()) === 'Kiểm tra ảnh' && (await s.text('ngu-canh-chup')).includes('Bệnh nhân tự chụp'), `${await s.step()} | ${await s.text('ngu-canh-chup')}`);
  await check('V2-03 không có Chụp lại ở luồng ảnh đã có', !(await s.btn(/^Chụp lại$/).count()));
  const st = await s.marksToTissue();
  await check('V2-04 Gán vùng mô ngay sau Đường viền', st === 'Gán vùng mô', st);
  await s.addRegions();
  await s.shot('V2-gan-ba-vung');
  t = await s.text('trang-thai-vung-mo');
  await check('V2-05 ba vùng: 2 Mô hạt · 1 Mô hoại tử, vùng đang chọn có tên', t.includes('3 vùng: 2 Mô hạt · 1 Mô hoại tử') && (await s.text('ten-vung-dang-chon')) === 'Vùng 3 · Mô hoại tử', `${t} | ${await s.text('ten-vung-dang-chon')}`);
  await s.clickId('phong-to', 600);
  const z = await s.tid('khung-vung-mo').boundingBox();
  await s.shot('V2-phong-to');
  await check('V2-06 phóng to 2×: khung ảnh rộng gấp đôi, vùng vẽ theo khung', z && z.width > 600, `${z?.width}`);
  await s.clickId('phong-to', 300); await s.clickId('phong-to', 400);
  await s.clickId('hoan-tac-vung', 400);
  await check('V2-07 Hoàn tác bỏ thao tác vừa làm', (await s.text('trang-thai-vung-mo')).includes('2 vùng'), await s.text('trang-thai-vung-mo'));
  await s.clickId('vung-R2', 200); await s.clickId('vung-R2', 200);
  await s.clickId('loai-mo-granulation', 200);
  if ((await s.text('trang-thai-vung-mo')).includes('2 vùng')) { await s.click(/^Xong vùng này$/, 300); await s.addOne('necrotic', 'mô hoại tử'); }
  await check('V2-08 thêm lại vùng hoại tử', (await s.text('trang-thai-vung-mo')).includes('3 vùng: 2 Mô hạt · 1 Mô hoại tử'), await s.text('trang-thai-vung-mo'));
  const rv = await s.tissueToReview();
  await check('V2-09 sau Kiểm chứng đi thẳng Xem lại, không có Đánh giá', rv === 'Xem lại' && !(await s.has('tom-tat-danh-gia')), rv);
  await check('V2-10 Xem lại: dòng vùng mô và nguồn ảnh', (await s.text('dong-vung-mo')).includes('3 vùng') && (await s.text('nguon-anh-gan-nhan')).includes('Bệnh nhân tự chụp'), await s.text('dong-vung-mo'));
  await s.p.getByRole('checkbox', { name: /Xác nhận vùng mô/ }).locator('visible=true').last().click(); await s.p.waitForTimeout(300);
  await s.shot('V2-xem-lai');
  await s.click(/^Lưu nhãn$/, 2200);
  d = await s.store();
  let im = d.images.find((i) => i.id === 'IMG9309');
  await check('V2-11 lưu: 3 vùng, phiên bản 1, đã xác nhận, người gán là bác sĩ', im.tissue?.regions.length === 3 && im.tissue.version === 1 && im.tissue.confirmedVersion === 1 && im.tissue.updatedBy === 'u-bs1', JSON.stringify({ n: im.tissue?.regions.length, v: im.tissue?.version, c: im.tissue?.confirmedVersion, by: im.tissue?.updatedBy }));
  await check('V2-12 giữ nguồn bệnh nhân, mã, thời điểm chụp; không thêm lượt khám, phiếu', im.source === 'patient' && im.uploadedBy === 'u-bn3' && im.capturedAt === '2026-12-09T01:00:00.000Z' && !im.visitId && (d.visits ?? []).length === nVisits0 && d.evaluations.length === nEv0, `${im.source} ${im.capturedAt} ${(d.visits ?? []).length}/${nVisits0}`);
  await check('V2-13 lưu xong về đúng ảnh đó', /\/wounds\/w-4/.test(s.p.url()) && (await s.text('nguon-anh-dang-xem')).startsWith('Bệnh nhân tự chụp'), s.p.url());
  await check('V2-14 tab Ảnh: vùng mô đã xác nhận, tóm tắt, nút "Chỉnh sửa nhãn"', (await s.text('trang-thai-vung-mo-anh')).includes('Vùng mô đã xác nhận') && (await s.text('tom-tat-vung-mo')).includes('2 Mô hạt · 1 Mô hoại tử') && !!(await s.btn(/^Chỉnh sửa nhãn$/).count()));
  await s.shot('V2-tab-anh-sau-luu');
  const before = im.tissue.regions;
  // Mở lại, sửa một vùng (kéo một điểm của R2), kiểm hai vùng còn lại.
  await s.click(/^Chỉnh sửa nhãn$/, 2200);
  await s.marksToTissue();
  await check('V2-15 mở lại: ba vùng nạp đúng', (await s.text('trang-thai-vung-mo')).includes('3 vùng'), await s.text('trang-thai-vung-mo'));
  await s.clickId('vung-R2', 400);
  await s.tid('khung-vung-mo').scrollIntoViewIfNeeded(); await s.p.waitForTimeout(400);
  const h = s.p.getByLabel(/^Vùng 2 · .*, điểm 1/).locator('visible=true').last();
  const hb = await h.boundingBox();
  if (hb) { await s.p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await s.p.mouse.down(); await s.p.mouse.move(hb.x + hb.width / 2 + 25, hb.y + hb.height / 2 + 10, { steps: 6 }); await s.p.mouse.up(); await s.p.waitForTimeout(400); }
  await s.shot('V2-sua-mot-vung');
  await s.tissueToReview();
  await check('V2-16 sửa sau xác nhận: Xem lại yêu cầu xác nhận lại', (await s.body()).includes('Cần xác nhận lại'), (await s.text('xac-nhan-vung-mo')).slice(0, 120));
  await s.click(/^Lưu nhãn$/, 2200);
  d = await s.store();
  im = d.images.find((i) => i.id === 'IMG9309');
  const same = (id) => JSON.stringify(im.tissue.regions.find((r) => r.id === id)?.polygon) === JSON.stringify(before.find((r) => r.id === id)?.polygon);
  await check('V2-17 phiên bản 2 chưa xác nhận; R2 đổi, R1 và R3 giữ nguyên', im.tissue.version === 2 && im.tissue.confirmedVersion === 1 && !same('R2') && same('R1') && same('R3'), JSON.stringify({ v: im.tissue.version, c: im.tissue.confirmedVersion, r1: same('R1'), r2: same('R2'), r3: same('R3') }));
  await check('V2-18 vẫn nguồn bệnh nhân, không thêm lượt khám', im.source === 'patient' && (d.visits ?? []).length === nVisits0);
  await s.go('/wounds/w-4?anh=IMG9309', 2000);
  await check('V2-19 tab Ảnh báo vùng mô chưa xác nhận', (await s.text('trang-thai-vung-mo-anh')).includes('Vùng mô chưa xác nhận'), await s.text('trang-thai-vung-mo-anh'));
  // Xác nhận lại (mở, không đổi gì, tick xác nhận) cho bước xuất dữ liệu.
  await s.click(/^Chỉnh sửa nhãn$/, 2200);
  await s.marksToTissue(); await s.tissueToReview();
  await s.p.getByRole('checkbox', { name: /Xác nhận vùng mô/ }).locator('visible=true').last().click(); await s.p.waitForTimeout(300);
  await s.click(/^Lưu nhãn$/, 2200);
  d = await s.store();
  im = d.images.find((i) => i.id === 'IMG9309');
  await check('V2-20 xác nhận lại phiên bản 2', im.tissue.version === 2 && im.tissue.confirmedVersion === 2, JSON.stringify({ v: im.tissue.version, c: im.tissue.confirmedVersion }));

  // ================= V3. Xuất dữ liệu nghiên cứu, dựng lại lớp vùng =================
  // Nhãn chung của ảnh (loại ảnh, 5 tính chất, chất lượng) xác nhận ở màn ảnh (ImageLabelCard, có sẵn); ở đây đặt thẳng để ảnh đủ điều kiện xuất.
  await s.patch(`d.images = d.images.map((i) => i.id !== 'IMG9309' ? i : { ...i, label: { ...i.label, imageType: 'data_collection', traits: { granulation: { level: 'medium' }, necrosis: { level: 'low' }, exudate: { level: 'low' }, periwound: { level: 'none' }, infection: { level: 'none' } }, confidence: 'certain', quality: 'pass', confirmedAt: '2026-12-09T03:30:00.000Z', confirmedBy: 'u-bs1' } }); return d;`);
  await s.login('quantri', false);
  await s.go('/admin/dataset', 2200);
  const nShown = await s.text('so-anh-du-dieu-kien');
  const [dl] = await Promise.all([s.p.waitForEvent('download', { timeout: 20000 }).catch(() => null), s.click(/^Tải bộ dữ liệu/, 300)]);
  let zipOk = false, detail = '';
  if (dl) {
    const zp = path.join(OUT, 'xuat-du-lieu.zip');
    await dl.saveAs(zp);
    const zip = await JSZip.loadAsync(fs.readFileSync(zp));
    const labels = JSON.parse(await zip.file('labels.json').async('string'));
    const row = labels.find((l) => l.image_id === 'IMG9309');
    const png = await zip.file(`images/${row.filename}`).async('uint8array');
    const W = (png[16] << 24) + (png[17] << 16) + (png[18] << 8) + png[19], H = (png[20] << 24) + (png[21] << 16) + (png[22] << 8) + png[23];
    fs.writeFileSync(path.join(OUT, 'IMG9309-xuat.png'), png);
    fs.writeFileSync(path.join(OUT, 'IMG9309-labels.json'), JSON.stringify(row, null, 2));
    // Dựng lại lớp vùng ở kích thước ảnh gốc từ đa giác chuẩn hóa; so số điểm ảnh mỗi vùng với diện tích đa giác.
    const regs = row.tissue_regions ?? [];
    const counts = regs.map((r) => { let n = 0; const poly = r.polygon.map(([x, y]) => [x * W, y * H]); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inside([x + 0.5, y + 0.5], poly)) n++; return { id: r.region_id, code: r.tissue_code, px: n, expect: Math.round(area(r.polygon) * W * H) }; });
    const stored = (await (async () => d.images.find((i) => i.id === 'IMG9309').tissue.regions)());
    const sameGeom = regs.length === 3 && regs.every((r) => JSON.stringify(r.polygon) === JSON.stringify(stored.find((x) => x.id === r.region_id)?.polygon));
    zipOk = row.image_width === W && row.image_height === H && W > 0 && row.tissue_state === 'confirmed' && row.tissue_label_version === 2 && sameGeom
      && counts.every((c) => Math.abs(c.px - c.expect) <= Math.max(20, c.expect * 0.03)) && !!zip.file('tissue-codes.json');
    detail = `${W}x${H} ${JSON.stringify(counts)}`;
    fs.writeFileSync(path.join(OUT, 'dung-lai-lop-vung.json'), JSON.stringify({ width: W, height: H, regions: counts }, null, 2));
  }
  await check('V3-01 xuất ZIP: ảnh đúng kích thước gốc, mã mô và đa giác từng vùng, dựng lại lớp vùng khớp diện tích', zipOk, detail || `không tải được, ${nShown}`);
  // Tài khoản không có quyền xuất.
  await s.patch(`d.accounts = d.accounts.map((a) => a.username === 'quantri' ? { ...a, researchAccess: false } : a); return d;`);
  await s.go('/admin/dataset', 2000);
  t = await s.body();
  await check('V3-02 tài khoản không có quyền xuất: không tải được', t.includes('Tài khoản chưa có quyền xuất') && (await s.btn(/^Tải bộ dữ liệu/).isDisabled().catch(() => true)), t.slice(0, 80));
  await s.patch(`d.accounts = d.accounts.map((a) => a.username === 'quantri' ? { ...a, researchAccess: true } : a); return d;`);

  // ================= V4. Nhãn cũ chỉ có viền; nháp làm dở; bản nháp vùng mô không xuất =================
  await s.login();
  await s.patch(`d.images = d.images.map((i) => i.id === 'IMG9303' ? { ...i, label: { outline: [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]], outlineSource: 'manual', traits: { granulation: { level: 'medium' } }, updatedAt: '2026-12-08T08:20:00.000Z', updatedBy: 'u-bs1' }, tissue: undefined } : i); return d;`);
  await s.go('/wounds/w-4?anh=IMG9303', 2000);
  await check('V4-01 ảnh cũ chỉ có viền, tính chất: xem được, "Chưa gán vùng mô", không tự tạo vùng', (await s.text('trang-thai-vung-mo-anh')).includes('Chưa gán vùng mô') && !(await s.store()).images.find((i) => i.id === 'IMG9303').tissue);
  await s.click(/^Chỉnh sửa nhãn$/, 2200);
  await s.marksToTissue();
  await check('V4-02 mở luồng: viền cũ nạp sẵn, vùng mô trống', (await s.text('trang-thai-vung-mo')).includes('Chưa gán vùng mô'), await s.text('trang-thai-vung-mo'));
  await s.click(/^Thêm vùng mô hạt$/, 400); await s.click(/^Xong vùng này$/, 400);
  await s.click(/^Tiếp/, 900); // sang Chiều dài: nháp được giữ
  await s.go('/wounds/w-4', 1500); // gián đoạn: rời màn
  await s.go('/guided-capture?woundId=w-4&anh=IMG9303', 2200);
  await check('V4-03 mở lại sau gián đoạn: hỏi tiếp tục phần đang gán dở', await s.has('tiep-tuc-nhap'), await s.text('tiep-tuc-nhap'));
  await s.click(/^Tiếp tục$/, 900);
  await check('V4-04 tiếp tục đúng bước và giữ vùng vừa thêm', (await s.step()) === 'Chiều dài', await s.step());
  await s.click(/^Bước trước$/, 800);
  await check('V4-05 vùng mô của nháp còn nguyên', (await s.text('trang-thai-vung-mo')).includes('1 vùng'), await s.text('trang-thai-vung-mo'));
  await s.tissueToReview();
  await s.click(/^Lưu nhãn$/, 2200);
  d = await s.store();
  im = d.images.find((i) => i.id === 'IMG9303');
  await check('V4-06 lưu không xác nhận: vùng mô ở trạng thái nháp, nháp làm dở được xóa', im.tissue?.regions.length === 1 && im.tissue.confirmedVersion === undefined && !(d.labelDrafts ?? []).some((x) => x.imageId === 'IMG9303'));
  // Hủy chỉnh nhãn: trạng thái trước giữ nguyên.
  await s.go('/wounds/w-4?anh=IMG9303', 1800);
  await s.click(/^Chỉnh sửa nhãn$/, 2000);
  await s.marksToTissue();
  await s.clickId('them-vung-khac', 300); // 15/12/2026: mở lại ảnh có vùng ở trạng thái xem và chỉnh
  await s.click(/^Thêm vùng mô hạt$/, 400);
  await s.click(/^Hủy chỉnh nhãn$/, 1500);
  d = await s.store();
  await check('V4-07 Hủy chỉnh nhãn: nhãn đã lưu giữ nguyên', d.images.find((i) => i.id === 'IMG9303').tissue.regions.length === 1 && d.images.find((i) => i.id === 'IMG9303').tissue.version === 1);

  // ================= V5. Chụp mới (có Gán vùng mô), Chụp lại, hủy thay thế =================
  await s.go('/wounds/w-4', 2000);
  const n0 = (await s.store()).images.filter((i) => i.woundId === 'w-4').length;
  await check('V5-01 không có lượt mở: nút "Chụp ảnh lần khám mới", không còn dòng "Bắt đầu một lần khám mới"', (await s.text('nut-chup-anh')).trim().endsWith('Chụp ảnh lần khám mới') && !/Bắt đầu một lần khám mới/.test(await s.text('nut-chup-anh')), await s.text('nut-chup-anh'));
  await s.click(/^Chụp ảnh lần khám mới$/, 1800);
  const ok = await s.shoot();
  const st2 = ok ? await s.marksToTissue() : '';
  await check('V5-02 chụp mới: Gán vùng mô sau Đường viền', st2 === 'Gán vùng mô', st2);
  await s.clickId('loai-mo-granulation', 300); await s.click(/^Thêm vùng mô hạt$/, 400);
  await s.shot('V5-chup-moi-vung-mo');
  const rv2 = await s.tissueToReview(() => fillAll(s));
  await s.click(/^Lưu và đánh giá$/, 3000);
  d = await s.store();
  // 16/12/2026: chụp mới lưu một bộ 3 ảnh; chỉ ảnh đại diện có số đo, vùng mô. Đếm ảnh không phải ảnh hỗ trợ.
  const fresh = d.images.filter((i) => i.woundId === 'w-4' && !['IMG9301', 'IMG9303', 'IMG9309'].includes(i.id) && i.setRole !== 'supporting');
  await check('V5-03 lưu một ảnh mới có 1 vùng mô (chưa xác nhận), thời điểm chụp', rv2 === 'Xem lại' && fresh.length === 1 && fresh[0].tissue?.regions.length === 1 && !!fresh[0].capturedAt, `${rv2} ${fresh.length}`);
  await s.go('/wounds/w-4', 2000);
  await check('V5-04 ảnh mới làm ảnh bìa, nút đổi thành "Chụp lại · LK.."', (await s.text('nguon-anh-dang-xem')).startsWith('Ảnh lần khám') && /Chụp lại · LK0\d\s+LK0\d \(\d\d:\d\d\): thay ảnh IMG\d+/.test(await s.text('nut-chup-anh')), `${await s.text('nguon-anh-dang-xem')} | ${await s.text('nut-chup-anh')}`);
  await s.shot('V5-tab-anh-sau-chup');
  // Hủy thay thế.
  await s.click(/^Chụp lại · LK/, 1800);
  await check('V5-05 Chụp lại mang mã ảnh cần thay', /thay=IMG/.test(s.p.url()), s.p.url());
  await s.click(/^Hủy, quay lại VT02$/, 1500);
  d = await s.store();
  await check('V5-06 hủy thay thế: ảnh và nhãn cũ giữ nguyên', d.images.filter((i) => i.woundId === 'w-4' && i.setRole !== 'supporting').length === n0 + 1 && d.images.find((i) => i.id === fresh[0].id).status !== 'excluded' && d.images.find((i) => i.id === fresh[0].id).tissue?.regions.length === 1);
  // Chụp lại thật.
  await s.go('/wounds/w-4', 1800);
  await s.click(/^Chụp lại · LK/, 1800);
  if (await s.shoot()) { await s.marksToTissue(); await s.tissueToReview(() => fillAll(s)); }
  await check('V5-07 Xem lại báo thay ảnh cũ', await s.has('thay-anh-cu'), await s.text('thay-anh-cu'));
  await s.click(/^Lưu ảnh chụp lại và đánh giá$/, 3000);
  d = await s.store();
  const old = d.images.find((i) => i.id === fresh[0].id);
  const nw = d.images.find((i) => i.replaces === fresh[0].id);
  await check('V5-08 chụp lại: ảnh cũ Không sử dụng (không xóa), ảnh mới cùng lượt, không thừa kế vùng mô', old.status === 'excluded' && old.replacedBy === nw?.id && nw?.visitId === old.visitId && !nw?.tissue && d.images.filter((i) => i.woundId === 'w-4' && i.visitId === old.visitId && i.status !== 'excluded' && i.setRole !== 'supporting').length === 1, `${old.status} ${nw?.id}`);

  // ================= V6. Tab Đánh giá, Phác đồ =================
  await s.login();
  await s.go('/wounds/w-4?the=danh-gia', 2000);
  const r1 = await s.text('dong-danh-gia-e-lk-1'), r2 = await s.text('dong-danh-gia-e-lk-2');
  await s.shot('V6-tab-danh-gia');
  await check('V6-01 phiếu 15:00: LK03, revPWAT 12/32, đã hoàn tất, nhãn Cải thiện, Dịch tiết ít', r2.includes('08/12/2026 · 15:00 · LK03') && r2.includes('12/32') && r2.includes('Đã hoàn tất') && r2.includes('Cải thiện') && r2.includes('Dịch tiết ít'), r2);
  await check('V6-02 phiếu 08:30: LK02, 15/32, tối đa 2 nhãn + "+1"', r1.includes('08/12/2026 · 08:30 · LK02') && r1.includes('15/32') && r1.includes('Dịch tiết vừa') && r1.includes('Đỏ') && r1.includes('+1') && !r1.includes('Sưng'), r1);
  const order = await s.p.evaluate(() => [...document.querySelectorAll('[data-testid^="dong-danh-gia-"]')].map((e) => e.getAttribute('data-testid')));
  await check('V6-03 mới nhất trước; biểu đồ theo lượt có mốc chưa đo', order[0] === 'dong-danh-gia-e-lk-2' && (await s.has('bieu-do-dien-tich')) && (await s.has('moc-chua-do-LK03')), JSON.stringify(order));
  await s.clickId('dong-danh-gia-e-lk-1', 1500);
  await check('V6-04 chạm dòng mở phiếu', /\/evaluations\/e-lk-1/.test(s.p.url()), s.p.url());
  await s.go('/wounds/w-4?the=phac-do', 2000);
  await s.shot('V6-tab-phac-do');
  await check('V6-05 tab Phác đồ: phác đồ đang áp dụng và lịch buổi điều trị', (await s.has('the-phac-do-VT02')) && (await s.has('the-phac-do-buoi')));
  await s.click(/^Thêm phác đồ mới$/, 2000);
  t = await s.body();
  await check('V6-06 "Thêm phác đồ mới" chọn sẵn BN003 và VT02', /\/plan\/p-3/.test(s.p.url()) && /woundId=w-4/.test(s.p.url()) && t.includes('BN003') && t.includes('VT02'), s.p.url());
  await s.go('/wounds/w-4?the=phac-do', 1500);
  await check('V6-07 liên kết sâu ?the=phac-do mở đúng tab, quay lại giữ tab', await s.has('tab-phac-do'));

  await s.b.close();
  const pass = results.filter((r) => r.ok).length;
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify({ pass, total: results.length, results }, null, 2));
  console.log(`\nKết quả: ${pass}/${results.length}`);
  process.exit(pass === results.length ? 0 : 1);
})().catch(async (e) => { console.error(e); try { await cur?.p.screenshot({ path: path.join(OUT, 'loi-ngoai-le.png') }); } catch { /* */ } process.exit(2); });
