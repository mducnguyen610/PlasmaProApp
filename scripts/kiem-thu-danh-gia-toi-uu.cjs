// 14/12/2026: kiểm thử web bổ sung cho nhánh fix/wound-assessment-ux-and-sync (tối ưu giao diện, sửa đồng bộ phiếu đánh giá 6 bước).
// Bổ sung cho scripts/kiem-thu-danh-gia-6-buoc.cjs (DG-01..22): thanh tiến trình, nút quay lại (đầu màn và nút lùi trình duyệt),
// nháp khi mở ảnh khác, đổi ảnh cùng và khác lần khám, ảnh lịch sử, hai ảnh một lần khám, vùng mô chưa xác nhận, ước lượng tay,
// mục còn thiếu, menu ⋯, trạng thái "Đã lưu", lỗi lưu, cuộn về đầu bước, bố cục 360x800, 390x844, 430x932.
// Chỉ chạy trên bản web tĩnh (Chromium). Không thay cho kiểm thử trên giả lập Android/iOS hay điện thoại thật.
// node scripts/kiem-thu-danh-gia-toi-uu.cjs <baseURL> <thư mục kết quả>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const { danhMuc6Buoc } = require('./lib-hieu-chuan.cjs');
const seed = require('./du-lieu-danh-gia-6-buoc.cjs');
const BASE = process.argv[2] || 'http://localhost:8092';
const OUT = process.argv[3] || './kiem-thu-danh-gia-toi-uu';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
let cur = null;
const check = async (id, ok, detail = '') => {
  results.push({ id, ok: !!ok, detail: String(detail).slice(0, 300) });
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${id}${detail ? ` · ${String(detail).slice(0, 300)}` : ''}`);
  if (!ok && cur) await cur.p.screenshot({ path: path.join(OUT, `loi-${id.split(' ')[0]}.png`) }).catch(() => {});
};
// Ảnh thứ hai của lần khám LK03 (V-3), 15:10; vùng mô IMG9303 đã xác nhận (tùy ca).
const SECOND = `{ const im = d.images.find((i) => i.id === 'IMG9303'); d.images = d.images.concat([{ ...im, id: 'IMG9355', demoAsset: 2, capturedAt: undefined, tissue: undefined, label: undefined, dims: undefined, lines: undefined, verification: undefined, areaCm2: null, status: 'unlabeled', measureMethod: undefined }]); }`;
const CONF = `d.images = d.images.map((i) => i.id !== 'IMG9303' ? i : { ...i, tissue: { ...i.tissue, confirmedVersion: i.tissue.version } });`;

async function session(extra = '', W = 390, H = 844) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: 'vi-VN' });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date('2026-12-10T09:30:00.000Z'));
  const dialogs = [];
  p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
  const vis = (l) => l.locator('visible=true');
  const go = async (url, t = 1800) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const text = async (id) => (await has(id)) ? (await tid(id).innerText()).replace(/\s+/g, ' ').trim() : '';
  const btn = (re) => vis(p.getByRole('button', { name: re })).last();
  const click = async (re, t = 700) => { const l = btn(re); if (await l.count()) { const ok = await l.click({ timeout: 2500 }).then(() => true, () => false); await p.waitForTimeout(t); return ok; } return false; };
  const clickId = async (id, t = 500) => { if (!(await has(id))) return false; await tid(id).scrollIntoViewIfNeeded().catch(() => {}); const ok = await tid(id).click({ timeout: 2500 }).then(() => true, () => false); await p.waitForTimeout(t); return ok; };
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d) ?? d)); }, [KEY, src]);
  const login = async (u) => {
    await go('/', 800); await p.evaluate(() => localStorage.clear()); await go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(u); await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  await login('bacsi');
  await patch(seed().replace(/return d;\s*$/, `${extra}\n${danhMuc6Buoc()}\n return d;`));
  await go('/', 1000);
  const stepNo = async () => (await has('so-buoc')) ? text('so-buoc') : (await text('ten-nhom'));
  const back = async (t = 1000) => { await vis(p.getByRole('button', { name: /^Quay lại$/ })).first().click(); await p.waitForTimeout(t); };
  const drafts = async () => ((await store()).evaluationDrafts ?? []).filter((x) => x.woundId === 'w-4');
  const s = { b, p, vis, go, tid, has, text, btn, click, clickId, store, patch, stepNo, back, drafts, dialogs };
  cur = s;
  return s;
}
const sheetPick = async (s, crit, code) => { if (await s.has(`tc-${crit}-mo-bang`)) { await s.clickId(`tc-${crit}-mo-bang`, 400); await s.clickId(`tc-${crit}-${code}`, 400); await s.click(/^Xong$/, 300); } else await s.clickId(`tc-${crit}-${code}`, 300); };

(async () => {
  let s, d;
  // ===== Điều hướng: thanh tiến trình, quay lại, cuộn =====
  s = await session();
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  await check('TU-01 mở phiếu: bước 1/6, chưa có "Đã lưu" khi chưa lưu lần nào', (await s.stepNo()) === '1/6' && !(await s.has('trang-thai-nhap')), await s.stepNo());
  await s.clickId('doan-4', 900);
  await check('TU-02 chạm đoạn 4 của thanh tiến trình: nhảy tới 4/6', (await s.stepNo()) === '4/6', await s.stepNo());
  await check('TU-03 rời bước thì tự lưu nháp: hiện "Đã lưu 16:30" (cùng ngày)', (await s.text('trang-thai-nhap')) === 'Đã lưu 16:30', await s.text('trang-thai-nhap'));
  await s.back();
  await check('TU-04 nút quay lại ở đầu màn trên 4/6: về 3/6, không rời màn', (await s.stepNo()) === '3/6' && /\/evaluate\//.test(s.p.url()), `${await s.stepNo()} ${s.p.url()}`);
  // Nút lùi của trình duyệt KHÔNG đi qua bộ chặn của React Navigation trên web (khác nút Back Android), nên chỉ kiểm: rời màn mà không mất dữ liệu.
  await s.p.goBack(); await s.p.waitForTimeout(1200);
  const leftUrl = s.p.url();
  await s.go('/evaluate/w-4', 2000);
  await check('TU-05 nút lùi của trình duyệt trên 3/6: rời màn (giới hạn web), nháp đã lưu; mở lại về đúng 3/6', (await s.stepNo()) === '3/6', `${leftUrl} -> ${await s.stepNo()}`);
  await s.clickId('doan-2', 900);
  // Cuộn xuống cuối bước 2 rồi Tiếp tục: bước 3 mở ở đầu.
  await s.clickId('tieu-chi-bed-gran-quality', 300);
  await s.click(/^Tiếp tục$/, 1000);
  const y3 = await s.tid('dau-buoc').boundingBox(); const c3 = await s.vis(s.p.locator('[data-testid^="tieu-chi-exu-amount"]')).first().boundingBox();
  await check('TU-06 đổi bước thì cuộn về đầu: tiêu chí đầu của 3/6 nằm ngay dưới đầu màn', (await s.stepNo()) === '3/6' && !!c3 && c3.y < 844 * 0.6 && c3.y > (y3?.y ?? 0), c3 ? `y=${Math.round(c3.y)}` : 'không thấy');
  // Xem lại: quay lại về bước 6, hoặc bước vừa sửa.
  await s.clickId('doan-6', 800); await s.click(/^Xem lại$/, 1000);
  await s.back();
  await check('TU-07 quay lại từ Xem lại (vào từ 6/6): về 6/6', (await s.stepNo()) === '6/6', await s.stepNo());
  await s.click(/^(Xem lại|Quay lại phiếu)$/, 1000);
  await s.clickId('sua-nhom-2', 900);
  await s.click(/^Quay lại phiếu$/, 900);
  await s.back();
  await check('TU-08 quay lại từ Xem lại (vừa sửa nhóm 2): về 2/6', (await s.stepNo()) === '2/6', await s.stepNo());
  await s.clickId('doan-1', 900);
  const nDraft = (await s.drafts()).length;
  await s.back(1500);
  await check('TU-09 quay lại ở 1/6: rời màn phiếu, nháp vẫn còn (không mất dữ liệu)', !/\/evaluate\//.test(s.p.url()) && nDraft === 1 && (await s.drafts()).length === 1, s.p.url());
  // Menu ⋯: Bỏ nháp có hộp xác nhận.
  await s.go('/evaluate/w-4', 2000);
  await s.clickId('menu-phieu', 500);
  const menuOk = (await s.has('bang-menu')) && (await s.has('bo-nhap'));
  s.dialogs.length = 0;
  await s.clickId('bo-nhap', 1500);
  await check('TU-10 "Bỏ phiếu nháp" nằm trong menu ⋯, hỏi xác nhận trước khi bỏ', menuOk && s.dialogs.length >= 1 && (await s.drafts()).length === 0, s.dialogs.join(' | '));
  await s.b.close();

  // ===== Nháp khi mở ảnh khác (12.1) =====
  s = await session();
  await s.go('/evaluate/w-4?imageId=IMG9309', 2200);
  await sheetPick(s, 'size-edge', 'rolled');
  await s.click(/^Lưu nháp$/, 900);
  const d0 = await s.drafts();
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  await check('TU-11 đang có nháp ảnh IMG9309, mở phiếu cho IMG9303: hỏi Tiếp tục nháp / Tạo đánh giá cho ảnh vừa chọn / Hủy, không mở nháp cũ',
    (await s.has('nhap-khac')) && (await s.has('chon-tao-moi')) && (await s.has('chon-tiep-tuc-nhap')) && (await s.has('chon-huy')), await s.text('nhap-khac'));
  await s.clickId('chon-huy', 1200);
  await check('TU-12 chọn Hủy: rời màn, nháp cũ giữ nguyên', !/\/evaluate\//.test(s.p.url()) && JSON.stringify(await s.drafts()) === JSON.stringify(d0), s.p.url());
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  await s.clickId('chon-tiep-tuc-nhap', 1000);
  await check('TU-13 chọn Tiếp tục nháp: mở nháp IMG9309 với lựa chọn đã nhập', /Bờ cuộn, dày/.test(await s.text('tieu-chi-size-edge')) && /Bệnh nhân/.test(await s.text('anh-danh-gia')), await s.text('anh-danh-gia'));
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  await s.clickId('chon-tao-moi', 1000);
  const fresh = !/Bờ cuộn, dày/.test(await s.text('tieu-chi-size-edge')) && /LK03/.test(await s.text('anh-danh-gia'));
  await s.click(/^Lưu nháp$/, 900);
  const dd = await s.drafts();
  await check('TU-14 chọn Tạo đánh giá cho ảnh vừa chọn: phiếu mới gắn IMG9303 và V-3; nháp IMG9309 vẫn còn (không tự xóa)',
    fresh && dd.length === 2 && dd.some((x) => x.imageId === 'IMG9309' && !x.visitId) && dd.some((x) => x.imageId === 'IMG9303' && x.visitId === 'V-3'), dd.map((x) => `${x.imageId}/${x.visitId ?? '-'}`).join(' '));
  await s.go('/wound-assessments/w-4', 1500);
  await check('TU-15 hồ sơ vết liệt kê cả hai phiếu nháp', (await s.vis(s.p.locator('[data-testid="the-phieu-nhap"]')).count()) === 2);
  await s.b.close();

  // ===== Đổi ảnh (12.4), hai ảnh một lần khám, ảnh lịch sử (12.2) =====
  s = await session(SECOND);
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  await sheetPick(s, 'size-edge', 'rolled');
  await s.click(/^Lưu nháp$/, 900);
  s.dialogs.length = 0;
  await s.clickId('menu-phieu', 500); await s.click(/^Đổi ảnh đánh giá$/, 700);
  await s.clickId('chon-anh-IMG9355', 1200);
  let dr = (await s.drafts())[0];
  await check('TU-16 đổi sang ảnh khác cùng lần khám (IMG9355, LK03): không hỏi, imageId đổi, visitId vẫn V-3, mục đã nhập còn',
    s.dialogs.length === 0 && dr?.imageId === 'IMG9355' && dr?.visitId === 'V-3' && /Bờ cuộn, dày/.test(await s.text('tieu-chi-size-edge')), `${dr?.imageId}/${dr?.visitId} ${s.dialogs.join('|')}`);
  await check('TU-17 ảnh mới chưa đo: không giữ số đo của ảnh cũ (không còn 3,6 cm²)', !/3,6 cm²/.test(await s.text('ket-qua-do')), await s.text('ket-qua-do'));
  await s.clickId('doan-6', 900);
  await check('TU-18 hai ảnh cùng một lần khám: lần trước của IMG9355 không phải IMG9303 (cùng LK03) mà là lần khám 08:30', /08:30/.test(await s.text('so-sanh-truoc')) && !/15:00/.test(await s.text('so-sanh-truoc')), await s.text('so-sanh-truoc'));
  await s.clickId('doan-1', 900);
  await s.clickId('menu-phieu', 500); await s.click(/^Đổi ảnh đánh giá$/, 700);
  await s.clickId('chon-anh-IMG9301', 1500);
  dr = (await s.drafts())[0];
  await check('TU-19 đổi sang ảnh lần khám khác (IMG9301, LK02) khi đã nhập: hỏi xác nhận; đổi imageId và visitId cùng lúc (V-2), không giữ visitId cũ',
    s.dialogs.some((m) => /lần khám khác/.test(m)) && dr?.imageId === 'IMG9301' && dr?.visitId === 'V-2', `${dr?.imageId}/${dr?.visitId} ${s.dialogs.join('|')}`);
  await s.clickId('doan-6', 900);
  await check('TU-20 ảnh lịch sử (IMG9301, lần khám sớm nhất): không lấy phiếu mới hơn làm lần trước, hiện "Chưa có dữ liệu để so sánh"', (await s.has('lan-dau')) && /Chưa có dữ liệu để so sánh/.test(await s.text('lan-dau')), await s.text('so-sanh-dien-bien'));
  await s.b.close();

  // ===== Vùng mô chưa xác nhận (12.3), ước lượng tay, mục còn thiếu =====
  s = await session();
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  await s.clickId('doan-2', 900);
  await check('TU-21 vùng mô chưa xác nhận: nhãn "Vùng mô chưa xác nhận", tỷ lệ ghi "Tạm tính", nút "Kiểm tra và xác nhận vùng mô"',
    (await s.has('vung-mo-chua-xac-nhan')) && /Tạm tính/.test(await s.text('tc-bed-gran-pct-nguon')) && (await s.btn(/^Kiểm tra và xác nhận vùng mô$/).count()) > 0, await s.text('vung-mo-chua-xac-nhan'));
  await check('TU-22 hiện đủ "Đã gán nhãn 60,5%" và "Còn 39,5% chưa gán nhãn"', /Đã gán nhãn 60,5%/.test(await s.text('ty-le-da-gan')) && /Còn 39,5% chưa gán nhãn/.test(await s.text('gan-nhan-chua-du')), `${await s.text('ty-le-da-gan')} | ${await s.text('gan-nhan-chua-du')}`);
  await s.clickId('tc-bed-epi-pct-estimate', 400);
  const epiEmpty = (await s.tid('tc-bed-epi-pct-uoc-luong-o-so').inputValue()) === '';
  await s.tid('tc-bed-epi-pct-uoc-luong-o-so').fill('70'); await s.p.waitForTimeout(200);
  await s.clickId('tc-bed-necrotic-pct-estimate', 400);
  await s.tid('tc-bed-necrotic-pct-uoc-luong-o-so').fill('60'); await s.p.waitForTimeout(200);
  await s.click(/^Lưu nháp$/, 900);
  dr = (await s.drafts())[0];
  const ents = dr?.criteria?.entries ?? {};
  await check('TU-23 ước lượng tay: không mặc định 0% (ô trống), lưu đúng số nhập (70%, 60%), không chuẩn hóa tổng về 100%',
    epiEmpty && ents['bed-epi-pct']?.value === 70 && ents['bed-necrotic-pct']?.value === 60 && ents['bed-epi-pct']?.source === 'estimate', JSON.stringify([ents['bed-epi-pct'], ents['bed-necrotic-pct']]));
  await check('TU-24 thanh trượt chỉ hiện khi chọn Ước lượng: mô hạt (tạm tính) không có ô nhập tay', !(await s.has('tc-bed-gran-pct-uoc-luong-o-so')) && !(await s.has('tc-bed-gran-pct-estimate')));
  await s.clickId('doan-6', 800); await s.click(/^Xem lại$/, 1000);
  const n = (await s.text('con-thieu')).match(/Còn (\d+) mục/);
  await s.clickId('mo-con-thieu', 700);
  const sheet = await s.text('bang-con-thieu');
  await check('TU-25 Xem lại: "Còn N mục cần hoàn thành", bảng còn thiếu theo nhóm, có "Tỷ lệ mô hạt: vùng mô chưa xác nhận"',
    !!n && /Tỷ lệ mô hạt: vùng mô chưa xác nhận/.test(sheet) && /2\. Thành phần nền vết thương/.test(sheet), sheet.slice(0, 200));
  await s.clickId('thieu-exu-amount', 1000);
  await check('TU-26 chạm một mục còn thiếu: về đúng bước 3/6 của mục đó', (await s.stepNo()) === '3/6', await s.stepNo());
  await s.click(/^Quay lại phiếu$/, 900);
  await check('TU-27 Xem lại: dòng mô hạt ghi "Tạm tính 45% · chưa xác nhận", không phải kết quả', /Tạm tính 45% · chưa xác nhận/.test(await s.text('xem-lai-nhom-2')), (await s.text('xem-lai-nhom-2')).slice(0, 200));
  const nEv = (await s.store()).evaluations.length;
  await s.click(/^Xác nhận và lưu$/, 1500);
  await check('TU-28 còn thiếu (vùng mô chưa xác nhận): "Xác nhận và lưu" không tạo phiếu, mở bảng còn thiếu', (await s.store()).evaluations.length === nEv && (await s.has('bang-con-thieu')));
  await s.b.close();

  // ===== Lỗi lưu nháp: chỉ hiện "Đã lưu" khi lưu thành công =====
  s = await session();
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  await s.p.evaluate(() => { const orig = Storage.prototype.setItem; window.__restore = () => { Storage.prototype.setItem = orig; }; Storage.prototype.setItem = function () { throw new Error('Bộ nhớ đầy'); }; });
  await s.click(/^Lưu nháp$/, 1200);
  const failShown = await s.has('loi-phieu'); const savedShown = await s.has('trang-thai-nhap');
  await s.p.evaluate(() => window.__restore());
  await check('TU-29 lưu nháp lỗi (giả lập bộ nhớ trình duyệt từ chối ghi): báo lỗi kèm "Thử lại", không hiện "Đã lưu"', failShown && !savedShown, `lỗi=${failShown} đã lưu=${savedShown} ${await s.text('loi-phieu')}`);
  if (failShown) { await s.click(/^Thử lại$/, 1200); await check('TU-30 bấm "Thử lại" sau khi hết lỗi: lưu được, hiện "Đã lưu 16:30"', (await s.text('trang-thai-nhap')) === 'Đã lưu 16:30' && !(await s.has('loi-phieu')), await s.text('trang-thai-nhap')); }
  await s.b.close();

  // ===== Lưu thành công, không trùng, lịch sử giữ nguyên; nháp ngày khác =====
  s = await session(CONF);
  const histBefore = JSON.stringify((await s.store()).evaluations);
  await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
  await s.patch(`d.evaluationDrafts = (d.evaluationDrafts ?? []);`);
  await sheetPick(s, 'size-edge', 'rolled');
  await s.click(/^Tiếp tục$/, 900);
  await s.clickId('tc-bed-necrotic-pct-none', 300);
  await s.click(/^Tiếp tục$/, 900);
  await s.clickId('tc-exu-amount-none', 300);
  await s.click(/^Tiếp tục$/, 900);
  await sheetPick(s, 'peri-skin', 'intact');
  await s.clickId('tc-peri-erythema-no', 200); await s.clickId('tc-peri-edema-no', 200);
  await s.click(/^Tiếp tục$/, 900);
  if (await s.has('nguon-mo-bang')) await s.clickId('nguon-mo-bang', 400);
  await s.clickId('nguon-doctor_exam', 300); await s.clickId('tc-sym-pain-3', 200);
  await sheetPick(s, 'sym-infection', 'none_observed');
  await s.click(/^Tiếp tục$/, 900);
  await check('TU-31 6/6 có lần trước: "Diện tích giảm 12,2%" tính từ 4,1 cm² (LK02) và 3,6 cm² (LK03)', /Diện tích giảm 12,2%/.test(await s.text('thay-doi-dien-tich')), await s.text('thay-doi-dien-tich'));
  await s.clickId('tc-course-progress-improving', 200);
  await s.click(/^Xem lại$/, 900);
  await s.clickId('huong-continue', 200); await s.clickId('ngay-undetermined', 200); await s.clickId('chia-se-no', 200);
  await check('TU-32 đủ mục: hiện "Đủ tiêu chí", không còn mục thiếu', (await s.has('du-tieu-chi')) && !(await s.has('con-thieu')));
  const okBtn = s.btn(/^Xác nhận và lưu$/);
  await Promise.all([okBtn.click().catch(() => {}), okBtn.click({ delay: 10 }).catch(() => {})]);
  await s.p.waitForTimeout(2000);
  d = await s.store();
  const crit = d.evaluations.filter((e) => e.criteria);
  await check('TU-33 lưu thành công một phiếu (bấm hai lần không trùng), nháp xóa, phiếu gắn IMG9303 và V-3', crit.length === 1 && crit[0].imageId === 'IMG9303' && crit[0].visitId === 'V-3' && (await s.drafts()).length === 0, `${crit.length}`);
  await check('TU-34 phiếu cũ (revPWAT, mẫu khoa) giữ nguyên', JSON.stringify(d.evaluations.filter((e) => !e.criteria)) === histBefore);
  await s.b.close();

  // ===== Bố cục ba cỡ màn: không tràn ngang, chân màn không che nội dung, NRS hai hàng khi hẹp =====
  for (const [W, H] of [[360, 800], [390, 844], [430, 932]]) {
    s = await session(CONF, W, H);
    await s.go('/evaluate/w-4?imageId=IMG9303', 2200);
    const bad = [];
    for (let k = 0; k < 7; k++) {
      const over = await s.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 1) bad.push(`b${k + 1} tràn ${over}px`);
      // Cuộn tới cuối: phần tử cuối của nội dung nằm trên chân màn.
      await s.p.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible') e.scrollTop = e.scrollHeight; }));
      await s.p.waitForTimeout(300);
      const gap = await s.p.evaluate(() => {
        const footBtn = [...document.querySelectorAll('[role="button"]')].filter((e) => /^Lưu nháp$/.test(e.innerText.trim())).pop();
        const foot = footBtn?.parentElement?.parentElement; if (!foot) return null;
        const ft = foot.getBoundingClientRect().top;
        const texts = [...document.querySelectorAll('div[dir="auto"]')].filter((e) => !foot.contains(e) && e.getBoundingClientRect().height > 0);
        const last = Math.max(...texts.map((e) => e.getBoundingClientRect().bottom));
        return Math.round(ft - last);
      });
      if (gap !== null && gap < 0) bad.push(`b${k + 1} chân màn che ${-gap}px`);
      if (k === 4) {
        const a = await s.tid('tc-sym-pain-0').boundingBox(), z = await s.tid('tc-sym-pain-10').boundingBox();
        const two = !!a && !!z && z.y > a.y + 10; const minW = a ? a.width : 0;
        if (W < 400 && !two) bad.push('NRS không xuống hai hàng');
        if (minW < 44) bad.push(`ô NRS hẹp ${minW}px`);
      }
      if (k < 5) await s.click(/^Tiếp tục$/, 900); else if (k === 5) await s.click(/^Xem lại$/, 900);
    }
    await check(`TU-35 ${W}x${H}: 6 bước và Xem lại không tràn ngang, chân màn không che nội dung, ô NRS rộng từ 44px`, bad.length === 0, bad.join('; '));
    await s.b.close();
  }

  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} đạt`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})().catch(async (e) => { console.error(e); if (cur) await cur.p.screenshot({ path: path.join(OUT, 'loi-ngoai-le.png') }).catch(() => {}); process.exit(2); });
