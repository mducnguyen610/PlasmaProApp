// node scripts/kiem-thu/kiem-thu-camera-vuong.cjs <thư mục web tĩnh>
const assert = require('node:assert/strict');
const { pw, serve, open } = require('../chung/lib-ba-vai-tro.cjs');

async function run() {
  const srv = await serve(require('node:path').resolve(process.argv[2]));
  const browser = await pw.chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  try {
    for (const role of ['doctor', 'patient']) {
      const doctor = role === 'doctor';
      const { ctx, page, go, ids } = await open(browser, srv.base, role, {
        seed: doctor ? require('../chung/du-lieu-danh-gia-6-buoc.cjs')() : undefined,
      });
      page.setDefaultTimeout(8000);
      await page.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
      await go(doctor ? '/guided-capture?woundId=w-4&tu=ho-so' : '/patient-photo?sessionId=' + ids.session);
      const button = page.getByRole('button', { name: 'Chụp ảnh', exact: true }).last();
      if (doctor) await require('../chung/mo-buong-chup.cjs')(page);
      else await button.click();
      await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0);
      const video = page.locator('video').last();
      const size = await video.evaluate((v, r) => {
        const h = Math.min(v.videoHeight, v.videoWidth / r);
        return [Math.round(h * r), Math.round(h)];
      }, 0.75);
      for (const [width, height] of [
        [320, 568],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(500);
        const box = await video.boundingBox();
        assert.ok(box.width > 0 && box.width <= width);
        // Bác sĩ chụp toàn vết và bệnh nhân đều dùng khung 3:4.
        assert.ok(Math.abs(box.width / box.height - 0.75) < 0.01, JSON.stringify(box));
        if (doctor) {
          const guide = await page.getByTestId('khung-camera').locator(':scope > div').last().boundingBox();
          assert.ok(guide.width <= box.width + 1);
        }
      }
      const hasPhoto = ([w, h]) =>
        [...document.images].some(
          (i) => Math.abs(i.naturalWidth - w) <= 1 && Math.abs(i.naturalHeight - h) <= 1 && i.checkVisibility(),
        );
      assert.equal(await page.evaluate(hasPhoto, size), false);
      await button.click();
      await page.waitForFunction(hasPhoto, size);
      assert.deepEqual(page.errors, []);
      console.log(role, size.join('×'), 'đạt');
      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exit(1);
});
