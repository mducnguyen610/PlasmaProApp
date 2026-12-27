// node scripts/kiem-thu/kiem-thu-hieu-chuan.cjs dist dist-thu-thap [thư mục ảnh]
// Chromium, hồ sơ thử trên hai bản web tĩnh. Không dùng dữ liệu hoặc camera thật.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pw, serve, open, KEY, NOW } = require('../chung/lib-ba-vai-tro.cjs');
const [full, collect, out] = process.argv.slice(2);
const narrow = { width: 320, height: 568 };
const id = (p, key) => p.getByTestId(key).filter({ visible: true }).first();
const text = async (locator) => (await locator.innerText()).replace(/\s+/g, ' ').trim();
const button = (p, name) => p.getByRole('button', { name, exact: true }).last();
const shot = (p, name) => out && p.screenshot({ path: path.join(out, name + '.png') });
const font = (loc) => loc.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
const bottom = async (loc) => {
  const box = await loc.boundingBox();
  assert.ok(box);
  return box.y + box.height;
};

// Logo trên màn phải cùng nét vẽ với biểu tượng cài đặt (scripts/cong-cu/tao-bieu-tuong.cjs).
async function brand(browser, base, collecting) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  p.setDefaultTimeout(8000);
  const source = fs.readFileSync(path.join(__dirname, '../cong-cu/tao-bieu-tuong.cjs'), 'utf8');
  const checkMark = async (size) => {
    const mark = id(p, 'bieu-tuong-ung-dung');
    await mark.waitFor();
    const shape = await mark.evaluate((el) => [...el.querySelectorAll('path')].map((x) => x.getAttribute('d')));
    assert.equal(shape.length, 4);
    for (const d of shape) assert.ok(source.includes(d), 'logo trên màn khác logo trong biểu tượng cài đặt');
    assert.equal(Math.round((await mark.boundingBox()).width), size);
  };
  await p.goto(base);
  await checkMark(104);
  if (collecting) {
    await p.getByLabel('Họ tên bác sĩ', { exact: true }).fill('BS. Thử nghiệm');
    await button(p, 'Bắt đầu').click();
    await p.waitForURL('**/doctor');
  } else await require('../chung/chon-vai-tro.cjs')(p, 'bacsi');
  await checkMark(28);
  await shot(p, collecting ? 'thanh-ben-thu-thap' : 'thanh-ben-day-du');
  await p.close();
}

// Giới, tuổi và mốc cập nhật có nhãn phải đọc được trên thẻ, kể cả khi đổi cách sắp xếp.
async function cardDates(row, updated) {
  const date = row.getByTestId('cap-nhat-ho-so');
  await date.waitFor();
  assert.equal(await text(date), 'Cập nhật ' + updated);
  assert.ok(!(await text(row)).includes('Hồ sơ tạo'));
  assert.match(await text(row.getByTestId('tieu-de-ho-so')), /^((Nam|Nữ), \d+ tuổi|Chưa ghi giới, tuổi)$/);
  const label = await row.getAttribute('aria-label');
  assert.ok(label.includes('Cập nhật gần nhất '));
}

