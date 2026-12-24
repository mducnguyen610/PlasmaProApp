// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 08/12/2026: kiểm thử web cho mẫu đánh giá theo khoa (Playwright, bản expo export -p web).
// node scripts/da-bo/kiem-thu-mau-danh-gia-theo-khoa.cjs <baseURL> <thư mục kết quả>
// Ghi ket-qua-mau-khoa.json và ảnh (anh/) vào thư mục kết quả. Không dùng camera.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8082';
const OUT = process.argv[3] || '.';
const SHOTS = path.join(OUT, 'anh');
fs.mkdirSync(SHOTS, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const SESSION = 'plasmapro.session.v1';
const results = [];
const rec = (id, name, pass, detail = '') => {
  const result = pass ? 'ĐẠT' : 'LỖI';
  results.push({ id, name, result, detail: String(detail) });
  console.log(result.padEnd(6), id, name, detail ? `| ${detail}` : '');
};

(async () => {
  const b = await chromium.launch();
  const wire = (p) => { p.errors = []; p.on('dialog', (d) => d.accept()); p.on('pageerror', (e) => p.errors.push(e.message)); return p; };
  const newCtx = (storageState) => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', ...(storageState ? { storageState } : {}) });
  const vis = (l) => l.locator('visible=true');
  const btn = (p, name) => vis(p.getByRole('button', { name, exact: true })).last();
  const click = async (l, t = 500) => { await l.click(); await l.page().waitForTimeout(t); };
  const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const body = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const text = async (p, id) => (await vis(p.locator(`[data-testid="${id}"]`)).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const shot = (p, name, full = false) => p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: full });
  const go = async (p, url, t = 1600) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const login = async (p, user) => {
    await go(p, '/', 600);
    await p.evaluate((k) => localStorage.removeItem(k), SESSION);
    await go(p, '/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  const tick = (p, label) => click(vis(p.getByRole('checkbox', { name: label, exact: true })).first(), 250);
  const createTemplate = async (p, name, labels) => {
    await click(btn(p, '+ Tạo mẫu'), 900);
    await p.getByLabel('Tên mẫu', { exact: true }).fill(name);
    for (const l of labels) await tick(p, l);
  };
  const setItem = async (p, critId, optionLabel) => {
    const row = vis(p.locator(`[data-testid="mk-tieu-chi-${critId}"]`)).first();
    await click(row.getByRole('button').first(), 300);
    await click(row.getByRole('radio', { name: optionLabel, exact: true }).first(), 300);
  };

  const ctx1 = await newCtx();
  const p = wire(await ctx1.newPage());
  await login(p, 'bacsi');

  // ---------- 1. Trang Đánh giá: mở Mẫu của khoa không cần hồ sơ; ba lựa chọn thang ----------
  await go(p, '/doctor/evaluations');
  const page1 = await body(p);
  rec('MK-W01', 'Trang Đánh giá giữ danh sách và "Thêm đánh giá mới", có lối vào "Mẫu của khoa"', /3 lần đánh giá/.test(page1) && /Thêm đánh giá mới/.test(page1) && /Mẫu của khoa/.test(page1) && /Khoa Ngoại tổng hợp · Chưa có mẫu/.test(page1), page1.slice(0, 160));
  await click(vis(p.getByText('Thêm đánh giá mới', { exact: true })).last(), 700);
  const pick = await text(p, 'chon-thang');
  const pushDisabled = await vis(p.locator('[data-testid="thang-push"]')).first().getAttribute('aria-disabled');
  rec('MK-W02', 'Bấm "Thêm đánh giá mới" hiện ba lựa chọn: PUSH 3.0 (Chưa khả dụng), revPWAT, Mẫu của khoa', /PUSH 3\.0/.test(pick) && /Chưa khả dụng/.test(pick) && /revPWAT/.test(pick) && /Mẫu của khoa/.test(pick) && pushDisabled === 'true', `${pick.slice(0, 140)} | push disabled=${pushDisabled}`);
  await shot(p, 'S1-danh-gia-ba-lua-chon');

  // ---------- 2. Mẫu của khoa: tạo hai mẫu ----------
  await go(p, '/doctor/evaluations');
  await click(vis(p.locator('[data-testid="mo-mau-cua-khoa"]')).first(), 1200);
  rec('MK-W03', 'Đánh giá → Mẫu của khoa mở màn có tên khoa và "+ Tạo mẫu"', p.url().includes('/dept-templates') && /Khoa Ngoại tổng hợp/.test(await body(p)) && await btn(p, '+ Tạo mẫu').count() === 1, p.url());
  // Kiểm tra bắt buộc: lưu khi trống
  await click(btn(p, '+ Tạo mẫu'), 900);
  await click(btn(p, 'Lưu mẫu'), 600);
  const err = await body(p);
  rec('MK-W04', 'Lưu mẫu khi chưa có tên, chưa chọn tiêu chí: báo lỗi, không tạo mẫu', /Nhập tên mẫu/.test(err) && /Chọn ít nhất một tiêu chí/.test(err) && ((await store(p)).deptTemplates || []).length === 0, '');
  await p.goBack(); await p.waitForTimeout(900);
  await createTemplate(p, 'Theo dõi vết mổ', ['Tình trạng mép mổ', 'Đỏ quanh vết mổ', 'Sưng', 'Mức đau']);
  rec('MK-W05', 'Màn tạo mẫu hiện "Đã chọn 4/6 tiêu chí"', /Đã chọn 4\/6 tiêu chí/.test(await text(p, 'danh-muc-tieu-chi')), await text(p, 'danh-muc-tieu-chi'));
  await shot(p, 'S2-tao-mau-theo-doi-vet-mo');
  await click(btn(p, 'Lưu mẫu'), 1300);
  await createTemplate(p, 'Theo dõi vết thương hở', ['Mức đau', 'Nóng tại chỗ', 'Dịch tiết']);
  await click(btn(p, 'Lưu mẫu'), 1300);
  const s1 = await store(p);
  const tpls = s1.deptTemplates || [];
  const list = await body(p);
  rec('MK-W06', 'Tạo hai mẫu trong cùng khoa: danh sách có hai mục, mẫu thứ nhất giữ 4 tiêu chí', tpls.length === 2 && tpls[0].name === 'Theo dõi vết mổ' && tpls[0].criteriaIds.length === 4 && tpls[1].criteriaIds.length === 3 && tpls.every((t) => t.departmentCode === 'K-NGTH')
    && /Theo dõi vết mổ/.test(list) && /Theo dõi vết thương hở/.test(list) && /4 tiêu chí đang dùng/.test(list) && /3 tiêu chí đang dùng/.test(list), tpls.map((t) => `${t.name}:${t.criteriaIds.length}`).join(', '));
  rec('MK-W07', 'Mỗi mẫu có "Dùng mẫu"; bác sĩ có quyền cấu hình thấy "Chỉnh sửa"', await vis(p.getByRole('button', { name: 'Dùng mẫu', exact: true })).count() === 2 && await vis(p.getByRole('button', { name: /^Chỉnh sửa /, exact: false })).count() === 2, '');
  await shot(p, 'S3-mau-cua-khoa-hai-mau', true);
  const tplA = tpls[0].id;

  // ---------- 3. Mở lại sau khi thoát ứng dụng ----------
  const state = await ctx1.storageState();
  await ctx1.close();
  const ctx2 = await newCtx(state);
  const q = wire(await ctx2.newPage());
  await go(q, '/dept-templates', 2000);
  const again = await body(q);
  rec('MK-W08', 'Đóng ứng dụng rồi mở lại: hai mẫu vẫn còn, đúng thứ tự', /Theo dõi vết mổ/.test(again) && /Theo dõi vết thương hở/.test(again) && ((await store(q)).deptTemplates || []).length === 2, again.slice(0, 120));

  // ---------- 4. Dùng đúng mẫu cho đúng vết thương ----------
  // 10/12/2026: tab của hồ sơ vết nay là "Đánh giá (n)"; mở thẳng tab bằng ?the=danh-gia.
  await go(q, '/wounds/w-1?the=danh-gia', 2000);
  await click(btn(q, 'Thêm đánh giá mới'), 1200);
  const ne = await body(q);
  rec('MK-W09', 'Từ hồ sơ vết thương: "Thêm đánh giá mới" giữ sẵn BN001 · VT01 và hiện ba lựa chọn', q.url().includes('/new-evaluation/w-1') && /BN001[\s\S]{0,4}VT01/.test(ne) && /PUSH 3\.0/.test(ne) && /revPWAT/.test(ne), q.url() + ' | ' + ne.slice(0, 200));
  await shot(q, 'S4-them-danh-gia-tu-vet-thuong');
  await click(vis(q.locator('[data-testid="thang-mau-khoa"]')).first(), 1200);
  rec('MK-W10', 'Chọn "Mẫu của khoa" giữ đúng vết thương (ghi chú "Đánh giá cho BN001 · VT01")', /Đánh giá cho BN001 · VT01/.test(await body(q)), q.url());
  await click(vis(q.locator(`[data-testid="mau-Theo dõi vết mổ"]`)).first().getByRole('button', { name: 'Dùng mẫu', exact: true }), 1400);
  const form = await body(q);
  const rows = await vis(q.locator('[data-testid^="mk-tieu-chi-"]')).count();
  rec('MK-W11', 'Phiếu hiện tên mẫu, BN001 · VT01; chỉ 4 tiêu chí có ô kết quả; nhóm "Tiêu chí chưa sử dụng (2)"', /Theo dõi vết mổ/.test(form) && /BN001[\s\S]{0,4}VT01/.test(form) && rows === 4 && /Tiêu chí chưa sử dụng \(2\)/.test(form), `rows=${rows}`);
  await click(vis(q.locator('[data-testid="mk-chua-dung"]')).first().getByRole('button').first(), 500);
  const unused = vis(q.locator('[data-testid="mk-chua-dung"]')).first();
  const unusedText = (await unused.innerText()).replace(/\s+/g, ' ');
  const unusedInputs = await unused.locator('input, [role="checkbox"], [role="switch"], [role="radio"]').count();
  rec('MK-W12', 'Mở nhóm chưa sử dụng: chỉ tên (Nóng tại chỗ, Dịch tiết), không ô nhập, công tắc hay khóa', /Nóng tại chỗ/.test(unusedText) && /Dịch tiết/.test(unusedText) && unusedInputs === 0 && !/khóa/i.test(unusedText), unusedText);
  await setItem(q, 'ngth-mep-mo', 'Khép kín');
  await setItem(q, 'ngth-do', 'Không ghi nhận dấu hiệu');
  await setItem(q, 'ngth-dau', '3');
  await q.evaluate(() => window.scrollTo(0, 0)); await q.waitForTimeout(300);
  await shot(q, 'S5-phieu-mau-chua-su-dung-mo', true);
  await click(btn(q, 'Lưu đánh giá'), 1600);
  const s2 = await store(q);
  const ev1 = s2.evaluations.find((e) => e.custom);
  const det1 = await body(q);
  rec('MK-W13', 'Lưu đánh giá: bản ghi gắn đúng w-1, mẫu, phiên bản 1, 4 tiêu chí, người ghi u-bs1; phân biệt "không ghi nhận", "chưa đánh giá", 3/10',
    ev1 && ev1.woundId === 'w-1' && ev1.custom.templateId === tplA && ev1.custom.templateVersion === 1 && ev1.custom.applied.length === 4 && ev1.custom.recordedBy === 'u-bs1'
    && ev1.custom.results['ngth-do'].state === 'no_sign' && ev1.custom.results['ngth-sung'].state === 'not_assessed' && ev1.custom.results['ngth-dau'].value === 3
    && /3\/10/.test(det1) && /Không ghi nhận dấu hiệu/.test(det1) && /Chưa đánh giá/.test(det1) && !/\/32|Nhẹ|Trung bình|Nặng/.test(det1.replace(/Nhẹ \(thang cũ\)/g, '')), ev1 ? JSON.stringify(ev1.custom.results) : 'không có');
  await shot(q, 'S6-chi-tiet-danh-gia-mau-v1', true);

  // Dùng mẫu từ trang Đánh giá cho vết thương khác (BN002)
  await go(q, '/doctor/evaluations');
  await click(vis(q.getByText('Thêm đánh giá mới', { exact: true })).last(), 600);
  await click(vis(q.locator('[data-testid="thang-mau-khoa"]')).first(), 600);
  await click(btn(q, 'BN002 · VT01 · Gót chân phải'), 1200);
  await click(vis(q.locator(`[data-testid="mau-Theo dõi vết thương hở"]`)).first().getByRole('button', { name: 'Dùng mẫu', exact: true }), 1400);
  const form2 = await body(q);
  rec('MK-W14', 'Trang Đánh giá → Mẫu của khoa → BN002 → "Theo dõi vết thương hở": phiếu BN002 · VT01, 3 tiêu chí', /BN002[\s\S]{0,4}VT01/.test(form2) && /Theo dõi vết thương hở/.test(form2) && await vis(q.locator('[data-testid^="mk-tieu-chi-"]')).count() === 3, '');
  await setItem(q, 'ngth-dich', 'Ít');
  await click(btn(q, 'Lưu đánh giá'), 1600);
  const ev2 = (await store(q)).evaluations.filter((e) => e.custom).at(-1);
  rec('MK-W15', 'Bản ghi thứ hai gắn đúng w-2 và mẫu thứ hai', ev2 && ev2.woundId === 'w-2' && ev2.custom.templateName === 'Theo dõi vết thương hở', ev2 && ev2.woundId);

  // ---------- 5. Chỉnh mẫu 4 lên 5 tiêu chí ----------
  await go(q, '/dept-templates');
  await click(vis(q.getByRole('button', { name: 'Chỉnh sửa Theo dõi vết mổ', exact: true })).first(), 1000);
  await tick(q, 'Nóng tại chỗ');
  await shot(q, 'S7-chinh-mau-5-tieu-chi');
  await click(btn(q, 'Lưu mẫu'), 1300);
  const t2 = (await store(q)).deptTemplates.find((t) => t.id === tplA);
  rec('MK-W16', 'Lưu mẫu sau khi thêm "Nóng tại chỗ": phiên bản 2, 5 tiêu chí, lịch sử giữ phiên bản 1', t2.version === 2 && t2.criteriaIds.length === 5 && t2.history.length === 2 && t2.history[0].criteriaIds.length === 4, `v${t2.version}`);
  await go(q, `/dept-assess/w-1?templateId=${tplA}`, 1500);
  const rows5 = await vis(q.locator('[data-testid^="mk-tieu-chi-"]')).count();
  rec('MK-W17', 'Lần đánh giá mới dùng 5 mục, nhóm chưa sử dụng còn 1', rows5 === 5 && /Tiêu chí chưa sử dụng \(1\)/.test(await body(q)) && /phiên bản 2/.test(await body(q)), `rows=${rows5}`);
  await setItem(q, 'ngth-nong', 'Có');
  await setItem(q, 'ngth-dau', '0');
  await click(btn(q, 'Lưu đánh giá'), 1600);
  const s3 = await store(q);
  const old = s3.evaluations.find((e) => e.id === ev1.id);
  const ev3 = s3.evaluations.filter((e) => e.custom && e.woundId === 'w-1').at(-1);
  rec('MK-W18', 'Đối chiếu: bản ghi cũ vẫn phiên bản 1, 4 mục ("Nóng tại chỗ" không thuộc mẫu); bản ghi mới phiên bản 2, 5 mục, Mức đau 0 khác "chưa đánh giá"',
    old.custom.templateVersion === 1 && old.custom.applied.length === 4 && old.custom.notInTemplate.some((x) => x.id === 'ngth-nong')
    && ev3.custom.templateVersion === 2 && ev3.custom.applied.length === 5 && ev3.custom.results['ngth-dau'].state === 'value' && ev3.custom.results['ngth-dau'].value === 0,
    `cũ v${old.custom.templateVersion}/${old.custom.applied.length}, mới v${ev3.custom.templateVersion}/${ev3.custom.applied.length}`);
  await shot(q, 'S8-chi-tiet-danh-gia-mau-v2', true);
  await go(q, `/evaluations/${ev1.id}`, 1400);
  const oldDet = await body(q);
  rec('MK-W19', 'Mở lại bản ghi cũ: vẫn "phiên bản 1 · 4 tiêu chí", "Không thuộc mẫu (2)"', /phiên bản 1 · 4 tiêu chí áp dụng/.test(oldDet) && /Không thuộc mẫu \(2\)/.test(oldDet), '');
  await go(q, '/doctor/evaluations');
  await shot(q, 'S9-danh-gia-sau', false);
  const lst = await body(q);
  rec('MK-W20', 'Danh sách Đánh giá hiện bản ghi theo mẫu kèm tên, phiên bản, số tiêu chí đã ghi; không có mức độ suy ra', /Theo dõi vết mổ \(phiên bản 2\) · 2\/5 tiêu chí đã ghi/.test(lst) && /Theo dõi vết mổ \(phiên bản 1\) · 3\/4 tiêu chí đã ghi/.test(lst), '');

  // ---------- 6. Quyền dùng / sửa giữa hai khoa ----------
  await login(q, 'bacsi2');
  await go(q, '/dept-templates');
  const k2 = await body(q);
  rec('MK-W21', 'Bác sĩ Khoa CTCH: thấy khoa mình, không thấy mẫu của Khoa Ngoại tổng hợp, không có "+ Tạo mẫu" khi chưa được cấp', /Khoa Chấn thương chỉnh hình/.test(k2) && !/Theo dõi vết mổ/.test(k2) && await btn(q, '+ Tạo mẫu').count() === 0, k2.slice(0, 140));
  await go(q, `/dept-template-edit?id=${tplA}`);
  rec('MK-W22', 'Bác sĩ khoa khác mở thẳng đường dẫn sửa mẫu Khoa Ngoại tổng hợp: không có ô sửa, không lưu được', await vis(q.getByRole('button', { name: 'Lưu mẫu', exact: true })).count() === 0, (await body(q)).slice(0, 120));
  await go(q, `/dept-assess/w-1?templateId=${tplA}`);
  rec('MK-W23', 'Bác sĩ khoa khác mở phiếu theo mẫu K-NGTH: bị chặn', await vis(q.getByRole('button', { name: 'Lưu đánh giá', exact: true })).count() === 0, '');
  // Quản trị thu quyền sửa mẫu của bác sĩ 1: vẫn dùng được, không sửa được
  await login(q, 'quantri');
  await go(q, '/admin-account/u-bs1', 1500);
  const adm = await text(q, 'quyen-mau-khoa');
  await click(btn(q, 'Thu quyền sửa mẫu của khoa'), 1200);
  const acc = (await store(q)).accounts.find((a) => a.id === 'u-bs1');
  rec('MK-W24', 'Quản trị thấy khoa và quyền sửa mẫu của bác sĩ; thu quyền thì templateEditor = false', /Khoa Ngoại tổng hợp/.test(adm) && /Được cấp/.test(adm) && acc.templateEditor === false, adm);
  await shot(q, 'S10-quan-tri-quyen-mau', true);
  await login(q, 'bacsi');
  await go(q, '/dept-templates');
  const useOnly = await body(q);
  rec('MK-W25', 'Bác sĩ cùng khoa chỉ có quyền dùng: còn "Dùng mẫu", không có "Chỉnh sửa", "+ Tạo mẫu"', await vis(q.getByRole('button', { name: 'Dùng mẫu', exact: true })).count() === 2 && await vis(q.getByRole('button', { name: /^Chỉnh sửa /, exact: false })).count() === 0 && await btn(q, '+ Tạo mẫu').count() === 0 && /Quyền tạo, chỉnh sửa mẫu do quản trị cấp/.test(useOnly), '');
  await shot(q, 'S11-chi-quyen-dung-mau', true);
  // Cấp lại
  await login(q, 'quantri');
  await go(q, '/admin-account/u-bs1', 1500);
  await click(btn(q, 'Cấp quyền sửa mẫu của khoa'), 1200);
  rec('MK-W26', 'Cấp lại quyền sửa mẫu: templateEditor = true', (await store(q)).accounts.find((a) => a.id === 'u-bs1').templateEditor === true, '');

  // ---------- 7. revPWAT vẫn mở biểu mẫu hiện có ----------
  await login(q, 'bacsi');
  await go(q, '/new-evaluation/w-1');
  await click(vis(q.locator('[data-testid="thang-pwat"]')).first(), 1500);
  rec('MK-W27', 'Chọn revPWAT mở biểu mẫu revPWAT hiện có cho đúng vết thương', q.url().includes('/evaluate/w-1') && /Kích thước|PWAT/.test(await body(q)), q.url());

  const errs = [...p.errors, ...q.errors];
  rec('MK-W28', 'Không có lỗi JavaScript trên trang', errs.length === 0, errs.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(OUT, 'ket-qua-mau-khoa.json'), JSON.stringify(results, null, 2));
  const fail = results.filter((r) => r.result !== 'ĐẠT').length;
  console.log(`\n${results.length - fail}/${results.length} đạt`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
