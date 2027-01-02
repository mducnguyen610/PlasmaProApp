// Phiếu đánh giá V1.1: mỗi câu một thẻ, câu độ sâu hiện theo điều kiện, tỷ lệ mô lấy từ vùng đã vẽ, lần trước chỉ để tham khảo, nháp danh mục cũ.
// node scripts/kiem-thu/kiem-thu-phieu-danh-gia.cjs <thư mục web> [nhóm: dien,bo-cuc,nhap-cu] [thư mục ảnh]
const { wait, id, btn, store, body, seed, vis, chay } = require('../chung/lib-kiem-thu.cjs');
const [web, only, out] = process.argv.slice(2);
if (out) require('fs').mkdirSync(out, { recursive: true });

/** Vết w-3: phiếu trước ngày 15/12 (danh mục V1.1) và ảnh mới có đường viền, số đo, hai vùng mô chưa xác nhận. */
const SEED = `
  const viem = (id, day, area) => ({ id, woundId: 'w-3', patientId: 'p-3', uri: null, demoAsset: 7, ext: 'jpg', filename: id + '.jpg', captureDate: day, uploadDate: day, capturedAt: day + 'T02:00:00.000Z',
    uploadedBy: 'u-bs1', source: 'doctor', areaCm2: area, measureMethod: 'Thước đo trên vết thương', status: 'labeled', frameFit: 'within', history: [],
    verification: { status: 'match', referenceAreaCm2: area, referenceMethod: 'Thước đo trên vết thương', by: 'u-bs1', at: day + 'T02:05:00.000Z' },
    label: { quality: 'pass', outline: [[0.30,0.30],[0.70,0.28],[0.74,0.62],[0.52,0.74],[0.28,0.64]], outlineSource: 'manual', updatedAt: day + 'T02:05:00.000Z', updatedBy: 'u-bs1' } });
  const cu = viem('IMG-CU', '2026-12-15', 4.8), moi = viem('IMG-MOI', '2026-12-22', 3.6);
  moi.tissue = { version: 1, updatedAt: '2026-12-22T02:06:00.000Z', updatedBy: 'u-bs1', history: [], regions: [
    { id: 'R1', tissue: 'granulation', polygon: [[0.32,0.32],[0.60,0.31],[0.62,0.58],[0.34,0.60]] },
    { id: 'R2', tissue: 'slough', polygon: [[0.625,0.33],[0.69,0.32],[0.70,0.58],[0.63,0.58]] }] };
  d.images.push(cu, moi);
  const kq = { 'bed-tissue': ['granulation','slough'], 'size-edge': 'rolled', 'size-undermining': 'none', 'size-depth-class': 'superficial', 'exu-amount': 'medium', 'exu-type': 'serous',
    'peri-skin': ['dry'], 'sym-pain': 4, 'sym-infection': ['none_observed'], 'course-progress': 'insufficient', 'size-area': 4.8 };
  d.evaluations.push({ id: 'e-truoc', woundId: 'w-3', patientId: 'p-3', imageId: 'IMG-CU', date: '2026-12-15', evaluatedAt: '2026-12-15T03:00:00.000Z', doctorId: 'u-bs1', areaCm2: 4.8,
    characteristics: '', symptoms: '', symptomSource: 'Bác sĩ', instructions: '', trend: 'insufficient', visibleToPatient: false, revision: 1,
    criteria: { kind: 'criteria', catalogVersion: 4, imageId: 'IMG-CU', measureVersion: null, tissueVersion: null, tissueCoverage: null, symptomSource: 'doctor_exam', visibleToPatient: false,
      confirmedBy: 'u-bs1', confirmedAt: '2026-12-15T03:00:00.000Z', results: Object.entries(kq).map(([criterionId, value]) => ({ criterionId, catalogVersion: 4, name: criterionId, value,
        unit: criterionId === 'size-area' ? 'cm²' : null, source: 'manual', status: 'assessed', confirmedBy: 'u-bs1', confirmedAt: '2026-12-15T03:00:00.000Z', imageId: 'IMG-CU', measureVersion: null, tissueVersion: null })) } });`;
