// Tạo ảnh hình học bằng python3 scripts/cong-cu/tao-anh-kiem-thu-tem.py <web>/kt-anh trước khi chạy.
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
    const shot = async (name) => {
      if (process.argv[3]) await page.screenshot({ path: process.argv[3] + '/' + name + '.png' });
    };
    await page.goto(base);
    await require('../chung/chon-vai-tro.cjs')(page, 'bacsi');
    await page.evaluate(
      ([src, uri]) => {
        const key = 'plasmapro.demo.v2';
        const d = new Function('d', src)(JSON.parse(localStorage.getItem(key)));
        d.images = d.images.map((i) =>
          i.id === 'IMG9303' ? { ...i, uri, demoAsset: undefined, capture: { width: 1600, height: 900 } } : i,
        );
        localStorage.setItem(key, JSON.stringify(d));
        localStorage.setItem('plasmapro.capture.guidance.v1', 'off');
      },
      [require('../chung/du-lieu-danh-gia-6-buoc.cjs')(), base + '/kt-anh/tem-ngang.png'],
    );
    await page.goto(base + '/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so');
    await id('tem-tu-dong').waitFor();
    await id('vung-tem').waitFor();
    assert.equal(await id('ten-buoc').innerText(), 'Kiểm tra ảnh');
    assert.equal(await btn('Xác nhận tem').count(), 0);
    for (const [width, height] of [
      [320, 568],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      await shot('confirm-' + width);
      assert.equal(await id('lop-huong-dan').count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    }
    assert.equal(await id('phan-loai-khung').count(), 0, 'Không hỏi lại phạm vi ảnh');
    await id('menu-gan-nhan').click();
    await page.getByText('Ảnh chỉ thấy một phần vết', { exact: true }).last().click();
    await id('nhanh-vuot-khung').waitFor();
    await id('bang-tuy-chon').waitFor({ state: 'hidden' });
    assert.equal(await id('vung-tem').count(), 0);
    await id('menu-gan-nhan').click();
    await page.getByText('Ảnh thấy trọn vết', { exact: true }).last().click();
    await id('tem-tu-dong').waitFor();
    await btn('Dùng ảnh này').click();
    await id('anh-huong-dau').waitFor();
    await page.waitForFunction(() =>
      JSON.parse(localStorage.getItem('plasmapro.demo.v2')).labelDrafts?.some(
        (d) => d.imageId === 'IMG9303' && JSON.parse(d.state).stampDecision === 'stamp',
      ),
    );
    const state = await page.evaluate(() =>
      JSON.parse(
        JSON.parse(localStorage.getItem('plasmapro.demo.v2')).labelDrafts.find((d) => d.imageId === 'IMG9303').state,
      ),
    );
    assert(state.stampDetector && state.stampCorners.length === 4);
    await page.waitForTimeout(450);
    await btn('Bước trước').click();
    await id('vung-tem').waitFor();
    await page.waitForTimeout(450);
    assert.equal(await btn('Chỉnh tem').count(), 0, 'Không còn chỉnh tem thủ công');
    await btn('Bỏ qua hiệu chuẩn').click();
    await page.waitForTimeout(450);
    await btn('Không có tem').click();
    await id('anh-huong-dau').waitFor();
    await page.waitForFunction(() =>
      JSON.parse(localStorage.getItem('plasmapro.demo.v2')).labelDrafts.some(
        (d) =>
          d.imageId === 'IMG9303' &&
          JSON.parse(d.state).stampDecision === 'none' &&
          !JSON.parse(d.state).stampCorners.length,
      ),
    );
    assert.deepEqual(errors, []);
    console.log('PASS nhận diện, đổi phạm vi, xác nhận một lần, không còn chỉnh tay, bỏ qua tem');
  } catch (e) {
    console.error(await browser.contexts()[0].pages()[0].locator('body').innerText());
    throw e;
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
