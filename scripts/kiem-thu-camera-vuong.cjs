// node scripts/kiem-thu-camera-vuong.cjs <thư mục web tĩnh>
const assert = require('node:assert/strict');
const { pw, serve, open } = require('./lib-ba-vai-tro.cjs');

async function run() {
  const srv = await serve(require('node:path').resolve(process.argv[2]));
  const browser = await pw.chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  try {
    for (const role of ['doctor', 'patient']) {
      const doctor = role === 'doctor';
      const { ctx, page, go, ids } = await open(browser, srv.base, role, {
        seed: doctor ? require('./du-lieu-danh-gia-6-buoc.cjs')() : undefined,
      });
      page.setDefaultTimeout(8000);
      await page.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
      await go(doctor ? '/guided-capture?woundId=w-4&tu=ho-so' : '/patient-photo?sessionId=' + ids.session);
      const button = page.getByRole('button', { name: 'Chụp ảnh', exact: true }).last();
      if (doctor) await require('./mo-buong-chup.cjs')(page);
      else await button.click();
      await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0);
      const video = page.locator('video').last();
      const side = await video.evaluate(v => Math.min(v.videoWidth, v.videoHeight));
      for (const [width, height] of [[320, 568], [390, 844]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(500);
        const box = await video.boundingBox();
        assert.ok(box.width > 0 && box.width === box.height && box.width <= width);
        if (doctor) {
          const guide = await page.getByTestId('khung-ngam').locator(':scope > div').last().boundingBox();
          assert.ok(Math.abs(guide.width - guide.height) < 1);
        }
      }
      const hasPhoto = n => [...document.images].some(i => i.naturalWidth === n && i.naturalHeight === n && i.checkVisibility());
      assert.equal(await page.evaluate(hasPhoto, side), false);
      await button.click();
      await page.waitForFunction(hasPhoto, side);
      assert.deepEqual(page.errors, []);
      console.log(role, side, '×', side, 'đạt');
      await ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
}
run().catch(e => { console.error(e); process.exit(1); });