const anh = async (p, ten) => {
  if (out) await p.screenshot({ path: `${out}/${ten}.png` });
};
const tap = async (p, t) => {
  await id(p, t).click();
  await wait(p, 200);
};
const co = async (p, t) => (await vis(p.getByTestId(t)).count()) > 0;
const draft = async (p) => (await store(p)).evaluationDrafts?.find((x) => x.imageId === 'IMG-MOI')?.criteria;

async function dien({ p, go, rec }) {
  await seed(p, SEED);
  await go('/evaluate/w-3?imageId=IMG-MOI', 1500);
  const man1 = (await body(p)).replace(/\u00a0/g, ' ');
  rec(
    'PD-01',
    'Màn 1: tên màn, vị trí vết và kết quả lần trước',
    /Diện tích và nền/.test(man1) && /Lần trước: Mô hạt, Giả mạc/.test(man1),
    man1,
  );
  rec(
    'PD-02',
    'Kết quả lần trước không điền sẵn',
    (await p.locator('[data-testid^="tc-"][aria-checked="true"]').count()) === 0,
  );
  rec('PD-03', 'Loại mô hiện tỷ lệ của vùng đã vẽ', /Mô hạt \d+%/.test(man1) && /Giả mạc \d+%/.test(man1), man1);
  const nutTruoc = await vis(p.getByTestId('giu-anh-truoc')).last().boundingBox();
  await p.mouse.move(nutTruoc.x + nutTruoc.width / 2, nutTruoc.y + nutTruoc.height / 2);
  await p.mouse.down();
  await wait(p, 300);
  const dangGiu = await id(p, 'dai-anh-dung-yen').innerText();
  await anh(p, 'giu-anh-truoc');
  await p.mouse.up();
  await wait(p, 300);
  const daTha = await id(p, 'dai-anh-dung-yen').innerText();
  rec(
    'PD-30',
    'Giữ "Lần trước" thì xem ảnh, ngày và diện tích cũ, thả tay về ảnh đang đánh giá',
    /4,8\s*cm²\s*Viền/.test(dangGiu) &&
      /Ảnh lần trước · 15\/12\/2026/.test(dangGiu) &&
      /3,6\s*cm²\s*Viền/.test(daTha) &&
      !/Ảnh lần trước/.test(daTha),
    dangGiu + ' / ' + daTha,
  );
  const mo = async () => (await id(p, 'bieu-do-mo').getAttribute('aria-label')) ?? '';
  const mo1 = await mo();
  rec(
    'PD-16',
    'Biểu đồ tròn tỷ lệ mô ở màn 1, đọc được bằng trình đọc màn hình',
    /Mô hạt \d+%, Giả mạc \d+%/.test(mo1),
    mo1,
  );
  const chu = (await id(p, 'tieu-chi-bed-tissue').innerText()).replace(/\u00a0/g, ' ');
  rec(
    'PD-19',
    'Màu và tỷ lệ của mỗi loại mô chỉ ghi một lần khi nhập',
    (chu.match(/Mô hạt/g) ?? []).length === 2 && (chu.match(/\d+%/g) ?? []).length === 3 && /Chưa phân loại/.test(chu),
    chu,
  );
  await anh(p, 'man-1');
  await tap(p, 'tc-bed-tissue-granulation');
  await tap(p, 'tc-bed-tissue-slough');
  await btn(p, 'Tiếp tục').click();
  await wait(p, 600);
  rec(
    'PD-20',
    'Màn 2: bờ và độ sâu kèm kết quả lần trước',
    /Lần trước: Cuộn, dày/.test((await body(p)).replace(/\u00a0/g, ' ')),
  );
  await anh(p, 'man-2');
  await tap(p, 'tc-size-edge-giai-thich');
  await wait(p, 300);
  const nghia = (await body(p)).replace(/\u00a0/g, ' ');
  rec(
    'PD-21',
    'Nút (i) của câu bờ vết: nghĩa từng lựa chọn kèm hình mặt cắt',
    /Bờ ngang mặt nền vết/.test(nghia) && /Xơ cứng, sừng hóa/.test(nghia),
    nghia,
  );
  await anh(p, 'nghia-bo-vet');
  await p.keyboard.press('Escape');
  await wait(p, 300);
  await tap(p, 'tc-size-edge-attached');
  await tap(p, 'tc-size-undermining-present');
  rec('PD-22', 'Bờ phẳng mà có hốc: nhắc xem lại', await co(p, 'nhac-tieu-chi-size-undermining'));
  await anh(p, 'nhac-hoc');
  await tap(p, 'tc-size-edge-rolled');
  await tap(p, 'tc-size-undermining-none');
  await tap(p, 'tc-size-depth-class-superficial');
  rec('PD-04', 'Vết nông, không hốc: không hỏi độ sâu', !(await co(p, 'tieu-chi-size-depth')));
  await tap(p, 'tc-size-undermining-present');
  rec(
    'PD-05',
    'Có hốc: hỏi độ sâu vết, độ sâu hốc và hướng hốc',
    (await co(p, 'tc-size-depth-o-so')) &&
      (await co(p, 'tc-size-undermining-depth-o-so')) &&
      (await co(p, 'tc-size-undermining-clock-12')),
  );
  await tap(p, 'tc-size-undermining-none');
  await tap(p, 'tc-size-depth-class-full');
  rec('PD-06', 'Qua hết da: hỏi độ sâu', await co(p, 'tc-size-depth-o-so'));
  await btn(p, 'Tiếp tục').click();
  await wait(p, 600);
  await tap(p, 'tc-exu-amount-low');
  rec('PD-07', 'Có dịch mới hỏi tính chất dịch', await co(p, 'tc-exu-type-serous'));
  await tap(p, 'tc-exu-type-serous');
  await tap(p, 'tc-peri-skin-intact');
  await tap(p, 'tc-peri-skin-dry');
  rec(
    'PD-08',
    '"Da lành" và dấu hiệu khác loại trừ nhau',
    (await id(p, 'tc-peri-skin-intact').getAttribute('aria-checked')) === 'false',
  );
  await anh(p, 'man-3');
  await btn(p, 'Tiếp tục').click();
  await wait(p, 600);
  await tap(p, 'tc-sym-pain-3');
  await tap(p, 'nguon-patient_app');
  rec(
    'PD-09',
    'Tiến triển hiện thay đổi diện tích',
    /Diện tích giảm 25%/.test((await body(p)).replace(/\u00a0/g, ' ')),
    await id(p, 'tieu-chi-course-progress').innerText(),
  );
  await tap(p, 'tc-course-progress-improving');
  await anh(p, 'man-4');
  await btn(p, 'Tiếp tục').click();
  await wait(p, 600);
  rec('PD-24', 'Dịch trong: không có lựa chọn "Chảy mủ"', !(await co(p, 'tc-sym-infection-purulent')));
  const doi = async (ten) => {
    await btn(p, ten).click();
    await wait(p, 600);
  };
  await doi('Quay lại');
  await doi('Quay lại');
  await tap(p, 'tc-exu-type-purulent');
  await doi('Tiếp tục');
  await doi('Tiếp tục');
  rec(
    'PD-25',
    'Dịch có mủ: "Chảy mủ" tự ghi, không chọn được "Không ghi nhận"',
    (await id(p, 'tc-sym-infection-purulent').getAttribute('aria-checked')) === 'true' &&
      (await id(p, 'tc-sym-infection-none_observed').getAttribute('aria-disabled')) === 'true',
  );
  await tap(p, 'tc-sym-infection-erythema_near');
  await tap(p, 'tc-sym-infection-erythema_2cm');
  rec(
    'PD-23',
    'Hai mức đỏ da loại trừ nhau, da không lành thì không nhắc',
    (await id(p, 'tc-sym-infection-erythema_near').getAttribute('aria-checked')) === 'false' &&
      !(await co(p, 'nhac-tieu-chi-sym-infection')),
  );
  await anh(p, 'man-5');
  await btn(p, 'Xem lại').click();
  await wait(p, 800);
  rec(
    'PD-10',
    'Thiếu độ sâu thì chưa lưu được',
    /Còn 1 mục/.test((await body(p)).replace(/\u00a0/g, ' ')) && !(await btn(p, 'Lưu phiếu').count()),
  );
  await btn(p, 'Bổ sung').click();
  await wait(p, 800);
  const o = await id(p, 'tieu-chi-size-depth').boundingBox();
  rec(
    'PD-11',
    'Bấm Bổ sung tới đúng câu còn thiếu, có chữ "Chưa nhập"',
    !!o && o.y > 0 && o.y < 780 && /Chưa nhập/.test(await id(p, 'tieu-chi-size-depth').innerText()),
    JSON.stringify(o),
  );
  await anh(p, 'con-thieu');
  await id(p, 'tc-size-depth-o-so').fill('8');
  await wait(p, 900);
  const luu = await draft(p);
  rec(
    'PD-12',
    'Tự lưu nháp đủ câu trả lời',
    luu?.entries['size-depth']?.value === 0.8 && luu.entries['bed-tissue'].value.length === 2,
    JSON.stringify(luu?.entries),
  );
  await btn(p, 'Xem lại').click();
  await wait(p, 800);
  await anh(p, 'xem-lai');
  rec('PD-24', 'Xem lại ghi độ sâu theo mm', /8 mm/.test((await body(p)).replace(/\u00a0/g, ' ')), await body(p));
  await btn(p, 'Lưu phiếu').click();
  await p.waitForURL(/\/evaluations\//);
  await wait(p, 900);
  const e = (await store(p)).evaluations.find((x) => x.imageId === 'IMG-MOI'),
    r = (k) => e.criteria.results.find((x) => x.criterionId === k);
  rec(
    'PD-13',
    'Phiếu chính thức: loại mô, độ sâu, tỷ lệ mô theo vùng',
    r('bed-tissue').value.join() === 'granulation,slough' &&
      r('size-depth').value === 0.8 &&
      r('bed-gran-pct').source === 'region_estimate' &&
      r('bed-gran-pct').value > 30 &&
      !r('bed-necrotic-pct')?.value,
    JSON.stringify(e.criteria.results),
  );
  rec(
    'PD-15',
    'Màn "Đã lưu đánh giá": không ghi mục có câu trả lời như cũ là thay đổi',
    (await id(p, 'da-luu-phieu').isVisible()) &&
      !/^([^\n]+)\s*\n\s*\S?\s*\n?\1\s*$/m.test(await id(p, 'thay-doi-phieu').innerText()),
    await id(p, 'thay-doi-phieu').innerText(),
  );
  await id(p, 'xem-ca-phieu').click();
  await wait(p, 900);
  rec(
    'PD-14',
    'Xem phiếu đã lưu',
    /1\. Diện tích và nền/.test(await body(p)) &&
      /Mô hoại tử: không thấy/.test((await body(p)).replace(/\u00a0/g, ' ')),
    await body(p),
  );
  const so = (t) => (t.match(/\d+%/g) ?? []).map(Number.parseFloat).join();
  rec('PD-17', 'Biểu đồ trong phiếu đã lưu trùng số lúc nhập', so(await mo()) === so(mo1), (await mo()) + ' / ' + mo1);
  await anh(p, 'da-luu');
  await seed(
    p,
    `const im = d.images.find(x => x.id === 'IMG-MOI'); im.tissue.regions = im.tissue.regions.slice(0, 1);`,
  );
  await go('/evaluations/' + e.id, 1300);
  rec('PD-18', 'Sửa vùng mô trên ảnh sau khi lưu: biểu đồ của phiếu không đổi', so(await mo()) === so(mo1), await mo());
}

async function boCuc({ p, go, rec }) {
  await seed(p, SEED);
  for (const [w, h] of [
    [390, 844],
    [360, 800],
    [320, 568],
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await go('/evaluate/w-3?imageId=IMG-MOI', 1200);
    await tap(p, 'doan-2');
    await wait(p, 400);
    await id(p, 'bo-sung-size').getByRole('button').click();
    await wait(p, 300);
    await tap(p, 'doan-1');
    await wait(p, 400);
    for (let i = 1; i <= 5; i++) {
      const loi = await p.evaluate(() => {
        const bad = [],
          groups = [
            ...document.querySelectorAll('[data-testid^="tieu-chi-"], [data-testid="nguon-trieu-chung"]'),
          ].filter((e) => e.checkVisibility());
        if (document.documentElement.scrollWidth > innerWidth) bad.push('tràn ngang');
        for (const g of groups) {
          const o = [...g.querySelectorAll('[role=radio],[role=checkbox]')].filter(
            (e) => !/-(unable|insufficient|not_applicable)$/.test(e.dataset.testid ?? ''),
          );
          const rows = {};
          for (const e of o) {
            const b = e.getBoundingClientRect();
            (rows[Math.round(b.top)] ??= []).push(b);
            if (b.height < 44) bad.push(e.dataset.testid + ' thấp');
            if (e.scrollWidth > e.clientWidth + 1) bad.push(e.dataset.testid + ' tràn chữ');
          }
          const ten = g.querySelector('[data-testid^="thu-"]');
          if (ten && ten.getBoundingClientRect().height < 44) bad.push(ten.dataset.testid + ' tên câu thấp');
          const hop = o.map((e) => e.getBoundingClientRect()),
            the = g.getBoundingClientRect(),
            trai = Object.values(rows).map((r) => Math.round(Math.min(...r.map((b) => b.left))));
          if (trai.some((x) => Math.abs(x - trai[0]) > 2)) bad.push(g.dataset.testid + ' lệch mép trái ' + trai);
          if (hop.some((b) => b.right > the.right + 1)) bad.push(g.dataset.testid + ' tràn khỏi thẻ');
          if (
            hop.some((x, m) =>
              hop.some(
                (y, n) =>
                  n > m && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1,
              ),
            )
          )
            bad.push(g.dataset.testid + ' chồng nhau');
        }
        return bad;
      });
      rec(
        `BC-${w}-${i}`,
        `Rộng ${w}, màn ${i}: thẳng mép trái, không chồng, không tràn, vùng chạm từ 44`,
        !loi.length,
        loi.join('; '),
      );
      if (i < 5) {
        await btn(p, 'Tiếp tục').click();
        await wait(p, 500);
      }
    }
  }
}

async function nhapCu({ p, go, rec }) {
  await seed(
    p,
    SEED +
      `d.evaluationDrafts = [{ id: 'nhap-cu', evaluationId: 'e-cu', woundId: 'w-3', patientId: 'p-3', doctorId: 'u-bs1', imageId: 'IMG-MOI', visitId: null, createdAt: '2026-12-22T03:00:00.000Z', updatedAt: '2026-12-22T03:00:00.000Z',
    draft: {}, prefill: null, catalogVersion: 'tieu-chi-v2', criteria: { version: 2, step: 0, visibleToPatient: false, entries: { 'size-edge': { status: 'assessed', value: 'undermined', source: 'manual' } } } }];`,
  );
  await go('/evaluate/w-3?nhap=nhap-cu', 1500);
  const t = (await body(p)).replace(/\u00a0/g, ' ');
  rec(
    'NC-01',
    'Nháp theo V1.0 bản đầu vẫn mở được, giữ câu trả lời cũ',
    /Có hốc dưới bờ/.test(t) && !/Hốc dưới bờ ?Không/.test(t),
    t,
  );
  for (let i = 0; i < 2; i++) {
    await btn(p, 'Tiếp tục').click();
    await wait(p, 500);
  }
  await btn(p, 'Xem lại').click();
  await wait(p, 600);
  rec(
    'NC-02',
    'Nháp cũ đi hết các bước tới Xem lại',
    /mục cần hoàn thành/.test((await body(p)).replace(/\u00a0/g, ' ')),
  );
}

chay({
  web,
  only,
  out,
  groups: [
    ['dien', 'doctor', dien],
    ['bo-cuc', 'doctor', boCuc],
    ['nhap-cu', 'doctor', nhapCu],
  ],
});
