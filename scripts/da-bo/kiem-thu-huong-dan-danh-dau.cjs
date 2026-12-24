// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 14/12/2026: kiểm thử web cho hướng dẫn từng thao tác khi đánh dấu ảnh (câu nhắc ngay dưới ảnh từ bản nền tối, chỉ dẫn tại chỗ, ba trạng thái Gán vùng mô),
// 390 x 844, Playwright Chromium, camera giả (y4m), qua giao diện ứng dụng đang chạy.
// Dữ liệu: scripts/du-lieu-vung-mo.cjs (BN003 · VT02, ảnh bệnh nhân tự chụp IMG9309) cho đường vào "mở ảnh đã có";
// scripts/du-lieu-ho-so-vet.cjs (BN003 · VT01, lượt LK02) cho đường vào "chụp ảnh mới".
// H1 câu nhắc các bước chọn vết, hướng đầu, đường viền, chỉnh viền, đầu mút; H2 kiểm thử trọng tâm vùng mô (Mô hạt → Xong → Thêm vùng khác → Giả mạc),
// lưu, mở lại; H3 hoàn tác; H4 bỏ qua; H5 ảnh đã xác nhận: mở lại không đổi thì giữ xác nhận, sửa thì cần xác nhận lại; H6 hủy chỉnh sửa;
// H7 Kiểm chứng: dấu đã đặt, chạm để quay về đúng bước.
// node scripts/da-bo/kiem-thu-huong-dan-danh-dau.cjs <baseURL> <thư mục kết quả> <thư mục media: wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const { quaHieuChuan, quaBoAnh } = require('../lib-hieu-chuan.cjs');
const seedVm = require('../du-lieu-vung-mo.cjs');
const seedHsv = require('../du-lieu-ho-so-vet.cjs');
const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || './kiem-thu-huong-dan';
const MEDIA = process.argv[4] || '/tmp/media';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
let cur = null;
const check = async (id, ok, detail = '') => {
  results.push({ id, ok: !!ok, detail });
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${id}${detail ? ` · ${detail}` : ''}`);
  if (!ok && cur) await cur.p.screenshot({ path: path.join(OUT, `loi-${id}.png`) }).catch(() => {});
};

async function session(seed) {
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
  const tap = async (id, fx, fy) => { const box = await tid(id).boundingBox(); await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await p.waitForTimeout(400); };
  const drag = async (locator, dx, dy) => {
    await locator.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(250);
    const box = await locator.boundingBox(); if (!box) return false;
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await p.mouse.move(x + dx, y + dy, { steps: 4 }); await p.mouse.up();
    await p.waitForTimeout(400); return true;
  };
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d) ?? d)); }, [KEY, src]);
  await go('/', 800); await p.evaluate(() => localStorage.clear()); await go('/', 1000);
  await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi'); await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
  const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
  const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  await patch(seed);
  const step = async () => text('ten-buoc');
  // Câu nhắc có biểu tượng (ký tự phông biểu tượng) đứng trước chữ: bỏ phần không phải chữ ở đầu.
  const clean = (x) => x.replace(/^[^\p{L}]+/u, '');
  const prompt = async () => clean(await text('cau-nhac'));
  const tissuePrompt = async () => clean(await text('cau-nhac-vung-mo'));
  const s = { b, p, vis, go, tid, has, text, body, btn, click, clickId, tap, drag, store, patch, step, prompt, tissuePrompt };
  cur = s;
  return s;
}

/** Mở ảnh đã có để gán nhãn, đi tới bước Gán vùng mô (chọn vết, bỏ qua hướng đầu, viền). */
async function openToTissue(s, url = '/guided-capture?woundId=w-4&anh=IMG9309') {
  await s.go(url, 2200);
  if (await s.has('tiep-tuc-nhap')) await s.click(/^Bắt đầu lại$/, 600);
  if (await s.has('khung-within')) await s.clickId('khung-within', 400);
  await s.click(/^Dùng ảnh này$/, 900);
  await quaHieuChuan(s.p);
  for (let i = 0; i < 6 && (await s.step()) !== 'Gán vùng mô'; i++) {
    const st = await s.step();
    if (st === 'Chọn điểm trên vết') { await s.tap('anh-chon-vet', 0.5, 0.5); await s.click(/^Xác nhận điểm$/, 800); }
    else if (st === 'Xác định hướng đầu') { if (!(await s.click(/^Xác nhận hướng đầu$/, 800)) || (await s.step()) === st) await s.click(/^Bỏ qua hướng đầu$/, 800); }
    else if (st === 'Đường viền') { if (!(await s.click(/^Xác nhận đường viền$/, 900))) { if (!(await s.click(/^Tiếp tục, chưa có đường viền$/, 900))) await s.click(/^(Tiếp|Xong, về Xem lại)$/, 900); } }
    else break;
  }
  return s.step();
}
/** Từ Gán vùng mô (đã khoanh xong) tới Xem lại. */
async function tissueToReview(s) {
  if ((await s.step()) === 'Gán vùng mô') { if (!(await s.click(/^Tiếp tục$/, 900))) await s.clickId('tiep-vung-mo', 900); }
  for (let i = 0; i < 5 && (await s.step()) !== 'Xem lại'; i++) {
    const st = await s.step();
    if (st === 'Chiều dài') { if (!(await s.click(/^Bỏ qua đường dài$/, 800))) await s.click(/^Tiếp$/, 800); }
    else if (st === 'Chiều rộng') { if (!(await s.click(/^Bỏ qua đường rộng$/, 800))) await s.click(/^Tiếp$/, 800); }
    else if (st === 'Kiểm chứng') await s.click(/^Tiếp$/, 900);
    else break;
  }
  return s.step();
}
const img = (d, id) => d.images.find((i) => i.id === id);

(async () => {
  let s, d, t;
  // ================= H1. Câu nhắc và chỉ dẫn tại chỗ, đường vào chụp ảnh mới =================
  s = await session(seedHsv('2026-12-10'));
  await s.go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2000);
  await s.click(/^Mở camera$/, 1500);
  for (let k = 0; k < 30 && !(await s.vis(s.p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()); k++) await s.p.waitForTimeout(500);
  await s.click(/^Chụp ảnh$/, 3500); await quaBoAnh(s.p);
  await s.clickId('khung-within', 400); await s.click(/^Dùng ảnh này$/, 900);
  await quaHieuChuan(s.p);
  // 14/12/2026 (nền tối buồng chụp): câu nhắc đặt ngay DƯỚI ảnh.
  const promptBelow = async (imgId) => { const a = await s.tid('cau-nhac').boundingBox(); const b = await s.tid(imgId).boundingBox(); return a && b && a.y >= b.y + b.height - 1 && a.y - (b.y + b.height) < 24; };
  await check('H1-01 Chọn vết: "Chạm vào vết thương cần đánh dấu" ngay dưới ảnh', (await s.prompt()) === 'Chạm vào vết thương cần đánh dấu' && await promptBelow('anh-chon-vet'), await s.prompt());
  const y0 = (await s.tid('anh-chon-vet').boundingBox()).y;
  await s.tap('anh-chon-vet', 0.47, 0.52);
  await check('H1-02 sau khi chạm: "Đã chọn vết. Chạm vị trí khác để chỉnh", dấu và vòng sáng tại điểm chạm, ảnh không dời',
    (await s.prompt()) === 'Đã chọn vết. Chạm vị trí khác để chỉnh' && (await s.has('dau-chon-vet')) && (await s.has('vong-sang-chon-vet')) && (await s.has('cau-nhac-done')) && Math.abs((await s.tid('anh-chon-vet').boundingBox()).y - y0) < 1, await s.prompt());
  await s.click(/^Xác nhận điểm$/, 800);
  await check('H1-03 Hướng đầu: "Chỉ hướng về phía đầu bệnh nhân", còn nút xác nhận và bỏ qua', (await s.prompt()) === 'Chỉ hướng về phía đầu bệnh nhân' && (await s.btn(/^Xác nhận hướng đầu$/).count()) > 0 && (await s.btn(/^Bỏ qua hướng đầu$/).count()) > 0, await s.prompt());
  await s.tap('anh-huong-dau', 0.9, 0.52);
  t = await s.text('goc-huong-dau');
  await check('H1-04 chạm bên phải vết: mũi tên từ vết, khoảng 90°', (await s.prompt()).startsWith('Đã chọn hướng đầu') && /: (8\d|9\d)° /.test(t), t);
  await s.click(/^Xác nhận hướng đầu$/, 800);
  t = await s.prompt();
  await check('H1-05 Đường viền có gợi ý phù hợp: "Kiểm tra đường viền quanh vết" + Xác nhận đường viền, Khoanh lại', t === 'Kiểm tra đường viền quanh vết' && (await s.btn(/^Xác nhận đường viền$/).count()) > 0 && (await s.btn(/^Khoanh lại$/).count()) > 0, t);
  await s.click(/^Khoanh lại$/, 800);
  await check('H1-06 Khoanh lại: "Kéo các điểm sát mép vết thương", có minh họa kéo dưới ảnh', (await s.prompt()) === 'Kéo các điểm sát mép vết thương' && (await s.has('minh-hoa-drag')), await s.prompt());
  await s.drag(s.vis(s.p.locator('[aria-label^="Điểm viền 1"]')).first(), 15, 0);
  await check('H1-07 sau lần kéo đầu tiên: mũi tên minh họa ẩn, điểm đang kéo được chọn', !(await s.has('minh-hoa-drag')) && (await s.p.locator('[aria-label="Điểm viền 1, đang chọn"]').count()) === 1);
  for (let k = 0; k < 14; k++) {
    if ((await s.vis(s.p.locator('[aria-label^="Điểm viền"]')).count()) <= 3) break;
    await s.vis(s.p.locator('[aria-label^="Điểm viền"]')).last().click(); await s.p.waitForTimeout(150);
    await s.click(/^Xóa điểm đang chọn$/, 200);
  }
  await s.vis(s.p.locator('[aria-label^="Điểm viền"]')).last().click(); await s.p.waitForTimeout(150);
  await s.click(/^Xóa điểm đang chọn$/, 300);
  await check('H1-08 còn ba điểm, thử xóa: "Đường bao cần ít nhất 3 điểm", vẫn 3 điểm', (await s.text('it-nhat-3-diem')) === 'Đường bao cần ít nhất 3 điểm' && (await s.vis(s.p.locator('[aria-label^="Điểm viền"]')).count()) === 3);
  for (let k = 0; k < 16 && (await s.btn(/^Hoàn tác$/).isEnabled().catch(() => false)); k++) await s.click(/^Hoàn tác$/, 120);
  await check('H1-09 Hoàn tác trả về đường viền gợi ý ban đầu (đủ điểm)', (await s.vis(s.p.locator('[aria-label^="Điểm viền"]')).count()) > 3);
  await s.click(/^Hủy$/, 600);
  await s.click(/^Xác nhận đường viền$/, 900);
  // Gán vùng mô: bỏ qua ở đường vào chụp mới (H4 kiểm bỏ qua kỹ hơn).
  await check('H1-10 Gán vùng mô: "Chọn loại mô và khoanh vùng", nút chính "Thêm vùng mô hạt"', (await s.tissuePrompt()) === 'Chọn loại mô và khoanh vùng' && (await s.btn(/^Thêm vùng mô hạt$/).count()) > 0, await s.tissuePrompt());
  await s.clickId('tiep-vung-mo', 900);
  await check('H1-11 Chiều dài: "Chạm vào hai đầu chiều dài của vết thương"', (await s.step()) === 'Chiều dài' && (await s.prompt()) === 'Chạm vào hai đầu chiều dài của vết thương', `${await s.step()} | ${await s.prompt()}`);
  await s.tap('anh-duong-dai', 0.33, 0.52);
  await check('H1-12 sau đầu thứ nhất: "Chạm đầu còn lại", đầu mút 1 nổi', (await s.prompt()) === 'Chạm đầu còn lại' && (await s.p.locator('[data-testid="dau-mut-length-1"][aria-label$="đang chỉnh"]').count()) === 1, await s.prompt());
  await s.tap('anh-duong-dai', 0.62, 0.52);
  await check('H1-13 đủ hai đầu: "Kéo đầu mút để chỉnh", chỉ đầu mút 2 nổi, có mũi tên minh họa',
    (await s.prompt()) === 'Kéo đầu mút để chỉnh' && (await s.p.locator('[data-testid="dau-mut-length-2"][aria-label$="đang chỉnh"]').count()) === 1 && (await s.p.locator('[data-testid="dau-mut-length-1"][aria-label$="đang chỉnh"]').count()) === 0 && (await s.has('goi-y-keo')), await s.prompt());
  await s.drag(s.tid('dau-mut-length-1'), -10, 0);
  await check('H1-14 kéo đầu mút 1: đầu mút 1 nổi, mũi tên minh họa ẩn', (await s.p.locator('[data-testid="dau-mut-length-1"][aria-label$="đang chỉnh"]').count()) === 1 && !(await s.has('goi-y-keo')));
  await s.click(/^Xác nhận đường dài$/, 800);
  await check('H1-15 Chiều rộng không hiện tay nắm của đường dài', (await s.step()) === 'Chiều rộng' && !(await s.has('dau-mut-length-1')) && (await s.prompt()) === 'Chạm vào hai đầu chiều rộng của vết thương');
  await s.click(/^Bỏ qua đường rộng$/, 800);
  // ================= H7. Kiểm chứng: dấu đã đặt, chạm để quay về đúng bước =================
  await check('H7-01 Kiểm chứng liệt kê dấu đã đặt', (await s.step()) === 'Kiểm chứng' && (await s.has('dau-da-dat')) && /Chọn điểm trên vết.*Xác định hướng đầu.*Đường viền.*Gán vùng mô.*Chiều dài.*Chiều rộng/.test(await s.text('dau-da-dat')), await s.text('dau-da-dat'));
  await s.clickId('dau-head', 800);
  await check('H7-02 chạm "Xác định hướng đầu" về đúng bước, nút "Xong, về Xem lại" hoặc xác nhận', (await s.step()) === 'Xác định hướng đầu', await s.step());
  await s.click(/^Xác nhận hướng đầu$/, 900);
  await check('H7-03 xác nhận lại hướng đầu từ Xem lại thì về Xem lại', (await s.step()) === 'Xem lại', await s.step());
  await s.clickId('dong-vung-mo', 800);
  await check('H7-04 Xem lại: chạm cả dòng Vùng mô về bước Gán vùng mô', (await s.step()) === 'Gán vùng mô', await s.step());
  await s.b.close();

  // ================= H2. Kiểm thử trọng tâm: Mô hạt → Xong vùng này → Thêm vùng khác → Giả mạc; lưu, mở lại =================
  s = await session(seedVm());
  const im0 = img(await s.store(), 'IMG9309');
  t = await openToTissue(s);
  await check('H2-01 đường vào ảnh bệnh nhân gửi tới Gán vùng mô', t === 'Gán vùng mô', t);
  const imgY = async () => (await s.tid('khung-vung-mo').boundingBox()).y;
  const yPick = await imgY();
  await s.clickId('loai-mo-granulation', 300);
  await check('H2-02 chọn Mô hạt: nút chính "Thêm vùng mô hạt"', (await s.btn(/^Thêm vùng mô hạt$/).count()) > 0);
  await s.click(/^Thêm vùng mô hạt$/, 500);
  await check('H2-03 sau khi thêm: "Kéo các điểm sát bờ mô", tên "Vùng 1 · Mô hạt" trên ảnh (không lặp dòng bên dưới), nút chính "Xong vùng này", có công cụ',
    (await s.tissuePrompt()) === 'Kéo các điểm sát bờ mô' && !(await s.has('vung-dang-sua')) && (await s.text('ten-vung-dang-chon')) === 'Vùng 1 · Mô hạt'
    && (await s.btn(/^Xong vùng này$/).count()) > 0 && (await s.has('them-diem-vung')) && (await s.has('xoa-diem-vung')) && (await s.has('xoa-vung')) && (await s.has('phong-to')) && (await s.has('hoan-tac-vung')),
    `${await s.tissuePrompt()} | ${await s.text('ten-vung-dang-chon')}`);
  await check('H2-04 ảnh giữ vị trí khi đổi trạng thái', Math.abs((await imgY()) - yPick) < 1);
  await s.drag(s.vis(s.p.locator('[aria-label^="Vùng 1 · Mô hạt, điểm 1"]')).first(), 12, 6);
  await s.click(/^Xong vùng này$/, 500);
  await check('H2-05 Xong vùng này: "Đã ghi nhận vùng 1", thu điểm kéo, có "Thêm vùng" và "Tiếp tục"',
    (await s.tissuePrompt()) === 'Đã ghi nhận vùng 1' && (await s.has('cau-nhac-vung-mo-done')) && (await s.vis(s.p.locator('[aria-label^="Vùng 1 · Mô hạt, điểm"]')).count()) === 0
    && (await s.text('them-vung-khac')).endsWith('Thêm vùng mô') && (await s.btn(/^Tiếp tục$/).count()) > 0 && (await s.has('da-khoanh-R1')), await s.tissuePrompt());
  await s.clickId('them-vung-khac', 400);
  await check('H2-06 Thêm vùng: thoát sửa, "Chọn loại mô và khoanh vùng", không vùng nào đang sửa', (await s.tissuePrompt()) === 'Chọn loại mô và khoanh vùng' && !(await s.has('ten-vung-dang-chon')) && !(await s.has('vung-dang-sua')));
  await s.clickId('loai-mo-slough', 300);
  t = await s.text('vung-R1');
  await check('H2-07 chọn Giả mạc: vùng 1 vẫn là Mô hạt, nút "Thêm vùng giả mạc"', t.startsWith('Vùng 1 · Mô hạt') && (await s.btn(/^Thêm vùng giả mạc$/).count()) > 0, t);
  await s.click(/^Thêm vùng giả mạc$/, 500);
  await s.drag(s.vis(s.p.locator('[aria-label^="Vùng 2 · Giả mạc, điểm 3"]')).first(), -8, 10);
  await s.click(/^Xong vùng này$/, 500);
  await check('H2-08 vùng 2 Giả mạc khoanh xong; danh sách: Vùng 1 · Mô hạt, Vùng 2 · Giả mạc', (await s.tissuePrompt()) === 'Đã ghi nhận vùng 2' && (await s.text('vung-R1')).startsWith('Vùng 1 · Mô hạt') && (await s.text('vung-R2')).startsWith('Vùng 2 · Giả mạc'));
  await check('H2-09 dòng trạng thái ngắn ghi rõ xác nhận ở Xem lại, chú giải màu theo loại mô có trên ảnh', (await s.text('trang-thai-vung-mo')) === '2 vùng: 1 Mô hạt · 1 Giả mạc · xác nhận ở Xem lại' && (await s.has('chu-giai-granulation')) && (await s.has('chu-giai-slough')) && !(await s.has('chu-giai-necrotic')), await s.text('trang-thai-vung-mo'));
  t = await tissueToReview(s);
  await check('H2-10 Xem lại: dòng Vùng mô "2 vùng · 1 Mô hạt · 1 Giả mạc", ô xác nhận cho tập huấn luyện chưa tick', t === 'Xem lại' && (await s.text('dong-vung-mo')).includes('2 vùng · 1 Mô hạt · 1 Giả mạc') && (await s.p.getByRole('checkbox', { name: 'Xác nhận vùng mô cho tập huấn luyện' }).getAttribute('aria-checked')) === 'false', await s.text('dong-vung-mo'));
  await s.click(/^Lưu nhãn$/, 1500);
  d = await s.store();
  const im1 = img(d, 'IMG9309');
  const rs = im1.tissue?.regions ?? [];
  await check('H2-11 lưu riêng hai đường bao: R1 granulation, R2 slough, đa giác khác nhau', rs.length === 2 && rs[0].tissue === 'granulation' && rs[1].tissue === 'slough' && JSON.stringify(rs[0].polygon) !== JSON.stringify(rs[1].polygon), JSON.stringify(rs.map((r) => r.tissue)));
  await check('H2-12 trạng thái nháp (chưa xác nhận), phiên bản 1', im1.tissue.version === 1 && !im1.tissue.confirmedVersion, `v${im1.tissue.version}`);
  await check('H2-13 giữ ảnh nguồn, thời điểm chụp, liên kết lượt khám', im1.uri === im0.uri && im1.capturedAt === im0.capturedAt && im1.visitId === im0.visitId && im1.source === im0.source && im1.woundId === im0.woundId);
  t = await openToTissue(s);
  // Vị trí nhãn vùng đang sửa so với trọng tâm đa giác đã lưu (theo tỉ lệ khung ảnh): mở lại đúng vị trí.
  const tagPos = async (id) => {
    await s.clickId(`vung-${id}`, 400);
    await s.tid('khung-vung-mo').scrollIntoViewIfNeeded(); await s.p.waitForTimeout(300);
    const f = await s.tid('khung-vung-mo').boundingBox(); const bx = await s.tid('ten-vung-dang-chon').boundingBox(); const name = await s.text('ten-vung-dang-chon');
    const poly = rs.find((r) => r.id === id).polygon; const cx = poly.reduce((a, q) => a + q[0], 0) / poly.length;
    const handles = await s.vis(s.p.locator(`[aria-label^="${name}, điểm"]`)).count();
    await s.click(/^Xong vùng này$/, 300); await s.clickId('them-vung-khac', 300);
    return { name, dx: Math.abs(bx.x + bx.width / 2 - (f.x + cx * f.width)), handles, n: poly.length };
  };
  await check('H2-14 mở lại: hai vùng đã khoanh, trạng thái xem và chỉnh "Chạm vào vùng để chỉnh sửa" (không tự sang tạo vùng mới), có Thêm vùng, Vùng 1 · Mô hạt, Vùng 2 · Giả mạc', t === 'Gán vùng mô' && (await s.tissuePrompt()) === 'Chạm vào vùng để chỉnh sửa' && !(await s.has('loai-mo-granulation')) && (await s.has('them-vung-khac')) && (await s.has('da-khoanh-R1')) && (await s.has('da-khoanh-R2')) && (await s.text('vung-R1')).startsWith('Vùng 1 · Mô hạt') && (await s.text('vung-R2')).startsWith('Vùng 2 · Giả mạc'));
  const r1 = await tagPos('R1');
  const r2 = await tagPos('R2');
  await check('H2-15 chạm vùng cũ để sửa lại: nhãn và điểm kéo đúng vùng, đúng chỗ đa giác đã lưu', r1.name === 'Vùng 1 · Mô hạt' && r2.name === 'Vùng 2 · Giả mạc' && r1.dx < 70 && r2.dx < 70 && r1.handles === r1.n && r2.handles === r2.n, JSON.stringify([r1, r2]));
  // Mở lại, không đổi: lưu không tăng phiên bản.
  t = await tissueToReview(s);
  await s.click(/^Lưu nhãn$/, 1500);
  d = await s.store();
  await check('H2-16 mở lại rồi lưu không đổi: phiên bản giữ 1, đa giác giữ nguyên', img(d, 'IMG9309').tissue.version === 1 && JSON.stringify(img(d, 'IMG9309').tissue.regions) === JSON.stringify(rs), `v${img(d, 'IMG9309').tissue.version}`);

  // ================= H3. Hoàn tác =================
  t = await openToTissue(s);
  await s.clickId('vung-R1', 400);
  const before = JSON.stringify(rs[0].polygon);
  await s.drag(s.vis(s.p.locator('[aria-label^="Vùng 1 · Mô hạt, điểm 2"]')).first(), 20, 0);
  const undoOn = await s.tid('hoan-tac-vung').isEnabled();
  await s.clickId('hoan-tac-vung', 300);
  await check('H3-01 kéo rồi Hoàn tác: vẫn đang sửa vùng 1', (await s.tissuePrompt()) === 'Kéo các điểm sát bờ mô' && (await s.text('ten-vung-dang-chon')) === 'Vùng 1 · Mô hạt');
  await s.click(/^Xong vùng này$/, 300); await s.clickId('them-vung-khac', 300);
  await s.clickId('loai-mo-necrotic', 200); await s.click(/^Thêm vùng mô hoại tử$/, 400);
  await s.clickId('hoan-tac-vung', 400);
  await check('H3-02 thêm vùng rồi Hoàn tác: bỏ vùng mới, về "Chạm vào vùng để chỉnh sửa", còn 2 vùng', (await s.tissuePrompt()) === 'Chạm vào vùng để chỉnh sửa' && !(await s.has('vung-R3')) && (await s.has('vung-R2')));
  t = await tissueToReview(s);
  await s.click(/^Lưu nhãn$/, 1500);
  d = await s.store();
  await check('H3-03 sau hoàn tác, lưu không đổi phiên bản (dữ liệu không đổi)', img(d, 'IMG9309').tissue.version === 1 && JSON.stringify(img(d, 'IMG9309').tissue.regions[0].polygon) === before, `v${img(d, 'IMG9309').tissue.version}`);

  // ================= H5. Ảnh đã xác nhận =================
  t = await openToTissue(s);
  t = await tissueToReview(s);
  await s.p.getByRole('checkbox', { name: 'Xác nhận vùng mô cho tập huấn luyện' }).click(); await s.p.waitForTimeout(300);
  await s.click(/^Lưu nhãn$/, 1500);
  d = await s.store();
  await check('H5-01 xác nhận ở Xem lại: confirmedVersion = version = 1', img(d, 'IMG9309').tissue.confirmedVersion === 1 && img(d, 'IMG9309').tissue.version === 1);
  t = await openToTissue(s);
  await check('H5-02 mở lại ảnh đã xác nhận: "Đã xác nhận cho huấn luyện" ở bước vùng mô', /đã xác nhận cho huấn luyện/i.test(await s.text('trang-thai-vung-mo')), await s.text('trang-thai-vung-mo'));
  await s.clickId('vung-R1', 300); await s.click(/^Xong vùng này$/, 300);
  t = await tissueToReview(s);
  await check('H5-03 mở vùng rồi Xong mà không kéo: Xem lại vẫn "đã xác nhận", không đòi xác nhận lại', (await s.has('vung-mo-da-xac-nhan')) && !(await s.has('vung-mo-can-xac-nhan-lai')) && (await s.text('dong-vung-mo')).includes('đã xác nhận'), await s.text('dong-vung-mo'));
  await s.clickId('dong-vung-mo', 800);
  await s.clickId('vung-R2', 300);
  await s.drag(s.vis(s.p.locator('[aria-label^="Vùng 2 · Giả mạc, điểm 1"]')).first(), 10, 10);
  await s.click(/^Xong vùng này$/, 300);
  await check('H5-04 sửa vùng sau xác nhận: bước vùng mô báo xác nhận lại', (await s.text('trang-thai-vung-mo')).includes('xác nhận lại'), await s.text('trang-thai-vung-mo'));
  await s.click(/^(Tiếp tục|Xong, về Xem lại)$/, 900);
  t = await tissueToReview(s);
  await check('H5-05 Xem lại: "cần xác nhận lại", thông báo phiên bản đã xác nhận trước', (await s.has('vung-mo-can-xac-nhan-lai')) && (await s.text('dong-vung-mo')).includes('cần xác nhận lại'), await s.text('dong-vung-mo'));
  await s.click(/^Lưu nhãn$/, 1500);
  d = await s.store();
  await check('H5-06 lưu không xác nhận: version 2, confirmedVersion giữ 1 (không vào tập huấn luyện)', img(d, 'IMG9309').tissue.version === 2 && img(d, 'IMG9309').tissue.confirmedVersion === 1, `v${img(d, 'IMG9309').tissue.version} c${img(d, 'IMG9309').tissue.confirmedVersion}`);

  // ================= H6. Hủy chỉnh sửa =================
  const snap = JSON.stringify(img(d, 'IMG9309'));
  t = await openToTissue(s);
  await s.clickId('them-vung-khac', 300); await s.clickId('loai-mo-epithelial', 200); await s.click(/^Thêm vùng biểu mô mới$/, 400); await s.click(/^Xong vùng này$/, 300);
  await s.click(/^Hủy chỉnh nhãn$/, 1200);
  d = await s.store();
  await check('H6-01 Hủy chỉnh nhãn: nhãn đã lưu giữ nguyên', JSON.stringify(img(d, 'IMG9309')) === snap);
  await s.b.close();

  // ================= H4. Bỏ qua vùng mô; vết quá lớn chỉ hiện thao tác khả dụng =================
  s = await session(seedVm());
  await s.go('/guided-capture?woundId=w-4&anh=IMG9309', 2200);
  if (await s.has('khung-beyond')) await s.clickId('khung-beyond', 400);
  await s.click(/^Lưu ảnh$/, 900);
  await check('H4-01 vết quá lớn: Chọn vết "Chạm vào phần vết thương nhìn thấy", có Bỏ qua chọn vết', (await s.prompt()) === 'Chạm vào phần vết thương nhìn thấy' && (await s.btn(/^Bỏ qua chọn vết$/).count()) > 0, await s.prompt());
  await s.click(/^Bỏ qua chọn vết$/, 800);
  await s.click(/^Bỏ qua hướng đầu$/, 800);
  await check('H4-02 vết quá lớn: không có bước Đường viền, Gán vùng mô, Chiều dài', (await s.step()) === 'Kiểm chứng' && !(await s.body()).includes('Gán vùng mô'), await s.step());
  await s.b.close();
  s = await session(seedVm());
  t = await openToTissue(s);
  await s.clickId('tiep-vung-mo', 900);
  await check('H4-03 "Tiếp, chưa gán vùng mô" sang Chiều dài, Xem lại ghi "Chưa gán vùng mô"', (await s.step()) === 'Chiều dài' && (await tissueToReview(s)) === 'Xem lại' && (await s.text('dong-vung-mo')).includes('Chưa gán vùng mô'), await s.text('dong-vung-mo'));
  await s.b.close();

  const ok = results.filter((r) => r.ok).length;
  console.log(`\nTỔNG: ${ok}/${results.length} đạt`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  process.exit(ok === results.length ? 0 : 1);
})().catch(async (e) => { console.error(e); if (cur) await cur.p.screenshot({ path: path.join(OUT, 'loi-ngoai-le.png') }).catch(() => {}); process.exit(2); });