async function doctor(browser, base) {
  const { page: p, go, ctx } = await open(browser, base, 'doctor', narrow);
  // Ảnh mẫu có ngày cũ. Đưa các hồ sơ mẫu về hôm nay để kiểm nhóm "Hôm nay".
  await p.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem(k));
    for (const w of d.wounds.filter((x) => x.location.startsWith('Ảnh mẫu'))) {
      w.startDate = d.patients.find((x) => x.id === w.patientId).createdAt = '2026-12-22';
      for (const i of d.images.filter((x) => x.woundId === w.id)) i.captureDate = i.uploadDate = '2026-12-22';
    }
    localStorage.setItem(k, JSON.stringify(d));
  }, KEY);
  await go('/doctor/patients');
  p.setDefaultTimeout(6500);
  const title = id(p, 'tieu-de-ho-so');
  for (const width of [320, 390]) {
    await p.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await p.waitForTimeout(300);
    assert.match(await text(id(p, 'nhom-thoi-gian')), /^Hôm nay/);
    const rows = p.getByTestId(/^the-bn-/).filter({ visible: true });
    await cardDates(rows.first(), 'hôm nay');
    await cardDates(id(p, 'the-bn-p-1'), '06/12/2026');
    assert.equal(await font(title), 21);
    assert.equal(await font(id(p, 'khung-tieu-de').getByText('Bệnh nhân', { exact: true })), 27);
    assert.equal(await font(id(p, 'dieu-huong').getByText('Bệnh nhân', { exact: true })), 16);
    const delta = (await rows.nth(1).boundingBox()).y - (await rows.first().boundingBox()).y;
    console.log('Bệnh nhân', width, 'khoảng cách hai hàng', delta);
    assert.ok(delta <= 170, 'Thẻ không được cao quá mức');
    await shot(p, 'benh-nhan-' + width);
  }
  const target = await p.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem(k));
    const doctor = d.accounts.find((a) => a.username === 'bacsi');
    const image = d.images.find(
      (i) => !i.replacedBy && d.patients.some((pt) => pt.id === i.patientId && pt.doctorId === doctor.id),
    );
    image.retakeRequested = 'Chụp rõ hơn';
    d.wounds.find((w) => w.id === 'w-1').cause = {
      group: 'burn',
      subtype: 'thermal_burn',
      by: doctor.id,
      at: '2026-12-21T10:00:00Z',
    };
    localStorage.setItem(k, JSON.stringify(d));
    return image.patientId;
  }, KEY);
  await go('/doctor/patients');
  await p.getByText('Còn việc', { exact: true }).first().click();
  await id(p, 'the-bn-' + target)
    .getByText(/Cần chụp lại/)
    .waitFor();
  await id(p, 'the-bn-' + target)
    .getByTestId('cap-nhat-ho-so')
    .waitFor();
  await shot(p, 'con-viec');

  // Cập nhật lúc 01:09 ngày 22 tại Việt Nam, khác ngày khám. Kho lưu trữ có hồ sơ chưa có vết.
  await p.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem(k));
    d.wounds.find((w) => w.id === 'w-1').updatedAt = '2026-12-21T18:09:00Z';
    const doctorId = d.accounts.find((a) => a.username === 'bacsi').id;
    d.patients.push({
      id: 'arch',
      code: 'BN-ARCH',
      doctorId,
      createdAt: '2026-12-19T17:05:00Z',
      archivedAt: '2026-12-21',
      researchConsent: false,
    });
    localStorage.setItem(k, JSON.stringify(d));
  }, KEY);
  const current = id(p, 'the-bn-p-1');
  await go('/doctor/patients');
  await cardDates(current, '01:09');
  await id(p, 'nut-loc').click();
  await id(p, 'loc-sort').click();
  await p.getByText('Mới khám nhất', { exact: true }).click();
  await button(p, 'Áp dụng').click();
  await current.getByText(/Khám \d|Chưa có lần khám/).waitFor();
  await cardDates(current, '01:09');
  assert.doesNotMatch(await text(current), /Khám 22\/12\/2026/);
  await id(p, 'menu-ho-so-bn').click();
  await id(p, 'loi-vao-luu-tru').click();
  await cardDates(id(p, 'the-bn-arch'), '20/12');
  await p.setViewportSize(narrow);
  await go('/wound-cause/w-1');
  await p
    .getByText(/Phiếu đánh giá cũ vẫn ghi nguyên nhân/)
    .first()
    .waitFor();
  await go('/guided-capture?woundId=w-1');
  await lesson(p, 'day-du');
  assert.deepEqual(p.errors, []);
  await ctx.close();
}

