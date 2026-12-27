// node scripts/kiem-thu/kiem-thu-vet-thuong-mot-trang.cjs <web bản đầy đủ> <web bản thu thập> [thư mục ảnh]
// Màn vết thương một trang: cùng một màn ở hai bản, bản đầy đủ thêm thẻ phác đồ. Dữ liệu và ảnh là mô phỏng.
const fs = require('fs'),
  path = require('path');
const { pw, serve, open: openRole, NOW } = require('../chung/lib-ba-vai-tro.cjs');
const { vis, wait, id, btn, field, store, body, seed } = require('../chung/lib-kiem-thu.cjs');
const [full, collect, out] = process.argv.slice(2);
const photo =
  'data:image/jpeg;base64,' +
  fs.readFileSync(path.join(__dirname, '../../assets/public-wounds/wound_main-1219.jpg')).toString('base64');
const TREATMENT = /phác đồ|HFP|buổi điều trị|liệu trình|đợt điều trị/i;
/** Ba lần khám: 20,4 cm², 13,1 cm², 8,2 cm². Hai lần đầu có phiếu, lần cuối chờ đánh giá. */
const DATA = (P, W) => `
  const P = '${P}', W = '${W}', DOC = d.patients.find(p => p.id === P).doctorId, uri = ${JSON.stringify(photo)};
  d.images = d.images.filter(i => i.woundId !== W); d.evaluations = d.evaluations.filter(e => e.woundId !== W); d.captureSets = (d.captureSets || []).filter(s => s.woundId !== W);
  [['2026-11-23', 20.4], ['2026-12-08', 13.1], ['2026-12-22', 8.2]].forEach(([date, area], k) => {
    const set = 'KT-SET' + k, ids = [0, 1].map(j => 'KTIMG' + k + j), at = date + 'T01:00:00.000Z', ev = 'KT-EV' + k;
    ids.forEach((id, j) => d.images.push({ id, woundId: W, patientId: P, uri, ext: 'jpg', filename: id + '.jpg', captureDate: date, uploadDate: date, capturedAt: at, uploadedBy: DOC, source: 'doctor', areaCm2: null, status: 'unlabeled', history: [], sharedWithPatientAt: j ? undefined : at,
      captureSetId: set, setSeq: j + 1, setRole: j ? 'supporting' : 'representative', label: { imageType: 'data_collection', confidence: 'certain', quality: 'pass', outline: [[0.35, 0.35], [0.65, 0.35], [0.65, 0.65], [0.35, 0.65]], outlineSource: 'manual', confirmedAt: at, confirmedBy: DOC },
      ...(j ? {} : { stampEstimate: { areaCm2: area, validated: false, methodValidated: false }, stampReview: { accepted: true, areaCm2: area, by: DOC, at, version: 'kt', secondaryCm2: [] } }) }));
    d.captureSets.push({ id: set, woundId: W, patientId: P, status: 'complete', imageIds: ids, representativeImageId: ids[0], doctorId: DOC, history: [], createdAt: at, ...(k < 2 ? { assessmentId: ev } : {}) });
    if (k === 2) return;
    const r = (criterionId, name, value) => ({ criterionId, catalogVersion: 3, name, value, unit: null, source: 'doctor', status: 'assessed', confirmedBy: DOC, confirmedAt: at, imageId: ids[0], measureVersion: null, tissueVersion: null });
    d.evaluations.push({ id: ev, woundId: W, patientId: P, doctorId: DOC, date, evaluatedAt: at, capturedAt: at, imageId: ids[0], areaCm2: area, trend: k ? 'improving' : 'insufficient', visibleToPatient: true, instructions: 'Thay băng mỗi ngày.', characteristics: '',
      criteria: { kind: 'criteria', areaMethod: 'Đo theo tem', catalogVersion: 3, imageId: ids[0], captureSetId: set, measureVersion: null, tissueVersion: null, tissueCoverage: null, symptomSource: null, visibleToPatient: true, confirmedBy: DOC, confirmedAt: at,
        results: [r('exu-amount', 'Lượng dịch tiết', k ? 'medium' : 'high'), r('course-progress', 'Diễn biến', k ? 'improving' : 'insufficient')] } });
  });`;
