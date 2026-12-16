// 15/12/2026 (PR 98, cập nhật theo yêu cầu 12:01 và 12:03 của chủ dự án): kiểm thử web cho
//  - màn Hiệu chuẩn (tem tham chiếu): từng trạng thái, điểm trùng, thẳng hàng, tự cắt, Hoàn tác/Làm lại/Đặt lại, kích thước tem,
//    phóng to, kéo góc sau khi xác nhận, ước tính từ tem ở bước đo, lưu, mở lại, nháp, không có tem, nhập tay khi không hiệu chuẩn;
//  - tab Đánh giá: lần khám mới nhất chưa đo; ảnh bìa thẻ vết ngang, dọc, vuông (contain, nhãn không đè ảnh);
//  - lịch phác đồ: chú giải đủ trạng thái, chạm ngày xem chi tiết; so sánh ảnh xoay 90/180/270;
//  - ba vai trò ở 360 × 800, 390 × 844, 430 × 932 sau khi đổi FONT_SCALE về 1,0.
// Đây là kiểm thử thuật toán và giao diện trên ảnh dựng sẵn có kích thước biết trước, KHÔNG phải kiểm chứng độ chính xác trên ảnh thật.
// Chuẩn bị: python3 scripts/tao-anh-kiem-thu-tem.py <thư mục bản web>/kt-anh
// node scripts/kiem-thu-hieu-chuan-tem.cjs <baseURL> <thư mục kết quả> <thư mục media có wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const { quaBoAnh } = require('./lib-hieu-chuan.cjs');
const path = require('path');
const seed = require('./du-lieu-danh-gia-6-buoc.cjs');
const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || './kiem-thu-hieu-chuan-tem';
const MEDIA = process.argv[4] || '/tmp/media';
const ONLY = process.argv[5] || '';
const KEY = 'plasmapro.demo.v2';
const NOW = new Date('2026-12-10T09:30:00.000Z');
const SHOTS = path.join(OUT, 'anh');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = async (id, ok, note = '') => { results.push({ id, ok: !!ok, note }); console.log(`${ok ? 'ĐẠT' : 'LỖI'}  ${id}${note ? ' · ' + String(note).slice(0, 220) : ''}`); };
const want = (k) => !ONLY || ONLY.split(',').includes(k);

async function session(user = 'bacsi', W = 390, H = 844, extra = '') {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const text = async (id) => ((await has(id)) ? (await tid(id).innerText()).replace(/\s+/g, ' ').trim() : '');
  const go = async (u, t = 1900) => { await p.goto(BASE + u); await p.waitForTimeout(t); };
  const clickId = async (id, t = 600) => { if (!(await has(id))) return false; await tid(id).click(); await p.waitForTimeout(t); return true; };
  const btn = (re) => vis(p.getByRole('button', { name: re }));
  const click = async (re, t = 600) => { const l = btn(re); if (!(await l.count())) return false; await l.last().click(); await p.waitForTimeout(t); return true; };
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, src]);
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const step = () => text('ten-buoc');
  const box = (id) => tid(id).boundingBox();
  const tapAt = async (id, fx, fy, t = 250) => { const r = await box(id); await p.mouse.click(r.x + r.width * fx, r.y + r.height * fy); await p.waitForTimeout(t); };
  const shot = async (name, id) => { if (id && (await has(id))) await tid(id).screenshot({ path: path.join(SHOTS, name + '.png') }); else await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  await go('/', 800); await p.evaluate(() => localStorage.clear()); await go('/', 1000);
  await p.getByPlaceholder('Nhập tên đăng nhập').fill(user); await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
  const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
  const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  if (user === 'bacsi') await patch(seed().replace(/return d;\s*$/, `${extra}\n  return d;`));
  return { b, p, vis, tid, has, text, go, clickId, btn, click, patch, store, overflow, step, box, tapAt, shot };
}

