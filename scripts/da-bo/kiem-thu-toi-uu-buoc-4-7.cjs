// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// Tối ưu giao diện Bước 4 đến 7 của quy trình chụp và đánh giá (01/12/2026): 16 tình huống của yêu cầu, luồng theo dõi vết thương cũ (B).
// Chạy trên bản web với camera giả (Playwright Chromium, video y4m dựng sẵn). Không thay cho thử camera và AR trên điện thoại thật.
// T01 (có diện tích AI/AR) và T03 (không khoanh được) cần bản web dựng kèm dòng kiểm thử đọc window.__TEST_AR__ / window.__TEST_NO_DETECT__
// (chèn tạm vào guided-capture.tsx lúc dựng, không commit). Trên bản thường, hai ca đó ghi "BỎ QUA".
// Chạy: node scripts/da-bo/kiem-thu-toi-uu-buoc-4-7.cjs <baseURL> <thư mục kết quả> <thư mục media (wound.y4m, dark.y4m)>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8721';
const OUT = process.argv[3] || '.';
const MEDIA = process.argv[4] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
const rec = (id, name, pass, detail = '') => {
  const result = pass === null ? 'BỎ QUA' : pass ? 'ĐẠT' : 'LỖI';
  results.push({ id, name, result, detail: String(detail) });
  console.log(result.padEnd(6), id, name, detail ? `| ${detail}` : '');
};

