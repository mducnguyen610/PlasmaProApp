// node scripts/kiem-thu/kiem-thu-the-nhan-anh.cjs <URL web tĩnh> [thư mục ảnh]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [base, out] = process.argv.slice(2);
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(8000);
    const go = (path) => page.goto(base + path);
    const tid = (id) => page.getByTestId(id);
    const card = tid('the-gan-nhan');
    const shot = async (name) => {
      await page.waitForTimeout(350);
      if (out) await page.screenshot({ path: out + '/' + name + '.png' });
    };
    await go('/');
    await require('../chung/chon-vai-tro.cjs')(page, 'bacsi');
    await tid('menu-trang-chu').waitFor();
    await page.evaluate((src) => {
      const key = 'plasmapro.demo.v2',
        d = JSON.parse(localStorage.getItem(key));
      new Function('d', src)(d);
      const im = d.images.find((i) => i.id === 'IMG9103');
      const at = '2026-12-10T02:05:00.000Z';
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#66544c';
      ctx.fillRect(0, 0, 480, 360);
      im.uri = canvas.toDataURL();
      im.source = 'doctor';
      delete im.demoAsset;
      im.label = {
        ...im.label,
        imageType: 'follow_up',
        confidence: 'certain',
        confirmedBy: 'u-bs1',
        confirmedAt: at,
        outline: [
          [0.22, 0.41],
          [0.42, 0.24],
          [0.69, 0.29],
          [0.75, 0.55],
          [0.51, 0.75],
          [0.28, 0.6],
        ],
        outlineSource: 'manual',
        note: 'Ghi chú kiểm thử',
        traits: Object.fromEntries(
          ['granulation', 'necrosis', 'exudate', 'periwound', 'infection'].map((k) => [k, { level: 'low' }]),
        ),
      };
      im.tissue = {
        version: 1,
        updatedAt: at,
        updatedBy: 'u-bs1',
        regions: [
          {
            id: 'g',
            tissue: 'granulation',
            polygon: [
              [0.3, 0.45],
              [0.4, 0.35],
              [0.5, 0.52],
              [0.4, 0.6],
            ],
          },
          {
            id: 's',
            tissue: 'slough',
            polygon: [
              [0.55, 0.45],
              [0.61, 0.33],
              [0.68, 0.52],
            ],
          },
        ],
      };
      localStorage.setItem(key, JSON.stringify(d));
    }, require('../chung/du-lieu-ho-so-vet.cjs')('2026-12-10'));
    const btn = (name, parent = page) => parent.getByRole('button', { name, exact: true }).last();
    const tap = async (name) => {
      await (['Sửa nhãn', 'Tiếp', 'Xác nhận nhãn'].includes(name) ? btn(name) : btn(name, card)).click();
      await page.waitForTimeout(400);
    };
    const polygons = (parent) => parent.locator('svg polygon, svg path[fill-rule="evenodd"]');
    const icon = (parent) => parent.locator('svg path').first().getAttribute('d');
    const read = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2')).images.find((i) => i.id === 'IMG9103'));
    await go('/doctor');
    await tid('mo-huong-dan').last().click();
    const help = tid('noi-dung-huong-dan');
    const device = help.getByText('Máy plasma', { exact: true }).locator('..');
    await device.scrollIntoViewIfNeeded();
    const plasma = await icon(device);
    assert.ok(plasma);
    await shot('huong-dan');
    await device.click();
    assert.equal(await icon(help.getByText('Tìm và kiểm tra máy', { exact: true }).locator('..')), plasma);
    console.log('PASS biểu tượng hướng dẫn máy');
    for (const [width, height] of [
      [320, 568],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await go('/doctor/devices');
      const row = page.locator('[data-testid^="may-"]').first();
      assert.equal(await icon(row), plasma);
      await shot('thiet-bi-' + width);
      await row.click();
      assert.equal(await icon(tid('quan-ly-may')), plasma);
      await go('/images/IMG9103');
      await card.waitFor();
      const preview = tid('anh-xem-truoc');
      await polygons(preview).first().waitFor();
      assert.equal(await polygons(preview).count(), 3);
      await tid('bat-tat-lop-nhan').click();
      assert.equal(await polygons(preview).count(), 0);
      await tid('bat-tat-lop-nhan').click();
      await preview.click();
      await polygons(tid('xem-anh-lon')).first().waitFor();
      assert.equal(await polygons(tid('xem-anh-lon')).count(), 3);
      await btn('Đóng ảnh').click();
      await tid('xem-anh-lon').waitFor({ state: 'hidden' });
      await shot('anh-' + width);
      await card.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await shot('nhan-' + width);
    }
    assert.match(await tid('chu-thich-vung-mo').innerText(), /2 vùng mô.*Chưa xác\s+nhận/);
    await card.getByText('Tính chất vết thương', { exact: true }).click();
    await card.getByText('Ghi chú kiểm thử', { exact: true }).waitFor();
    console.log('PASS xem ảnh gốc, đường viền và hai vùng mô, phóng to, xem ghi chú');
    const before = await read();
    await tap('Sửa nhãn');
    await shot('loai-anh');
    await card.getByRole('radio', { name: 'Ảnh ban đầu' }).click();
    await tap('Đóng phần gán nhãn');
    await btn('Bỏ thay đổi').click();
    await btn('Sửa nhãn').waitFor();
    assert.deepEqual(await read(), before);
    await tap('Sửa nhãn');
    await tap('Tiếp');
    await tap('Tiếp');
    const note = card.getByLabel('Ghi chú chung', { exact: false }).last();
    await note.fill('Kiểm thử lưu nháp');
    await page.setViewportSize({ width: 390, height: 480 });
    await note.scrollIntoViewIfNeeded();
    await shot('ghi-chu');
    await page.setViewportSize({ width: 390, height: 844 });
    await tap('Lưu nháp');
    await page.waitForFunction(() =>
      JSON.parse(localStorage.getItem('plasmapro.demo.v2')).images.some(
        (i) => i.id === 'IMG9103' && i.label.note === 'Kiểm thử lưu nháp' && !i.label.confirmedAt,
      ),
    );
    await go('/images/IMG9103?nhan=1');
    await card.getByText('Kiểm thử lưu nháp', { exact: true }).waitFor();
    await tap('Xác nhận nhãn');
    await btn('Xác nhận nhãn').click();
    await btn('Sửa nhãn').waitFor();
    const after = await read();
    assert.ok(after.label.confirmedAt);
    assert.equal(after.label.note, 'Kiểm thử lưu nháp');
    assert.deepEqual(after.tissue, before.tissue);
    assert.equal(after.uri, before.uri);
    console.log('PASS hủy sửa, lưu nháp, mở lại và xác nhận nhãn, giữ nguyên ảnh và vùng mô');
    await go('/images/IMG9104?nhan=1');
    await card.getByRole('radio', { name: 'Ảnh ban đầu' }).waitFor();
    assert.ok(await btn('Tiếp').isDisabled());
    await card.getByRole('radio', { name: 'Ảnh ban đầu' }).click();
    assert.ok(await btn('Tiếp').isEnabled());
    console.log('PASS chỉ chuyển bước khi đã chọn loại ảnh');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