const GEO = JSON.parse(fs.readFileSync(path.join(process.argv[6] || '/tmp/web-sau/kt-anh', 'tem-ngang.json'), 'utf8'));
const TEM_IMG = `
  d.images = d.images.map((i) => i.id === 'IMG9303' ? { ...i, uri: '${BASE}/kt-anh/tem-ngang.png', demoAsset: undefined, capture: undefined } : i);`;

/** Đi tới bước có tên name trong luồng gán nhãn hoặc chụp; các bước đánh dấu khác đi qua bằng thao tác ngắn nhất. */
async function walkTo(s, name, max = 12) {
  for (let i = 0; i < max; i++) {
    const st = await s.step();
    if (st === name) return true;
    if (st === 'Kiểm tra ảnh') { if (await s.has('khung-within')) await s.clickId('khung-within', 300); await s.click(/^Dùng ảnh này$/, 900); }
    else if (st === 'Hiệu chuẩn') { if (!(await s.click(/^Tiếp$/, 800))) { await s.click(/^Không có tem \/ Không sử dụng được$/, 300); await s.click(/^Không có tem$/, 800); } }
    else if (st === 'Chọn điểm trên vết') { if (!(await s.has('dau-chon-vet'))) await s.tapAt('anh-chon-vet', 0.45, 0.5); await s.click(/^Xác nhận điểm$/, 800); }
    else if (st === 'Xác định hướng đầu') await s.click(/^Bỏ qua hướng đầu$/, 800);
    else if (st === 'Đường viền') { if (await s.click(/^Khoanh lại$/, 800)) { await s.click(/^Lưu đường viền$/, 700); await s.click(/^Tiếp$/, 800); } else if (!(await s.click(/^Tiếp$/, 800))) if (!(await s.click(/^Xác nhận đường viền$/, 800))) { await s.click(/^Khoanh thủ công$/, 800); await s.click(/^Lưu đường viền$/, 700); await s.click(/^Tiếp$/, 800); } }
    else if (st === 'Gán vùng mô') { if (!(await s.click(/^Tiếp tục$/, 800))) await s.clickId('tiep-vung-mo', 800); }
    else if (st === 'Chiều dài') { if (!(await s.click(/^Tiếp$/, 800))) await s.click(/^Bỏ qua đường dài$/, 800); }
    else if (st === 'Chiều rộng') { if (!(await s.click(/^Tiếp$/, 800))) await s.click(/^Bỏ qua đường rộng$/, 800); }
    else if (st === 'Kiểm chứng') await s.click(/^Tiếp$/, 800);
    else { console.log('walkTo dừng ở', st); return false; }
  }
  console.log('walkTo hết lượt ở', await s.step());
  return (await s.step()) === name;
}
const corner = (i) => GEO.corners[i];