/** Nhận định diễn biến do bác sĩ ghi trong phiếu, không hiện thành nhãn ở màn tóm tắt và không hiện cho bệnh nhân. */
const VERDICT = /Cải thiện|Xấu đi|Ổn định|Bác sĩ nhận định/;
const rows = [];
const rec = (code, name, ok, note = '') => {
  rows.push(!!ok);
  console.log(
    `${ok ? 'ĐẠT' : 'LỖI'} ${code} ${name}${ok ? '' : ` | ${String(note).replace(/\s+/g, ' ').slice(0, 300)}`}`,
  );
};
const count = (p, t) => vis(p.getByTestId(t)).count();
const at = (p) => {
  const u = new URL(p.url());
  return u.pathname + u.search;
};

async function openCollect(browser, base) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'vi-VN', hasTouch: true });
  const page = await ctx.newPage();
  await page.clock.install({ time: NOW });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  const go = async (u, t = 900) => {
    await page.goto(base + u);
    await wait(page, t);
  };
  await go('/');
  await field(page, 'Họ tên bác sĩ').fill('BS. Kiểm Thử');
  await btn(page, 'Bắt đầu').click();
  await page.waitForURL('**/doctor');
  await wait(page, 700);
  await seed(
    page,
    `d.patients.push({ id: 'p-t', code: 'BN-001', identity: 'code_only', doctorId: d.accounts[0].id, createdAt: '2026-11-20' }); d.wounds.push({ id: 'w-t', patientId: 'p-t', code: 'VT01', location: 'Cẳng chân trái', startDate: '2026-11-20', status: 'active' });`,
  );
  return { ctx, page, go };
}

