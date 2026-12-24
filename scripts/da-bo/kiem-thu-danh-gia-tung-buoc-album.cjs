// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 02/12/2026: kiểm thử hai thay đổi giao diện trên nhánh thuyết trình:
// (1) Đánh giá mới dạng wizard (mỗi màn một tiêu chí, màn Xem lại, lưu); 02/12/2026 chuyển sang revPWAT 8 tiêu chí, (2) album ảnh ba tầng (lưới, Xem ảnh, Chi tiết ảnh).
// Bước 6 của quy trình chụp dùng cùng wizard và được kiểm ở scripts/kiem-thu-toi-uu-buoc-4-7.cjs (T11, T12, T15, T17, T18).
// Chạy trên bản web tĩnh, dữ liệu mô phỏng, Playwright Chromium. Không thay cho thử trên điện thoại thật.
// Chạy: node scripts/da-bo/kiem-thu-danh-gia-tung-buoc-album.cjs <baseURL> <thư mục kết quả>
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
  const ORDER = ['size', 'depth', 'necroticTissueType', 'necroticTissueAmount', 'granulationTissueType', 'granulationTissueAmount', 'edges', 'periwoundSkinViability',
    'exudate', 'infection', 'pain', 'progress', 'symptomSource', 'followUp', 'reviewDate', 'visibleToPatient'];
  const score = (p, n) => vis(p.getByRole('radio', { name: new RegExp(`^${n} điểm:`) })).first();
  const NA = 'Chưa đủ thông tin để chấm';

  // ================= Đánh giá mới (wizard revPWAT, 02/12/2026) =================
  {
    const p = await newPage(); await login(p);
    const before = await store(p);
    await go(p, '/evaluate/w-1?imageId=IMG0003');
    const seq = []; const counts = []; const preChecked = []; const groups = []; const units = []; const photos = [];
    const look = async () => {
      seq.push(await crit(p));
      counts.push(await vis(p.locator('[data-testid^="tieu-chi-"]')).count());
      preChecked.push(await vis(p.locator('[aria-checked="true"]')).count());
      groups.push(await text(p, 'nhom-danh-gia'));
      units.push(await text(p, 'so-tieu-chi'));
      photos.push(await vis(p.locator('[data-testid="anh-tham-chieu-tieu-chi"] img')).count());
    };
    // E03: Tiếp khi chưa chọn
    await look();
    await next(p);
    const err = await text(p, 'loi-tieu-chi');
    rec('E03', 'Tiếp khi tiêu chí chưa chọn: đứng lại, báo lỗi tại tiêu chí', (await crit(p)) === 'size' && /Chọn mức điểm cho kích thước/.test(err), err);
    const sizeBox = await text(p, 'so-do-kich-thuoc');
    await shot(p, 'E01-pwat-tieu-chi-1-kich-thuoc');
    await click(score(p, 2));
    rec('E13', 'Tiêu chí Kích thước hiện số đo bác sĩ và AI kèm câu số đo AI không tương đương cách đo revPWAT; chọn mức không tự chuyển bước',
      /không mặc định tương đương cách đo của revPWAT/.test(sizeBox) && /Bác sĩ đo/.test(sizeBox) && /AI\/AR/.test(sizeBox) && (await crit(p)) === 'size' && await checked(score(p, 2)), sizeBox.slice(0, 120));
    await next(p);
    await look(); await click(radio(p, NA)); await shot(p, 'E02-pwat-tieu-chi-2-do-sau'); await next(p);
    await look(); await click(score(p, 1)); await next(p);
    await look(); await click(score(p, 1)); await next(p);
    await look(); await click(score(p, 1)); await next(p);
    await look(); await click(score(p, 2)); await shot(p, 'E02b-pwat-tieu-chi-6-ty-le-mo-hat'); await next(p);
    await look(); await click(score(p, 1)); await next(p);
    await look();
    // E04: da quanh vết thương: điểm theo số yếu tố; "Không có bất thường" và "Chưa đủ thông tin" loại trừ
    await click(check(p, 'chon-da-quanh', 'Đỏ tươi hoặc ban đỏ')); await click(check(p, 'chon-da-quanh', 'Phù nề')); await click(check(p, 'chon-da-quanh', 'Khô hoặc nứt nẻ'));
    const s3 = await text(p, 'diem-da-quanh');
    await click(check(p, 'chon-da-quanh', 'Phù nề')); await click(check(p, 'chon-da-quanh', 'Trầy da')); await click(check(p, 'chon-da-quanh', 'Chai')); await click(check(p, 'chon-da-quanh', 'Viêm da'));
    const s5 = await text(p, 'diem-da-quanh');
    await click(check(p, 'chon-da-quanh', 'Phù nề'));
    const s6 = await text(p, 'diem-da-quanh');
    await shot(p, 'E04-pwat-tieu-chi-8-da-quanh');
    await click(check(p, 'chon-da-quanh', 'Không có bất thường (đã đánh giá)'));
    const none = (await checked(check(p, 'chon-da-quanh', 'Không có bất thường (đã đánh giá)'))) && !(await checked(check(p, 'chon-da-quanh', 'Phù nề'))) && /0 điểm/.test(await text(p, 'diem-da-quanh'));
    await click(check(p, 'chon-da-quanh', NA));
    const na = (await checked(check(p, 'chon-da-quanh', NA))) && !(await checked(check(p, 'chon-da-quanh', 'Không có bất thường (đã đánh giá)'))) && /không tính tổng/.test(await text(p, 'diem-da-quanh'));
    await click(check(p, 'chon-da-quanh', 'Đỏ tươi hoặc ban đỏ'));
    const naCleared = !(await checked(check(p, 'chon-da-quanh', NA)));
    await click(check(p, 'chon-da-quanh', 'Phù nề'));
    const s2 = await text(p, 'diem-da-quanh');
    rec('E04', 'Da quanh vết: 3 yếu tố = 2 điểm, 5 = 3, 6 = 4; "Không có bất thường" = 0 và bỏ yếu tố khác; "Chưa đủ thông tin" không tính tổng; chọn yếu tố thì bỏ lựa chọn loại trừ',
      /3 yếu tố · 2 điểm/.test(s3) && /5 yếu tố · 3 điểm/.test(s5) && /6 yếu tố · 4 điểm/.test(s6) && none && na && naCleared && /2 yếu tố · 2 điểm/.test(s2), `${s3} | ${s5} | ${s6} | ${none} ${na} ${naCleared} | ${s2}`);
    await next(p);
    await look(); await click(radio(p, 'Ít')); await next(p);
    await look();
    await click(check(p, 'chon-nhiem-trung', 'Đỏ')); await click(check(p, 'chon-nhiem-trung', 'Không ghi nhận'));
    const noneClears = !(await checked(check(p, 'chon-nhiem-trung', 'Đỏ'))) && (await checked(check(p, 'chon-nhiem-trung', 'Không ghi nhận')));
    await click(check(p, 'chon-nhiem-trung', 'Chưa đánh giá'));
    rec('E04b', 'Dấu hiệu nghi nhiễm trùng (nhóm lâm sàng bổ sung) giữ quy tắc loại trừ', noneClears && (await checked(check(p, 'chon-nhiem-trung', 'Chưa đánh giá'))));
    await next(p);
    await look(); await click(radio(p, '4')); await next(p);
    await look(); await click(radio(p, 'Cải thiện')); await next(p);
    await look(); await click(radio(p, 'Bác sĩ thăm khám')); await next(p);
    await look(); await click(radio(p, 'Tiếp tục theo dõi')); await next(p);
    await look(); await click(vis(p.getByRole('radio', { name: /^Sau 7 ngày/ })).first()); await next(p);
    await look();
    // E05: quay lại giữ lựa chọn (về tiêu chí da quanh và độ sâu), đi tiếp lại đúng chỗ
    for (let i = 0; i < 8; i++) await click(btn(p, 'Quay lại'), 250);
    const atSkin = (await crit(p)) === 'periwoundSkinViability' && (await checked(check(p, 'chon-da-quanh', 'Phù nề'))) && (await checked(check(p, 'chon-da-quanh', 'Đỏ tươi hoặc ban đỏ')));
    for (let i = 0; i < 6; i++) await click(btn(p, 'Quay lại'), 250);
    const atDepth = (await crit(p)) === 'depth' && (await checked(radio(p, NA)));
    for (let i = 0; i < 14; i++) await next(p);
    const forwardKept = (await crit(p)) === 'visibleToPatient';
    rec('E05', 'Quay lại tiêu chí trước không mất lựa chọn (da quanh, "Chưa đủ thông tin" ở độ sâu); đi tiếp lại đúng chỗ', atSkin && atDepth && forwardKept, `${atSkin} ${atDepth} ${forwardKept}`);
    await click(radio(p, 'Không'));
    rec('E01', 'Mỗi màn một tiêu chí; 16 bước đúng thứ tự (8 PWAT, 5 lâm sàng, 3 kế hoạch); tên nhóm đổi đúng; "Tiêu chí n/8", "Mục n/5", "Mục n/3"',
      JSON.stringify(seq) === JSON.stringify(ORDER) && counts.every((c) => c === 1) && groups[0] === 'PWAT' && groups[8] === 'Lâm sàng bổ sung' && groups[13] === 'Kế hoạch theo dõi'
      && units[0] === 'Tiêu chí 1/8' && units[2] === 'Tiêu chí 3/8' && units[7] === 'Tiêu chí 8/8' && units[8] === 'Mục 1/5' && units[15] === 'Mục 3/3', `${seq.join(',')} | ${counts.join('')} | ${units.join(',')}`);
    rec('E02', 'Mở mỗi tiêu chí lần đầu không có lựa chọn nào được chọn sẵn', preChecked.every((n) => n === 0), preChecked.join(','));
    rec('E12', 'Mỗi màn tiêu chí đều hiện ảnh tham chiếu đã gắn (IMG0003)', photos.every((n) => n >= 1), photos.join(','));
    await next(p);
    // E14: Xem lại: KẾT QUẢ PWAT "Chưa đủ dữ liệu" khi độ sâu chưa chấm; sửa độ sâu từ dòng thì có tổng
    const total1 = await text(p, 'ket-qua-pwat');
    const rv1 = await text(p, 'xem-lai-danh-gia');
    const refCard = await text(p, 'anh-tham-chieu-xem-lai');
    const refImg = await vis(p.locator('[data-testid="anh-tham-chieu-xem-lai"] img')).count();
    rec('E10', 'Màn Xem lại hiện ảnh tham chiếu đã gắn phía trên kết quả sẽ lưu', /IMG0003/.test(refCard) && refImg > 0, `${refCard} | img ${refImg}`);
    const mid = await store(p);
    await shot(p, 'E06-xem-lai-chua-du');
    await click(vis(p.locator('[data-testid="dong-depth"]')).first(), 600);
    const atDepth2 = (await crit(p)) === 'depth' && (await checked(radio(p, NA)));
    await click(score(p, 1));
    await click(btn(p, 'Xong, về Xem lại'), 600);
    const total2 = await text(p, 'ket-qua-pwat');
    await click(vis(p.getByRole('button', { name: 'Sửa đánh giá lâm sàng bổ sung', exact: true })).first(), 600);
    const atExudate = (await crit(p)) === 'exudate' && await checked(radio(p, 'Ít'));
    await click(btn(p, 'Xong, về Xem lại'), 600);
    await click(vis(p.locator('[data-testid="dong-pain"]')).first(), 600);
    await click(radio(p, '6'));
    await click(btn(p, 'Xong, về Xem lại'), 600);
    const rv2 = await text(p, 'xem-lai-danh-gia');
    await shot(p, 'E06-xem-lai');
    rec('E14', 'Xem lại: thiếu một tiêu chí thì "Chưa đủ dữ liệu" 7/8 (không thành 0); chấm đủ thì "KẾT QUẢ PWAT 11/32"', /Chưa đủ dữ liệu/.test(total1) && /7\/8/.test(total1) && atDepth2 && /11\/32/.test(total2), `${total1} || ${total2}`);
    rec('E06', 'Xem lại hiện đúng giá trị, ba nhóm có tiêu đề và "Sửa"; sửa một dòng về đúng tiêu chí, giá trị khác giữ nguyên',
      /Chi tiết 8 tiêu chí PWAT/.test(rv2) && /Đánh giá lâm sàng bổ sung/.test(rv2) && /Kế hoạch theo dõi/.test(rv2) && /Đỏ tươi hoặc ban đỏ, Phù nề/.test(rv2) && /2,0 đến 10,0 cm²/.test(rv1)
      && /6\/10/.test(rv2) && /Chưa đánh giá/.test(rv2) && /Tiếp tục theo dõi/.test(rv2) && atExudate, `${rv2.slice(0, 160)}`);
    rec('E07', 'Chưa bấm Lưu thì không ghi đánh giá xuống kho', mid.evaluations.length === before.evaluations.length, `${before.evaluations.length} -> ${mid.evaluations.length}`);
    await click(btn(p, 'Hoàn tất'), 2000); // 08/12/2026: nút đổi tên (phiếu nháp)
    const after = await store(p);
    const ev = after.evaluations.find((e) => !before.evaluations.some((x) => x.id === e.id));
    const pw = ev?.labels?.pwat;
    rec('E08', 'Lưu một đánh giá cho đúng VT01, ảnh IMG0003; revPWAT 8 điểm, tổng 11 do kho tính, yếu tố da, nguồn bác sĩ, có phiên bản; không ghi mức độ cũ',
      after.evaluations.length === before.evaluations.length + 1 && ev?.woundId === 'w-1' && ev?.imageId === 'IMG0003' && pw?.totalScore === 11 && pw?.version === 'revPWAT-2013-v2.0' && pw?.source === 'doctor'
      && JSON.stringify(pw?.selectedSkinFactors) === JSON.stringify(['erythema', 'edema']) && pw?.scores?.periwoundSkinViability === 2 && pw?.scores?.depth === 1 && ev?.labels?.severity === undefined
      && JSON.stringify(ev?.labels?.infection) === JSON.stringify(['not_assessed']) && ev?.labels?.pain === 6 && /\/wounds\/w-1/.test(p.url()),
      `${ev?.woundId} ${ev?.imageId} ${JSON.stringify(pw?.scores)} tổng=${pw?.totalScore} ${p.url()}`);
    // E15: Thẻ Đánh giá: thứ tự PWAT, diện tích, gần nhất, nút, lịch sử; biểu đồ chỉ bản ghi đủ 8 tiêu chí
    await go(p, '/wounds/w-1?the=danh-gia', 2000);
    const tab = await text(p, 'the-danh-gia');
    // 09/12/2026: biểu đồ diện tích chuyển lên đầu hồ sơ vết (theo lần khám); thẻ Đánh giá còn PWAT, gần nhất, nút, lịch sử.
    const order = ['Diễn biến điểm PWAT', 'Đánh giá gần nhất', 'Thêm đánh giá mới', 'Lịch sử đánh giá'].map((s) => tab.indexOf(s));
    const chartPts = await vis(p.locator('[data-testid^="diem-pwat-"]')).count();
    const areaChart = await vis(p.locator('[data-testid="bieu-do-dien-tich"]')).count();
    await shot(p, 'E15-the-danh-gia');
    rec('E15', 'Thẻ Đánh giá: Diễn biến điểm PWAT, Đánh giá gần nhất, Thêm đánh giá mới, Lịch sử theo đúng thứ tự; biểu đồ PWAT 1 điểm 11/32, ghi rõ bản ghi cũ không đưa lên; biểu đồ diện tích vẫn có',
      order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])) && chartPts === 1 && /11\/32/.test(await text(p, 'pwat-gan-nhat')) && /danh mục cũ|đánh giá theo danh mục cũ/.test(await text(p, 'pwat-bi-loai')) && areaChart === 1
      && /Tổng điểm PWAT 11\/32/.test(await text(p, 'pwat-gan-nhat-the')), `${order.join(',')} | điểm ${chartPts} | ${await text(p, 'pwat-bi-loai')}`);
    // E16: Chi tiết đánh giá dùng cùng thành phần; bản ghi cũ vẫn mở được
    await go(p, `/evaluations/${ev?.id}`);
    const det = await text(p, 'chi-tiet-danh-gia');
    await shot(p, 'E16-chi-tiet-danh-gia');
    await go(p, '/evaluations/e-1');
    const old = (await p.locator('body').innerText()).replace(/\s+/g, ' ');
    rec('E16', 'Chi tiết đánh giá hiện KẾT QUẢ PWAT 11/32 và 8 tiêu chí (chỉ xem); đánh giá cũ e-1 vẫn đọc được, không bị chuyển đổi',
      /KẾT QUẢ PWAT/.test(det) && /11\/32/.test(det) && /Chi tiết 8 tiêu chí PWAT/.test(det) && await vis(p.locator('[data-testid="chi-tiet-danh-gia"]')).count() === 0 && /Đánh giá cũ trước bản danh mục/.test(old) && /Nền đỏ hồng/.test(old), det.slice(0, 100));
    // E11: Chi tiết ảnh sau khi lưu dùng cùng thành phần trình bày, chỉ xem (không có nút Sửa)
    await go(p, '/images/IMG0003');
    await click(vis(p.getByText('Đánh giá lâm sàng', { exact: true })).first(), 500);
    const saved = await text(p, 'ket-qua-danh-gia-anh');
    const editBtns = await vis(p.locator('[data-testid="ket-qua-danh-gia-anh"]').getByRole('button')).count();
    await shot(p, 'E11-chi-tiet-anh-danh-gia');
    rec('E11', 'Chi tiết ảnh hiện đánh giá đã lưu bằng cùng thành phần với Xem lại (KẾT QUẢ PWAT 11/32, 8 tiêu chí, lâm sàng, kế hoạch), chỉ xem, không có nút Sửa',
      /KẾT QUẢ PWAT/.test(saved) && /11\/32/.test(saved) && /Chi tiết 8 tiêu chí PWAT/.test(saved) && /6\/10/.test(saved) && /Chưa đánh giá/.test(saved) && editBtns === 0, `${saved.slice(0, 120)} | nút ${editBtns}`);
    // E17: mở Đánh giá mới không có imageId: không tự gắn ảnh nào, ghi nguồn đánh giá trực tiếp
    await go(p, '/evaluate/w-1');
    const noImg = await vis(p.locator('[data-testid="khong-anh-tham-chieu"]')).count();
    const anyImg = await vis(p.locator('[data-testid="anh-tham-chieu-tieu-chi"]')).count();
    await shot(p, 'E17-khong-anh-tham-chieu');
    rec('E17', 'Không có ảnh tham chiếu: ghi "đánh giá theo quan sát trực tiếp", không tự gắn ảnh khác', noImg === 1 && anyImg === 0, `${noImg} ${anyImg}`);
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
