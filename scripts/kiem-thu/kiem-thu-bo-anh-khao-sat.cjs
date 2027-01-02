// Kiểm thử web (Playwright Chromium, camera giả y4m): ảnh mờ bị từ chối, phiếu đánh giá của ảnh đã có,
// khảo sát bộ tiêu chí (bác sĩ, quản trị viên), biểu đồ diện tích trong hồ sơ vết.
// Bỏ phần chụp 1 đến 5 ảnh, chọn ảnh đại diện, chọn lần khám vì quy trình 5 ảnh đã thay thế.
// Luồng chụp 5 ảnh, lưu ảnh cùng phiếu: kiem-thu-nam-anh.cjs.
// Không thay kiểm thử trên điện thoại thật (camera thật, phím Back Android, cỡ chữ hệ thống).
// node scripts/kiem-thu/kiem-thu-bo-anh-khao-sat.cjs <baseURL> <thư mục kết quả> <thư mục media: wound.y4m, blur.y4m>
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seedHsv = require('../chung/du-lieu-ho-so-vet.cjs');
const moBuongChup = require('../chung/mo-buong-chup.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './kq-bo-anh-khao-sat';
const MEDIA = process.argv[4] || '.';
const SHOTS = path.join(OUT, 'anh');
fs.mkdirSync(SHOTS, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = '2026-12-10';
const results = [];
const check = (id, name, ok, detail = '') => {
  results.push({ id, name, ok: !!ok, detail });
  console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${id} ${name}${detail ? ` (${detail})` : ''}`);
};

async function session(b, video = 'wound.y4m') {
  const browser =
    b ??
    (await chromium.launch({
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-video-capture=${path.join(MEDIA, video)}`,
      ],
    }));
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    locale: 'vi-VN',
    permissions: ['camera'],
  });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date('2026-12-10T09:30:00.000Z'));
  p.on('dialog', (d) => d.accept());
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const vis = (l) => l.locator('visible=true');
  const s = {
    browser,
    p,
    errors,
    go: async (u, t = 1600) => {
      await p.goto(BASE + u);
      await p.waitForTimeout(t);
    },
    data: () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY),
    patch: (src) =>
      p.evaluate(
        ([k, x]) => {
          const d = JSON.parse(localStorage.getItem(k));
          localStorage.setItem(k, JSON.stringify(new Function('d', x)(d)));
        },
        [KEY, src],
      ),
    tid: (id) => vis(p.locator(`[data-testid="${id}"]`)).last(),
    has: async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0,
    text: async (id) =>
      (await vis(p.locator(`[data-testid="${id}"]`)).count())
        ? (
            await vis(p.locator(`[data-testid="${id}"]`))
              .last()
              .innerText()
          )
            .replace(/\s+/g, ' ')
            .trim()
        : '',
    btn: (name) => vis(p.getByRole('button', { name, exact: true })).last(),
    hasBtn: async (name) => (await vis(p.getByRole('button', { name, exact: true })).count()) > 0,
    shot: (name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`) }),
    full: (name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }),
  };
  s.click = async (l, t = 500) => {
    const ok = await l.click({ timeout: 2500 }).then(
      () => true,
      () => false,
    );
    await p.waitForTimeout(t);
    return ok;
  };
  s.clickBtn = async (name, t = 700) => ((await s.hasBtn(name)) ? s.click(s.btn(name), t) : false);
  s.clickId = async (id, t = 500) => ((await s.has(id)) ? s.click(s.tid(id), t) : false);
  s.enabled = async (name) => (await s.hasBtn(name)) && (await s.btn(name).getAttribute('aria-disabled')) !== 'true';
  s.tap = async (id, fx, fy) => {
    const box = await s.tid(id).boundingBox();
    if (!box) return;
    await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    await p.waitForTimeout(400);
  };
  s.title = () => s.text('ten-buoc');
  s.count = async () =>
    Number(((await p.getByTestId('dai-anh').last().getAttribute('aria-label')).match(/(\d+)\s*\/\s*5/) || [0, -1])[1]);
  s.login = async (user = 'bacsi', seed = true) => {
    await s.go('/', 800);
    await p.evaluate(() => localStorage.clear());
    await s.go('/', 1000);
    await require('../chung/chon-vai-tro.cjs')(p, user);
    // Lớp hướng dẫn lần đầu có kịch bản riêng (kiem-thu-dong-tac), tắt ở đây để thao tác thẳng.
    await p.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
    const skip = p.getByText('Bỏ qua');
    if (await skip.count()) {
      await skip.first().click();
      await p.waitForTimeout(500);
    }
    if (seed) await s.patch(seedHsv(TODAY));
  };
  /** Chụp một ảnh (mở camera nếu cần), chờ kết quả kiểm tra ảnh. */
  s.snap = async (wait = 3500) => {
    if (await s.hasBtn('Mở camera')) await s.clickBtn('Mở camera', 1500);
    await s.tid('nut-chup-bo').click();
    await p.waitForTimeout(wait);
  };
  return s;
}

(async () => {
  let s, d;
  // ================= B. Phiếu đánh giá của ảnh đã có =================
  s = await session();
  await s.login();
  await s.go('/evaluate/w-3?imageId=IMG9103', 2000);
  check(
    'B-UI-01',
    'Phiếu V1.2: 5 màn, ẩn phiên bản khi nhập',
    /^Bước 1\/5/.test(await s.tid('so-buoc').getAttribute('aria-label')) && !(await s.has('phien-ban-tieu-chi')),
    `${await s.text('so-buoc')} · ${await s.text('phien-ban-tieu-chi')}`,
  );
  check(
    'B-UI-02',
    'Màn 1 gồm diện tích và loại mô',
    (await s.has('ket-qua-do')) && (await s.has('tieu-chi-bed-tissue')) && !(await s.has('tieu-chi-size-edge')),
  );
  check(
    'B-UI-02b',
    'Mục bổ sung về mô nằm ở màn 1, thu gọn mặc định',
    (await s.has('bo-sung-size-nen')) && !(await s.has('tieu-chi-bed-gran-quality')),
  );
  await s.clickBtn('Tiếp tục', 900);
  check(
    'B-UI-03',
    '"Bổ sung" thu gọn mặc định; chưa hỏi độ sâu khi chưa có hốc',
    (await s.has('bo-sung-size')) && !(await s.has('tieu-chi-size-closure')) && !(await s.has('tieu-chi-size-depth')),
  );
  await s.full('10-phieu-danh-gia-v1-man-1');
  await s.click(s.tid('bo-sung-size').getByRole('button').first(), 600);
  await s.shot('11-danh-gia-bo-sung-mo');
  const body = await s.p.locator('body').innerText();
  check(
    'B-UI-04',
    'Mở "Bổ sung" ở màn bờ: chỉ có Khép mép vết mổ, các câu về mô đã ở màn 1',
    /Khép mép vết mổ/.test(body) && !/Loại hoại tử/.test(body) && !/Chất lượng mô hạt/.test(body),
    '',
  );
  await s.click(s.tid('menu-phieu'), 600);
  await s.clickBtn('Lưu nháp', 1200);
  d = await s.data();
  const dr = (d.evaluationDrafts ?? []).find((x) => x.woundId === 'w-3');
  check(
    'B-UI-05',
    'Nháp ghi thống kê sử dụng: đã hiện tiêu chí cốt lõi màn 1 và tiêu chí bổ sung vừa mở, số lần mở = 1',
    !!dr?.criteria?.usage &&
      dr.criteria.usage.shown.includes('size-edge') &&
      dr.criteria.usage.shown.includes('size-closure') &&
      !dr.criteria.usage.shown.includes('size-depth') &&
      dr.criteria.usage.extrasOpened === 1,
    dr?.criteria?.usage
      ? `${dr.criteria.usage.shown.length} tiêu chí đã hiện, mở ${dr.criteria.usage.extrasOpened}`
      : 'không có',
  );
  for (let i = 0; i < 3; i++) await s.clickBtn('Tiếp tục', 900);
  check(
    'B-UI-06',
    'Màn 5 "Nhiễm trùng"; nút "Xem lại"',
    /Nhiễm trùng/.test(await s.p.locator('body').innerText()) && (await s.hasBtn('Xem lại')),
  );
  await s.clickBtn('Xem lại', 900);
  check(
    'B-UI-07a',
    'Không hỏi quyền chia sẻ khi xem lại',
    !(await s.has('chia-se-yes')) && !(await s.has('chia-se-no')) && !(await s.hasBtn('Xác nhận và lưu')),
  );
  const review = await s.p.locator('body').innerText();
  check(
    'B-UI-09',
    'Xem lại: ba nhóm, có số mục còn thiếu, ẩn bổ sung chưa nhập',
    (await s.has('sua-nhom-3')) &&
      !(await s.has('sua-nhom-4')) &&
      /Còn 9 mục cần hoàn thành/.test(review) &&
      !/tiêu chí bổ sung chưa nhập/.test(review),
  );
  await s.click(s.p.getByText('Xem các mục còn thiếu', { exact: true }).last(), 900);
  const missing = await s.p
    .locator('[data-testid^="thieu-"]')
    .evaluateAll((es) => es.map((e) => e.getAttribute('data-testid')));
  const extraIds = [
    'size-depth',
    'size-closure',
    'bed-necrotic-type',
    'bed-gran-quality',
    'bed-epi-pct',
    'bed-slough-pct',
    'exu-odor',
    'peri-erythema',
    'peri-edema',
    'peri-warmth',
    'peri-maceration',
    'sym-pain-up',
    'course-healing',
  ];
  check(
    'B-UI-08',
    'Mục còn thiếu chỉ gồm tiêu chí cốt lõi và mục chung; không có tiêu chí bổ sung',
    missing.length > 0 && !missing.some((x) => extraIds.some((e) => x === `thieu-${e}`)),
    `${missing.length} mục`,
  );
  check('B-UI-10', 'Không có lỗi JavaScript trên trang', s.errors.length === 0, s.errors.slice(0, 2).join(' | '));
  await s.browser.close();

  // ================= A. Ảnh mờ bị từ chối =================
  s = await session(undefined, 'blur.y4m');
  await s.login();
  await s.go('/guided-capture?woundId=w-3&tu=ho-so', 1500);
  await moBuongChup(s.p);
  await s.snap(4000);
  check(
    'A-UI-20',
    'Ảnh mờ không được nhận vào bộ: chưa có ảnh nào, có thông báo kết quả kiểm tra',
    !(await s.has('o-anh-1')) && /bị mờ/.test(await s.text('ket-qua-anh')),
    `${(await s.text('ket-qua-anh')).slice(0, 80)}`,
  );
  await s.browser.close();

  // ================= C. Khảo sát bộ tiêu chí (bác sĩ) =================
  s = await session();
  await s.login();
  await s.go('/doctor/evaluations', 1500);
  await s.clickId('menu-danh-gia');
  check(
    'C-UI-01',
    'Menu Đánh giá có mục "Khảo sát tiêu chí", chưa đủ điều kiện (0/1 phiếu V1.2)',
    (await s.has('the-khao-sat')) && /Chưa đủ điều kiện/.test(await s.text('the-khao-sat')),
    await s.text('the-khao-sat'),
  );
  await s.go('/criteria-survey', 1500);
  check(
    'C-UI-02',
    'Màn khảo sát: "Chưa đủ điều kiện", không có nút bắt đầu',
    /Chưa đủ điều kiện/.test(await s.text('khao-sat-nhan-trang-thai')) && !(await s.has('khao-sat-mo')),
  );
  d = await s.data();
  const camp = d.surveyCampaigns[0];
  await s.patch(`const doc = d.accounts.find((a) => a.username === 'bacsi');
    d.evaluations.push({ id: 'e-ks-1', woundId: 'w-3', patientId: 'p-3', doctorId: doc.id, date: '2026-12-09', evaluatedAt: '2026-12-09T03:00:00.000Z', trend: 'stable', criteria: { catalogVersion: ${camp.catalogVersion}, results: [], confirmedBy: doc.id, confirmedAt: '2026-12-09T03:00:00.000Z' } });
    return d;`);
  await s.go('/doctor', 1500);
  check(
    'C-UI-03',
    'Đủ 1 phiếu V1.2: Trang chủ có dòng khảo sát bộ tiêu chí, không phải mở menu',
    await s.has('nhac-khao-sat'),
  );
  await s.go('/criteria-survey', 1500);
  await s.shot('12-khao-sat-trang-chinh');
  check(
    'C-UI-04',
    'Màn khảo sát: "Chưa thực hiện", 1/1 phiếu, nút "Bắt đầu khảo sát"',
    /Chưa thực hiện/.test(await s.text('khao-sat-nhan-trang-thai')) &&
      /V1\.2: 1 \(cần ít nhất 1\)/.test(await s.text('khao-sat-dieu-kien')) &&
      (await s.hasBtn('Bắt đầu khảo sát')),
  );
  await s.clickBtn('Bắt đầu khảo sát', 1200);
  const anyChecked = await s.p.locator('[aria-checked="true"]').count();
  check(
    'C-UI-05',
    'Phần A: không có câu trả lời chọn sẵn ngoài khoa của bác sĩ',
    anyChecked <= 1,
    `${anyChecked} lựa chọn đang chọn`,
  );
  await s.clickId('ks-nhom-vet-trauma', 300);
  await s.clickId('ks-nhom-vet-surgical', 300);
  if (!(await s.p.locator('[data-testid^="ks-khoa-"][aria-checked="true"]').count()))
    await s.click(s.p.locator('[data-testid^="ks-khoa-"]').first(), 300);
  await s.clickBtn('Tiếp tục', 900);
  const pageIds = () =>
    s.p.locator('[data-testid^="ks-tc-"]').evaluateAll((es) => es.map((e) => e.dataset.testid.slice(6)));
  const answerPages = async (pages, answer) => {
    const ids = [];
    for (let page = 1; page <= pages; page++) {
      if (page > 1) await s.clickBtn('Tiếp tục', 600);
      const shown = await pageIds();
      if (shown.length > 3 || (await s.text('ks-trang')) !== `${page}/${pages}`)
        throw Error('Sai trang tiêu chí ' + page);
      for (const id of shown) {
        await s.clickId(`ks-${id}-${answer(ids.length)}`, 150);
        ids.push(id);
      }
    }
    return ids;
  };
  check(
    'C-UI-06',
    'Phần B: 3 tiêu chí đầu, câu hỏi cách bố trí, 4 lựa chọn',
    (await pageIds()).length === 3 &&
      /nên được bố trí như thế nào/.test(await s.p.locator('body').innerText()) &&
      (await s.p.locator('[data-testid^="ks-size-area-"]').count()) === 4,
  );
  const firstCard = s.tid('ks-tc-size-area');
  const options = await firstCard
    .getByRole('radio')
    .evaluateAll((es) => es.map((e) => e.getBoundingClientRect().toJSON()));
  check(
    'C-UI-06a',
    '390 px: tên tiêu chí là tiêu đề, bốn lựa chọn thành hai hàng, ghi chú mặc định thu gọn',
    (await firstCard.getByRole('heading', { name: 'Diện tích' }).count()) === 1 &&
      options.length === 4 &&
      options[0].top === options[1].top &&
      options[2].top === options[3].top &&
      options[0].bottom < options[2].top &&
      options.every((o) => o.height >= 44) &&
      !(await s.p.locator('[data-testid^="ks-ghi-chu-"]').count()),
  );
  const noteText = 'Giữ cách đo hiện tại.';
  await s.clickId('ks-mo-ghi-chu-size-area');
  await s.tid('ks-ghi-chu-size-area').fill(noteText);
  await s.clickId('ks-mo-ghi-chu-size-area');
  check(
    'C-UI-06b',
    'Thu gọn ghi chú có nội dung, không tự chọn đáp án',
    !(await s.has('ks-ghi-chu-size-area')) &&
      /Xem ghi chú/.test(await s.text('ks-mo-ghi-chu-size-area')) &&
      !(await firstCard.getByRole('radio', { checked: true }).count()),
  );
  const coreIds = await answerPages(4, (i) => (i === 3 ? 'to_extra' : i === 7 ? 'no_basis' : 'keep_core'));
  check(
    'C-UI-06c',
    'Đủ 11 tiêu chí không lặp, bỏ chiều dài và chiều rộng',
    coreIds.length === 11 &&
      new Set(coreIds).size === 11 &&
      !coreIds.includes('size-length') &&
      !coreIds.includes('size-width'),
  );
  await s.shot('13-khao-sat-tieu-chi-cot-loi');
  await s.p.waitForTimeout(900);
  // Thoát giữa chừng rồi mở lại: tiếp tục đúng phần đang làm.
  await s.go('/doctor', 1000);
  await s.go('/criteria-survey', 1500);
  check(
    'C-UI-07',
    'Thoát giữa chừng: trạng thái "Đang thực hiện", mở lại tiếp tục phần B với câu trả lời đã lưu',
    /Đang thực hiện/.test(await s.text('khao-sat-nhan-trang-thai')) && (await s.hasBtn('Tiếp tục khảo sát')),
  );
  await s.clickBtn('Tiếp tục khảo sát', 1200);
  check(
    'C-UI-08',
    'Tiếp tục đúng trang cuối phần B và giữ 11 câu',
    (await s.text('ks-phan')) === 'Phần B' &&
      (await s.text('ks-trang')) === '4/4' &&
      /13\/32/.test(await s.text('ks-da-tra-loi')),
    await s.text('ks-da-tra-loi'),
  );
  for (let i = 0; i < 3; i++) await s.clickBtn('Quay lại', 600);
  await s.clickId('ks-mo-ghi-chu-size-area');
  check(
    'C-UI-08a',
    'Tiếp tục bản nháp giữ đúng ghi chú ở tiêu chí đã nhập',
    (await s.tid('ks-ghi-chu-size-area').inputValue()) === noteText &&
      (await s.p.locator('[data-testid^="ks-ghi-chu-"]').count()) === 1,
  );
  for (let i = 0; i < 4; i++) await s.clickBtn('Tiếp tục', 600);
  const firstExtra = (await pageIds())[0];
  check(
    'C-UI-09',
    'Phần C cho chuyển sang cốt lõi và ghi chú riêng',
    (await s.text(`ks-${firstExtra}-to_core`)) === 'Sang cốt lõi' &&
      !(await s.p.locator('[data-testid^="ks-ghi-chu-"]').count()),
  );
  const extraTc = await answerPages(4, (i) => (i === 0 ? 'to_core' : i === 1 ? 'remove' : 'keep_extra'));
  check('C-UI-09a', 'Đủ 10 tiêu chí bổ sung qua 4 trang', extraTc.length === 10 && new Set(extraTc).size === 10);
  await s.shot('14-khao-sat-tieu-chi-bo-sung');
  await s.clickBtn('Tiếp tục', 900);
  check(
    'C-UI-10',
    'Phần D có 3 trang và phương án chưa đủ cơ sở',
    (await s.text('ks-trang')) === '1/3' && (await s.has('ks-D1-no_basis')),
  );
  for (let i = 1; i <= 9; i++) {
    if (i === 4 || i === 7) await s.clickBtn('Tiếp tục', 600);
    if (i !== 5) await s.clickId(`ks-D${i}-${i === 8 ? 'no_basis' : i % 2 ? '4' : '5'}`, 150);
  }
  await s.shot('15-khao-sat-danh-gia-tong-the');
  await s.clickBtn('Tiếp tục', 900);
  await s.clickBtn('Xem lại', 600);
  await s.clickId('ks-thieu-D', 600);
  check('C-UI-10a', 'Mở đúng trang còn thiếu D5', (await s.text('ks-trang')) === '2/3' && (await s.has('ks-D5-4')));
  await s.clickId('ks-D5-4', 300);
  await s.clickBtn('Tiếp tục', 600);
  await s.clickBtn('Tiếp tục', 600);
  await s.clickBtn('Ý kiến khác', 600);
  await s.clickBtn('Thêm đề xuất tiêu chí mới', 600);
  await s.clickBtn('Thêm đề xuất tiêu chí mới', 600);
  await s.p.getByLabel('Tên tiêu chí').nth(0).fill('Mùi hôi sau thay băng');
  await s.p.getByLabel('Lý do đề xuất, không bắt buộc').nth(0).fill('Hay gặp ở vết loét');
  await s.p.getByLabel('Ý kiến khác, không bắt buộc').fill('Nên có hướng dẫn chụp ảnh cho điều dưỡng.');
  await s.p.waitForTimeout(800);
  await s.full('16-khao-sat-de-xuat-tieu-chi-moi');
  await s.clickBtn('Xem lại', 900);
  const reviewHeading = await s.text('ks-dau');
  check(
    'C-UI-11a',
    'Tiêu đề Xem lại và gửi chỉ hiện một lần',
    reviewHeading.includes('Xem lại và gửi') && reviewHeading.match(/Xem lại/g)?.length === 1,
  );
  check(
    'C-UI-11',
    'Xem lại: đề xuất 2 thiếu tên bị báo, không gửi được',
    /Còn 1 câu chưa trả lời/.test(await s.text('ks-con-thieu')),
    await s.text('ks-con-thieu'),
  );
  await s.clickId('ks-thieu-E', 900);
  await s.click(s.p.getByRole('button', { name: 'Xóa đề xuất 2' }).last(), 600);
  await s.clickBtn('Xem lại', 900);
  check(
    'C-UI-12',
    'Xem lại: đủ câu trả lời, tóm tắt từng phần',
    (await s.has('ks-du')) && /Cốt lõi 9 · Bổ sung 1 · Loại bỏ 0 · Chưa đủ cơ sở 1/.test(await s.text('ks-xem-lai-B')),
    await s.text('ks-xem-lai-B'),
  );
  await s.clickBtn('Gửi khảo sát', 1500);
  await s.p.getByTestId('dialog-success').getByRole('button', { name: 'Xong' }).click();
  d = await s.data();
  const resp = (d.surveyResponses ?? []).filter((r) => r.campaignId === camp.id);
  check(
    'C-UI-13',
    'Gửi: một phản hồi "đã gửi", có thời điểm gửi, đủ 21 tiêu chí trên phiếu, 9 nhận định, 1 đề xuất',
    resp.length === 1 &&
      resp[0].status === 'submitted' &&
      !!resp[0].submittedAt &&
      Object.keys(resp[0].criteria).length === 21 &&
      Object.keys(resp[0].likert).length === 9 &&
      resp[0].suggestions.length === 1,
  );
  check(
    'C-UI-13a',
    'Phiếu đã gửi giữ nguyên mã chuyển nhóm và ghi chú',
    resp[0]?.criteria['size-area']?.note === noteText &&
      resp[0]?.criteria[coreIds[3]]?.placement === 'to_extra' &&
      resp[0]?.criteria[extraTc[0]]?.placement === 'to_core',
  );
  check('C-UI-14', 'Đã gửi, cho phép tạo lượt mới', await s.hasBtn('Khảo sát lại'));
  await s.clickBtn('Khảo sát lại', 1200);
  check(
    'C-UI-15',
    'Lượt mới mở phần A, phản hồi trước giữ nguyên',
    /Phần A/.test(await s.text('ks-phan')) &&
      JSON.stringify((await s.data()).surveyResponses.filter((r) => r.campaignId === camp.id)) === JSON.stringify(resp),
  );
  await s.go('/doctor', 1200);
  check('C-UI-16', 'Trang chủ luôn có hai dòng khảo sát', (await s.has('nhac-khao-sat')) && (await s.has('survey-ux')));
  const surveyData = await s.data();
  const pageErrC = [...s.errors];
  await s.browser.close();

  // ================= C. Quản trị viên: kết quả khảo sát =================
  s = await session();
  await s.login('quantri', false);
  await s.patch(`const src = ${JSON.stringify({ evaluations: surveyData.evaluations.filter((e) => e.id === 'e-ks-1'), surveyResponses: surveyData.surveyResponses, surveyCampaigns: surveyData.surveyCampaigns })};
    const doc = d.accounts.find((a) => a.username === 'bacsi');
    d.evaluations = [...d.evaluations, ...src.evaluations.map((e) => ({ ...e, doctorId: doc.id }))];
    d.surveyResponses = src.surveyResponses.map((r) => ({ ...r, respondentId: doc.id }));
    d.surveyCampaigns = src.surveyCampaigns;
    return d;`);
  await s.go('/admin', 1200);
  check(
    'C-UI-17',
    'Hôm nay của quản trị có ô "Khảo sát và góp ý"',
    /Khảo sát và góp ý/.test(await s.p.locator('body').innerText()),
  );
  await s.go('/admin-survey', 1500);
  check(
    'C-UI-18',
    'Đợt khảo sát: 1 bác sĩ đủ điều kiện, 1 đã gửi, tỷ lệ phản hồi "1/1 (100%)" (tử số, mẫu số, phần trăm)',
    /\b1\b/.test(await s.text(`dot-${camp.id}-du-dk`)) &&
      /1/.test(await s.text(`dot-${camp.id}-da-gui`)) &&
      /1\/1 \(100%\)/.test(await s.text(`dot-${camp.id}-ty-le`)),
    `${await s.text(`dot-${camp.id}-du-dk`)} · ${await s.text(`dot-${camp.id}-ty-le`)}`,
  );
  await s.click(s.p.getByText('Kết quả', { exact: true }).last(), 900);
  await s.tid('ket-qua-core').getByRole('button').click();
  await s.tid('ket-qua-likert').getByRole('button').click();
  await s.full('17-quan-tri-ket-qua-khao-sat');
  check(
    'C-UI-19',
    'Kết quả: tiêu chí có tử số, mẫu số, số hợp lệ ("Cốt lõi 1/1 (100%)")',
    /Cốt lõi 1\/1 \(100%\)/.test(await s.text('kq-size-area')) && /Hợp lệ 1/.test(await s.text('kq-size-area')),
    (await s.text('kq-size-area')).replace(/\n/g, ' '),
  );
  check(
    'C-UI-20',
    'Kết quả Likert: dưới 3 phản hồi hợp lệ không tính trung vị (–), D8 "chưa đủ cơ sở 1"',
    /Trung vị –/.test(await s.text('kq-D1')) && /chưa đủ cơ sở 1/.test(await s.text('kq-D8')),
  );
  check(
    'C-UI-21',
    'Có đề xuất tiêu chí mới và ý kiến; ghi rõ kết quả chỉ trên điện thoại này',
    /Mùi hôi sau thay băng/.test(await s.p.locator('body').innerText()) &&
      /Chỉ thống kê dữ liệu trên điện thoại này/.test(await s.p.locator('body').innerText()),
  );
  const dl = s.p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await s.clickBtn('Xuất CSV', 800);
  await s.p.getByTestId('dialog-success').getByRole('button', { name: 'Xong' }).click();
  const file = await dl;
  let csv = '';
  if (file) {
    const fp = path.join(OUT, 'khao-sat.csv');
    await file.saveAs(fp);
    csv = fs.readFileSync(fp, 'utf8');
  }
  check(
    'C-UI-22',
    'Xuất CSV: có mã phản hồi, phiên bản, câu trả lời; không có mã bệnh nhân, tên bệnh nhân',
    !!csv && /response_id,campaign_id/.test(csv) && /keep_core/.test(csv) && !/BN0\d\d|p-3/.test(csv),
    file ? `${csv.split('\n').length} dòng` : 'không tải được',
  );
  await s.click(s.p.getByText('Sử dụng', { exact: true }).last(), 900);
  await s.p.getByRole('button', { name: /^Mức sử dụng từng tiêu chí/ }).click();
  check(
    'C-UI-23',
    'Thống kê sử dụng: số phiếu V1.2 và từng tiêu chí',
    (await s.has('su-dung-tong')) && (await s.has('sd-size-area')),
    await s.text('su-dung-tong'),
  );
  await s.click(s.p.getByText('Đợt', { exact: true }).last(), 600);
  await s.clickBtn('Đóng khảo sát', 1000);
  await s.p.getByTestId('dialog-success').getByRole('button', { name: 'Xong' }).click();
  d = await s.data();
  check(
    'C-UI-24',
    'Đóng khảo sát: trạng thái đợt "closed", ghi người và thời điểm đóng',
    d.surveyCampaigns.find((c) => c.id === camp.id)?.status === 'closed' &&
      !!d.surveyCampaigns.find((c) => c.id === camp.id)?.closedAt,
  );
  await s.go('/admin-criteria', 1500);
  check(
    'C-UI-25',
    'Tiêu chí đánh giá: danh mục hiện hành ghi "V1.2"',
    /V1\.2/.test(await s.p.locator('body').innerText()),
  );
  const pageErrAdmin = [...s.errors];
  check(
    'C-UI-26',
    'Không có lỗi JavaScript trên trang trong nhóm C',
    pageErrC.length === 0 && pageErrAdmin.length === 0,
    [...pageErrC, ...pageErrAdmin].slice(0, 2).join(' | '),
  );
  await s.browser.close();

  // ================= 18. Biểu đồ diện tích theo lần khám =================
  s = await session();
  await s.login();
  await s.go('/wounds/w-3', 2000);
  const bieuDo = s.p.getByTestId('dien-bien-dien-tich').locator('visible=true'),
    dongDoi = s.p.getByTestId('dong-thay-doi').locator('visible=true').last();
  const moSan = (await bieuDo.count()) === 1;
  await dongDoi.click();
  await s.p.waitForTimeout(500);
  const thuGon = (await bieuDo.count()) === 0;
  await dongDoi.click();
  await s.p.waitForTimeout(500);
  await s.full('18-bieu-do-dien-tich-theo-lan-kham');
  check(
    'H-UI-05',
    'Màn vết thương: biểu đồ diện tích mở sẵn, chạm dòng thay đổi để thu gọn và mở lại',
    moSan && thuGon && (await bieuDo.count()) === 1,
  );
  await s.browser.close();

  const pass = results.filter((r) => r.ok).length;
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  console.log(`\nKẾT QUẢ: ${pass}/${results.length} đạt`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