async function doctor(K, { page: p, go }, P, W, treat) {
  p.setDefaultTimeout(8000);
  const wound = '/wounds/' + W;
  await seed(p, DATA(P, W));
  await go(wound, 1300);
  let t = await body(p);
  rec(
    K + '-01',
    'Một trang: ảnh lần đầu cạnh ảnh gần nhất, giảm 60%, không còn tab',
    (await count(p, 'cap-anh-1')) === 1 &&
      (await count(p, 'cap-anh-2')) === 1 &&
      /20,4 cm²/.test(t) &&
      /60%/.test(t) &&
      (await vis(p.getByRole('tab')).count()) === (await vis(id(p, 'bieu-do-dien-tich').getByRole('tab')).count()),
    t,
  );
  rec(
    K + '-02',
    treat ? 'Bản đầy đủ có thẻ phác đồ' : 'Bản thu thập không có chữ về điều trị',
    treat
      ? (await vis(p.locator('[data-testid^="the-phac-do-"]')).count()) === 1
      : !TREATMENT.test(t) && !(await vis(p.locator('[data-testid^="the-phac-do-"]')).count()),
    t,
  );
  rec(
    K + '-03',
    'Ba lần khám, lần cuối "Chưa đánh giá", nút chính là đánh giá',
    (await vis(p.locator('[data-testid^="dong-lan-kham-"]')).count()) === 3 &&
      /Chưa đánh giá/.test(t) &&
      (await btn(p, 'Điền phiếu').isVisible()) &&
      (await btn(p, 'Chụp lần khám mới').isVisible()),
    t,
  );
  if (out) {
    fs.mkdirSync(out, { recursive: true });
    await p.screenshot({ path: path.join(out, K + '-vet.png') });
  }
  const moSan = (await count(p, 'dien-bien-dien-tich')) === 1;
  await id(p, 'dong-thay-doi').click();
  await wait(p);
  const daThu = (await count(p, 'dien-bien-dien-tich')) === 0;
  await id(p, 'dong-thay-doi').click();
  await wait(p);
  rec(
    K + '-04',
    'Biểu đồ mở sẵn, chạm dòng thay đổi để thu và mở',
    moSan && daThu && (await count(p, 'dien-bien-dien-tich')) === 1,
  );

  await go(wound + '?anh=KTIMG20', 1300);
  rec(
    K + '-05',
    'Đường dẫn cũ tới một ảnh mở đúng lần khám',
    /^\/visits\//.test(at(p)) && /8,2 cm²/.test(await body(p)),
    at(p),
  );
  await go(wound, 1300);
  await vis(p.locator('[data-testid^="dong-lan-kham-"]')).nth(1).click();
  await wait(p, 1000);
  t = await body(p);
  rec(
    K + '-06',
    'Mở một lần khám: ảnh, 13,1 cm², giảm 36% so với lần trước',
    /13,1 cm²/.test(t) && /36%/.test(t) && /^\/visits\//.test(at(p)),
    t,
  );
  // Lựa chọn tiến triển của chính bác sĩ được hiện kèm chữ “bác sĩ chọn”; không có nhãn nào do ứng dụng tự gắn.
  rec(
    K + '-06B',
    'Một lần khám không có nhãn cải thiện, xấu đi',
    !VERDICT.test(t.replace(/Tiến triển, bác sĩ chọn\s*[^\n]*/g, '')),
    t,
  );
  await vis(p.locator('[data-testid^="xem-phieu-"]')).first().click();
  await wait(p, 900);
  await vis(p.getByText(/Triệu chứng/))
    .last()
    .click();
  await wait(p, 400);
  rec(K + '-07B', 'Nhận định của bác sĩ vẫn đọc được trong phiếu', /Cải thiện/.test(await body(p)), await body(p));
  rec(K + '-07', 'Phiếu mở từ lần khám', /^\/evaluations\/KT-EV1/.test(at(p)), at(p));
  await go('/evaluations/KT-EV1?saved=1', 1200);
  t = await body(p);
  rec(
    K + '-08',
    'Sau khi lưu: một màn, có thay đổi diện tích và mục khác phiếu trước',
    (await count(p, 'da-luu-phieu')) === 1 &&
      /36%/.test(t) &&
      /Nhiều/.test(await id(p, 'thay-doi-phieu').innerText()) &&
      /Vừa/.test(await id(p, 'thay-doi-phieu').innerText()) &&
      (treat || !TREATMENT.test(t)),
    t,
  );
  rec(K + '-08B', 'Màn sau khi lưu không có nhãn cải thiện, xấu đi', !VERDICT.test(t), t);
  await btn(p, 'Về vết thương').click();
  await wait(p, 900);
  rec(K + '-09', 'Nút "Về vết thương" về đúng vết', at(p).startsWith(wound), at(p));

  await id(p, 'dong-thay-doi').waitFor();
  await btn(p, 'So sánh hai lần khám')
    .or(vis(p.getByText('So sánh hai lần khám', { exact: true })))
    .last()
    .click();
  await wait(p, 1200);
  t = await body(p);
  rec(
    K + '-10',
    'So sánh: kết quả ở tiêu đề, đổi được lần trước',
    /Giảm 37% sau 14 ngày/.test(t) && (await count(p, 'chon-lan-kham')) === 1,
    t,
  );
  await id(p, 'chon-lan-kham').getByText('20,4 cm²', { exact: false }).last().click();
  await wait(p, 700);
  rec(K + '-11', 'Chọn lần đầu: giảm 60% sau 29 ngày', /Giảm 60% sau 29 ngày/.test(await body(p)), await body(p));

  // Các ca không được hiện phần trăm.
  await seed(
    p,
    `for (const i of d.images) if (i.captureSetId === 'KT-SET2') { delete i.stampEstimate; delete i.stampReview; }`,
  );
  await go(wound, 1200);
  t = await body(p);
  rec(
    K + '-12',
    'Lần gần nhất chưa đo: nói rõ, không có phần trăm',
    /Chưa đo lần này/.test(await id(p, 'dong-thay-doi').innerText()) &&
      !/%/.test(await id(p, 'dong-thay-doi').innerText()),
    t,
  );
  await seed(
    p,
    `d.images = d.images.filter(i => i.woundId !== '${W}'); d.captureSets = d.captureSets.filter(s => s.woundId !== '${W}'); d.evaluations = d.evaluations.filter(e => e.woundId !== '${W}');`,
  );
  await go(wound, 1200);
  t = await body(p);
  rec(
    K + '-13',
    'Chưa có ảnh: một trạng thái trống, nút chụp',
    /Chưa có ảnh vết thương/.test(t) &&
      !(await count(p, 'cac-lan-kham')) &&
      (await btn(p, 'Chụp lần khám mới').isVisible()),
    t,
  );

  if (treat) return;
  // Vết không có phác đồ: đánh dấu lành, kết thúc, mở lại sau khi tải trang.
  const menu = async (item) => {
    await id(p, 'menu-vet').click();
    await wait(p, 500);
    await id(p, item).click();
    await wait(p, 700);
  };
  await seed(p, DATA(P, W));
  await go(wound, 1200);
  await menu('menu-ket-thuc-theo-doi');
  await id(p, 'hop-ket-thuc-theo-doi').getByRole('textbox').first().fill('Chuyển viện');
  await id(p, 'hop-ket-thuc-theo-doi').getByRole('button', { name: 'Kết thúc theo dõi' }).last().click();
  await wait(p, 1000);
  await p.reload();
  await wait(p, 1300);
  t = await body(p);
  rec(
    K + '-14',
    'Kết thúc rồi tải lại trang: vẫn có "Mở lại theo dõi", không còn nút chụp',
    (await store(p)).wounds.find((w) => w.id === W).status === 'closed' &&
      (await btn(p, 'Mở lại theo dõi').isVisible()) &&
      !(await btn(p, 'Chụp lần khám mới').count()),
    t,
  );
  await btn(p, 'Mở lại theo dõi').click();
  await wait(p, 600);
  const box = id(p, 'hop-mo-lai-theo-doi');
  await box.getByRole('textbox').first().fill('Bệnh nhân quay lại');
  await box.getByRole('button', { name: 'Mở lại theo dõi' }).last().click();
  await wait(p, 1000);
  rec(
    K + '-15',
    'Mở lại: vết theo dõi tiếp, nút chính trở lại',
    (await store(p)).wounds.find((w) => w.id === W).status === 'active' && (await btn(p, 'Điền phiếu').isVisible()),
    await body(p),
  );
  await menu('menu-da-lanh');
  await id(p, 'dialog-confirm').getByRole('button').last().click();
  await wait(p, 1000);
  rec(
    K + '-16',
    'Đánh dấu đã liền: vết chuyển sang chờ xác nhận lần hai',
    (await store(p)).wounds.find((w) => w.id === W).status === 'awaiting_closure' &&
      (await count(p, 'lien-thuong')) === 1 &&
      !TREATMENT.test(await body(p)),
    await body(p),
  );
}