async function lesson(p, variant) {
  await button(p, 'Vừa khung').click();
  const one = id(p, 'quy-tac-toan-vet');
  assert.match(await text(one), /trọn vết thương và ít nhất 1 tem rõ/);
  // Chọn Vừa khung thì bài học không nói về ba kiểu chụp còn lại.
  for (const other of ['quy-tac-vet-lon', 'quy-tac-tung-phan', 'quy-tac-hai-mat'])
    assert.equal(await p.getByTestId(other).count(), 0);
  assert.match(await text(id(p, 'hoc-chup-0')), /4 góc của tem/);
  assert.ok((await bottom(one)) < (await button(p, 'Tiếp tục').boundingBox()).y);
  await shot(p, 'tem-' + variant);
}

async function patient(browser, base) {
  const { page: p, go, ctx } = await open(browser, base, 'patient', narrow);
  await go('/patient');
  const reminder = id(p, 'viec-hom-nay'),
    sessions = id(p, 'buoi-tiep-theo');
  assert.match(
    await text(reminder),
    /Hôm nay, thứ ba 22\/12.*Tái khám để chụp ảnh.*Cẳng chân trái.*Gọi bác sĩ để hẹn giờ khám/i,
  );
  assert.doesNotMatch(await text(reminder), /VT01/);
  assert.match(await text(sessions), /Ngày mai, thứ tư 23\/12/);
  assert.ok((await bottom(reminder)) <= (await sessions.boundingBox()).y);
  await shot(p, 'hom-nay');
  await reminder.getByRole('button').first().click();
  await p.waitForURL('**/notifications');
  assert.deepEqual(p.errors, []);
  await ctx.close();
}

async function admin(browser, base) {
  const { page: p, go, ctx } = await open(browser, base, 'admin', narrow);
  for (const [incident, pending] of [
    [true, false],
    [false, true],
    [false, false],
    [true, true],
  ]) {
    await p.evaluate(
      ([k, report, account]) => {
        const d = JSON.parse(localStorage.getItem(k));
        d.reports
          .filter((r) => r.kind === 'device')
          .forEach((r) => {
            r.handled = !report;
          });
        d.accounts.find((a) => a.role === 'doctor').pendingApproval = account;
        localStorage.setItem(k, JSON.stringify(d));
      },
      [KEY, incident, pending],
    );
    await go('/admin');
    assert.equal(await id(p, 'canh-bao-su-co').isVisible(), incident);
    assert.equal(await id(p, 'cho-duyet').isVisible(), pending);
    // Không có việc chờ thì không giữ mục trống (DESIGN_SYSTEM.md mục 1.13).
    assert.equal(await id(p, 'viec-dang-cho').isVisible(), pending);
    if (pending) assert.match(await text(id(p, 'viec-dang-cho')), /1 tài khoản chờ duyệt/);
  }
  await p.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem(k));
    d.accounts.find((a) => a.username === 'quantri').researchAccess = false;
    localStorage.setItem(k, JSON.stringify(d));
  }, KEY);
  await go('/admin/dataset');
  for (const [kind, label] of [
    ['Chỉnh màu', 'Tải bộ ảnh'],
    ['Có nhãn', 'Tải bộ dữ liệu'],
  ]) {
    await p.getByText(kind, { exact: true }).first().click();
    assert.match(await text(id(p, 'ly-do-chua-xuat')), /chưa có quyền xuất/);
    assert.ok(await button(p, label).isDisabled());
    assert.equal(await p.getByTestId('anh-nghien-cuu').count(), 0);
  }
  assert.deepEqual(p.errors, []);
  await ctx.close();
}

