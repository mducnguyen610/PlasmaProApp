// node scripts/kiem-thu/kiem-thu-nut-bac-si.cjs <URL web tĩnh> [thư mục ảnh]
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const [base, out] = process.argv.slice(2);

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ hasTouch: true });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const go = (path) => page.goto(base + path);
    const button = (name) => page.getByRole('button', { name, exact: true }).last();
    const check = async (name, weight = 'Bold', size = '21px', screen = page) => {
      const target = screen.getByRole('button', { name, exact: true }).last();
      await target.waitFor();
      const label = target.getByText(name, { exact: true }).last();
      await label.waitFor();
      await screen.evaluate(() => document.fonts.ready);
      const actual = await label.evaluate((el) => {
        const css = getComputedStyle(el);
        const family = css.fontFamily,
          size = css.fontSize,
          line = parseFloat(css.lineHeight);
        const original = el.style.cssText;
        const fits = [1, 1.15, 1.3].every((scale) => {
          el.style.fontSize = parseFloat(size) * scale + 'px';
          if (line) el.style.lineHeight = line * scale + 'px';
          const b = el.closest('[role="button"]').getBoundingClientRect();
          const r = el.getBoundingClientRect();
          return (
            el.scrollWidth <= el.clientWidth + 1 &&
            el.scrollHeight <= el.clientHeight + 1 &&
            r.left >= b.left - 1 &&
            r.right <= b.right + 1 &&
            r.top >= b.top - 1 &&
            r.bottom <= b.bottom + 1
          );
        });
        el.style.cssText = original;
        return { family, size, fits };
      });
      console.log(name, actual.family, actual.size);
      assert.ok(actual.family.includes('PlasmaProSans-' + weight), name);
      assert.equal(actual.size, size, name);
      assert.ok(actual.fits, name + ' bị tràn khi tăng cỡ chữ');
    };
    await go('/');
    await require('../chung/chon-vai-tro.cjs')(page, 'bacsi');
    // Lớp hướng dẫn lần đầu có kịch bản riêng (kiem-thu-dong-tac), tắt ở đây để thao tác thẳng.
    await page.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
    await page.getByTestId('menu-trang-chu').waitFor();
    await page.evaluate((src) => {
      const key = 'plasmapro.demo.v2',
        d = JSON.parse(localStorage.getItem(key));
      new Function('d', src)(d);
      localStorage.setItem(key, JSON.stringify(d));
    }, require('../chung/du-lieu-ho-so-vet.cjs')('2026-12-10'));
    for (const [width, height] of [
      [320, 568],
      [360, 780],
      [390, 844],
      [430, 932],
    ]) {
      await page.setViewportSize({ width, height });
      for (const [slug, path, name] of [['chup', '/patients/p-3', 'Chụp lần khám mới']]) {
        await go(path);
        await check(name);
        if (out && [320, 390].includes(width)) {
          await page.waitForTimeout(250);
          await page.screenshot({ path: out + '/' + slug + '-' + width + '.png' });
        }
      }
    }
    // Bản web không quét được mã, nên mở thẳng màn chọn vết thương của một hồ sơ.
    await go('/capture?bn=p-3');
    await page.getByText('Chụp vết nào?', { exact: true }).last().waitFor();
    await go('/guided-capture?woundId=w-3&anh=IMG9101');
    await page.getByTestId('khung-within').click();
    // Buồng chụp dùng cỡ gốc để chừa chỗ cho ảnh và công cụ.
    // Ảnh này không có tem nên hành động chính là chỉnh tem (gộp tem vào Kiểm tra ảnh).
    await check('Chỉnh tem', 'Bold', '19px');
    await go('/experience-survey');
    await check('Bắt đầu khảo sát');
    await button('Bắt đầu khảo sát').click();
    await check('Tiếp tục');
    await go('/doctor/devices');
    await page.getByTestId('mo-huong-dan').last().click();
    await check('Đã hiểu');
    await go('/images/IMG9103');
    await check('Tiếp tục gán nhãn');
    await page.getByTestId('menu-anh').last().click();
    await page.getByText('Sửa số đo', { exact: true }).last().click();
    await check('Hủy', 'Medium');
    const patient = await browser.newPage();
    patient.setDefaultTimeout(8000);
    await patient.goto(base);
    await require('../chung/chon-vai-tro.cjs')(patient, 'benhnhan');
    await patient.goto(base + '/onboarding');
    await check('Tiếp tục', 'Bold', '21px', patient);
    assert.deepEqual(errors, []);
    console.log('PASS nút hành động bác sĩ');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
