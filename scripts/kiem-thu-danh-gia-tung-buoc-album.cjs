// 02/12/2026: kiểm thử hai thay đổi giao diện trên nhánh thuyết trình:
// (1) Đánh giá mới dạng wizard (mỗi màn một tiêu chí, màn Xem lại, lưu), (2) album ảnh ba tầng (lưới, Xem ảnh, Chi tiết ảnh).
// Bước 6 của quy trình chụp dùng cùng wizard và được kiểm ở scripts/kiem-thu-toi-uu-buoc-4-7.cjs (T11, T12, T15, T17, T18).
// Chạy trên bản web tĩnh, dữ liệu mô phỏng, Playwright Chromium. Không thay cho thử trên điện thoại thật.
// Chạy: node scripts/kiem-thu-danh-gia-tung-buoc-album.cjs <baseURL> <thư mục kết quả>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8802';
const OUT = process.argv[3] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
const rec = (id, name, pass, detail = '') => {
  const result = pass ? 'ĐẠT' : 'LỖI';
  results.push({ id, name, result, detail: String(detail) });
  console.log(result.padEnd(6), id, name, detail ? `| ${detail}` : '');
};

(async () => {
  const b = await chromium.launch();
  const newPage = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'vi-VN' });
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
  const click = async (l, t = 350) => { await l.click(); await l.page().waitForTimeout(t); };
  const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const text = async (p, id) => (await vis(p.locator(`[data-testid="${id}"]`)).last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const crit = async (p) => ((await vis(p.locator('[data-testid^="tieu-chi-"]')).first().getAttribute('data-testid').catch(() => '')) || '').replace('tieu-chi-', '');
  const next = (p) => click(btn(p, 'Tiếp'), 400);
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  const go = async (p, url, t = 1500) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const login = async (p) => {
    await go(p, '/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi');
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  const ORDER = ['severity', 'tissue', 'exudate', 'infection', 'periwound', 'pain', 'progress', 'symptomSource', 'followUp', 'reviewDate', 'visibleToPatient'];

  // ================= Đánh giá mới (wizard) =================
  {
    const p = await newPage(); await login(p);
    const before = await store(p);
    await go(p, '/evaluate/w-1?imageId=IMG0003');
    const seq = []; const counts = []; const preChecked = []; const groups = []; const progress = [];
    const look = async () => {
      seq.push(await crit(p));
      counts.push(await vis(p.locator('[data-testid^="tieu-chi-"]')).count());
      preChecked.push(await vis(p.locator('[aria-checked="true"]')).count());
      groups.push(await text(p, 'nhom-danh-gia'));
      progress.push(await vis(p.locator('[data-testid="tien-do-danh-gia"]')).first().getAttribute('aria-label'));
    };
    // E03: Tiếp khi chưa chọn
    await look();
    await next(p);
    const err = await text(p, 'loi-tieu-chi');
    rec('E03', 'Tiếp khi tiêu chí chưa chọn: đứng lại, báo lỗi tại tiêu chí', (await crit(p)) === 'severity' && /Chọn mức độ/.test(err), err);
    await shot(p, 'E01-tieu-chi-1');
    await click(radio(p, 'Trung bình')); await next(p);
    await look();
    // E04: loại trừ ở Mô nền
    await click(check(p, 'chon-mo-nen', 'Mô hạt')); await click(check(p, 'chon-mo-nen', 'Biểu mô mới'));
    const multi = (await checked(check(p, 'chon-mo-nen', 'Mô hạt'))) && (await checked(check(p, 'chon-mo-nen', 'Biểu mô mới'))) && (await crit(p)) === 'tissue';
    await click(check(p, 'chon-mo-nen', 'Không xác định'));
    const unk = (await checked(check(p, 'chon-mo-nen', 'Không xác định'))) && !(await checked(check(p, 'chon-mo-nen', 'Mô hạt')));
    await click(check(p, 'chon-mo-nen', 'Mô hạt'));
    const unkCleared = !(await checked(check(p, 'chon-mo-nen', 'Không xác định')));
    await click(check(p, 'chon-mo-nen', 'Biểu mô mới'));
    await shot(p, 'E02-tieu-chi-2-chon-nhieu');
    await next(p);
    await look(); await click(radio(p, 'Ít')); await next(p);
    await look();
    await click(check(p, 'chon-nhiem-trung', 'Đỏ')); await click(check(p, 'chon-nhiem-trung', 'Không ghi nhận'));
    const noneClears = !(await checked(check(p, 'chon-nhiem-trung', 'Đỏ'))) && (await checked(check(p, 'chon-nhiem-trung', 'Không ghi nhận')));
    await click(check(p, 'chon-nhiem-trung', 'Chưa đánh giá'));
    const notAssessed = (await checked(check(p, 'chon-nhiem-trung', 'Chưa đánh giá'))) && !(await checked(check(p, 'chon-nhiem-trung', 'Không ghi nhận')));
    rec('E04', 'Chọn nhiều không tự chuyển bước; nhãn loại trừ đúng (Không xác định ở Mô nền; Không ghi nhận, Chưa đánh giá ở nhiễm trùng)', multi && unk && unkCleared && noneClears && notAssessed, `${multi} ${unk} ${unkCleared} ${noneClears} ${notAssessed}`);
    await next(p);
    await look(); await click(check(p, 'chon-da-quanh', 'Bình thường')); await next(p);
    await look(); await click(radio(p, '4')); await next(p);
    await look(); await click(radio(p, 'Cải thiện')); await next(p);
    await look(); await click(radio(p, 'Bác sĩ thăm khám')); await next(p);
    await look(); await click(radio(p, 'Tiếp tục theo dõi')); await next(p);
    await look(); await click(vis(p.getByRole('radio', { name: /^Sau 7 ngày/ })).first()); await next(p);
    await look();
    // E05: quay lại giữ lựa chọn
    for (let i = 0; i < 7; i++) await click(btn(p, 'Quay lại'), 250);
    const backAtInfection = (await crit(p)) === 'infection' && (await checked(check(p, 'chon-nhiem-trung', 'Chưa đánh giá')));
    await click(btn(p, 'Quay lại'), 250); await click(btn(p, 'Quay lại'), 250);
    const backAtTissue = (await crit(p)) === 'tissue' && (await checked(check(p, 'chon-mo-nen', 'Mô hạt'))) && (await checked(check(p, 'chon-mo-nen', 'Biểu mô mới')));
    for (let i = 0; i < 9; i++) await next(p);
    const forwardKept = (await crit(p)) === 'visibleToPatient';
    rec('E05', 'Quay lại tiêu chí trước không mất lựa chọn; đi tiếp lại đúng chỗ', backAtInfection && backAtTissue && forwardKept, `${backAtInfection} ${backAtTissue} ${forwardKept}`);
    await click(radio(p, 'Không'));
    rec('E01', 'Mỗi màn một tiêu chí; 11 tiêu chí đúng thứ tự; tên nhóm đổi Tình trạng -> Triệu chứng -> Kế hoạch; tiến độ "bước n trên 11"',
      JSON.stringify(seq) === JSON.stringify(ORDER) && counts.every((c) => c === 1) && groups[0] === 'Tình trạng vết thương' && groups[5] === 'Triệu chứng và diễn biến' && groups[8] === 'Kế hoạch theo dõi'
      && /bước 1 trên 11/.test(progress[0]) && /bước 11 trên 11/.test(progress[10]), `${seq.join(',')} | ${counts.join('')}`);
    rec('E02', 'Mở mỗi tiêu chí lần đầu không có lựa chọn nào được chọn sẵn', preChecked.every((n) => n === 0), preChecked.join(','));
    await next(p);
    // E06: màn Xem lại hiện giá trị thật; Sửa về đúng tiêu chí; nhóm khác giữ nguyên
    const rv1 = await text(p, 'xem-lai-danh-gia');
    const refCard = await text(p, 'anh-tham-chieu-xem-lai');
    const refImg = await vis(p.locator('[data-testid="anh-tham-chieu-xem-lai"] img')).count();
    rec('E10', 'Màn Xem lại hiện ảnh tham chiếu đã gắn (ảnh thu nhỏ, mã ảnh, ngày, kiểm chứng) phía trên kết quả sẽ lưu', /IMG0003/.test(refCard) && refImg > 0, `${refCard} | img ${refImg}`);
    const mid = await store(p);
    await shot(p, 'E06-xem-lai');
    const showsReal = /Mức độ Trung bình/.test(rv1) && /Mô hạt, Biểu mô mới/.test(rv1) && /Chưa đánh giá/.test(rv1) && /Đau 4\/10/.test(rv1) && /Hiển thị cho bệnh nhân Không/.test(rv1);
    await click(vis(p.getByRole('button', { name: 'Sửa triệu chứng và diễn biến', exact: true })).first(), 600);
    const atPain = (await crit(p)) === 'pain' && (await vis(p.locator('[data-testid="dau-dang-chon"]')).first().innerText()) === '4/10';
    await click(radio(p, '6'));
    await click(btn(p, 'Xong, về Xem lại'), 600);
    const rv2 = await text(p, 'xem-lai-danh-gia');
    rec('E06', 'Xem lại hiện đúng giá trị đã chọn; Sửa nhóm về đúng tiêu chí; về Xem lại thấy giá trị mới, nhóm khác không đổi',
      showsReal && atPain && /Đau 6\/10/.test(rv2) && /Mức độ Trung bình/.test(rv2) && /Tiếp tục theo dõi/.test(rv2), `${rv1.slice(0, 80)} || ${rv2.slice(0, 80)}`);
    rec('E07', 'Chưa bấm Lưu thì không ghi đánh giá xuống kho', mid.evaluations.length === before.evaluations.length, `${before.evaluations.length} -> ${mid.evaluations.length}`);
    // E08: lưu đúng vết thương, ảnh, giữ "Chưa đánh giá" (không thành "Không ghi nhận")
    const ref = await text(p, 'xem-lai-danh-gia');
    await click(btn(p, 'Lưu đánh giá'), 2000);
    const after = await store(p);
    const ev = after.evaluations.find((e) => !before.evaluations.some((x) => x.id === e.id));
    rec('E08', 'Lưu một đánh giá cho đúng VT01 và ảnh IMG0003 (mở từ imageId); nhãn đúng như chọn; "Chưa đánh giá" giữ nguyên',
      after.evaluations.length === before.evaluations.length + 1 && ev?.woundId === 'w-1' && ev?.imageId === 'IMG0003' && ev?.labels?.severity === 'moderate'
      && JSON.stringify(ev?.labels?.infection) === JSON.stringify(['not_assessed']) && ev?.labels?.pain === 6 && ev?.labels?.visibleToPatient === false && /\/wounds\/w-1/.test(p.url()),
      `${ev?.woundId} ${ev?.imageId} ${JSON.stringify(ev?.labels?.infection)} pain=${ev?.labels?.pain} ${p.url()} | ${ref.length}`);
    // E11: Chi tiết ảnh sau khi lưu dùng cùng thành phần trình bày, chỉ xem (không có nút Sửa), giá trị khớp nhãn đã lưu.
    await go(p, '/images/IMG0003');
    await click(vis(p.getByText('Đánh giá lâm sàng', { exact: true })).first(), 500);
    const saved = await text(p, 'ket-qua-danh-gia-anh');
    const editBtns = await vis(p.locator('[data-testid="ket-qua-danh-gia-anh"]').getByRole('button')).count();
    await shot(p, 'E11-chi-tiet-anh-danh-gia');
    rec('E11', 'Chi tiết ảnh hiện đánh giá đã lưu bằng cùng thành phần với Xem lại (ba nhóm, đúng giá trị), chỉ xem, không có nút Sửa',
      /TÌNH TRẠNG VẾT THƯƠNG/i.test(saved) && /Mức độ Trung bình/.test(saved) && /Đau 6\/10/.test(saved) && /Chưa đánh giá/.test(saved) && editBtns === 0, `${saved.slice(0, 120)} | nút ${editBtns}`);
    rec('E09', 'Không lỗi JavaScript ở Đánh giá mới', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  // ================= Album ảnh ba tầng =================
  {
    const p = await newPage(); await login(p);
    const d = await store(p);
    const me = d.accounts?.find((a) => a.username === 'bacsi')?.id ?? 'u-bs1';
    const mine = d.patients.filter((x) => x.doctorId === me && !x.archivedAt).map((x) => x.id);
    const expect = d.images.filter((im) => mine.includes(im.patientId));
    await go(p, '/doctor/images');
    const tiles = vis(p.locator('[data-testid^="anh-IMG"]'));
    const n = await tiles.count();
    const b0 = await tiles.nth(0).boundingBox(); const b1 = await tiles.nth(1).boundingBox(); const b2 = await tiles.nth(2).boundingBox();
    rec('G01', 'Album mặc định là lưới hai cột, đủ ảnh của các hồ sơ bác sĩ phụ trách', n === expect.length && Math.abs(b0.y - b1.y) < 2 && b1.x > b0.x + 50 && b2.y > b0.y + 50 && Math.abs(b2.x - b0.x) < 2, `${n}/${expect.length}`);
    const img = await tiles.nth(0).locator('img').first().evaluate((el) => ({ fit: getComputedStyle(el).objectFit, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height })).catch(() => null);
    rec('G02', 'Ảnh thu nhỏ cùng tỉ lệ 4:3, cắt vừa khung (object-fit cover), không kéo giãn', !!img && img.fit === 'cover' && Math.abs(img.w / img.h - 4 / 3) < 0.05, JSON.stringify(img));
    const t0 = (await tiles.nth(0).innerText()).split('\n').map((x) => x.trim()).filter(Boolean);
    rec('G03', 'Mỗi ô chỉ có trạng thái đo, ngày chụp, một dòng "BN · VT"; không có mã IMG, nhận diện, kiểm chứng', t0.length <= 3 && t0.some((x) => /^\d{2}\/\d{2}\/\d{4}$/.test(x)) && t0.some((x) => /^BN\S* · VT\d+$/.test(x)) && !/IMG|Nhận diện|Kiểm chứng/.test(t0.join(' ')), t0.join(' | '));
    await shot(p, 'G01-album');
    // G04, G05: chạm lần một mở Xem ảnh đúng ảnh, đúng vết, đúng hồ sơ
    await p.getByLabel('Lọc theo mã bệnh nhân').fill('BN001'); await p.waitForTimeout(500);
    const nFiltered = await vis(p.locator('[data-testid^="anh-IMG"]')).count();
    // 02/12/2026 (bộ lọc thu gọn): Lọc -> Ngày chụp -> 90 ngày gần nhất -> Áp dụng.
    await click(p.getByTestId('nut-loc'), 500); await click(vis(p.getByTestId('loc-range')).first(), 400);
    await click(vis(p.getByRole('radio', { name: '90 ngày gần nhất', exact: true })).first(), 400);
    await click(vis(p.getByRole('button', { name: 'Áp dụng', exact: true })).first(), 500);
    const filteredBefore = await vis(p.locator('[data-testid^="anh-IMG"]')).count();
    const target = vis(p.locator('[data-testid^="anh-IMG"]')).nth(1);
    const imgId = (await target.getAttribute('data-testid')).replace('anh-', '');
    const im = d.images.find((x) => x.id === imgId);
    await click(target, 1500);
    const prevUrl = p.url();
    const info = await text(p, 'thong-tin-xem-truoc');
    const pat = d.patients.find((x) => x.id === im.patientId); const wd = d.wounds.find((x) => x.id === im.woundId);
    const viewer = await vis(p.locator('[data-testid="trinh-xem-anh"]')).count();
    const body = await p.evaluate(() => document.body.innerText);
    rec('G04', 'Chạm ô lần một mở màn Xem ảnh của đúng ảnh, đúng vết thương và hồ sơ', prevUrl.includes(`/wound-history/${im.woundId}/anh/${imgId}`) && info.includes(imgId) && info.includes(pat.code) && info.includes(wd.code), `${prevUrl} | ${info}`);
    rec('G05', 'Xem ảnh: ảnh lớn, ngữ cảnh ngắn, nút Xem chi tiết; không có nhận diện, kiểm chứng, nhãn, lịch sử', viewer === 1 && (await vis(p.getByRole('button', { name: 'Xem chi tiết', exact: true })).count()) === 1
      && !/Nhận diện|Kiểm chứng|Nhãn ảnh|Lịch sử sửa/.test(body), info);
    await shot(p, 'G05-xem-anh');
    // G06: chạm ảnh lần hai mở Chi tiết ảnh, đủ dữ liệu
    await click(vis(p.locator('[data-testid="anh-xem-truoc"]')).first(), 1500);
    const detUrl = p.url();
    const det = await p.evaluate(() => document.body.innerText);
    rec('G06', 'Chạm ảnh ở màn Xem ảnh mở Chi tiết ảnh; chi tiết còn đủ: đo và kiểm chứng, nhãn, thông tin kỹ thuật, lịch sử, yêu cầu chụp lại',
      detUrl.endsWith(`/images/${imgId}`) && /Đo và kiểm chứng/.test(det) && /Nhãn ảnh/.test(det) && /Thông tin lần chụp và kỹ thuật/.test(det) && /Lịch sử/.test(det) && /chụp lại/i.test(det), detUrl);
    await shot(p, 'G06-chi-tiet');
    // G07, G08: quay lại Xem ảnh rồi album; ô tìm và bộ lọc giữ nguyên
    await p.goBack(); await p.waitForTimeout(1200);
    const backPreview = p.url() === prevUrl;
    await click(vis(p.getByRole('button', { name: 'Xem chi tiết', exact: true })).first(), 1500);
    const viaButton = p.url().endsWith(`/images/${imgId}`);
    await p.goBack(); await p.waitForTimeout(1000);
    await p.goBack(); await p.waitForTimeout(1500);
    const q = await p.getByLabel('Lọc theo mã bệnh nhân').inputValue().catch(() => '');
    const filteredAfter = await vis(p.locator('[data-testid^="anh-IMG"]')).count();
    const filterSum = await p.getByText(/^90 ngày$/).count();
    rec('G07', 'Nút Xem chi tiết mở Chi tiết ảnh; quay lại: Chi tiết -> Xem ảnh -> Album', backPreview && viaButton && /\/doctor\/images/.test(p.url()), p.url());
    rec('G08', 'Quay về album giữ từ khóa tìm kiếm và bộ lọc', q === 'BN001' && filteredAfter === filteredBefore && filterSum >= 1 && nFiltered >= filteredBefore, `"${q}" ${filteredBefore}->${filteredAfter}`);
    // G09: chạm đúp vào ảnh ở Xem ảnh: chỉ mở chi tiết của đúng ảnh đó một lần (ứng dụng không có chạm đúp phóng to)
    await click(vis(p.locator(`[data-testid="anh-${imgId}"]`)).first(), 1500);
    await vis(p.locator('[data-testid="anh-xem-truoc"]')).first().dblclick(); await p.waitForTimeout(1500);
    const dblUrl = p.url();
    await p.goBack(); await p.waitForTimeout(1200);
    rec('G09', 'Chạm đúp ở Xem ảnh không gây điều hướng sai: tới Chi tiết của đúng ảnh, một lần quay lại về Xem ảnh', dblUrl.endsWith(`/images/${imgId}`) && p.url() === prevUrl, `${dblUrl} -> ${p.url()}`);
    rec('G10', 'Không lỗi JavaScript ở album', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  // G11: vị trí cuộn được giữ khi quay lại; G12: danh sách dài (thêm 150 ảnh thử trong bộ nhớ trình duyệt) không lỗi, chỉ dựng phần đang thấy
  {
    const p = await newPage(); await login(p);
    await p.evaluate((k) => {
      const d = JSON.parse(localStorage.getItem(k));
      const base = d.images.find((x) => x.id === 'IMG0003');
      for (let i = 1; i <= 150; i++) d.images.push({ ...base, id: `IMGT${String(i).padStart(3, '0')}`, captureDate: base.captureDate, labelHistory: [] });
      localStorage.setItem(k, JSON.stringify(d));
    }, KEY);
    await go(p, '/doctor/images', 2500);
    const total = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).images.length, KEY);
    const rendered = await p.locator('[data-testid^="anh-IMG"]').count();
    // Cuộn vùng danh sách xuống 2400 px
    const scroller = async (y) => p.evaluate((yy) => {
      const el = [...document.querySelectorAll('div')].filter((x) => /(auto|scroll)/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight + 200).sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
      if (!el) return -1; if (yy !== null) el.scrollTop = yy; return el.scrollTop;
    }, y);
    await scroller(2400); await p.waitForTimeout(800);
    const pos = await scroller(null);
    const tile = vis(p.locator('[data-testid^="anh-IMG"]')).nth(2);
    const tid = await tile.getAttribute('data-testid');
    await click(tile, 1500);
    const okPrev = /\/anh\//.test(p.url());
    await p.goBack(); await p.waitForTimeout(1500);
    const pos2 = await scroller(null);
    rec('G11', 'Quay lại album giữ vị trí cuộn', okPrev && pos > 1000 && Math.abs(pos2 - pos) < 40, `${tid} ${pos} -> ${pos2}`);
    await scroller(999999); await p.waitForTimeout(1200);
    const broken = await p.evaluate(() => [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth === 0).length);
    rec('G12', 'Danh sách dài (thêm 150 ảnh thử): không lỗi, không ảnh hỏng, chỉ dựng một phần ô', p.errors.length === 0 && broken === 0 && rendered < total, `tổng ${total}, dựng lúc đầu ${rendered}, ảnh hỏng ${broken}`);
    await p.context().close();
  }

  // G13: thẻ Ảnh của trang vết thương và lưới ảnh ở Lịch sử vết thương cũng mở Xem ảnh, quay về đúng màn nguồn
  {
    const p = await newPage(); await login(p);
    await go(p, '/wounds/w-1');
    await click(vis(p.getByRole('button', { name: /^Ảnh mới nhất, chụp ngày/ })).first(), 1500);
    const u1 = p.url();
    await p.goBack(); await p.waitForTimeout(1200);
    const back1 = /\/wounds\/w-1/.test(p.url());
    await go(p, '/wound-history/w-1?tab=anh');
    await click(vis(p.getByRole('button', { name: /^Xem ảnh IMG/ })).first(), 1500);
    const u2 = p.url();
    await p.goBack(); await p.waitForTimeout(1200);
    const back2 = /\/wound-history\/w-1/.test(p.url());
    rec('G13', 'Trang vết thương và lưới ảnh Lịch sử mở Xem ảnh; quay lại đúng màn nguồn', /\/wound-history\/w-1\/anh\//.test(u1) && back1 && /\/wound-history\/w-1\/anh\//.test(u2) && back2, `${u1} | ${u2}`);
    await p.context().close();
  }

  await b.close();
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  const pass = results.filter((r) => r.result === 'ĐẠT').length;
  console.log(`Tổng: ${pass}/${results.length} đạt`);
  process.exit(results.some((r) => r.result === 'LỖI') ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