(async () => {
  // ===== HC. Màn Hiệu chuẩn trên ảnh dựng sẵn 1600 × 900, tem 20 × 20 mm (200 px) xoay 20°, sát mép phải =====
  if (want('hc')) {
    const s = await session('bacsi', 390, 844, TEM_IMG);
    const before = (await s.store()).images.find((i) => i.id === 'IMG9303');
    await s.go('/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so', 2400);
    await s.click(/^Dùng ảnh này$/, 900);
    const steps = await s.p.locator('[data-testid="ten-buoc"]:visible').last().locator('xpath=..').innerText();
    await check('HC-01 sau Kiểm tra ảnh là "Hiệu chuẩn" (bước 2), nền tối, câu nhắc "Đánh dấu bốn góc của tem tham chiếu", 0/4, chưa chọn kích thước',
      (await s.step()) === 'Hiệu chuẩn' && /^Hiệu chuẩn\s*2\/\d+/.test(steps.replace(/\n/g, ' ')) && (await s.text('cau-nhac-hieu-chuan')).endsWith('Đánh dấu bốn góc của tem tham chiếu') && (await s.text('dem-goc-tem')) === '0/4'
      && (await s.p.locator('[data-testid^="kich-thuoc-tem-"][aria-checked="true"]').count()) === 0, steps.replace(/\n/g, ' '));
    const fr = await s.box('khung-hieu-chuan');
    await check('HC-02 ảnh hiện trọn theo tỷ lệ gốc 16:9', Math.abs(fr.width / fr.height - 16 / 9) < 0.02, (fr.width / fr.height).toFixed(3));
    await s.shot('hc-01-chua-cham');
    await s.tapAt('khung-hieu-chuan', ...corner(0)); await s.tapAt('khung-hieu-chuan', ...corner(1));
    await check('HC-03 chạm hai góc: 2/4, nhắc "Chạm góc thứ 3 của tem"', (await s.text('dem-goc-tem')) === '2/4' && (await s.text('cau-nhac-hieu-chuan')).endsWith('Chạm góc thứ 3 của tem'));
    await s.shot('hc-02-hai-goc');
    // Chạm sai thứ tự (1, 2, 4, 3): hai cạnh cắt nhau.
    await s.tapAt('khung-hieu-chuan', ...corner(3)); await s.tapAt('khung-hieu-chuan', ...corner(2));
    await check('HC-04 thứ tự chạm làm cạnh cắt nhau: báo "Các cạnh tem cắt nhau"', /cắt nhau/.test(await s.text('cau-nhac-hieu-chuan')) && (await s.text('dem-goc-tem')) === '4/4', await s.text('cau-nhac-hieu-chuan'));
    await s.shot('hc-03-canh-cat-nhau');
    await s.clickId('hoan-tac-tem', 300);
    const afterUndo = await s.text('dem-goc-tem');
    await s.clickId('lam-lai-tem', 300);
    const afterRedo = await s.text('dem-goc-tem');
    await s.clickId('dat-lai-tem', 300);
    await check('HC-05 Hoàn tác về 3/4, Làm lại về 4/4, Đặt lại về 0/4', afterUndo === '3/4' && afterRedo === '4/4' && (await s.text('dem-goc-tem')) === '0/4', `${afterUndo} ${afterRedo} ${await s.text('dem-goc-tem')}`);
    // Hai góc trùng.
    // Hai góc trùng: chạm lên góc đã có thì không thêm góc (tay nắm nhận chạm), nên kéo góc 2 đè lên góc 1.
    for (let i = 0; i < 4; i++) await s.tapAt('khung-hieu-chuan', ...corner(i));
    { const a1 = await s.box('goc-tem-1'), a2 = await s.box('goc-tem-2');
      await s.p.mouse.move(a2.x + a2.width / 2, a2.y + a2.height / 2); await s.p.mouse.down();
      await s.p.mouse.move(a1.x + a1.width / 2 + 1, a1.y + a1.height / 2, { steps: 8 }); await s.p.mouse.up(); await s.p.waitForTimeout(300); }
    await check('HC-06 hai góc trùng nhau: báo lỗi', /trùng nhau/.test(await s.text('cau-nhac-hieu-chuan')), await s.text('cau-nhac-hieu-chuan'));
    await s.clickId('dat-lai-tem', 300);
    // Ba góc thẳng hàng.
    for (const q of [[0.1, 0.2], [0.2, 0.2], [0.3, 0.2], [0.2, 0.45]]) await s.tapAt('khung-hieu-chuan', ...q);
    await check('HC-07 ba góc thẳng hàng: báo lỗi, không nhận là tứ giác', /thẳng hàng|lồi/.test(await s.text('cau-nhac-hieu-chuan')), await s.text('cau-nhac-hieu-chuan'));
    await s.shot('hc-04-thang-hang');
    await s.clickId('dat-lai-tem', 300);
    for (let i = 0; i < 4; i++) await s.tapAt('khung-hieu-chuan', ...corner(i));
    await check('HC-08 đủ bốn góc hợp lệ (một góc sát mép ảnh): 4/4, câu nhắc đã xong', (await s.text('dem-goc-tem')) === '4/4' && /Đã đặt bốn góc/.test(await s.text('cau-nhac-hieu-chuan')), await s.text('cau-nhac-hieu-chuan'));
    await s.click(/^Xác nhận tem$/, 500);
    await check('HC-09 chưa chọn kích thước: không xác nhận, báo "Chọn kích thước tem"', (await s.step()) === 'Hiệu chuẩn' && /Chọn kích thước tem/.test(await s.p.evaluate(() => document.body.innerText)));
    await s.shot('hc-05-chua-chon-kich-thuoc');
    await s.clickId('kich-thuoc-tem-custom', 300);
    await s.tid('tem-dai-mm').fill('0'); await s.tid('tem-rong-mm').fill('15');
    await s.click(/^Xác nhận tem$/, 500);
    await check('HC-10 "Khác" với 0 mm: báo phải lớn hơn 0', (await s.step()) === 'Hiệu chuẩn' && /lớn hơn 0/.test(await s.p.evaluate(() => document.body.innerText)));
    await s.shot('hc-06-kich-thuoc-khac');
    await s.clickId('kich-thuoc-tem-20x20', 300);
    await s.shot('hc-07-du-bon-goc-20mm');
    await s.click(/^Xác nhận tem$/, 900);
    await check('HC-11 "Xác nhận tem" với 20 × 20 mm: sang Chọn vết', (await s.step()) === 'Chọn điểm trên vết', await s.step());
    await s.click(/^Bước trước$/, 800);
    await check('HC-12 Bước trước về Hiệu chuẩn: giữ bốn góc, ghi đã xác nhận vị trí tem, chưa kiểm chứng; nút chính "Tiếp"',
      (await s.step()) === 'Hiệu chuẩn' && (await s.text('dem-goc-tem')) === '4/4' && /chưa kiểm chứng/.test(await s.text('tem-da-xac-nhan')) && (await s.btn(/^Tiếp$/).count()) > 0);
    await s.shot('hc-08-da-xac-nhan');
    const w1 = (await s.box('khung-hieu-chuan')).width;
    await s.clickId('phong-to-tem', 500);
    const w2 = (await s.box('khung-hieu-chuan')).width;
    await check('HC-13 phóng 2×: khung ảnh rộng gấp đôi, kéo ngang được', Math.abs(w2 / w1 - 2) < 0.05, `${w1} -> ${w2}`);
    await s.shot('hc-09-phong-to');
    await s.clickId('phong-to-tem', 300); await s.clickId('phong-to-tem', 500);
    // Kéo góc 1 sau khi đã xác nhận: phải xác nhận lại.
    const h1 = await s.box('goc-tem-1');
    await s.p.mouse.move(h1.x + h1.width / 2, h1.y + h1.height / 2); await s.p.mouse.down();
    await s.p.mouse.move(h1.x + h1.width / 2 + 12, h1.y + h1.height / 2 + 8, { steps: 6 }); await s.p.mouse.up(); await s.p.waitForTimeout(400);
    await check('HC-14 kéo góc tem sau khi xác nhận: bỏ trạng thái đã xác nhận, nút chính về "Xác nhận tem"', !(await s.has('tem-da-xac-nhan')) && (await s.btn(/^Xác nhận tem$/).count()) > 0);
    await s.clickId('hoan-tac-tem', 300);
    await s.click(/^Xác nhận tem$/, 900);
    // Bước đo: ước tính từ tem.
    const reached = await walkTo(s, 'Chiều dài');
    if (!reached || !(await s.has('anh-duong-dai'))) { console.log('dừng ở', await s.step(), reached); await s.shot('loi-buoc-do'); }
    await s.tapAt('anh-duong-dai', ...GEO.line[0]); await s.tapAt('anh-duong-dai', ...GEO.line[1]);
    const est = await s.text('uoc-tinh-tem');
    const cm = Number((est.match(/ước tính ([\d,]+) cm/) || [])[1]?.replace(',', '.'));
    await check('HC-15 bước Chiều dài: "Dài ước tính" từ tem ≈ 4 cm (đoạn 40 mm dựng sẵn), ghi "Ước tính từ tem, chưa kiểm chứng"', cm >= 3.8 && cm <= 4.2 && /Ước tính từ tem, chưa kiểm chứng/.test(est), est);
    await check('HC-16 vẫn có ô nhập số đo thực tế độc lập', (await s.p.getByLabel(/Dài đo thực tế/).count()) > 0);
    await s.shot('hc-10-uoc-tinh-chieu-dai');
    await s.click(/^Xác nhận đường dài$/, 800);
    await walkTo(s, 'Kiểm chứng');
    await check('HC-17 Kiểm chứng: dòng "Ước tính từ tem", không phải số đo chính thức', /Ước tính từ tem/.test(await s.text('uoc-tinh-tem-kiem-chung')) && /không vào biểu đồ/.test(await s.text('uoc-tinh-tem-kiem-chung')), await s.text('uoc-tinh-tem-kiem-chung'));
    await s.shot('hc-11-kiem-chung');
    await s.click(/^Tiếp$/, 900);
    await check('HC-18 Xem lại: dòng Hiệu chuẩn "Tem 20 × 20 mm · quy đổi chưa kiểm chứng"', /Tem 20 × 20 mm · quy đổi chưa kiểm chứng/.test(await s.text('dong-hieu-chuan')), await s.text('dong-hieu-chuan'));
    await s.click(/^Lưu nhãn$/, 2200);
    const im = (await s.store()).images.find((i) => i.id === 'IMG9303');
    const st = im.stamp || {};
    const cornersOk = (st.corners || []).length === 4 && st.corners.every((q) => q.every((v) => v >= 0 && v <= 1));
    const near = cornersOk && GEO.corners.every((g) => st.corners.some((q) => Math.hypot(q[0] - g[0], q[1] - g[1]) < 0.01));
    await check('HC-19 lưu: bản ghi tem theo ảnh, trạng thái 2 (đã xác định tem, chưa kiểm chứng), 4 góc 0..1 khớp ảnh gốc, kích thước ảnh 1600 × 900, có ma trận',
      st.status === 'stamp_unvalidated' && st.methodValidated === false && near && st.imageWidth === 1600 && st.imageHeight === 900 && (st.homography || []).length === 9 && st.method === 'manual' && st.confirmedBy && st.algoVersion, JSON.stringify({ status: st.status, w: st.imageWidth, h: st.imageHeight, m: st.method }));
    await check('HC-20 ước tính lưu riêng (validated false), không ghi đè diện tích, số đo tay', im.stampEstimate && im.stampEstimate.validated === false && im.stampEstimate.lengthCm >= 3.8 && im.stampEstimate.lengthCm <= 4.2 && im.areaCm2 === before.areaCm2, JSON.stringify(im.stampEstimate));
    // Mở lại: bốn góc và kích thước còn nguyên.
    await s.go('/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so', 2400);
    await s.click(/^Dùng ảnh này$/, 900);
    await check('HC-21 mở lại ảnh: Hiệu chuẩn hiện 4/4, đã xác nhận, 20 × 20 mm được chọn', (await s.text('dem-goc-tem')) === '4/4' && (await s.has('tem-da-xac-nhan')) && (await s.p.locator('[data-testid="kich-thuoc-tem-20x20"][aria-checked="true"]').count()) > 0);
    // Nháp: kéo góc, đổi bước (lưu nháp), tải lại, Tiếp tục.
    const g = await s.box('goc-tem-3');
    await s.p.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await s.p.mouse.down(); await s.p.mouse.move(g.x + g.width / 2 - 15, g.y + g.height / 2, { steps: 5 }); await s.p.mouse.up(); await s.p.waitForTimeout(300);
    await s.click(/^Bước trước$/, 800);
    await s.p.reload(); await s.p.waitForTimeout(2400);
    const resume = await s.has('tiep-tuc-nhap');
    await s.click(/^Tiếp tục$/, 900);
    await walkTo(s, 'Hiệu chuẩn');
    const g2 = await s.box('goc-tem-3');
    await check('HC-22 nháp: tải lại ứng dụng, "Tiếp tục" giữ góc đã kéo và yêu cầu xác nhận lại tem', resume && Math.abs((g2.x - g.x) + 15) < 6 && (await s.btn(/^Xác nhận tem$/).count()) > 0, `${resume} dx=${(g2.x - g.x).toFixed(1)}`);
    await s.click(/^Hủy chỉnh nhãn$/, 900);
    await s.b.close();
  }

  // ===== NS. Chụp mới: không có tem / tem không dùng được, nhập tay khi không hiệu chuẩn =====
  if (want('ns')) {
    const s = await session();
    await s.go('/guided-capture?woundId=w-3&lanKham=moi', 2500);
    await s.click(/^Mở camera$/, 1500);
    let on = false;
    for (let i = 0; i < 30 && !on; i++) { await s.p.waitForTimeout(500); on = (await s.btn(/^Chụp ảnh$/).count()) > 0; }
    if (on) { await s.click(/^Chụp ảnh$/, 3500); await quaBoAnh(s.p); }
    await walkTo(s, 'Hiệu chuẩn');
    await check('NS-01 chụp mới: Hiệu chuẩn có "Không có tem / Không sử dụng được" và "Chụp lại"', (await s.step()) === 'Hiệu chuẩn' && (await s.has('khong-co-tem')) && (await s.has('chup-lai-tem')));
    await s.click(/^Không có tem \/ Không sử dụng được$/, 400);
    await s.shot('hc-12-chon-ly-do');
    await s.click(/^Tem không sử dụng được$/, 900);
    await check('NS-02 chọn "Tem không sử dụng được": tiếp tục được, sang Chọn vết', (await s.step()) === 'Chọn điểm trên vết');
    await walkTo(s, 'Chiều dài');
    const nc = await s.text('chua-hieu-chuan');
    await check('NS-03 bước Chiều dài không có tem: không quy đổi, ghi rõ chỉ nhập tay; vẫn đặt được đường', /Tem không sử dụng được: chỉ nhập số đo thủ công/.test(nc) && !(await s.has('uoc-tinh-tem')), nc);
    await s.tapAt('anh-duong-dai', 0.35, 0.5); await s.tapAt('anh-duong-dai', 0.6, 0.5);
    await s.p.getByLabel(/Dài đo thực tế/).last().fill('3,5');
    await s.p.waitForTimeout(300);
    await s.p.getByText('Thước đo trên vết thương', { exact: true }).last().click();
    await s.shot('hc-13-khong-hieu-chuan-nhap-tay');
    await s.click(/^Xác nhận đường dài$/, 800);
    await walkTo(s, 'Xem lại', 8);
    await check('NS-04 Xem lại: "Không hiệu chuẩn · Tem không sử dụng được"', /Không hiệu chuẩn · Tem không sử dụng được/.test(await s.text('dong-hieu-chuan')), await s.text('dong-hieu-chuan'));
    await s.click(/^Chỉ lưu ảnh$/, 2500);
    const d = await s.store();
    const im = d.images.filter((i) => i.woundId === 'w-3').sort((a, b) => (b.capturedAt || '').localeCompare(a.capturedAt || ''))[0];
    await check('NS-05 lưu: trạng thái 1 (chưa hiệu chuẩn, lý do "unusable"), không có ước tính, số đo tay 3,5 cm giữ riêng, đường đo vẫn lưu',
      im?.stamp?.status === 'none' && im.stamp.noStampReason === 'unusable' && !im.stampEstimate && im.dims?.lengthCm === 3.5 && !!im.lines?.length, JSON.stringify({ id: im?.id, s: im?.stamp?.status, r: im?.stamp?.noStampReason, e: im?.stampEstimate, d: im?.dims }));
    await s.b.close();
  }

  // ===== DG. Tab Đánh giá: lần khám mới nhất chưa có số đo =====
  if (want('dg')) {
    const s = await session('bacsi', 390, 844, `
  d.images = d.images.concat([{ ...d.images.find((i) => i.id === 'IMG9301'), id: 'IMG9399', visitId: 'V-OPEN', captureDate: '2026-12-10', uploadDate: '2026-12-10', areaCm2: null, status: 'unlabeled', measureMethod: undefined }]);
  d.visits = (d.visits || []).concat([{ id: 'V-OPEN', patientId: 'p-3', code: 'LK04', startedAt: '2026-12-10T08:50:00.000Z', startedBy: 'u-bs1' }]);`);
    await s.go('/wounds/w-4?the=danh-gia');
    const cur = await s.text('chi-so-hien-tai'), note = await s.text('kham-moi-chua-do');
    await check('DG-01 nhãn "Lần đo gần nhất", "So với lần đo trước", "So với lần đo đầu"', /Lần đo gần nhất/.test(cur) && /So với lần đo trước/.test(await s.text('chi-so-lan-truoc')) && /So với lần đo đầu/.test(await s.text('chi-so-lan-dau')));
    await check('DG-02 lần khám mới nhất (LK04) chưa đo: ghi rõ, số liệu là lần đo ngày khác, có ngày đo', /LK04/.test(note) && /chưa có số đo/.test(note) && /Số liệu trên là lần đo ngày \d\d\/\d\d\/2026/.test(note) && /\d\d\/\d\d\/2026/.test(cur), `${cur} | ${note}`);
    await check('DG-03 so với lần đo trước chỉ từ hai số đo đã xác nhận (bỏ qua lần khám chưa đo), thiếu thì "Chưa đủ dữ liệu", không ghi 0', /Chưa đủ dữ liệu|[-+]?\d/.test(await s.text('chi-so-lan-truoc')) && !/\b0 ?%/.test(await s.text('chi-so-lan-truoc')), await s.text('chi-so-lan-truoc'));
    await s.shot('dg-01-lan-kham-chua-do', 'tom-tat-dien-tich');
    await s.b.close();
  }

  // ===== AB. Ảnh bìa thẻ vết: ngang, dọc, vuông =====
  if (want('ab')) {
    const s = await session();
    for (const [name, ratio] of [['ngang', 16 / 9], ['doc', 9 / 16], ['vuong', 1]]) {
      await s.patch(`d.images = d.images.map((i) => i.patientId === 'p-3' ? { ...i, uri: '${BASE}/kt-anh/${name}.png', demoAsset: undefined } : i); return d;`);
      await s.go('/patients/p-3', 2200);
      const frame = s.p.locator('[data-testid="khung-anh-dai-dien"]:visible').first();
      const r = await frame.evaluate((el) => {
        const img = el.querySelector('img'); const fb = el.getBoundingClientRect();
        const cs = img ? getComputedStyle(img) : null;
        const lab = el.parentElement?.querySelector('[data-testid="nguon-anh-dai-dien"]')?.getBoundingClientRect();
        return { fit: cs?.objectFit, nat: img ? img.naturalWidth / img.naturalHeight : 0, fw: fb.width, fh: fb.height, fb: fb.bottom, lt: lab ? lab.top : null };
      });
      await check(`AB-${name} ảnh bìa ${name}: khung 16:10, contain, ảnh gốc tỷ lệ ${ratio.toFixed(2)} không méo, nhãn nguồn nằm dưới khung (không đè ảnh)`,
        Math.abs(r.fw / r.fh - 1.6) < 0.03 && r.fit === 'contain' && Math.abs(r.nat - ratio) < 0.02 && r.lt !== null && r.lt >= r.fb - 0.5, JSON.stringify(r));
      await frame.locator('xpath=..').screenshot({ path: path.join(SHOTS, `ab-anh-bia-${name}.png`) });
    }
    await s.b.close();
  }

  // ===== LP. Lịch phác đồ: chú giải đủ trạng thái, chạm ngày xem chi tiết =====
  if (want('lp')) {
    const s = await session();
    await s.go('/wounds/w-4?the=phac-do', 2200);
    const hasLegend = await s.has('chu-giai-lich-tuan');
    await s.click(/^Xem đủ chú giải$/, 400);
    const n = await s.p.locator('[data-testid^="chu-giai-"]:visible').count();
    const days = s.p.locator('[data-testid^="ngay-lich-"]:visible');
    const nd = await days.count();
    if (nd) { await days.nth(Math.min(2, nd - 1)).click(); await s.p.waitForTimeout(400); }
    await check('LP-01 lịch tuần: chú giải, "Xem đủ chú giải" hiện đủ 10 trạng thái, chạm ngày hiện chi tiết', hasLegend && n >= 11 && nd === 7 && (await s.has('chi-tiet-ngay')), `chú giải ${n - 1} · ngày ${nd} · ${await s.text('chi-tiet-ngay')}`);
    await s.shot('lp-01-lich-tuan', 'lich-tuan');
    await s.b.close();
  }

  // ===== XO. So sánh ảnh: xoay 90°, 180°, 270° =====
  if (want('xo')) {
    const s = await session();
    for (const R of [90, 180, 270]) {
      await s.patch(`d.images = d.images.map((i) => i.id === 'IMG9301' ? { ...i, head: { deg: ${R}, source: 'doctor', at: 't', by: 'u-bs1' } } : i.id === 'IMG9303' ? { ...i, head: { deg: 0, source: 'doctor', at: 't', by: 'u-bs1' } } : i); return d;`);
      await s.go('/compare/w-4?truoc=IMG9301&sau=IMG9303', 2200);
      const r = await s.tid('khung-anh-sau').evaluate((el) => {
        const ib = el.getBoundingClientRect(), ob = el.parentElement.getBoundingClientRect();
        const img = el.querySelector('img')?.getBoundingClientRect(), svg = el.querySelector('svg')?.getBoundingClientRect();
        const card = el.closest('[data-testid="anh-sau"]')?.getBoundingClientRect();
        return { inside: ib.left >= ob.left - 1 && ib.right <= ob.right + 1 && ib.top >= ob.top - 1 && ib.bottom <= ob.bottom + 1, inCard: card ? ob.left >= card.left - 1 && ob.right <= card.right + 1 : false,
          sameOverlay: img && svg ? Math.abs(img.left - svg.left) < 1.5 && Math.abs(img.top - svg.top) < 1.5 && Math.abs(img.width - svg.width) < 1.5 && Math.abs(img.height - svg.height) < 1.5 : 'không có lớp phủ' };
      });
      const txt = await s.text('can-huong-dau');
      await check(`XO-${R} xoay ${R}°: ảnh "Sau" nằm trọn trong khung và thẻ, lớp phủ trùng ảnh, trang không tràn ngang`,
        new RegExp(`xoay ${R}°`).test(txt) && r.inside && r.inCard && r.sameOverlay !== false && (await s.overflow()) <= 1, `${txt} ${JSON.stringify(r)}`);
      await s.shot(`xo-so-sanh-xoay-${R}`);
    }
    await s.b.close();
  }

  // ===== VT. Ba vai trò, ba cỡ màn sau FONT_SCALE 1,0 =====
  if (want('vt')) {
    for (const [W, H] of [[360, 800], [390, 844], [430, 932]]) {
      for (const [role, user] of [['bac-si', 'bacsi'], ['benh-nhan', 'benhnhan'], ['quan-tri', 'quantri']]) {
        const s = await session(user, W, H);
        await s.go('/', 2200);
        const of = await s.overflow();
        const clipped = await s.p.evaluate(() => [...document.querySelectorAll('div[dir="auto"], span')].filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow === 'hidden' && !e.textContent.includes('…') && e.clientWidth > 0 && !getComputedStyle(e).webkitLineClamp?.match(/\d/)).length);
        await check(`VT-${role}-${W} trang chủ ${role} ${W} × ${H}: không tràn ngang`, of <= 1, `tràn ${of}px · ${clipped} phần tử cắt chữ không có dấu …`);
        await s.shot(`vt-${role}-${W}`);
        await s.b.close();
      }
    }
  }

  const ok = results.filter((r) => r.ok).length;
  console.log(`\n${ok}/${results.length} đạt`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  process.exit(ok === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
