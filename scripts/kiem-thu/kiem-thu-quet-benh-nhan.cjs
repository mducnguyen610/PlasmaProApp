// node scripts/kiem-thu/kiem-thu-quet-benh-nhan.cjs http://localhost:8141 /tmp/quet
// BEFORE=1 chỉ ghi ảnh giao diện cũ. Bản web không giả vờ có kho mã di động.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [base, out] = process.argv.slice(2);
const before = process.env.BEFORE === '1';
const fs = require('node:fs');
fs.mkdirSync(out, { recursive: true });
async function check(browser, width) {
  const h = width === 320 ? 568 : width === 360 ? 740 : width === 430 ? 932 : 844;
  const p = await browser.newPage({ viewport: { width, height: h }, locale: 'vi-VN' });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(7000);
  const button = (name) => p.getByRole('button', { name, exact: true }).last();
  const go = async (path) => {
    await p.goto(base + path);
    await p.waitForTimeout(850);
  };
  const shot = async (key) => {
    await p.screenshot({ path: out + '/' + width + '-' + key + '.png' });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), key);
  };
  await go('/');
  await require('../chung/chon-vai-tro.cjs')(p, 'bacsi');
  const screens = [
    ['home', '/doctor', 'Quét mã bệnh nhân'],
    ['patients', '/doctor/patients', 'Quét mã bệnh nhân'],
    ['capture', '/capture', 'Quét mã bệnh nhân'],
    ['images', '/doctor/images', 'Quét mã bệnh nhân để tìm ảnh'],
    ['evaluations', '/doctor/evaluations', 'Quét mã bệnh nhân để tìm phiếu đánh giá'],
  ];
  for (const [name, path, label] of screens) {
    await go(path);
    await shot(name);
    if (before) continue;
    if (name === 'capture') await p.waitForURL(/doctor\/patients/);
    assert.equal(await button(label).count(), 0);
    if (name === 'home') await button('Chọn bệnh nhân').waitFor();
    assert.equal(await p.getByRole('textbox').count(), 0, name);
    if (['patients', 'images', 'evaluations'].includes(name)) await p.getByTestId('nut-loc').last().waitFor();
    await p.addStyleTag({
      content:
        width === 360 || width === 430
          ? '[dir=auto]{font-size:21px!important;line-height:28px!important}'
          : '[dir=auto]{font-size:23px!important;line-height:30px!important}',
    });
    await shot(name + '-large');
    if (name === 'home') {
      await button('Chọn bệnh nhân').click();
      await p.waitForURL(/doctor\/patients/);
    }
    assert.doesNotMatch(await p.locator('body').innerText(), /Nhập mã bệnh nhân/);
  }
  if (!before) {
    await go('/doctor/patients');
    await p.getByTestId('menu-ho-so-bn').last().click();
    await p.getByTestId('loi-vao-luu-tru').last().click();
    await p.getByText('Hồ sơ đã lưu trữ', { exact: true }).last().waitFor();
    assert.equal(await p.getByRole('textbox').count(), 0);
    assert.equal(await button('Quét mã bệnh nhân').count(), 0);
    await go('/patients/new?from=archive');
    await p.getByText(/Bản này chưa hỗ trợ quét/).waitFor();
    for (const name of ['images', 'evaluations']) {
      await go('/doctor/' + name + '?scanned=p-1&scanAt=1');
      const clear = p.getByTestId('bo-loc-benh-nhan');
      assert.match(await clear.innerText(), /(Nam|Nữ),\s\d+\stuổi/);
      assert.doesNotMatch(await clear.innerText(), /BN001/);
      await shot(name + '-scanned');
      await clear.click();
      await clear.waitFor({ state: 'hidden' });
    }
    await go('/doctor/devices');
    const q = p.getByLabel('Tìm theo mã máy hoặc số sê-ri').last();
    await q.fill('tb001');
    await p.getByTestId('may-TB-001').last().waitFor();
    await q.fill('BN001');
    await p.getByTestId('may-TB-001').last().waitFor({ state: 'hidden' });
    await p.setViewportSize({ width, height: h - 200 });
    await shot('device-keyboard');
  }
  assert.deepEqual(errors, []);
  await p.close();
  console.log('PASS', width);
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    await Promise.all((before ? [320, 390] : [320, 360, 390, 430]).map((w) => check(browser, w)));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
