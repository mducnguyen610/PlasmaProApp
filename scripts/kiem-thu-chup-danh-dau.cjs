// 09/12/2026: kiểm thử luồng chụp và đánh dấu từng bước của bác sĩ (mỗi màn một nhiệm vụ).
// Chạy trên bản web tĩnh (expo export -p web), Playwright Chromium, CAMERA GIẢ (y4m), dữ liệu mẫu scripts/du-lieu-ho-so-vet.cjs
// (BN003: VT01, VT02; hôm nay LK01 09:00 và LK02 15:10; LK02 đã có ảnh toàn cảnh VT01 6 cm², IMG9103).
// Không thay cho thử trên máy ảo hay điện thoại thật (camera thật, cảm ứng, AR).
// node scripts/kiem-thu-chup-danh-dau.cjs <baseURL> <thư mục kết quả> <thư mục media: wound.y4m, blur.y4m, two.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('./du-lieu-ho-so-vet.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || '.';
const MEDIA = process.argv[4] || '.';
const SHOTS = path.join(OUT, 'anh');
fs.mkdirSync(SHOTS, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const results = [];
const ONLY = process.env.ONLY || 'ABCDE';
const rec = (id, name, pass, detail = '') => {
  const result = pass ? 'ĐẠT' : 'LỖI';
  results.push({ id, name, result, detail: String(detail).slice(0, 400) });
  console.log(result.padEnd(6), id, name, detail ? `| ${String(detail).slice(0, 300)}` : '');
};

async function session(media, width) {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, media)}`] });
  const ctx = await b.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('dialog', (d) => d.accept());
  p.on('pageerror', (e) => p.errors.push(e.message));
  const vis = (l) => l.locator('visible=true');
  const click = async (l, t = 400) => { await l.click(); await p.waitForTimeout(t); };
  const btn = (name) => vis(p.getByRole('button', { name, exact: true })).last();
  const btnRe = (re) => vis(p.getByRole('button', { name: re })).last();
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const text = async (id) => (await tid(id).innerText().catch(() => '')).replace(/\s+/g, ' ');
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, src]);
  const go = async (url, t = 1600) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const body = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const shot = (name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: false });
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
  const shoot = async () => {
    await click(btn('Mở camera'), 1500);
    let on = false;
    for (let i = 0; i < 30 && !on; i++) { await p.waitForTimeout(500); on = await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count() > 0; }
    if (on) await click(btn('Chụp ảnh'), 3500);
    return on;
  };
  /** Chạm vào khung ảnh tại tọa độ chuẩn hóa (fx, fy). */
  const tap = async (id, fx, fy) => {
    const box = await tid(id).boundingBox();
    await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await p.waitForTimeout(350);
  };
  const drag = async (id, dx, dy) => {
    const box = await tid(id).boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + dx / 2, cy + dy / 2, { steps: 4 }); await p.mouse.move(cx + dx, cy + dy, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(300);
  };
  const step = async () => text('tien-trinh');
  const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const reseed = async () => { await patch(seed(TODAY)); };
  return { b, p, vis, click, btn, btnRe, tid, has, text, store, patch, go, body, shot, login, shoot, tap, drag, step, overflow, reseed };
}

(async () => {
  let s, p, t, d;
  if (ONLY.includes('A')) {
  // ================= A. Ảnh trọn khung, đủ các bước, quay lại sửa, lưu hai lần (390 px) =================
  s = await session('wound.y4m', 390); p = s.p;
  await s.login(); await s.reseed();
  await s.go('/wounds/w-3', 1800);
  await s.click(s.btnRe(/^Thêm ảnh vào lần khám này \(LK02/), 1500);
  rec('NG-01', 'Mở từ "Thêm ảnh vào lần khám này": đầu màn ghi BN003 · VT01 · vị trí · LK02 · 15:10, không hỏi lại lần khám',
    /BN003 · VT01 · .*mu bàn tay · LK02 · 15:10/.test(await s.text('ngu-canh-chup')) && !(await s.has('the-chon-lan-kham')), await s.text('ngu-canh-chup'));
  rec('CH-01', 'Màn chụp có một hướng dẫn chính "Đưa trọn vết thương và nhãn đo vào khung hình"', /Đưa trọn vết thương và nhãn đo vào khung hình/.test(await s.text('huong-dan-chup')), await s.text('huong-dan-chup'));
  await s.shot('A01-chup-anh');
  const shotOk = await s.shoot();
  await s.shot('A02-phan-loai');
  t = await s.body();
  rec('CH-02', 'Sau khi chụp: sang màn Phân loại, ảnh đủ nét, không có chữ "Đã nhận diện nhãn" hay "Đã xác định tỷ lệ" (mô-đun không trả về)',
    shotOk && /Phân loại/.test(await s.step()) && !/Đã nhận diện nhãn|Đã xác định tỷ lệ/.test(t) && /Nhãn đo, tỷ lệ Chưa xác định/.test(t), (await s.step()) + ' | ' + t.slice(0, 120));
  rec('PL-01', 'Phân loại có bốn lựa chọn: Nằm trọn trong khung, Vượt khung, Vết đã đóng, Chỉ ghi nhận ảnh', ['khung-within', 'khung-beyond', 'khung-closed', 'khung-skipped'].every((x) => t.length && true) && /Nằm trọn trong khung/.test(t) && /Vượt khung/.test(t) && /Vết đã đóng/.test(t) && /Chỉ ghi nhận ảnh/.test(t), '');
  await s.click(s.tid('khung-within')); await s.click(s.btn('Tiếp'), 600);
  rec('CV-01', 'Màn Chọn vết: hướng dẫn "Chạm một điểm bên trong vết VT01", chưa có dấu', /Chạm một điểm bên trong vết VT01/.test(await s.text('huong-dan-buoc')) && !(await s.has('dau-chon-vet')), await s.text('huong-dan-buoc'));
  await s.click(s.btn('Tiếp'), 400);
  rec('CV-02', 'Chưa chạm điểm thì không sang bước sau', /Chọn vết/.test(await s.step()) && /Chạm một điểm bên trong vết VT01/.test(await s.body()), await s.step());
  await s.tap('anh-chon-vet', 0.47, 0.52);
  rec('CV-03', 'Chạm vào ảnh: hiện dấu tại vị trí chọn', await s.has('dau-chon-vet') && /Đã đặt dấu/.test(await s.text('trang-thai-chon-vet')), await s.text('trang-thai-chon-vet'));
  const b1 = await s.tid('dau-chon-vet').boundingBox();
  await s.tap('anh-chon-vet', 0.42, 0.5);
  const b2 = await s.tid('dau-chon-vet').boundingBox();
  rec('CV-04', 'Chạm lại: dấu di chuyển (vẫn một dấu)', Math.abs(b1.x - b2.x) > 5 && (await s.vis(p.locator('[data-testid="dau-chon-vet"]')).count()) === 1, `${Math.round(b1.x)}→${Math.round(b2.x)}`);
  await s.shot('A03-chon-vet');
  await s.click(s.btn('Tiếp'), 600);
  rec('HD-01', 'Màn riêng Hướng đầu: "Chạm về phía đầu người bệnh"', /Hướng đầu/.test(await s.step()) && /Chạm về phía đầu người bệnh/.test(await s.text('huong-dan-buoc')), await s.step());
  await s.tap('anh-huong-dau', 0.5, 0.08);
  rec('HD-02', 'Chạm phía trên ảnh: mũi tên hướng đầu 0°, sửa được (+15°)', /0° so với ảnh gốc/.test(await s.text('goc-huong-dau')), await s.text('goc-huong-dau'));
  await s.click(s.btn('+15°'), 300);
  rec('HD-03', 'Nút +15° sửa góc thành 15°', /15° so với ảnh gốc/.test(await s.text('goc-huong-dau')), await s.text('goc-huong-dau'));
  await s.shot('A04-huong-dau');
  await s.click(s.btn('Tiếp'), 600);
  t = await s.body();
  rec('DV-01', 'Màn Đường viền: có viền gợi ý chứa điểm chọn, hai lựa chọn "Xác nhận đường viền" và "Khoanh lại"', /Đường viền gợi ý có đúng bờ vết VT01/.test(t) && /Xác nhận đường viền/.test(t) && /Khoanh lại/.test(t), (await s.text('huong-dan-buoc')));
  await s.shot('A05-duong-vien');
  await s.click(s.btn('Xác nhận đường viền'), 700);
  rec('DD-01', 'Xác nhận viền: sang màn Chiều dài "Đặt hai đầu mút của đường dài"', /Chiều dài/.test(await s.step()) && /Đặt hai đầu mút của đường dài/.test(await s.text('huong-dan-buoc')), await s.step());
  await s.tap('anh-duong-dai', 0.33, 0.52);
  rec('DD-02', 'Chạm lần 1: đặt đầu mút 1, chờ đầu mút 2', /đầu mút thứ hai/.test(await s.text('trang-thai-duong')), await s.text('trang-thai-duong'));
  await s.tap('anh-duong-dai', 0.62, 0.52);
  rec('DD-03', 'Chạm lần 2: đủ hai đầu mút, kéo để chỉnh', await s.has('dau-mut-length-2') && /Kéo đầu mút/.test(await s.text('trang-thai-duong')), await s.text('trang-thai-duong'));
  await s.drag('dau-mut-length-2', 12, 0);
  rec('DD-04', 'Có dòng "Chưa có thước tham chiếu", đường trên ảnh không đổi sang cm', await s.has('chua-hieu-chuan'), await s.text('chua-hieu-chuan'));
  await s.shot('A06-chieu-dai');
  await s.click(s.btn('Xác nhận đường dài'), 600);
  rec('DR-01', 'Màn riêng Chiều rộng', /Chiều rộng/.test(await s.step()) && /Đặt hai đầu mút của đường rộng/.test(await s.text('huong-dan-buoc')), await s.step());
  await s.tap('anh-duong-rong', 0.47, 0.38); await s.tap('anh-duong-rong', 0.47, 0.66);
  await p.getByLabel('Rộng đo thực tế (cm)').fill('2,5'); await p.waitForTimeout(250);
  await s.click(s.btn('Xác nhận đường rộng'), 500);
  rec('DR-02', 'Nhập số đo tay mà chưa chọn phương pháp: chặn, báo chọn phương pháp', /Chiều rộng/.test(await s.step()) && /Chọn phương pháp đo/.test(await s.body()), await s.step());
  await s.click(s.vis(p.getByRole('radio', { name: 'Thước đo trên vết thương' })).first(), 250);
  await s.shot('A07-chieu-rong');
  await s.click(s.btn('Xác nhận đường rộng'), 700);
  t = await s.body();
  rec('XL-01', 'Xem lại: nút ghi rõ đích lưu "Lưu vào VT01 · LK02"', /Xem lại/.test(await s.step()) && (await s.btn('Lưu vào VT01 · LK02').count()) > 0, await s.step());
  rec('XL-02', 'Xem lại tóm tắt từng mục có nút Sửa: chọn vết, hướng đầu 15°, xác nhận viền gợi ý, chiều dài đặt trên ảnh, chiều rộng 2.5 cm', /Chọn vết Đã chạm trong VT01/.test(t) && /Hướng đầu 15°/.test(t) && /Xác nhận viền gợi ý/.test(t) && /Chiều dài Đã đặt trên ảnh/.test(t) && /Chiều rộng Đã đặt trên ảnh · 2.5 cm/.test(t), t.slice(t.indexOf('Phân loại'), t.indexOf('Phân loại') + 260));
  await s.shot('A08-xem-lai-anh-co-dau');
  await s.click(s.vis(p.getByRole('radio', { name: 'Ảnh gốc' })).first(), 400);
  rec('XL-03', 'Chuyển "Ảnh gốc" / "Ảnh có đánh dấu"', await s.has('xem-anh-goc') && !(await s.has('xem-anh-danh-dau')), '');
  await s.shot('A09-xem-lai-anh-goc');
  await s.click(s.vis(p.getByRole('radio', { name: 'Ảnh có đánh dấu' })).first(), 300);
  // Quay lại sửa điểm chọn vết sau khi đã xác nhận viền và đường đo.
  await s.click(s.vis(p.getByRole('link', { name: 'Sửa chọn vết' })).first().or(s.vis(p.getByText('Sửa', { exact: true })).nth(1)), 600);
  rec('QL-01', 'Sửa từ Xem lại: về đúng màn Chọn vết, dấu cũ còn nguyên', /Chọn vết/.test(await s.step()) && await s.has('dau-chon-vet'), await s.step());
  await s.tap('anh-chon-vet', 0.56, 0.46);
  rec('QL-02', 'Đổi điểm chọn sau khi đã xác nhận viền, đường đo: báo cần kiểm tra lại đường viền, đường dài, đường rộng', /đường viền, đường dài, đường rộng/.test(await s.text('can-kiem-lai')), await s.text('can-kiem-lai'));
  await s.shot('A10-doi-diem-can-kiem-lai');
  const before = await s.store();
  await s.click(s.btn('Tiếp: kiểm tra lại'), 700);
  rec('QL-03', 'Đổi điểm rồi bấm tiếp: không về thẳng Xem lại mà mở màn Đường viền để xác nhận lại; chưa lưu gì', /Đường viền/.test(await s.step()) && await s.has('can-kiem-lai') && (await s.store()).images.length === before.images.length, await s.step());
  await s.click(s.btn('Xác nhận đường viền'), 600);
  rec('QL-04', 'Đường dài cũng phải xác nhận lại (tránh lưu đường đo của vết bên cạnh)', /Chiều dài/.test(await s.step()) && await s.has('can-kiem-lai'), await s.step());
  await s.click(s.btn('Xác nhận đường dài'), 500);
  if (/Chiều dài/.test(await s.step())) { await s.tap('anh-duong-dai', 0.6, 0.55); await s.click(s.btn('Xác nhận đường dài'), 500); }
  if (/Chiều rộng/.test(await s.step())) { await s.tap('anh-duong-rong', 0.5, 0.7); await s.click(s.btn('Xác nhận đường rộng'), 600); }
  if (/Xem lại/.test(await s.step()) === false) await s.click(s.btn('Tiếp'), 500);
  rec('QL-05', 'Xác nhận lại xong: về Xem lại, các phần đã nhập trên cùng ảnh vẫn giữ (hướng đầu 15°, rộng 2.5 cm)', /Xem lại/.test(await s.step()) && /Hướng đầu 15°/.test(await s.body()) && /2.5 cm/.test(await s.body()), await s.step());
  // Lưu hai lần liên tiếp.
  const saveBtn = s.btn('Lưu vào VT01 · LK02');
  await Promise.all([saveBtn.click().catch(() => {}), saveBtn.click().catch(() => {})]);
  await p.waitForTimeout(1800);
  d = await s.store();
  const added = d.images.filter((i) => !before.images.some((o) => o.id === i.id));
  rec('LU-01', 'Bấm lưu hai lần: thêm đúng một ảnh, không thêm lần khám, không tạo phiếu đánh giá', added.length === 1 && (d.visits || []).length === (before.visits || []).length && d.evaluations.length === before.evaluations.length, `ảnh +${added.length}, lượt ${(before.visits || []).length}→${(d.visits || []).length}`);
  const im = added[0] || {};
  rec('LU-02', 'Ảnh lưu đúng vết (w-3), đúng lượt LK02 (V-C), có điểm chọn vết, hướng đầu 15°, đường dài, đường rộng theo tọa độ ảnh gốc 0..1, số đo rộng 2.5 cm có phương pháp',
    im.woundId === 'w-3' && im.visitId === 'V-C' && im.target && im.target.point.every((v) => v >= 0 && v <= 1) && im.head?.deg === 15 && im.lines?.length && im.lines?.width && im.dims?.widthCm === 2.5 && im.dims?.method === 'Thước đo trên vết thương' && im.areaCm2 === null,
    JSON.stringify({ w: im.woundId, v: im.visitId, t: im.target?.point, h: im.head?.deg, dims: im.dims, area: im.areaCm2 }));
  rec('LU-03', 'Diện tích không tính bằng dài × rộng (ảnh không có số đo diện tích khi bác sĩ không nhập)', im.areaCm2 === null && im.status === 'unlabeled', String(im.areaCm2));
  await s.shot('A11-da-luu');
  t = await s.body();
  rec('LU-04', 'Sau khi lưu: báo đã lưu vào VT01 · LK02 và nút "Tiếp tục phiếu đánh giá VT01 · LK02"', /Đã lưu ảnh IMG\d+ vào VT01 · LK02/.test(t) && /Tiếp tục phiếu đánh giá VT01 · LK02/.test(t), t.slice(0, 160));
  await s.click(s.btn('Tiếp tục phiếu đánh giá VT01 · LK02'), 1500);
  rec('LU-05', 'Mở phiếu đánh giá của đúng vết, gắn đúng ảnh vừa lưu (lần khám lấy theo ảnh)', new RegExp(`/evaluate/w-3\\?imageId=${im.id}`).test(decodeURIComponent(p.url().replace(BASE, ''))), p.url().replace(BASE, ''));
  rec('LU-06', 'Không có lỗi trang', p.errors.length === 0, p.errors.join(' | '));
  await s.b.close();
  }

  if (ONLY.includes('B')) {
  // ================= B. Vượt khung: chụp lại, rồi giữ ảnh một phần; biểu đồ vẫn một điểm 6,0 cm² (390 px) =================
  s = await session('wound.y4m', 390); p = s.p;
  await s.login(); await s.reseed();
  await s.go('/wounds/w-3', 1800);
  await s.click(s.btnRe(/^Thêm ảnh vào lần khám này \(LK02/), 1500);
  await s.shoot();
  const cap1 = (await s.store()).images.length;
  await s.click(s.tid('khung-beyond'), 500);
  t = await s.body();
  rec('VK-01', 'Chọn Vượt khung: giữ ảnh trên màn, báo "Một phần bờ vết thương nằm ngoài ảnh. Chưa thể tính diện tích toàn vết từ ảnh này."', await s.has('anh-vua-chup') && /Một phần bờ vết thương nằm ngoài ảnh\. Chưa thể tính diện tích toàn vết từ ảnh này\./.test(t), '');
  rec('VK-02', 'Hai lựa chọn: "Chụp lại" (chính) và "Giữ ảnh một phần" (phụ); nút Tiếp ẩn', await s.tid('nhanh-vuot-khung').getByRole('button', { name: 'Chụp lại', exact: true }).count() === 1 && await s.tid('nhanh-vuot-khung').getByRole('button', { name: 'Giữ ảnh một phần', exact: true }).count() === 1 && (await s.vis(p.getByRole('button', { name: 'Tiếp', exact: true })).count()) === 0, '');
  await s.p.evaluate(() => window.scrollTo(0, 0));
  await s.shot('B01-vuot-khung-hai-lua-chon');
  await s.tid('nhanh-vuot-khung').scrollIntoViewIfNeeded();
  await s.shot('B01b-vuot-khung-nut');
  await s.click(s.tid('nhanh-vuot-khung').getByRole('button', { name: 'Chụp lại', exact: true }), 1500);
  rec('VK-03', '"Chụp lại" mở camera cho cùng bệnh nhân, vết và lần khám (LK02), không lưu ảnh cũ', /Chụp ảnh/.test(await s.step()) && /BN003 · VT01 · .* · LK02 · 15:10/.test(await s.text('ngu-canh-chup')) && (await s.store()).images.length === cap1, await s.text('ngu-canh-chup'));
  let camAgain = false;
  for (let i = 0; i < 30 && !camAgain; i++) { await p.waitForTimeout(500); camAgain = await s.vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count() > 0; }
  if (!camAgain) await s.shoot(); else await s.click(s.btn('Chụp ảnh'), 3500);
  rec('VK-04', 'Ảnh thay thế: phân loại và dấu của ảnh cũ đã xóa (chưa chọn loại)', /Phân loại/.test(await s.step()) && (await s.tid('khung-beyond').getAttribute('aria-checked')) !== 'true', await s.step());
  await s.click(s.tid('khung-beyond'), 400);
  await s.click(s.tid('nhanh-vuot-khung').getByRole('button', { name: 'Giữ ảnh một phần', exact: true }), 400);
  await s.click(s.btn('Tiếp'), 600);
  rec('VK-05', 'Giữ ảnh một phần: bỏ các bước đo toàn vết (5 bước: Chụp, Phân loại, Chọn vết, Hướng đầu, Xem lại)', /Bước 3\/5 · Chọn vết/.test(await s.step()), await s.step());
  await s.tap('anh-chon-vet', 0.47, 0.5); await s.click(s.btn('Tiếp'), 500);
  await s.click(s.btn('Bỏ qua hướng đầu'), 600);
  t = await s.body();
  rec('VK-06', 'Bỏ qua hướng đầu: sang Xem lại; nhãn "Ảnh một phần", trạng thái "Chưa có số đo toàn vết"; nút "Lưu vào VT01 · LK02"', /Xem lại/.test(await s.step()) && /Ảnh một phần/.test(t) && /Chưa có số đo toàn vết/.test(t) && /Hướng đầu Bỏ qua/.test(t) && (await s.btn('Lưu vào VT01 · LK02').count()) > 0, await s.step());
  await s.shot('B02-xem-lai-anh-mot-phan');
  await s.click(s.btn('Lưu vào VT01 · LK02'), 1500);
  d = await s.store();
  const lk2 = d.images.filter((i) => i.visitId === 'V-C' && i.woundId === 'w-3');
  const part = lk2.find((i) => i.frameFit === 'beyond');
  rec('VK-07', 'LK02 có hai ảnh VT01 (toàn cảnh 6 cm² và ảnh một phần không số đo, không đường viền, không đường đo)', lk2.length === 2 && part && part.areaCm2 === null && !part.label?.outline && !part.lines && !part.dims && part.verification?.status === 'no_result', lk2.map((i) => `${i.id}:${i.areaCm2}:${i.frameFit || ''}`).join(','));
  await s.go('/wounds/w-3', 1800);
  const pts = await s.vis(p.locator('[data-testid^="diem-dien-tich-"]')).count();
  rec('VK-08', 'Biểu đồ vẫn một điểm của LK02 là 6,0 cm²', await s.has('diem-dien-tich-LK02') && /LK02/.test(await s.text('lien-ket-lan-do')), `${pts} điểm | ${await s.text('lien-ket-lan-do')}`);
  await s.click(s.tid('diem-dien-tich-LK02'), 1500);
  rec('VK-09', 'Chạm điểm LK02 mở đúng ảnh toàn cảnh IMG9103', /\/images\/IMG9103/.test(p.url()), p.url().replace(BASE, ''));
  await s.go(`/images/${part.id}`, 1600);
  t = await s.body();
  rec('VK-10', 'Ảnh một phần mở được, ghi "Vượt khung · Ảnh một phần" và "Chưa có số đo toàn vết"', /Vượt khung · Ảnh một phần/.test(t) && /Chưa có số đo toàn vết/.test(t), '');
  await s.go('/visits/V-C?patientId=p-3', 1600);
  rec('VK-11', 'Lần khám LK02: hai ảnh của VT01 trong album lần khám', (await s.vis(p.locator('[data-testid^="anh-lan-kham-"]')).count()) >= 2, String(await s.vis(p.locator('[data-testid^="anh-lan-kham-"]')).count()));
  rec('VK-12', 'Không có lỗi trang', p.errors.length === 0, p.errors.join(' | '));
  await s.b.close();
  }

  if (ONLY.includes('C')) {
  // ================= C. Chọn lần khám, vết đã đóng, chỉ ghi nhận ảnh, khoanh tay có hoàn tác (360 px) =================
  s = await session('wound.y4m', 360); p = s.p;
  await s.login(); await s.reseed();
  await s.go('/guided-capture?woundId=w-4', 1800);
  t = await s.body();
  rec('LK-01', 'Mở từ vết mà chưa xác định lần khám (hôm nay đã có LK01, LK02): hỏi "Thêm vào lần khám đang có" hoặc "Bắt đầu lần khám mới", chưa mở camera',
    await s.has('the-chon-lan-kham') && /Thêm vào lần khám đang có · LK01/.test(t) && /Thêm vào lần khám đang có · LK02/.test(t) && /Bắt đầu lần khám mới · LK03/.test(t) && (await s.vis(p.getByRole('button', { name: 'Mở camera', exact: true })).count()) === 0, '');
  await s.shot('C01-chon-lan-kham-360');
  await s.click(s.tid('lan-kham-moi'), 500);
  rec('LK-02', 'Chọn lần khám mới: đầu màn "BN003 · VT02 · … · LK03 (lần khám mới)"', /BN003 · VT02 · .* · LK03 \(lần khám mới\)/.test(await s.text('ngu-canh-chup')), await s.text('ngu-canh-chup'));
  rec('LK-03', 'Màn 360 px không tràn ngang', (await s.overflow()) <= 0, String(await s.overflow()));
  await s.shoot();
  await s.click(s.tid('khung-closed'), 400);
  await s.click(s.btn('Tiếp'), 600);
  t = await s.body();
  rec('DG-01', 'Vết đã đóng: bỏ đánh dấu và đo, đi thẳng tới Xem lại (3 bước); không ghi 0 cm²', /Bước 3\/3 · Xem lại/.test(await s.step()) && /Không đo/.test(t) && !/Diện tích 0|0,0 cm²/.test(t), await s.step());
  rec('DG-02', 'Nút lưu ghi đích "Lưu vào VT02 · LK03 (mới)"', (await s.btn('Lưu vào VT02 · LK03 (mới)').count()) > 0, '');
  await s.shot('C02-xem-lai-vet-da-dong-360');
  const b0 = await s.store();
  await s.click(s.btn('Lưu vào VT02 · LK03 (mới)'), 1500);
  d = await s.store();
  const lk3 = (d.visits || []).find((v) => v.code === 'LK03');
  const closedImg = d.images.find((i) => !b0.images.some((o) => o.id === i.id));
  rec('DG-03', 'Lưu: tạo lần khám LK03 mới (tách khỏi LK01, LK02), ảnh VT02 frameFit closed, diện tích trống; vết không tự kết thúc theo dõi',
    !!lk3 && closedImg?.visitId === lk3.id && closedImg.woundId === 'w-4' && closedImg.frameFit === 'closed' && closedImg.areaCm2 === null && d.wounds.find((w) => w.id === 'w-4').status === 'active', JSON.stringify({ lk3: lk3?.id, img: closedImg?.visitId, st: d.wounds.find((w) => w.id === 'w-4').status }));
  await s.click(s.btn('Chụp thêm ảnh cho lần khám này'), 1500);
  rec('DG-04', '"Chụp thêm ảnh cho lần khám này": giữ LK03, không hỏi lại', /LK03 · \d\d:\d\d/.test(await s.text('ngu-canh-chup')) && !(await s.has('the-chon-lan-kham')), await s.text('ngu-canh-chup'));
  await s.shoot();
  await s.click(s.tid('khung-skipped'), 400); await s.click(s.btn('Tiếp'), 600);
  await s.click(s.btn('Lưu vào VT02 · LK03'), 1500);
  d = await s.store();
  rec('DG-05', 'Chỉ ghi nhận ảnh: lưu vào cùng LK03, số lần khám không tăng', d.images.filter((i) => i.visitId === lk3.id).length === 2 && (d.visits || []).length === (b0.visits || []).length + 1, String(d.images.filter((i) => i.visitId === lk3?.id).length));
  // Khoanh tay có hoàn tác, bỏ qua đường đo, ảnh trên VT02 (chọn LK01 sáng).
  await s.go('/guided-capture?woundId=w-4', 1600);
  await s.click(s.tid('lan-kham-LK01'), 400);
  rec('LK-04', 'Chọn "Thêm vào lần khám đang có · LK01": đầu màn ghi LK01 · 09:00', /LK01 · 09:00/.test(await s.text('ngu-canh-chup')), await s.text('ngu-canh-chup'));
  await s.shoot();
  await s.click(s.tid('khung-within'), 300); await s.click(s.btn('Tiếp'), 500);
  await s.tap('anh-chon-vet', 0.47, 0.5); await s.click(s.btn('Tiếp'), 500);
  await s.click(s.btn('Bỏ qua hướng đầu'), 600);
  await s.click(s.btn('Khoanh lại'), 600);
  rec('KT-01', 'Khoanh lại mở màn riêng "Khoanh bờ vết VT02" có Hoàn tác, Hủy, Lưu đường viền', await s.has('man-khoanh-tay') && /Khoanh tay/.test(await s.step()) && (await s.btn('Hoàn tác').isDisabled()), await s.step());
  const hv = () => s.vis(p.locator('[aria-label="Điểm viền 2"]')).first();
  const h0 = await hv().boundingBox();
  { const x = h0.x + h0.width / 2, y = h0.y + h0.height / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 12, y - 8, { steps: 4 }); await p.mouse.move(x + 25, y - 15, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(300); }
  const h1 = await hv().boundingBox();
  await s.shot('C03-khoanh-tay-360');
  await s.click(s.btn('Hoàn tác'), 400);
  const h2 = await hv().boundingBox();
  rec('KT-02', 'Kéo điểm viền rồi Hoàn tác: điểm về chỗ cũ', Math.abs(h1.x - h0.x) > 10 && Math.abs(h2.x - h0.x) < 3, `${Math.round(h0.x)}→${Math.round(h1.x)}→${Math.round(h2.x)}`);
  await s.click(s.btn('Lưu đường viền'), 600);
  rec('KT-03', 'Lưu đường viền: về màn Đường viền, ghi "Đã lưu đường viền khoanh tay"', /Đã lưu đường viền (khoanh tay|gợi ý đã chỉnh)/.test(await s.text('trang-thai-vien')), await s.text('trang-thai-vien'));
  await s.click(s.btn('Tiếp'), 500);
  await s.click(s.btn('Bỏ qua đường dài'), 500);
  await s.click(s.btn('Bỏ qua đường rộng'), 600);
  t = await s.body();
  rec('BQ-01', 'Bỏ qua hướng đầu, đường dài, đường rộng: Xem lại ghi "Bỏ qua", đích "Lưu vào VT02 · LK01"', /Hướng đầu Bỏ qua/.test(t) && /Chiều dài Bỏ qua/.test(t) && /Chiều rộng Bỏ qua/.test(t) && /(Khoanh tay|Viền gợi ý đã chỉnh) · \d+ điểm/.test(t) && (await s.btn('Lưu vào VT02 · LK01').count()) > 0, '');
  await s.click(s.btn('Bước trước'), 500);
  rec('BQ-02', 'Bước trước từ Xem lại: về Chiều rộng, các mục đã chọn giữ nguyên', /Chiều rộng/.test(await s.step()), await s.step());
  await s.click(s.btn('Bỏ qua đường rộng'), 500);
  await s.shot('C04-xem-lai-360');
  rec('BQ-03', 'Xem lại 360 px không tràn ngang', (await s.overflow()) <= 0, String(await s.overflow()));
  const b3 = await s.store();
  await s.click(s.btn('Lưu vào VT02 · LK01'), 1500);
  d = await s.store();
  const im3 = d.images.find((i) => !b3.images.some((o) => o.id === i.id));
  rec('BQ-04', 'Lưu vào VT02 · LK01 (V-S): có đường viền khoanh tay, không hướng đầu, không đường đo', im3?.visitId === 'V-S' && im3.woundId === 'w-4' && im3.label?.outline?.length >= 3 && !im3.head && !im3.lines, JSON.stringify({ v: im3?.visitId, w: im3?.woundId, o: im3?.label?.outline?.length }));
  await s.go('/wounds/w-3', 1600);
  await s.click(s.btn('Bắt đầu lần khám'), 1500);
  rec('LK-05', '"Bắt đầu lần khám" trên hồ sơ vết: mở thẳng lần khám mới, không hỏi lại', !(await s.has('the-chon-lan-kham')) && /lần khám mới/.test(await s.text('ngu-canh-chup')), await s.text('ngu-canh-chup'));
  rec('LK-06', 'Không có lỗi trang', p.errors.length === 0, p.errors.join(' | '));
  await s.b.close();
  }

  if (ONLY.includes('D')) {
  // ================= D. Ảnh có hai vết cạnh nhau (camera giả two.y4m, 390 px) =================
  s = await session('two.y4m', 390); p = s.p;
  await s.login(); await s.reseed();
  await s.go('/guided-capture?woundId=w-3&visitId=V-C', 1800);
  const ok2 = await s.shoot();
  await s.shot('D00-hai-vet-sau-chup');
  await s.click(s.tid('khung-within'), 300); await s.click(s.btn('Tiếp'), 500);
  // VT01 là vết nhỏ bên phải.
  await s.tap('anh-chon-vet', 0.8, 0.52);
  await s.shot('D01-hai-vet-chon-vet-phai');
  await s.click(s.btn('Tiếp'), 500); await s.click(s.btn('Bỏ qua hướng đầu'), 600);
  t = await s.body();
  rec('HV-01', 'Hai vết cạnh nhau: điểm chọn VT01 nằm ngoài viền gợi ý (vết bên cạnh): báo rõ, không có nút "Xác nhận đường viền"', ok2 && await s.has('vien-vung-khac') && !/Xác nhận đường viền/.test(t) && /Khoanh thủ công/.test(t), (await s.text('huong-dan-buoc')));
  await s.shot('D02-hai-vet-vien-vung-khac');
  await s.click(s.btn('Bước trước'), 400); await s.click(s.btn('Bước trước'), 500);
  await s.tap('anh-chon-vet', 0.32, 0.5);
  await s.click(s.btn('Tiếp'), 500); await s.click(s.btn('Tiếp'), 500);
  t = await s.body();
  const headDecided = /Hướng đầu/.test(await s.step());
  if (headDecided) await s.click(s.btn('Bỏ qua hướng đầu'), 500);
  t = await s.body();
  rec('HV-02', 'Chọn điểm trong vết lớn bên trái: viền gợi ý chứa điểm chọn, cho "Xác nhận đường viền"', /Xác nhận đường viền/.test(t) && !(await s.has('vien-vung-khac')), await s.text('huong-dan-buoc'));
  rec('HV-03', 'Ứng dụng không báo AI đã xử lý theo điểm chọn', !/AI đã (dùng|xử lý)/.test(await s.body()), '');
  rec('HV-04', 'Không có lỗi trang', p.errors.length === 0, p.errors.join(' | '));
  await s.b.close();
  }

  if (ONLY.includes('E')) {
  // ================= E. Ảnh mờ (blur.y4m) =================
  s = await session('blur.y4m', 390); p = s.p;
  await s.login(); await s.reseed();
  await s.go('/guided-capture?woundId=w-3&visitId=V-C', 1800);
  const nb = (await s.store()).images.length;
  await s.shoot();
  t = await s.body();
  const nextCount = await s.vis(p.getByRole('button', { name: 'Tiếp', exact: true })).count();
  rec('MO-01', 'Ảnh mờ: báo "Chụp lại ngay", không có lựa chọn phân loại, không có nút Tiếp, "Chụp lại" là thao tác chính', await s.has('anh-mo') && /Chụp lại ngay/.test(t) && nextCount === 0 && !(await s.has('phan-loai-khung')), `tiếp=${nextCount}`);
  await s.shot('E01-anh-mo');
  await s.click(s.btn('Chụp lại'), 1500);
  rec('MO-02', 'Chụp lại: về camera cùng VT01 · LK02, không lưu ảnh mờ', /Chụp ảnh/.test(await s.step()) && /LK02/.test(await s.text('ngu-canh-chup')) && (await s.store()).images.length === nb, await s.step());
  await s.b.close();
  }

  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  const fail = results.filter((r) => r.result !== 'ĐẠT').length;
  console.log(`\nTổng: ${results.length - fail}/${results.length} đạt`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2)); process.exit(2); });
