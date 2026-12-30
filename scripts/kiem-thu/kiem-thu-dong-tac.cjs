// CHROMIUM_PATH=... node scripts/kiem-thu/kiem-thu-dong-tac.cjs http://localhost:8090
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://localhost:8090';
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(6000);
    const id = (key) => page.getByTestId(key).last();
    const btn = (name) => page.getByRole('button', { name, exact: true }).last();
    const open = () => page.locator('[data-testid="mo-huong-dan"]:visible').last().click();
    await page.goto(base);
    await require('../chung/chon-vai-tro.cjs')(page, 'bacsi');
    await open();
    await btn('Chụp ảnh và gán nhãn').click();
    await btn('Kiểm tra đường viền').click();
    const panel = id('huong-dan-dong-tac');
    const frame = () =>
      panel
        .locator('svg')
        .first()
        .evaluate((el) => el.outerHTML);
    await id('minh-hoa-free').waitFor();
    await btn('Xem lại').click();
    const before = await frame();
    await page.waitForTimeout(600);
    assert.notEqual(await frame(), before);
    for (const kind of ['pinch', 'zoom']) {
      await btn('Tiếp').click();
      await id('minh-hoa-' + kind).waitFor();
    }
    await btn('Trước').click();
    await id('minh-hoa-pinch').waitFor();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await btn('Xem lại').waitFor({ state: 'hidden' });
    const still = await frame();
    await page.waitForTimeout(400);
    assert.equal(await frame(), still);
    for (const width of [320, 360, 390, 414, 430]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      assert(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    }
    await btn('Đóng hướng dẫn').click();
    await page.goto(base + '/notifications');
    await open();
    await page.getByText('Trang chủ và Việc cần làm', { exact: true }).waitFor();
    await btn('Đã hiểu').click();
    console.log('PASS hướng dẫn, xem lại, giảm chuyển động, thông báo');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate((src) => {
      const key = 'plasmapro.demo.v2';
      const d = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify(new Function('d', src)(d) ?? d));
    }, require('../chung/du-lieu-ho-so-vet.cjs')('2026-12-10'));
    await page.goto(base + '/guided-capture?woundId=w-3&anh=IMG9105&tu=ho-so');
    const close = () => id('dong-huong-dan-thao-tac').click();
    const menu = async () => {
      await id('menu-gan-nhan').click();
      await btn('Hướng dẫn').click();
    };
    const ready = () => id('hop-minh-hoa').waitFor();
    const shot = async (name) => {
      if (process.argv[3]) await page.screenshot({ path: process.argv[3] + '/' + name + '.png' });
    };
    await ready();
    await shot('fit');
    await close();
    await id('khung-within').click();
    await page.waitForTimeout(500);
    await shot('missing');
    await btn('Chỉnh tem').click();
    await ready();
    await id('minh-hoa-stamp').waitFor();
    await shot('stamp');
    const area = id('khung-hieu-chuan');
    const box = await area.boundingBox();
    await page.touchscreen.tap(box.x + 38, box.y + 38);
    assert.equal(await id('dem-goc-tem').innerText(), '0/4');
    await btn('Xem lại').click();
    await close();
    await area.tap({ position: { x: 38, y: 38 } });
    assert.equal(await id('dem-goc-tem').innerText(), '1/4');
    await menu();
    await id('xem-lai-thao-tac').click();
    await ready();
    await close();
    assert.equal(await id('dem-goc-tem').innerText(), '1/4');
    await area.tap({ position: { x: 130, y: 38 } });
    await area.tap({ position: { x: 130, y: 130 } });
    await area.tap({ position: { x: 38, y: 130 } });
    await id('minh-hoa-corner').waitFor();
    await close();
    assert.equal(await id('dem-goc-tem').innerText(), '4/4');
    await id('hoan-tac-tem').click();
    await page.waitForTimeout(350);
    assert.equal(await id('lop-huong-dan').count(), 0);
    await id('lam-lai-tem').click();
    await menu();
    const toggle = page.getByRole('switch', { name: 'Hướng dẫn thao tác' }).last();
    await toggle.click();
    await page.waitForFunction(() => localStorage.getItem('plasmapro.capture.guidance.v1') === 'off');
    await id('ngoai-bang').click({ position: { x: 20, y: 500 } });
    await id('bang-tuy-chon').waitFor({ state: 'hidden' });
    await btn('Xác nhận tem').click();
    await id('anh-huong-dau').waitFor();
    await page.waitForTimeout(500);
    assert.equal(await id('lop-huong-dan').count(), 0);
    await btn('Bước trước').click();
    await id('khung-within').waitFor();
    await id('vung-tem').waitFor();
    await menu();
    await id('xem-lai-thao-tac').click();
    await ready();
    await close();
    await page.goto(base + '/guided-capture?woundId=w-3&anh=IMG9105&tu=ho-so');
    await id('tiep-tuc-nhap').or(id('khung-within')).first().waitFor();
    if (await id('tiep-tuc-nhap').isVisible()) await btn('Tiếp tục').click();
    await id('khung-within').waitFor();
    await menu();
    assert.equal(await toggle.getAttribute('aria-checked'), 'false');
    await id('huong-dan-tu-dau').click();
    await id('minh-hoa-capture').waitFor();
    await btn('Tiếp').click();
    await id('minh-hoa-fit').waitFor();
    await btn('Trước').click();
    await id('minh-hoa-capture').waitFor();
    await close();
    await id('vung-tem').waitFor();
    await menu();
    await toggle.click();
    await page.waitForFunction(() => localStorage.getItem('plasmapro.capture.guidance.v1') === 'on');
    await id('ngoai-bang').click({ position: { x: 20, y: 500 } });
    await id('bang-tuy-chon').waitFor({ state: 'hidden' });
    await btn('Chỉnh tem').click();
    await ready();
    await close();
    await btn('Hủy').click();
    await page.waitForTimeout(700);
    assert.equal(await id('lop-huong-dan').count(), 0);
    console.log('PASS lớp phủ chặn chạm, phát lại, chỉnh tem, lưu lựa chọn và bật lại');
    assert.deepEqual(errors, []);
  } catch (err) {
    const p = browser.contexts()[0].pages()[0];
    console.error(await p.locator('body').innerText());
    throw err;
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
