// node scripts/kiem-thu/kiem-thu-ty-le-anh.cjs <web> [thư mục ảnh chụp màn hình]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://localhost:8090';
const out = process.argv[3];

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
    page.setDefaultTimeout(6000);
    const id = (name) => page.getByTestId(name).last();
    const btn = (name) => page.getByRole('button', { name, exact: true }).last();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await require('../chung/chon-vai-tro.cjs')(page, 'bacsi');
    const fixture = require('../chung/du-lieu-danh-gia-6-buoc.cjs')();
    for (const [a, b] of [
      [3, 4],
      [4, 3],
      [1, 1],
      [16, 9],
      [9, 16],
    ]) {
      const ratio = a / b;
      const label = a + 'x' + b;
      const shot = async (suffix) => {
        if (out) await page.screenshot({ path: out + '/PR105-' + label + suffix + '.png' });
      };
      await page.evaluate(
        ([src, ratio]) => {
          const key = 'plasmapro.demo.v2';
          const d = new Function('d', src)(JSON.parse(localStorage.getItem(key)));
          const canvas = document.createElement('canvas');
          const width = (canvas.width = Math.round(960 * Math.max(1, ratio)));
          const height = (canvas.height = Math.round(960 * Math.max(1, 1 / ratio)));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#cdab94';
          ctx.fillRect(0, 0, width, height);
          ctx.fillStyle = '#973939';
          ctx.beginPath();
          ctx.ellipse(width * 0.43, height * 0.53, 205, 134, -0.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.translate(width * 0.8, height * 0.32);
          ctx.rotate(0.18);
          ctx.fillStyle = '#181818';
          ctx.fillRect(-89, -89, 178, 178);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-87, -87, 174, 174);
          const uri = canvas.toDataURL('image/jpeg', 0.95);
          d.labelDrafts = [];
          d.images = d.images.map((i) =>
            i.id === 'IMG9303'
              ? { ...i, uri, demoAsset: undefined, stamp: undefined, frameFit: undefined, capture: { width, height } }
              : i,
          );
          localStorage.setItem(key, JSON.stringify(d));
          localStorage.setItem('plasmapro.capture.guidance.v1', 'off');
        },
        [fixture, ratio],
      );
      await page.goto(base + '/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so');
      const check = async (frame, content) => {
        await id(content).waitFor();
        await page.waitForTimeout(250);
        const r = await id(frame).boundingBox();
        const image = await id(content).boundingBox();
        assert(
          r.width > 100 && r.height > 90 && Math.abs(r.width - r.height * ratio) < 2,
          JSON.stringify({ frame, ratio, r }),
        );
        for (const k of ['width', 'height', 'x', 'y'])
          assert(Math.abs(image[k] - r[k]) < 1.5, JSON.stringify({ content, image, r }));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      };
      await check('anh-vua-chup', 'xem-anh-chup');
      await id('khung-within').click();
      await id('tem-tu-dong').waitFor();
      for (const [width, height] of [
        [320, 568],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        await check('vung-anh-chung', 'khung-hieu-chuan');
        await shot(width === 320 ? '-320' : '');
      }
      await btn('Chỉnh tem').click();
      await check('vung-anh-chung', 'khung-hieu-chuan');
      const original = await id('khung-hieu-chuan').boundingBox();
      await id('phong-to-tem').click();
      await page.waitForTimeout(350);
      const zoom = await id('khung-hieu-chuan').boundingBox();
      assert(Math.abs(zoom.width - 2 * original.width) < 2 && Math.abs(zoom.height - 2 * original.height) < 2);
      await btn('Hủy').click();
      await id('tem-tu-dong').waitFor();
      await page.waitForTimeout(450);
      await btn('Dùng ảnh này').click();
      await check('vung-anh-chung', 'anh-huong-dau');
      console.log('PASS', label);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
