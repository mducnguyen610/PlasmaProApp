// node scripts/kiem-thu-tra-cuu.cjs http://localhost:8568 /tmp/tra-cuu
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const seed = require('./du-lieu-ho-so-luot-kham.cjs');
const base = process.argv[2] || 'http://localhost:8568';
const out = process.argv[3] || '.';
const before = process.env.BEFORE === '1';

async function check(browser, width, height) {
  const p = await browser.newPage({ viewport: { width, height }, locale: 'vi-VN' });
  p.setDefaultTimeout(5500);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const tid = id => p.getByTestId(id).filter({ visible: true }).last();
  const button = name => p.getByRole('button', { name, exact: true }).last();
  const tap = async l => { await l.click(); await p.waitForTimeout(400); };
  const shot = name => p.screenshot({ path: out + '/' + width + '-' + name + '.png' });
  const go = async path => { await p.goto(base + path); await p.waitForTimeout(850); };
  const choose = async (key, name) => {
    await tap(tid('loc-' + key));
    await tap(p.getByRole('radio', { name }).last());
  };
  try {
    await go('/');
    await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi');
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    const login = p.getByText('Đăng nhập', { exact: true }).last();
    await tap(login);
    if (await p.getByRole('checkbox').count()) {
      await tap(p.getByRole('checkbox').first());
      await tap(login);
    }
    await p.waitForTimeout(800);
    if (await p.getByText('Bỏ qua').count()) await tap(p.getByText('Bỏ qua').filter({ visible: true }).first());
    await p.evaluate(src => {
      const key = 'plasmapro.demo.v2';
      const d = new Function('d', src)(JSON.parse(localStorage.getItem(key)));
      // Bộ ba ảnh thử cho mỗi lượt, dùng tài nguyên mẫu có sẵn trong ứng dụng.
      for (const [id, extra] of [['IMG9301', 'IMG9311'], ['IMG9303', 'IMG9313']]) {
        const first = d.images.find(x => x.id === id);
        d.images.push({ ...first, id: extra, areaCm2: null, status: 'unlabeled' });
      }
      for (const im of d.images) if (im.woundId === 'w-4') im.demoAsset = 1177;
      d.patients.find(x => x.doctorId === 'u-bs1' && x.id !== 'p-3').archivedAt = '2026-12-01';
      localStorage.setItem(key, JSON.stringify(d));
    }, seed());
    await go('/doctor/patients');
    const search = p.getByPlaceholder('Tìm mã BN', { exact: true });
    await shot('list');
    await search.fill('BN003');
    await shot('patients');
    if (!before) {
      const patient = tid('the-bn-BN003');
      assert.match(await patient.innerText(), /3 vết thương/);
      assert.match(await patient.innerText(), /08\/12\/2026/);
      assert.doesNotMatch(await patient.innerText(), /phác đồ|đang điều trị/i);
      await tap(tid('nut-loc'));
      await choose('sort', /Theo mã hồ sơ/);
      await tap(button('Áp dụng'));
      await tid('loc-chip-sort').waitFor();
      await tap(tid('menu-ho-so-bn'));
      await tap(tid('loi-vao-luu-tru'));
      await search.fill('BN00');
      await tap(button('Quay lại'));
      assert.equal(await search.inputValue(), 'BN003');
    }
    await tap(tid('ds-the-bn').getByRole('button').first());
    await tap(tid('the-vet-VT02').getByTestId('dong-vet'));
    await tid('bo-anh-theo-lan-kham').waitFor();
    await shot('wound');
    if (!before) {
      await tap(button('Chọn lần khám'));
      await shot('visits');
      await tap(p.getByRole('radio', { name: /LK02.*08:30/ }));
      assert.match(await tid('bo-anh-theo-lan-kham').innerText(), /LK02/);
      await tap(tid('bo-anh-2'));
      await tap(p.getByText('Đánh giá', { exact: true }).filter({ visible: true }).first());
      await tap(p.getByText('Ảnh', { exact: true }).filter({ visible: true }).first());
      await tap(tid('phong-to-anh'));
      assert.match(p.url(), /IMG9302/);
      await tap(button('Quay lại'));
      assert.match(await tid('bo-anh-theo-lan-kham').innerText(), /LK02/);
      await tap(button('Quay lại'));
      await tid('the-vet-VT02').waitFor();
      await tap(button('Quay lại'));
      assert.equal(await search.inputValue(), 'BN003');
    }
    if (!before) {
      await tid('loc-chip-sort').waitFor();
      await p.addStyleTag({ content: '[dir=auto],input{font-size:21px!important}' });
      await p.setViewportSize({ width, height: height - 180 });
      await search.focus();
      await shot('large');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await p.setViewportSize({ width, height });
    }
    await p.evaluate(() => {
      const key = 'plasmapro.demo.v2';
      const d = JSON.parse(localStorage.getItem(key));
      for (const [visitId, ids] of [['V-2', ['IMG9302','IMG9301','IMG9311']], ['V-3', ['IMG9304','IMG9303','IMG9313']]]) {
        const id = 'test-' + visitId;
        (d.captureSets ??= []).push({ id, visitId, patientId: 'p-3', woundId: 'w-4', doctorId: 'u-bs1', imageIds: ids,
          representativeImageId: ids[1], status: 'complete', createdAt: '2026-12-08', updatedAt: '2026-12-08' });
        ids.forEach((photo, i) => {
          const image = d.images.find(x => x.id === photo);
          Object.assign(image, { captureSetId: id, setSeq: i + 1, setRole: i === 1 ? 'representative' : 'supporting' });
          if (i === 1) image.label.outline = [[0.1,0.1],[0.4,0.8],[0.8,0.4]];
        });
      }
      localStorage.setItem(key, JSON.stringify(d));
    });
    if (!before) {
      await p.evaluate(() => {
        const key = 'plasmapro.demo.v2';
        const d = JSON.parse(localStorage.getItem(key));
        Object.assign(d.evaluationDrafts[0], { imageId: 'IMG9303', captureSetId: 'test-V-3',
          criteria: { version: d.criteriaCatalogs?.[0]?.version ?? 1, step: 0, entries: {}, visibleToPatient: false } });
        d.evaluations = d.evaluations.filter(x => x.id !== 'e-lk-2');
        localStorage.setItem(key, JSON.stringify(d));
      });
      await go('/doctor/evaluations');
      const tab = name => p.getByRole('tab', { name, exact: true }).last();
      assert.equal(await tab('Cần đánh giá').getAttribute('aria-selected'), 'true');
      assert.equal(await button('Đánh giá mới').count(), 0);
      assert.match(await tid('danh-gia-bo-test-V-3').innerText(), /LK03.*Đang làm dở/s);
      assert.match(await tid('danh-gia-bo-test-V-2').innerText(), /LK02.*Chưa đánh giá/s);
      await shot('eval');
      await tap(tid('menu-danh-gia'));
      await tid('the-khao-sat').waitFor();
      await tap(tid('the-khao-sat'));
      assert.match(p.url(), /criteria-survey/);
      await go('/doctor/evaluations');
      await search.fill('BN003');
      await tap(tid('nut-loc'));
      await choose('status', /Đang làm dở/);
      await tap(button('Áp dụng'));
      await tid('danh-gia-bo-test-V-2').waitFor({ state: 'hidden' });
      await tap(tab('Đã đánh giá'));
      await shot('eval-history');
      await tap(tid('danh-gia-e-lk-3'));
      await tid('phieu-dang-xem').waitFor();
      await tap(button('Quay lại'));
      assert.equal(await search.inputValue(), 'BN003');
      assert.equal(await tab('Đã đánh giá').getAttribute('aria-selected'), 'true');
      await tap(tab('Cần đánh giá'));
      await tid('loc-chip-status').waitFor();
      await tap(tid('danh-gia-bo-test-V-3'));
      assert.match(p.url(), /nhap=nhap-lk-1/);
      await tid('ten-nhom').waitFor();
      await go('/doctor/evaluations?scanned=p-3&scanAt=1');
      assert.equal(await search.inputValue(), 'BN003');
      await tap(tid('danh-gia-bo-test-V-2'));
      assert.match(p.url(), /imageId=IMG9301/);
      assert.match(p.url(), /visitId=V-2/);
      await go('/doctor/evaluations?scanned=p-3&scanAt=2&history=1');
      assert.equal(await tab('Đã đánh giá').getAttribute('aria-selected'), 'true');
      await p.addStyleTag({ content: '[dir=auto],input{font-size:21px!important}' });
      await p.setViewportSize({ width, height: height - 180 });
      await search.focus();
      await p.waitForTimeout(500);
      await shot('eval-large');
      assert.ok((await search.boundingBox()).x >= 0);
      assert.ok((await tab('Cần đánh giá').boundingBox()).x >= 0);
      await search.fill('BN99999');
      await p.getByText('Không có phiếu phù hợp.').last().waitFor();
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await p.setViewportSize({ width, height });
    }
    await go('/doctor/images');
    await shot('grid');
    await p.getByPlaceholder(before ? 'Tìm mã bệnh nhân' : 'Tìm mã BN').fill('BN003');
    await shot('grid-bn');
    await tap(tid('nut-loc'));
    await choose('wound', /VT02/);
    await shot('album');
    if (!before) {
      await choose('visit', /LK02/);
      await tap(button('Áp dụng'));
      assert.match(await tid('dem-anh').innerText(), /^1 kết quả/);
      assert.match(await tid('anh-IMG9301').innerText(), /LK02/);
      await shot('set');
      await tap(tid('anh-IMG9301'));
      await tid('album-mini-IMG9302').waitFor();
      await shot('viewer');
      await tid('album-mini-IMG9301').getByTestId('dau-anh-dai-dien').waitFor();
      await tap(tid('album-phong-to'));
      await tid('anh-toan-man-hinh').waitFor();
      assert.match(p.url(), /IMG9301/);
      await tap(button('Quay lại'));
      await tap(button('Xem đánh dấu'));
      await button('Xem ảnh gốc').waitFor();
      await tap(tid('album-mini-IMG9302'));
      await p.getByText('Ảnh bổ sung', { exact: true }).last().waitFor();
      assert.doesNotMatch(await p.locator('body').innerText(), /Chưa đo|Xem đánh dấu|Gán nhãn/);
      await shot('supporting');
      await tap(tid('album-phong-to'));
      await tid('anh-toan-man-hinh').waitFor();
      assert.match(p.url(), /IMG9302/);
      await tap(button('Phóng 2 lần'));
      await shot('zoom');
      await tap(button('Quay lại'));
      await p.getByText('Ảnh bổ sung', { exact: true }).last().waitFor();
      await tap(button('Quay lại'));
      assert.match(await tid('loc-chip-visit').innerText(), /LK02/);
      await tap(tid('nut-loc'));
      await choose('wound', /VT03/);
      assert.match(await tid('loc-visit').innerText(), /Tất cả/);
      await choose('visit', /LK01/);
      await tap(button('Áp dụng'));
      await tid('anh-IMG9305').waitFor();
      await tap(tid('menu-album'));
      await tap(tid('tong-quan-du-lieu'));
      await tid('so-tong').waitFor();
      await go('/doctor/images?scanned=p-3&scanAt=1');
      assert.equal(await p.getByPlaceholder('Tìm mã BN').inputValue(), 'BN003');
      await tap(tid('menu-album'));
      await tap(tid('doi-kieu-album'));
      await tid('anh-IMG9302').waitFor();
      await tap(tid('menu-album'));
      await tap(tid('doi-kieu-album'));
      await tid('anh-IMG9302').waitFor({ state: 'hidden' });
      await p.addStyleTag({ content: '[dir=auto],input{font-size:21px!important}' });
      await p.setViewportSize({ width, height: height - 180 });
      await p.getByPlaceholder('Tìm mã BN').fill('BN99999');
      await p.getByText('Không có ảnh phù hợp bộ lọc.').last().waitFor();
      await shot('album-large');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    assert.deepEqual(errors, []);
    console.log('Đạt', width, height);
  } catch (e) {
    console.log(p.url(), errors, (await p.locator('body').innerText()).slice(0, 500));
    await shot('error');
    throw e;
  } finally { await p.close(); }
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try { await Promise.all([check(browser, 320, 568), check(browser, 390, 844)]); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
