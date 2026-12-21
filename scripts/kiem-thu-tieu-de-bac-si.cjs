// node scripts/kiem-thu-tieu-de-bac-si.cjs <URL web tĩnh> [thư mục ảnh]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://localhost:8090';
const out = process.argv[3];
const tabs = [
  ['Trang chủ', 'menu-trang-chu', 'Hướng dẫn sử dụng'],
  ['Bệnh nhân', 'menu-ho-so-bn', 'Danh sách bệnh nhân'],
  ['Hình ảnh', 'menu-album', 'Album ảnh'],
  ['Đánh giá', 'menu-danh-gia', 'Đánh giá vết thương'],
  ['Thiết bị', 'menu-thiet-bi', 'Tìm và kiểm tra thiết bị'],
];

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const visible = id => page.locator('[data-testid="' + id + '"]:visible').last();
    const button = name => page.getByRole('button', { name, exact: true }).last();
    await page.goto(base);
    await require('./chon-vai-tro.cjs')(page, 'bacsi');
    await visible('menu-trang-chu').waitFor();
    const homeBell = visible('chuong-thong-bao');
    const label = await homeBell.getAttribute('aria-label');
    assert.match(label, /^Thông báo, /);
    for (const [width, height] of [[320,568],[390,844]]) {
      await page.setViewportSize({ width, height });
      for (const [name, menu, heading] of tabs) {
        await page.getByRole('tab', { name: new RegExp('^' + name + '(,|$)') }).click();
        const actions = page.getByTestId('thao-tac-tab-bac-si').filter({ has: page.getByTestId(menu) });
        const bell = actions.getByTestId('chuong-thong-bao');
        await actions.waitFor();
        await page.waitForTimeout(350);
        const tabUrl = page.url();
        assert.equal(await actions.getByRole('button').count(), 3);
        assert.equal(await bell.getAttribute('aria-label'), label);
        assert.equal(await actions.getByTestId('cham-do').count(), label.includes('không có') ? 0 : 1);
        let edge = 0;
        for (const id of ['mo-huong-dan', 'chuong-thong-bao', menu]) {
          const box = await actions.getByTestId(id).boundingBox();
          assert(box.width >= 48 && box.height >= 48 && box.x >= edge && box.x + box.width <= width, id);
          edge = box.x + box.width;
        }
        if (out) await page.screenshot({ path: out + '/' + menu + '-' + width + '.png' });
        await actions.getByTestId('mo-huong-dan').click();
        await page.getByText(heading, { exact: true }).last().waitFor();
        await button('Đóng hướng dẫn').click();
        await actions.getByTestId(menu).click();
        await button('Đóng').click();
        await bell.click();
        await page.waitForURL('**/notifications');
        const back = button('Quay lại');
        await back.waitFor();
        assert((await back.boundingBox()).x < width / 2);
        if (name === 'Trang chủ') {
          await page.waitForTimeout(350);
          const group = page.locator('[data-testid^="nhom-"]:visible').filter({ has: page.getByRole('button') }).first();
          await group.waitFor();
          if (out) await page.screenshot({ path: out + '/thong-bao-' + width + '.png' });
        }
        await back.click();
        await page.waitForURL(tabUrl);
        await actions.waitFor();
        console.log('PASS', width, name);
      }
      await visible('menu-thiet-bi').click();
      await visible('loc-may-loi').click();
      await page.getByRole('button', { name: /Lọc thiết bị/ }).last().waitFor();
      assert.equal(await page.locator('[data-testid^="nhom-may-"]:visible:not([data-testid="nhom-may-fault"])').count(), 0);
      await visible('menu-thiet-bi').click();
      await visible('tat-ca-thiet-bi').click();
      await page.locator('[data-testid^="nhom-may-"]:visible:not([data-testid="nhom-may-fault"])').first().waitFor();
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
