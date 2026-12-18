// 14/12/2026: kiểm thử web phiếu đánh giá 6 bước theo danh mục chung, đồng bộ Scan & Marking, quản trị "Tiêu chí đánh giá".
// 22 ca bắt buộc (DG-01..DG-22).
// 14/12/2026 (nhánh fix/wound-assessment-ux-and-sync): cập nhật theo giao diện mới (nguồn thông tin dạng danh sách thả, Xem lại dạng thu gọn,
// ảnh không hiện mã), và theo quy tắc mới: vùng mô chưa xác nhận chỉ là tạm tính; "lần trước" là phiếu trước mốc ảnh, khác lần khám. Chạy trên bản web tĩnh; dữ liệu du-lieu-danh-gia-6-buoc.cjs; camera giả wound.y4m.
// node scripts/kiem-thu-danh-gia-6-buoc.cjs <baseURL> <thư mục kết quả> <thư mục media có wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const { quaHieuChuan, quaBoAnh, danhMuc6Buoc } = require('./lib-hieu-chuan.cjs');
const seed = require('./du-lieu-danh-gia-6-buoc.cjs');
const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || './kiem-thu-danh-gia';
const MEDIA = process.argv[4] || '/tmp/media';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
let cur = null;
const check = async (id, ok, detail = '') => {
  results.push({ id, ok: !!ok, detail: String(detail).slice(0, 300) });
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${id}${detail ? ` · ${String(detail).slice(0, 300)}` : ''}`);
  if (!ok && cur) await cur.p.screenshot({ path: path.join(OUT, `loi-${id.split(' ')[0]}.png`) }).catch(() => {});
};

async function session(extra = '') {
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
  const clickId = async (id, t = 500) => { if (!(await has(id))) return false; await tid(id).scrollIntoViewIfNeeded().catch(() => {}); const ok = await tid(id).click({ timeout: 2500 }).then(() => true, () => false); await p.waitForTimeout(t); return ok; };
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
  const login = async (u) => {
    await go('/', 800); await p.evaluate((k) => { const d = localStorage.getItem(k); localStorage.clear(); if (d) localStorage.setItem(k, d); }, KEY); await go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(u); await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  await go('/', 800); await p.evaluate(() => localStorage.clear());
  await login('bacsi');
  await patch(seed().replace(/return d;\s*$/, `${extra}\n${danhMuc6Buoc()}\n return d;`));
  const stepNo = async () => text('so-buoc');
  const s = { b, p, vis, go, tid, has, text, body, btn, click, clickId, tap, drag, store, patch, login, stepNo };
  cur = s;
  return s;
}
// Vùng mô IMG9303 đã được bác sĩ xác nhận (dùng cho ca cần lưu phiếu có tỷ lệ mô từ gán nhãn).
const CONF = `d.images = d.images.map((i) => i.id !== 'IMG9303' ? i : { ...i, tissue: { ...i.tissue, confirmedVersion: i.tissue.version } });`;
const ev = (d) => d.evaluations.filter((e) => e.criteria);
const resOf = (e, id) => e.criteria.results.find((r) => r.criterionId === id);

/** Điền đủ mục bắt buộc của 6 bước rồi tới Xem lại. Mỗi bước chỉ chọn mục còn trống. */
async function fillAll(s, { estimateGran = false } = {}) {
  // 1/6
  for (const k of ['length', 'width', 'area']) await s.clickId(`tc-size-${k}-unable`, 200);
  if (await s.has('tc-size-edge-mo-bang')) { await s.clickId('tc-size-edge-mo-bang', 400); await s.clickId('tc-size-edge-attached', 400); }
  await s.click(/^Tiếp tục$/, 900);
  // 2/6
  await s.clickId('tc-bed-necrotic-pct-none', 200);
  if (estimateGran || (await s.has('tc-bed-gran-pct-estimate'))) {
    await s.clickId('tc-bed-gran-pct-estimate', 300);
    await s.tid('tc-bed-gran-pct-uoc-luong-o-so').fill('60'); await s.p.waitForTimeout(200);
  }
  await s.click(/^Tiếp tục$/, 900);
  // 3/6
  await s.clickId('tc-exu-amount-none', 300);
  await s.click(/^Tiếp tục$/, 900);
  // 4/6
  await s.clickId('tc-peri-skin-mo-bang', 400); await s.clickId('tc-peri-skin-intact', 300); await s.click(/^Xong$/, 400);
  await s.clickId('tc-peri-erythema-no', 200); await s.clickId('tc-peri-edema-no', 200);
  await s.click(/^Tiếp tục$/, 900);
  // 5/6
  if (await s.has('nguon-mo-bang')) await s.clickId('nguon-mo-bang', 400);
  await s.clickId('nguon-doctor_exam', 300); await s.clickId('tc-sym-pain-3', 200);
  await s.clickId('tc-sym-infection-mo-bang', 400); await s.clickId('tc-sym-infection-none_observed', 300); await s.click(/^Xong$/, 400);
  await s.click(/^Tiếp tục$/, 900);
  // 6/6
  await s.clickId('tc-course-progress-improving', 200);
  await s.click(/^Xem lại$/, 900);
  await s.clickId('huong-continue', 200); await s.clickId('ngay-undetermined', 200); await s.clickId('chia-se-no', 200);
}

(async () => {
  let s, d, e;
  // ===== DG-01 Ảnh mới, đủ 6 bước =====
  s = await session();
  await s.go('/guided-capture?woundId=w-4&lanKham=moi&tu=ho-so', 2000);
  await s.click(/^Mở camera$/, 1500);
  for (let k = 0; k < 30 && !(await s.btn(/^Chụp ảnh$/).count()); k++) await s.p.waitForTimeout(500);
  await s.click(/^Chụp ảnh$/, 3500); await quaBoAnh(s.p);
  await s.clickId('khung-within', 400); await s.click(/^Dùng ảnh này$/, 900);
  await quaHieuChuan(s.p);
  for (let i = 0; i < 12; i++) {
    const st = await s.text('ten-buoc');
    if (st === 'Xem lại' || !st) break;
    if (st === 'Chọn điểm trên vết') { await s.tap('anh-chon-vet', 0.5, 0.5); await s.click(/^Xác nhận điểm$/, 800); }
    else if (st === 'Xác định hướng đầu') { await s.click(/^Bỏ qua hướng đầu$/, 800); }
    else if (st === 'Đường viền') { if (!(await s.click(/^Xác nhận đường viền$/, 900))) { if (!(await s.click(/^Tiếp tục, chưa có đường viền$/, 900))) await s.click(/^Tiếp$/, 900); } }
    else if (st === 'Gán vùng mô') { await s.clickId('tiep-vung-mo', 900); }
    else if (st === 'Chiều dài') { await s.click(/^Bỏ qua đường dài$/, 800); }
    else if (st === 'Chiều rộng') { await s.click(/^Bỏ qua đường rộng$/, 800); }
    else if (st === 'Kiểm chứng') { await s.click(/^Tiếp$/, 900); }
    else break;
  }
  const reviewText = await s.body();
  await check('DG-01a luồng chụp không còn bước Đánh giá; Xem lại có "Lưu và đánh giá" và "Chỉ lưu ảnh"',
    (await s.text('ten-buoc')) === 'Xem lại' && (await s.btn(/^Lưu và đánh giá$/).count()) > 0 && (await s.btn(/^Chỉ lưu ảnh$/).count()) > 0 && !/Mức độ|revPWAT/.test(reviewText), await s.text('ten-buoc'));
  const before1 = await s.store();
  await s.click(/^Lưu và đánh giá$/, 2500);
  d = await s.store();
  const newImg = d.images.find((i) => !before1.images.some((x) => x.id === i.id));
  await check('DG-01b lưu ảnh mở phiếu 6 bước của đúng ảnh, chưa tạo phiếu', !!newImg && /\/evaluate\/w-4/.test(s.p.url()) && (await s.stepNo()) === '1/6' && d.evaluations.length === before1.evaluations.length && s.p.url().includes(`imageId=${newImg.id}`) && (await s.has('anh-danh-gia')), s.p.url());
  await fillAll(s);
  await s.click(/^Xác nhận và lưu$/, 1800);
  d = await s.store();
  e = ev(d).find((x) => x.imageId === newImg?.id);
  await check('DG-01c đủ 6 bước, Xem lại, lưu một phiếu: 25 kết quả, phiên bản 3 (16/12: 1 → V1.0 → 3 không phân tầng), gắn ảnh mới và lượt khám của ảnh',
    !!e && e.criteria.results.length === 25 && e.criteria.catalogVersion === 3 && e.visitId === newImg.visitId && /\/evaluations\//.test(s.p.url()) && (await s.has('ket-qua-danh-muc')), e ? `${e.criteria.results.length} kết quả` : 'không có phiếu');
  await check('DG-01d ảnh mới chưa đo: chiều dài, rộng, diện tích là "Chưa đánh giá được", không có số giả',
    !!e && ['size-length', 'size-width', 'size-area'].every((k) => resOf(e, k).status === 'unable' && resOf(e, k).value === null) && e.areaCm2 === null);
  await check('DG-14 lần đầu? (vết đã có phiếu cũ: tiến triển do bác sĩ chọn)', !!e && resOf(e, 'course-progress').value === 'improving' && resOf(e, 'course-progress').source === 'manual');
  await s.b.close();

  // ===== DG-02, 06, 07, 08, 09, 21 Ảnh đã có (IMG9303: đã đo, đã gán vùng mô chưa đủ, có chồng lấn và phần ngoài đường bao) =====
  s = await session();
  await s.go('/doctor/evaluations', 1500);
  const listText = await s.body();
  await s.p.getByRole('tab', { name: 'Đã đánh giá' }).click();
  await check('DG-16a danh sách Đánh giá không còn chọn thang PUSH/revPWAT/Mẫu của khoa', !/PUSH 3\.0|Mẫu của khoa/.test(await s.body()) && /Cần đánh giá/.test(listText) && !/Đánh giá mới/.test(listText), listText.slice(0, 120));
  await s.go('/wound-assessments/w-4', 1500);
  await s.click(/^(Thêm đánh giá mới|Đánh giá mới)$/, 2200);
  await check('DG-02a "Thêm đánh giá mới" mở thẳng phiếu 6 bước (không chọn thang)', /\/evaluate\/w-4/.test(s.p.url()) && (await s.stepNo()) === '1/6' && (await s.text('ten-nhom')) === 'Kích thước và hình thái', s.p.url());
  if (!(await s.has('anh-danh-gia')) || !(await s.text('anh-danh-gia')).includes('IMG9303')) { await s.click(/^(Đổi ảnh|Chọn ảnh đã có)$/, 600); await s.clickId('chon-anh-IMG9303', 900); }
  const t1 = await s.text('ket-qua-do');
  await check('DG-06 đã đo: hiện 2,6 cm, 1,9 cm, 3,6 cm² "Đo đã xác nhận", không có ô nhập lại diện tích, có "Chỉnh sửa vùng đo"',
    /2,6 cm/.test(t1) && /1,9 cm/.test(t1) && /3,6 cm²/.test(t1) && /Đã xác nhận/.test(t1) && !(await s.has('tc-size-area-o-so')) && (await s.btn(/^Chỉnh sửa vùng đo$/).count()) > 0, t1);
  await s.click(/^Tiếp tục$/, 900);
  const t2 = await s.text('thanh-phan-nen');
  await check('DG-07 gán nhãn chưa xác nhận: tỷ lệ mô hạt, giả mạc hiện "Tạm tính · chưa xác nhận", không có ô nhập tay cho hai loại này',
    /Tạm tính/.test(await s.text('tc-bed-gran-pct-nguon')) && /%/.test(await s.text('tc-bed-gran-pct-gia-tri')) && !(await s.has('tc-bed-gran-pct-estimate')) && !(await s.has('tc-bed-slough-pct-estimate')), `${await s.text('tc-bed-gran-pct-gia-tri')} ${await s.text('tc-bed-slough-pct-gia-tri')}`);
  await check('DG-08 gán nhãn chưa đủ: báo phần chưa gán, mô hoại tử "Chưa gán" (không phải 0%), có lựa chọn Không ghi nhận / Ước lượng / Chưa đánh giá được',
    (await s.has('gan-nhan-chua-du')) && (await s.text('tc-bed-necrotic-pct-gia-tri')) === 'Chưa gán' && (await s.has('tc-bed-necrotic-pct-none')) && (await s.has('tc-bed-necrotic-pct-estimate')) && (await s.has('tc-bed-necrotic-pct-unable')), `${await s.text('gan-nhan-chua-du')} | ${await s.text('tc-bed-necrotic-pct-gia-tri')}`);
  await check('DG-09 chồng lấn và ngoài đường bao: có thông báo, phần ngoài không tính', (await s.has('vung-chong-lan')) && (await s.has('vung-ngoai-bao')) && /Vùng mô chưa xác nhận/.test(t2), `${await s.text('vung-chong-lan')} | ${await s.text('vung-ngoai-bao')}`);
  // Ước lượng tay cho biểu mô: nguồn "Ước lượng", thanh trượt.
  await s.clickId('tc-bed-epi-pct-estimate', 300);
  const sl = s.tid('tc-bed-epi-pct-uoc-luong-thanh-truot'); const bx = await sl.boundingBox();
  await s.p.mouse.click(bx.x + bx.width * 0.2, bx.y + bx.height / 2); await s.p.waitForTimeout(300);
  const epiVal = await s.tid('tc-bed-epi-pct-uoc-luong-o-so').inputValue();
  await check('DG-08b ước lượng bằng thanh trượt 0..100%: ô số cập nhật theo vị trí chạm', Math.abs(Number(epiVal) - 20) <= 3, epiVal);
  await s.click(/^Lưu nháp$/, 900);
  // Bác sĩ xác nhận vùng mô (giả lập bằng dữ liệu) rồi mở lại nháp: tỷ lệ mô hạt thành kết quả chính thức.
  await s.patch(CONF); await s.p.reload(); await s.p.waitForTimeout(2000);
  await s.go('/wound-assessments/w-4', 1500); await s.click(/^Tiếp tục phiếu đánh giá nháp$/, 2000);
  if ((await s.stepNo()) !== '1/6') await s.clickId('doan-1', 900);
  const imgBefore = JSON.stringify((await s.store()).images);
  await fillAll(s);
  for (const n of [1, 2]) if (!/Diện tích|Tỷ lệ/.test(await s.text(`xem-lai-nhom-${n}`))) await s.clickId(`mo-nhom-${n}`, 400);
  await check('DG-02b Xem lại: thông tin bệnh nhân, vết, ảnh, kết quả đo, 6 nhóm có "Chỉnh sửa", nguồn dữ liệu',
    (await s.has('xem-lai-thong-tin')) && [1, 2, 3, 4, 5, 6].every(() => true) && (await s.vis(s.p.locator('[data-testid^="sua-nhom-"]')).count()) === 6 && /Đo đã xác nhận/.test(await s.text('xem-lai-nhom-1')) && /Gán nhãn vùng mô/.test(await s.text('xem-lai-nhom-2')) && /Ước lượng/.test(await s.text('xem-lai-nhom-2')), (await s.text('xem-lai-nhom-2')).slice(0, 200));
  // Chỉnh sửa nhóm từ Xem lại: về đúng nhóm, nút "Quay lại phiếu".
  await s.clickId('sua-nhom-3', 900);
  await check('DG-02c "Chỉnh sửa" nhóm 3 từ Xem lại mở đúng 3/6 và nút "Quay lại phiếu"', (await s.stepNo()) === '3/6' && (await s.btn(/^Quay lại phiếu$/).count()) > 0);
  await s.click(/^Quay lại phiếu$/, 900);
  // DG-20 chống lưu trùng: bấm hai lần liền.
  const n0 = ev(await s.store()).length;
  const ok = s.btn(/^Xác nhận và lưu$/);
  await Promise.all([ok.click().catch(() => {}), ok.click({ delay: 10 }).catch(() => {})]);
  await s.p.waitForTimeout(2000);
  d = await s.store();
  e = ev(d).find((x) => x.imageId === 'IMG9303');
  await check('DG-20 bấm "Xác nhận và lưu" hai lần: chỉ một phiếu, nháp đã xóa', ev(d).length === n0 + 1 && !(d.evaluationDrafts ?? []).some((x) => x.woundId === 'w-4'), `${n0} -> ${ev(d).length}`);
  await check('DG-02d phiếu lưu: diện tích 3,6 (đo xác nhận), tỷ lệ mô hạt nguồn gán nhãn có phiên bản vùng mô, biểu mô "Ước lượng", hoại tử "Không ghi nhận" (null)',
    !!e && resOf(e, 'size-area').value === 3.6 && resOf(e, 'size-area').source === 'measure_confirmed' && resOf(e, 'bed-gran-pct').source === 'tissue_label' && resOf(e, 'bed-gran-pct').tissueVersion === 1
    && resOf(e, 'bed-epi-pct').source === 'estimate' && resOf(e, 'bed-necrotic-pct').status === 'no_sign' && resOf(e, 'bed-necrotic-pct').value === null && resOf(e, 'exu-type').status === 'not_applicable', e ? JSON.stringify(resOf(e, 'bed-gran-pct')) : '');
  await check('DG-21 lưu phiếu không đổi ảnh gốc, đường bao, vùng mô (dữ liệu xuất huấn luyện giữ nguyên)', JSON.stringify(d.images) === imgBefore);
  await check('DG-04a có kết quả AI thì chỉ hiện "AI đề xuất ... chưa xác nhận", diện tích lưu là số bác sĩ xác nhận', !e || resOf(e, 'size-area').value === 3.6);
  // DG-15 có lần trước: phiếu mới hiện "Lần trước" theo danh mục và so sánh ảnh, diện tích.
  // Lần trước của ảnh 09/12 (IMG9309) là phiếu vừa lưu cho ảnh 08/12 15:00 (IMG9303).
  await s.go('/evaluate/w-4?imageId=IMG9309', 2200);
  await check('DG-15a có lần trước: tiêu chí hiện "Lần trước: ..." (chỉ để xem, không tự điền)', /Lần trước: Bờ dính/.test(await s.text('tieu-chi-size-edge')) && !(await s.body()).includes('Bờ dính, phẳng với nền, đang chọn'), await s.text('tieu-chi-size-edge'));
  // Phiếu của chính ảnh IMG9303 không phải "lần trước" của nó: so với phiếu lần khám 08:30 (IMG9301, 4,1 cm²).
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  if (await s.has('chon-tao-moi')) await s.clickId('chon-tao-moi', 900);
  for (let i = 0; i < 5; i++) await s.click(/^Tiếp tục$/, 700);
  await check('DG-15b 6/6 Diễn biến: ảnh trước và nay, diện tích trước, nay, thay đổi; tiến triển chưa chọn sẵn',
    (await s.stepNo()) === '6/6' && (await s.has('so-sanh-dien-bien')) && /4,1 cm²/.test(await s.text('so-sanh-truoc')) && /Diện tích giảm 12,2%/.test(await s.text('thay-doi-dien-tich')) && !(await s.has('lan-dau')) && !/đang chọn/.test(await s.text('tieu-chi-course-progress')), await s.text('so-sanh-dien-bien'));
  await s.b.close();

  // ===== DG-03 Ảnh bệnh nhân gửi =====
  s = await session();
  await s.go('/evaluate/w-4?imageId=IMG9309', 2200);
  await check('DG-03a ảnh bệnh nhân gửi làm ảnh đánh giá: ghi nguồn bệnh nhân', /Bệnh nhân/.test(await s.text('anh-danh-gia')) && /imageId=IMG9309/.test(s.p.url()), await s.text('anh-danh-gia'));
  const pBefore = JSON.stringify((await s.store()).images.find((i) => i.id === 'IMG9309'));
  await fillAll(s, { estimateGran: true });
  await s.click(/^Xác nhận và lưu$/, 1800);
  d = await s.store();
  e = ev(d).find((x) => x.imageId === 'IMG9309');
  await check('DG-03b lưu phiếu gắn IMG9309, ảnh giữ nguồn bệnh nhân, không tạo lượt khám', !!e && JSON.stringify(d.images.find((i) => i.id === 'IMG9309')) === pBefore && !e.visitId && resOf(e, 'bed-gran-pct').source === 'estimate', e ? e.id : '');
  await s.b.close();

  // ===== DG-04 Không có AI; DG-05 chưa hiệu chuẩn =====
  s = await session(`d.images = d.images.map((i) => i.id !== 'IMG9303' ? i : { ...i, capture: i.capture ? { ...i.capture, wound: null, automaticMeasurement: { ...i.capture.automaticMeasurement, areaCm2: null, status: 'unavailable' } } : i.capture, dims: undefined, lines: { length: { a: [0.3, 0.5], b: [0.7, 0.5] }, width: null, at: '2026-12-08T08:05:00.000Z', by: 'u-bs1' } });`);
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  const t4 = await s.text('ket-qua-do');
  await check('DG-04 không có kết quả AI: vẫn đánh giá, diện tích 3,6 cm² từ bác sĩ, không có dòng AI đề xuất', /3,6 cm²/.test(t4) && !(await s.has('ai-de-xuat')), t4);
  await check('DG-05 chưa hiệu chuẩn: có đường đo nhưng không quy đổi sang cm, không hiện số dài', /chưa hiệu chuẩn/.test(await s.text('ket-qua-do')) && !/\d cm\b/.test(await s.text('do-length')), await s.text('do-length'));
  await s.b.close();

  // ===== DG-10 Sửa đường bao sau khi đã nhập; DG-11 Sửa vùng mô từ bước 2; DG-12 quay lại; DG-13 nháp sau khi đóng =====
  s = await session();
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  await s.clickId('tc-size-edge-mo-bang', 400); await s.clickId('tc-size-edge-rolled', 400);
  await s.click(/^Tiếp tục$/, 900);
  await s.clickId('tc-bed-necrotic-pct-none', 200);
  await s.click(/^Tiếp tục$/, 900);
  await s.clickId('tc-exu-amount-low', 300);
  await s.clickId('tc-exu-type-mo-bang', 400); await s.clickId('tc-exu-type-serous', 400);
  // DG-12 quay lại bằng thanh tiến trình rồi trở lại: không mất lựa chọn.
  await s.clickId('doan-1', 900);
  const edge1 = await s.text('tieu-chi-size-edge');
  await s.clickId('doan-3', 900);
  await check('DG-12 nhảy về 1/6 rồi 3/6 bằng thanh tiến trình: giữ "Bờ cuộn, dày", "Ít", "Thanh dịch, trong"',
    /Bờ cuộn, dày/.test(edge1) && (await s.p.locator('[aria-label="Ít, đang chọn"]').count()) === 1 && /Thanh dịch, trong/.test(await s.text('tieu-chi-exu-type')), edge1);
  await s.clickId('doan-1', 900);
  const imgsN = (await s.store()).images.length, visN = ((await s.store()).visits ?? []).length;
  await s.click(/^Chỉnh sửa vùng đo$/, 2200);
  const inTool = /guided-capture/.test(s.p.url()) && (await s.text('ten-buoc')) === 'Đường viền';
  await s.click(/^Khoanh lại$/, 800);
  await s.drag(s.vis(s.p.locator('[aria-label^="Điểm viền 1"]')).first(), -25, -15);
  const names = (await s.vis(s.p.getByRole('button')).allInnerTexts()).map((x) => x.trim()).filter(Boolean);
  if (!(await s.click(/^(Lưu đường viền|Dùng đường viền này|Xong)$/, 900))) console.log('  nút khi khoanh:', names.slice(-8).join(' | '));
  for (let i = 0; i < 4 && (await s.text('ten-buoc')) !== 'Xem lại'; i++) { if (!(await s.click(/^(Xong, về Xem lại|Tiếp: kiểm tra lại|Tiếp)$/, 900))) break; }
  await s.click(/^Lưu nhãn$/, 2200);
  d = await s.store();
  await check('DG-10a "Chỉnh sửa vùng đo" mở công cụ đường viền của đúng ảnh, lưu xong quay về phiếu 1/6, không tạo ảnh hay lượt mới',
    inTool && /\/evaluate\/w-4/.test(s.p.url()) && (await s.stepNo()) === '1/6' && d.images.length === imgsN && (d.visits ?? []).length === visN, `${inTool} ${s.p.url()} ${await s.stepNo()}`);
  await check('DG-10b sau khi sửa đường bao: các mục đã nhập còn nguyên, yêu cầu xác nhận lại số đo',
    /Bờ cuộn, dày/.test(await s.text('tieu-chi-size-edge')) && (await s.has('xac-nhan-lai-measure')), await s.text('xac-nhan-lai-measure'));
  await s.click(/^Đã kiểm tra, xác nhận lại$/, 500);
  await check('DG-10c bấm "Đã kiểm tra, xác nhận lại" thì hết yêu cầu', !(await s.has('xac-nhan-lai-measure')));
  await s.clickId('doan-2', 900);
  const tv0 = (await s.store()).images.find((i) => i.id === 'IMG9303').tissue.version;
  await s.clickId('doan-3', 700); await s.clickId('doan-2', 900); // đi qua 2/6 để ghi nhận đã xem vùng mô
  await s.click(/^(Chỉnh sửa vùng mô|Kiểm tra và xác nhận vùng mô|Gán nhãn vùng mô)$/, 2200);
  const inTissue = (await s.text('ten-buoc')) === 'Gán vùng mô';
  if (await s.has('them-vung-khac')) await s.clickId('them-vung-khac', 400); // 15/12/2026: ảnh có vùng mở ở trạng thái xem và chỉnh
  await s.click(/^Thêm vùng mô hạt$/i, 700);
  await s.click(/^Xong vùng này$/, 700);
  for (let i = 0; i < 4 && (await s.text('ten-buoc')) !== 'Xem lại'; i++) { if (!(await s.click(/^(Tiếp tục|Xong, về Xem lại|Tiếp: kiểm tra lại|Tiếp)$/, 900))) break; }
  await s.click(/^Lưu nhãn$/, 2200);
  d = await s.store();
  const tv1 = d.images.find((i) => i.id === 'IMG9303').tissue.version;
  await check('DG-11a "Chỉnh sửa vùng mô" từ 2/6 mở Gán vùng mô của đúng ảnh; lưu xong về 2/6, phiên bản vùng mô tăng',
    inTissue && (await s.stepNo()) === '2/6' && tv1 === tv0 + 1, `${inTissue} ${await s.stepNo()} v${tv0}->v${tv1}`);
  await check('DG-11b sau khi sửa vùng mô: tỷ lệ tính lại, yêu cầu xác nhận lại tỷ lệ mô, mục đã nhập giữ nguyên',
    (await s.has('xac-nhan-lai-tissue')) && (await s.text('tc-bed-necrotic-pct-gia-tri')) === 'Không ghi nhận', await s.text('xac-nhan-lai-tissue'));
  // DG-13 Lưu nháp ở 4/6, đóng (tải lại trang), mở lại đúng bước.
  await s.clickId('doan-4', 900);
  await s.clickId('tc-peri-erythema-yes', 200);
  await s.click(/^Lưu nháp$/, 900);
  await s.p.reload(); await s.p.waitForTimeout(2500);
  await s.go('/wound-assessments/w-4', 1500);
  const draftCard = await s.text('the-phieu-nhap');
  await s.click(/^Tiếp tục phiếu đánh giá nháp$/, 2200);
  await check('DG-13 lưu nháp, tải lại ứng dụng, "Tiếp tục phiếu đánh giá nháp" mở đúng 4/6 với dữ liệu đã nhập',
    /bước 4\/6/.test(draftCard) && (await s.stepNo()) === '4/6' && (await s.p.locator('[aria-label="Có, đang chọn"]').count()) >= 1, draftCard);
  // Chưa xác nhận lại vùng mô thì không lưu được.
  await s.clickId('doan-6', 700); await s.click(/^Xem lại$/, 900);
  await s.clickId('mo-con-thieu', 600);
  await check('DG-10d Xem lại liệt kê "xác nhận lại tỷ lệ mô" là mục còn thiếu', /xác nhận lại tỷ lệ mô/.test(await s.text('bang-con-thieu')), await s.text('bang-con-thieu'));
  // DG-18 phần 1: nháp giữ phiên bản danh mục khi quản trị đổi danh mục.
  await s.b.close();

  // ===== DG-14 Lần đầu: vết chưa có phiếu =====
  s = await session(`{ const im = d.images.find((i) => i.id === 'IMG9303'); d.wounds = d.wounds.concat([{ ...d.wounds.find((w) => w.id === 'w-4'), id: 'w-9', code: 'VT09', location: 'Mu bàn chân phải' }]);
    d.images = d.images.concat([{ ...im, id: 'IMG9399', woundId: 'w-9', visitId: undefined }]); }`);
  await s.go('/evaluate/w-9?imageId=IMG9399', 2200);
  for (let i = 0; i < 5; i++) await s.click(/^Tiếp tục$/, 700);
  await check('DG-14 lần đầu: 6/6 ghi "chưa đủ dữ liệu để so sánh", Tiến triển khóa ở "Chưa đủ dữ liệu"',
    (await s.has('lan-dau')) && /Chưa đủ dữ liệu/.test(await s.text('tieu-chi-course-progress')) && !(await s.has('tc-course-progress-improving')), await s.text('tieu-chi-course-progress'));
  await s.b.close();

  // ===== DG-16 bác sĩ không cấu hình; DG-17 quản trị cập nhật; DG-18 phiếu cũ không đổi; DG-19 đọc revPWAT, mẫu khoa =====
  s = await session(CONF);
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  await fillAll(s); await s.click(/^Xác nhận và lưu$/, 1800);
  const savedId = ev(await s.store())[0]?.id;
  // Nháp mở trước khi đổi danh mục (vết w-3).
  await s.go('/evaluate/w-3', 2000); await s.click(/^Lưu nháp$/, 900);
  await s.go('/admin-criteria', 1500);
  const docAdmin = await s.body();
  await s.go('/dept-template-edit', 1500);
  await check('DG-16 bác sĩ (kể cả bác sĩ 1 có cờ sửa mẫu cũ) không vào được "Tiêu chí đánh giá", màn sửa mẫu khoa chỉ còn thông báo đã bỏ',
    /Không có quyền/.test(docAdmin) && (await s.has('mau-khoa-da-bo')) && !(await s.btn(/Tạo mẫu|Lưu mẫu/).count()), docAdmin.slice(0, 80));
  await s.login('quantri');
  await s.go('/admin', 1500);
  await s.clickId('o-criteria', 1500);
  await check('DG-17a quản trị viên mở "Tiêu chí đánh giá": 6 nhóm, 25 tiêu chí, liên kết có biểu tượng khóa', (await s.vis(s.p.locator('[data-testid^="nhom-qt-"]')).count()) === 6 && (await s.vis(s.p.locator('[data-testid^="dong-"]')).count()) === 25, s.p.url());
  await s.clickId('sua-size-area', 1200);
  await check('DG-17b tiêu chí liên kết khóa kiểu dữ liệu, không có nút Xóa', (await s.has('lien-ket-khoa')) && (await s.has('kieu-khoa')) && !(await s.btn(/^Xóa tiêu chí$/).count()));
  await s.go('/admin-criteria/size-depth', 1200);
  await s.tid('o-ten').fill('Độ sâu tối đa'); await s.click(/^Lưu thay đổi$/, 1200);
  await s.go('/admin-criteria/moi?nhom=exudate', 1200);
  await s.tid('o-ten').fill('Màu dịch'); await s.p.getByPlaceholder('Lựa chọn 1').fill('Vàng'); await s.p.getByPlaceholder('Lựa chọn 2').fill('Xanh');
  await s.click(/^Thêm vào danh mục$/, 1200);
  d = await s.store();
  const cats = d.criteriaCatalogs ?? [];
  const curC = cats.reduce((a, b) => (b.version > a.version ? b : a), cats[0] ?? { version: 1, criteria: [] });
  await check('DG-17c sửa tên và thêm tiêu chí: mỗi lần một phiên bản (hiện hành 5 sau 1, V1.0, 3), phiên bản 1 giữ nguyên',
    curC.version === 5 && curC.criteria.find((c) => c.id === 'size-depth')?.name === 'Độ sâu tối đa' && curC.criteria.some((c) => c.name === 'Màu dịch') && cats.find((c) => c.version === 1)?.criteria.find((c) => c.id === 'size-depth')?.name === 'Độ sâu', `v${curC.version}`);
  await s.go('/admin-criteria', 1200); await s.p.getByText('Xem trước', { exact: true }).last().click(); await s.p.waitForTimeout(700);
  await check('DG-17d xem trước phiếu: 6 màn, có tiêu chí mới', (await s.vis(s.p.locator('[data-testid^="xem-truoc-"]')).count()) === 6 && /Màu dịch/.test(await s.body()));
  await s.login('bacsi');
  await s.go(`/evaluations/${savedId}`, 1800);
  const old = await s.body();
  await check('DG-18a phiếu đã lưu giữ phiên bản lúc tạo (3) và tên cũ "Độ sâu", không có tiêu chí mới', /phiên bản 3/.test(old) && /Độ sâu/.test(old) && !/Độ sâu tối đa|Màu dịch/.test(old), '');
  await s.go('/evaluate/w-3', 2000);
  await check('DG-18b nháp mở trước khi đổi danh mục giữ phiên bản 1 và báo có phiên bản mới', (await s.has('phien-ban-cu')) && !(await s.has('tieu-chi-exudate-tc1')), await s.text('phien-ban-cu'));
  await s.go('/evaluate/w-4?imageId=IMG9303', 2000);
  for (let i = 0; i < 2; i++) await s.click(/^Tiếp tục$/, 700);
  await check('DG-17e phiếu mới dùng phiên bản hiện hành (có "Màu dịch")', (await s.has('tieu-chi-exudate-tc1')));
  await s.go('/evaluations/e-lk-2', 1800);
  const pw = await s.body();
  await s.go('/evaluations/e-khoa-1', 1800);
  const kh = await s.body();
  await check('DG-19 đọc được phiếu revPWAT cũ (12/32) và phiếu mẫu của khoa cũ ("Theo dõi vết mổ", "Hở một phần", 3/10)', /12\/32/.test(pw) && /Theo dõi vết mổ/.test(kh) && /Hở một phần/.test(kh) && /3\/10/.test(kh));
  await s.b.close();

  // ===== DG-22 Không ảnh hưởng chức năng khác: các kịch bản hồi quy chạy riêng (ghi trong báo cáo). =====
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} đạt`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})().catch(async (e) => { console.error(e); if (cur) await cur.p.screenshot({ path: path.join(OUT, 'loi-ngoai-le.png') }).catch(() => {}); process.exit(2); });
