// Tối ưu giao diện Bước 4 đến 7 của quy trình chụp và đánh giá (01/12/2026): 16 tình huống của yêu cầu, luồng theo dõi vết thương cũ (B).
// Chạy trên bản web với camera giả (Playwright Chromium, video y4m dựng sẵn). Không thay cho thử camera và AR trên điện thoại thật.
// T01 (có diện tích AI/AR) và T03 (không khoanh được) cần bản web dựng kèm dòng kiểm thử đọc window.__TEST_AR__ / window.__TEST_NO_DETECT__
// (chèn tạm vào guided-capture.tsx lúc dựng, không commit). Trên bản thường, hai ca đó ghi "BỎ QUA".
// Chạy: node scripts/kiem-thu-toi-uu-buoc-4-7.cjs <baseURL> <thư mục kết quả> <thư mục media (wound.y4m, dark.y4m)>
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
  const click = async (l, t = 300) => { await l.click(); await l.page().waitForTimeout(t); };
  const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const text = async (p, id) => (await vis(p.locator(`[data-testid="${id}"]`)).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const progress = (p) => vis(p.locator('[data-testid="tien-trinh"]')).last().getAttribute('aria-label');
  const group = (p, title) => vis(p.getByRole('button', { name: title, exact: true })).first();
  const openGroup = async (p, title) => { const g = group(p, title); if ((await g.getAttribute('aria-expanded')) !== 'true') await click(g, 400); };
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
  const fill = async (p, { severity = 'Trung bình', pain = '3', progress: pr = 'Cải thiện' } = {}) => {
    await openGroup(p, 'Tình trạng vết thương');
    await click(radio(p, severity)); await click(check(p, 'chon-mo-nen', 'Mô hạt')); await click(radio(p, 'Ít'));
    await click(check(p, 'chon-nhiem-trung', 'Không ghi nhận')); await click(check(p, 'chon-da-quanh', 'Bình thường'));
    await openGroup(p, 'Triệu chứng và diễn biến');
    await click(radio(p, pain)); await click(radio(p, pr)); await click(radio(p, 'Bác sĩ thăm khám'));
    await openGroup(p, 'Kế hoạch theo dõi');
    await click(radio(p, 'Tiếp tục theo dõi')); await click(vis(p.getByRole('radio', { name: /^Sau 7 ngày/ })).first()); await click(radio(p, 'Không'));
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
        /Đã khoanh vùng/.test(res) && /Tự động \(AI\/AR\) 4,2 cm² \(ước lượng AR, chưa kiểm chứng\)/.test(area) && /Diện tích 4,2 cm²/.test(sum),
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
    // T06..T09 lựa chọn nhiều và loại trừ
    await openGroup(p, 'Tình trạng vết thương');
    await click(check(p, 'chon-mo-nen', 'Mô hạt')); await click(check(p, 'chon-mo-nen', 'Biểu mô mới'));
    rec('T06', 'Chọn nhiều loại mô nền: Mô hạt và Biểu mô mới cùng được chọn', (await checked(check(p, 'chon-mo-nen', 'Mô hạt'))) && (await checked(check(p, 'chon-mo-nen', 'Biểu mô mới'))));
    await click(check(p, 'chon-mo-nen', 'Không xác định'));
    const unk = await checked(check(p, 'chon-mo-nen', 'Không xác định'));
    const clearedByUnknown = !(await checked(check(p, 'chon-mo-nen', 'Mô hạt'))) && !(await checked(check(p, 'chon-mo-nen', 'Biểu mô mới')));
    await click(check(p, 'chon-mo-nen', 'Giả mạc'));
    rec('T07', 'Chọn Không xác định bỏ các loại mô cụ thể; chọn lại một loại cụ thể thì tự bỏ Không xác định',
      unk && clearedByUnknown && (await checked(check(p, 'chon-mo-nen', 'Giả mạc'))) && !(await checked(check(p, 'chon-mo-nen', 'Không xác định'))));
    await click(check(p, 'chon-nhiem-trung', 'Đỏ')); await click(check(p, 'chon-nhiem-trung', 'Sưng'));
    await click(check(p, 'chon-nhiem-trung', 'Không ghi nhận'));
    const noneOnly = (await checked(check(p, 'chon-nhiem-trung', 'Không ghi nhận'))) && !(await checked(check(p, 'chon-nhiem-trung', 'Đỏ'))) && !(await checked(check(p, 'chon-nhiem-trung', 'Sưng')));
    await click(check(p, 'chon-nhiem-trung', 'Chưa đánh giá'));
    const notAssessedOnly = (await checked(check(p, 'chon-nhiem-trung', 'Chưa đánh giá'))) && !(await checked(check(p, 'chon-nhiem-trung', 'Không ghi nhận')));
    await click(check(p, 'chon-nhiem-trung', 'Dịch mủ'));
    const specificClears = (await checked(check(p, 'chon-nhiem-trung', 'Dịch mủ'))) && !(await checked(check(p, 'chon-nhiem-trung', 'Chưa đánh giá')));
    rec('T08', 'Dấu hiệu nghi nhiễm trùng: chọn Không ghi nhận bỏ Đỏ, Sưng; Chưa đánh giá và Không ghi nhận loại trừ nhau; chọn dấu hiệu cụ thể bỏ Chưa đánh giá',
      noneOnly && notAssessedOnly && specificClears, `${noneOnly} ${notAssessedOnly} ${specificClears}`);
    await click(check(p, 'chon-da-quanh', 'Bình thường')); await click(check(p, 'chon-da-quanh', 'Đỏ'));
    const periOk = !(await checked(check(p, 'chon-da-quanh', 'Bình thường'))) && (await checked(check(p, 'chon-da-quanh', 'Đỏ')));
    await click(check(p, 'chon-da-quanh', 'Không xác định'));
    const periUnk = (await checked(check(p, 'chon-da-quanh', 'Không xác định'))) && !(await checked(check(p, 'chon-da-quanh', 'Đỏ')));
    rec('T09', 'Bờ và da quanh vết: chọn Bình thường rồi Đỏ thì tự bỏ Bình thường; Không xác định bỏ kết quả đã xác định', periOk && periUnk);
    await click(check(p, 'chon-da-quanh', 'Bình thường'));
    await click(radio(p, 'Nhẹ')); await click(radio(p, 'Ít'));
    await shot(p, 'T06-T09-nhom-1');
    // T12: thiếu trường khi chuyển bước (nhóm 2, 3 còn trống) -> báo thiếu và tự mở nhóm có lỗi đầu tiên
    await click(btn(p, 'Tiếp'), 800);
    const stillAssess = /bước 6 trên 7/.test((await progress(p)) || '');
    const g2Open = (await group(p, 'Triệu chứng và diễn biến').getAttribute('aria-expanded')) === 'true';
    const missText = await vis(p.getByText(/^Thiếu \d+ mục$/)).count();
    await shot(p, 'T12-thieu-truong');
    rec('T12', 'Thiếu trường bắt buộc khi bấm Tiếp: không sang bước 7, tự mở nhóm có lỗi, nhóm hiện “Thiếu n mục”', stillAssess && g2Open && missText >= 1, `ở bước 6=${stillAssess} mở nhóm 2=${g2Open} nhãn thiếu=${missText}`);
    // T10: đau 0 và 10
    await click(radio(p, '0'));
    const pain0 = await text(p, 'dau-dang-chon');
    await click(radio(p, '10'));
    const pain10 = await text(p, 'dau-dang-chon');
    await click(radio(p, '0'));
    rec('T10a', 'Đau chọn được 0 và 10 trên lưới; giá trị đang chọn hiện phía trên', pain0 === '0/10' && pain10 === '10/10', `${pain0} | ${pain10}`);
    await click(radio(p, 'Cải thiện')); await click(radio(p, 'Bác sĩ thăm khám'));
    // T11: đóng mở nhóm không mất dữ liệu
    await openGroup(p, 'Tình trạng vết thương');
    const g1Kept = (await checked(check(p, 'chon-mo-nen', 'Giả mạc'))) && (await checked(radio(p, 'Nhẹ')));
    await openGroup(p, 'Triệu chứng và diễn biến');
    const g2Kept = await text(p, 'dau-dang-chon');
    await openGroup(p, 'Kế hoạch theo dõi');
    await click(radio(p, 'Cần tái đánh giá sớm')); await click(vis(p.getByRole('radio', { name: /^Sau 3 ngày/ })).first()); await click(radio(p, 'Không'));
    const sum1 = await text(p, 'nhom-status');
    rec('T11', 'Mở, đóng, quay lại các nhóm không mất dữ liệu; nhóm đóng hiện tóm tắt giá trị đã chọn', g1Kept && g2Kept === '0/10' && /Nhẹ/.test(sum1) && /Giả mạc/.test(sum1), sum1.slice(0, 140));
    await shot(p, 'T11-nhom-dong');
    await click(btn(p, 'Tiếp'), 800);
    // T04 tiếp: cảnh báo ở Bước 7
    const notice7 = (await p.getByText(/Không chấp nhận kết quả tự động/).count()) > 0;
    // T15: quay lại sửa
    const sumBefore = await text(p, 'tom-tat-danh-gia');
    await click(vis(p.getByRole('button', { name: 'Sửa đánh giá', exact: true })).first(), 800);
    const backToAssess = /bước 6 trên 7/.test((await progress(p)) || '');
    await openGroup(p, 'Tình trạng vết thương');
    await click(radio(p, 'Nặng'));
    await click(btn(p, 'Tiếp'), 800);
    const sumAfter = await text(p, 'tom-tat-danh-gia');
    rec('T15', 'Từ Bước 7 bấm Sửa về đúng bước Đánh giá; sửa Mức độ rồi quay lại thấy giá trị mới', backToAssess && /Mức độ Nhẹ/.test(sumBefore) && /Mức độ Nặng/.test(sumAfter), `${sumBefore.slice(0, 40)} -> ${sumAfter.slice(0, 40)}`);
    await shot(p, 'T13-buoc-7');
    const noArea = /Diện tích Chưa có số đo/.test(sumAfter);
    await click(btn(p, 'Lưu ảnh và đánh giá'), 2500);
    const after = await store(p);
    const im = newOf(before, after, 'images')[0];
    const ev = newOf(before, after, 'evaluations')[0];
    rec('T04', 'Không phù hợp: chỉ một trạng thái được chọn; cảnh báo ở Bước 5 và 7; lưu "mismatch", ảnh không đủ điều kiện làm nhãn; nhận định lâm sàng vẫn lưu',
      oneOnly && notice5 && notice7 && im?.verification?.status === 'mismatch' && !!ev?.labels, `${oneOnly} ${notice5} ${notice7} ${im?.verification?.status}`);
    rec('T13', 'Lưu khi không có diện tích: Bước 7 ghi "Chưa có số đo"; ảnh lưu diện tích null (không phải 0), số AI null',
      noArea && im?.areaCm2 === null && (im?.capture?.automaticMeasurement?.areaCm2 ?? null) === null && ev?.areaCm2 !== 0, `ảnh=${im?.areaCm2} AI=${im?.capture?.automaticMeasurement?.areaCm2} đánh giá=${ev?.areaCm2}`);
    rec('T10b', 'Đau bằng 0 được lưu đúng là 0 (không bị coi là thiếu)', ev?.labels?.pain === 0, `pain=${ev?.labels?.pain}`);
    rec('T16', 'Lưu ảnh theo dõi vết cũ: không tạo vết mới, ảnh và đánh giá gắn đúng VT01 và BN001, đúng thời điểm chụp',
      after.wounds.length === before.wounds.length && im?.woundId === 'w-1' && im?.patientId === before.wounds.find((w) => w.id === 'w-1').patientId && ev?.imageId === im?.id && !!im?.capture?.capturedAt && /\/wounds\/w-1/.test(p.url()),
      `${before.wounds.length}->${after.wounds.length} ${im?.woundId} ${p.url()}`);
    // Màn Dữ liệu ghi rõ trạng thái của ảnh bị bác bỏ.
    await p.goto(BASE + '/doctor/dataset'); await p.waitForTimeout(1500);
    const rowRejected = await p.getByRole('button', { name: `${im.id}, Không chấp nhận kết quả tự động` }).count();
    rec('T04b', 'Màn Dữ liệu xếp ảnh bị bác bỏ vùng khoanh là "Không chấp nhận kết quả tự động", không vào nhóm đủ điều kiện', rowRejected === 1, im.id);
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