async function collector(browser, base) {
  const p = await browser.newPage({ viewport: narrow });
  p.setDefaultTimeout(6500);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.clock.install({ time: NOW });
  await p.goto(base);
  await id(p, 'khai-bac-si').waitFor();
  assert.match(await text(id(p, 'khai-bac-si')), /Tệp xuất không chứa tên bác sĩ/);
  await shot(p, 'khai-ten');
  await p.getByLabel('Họ tên bác sĩ', { exact: true }).fill('BS. Thử nghiệm');
  await button(p, 'Bắt đầu').click();
  await p.waitForURL('**/doctor');
  await p.goto(base + '/doctor/patients');
  await p
    .getByText(/quét mã vạch bệnh viện/)
    .first()
    .waitFor();
  assert.equal(await p.getByRole('textbox').count(), 0);
  await shot(p, 'kho-trong');
  await p.goto(base + '/doctor/dataset');
  const why = id(p, 'ly-do-chua-xuat');
  assert.match(await text(why), /Chưa có ảnh/);
  assert.equal(await p.getByText('Tên ảnh khi xuất').count(), 0);
  assert.equal(await p.getByText('Mã nghiên cứu').count(), 0);
  const tabY = (await id(p, 'dieu-huong').boundingBox()).y;
  const download = button(p, 'Tải bộ dữ liệu');
  assert.ok(await download.isDisabled());
  assert.ok((await bottom(why)) <= tabY && (await bottom(download)) <= tabY);
  await shot(p, 'xuat-trong');
  // Phóng cỡ chữ trước khi cuộn, đo cả đáy nút so với thanh tab thực tế.
  await p.evaluate(() => {
    const labels = [...document.querySelectorAll('[dir="auto"]')].filter((e) =>
      /Google/.test(getComputedStyle(e).fontFamily),
    );
    const sizes = labels.map((e) => [
      e,
      parseFloat(getComputedStyle(e).fontSize),
      parseFloat(getComputedStyle(e).lineHeight),
    ]);
    for (const [e, size, line] of sizes) {
      e.style.fontSize = size * 1.3 + 'px';
      if (line) e.style.lineHeight = line * 1.3 + 'px';
    }
  });
  await p.waitForTimeout(350);
  const largeTabY = (await id(p, 'dieu-huong').boundingBox()).y;
  assert.ok((await bottom(why)) <= largeTabY && (await bottom(download)) <= largeTabY);
  await shot(p, 'xuat-trong-130');
  await p.reload();
  await why.waitFor();
  await p.getByText('Chỉnh màu', { exact: true }).click();
  assert.match(await text(why), /5 ảnh có tem/);
  assert.ok(await button(p, 'Tải bộ ảnh').isDisabled());
  await p.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem(k));
    d.patients.push({
      id: 'p-t',
      code: 'BN-001',
      doctorId: d.accounts[0].id,
      createdAt: '2026-12-20',
      researchConsent: false,
    });
    d.wounds.push({
      id: 'w-t',
      patientId: 'p-t',
      code: 'VT01',
      location: 'Gót chân trái',
      startDate: '2026-12-20',
      status: 'active',
    });
    localStorage.setItem(k, JSON.stringify(d));
  }, KEY);
  await p.goto(base + '/doctor/patients');
  await cardDates(id(p, 'the-bn-p-t'), '20/12');
  await p.getByText('Còn việc', { exact: true }).click();
  await p.getByText(/Không có hồ sơ phù hợp/).waitFor();
  assert.equal(await p.getByText(/quét mã vạch bệnh viện/).count(), 0);
  await p.goto(base + '/guided-capture?woundId=w-t');
  await lesson(p, 'thu-thap');
  assert.deepEqual(errors, []);
  await p.close();
}

(async () => {
  if (out) fs.mkdirSync(out, { recursive: true });
  const a = await serve(path.resolve(full)),
    b = await serve(path.resolve(collect));
  const browser = await pw.chromium.launch();
  try {
    for (const test of [doctor, patient, admin, collector]) {
      await test(browser, test === collector ? b.base : a.base);
      console.log('ĐẠT', test.name);
    }
    await brand(browser, a.base, false);
    await brand(browser, b.base, true);
    assert.notDeepEqual(
      fs.readFileSync(path.join(full, 'favicon.ico')),
      fs.readFileSync(path.join(collect, 'favicon.ico')),
    );
    console.log('ĐẠT logo màn vào, thanh bên và favicon riêng từng bản');
  } finally {
    await browser.close();
    a.close();
    b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