(async () => {
  const launch = (video) => chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, video)}`] });
  const bWound = await launch('wound.y4m');
  const bDark = await launch('dark.y4m');
  const newPage = async (b, init) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'vi-VN', permissions: ['camera'] });
    if (init) await ctx.addInitScript(init);
    const p = await ctx.newPage();
    p.errors = [];
    p.on('dialog', (d) => d.accept());
    p.on('pageerror', (e) => p.errors.push(e.message));
    return p;
  };
  const vis = (l) => l.locator('visible=true');
  const btn = (p, name) => vis(p.getByRole('button', { name, exact: true })).last();
  const radio = (p, name) => vis(p.getByRole('radio', { name, exact: true })).first();
  const check = (p, scope, name) => vis(p.locator(`[data-testid="${scope}"]`)).last().getByRole('checkbox', { name, exact: true }).first();
  const checked = async (l) => (await l.getAttribute('aria-checked')) === 'true';
  // 08/12/2026: luồng chụp có thêm bước Phân loại (chọn "Nằm trọn trong khung") và Đánh dấu (không bắt buộc): đi qua để giữ kịch bản cũ.
  const passFitMark = async (pg) => {
    const fit = pg.locator('[data-testid="phan-loai-khung"]').locator('visible=true');
    if (!(await fit.count()) || await pg.locator('[data-testid^="khung-"][aria-checked="true"]').count()) return;
    await pg.locator('[data-testid="khung-within"]').locator('visible=true').first().click(); await pg.waitForTimeout(250);
    await pg.getByRole('button', { name: 'Tiếp', exact: true }).locator('visible=true').last().click(); await pg.waitForTimeout(400);
    await pg.getByRole('button', { name: 'Tiếp', exact: true }).locator('visible=true').last().click(); await pg.waitForTimeout(400);
  };
  const click = async (l, t = 300) => { await l.click(); await l.page().waitForTimeout(t); await passFitMark(l.page()); };
  const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const text = async (p, id) => (await vis(p.locator(`[data-testid="${id}"]`)).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const progress = (p) => vis(p.locator('[data-testid="tien-trinh"]')).last().getAttribute('aria-label');
  // 02/12/2026 (đánh giá từng bước): Bước 6 là wizard, mỗi màn một tiêu chí (testID tieu-chi-<trường>); Tiếp đi từng tiêu chí.
  const crit = async (p) => (await vis(p.locator('[data-testid^="tieu-chi-"]')).first().getAttribute('data-testid').catch(() => '') || '').replace('tieu-chi-', '');
  const critCount = (p) => vis(p.locator('[data-testid^="tieu-chi-"]')).count();
  const tiep = (p) => click(btn(p, 'Tiếp'), 500);
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });

  const login = async (p) => {
    await p.goto(BASE + '/'); await p.waitForTimeout(1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi');
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  // Mở luồng B cho VT01 của BN001 và chụp (chờ cổng đạt).
  const startB = async (p) => {
    await p.goto(BASE + '/guided-capture?woundId=w-1'); await p.waitForTimeout(1500);
    await click(btn(p, 'Mở camera'), 1500);
    let ok = false;
    for (let i = 0; i < 30 && !ok; i++) { await p.waitForTimeout(500); ok = (await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()) > 0; }
    if (ok) await click(btn(p, 'Chụp ảnh'), 4500);
    return ok;
  };
  // 02/12/2026 (revPWAT): điền đủ 16 bước (8 tiêu chí PWAT, 5 lâm sàng bổ sung, 3 kế hoạch), mỗi bước rồi Tiếp; bước cuối bấm Tiếp sẽ sang Bước 7 (bấm ở nơi gọi).
  const score = (p, n) => vis(p.getByRole('radio', { name: new RegExp(`^${n} điểm:`) })).first();
  const NA = 'Chưa đủ thông tin để chấm';
  const fill = async (p, { pain = '3', progress: pr = 'Cải thiện' } = {}) => {
    for (const n of [2, 1, 1, 1, 1, 2, 1]) { await click(score(p, n)); await tiep(p); }
    await click(check(p, 'chon-da-quanh', 'Phù nề')); await tiep(p);
    await click(radio(p, 'Ít')); await tiep(p);
    await click(check(p, 'chon-nhiem-trung', 'Không ghi nhận')); await tiep(p);
    await click(radio(p, pain)); await tiep(p);
    await click(radio(p, pr)); await tiep(p);
    await click(radio(p, 'Bác sĩ thăm khám')); await tiep(p);
    await click(radio(p, 'Tiếp tục theo dõi')); await tiep(p);
    await click(vis(p.getByRole('radio', { name: /^Sau 7 ngày/ })).first()); await tiep(p);
    await click(radio(p, 'Không'));
  };
  const newOf = (before, after, k) => after[k].filter((x) => !before[k].some((y) => y.id === x.id));

  // ---- T01: có vùng khoanh, có diện tích AI/AR (AR giả) ----
  {
    const p = await newPage(bWound, () => { window.__TEST_AR__ = { est: { areaCm2: 4.2, depthM: 0.3, cosTilt: 0.95 } }; });
    await login(p);
    const before = await store(p);
    await startB(p);
    const injected = await p.evaluate(() => !!document.querySelector('script') && performance.getEntriesByType('resource').some((r) => /guided-capture/.test(r.name)));
    const res = await text(p, 'ket-qua-phan-tich');
    await shot(p, 'T01-buoc-4-co-dien-tich');
    if (!/4,2 cm²/.test(res)) rec('T01', 'Có vùng khoanh, có diện tích AI/AR', /Đã khoanh vùng/.test(res) && injected ? null : false, `bản dựng không có dòng kiểm thử AR: ${res.slice(0, 120)}`);
    else {
      await click(btn(p, 'Tiếp'), 800);
      const area = await text(p, 'dien-tich');
      await click(radio(p, 'Phù hợp'));
      await click(btn(p, 'Tiếp'), 800); await fill(p); await click(btn(p, 'Tiếp'), 800);
      const sum = await text(p, 'tom-tat-danh-gia');
      await shot(p, 'T01-buoc-7-co-dien-tich');
      // Không lưu ở ca này: số AR giả không đi kèm phiên AR thật nên kho từ chối (đúng). Việc lưu riêng số AI và số bác sĩ do REC-10 kiểm.
      await click(btn(p, 'Lưu ảnh và đánh giá'), 2500);
      const after = await store(p);
      const saveErr = (await vis(p.getByRole('alert')).allInnerTexts()).join(' | ');
      rec('T01', 'Có vùng khoanh, có diện tích AI/AR (AR giả): Bước 4, 5, 7 hiện số AI/AR, ghi rõ ước lượng chưa kiểm chứng, tách khỏi ô bác sĩ đo',
        /Đã khoanh vùng/.test(res) && /Tự động \(AI\/AR\) 4,2 cm² \(ước lượng AR, chưa kiểm chứng\)/.test(area) && /4,2 cm²/.test(await text(p, 'tom-tat-kiem-chung')) && !!sum,
        `${res.slice(0, 90)} | ${area.slice(0, 70)} | lưu với AR giả: ${newOf(before, after, 'images').length} ảnh, ${saveErr.slice(0, 120)}`);
    }
    await p.context().close();
  }

  // ---- T02, T04, T06..T12, T15, T16: luồng B, có vùng khoanh, không có AR ----
  {
    const p = await newPage(bWound); await login(p);
    const before = await store(p);
    await startB(p);
    // T02
    const res = await text(p, 'ket-qua-phan-tich');
    await shot(p, 'T02-buoc-4-khong-dien-tich');
    await click(btn(p, 'Tiếp'), 800);
    const area = await text(p, 'dien-tich');
    const areaEmpty = (await p.getByPlaceholder('Để trống nếu không đo').inputValue()) === '';
    rec('T02', 'Có vùng khoanh, không có diện tích AI/AR: "Chưa có số đo", Bước 5 ghi "Chưa có số đo tự động", không đòi xác nhận số không tồn tại',
      /Vùng vết thương Đã khoanh vùng/.test(res) && /Diện tích Chưa có số đo/.test(res) && /Chưa có số đo tự động/.test(area) && areaEmpty, `${res.slice(0, 120)} | ${area.slice(0, 80)}`);
    // T04: Không phù hợp
    await click(radio(p, 'Phù hợp'));
    await click(radio(p, 'Không phù hợp, cần chỉnh sửa'));
    const oneOnly = (await checked(radio(p, 'Phù hợp'))) === false && (await checked(radio(p, 'Không phù hợp, cần chỉnh sửa')));
    const notice5 = (await p.getByText(/Không chấp nhận kết quả tự động/).count()) > 0;
    await shot(p, 'T04-buoc-5-khong-phu-hop');
    await click(btn(p, 'Tiếp'), 800);
    // T12 (wizard): Tiếp khi tiêu chí hiện tại chưa chọn thì đứng lại, báo lỗi ngay tại tiêu chí.
    const firstCrit = await crit(p);
    await tiep(p);
    const blockedErr = await text(p, 'loi-tieu-chi');
    const stillSize = (await crit(p)) === 'size' && /bước 6 trên 7/.test((await progress(p)) || '');
    await shot(p, 'T12-thieu-truong');
    rec('T12', 'Tiếp khi tiêu chí chưa chọn: không sang tiêu chí sau, báo lỗi tại tiêu chí; không tự điền giá trị', firstCrit === 'size' && stillSize && /Chọn mức điểm cho kích thước/.test(blockedErr)
      && (await vis(p.getByRole('radio', { checked: true })).count()) === 0, `${firstCrit} ${stillSize} ${blockedErr}`);
    // T17: mỗi màn một tiêu chí; thứ tự 16 bước; tên nhóm PWAT -> Lâm sàng bổ sung -> Kế hoạch; nhãn tiến độ "tiêu chí n trên 8".
    const seq = []; const groups = []; const counts = []; const labels = []; const photos = [];
    const recStep = async () => {
      seq.push(await crit(p)); counts.push(await critCount(p)); groups.push(await text(p, 'nhom-danh-gia'));
      labels.push(await vis(p.locator('[data-testid="tien-do-danh-gia"]')).first().getAttribute('aria-label'));
      photos.push(await vis(p.locator('[data-testid="anh-tham-chieu-tieu-chi"] img')).count());
    };
    // T06: chọn mức điểm không tự chuyển bước; năm mức có ô số và "Chưa đủ thông tin" riêng
    await recStep();
    const rows = await vis(p.locator('[data-testid="chon-diem-size"]')).last().getByRole('radio').count();
    await click(score(p, 1));
    const sizeStay = (await crit(p)) === 'size' && await checked(score(p, 1));
    const caption = await text(p, 'anh-tham-chieu-tieu-chi');
    await shot(p, 'T06-pwat-kich-thuoc');
    rec('T06', 'Tiêu chí PWAT: 5 mức có ô điểm 0..4 cùng "Chưa đủ thông tin để chấm" (6 lựa chọn); chọn không tự chuyển bước', rows === 6 && sizeStay, `${rows} ${sizeStay}`);
    await tiep(p);
    await recStep(); await click(score(p, 3)); await tiep(p);
    await recStep(); await click(radio(p, NA)); await tiep(p);
    await recStep(); await click(score(p, 0)); await tiep(p);
    await recStep(); await click(score(p, 1)); await tiep(p);
    await recStep(); await click(score(p, 1)); await tiep(p);
    await recStep(); await click(score(p, 2)); await tiep(p);
    // T09 ở màn Da quanh vết thương
    await recStep();
    await click(check(p, 'chon-da-quanh', 'Phù nề')); await click(check(p, 'chon-da-quanh', 'Chai'));
    const two = /2 yếu tố · 2 điểm/.test(await text(p, 'diem-da-quanh'));
    await click(check(p, 'chon-da-quanh', 'Không có bất thường (đã đánh giá)'));
    const noneOnlySkin = (await checked(check(p, 'chon-da-quanh', 'Không có bất thường (đã đánh giá)'))) && !(await checked(check(p, 'chon-da-quanh', 'Phù nề'))) && /0 điểm/.test(await text(p, 'diem-da-quanh'));
    await click(check(p, 'chon-da-quanh', NA));
    const naOnly = (await checked(check(p, 'chon-da-quanh', NA))) && !(await checked(check(p, 'chon-da-quanh', 'Không có bất thường (đã đánh giá)')));
    await click(check(p, 'chon-da-quanh', 'Không có bất thường (đã đánh giá)'));
    rec('T09', 'Da quanh vết thương: 2 yếu tố = 2 điểm; "Không có bất thường" = 0 và bỏ yếu tố đã chọn; "Chưa đủ thông tin" và "Không có bất thường" loại trừ nhau', two && noneOnlySkin && naOnly, `${two} ${noneOnlySkin} ${naOnly}`);
    await tiep(p);
    await recStep(); await click(radio(p, 'Ít')); await tiep(p);
    // T08 ở màn Dấu hiệu nghi nhiễm trùng
    await recStep();
    await click(check(p, 'chon-nhiem-trung', 'Đỏ')); await click(check(p, 'chon-nhiem-trung', 'Sưng'));
    await click(check(p, 'chon-nhiem-trung', 'Không ghi nhận'));
    const noneOnly = (await checked(check(p, 'chon-nhiem-trung', 'Không ghi nhận'))) && !(await checked(check(p, 'chon-nhiem-trung', 'Đỏ'))) && !(await checked(check(p, 'chon-nhiem-trung', 'Sưng')));
    await click(check(p, 'chon-nhiem-trung', 'Chưa đánh giá'));
    const notAssessedOnly = (await checked(check(p, 'chon-nhiem-trung', 'Chưa đánh giá'))) && !(await checked(check(p, 'chon-nhiem-trung', 'Không ghi nhận')));
    await click(check(p, 'chon-nhiem-trung', 'Dịch mủ'));
    const specificClears = (await checked(check(p, 'chon-nhiem-trung', 'Dịch mủ'))) && !(await checked(check(p, 'chon-nhiem-trung', 'Chưa đánh giá')));
    rec('T08', 'Dấu hiệu nghi nhiễm trùng: chọn Không ghi nhận bỏ Đỏ, Sưng; Chưa đánh giá và Không ghi nhận loại trừ nhau; chọn dấu hiệu cụ thể bỏ Chưa đánh giá',
      noneOnly && notAssessedOnly && specificClears, `${noneOnly} ${notAssessedOnly} ${specificClears}`);
    await tiep(p);
    // T10 ở màn Đau
    await recStep();
    await click(radio(p, '0'));
    const pain0 = await text(p, 'dau-dang-chon');
    await click(radio(p, '10'));
    const pain10 = await text(p, 'dau-dang-chon');
    await click(radio(p, '0'));
    rec('T10a', 'Đau chọn được 0 và 10 trên lưới; giá trị đang chọn hiện phía trên', pain0 === '0/10' && pain10 === '10/10', `${pain0} | ${pain10}`);
    await shot(p, 'T10-dau');
    // T11: Quay lại các tiêu chí trước rồi đi tiếp, lựa chọn giữ nguyên.
    for (let i = 0; i < 4; i++) await click(btn(p, 'Bước trước'), 400);
    const atEdges = (await crit(p)) === 'edges' && await checked(score(p, 2));
    for (let i = 0; i < 4; i++) await click(btn(p, 'Bước trước'), 400);
    const naKept = (await crit(p)) === 'necroticTissueType' && (await checked(radio(p, NA)));
    for (let i = 0; i < 8; i++) await tiep(p);
    const painKept = (await crit(p)) === 'pain' && (await text(p, 'dau-dang-chon')) === '0/10';
    rec('T11', 'Quay lại tiêu chí trước rồi đi tiếp: mọi lựa chọn giữ nguyên (bờ vết thương, "Chưa đủ thông tin" ở loại mô hoại tử, đau)', atEdges && naKept && painKept, `${atEdges} ${naKept} ${painKept}`);
    await tiep(p);
    await recStep(); await click(radio(p, 'Cải thiện')); await tiep(p);
    await recStep(); await click(radio(p, 'Bác sĩ thăm khám')); await tiep(p);
    await recStep(); await click(radio(p, 'Cần tái đánh giá sớm')); await tiep(p);
    await recStep(); await click(vis(p.getByRole('radio', { name: /^Sau 3 ngày/ })).first()); await tiep(p);
    await recStep(); await click(radio(p, 'Không'));
    const order = ['size', 'depth', 'necroticTissueType', 'necroticTissueAmount', 'granulationTissueType', 'granulationTissueAmount', 'edges', 'periwoundSkinViability',
      'exudate', 'infection', 'pain', 'progress', 'symptomSource', 'followUp', 'reviewDate', 'visibleToPatient'];
    rec('T17', 'Mỗi màn chỉ một tiêu chí; 16 bước đúng thứ tự; nhóm PWAT -> Lâm sàng bổ sung -> Kế hoạch; tiến độ "tiêu chí n trên 8", "mục n trên 5", "mục n trên 3"',
      JSON.stringify(seq) === JSON.stringify(order) && counts.every((c) => c === 1) && groups[0] === 'PWAT' && groups[8] === 'Lâm sàng bổ sung' && groups[13] === 'Kế hoạch theo dõi'
      && /tiêu chí 1 trên 8/.test(labels[0]) && /tiêu chí 8 trên 8/.test(labels[7]) && /mục 1 trên 5/.test(labels[8]) && /mục 3 trên 3/.test(labels[15]), `${seq.join(',')} | ${counts.join('')} | ${groups[0]}/${groups[8]}/${groups[13]}`);
    rec('T07', 'Mỗi màn tiêu chí hiện đúng ảnh vừa chụp làm ảnh tham chiếu (phóng to được), không thay ảnh khác', photos.every((n) => n >= 1) && /Ảnh vừa chụp/.test(caption), `${photos.join('')} ${caption}`);
    await shot(p, 'T17-tieu-chi-cuoi');
    await tiep(p);
    // T04 tiếp: cảnh báo ở Bước 7
    const notice7 = (await p.getByText(/Không chấp nhận kết quả tự động/).count()) > 0;
    // T15: từ Bước 7 bấm Sửa nhóm PWAT -> về tiêu chí đầu; chạm dòng Loại mô hoại tử -> sửa từ "Chưa đủ thông tin" thành 1 điểm -> tổng xuất hiện, nhóm khác giữ nguyên.
    const sumBefore = await text(p, 'tom-tat-danh-gia');
    await click(vis(p.getByRole('button', { name: 'Sửa chi tiết 8 tiêu chí pwat', exact: true })).first(), 800);
    const backToAssess = /bước 6 trên 7/.test((await progress(p)) || '') && (await crit(p)) === 'size' && await checked(score(p, 1));
    await click(btn(p, 'Xong, về Xem lại'), 800);
    await click(vis(p.locator('[data-testid="dong-necroticTissueType"]')).first(), 800);
    const atNec = (await crit(p)) === 'necroticTissueType';
    await click(score(p, 1));
    await click(btn(p, 'Xong, về Xem lại'), 800);
    const sumAfter = await text(p, 'tom-tat-danh-gia');
    const atReview = /bước 7 trên 7/.test((await progress(p)) || '');
    rec('T15', 'Từ Bước 7 bấm Sửa về đúng tiêu chí; tổng PWAT "Chưa đủ dữ liệu 7/8" thành "9/32" sau khi chấm đủ; nhóm khác không đổi',
      backToAssess && atNec && atReview && /Chưa đủ dữ liệu/.test(sumBefore) && /7\/8/.test(sumBefore) && /9\/32/.test(sumAfter) && /Bác sĩ thăm khám/.test(sumAfter) && /Cần tái đánh giá sớm/.test(sumAfter) && /Không có bất thường/.test(sumAfter),
      `${sumBefore.slice(0, 80)} -> ${sumAfter.slice(0, 80)}`);
    // T18: chạm một dòng ở Xem lại mở đúng tiêu chí đó.
    await click(vis(p.getByRole('button', { name: /^Nguồn thông tin triệu chứng: .*Sửa$/ })).first(), 800);
    const atSource = (await crit(p)) === 'symptomSource' && (await checked(radio(p, 'Bác sĩ thăm khám')));
    await click(btn(p, 'Xong, về Xem lại'), 800);
    rec('T18', 'Chạm một dòng ở Xem lại mở đúng tiêu chí đó, lựa chọn cũ còn nguyên; Xong đưa về Xem lại', atSource && /bước 7 trên 7/.test((await progress(p)) || ''));
    await shot(p, 'T13-buoc-7');
    const kc = await text(p, 'tom-tat-kiem-chung');
    const noArea = /Diện tích bác sĩ đo Không đo/.test(kc) && /Chưa có số đo tự động/.test(kc);
    await click(btn(p, 'Lưu ảnh và đánh giá'), 2500);
    const after = await store(p);
    const im = newOf(before, after, 'images')[0];
    const ev = newOf(before, after, 'evaluations')[0];
    rec('T04', 'Không phù hợp: chỉ một trạng thái được chọn; cảnh báo ở Bước 5 và 7; lưu "mismatch", ảnh không đủ điều kiện làm nhãn; nhận định lâm sàng vẫn lưu',
      oneOnly && notice5 && notice7 && im?.verification?.status === 'mismatch' && !!ev?.labels, `${oneOnly} ${notice5} ${notice7} ${im?.verification?.status}`);
    rec('T13', 'Lưu khi không có diện tích: Bước 7 ghi "Không đo", "Chưa có số đo tự động"; ảnh lưu diện tích null (không phải 0), số AI null',
      noArea && im?.areaCm2 === null && (im?.capture?.automaticMeasurement?.areaCm2 ?? null) === null && ev?.areaCm2 !== 0, `ảnh=${im?.areaCm2} AI=${im?.capture?.automaticMeasurement?.areaCm2} đánh giá=${ev?.areaCm2}`);
    rec('T10b', 'Đau bằng 0 được lưu đúng là 0 (không bị coi là thiếu)', ev?.labels?.pain === 0, `pain=${ev?.labels?.pain}`);
    rec('T19', 'Lưu revPWAT từ luồng chụp: 8 điểm, tổng 9 do kho tính, "Không có bất thường" lưu 0 điểm không yếu tố, nguồn bác sĩ; không có mức độ cũ',
      ev?.labels?.pwat?.totalScore === 9 && ev?.labels?.pwat?.scores?.periwoundSkinViability === 0 && ev?.labels?.pwat?.selectedSkinFactors?.length === 0 && ev?.labels?.pwat?.source === 'doctor' && ev?.labels?.severity === undefined,
      JSON.stringify(ev?.labels?.pwat?.scores));
    rec('T16', 'Lưu ảnh theo dõi vết cũ: không tạo vết mới, ảnh và đánh giá gắn đúng VT01 và BN001, đúng thời điểm chụp',
      after.wounds.length === before.wounds.length && im?.woundId === 'w-1' && im?.patientId === before.wounds.find((w) => w.id === 'w-1').patientId && ev?.imageId === im?.id && !!im?.capture?.capturedAt && /\/wounds\/w-1/.test(p.url()),
      `${before.wounds.length}->${after.wounds.length} ${im?.woundId} ${p.url()}`);
    // Trạng thái dữ liệu của ảnh bị bác bỏ (02/12/2026: màn Dữ liệu gộp vào Hình ảnh; ô ảnh ghi trạng thái trong nhãn đọc màn hình).
    await p.goto(BASE + '/doctor/images'); await p.waitForTimeout(1500);
    const rowRejected = /chờ bác sĩ xác nhận nhãn/i.test(await p.getByTestId(`anh-${im.id}`).first().getAttribute('aria-label').catch(() => '') || '') ? 1 : 0;
    rec('T04b', 'Ảnh bị bác bỏ vùng khoanh xếp "Chờ bác sĩ xác nhận nhãn" (quy tắc xuất 07/12/2026), không vào nhóm đủ điều kiện xuất', rowRejected === 1, im.id);
    rec('T-ERR', 'Không có lỗi JavaScript', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  // ---- T03: không có kết quả khoanh vùng ----
  {
    const p = await newPage(bWound, () => { window.__TEST_NO_DETECT__ = true; });
    await login(p);
    await startB(p);
    const res = await text(p, 'ket-qua-phan-tich');
    if (!/Chưa xác định/.test(res)) rec('T03', 'Không có kết quả khoanh vùng', null, `bản dựng không có dòng kiểm thử: ${res.slice(0, 80)}`);
    else {
      await shot(p, 'T03-buoc-4-khong-khoanh');
      await click(btn(p, 'Tiếp'), 800);
      const opts = await vis(p.locator('[data-testid="kiem-chung"]')).last().getByRole('radio').allInnerTexts();
      await shot(p, 'T03-buoc-5');
      rec('T03', 'Không khoanh được: Bước 4 ghi "Chưa xác định", không có viền; Bước 5 chỉ cho "Không có kết quả để kiểm chứng"',
        /Vùng vết thương Chưa xác định/.test(res) && opts.length === 1 && /Không có kết quả để kiểm chứng/.test(opts[0]) && (await p.getByRole('switch', { name: 'Hiện viền khoanh' }).count()) === 0, opts.join(' / '));
    }
    await p.context().close();
  }

  // ---- T05: ảnh không đạt điều kiện -> không chụp được, phải chỉnh và chụp lại ----
  {
    const p = await newPage(bDark); await login(p);
    await p.goto(BASE + '/guided-capture?woundId=w-1'); await p.waitForTimeout(1500);
    await click(btn(p, 'Mở camera'), 1500); await p.waitForTimeout(5000);
    const blocked = await vis(p.getByRole('button', { name: 'Chờ đạt điều kiện', exact: true })).count();
    const conds = await text(p, 'dieu-kien-chup');
    await shot(p, 'T05-khong-dat');
    rec('T05', 'Ảnh không đạt điều kiện: nút chụp khóa, hiện lý do và cách chỉnh; không sang Bước 4', blocked === 1 && /bước 3 trên 7/.test((await progress(p)) || ''), conds.slice(0, 140));
    await p.context().close();
  }

  // ---- T14: lưu thất bại rồi thử lại ----
  {
    const p = await newPage(bWound); await login(p);
    const before = await store(p);
    await startB(p);
    await click(btn(p, 'Tiếp'), 800); await click(radio(p, 'Phù hợp'));
    await click(btn(p, 'Tiếp'), 800); await fill(p); await click(btn(p, 'Tiếp'), 800);
    await p.evaluate((k) => { const orig = Storage.prototype.setItem; window.__origSet = orig; Storage.prototype.setItem = function (key, v) { if (key === k) throw new Error('Bộ nhớ máy đầy (giả lập)'); return orig.call(this, key, v); }; }, KEY);
    await click(btn(p, 'Lưu ảnh và đánh giá'), 2000);
    const err = await vis(p.getByRole('alert')).allInnerTexts();
    const stay = /bước 7 trên 7/.test((await progress(p)) || '');
    const mid = await store(p);
    await shot(p, 'T14-luu-that-bai');
    await p.evaluate(() => { Storage.prototype.setItem = window.__origSet; });
    await click(btn(p, 'Lưu ảnh và đánh giá'), 2500);
    const after = await store(p);
    rec('T14', 'Lưu thất bại: báo lỗi, giữ nguyên dữ liệu và ở Bước 7; thử lại lưu đúng một ảnh, một đánh giá (không trùng)',
      stay && err.some((t) => /Chưa lưu được/.test(t)) && mid.images.length === before.images.length && newOf(before, after, 'images').length === 1 && newOf(before, after, 'evaluations').length === 1 && /\/wounds\/w-1/.test(p.url()),
      `${err.join(' | ').slice(0, 140)} | ${p.url()}`);
    await p.context().close();
  }

  await bWound.close(); await bDark.close();
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  const pass = results.filter((r) => r.result === 'ĐẠT').length, skip = results.filter((r) => r.result === 'BỎ QUA').length;
  console.log(`Tổng: ${pass}/${results.length} đạt${skip ? `, ${skip} bỏ qua` : ''}`);
  process.exit(results.some((r) => r.result === 'LỖI') ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