(async () => {
  const [a, b] = await Promise.all([full, collect].map((d) => serve(path.resolve(d)))),
    browser = await pw.chromium.launch();
  const safe = async (name, run) => {
    let s;
    try {
      s = await run();
    } catch (e) {
      rec(name, 'Nhóm chạy hết', false, e.message);
    }
    if (s) rec(name + '-JS', 'Không có lỗi JavaScript', !s.page.errors.length, s.page.errors.join(' | '));
  };
  await Promise.all([
    safe('DD', async () => {
      const s = await openRole(browser, a.base, 'doctor');
      await doctor('DD', s, 'p-1', 'w-1', true);
      const { page: p, go } = s;
      await go('/wounds/w-1', 1000);
      await vis(p.locator('[data-testid^="the-phac-do-"]')).first().click();
      await wait(p, 900);
      rec(
        'DD-17',
        'Chạm thẻ mở màn Phác đồ có đủ thao tác',
        at(p).startsWith('/wound-plan/w-1') &&
          (await btn(p, 'Đổi thông số').isVisible()) &&
          (await btn(p, 'Xem lịch điều trị').isVisible()),
        at(p),
      );
      await go('/wounds/w-1?the=phac-do', 1000);
      rec('DD-18', 'Đường dẫn cũ ?the=phac-do sang màn Phác đồ', at(p).startsWith('/wound-plan/w-1'), at(p));
      return s;
    }),
    safe('TT', async () => {
      const s = await openCollect(browser, b.base);
      await doctor('TT', s, 'p-t', 'w-t', false);
      await s.go('/wound-plan/w-t', 900);
      rec('TT-17', 'Bản thu thập không mở được màn Phác đồ', at(s.page) === '/doctor', at(s.page));
      return s;
    }),
    safe('BN', async () => {
      const s = await openRole(browser, a.base, 'patient', { seed: DATA('p-1', 'w-1') }),
        { page: p, go } = s;
      p.setDefaultTimeout(8000);
      await go('/wounds/w-1', 1300);
      const t = await body(p);
      rec(
        'BN-01',
        'Bệnh nhân: lời dặn, buổi tiếp theo đứng trước ảnh',
        t.indexOf('Thay băng mỗi ngày') > 0 &&
          t.indexOf('Thay băng mỗi ngày') < t.indexOf('Buổi điều trị tiếp theo') &&
          t.indexOf('Buổi điều trị tiếp theo') < t.indexOf('Lần đầu'),
        t,
      );
      rec(
        'BN-02',
        'Bệnh nhân: "Báo bất thường" luôn thấy, không có chữ của bác sĩ',
        (await id(p, 'bao-bat-thuong').isVisible()) && !/Chưa đánh giá|gán nhãn|Kết thúc theo dõi/.test(t),
        t,
      );
      await go('/wounds/w-1?the=anh', 1000);
      rec(
        'BN-03',
        'Đường dẫn cũ ?the=anh mở tất cả ảnh',
        /Tất cả ảnh/.test(await body(p)) && /1\/3/.test(await body(p)),
        await body(p),
      );
      await go('/wounds/w-1?the=nhan-xet', 1000);
      rec('BN-04', 'Đường dẫn cũ ?the=nhan-xet mở các nhận xét', /Nhận xét khác/.test(await body(p)), await body(p));
      const pages = [
          '/wounds/w-1',
          '/wounds/w-1?the=nhan-xet',
          '/wound-history/w-1',
          '/wound-history/w-1?tab=dien-tich',
          '/wounds/w-1?the=nhan-xet&nx=KT-EV1',
          '/compare/w-1?truoc=KTIMG00&sau=KTIMG20',
          '/patient',
        ],
        bad = [];
      for (const u of pages) {
        await go(u, 900);
        if (u === '/wounds/w-1') {
          await vis(p.getByText('Lịch sử theo dõi', { exact: true }))
            .last()
            .click();
          await wait(p, 400);
        }
        const x = await body(p),
          m = x.match(VERDICT) ?? x.match(/(Giảm|giảm|Tăng|tăng) (< )?\d[\d,]*%/);
        if (m) bad.push(`${u}: ${m[0]}`);
        if (x.length < 40) bad.push(u + ': màn trống');
      }
      rec(
        'BN-05',
        `${pages.length} màn bệnh nhân không có nhãn cải thiện, xấu đi hoặc phần trăm tăng giảm`,
        !bad.length,
        bad.join(' | '),
      );
      return s;
    }),
  ]);
  await browser.close();
  a.close();
  b.close();
  console.log(`Kết quả: ${rows.filter(Boolean).length}/${rows.length} đạt.`);
  process.exit(rows.every(Boolean) ? 0 : 1);
})();
