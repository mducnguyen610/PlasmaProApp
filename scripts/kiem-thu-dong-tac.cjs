// CHROMIUM_PATH=... node scripts/kiem-thu-dong-tac.cjs http://localhost:8090
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://localhost:8090';
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(6000);
    const id = key => page.getByTestId(key).last();
    const btn = name => page.getByRole('button', { name, exact: true }).last();
    const open = () => page.locator('[data-testid="mo-huong-dan"]:visible').last().click();
    await page.goto(base);
    await require('./chon-vai-tro.cjs')(page, 'bacsi');
    await open();
    await btn('Chụp ảnh và gán nhãn').click();
    await btn('Đường viền').click();
    const panel = id('huong-dan-dong-tac');
    const frame = () => panel.locator('svg').first().evaluate(el => el.outerHTML);
    await id('minh-hoa-drag').waitFor();
    await btn('Xem lại').click();
    const before = await frame();
    await page.waitForTimeout(600);
    assert.notEqual(await frame(), before);
    for (const kind of ['points','free','vertex','add','remove','zoom','pan']) {
      await btn('Tiếp').click();
      await id('minh-hoa-' + kind).waitFor();
    }
    await btn('Trước').click();
    await id('minh-hoa-zoom').waitFor();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await btn('Xem lại').waitFor({ state: 'hidden' });
    const still = await frame();
    await page.waitForTimeout(400);
    assert.equal(await frame(), still);
    for (const width of [320,360,390,414,430]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    }
    await btn('Đóng hướng dẫn').click();
    await page.goto(base + '/notifications');
    await open();
    await page.getByText('Xử lý thông báo', { exact: true }).waitFor();
    await btn('Đã hiểu').click();
    console.log('PASS hướng dẫn, xem lại, giảm chuyển động, thông báo');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(src => {
      const key = 'plasmapro.demo.v2';
      const d = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify(new Function('d', src)(d) ?? d));
    }, require('./du-lieu-ho-so-vet.cjs')('2026-12-10'));
    await page.goto(base + '/guided-capture?woundId=w-3&anh=IMG9105&tu=ho-so');
    await id('khung-within').click();
    await btn('Dùng ảnh này').click();
    await page.waitForTimeout(450); // Chờ hết khóa nhấn liên tiếp của thanh thao tác.
    await btn('Chỉnh thủ công').click();
    await id('minh-hoa-stamp').waitFor();
    const area = id('khung-hieu-chuan');
    await area.tap({ position: { x: 38, y: 38 } });
    await id('minh-hoa-stamp').waitFor({ state: 'hidden' });
    assert.match(await id('dem-goc-tem').innerText(), /1/);
    await open();
    await id('minh-hoa-stamp').waitFor();
    await btn('Đã hiểu').click();
    assert.match(await id('dem-goc-tem').innerText(), /1/);
    assert.equal(await id('minh-hoa-stamp').count(), 0);
    await area.tap({ position: { x: 130, y: 38 } });
    await area.tap({ position: { x: 130, y: 130 } });
    await area.tap({ position: { x: 38, y: 130 } });
    await id('minh-hoa-corner').waitFor();
    assert.match(await id('dem-goc-tem').innerText(), /4\/4/);
    await id('hoan-tac-tem').click();
    await id('minh-hoa-corner').waitFor({ state: 'hidden' });
    assert.equal(await id('minh-hoa-stamp').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS chạm thật dừng minh họa, giữ góc tem khi xem lại');
  } finally { await browser.close(); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
