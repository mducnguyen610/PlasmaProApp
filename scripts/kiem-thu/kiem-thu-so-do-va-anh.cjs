// node scripts/kiem-thu/kiem-thu-so-do-va-anh.cjs <URL web tĩnh>
const { Buffer } = require('node:buffer');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [base] = process.argv.slice(2);

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const go = (path) => page.goto(base + path);
    const tid = (id) => page.getByTestId(id);
    await go('/');
    await require('../chung/chon-vai-tro.cjs')(page, 'bacsi');
    // Lớp hướng dẫn lần đầu có kịch bản riêng (kiem-thu-dong-tac), tắt ở đây để thao tác thẳng.
    await page.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
    await tid('menu-trang-chu').waitFor();
    const png = await page.evaluate((src) => {
      const key = 'plasmapro.demo.v2',
        d = JSON.parse(localStorage.getItem(key));
      new Function('d', src)(d);
      const find = (id) => d.images.find((i) => i.id === id);
      const im = find('IMG9103');
      im.frameFit = 'within';
      im.verification = {
        status: 'no_result',
        referenceAreaCm2: 6,
        referenceMethod: im.measureMethod,
        by: 'u-bs1',
        at: '2026-12-10T09:01:00.000Z',
      };
      const c = document.createElement('canvas');
      c.width = 300;
      c.height = 600;
      const portrait = find('IMG9105');
      portrait.uri = c.toDataURL();
      portrait.target = { point: [0.4, 0.6], at: '2026-12-10', by: 'u-bs1' };
      const broken = find('IMG9104');
      broken.uri = location.origin + '/test-missing.png';
      broken.demoAsset = undefined;
      broken.source = 'doctor';
      broken.label.outline = [
        [0.1, 0.1],
        [0.9, 0.1],
        [0.5, 0.9],
      ];
      localStorage.setItem(key, JSON.stringify(d));
      return portrait.uri.split(',')[1];
    }, require('../chung/du-lieu-ho-so-vet.cjs')('2026-12-10'));

    await go('/images/IMG9103');
    await page.getByTestId('menu-anh').last().click();
    await page.getByText('Sửa số đo', { exact: true }).last().click();
    await page.locator('input').first().fill('7');
    await page.getByText('Lưu số mới', { exact: true }).click();
    await page.waitForFunction(() =>
      JSON.parse(localStorage.getItem('plasmapro.demo.v2')).images.some(
        (i) =>
          i.id === 'IMG9103' &&
          i.areaCm2 === 7 &&
          i.verification.referenceAreaCm2 === 7 &&
          i.filename.includes('_area_7.0_'),
      ),
    );
    await go('/images/IMG9103');
    await page
      .getByLabel(/^Diện tích bác sĩ đo 7,0/)
      .first()
      .waitFor();
    console.log('PASS sửa số đo và mở lại ảnh');

    let available = false;
    await page.route('**/test-missing.png', (route) =>
      route.fulfill(
        available ? { contentType: 'image/png', body: Buffer.from(png, 'base64') } : { status: 404, body: '' },
      ),
    );
    await go('/images/IMG9104');
    await tid('bat-tat-lop-nhan').waitFor();
    await tid('anh-xem-truoc').click({ position: { x: 12, y: 12 } });
    const full = tid('xem-anh-lon');
    await full.getByText('Không thể mở ảnh').waitFor();
    assert.equal(await full.locator('svg polygon').count(), 0);
    available = true;
    await full.getByRole('button', { name: 'Thử lại' }).click();
    await full.locator('svg polygon').first().waitFor();
    assert.equal(await full.getByText('Không thể mở ảnh').count(), 0);
    console.log('PASS ẩn nhãn khi ảnh lỗi và khôi phục khi thử lại');

    await go('/images/IMG9105');
    await page.getByText('Đánh dấu trên ảnh', { exact: true }).first().click();
    await page.getByLabel('Phóng to ảnh có đánh dấu').first().click();
    await full.locator('svg[viewBox="0 0 1 1"]').first().waitFor({ state: 'visible' });
    await full.locator('img').first().waitFor({ state: 'visible' });
    const svg = await full.locator('svg[viewBox="0 0 1 1"]').first().boundingBox();
    const img = await full.locator('img').first().boundingBox();
    assert.ok(Math.abs(img.width / img.height - 0.5) < 0.01);
    for (const k of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(img[k] - svg[k]) < 1);
    console.log('PASS ảnh dọc thiếu kích thước và lớp đánh dấu trùng khớp');

    await go('/guided-capture?woundId=w-3&anh=IMG9101');
    await tid('menu-gan-nhan').click();
    await page.getByText('Ảnh chỉ thấy một phần vết', { exact: true }).last().click();
    await tid('nhanh-vuot-khung').waitFor();
    for (const name of ['Lưu ảnh', 'Bỏ qua hướng đầu', 'Tiếp', 'Lưu nhãn']) {
      await page.waitForTimeout(350); // Chờ hiệu ứng chuyển bước và khóa chống nhấn đúp.
      await page.getByRole('button', { name, exact: true }).first().click();
    }
    await page.waitForFunction(() =>
      JSON.parse(localStorage.getItem('plasmapro.demo.v2')).images.some(
        (i) => i.id === 'IMG9101' && i.frameFit === 'beyond' && i.areaCm2 === null && i.status === 'unlabeled',
      ),
    );
    await go('/compare/w-3?truoc=IMG9101&sau=IMG9103');
    assert.match(await tid('b08-ket-qua').innerText(), /Chưa đủ số đo/);
    console.log('PASS so sánh bỏ qua số cũ của ảnh một phần');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
