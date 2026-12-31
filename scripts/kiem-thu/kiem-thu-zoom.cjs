// node scripts/kiem-thu/kiem-thu-zoom.cjs <URL web tĩnh>
// Một bộ thao tác zoom: chụm hai ngón bám điểm dưới tay, một ngón kéo khi đã phóng, nút 1×, 2×, 4×.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [base] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await require('../chung/chon-vai-tro.cjs')(page, 'bacsi');
    await page.getByTestId('menu-trang-chu').waitFor();
    await page.evaluate((src) => {
      const key = 'plasmapro.demo.v2',
        d = JSON.parse(localStorage.getItem(key));
      new Function('d', src)(d);
      localStorage.setItem(key, JSON.stringify(d));
    }, require('../chung/du-lieu-ho-so-vet.cjs')('2026-12-10'));
    const cdp = await page.context().newCDPSession(page);
    const send = (type, ...points) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const near = (a, b, d, note) => assert(Math.abs(a - b) <= d, `${note}: ${a} khác ${b}`);
    /** Tách hai ngón quanh (x, y) và trượt cả hai đi (dx, dy). */
    const pinch = async (x, y, from, to, dx = 0, dy = 0) => {
      await send('touchStart', [x - from, y]);
      await send('touchStart', [x - from, y], [x + from, y]);
      for (let i = 1; i <= 8; i++) {
        const r = from + ((to - from) * i) / 8,
          cx = x + (dx * i) / 8,
          cy = y + (dy * i) / 8;
        await send('touchMove', [cx - r, cy], [cx + r, cy]);
        await page.waitForTimeout(20);
      }
      await send('touchEnd');
      await page.waitForTimeout(150);
    };
    const drag = async (x, y, dx, dy) => {
      await send('touchStart', [x, y]);
      for (let i = 1; i <= 8; i++) {
        await send('touchMove', [x + (dx * i) / 8, y + (dy * i) / 8]);
        await page.waitForTimeout(20);
      }
      await send('touchEnd');
      await page.waitForTimeout(150);
    };
    const check = async (name, frame, content) => {
      const b = await frame.boundingBox(),
        a = await content.boundingBox();
      const x = b.x + b.width * 0.6,
        y = b.y + b.height * 0.45;
      const fx = (x - a.x) / a.width,
        fy = (y - a.y) / a.height;
      await pinch(x, y, 30, 75);
      let c = await content.boundingBox();
      near(c.width / a.width, 2.5, 0.12, name + ' mức phóng');
      near(c.x + fx * c.width, x, 4, name + ' điểm dưới tay (ngang)');
      near(c.y + fy * c.height, y, 4, name + ' điểm dưới tay (dọc)');
      await pinch(x, y, 40, 40, -30, 20);
      const m = await content.boundingBox();
      near(m.x - c.x, -30, 4, name + ' kéo hai ngón (ngang)');
      near(m.y - c.y, 20, 4, name + ' kéo hai ngón (dọc)');
      return m;
    };
    const button = (name) => page.getByRole('button', { name, exact: true });

    // Xem ảnh toàn màn hình
    await page.goto(base + '/images/IMG9105');
    await page.getByTestId('anh-xem-truoc').tap();
    const full = page.getByTestId('anh-toan-man-hinh');
    await full.waitFor();
    await page.waitForTimeout(500);
    const photo = full.locator('img').first();
    let m = await check('Xem ảnh', full, photo);
    const f = await full.boundingBox();
    await drag(f.x + f.width / 2, f.y + f.height / 2, 40, -20);
    let n = await photo.boundingBox();
    near(n.x - m.x, 40, 4, 'Xem ảnh kéo một ngón');
    assert(await page.getByTestId('thanh-xem-anh').isVisible(), 'Chụm hoặc kéo không được ẩn nút');
    await button('Phóng 4×').tap();
    await button('Thu về 1×').tap();
    await button('Phóng 2×').waitFor();
    console.log('PASS xem ảnh toàn màn hình');

    // Chỉnh tem: chụm, kéo ảnh bằng một ngón, chạm vẫn đặt góc đúng chỗ dù đang phóng
    await page.evaluate((src) => {
      const key = 'plasmapro.demo.v2',
        d = new Function('d', src)(JSON.parse(localStorage.getItem(key)));
      const canvas = document.createElement('canvas');
      const width = (canvas.width = 960),
        height = (canvas.height = 1280);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#cdab94';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#973939';
      ctx.fillRect(250, 550, 400, 260);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(500, 200, 174, 174);
      const uri = canvas.toDataURL('image/jpeg', 0.95);
      d.labelDrafts = [];
      d.images = d.images.map((im) =>
        im.id === 'IMG9303'
          ? { ...im, uri, demoAsset: undefined, stamp: undefined, frameFit: undefined, capture: { width, height } }
          : im,
      );
      localStorage.setItem(key, JSON.stringify(d));
      localStorage.setItem('plasmapro.capture.guidance.v1', 'off');
    }, require('../chung/du-lieu-danh-gia-6-buoc.cjs')());
    const id = (name) => page.getByTestId(name).last();
    await page.goto(base + '/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so');
    await id('khung-within').click();
    await id('tem-tu-dong').waitFor();
    await button('Chỉnh tem').last().click();
    await id('khung-hieu-chuan').waitFor();
    await page.waitForTimeout(500);
    const frame = id('vung-anh-chung'),
      stamp = id('khung-hieu-chuan');
    if (
      await id('dem-goc-tem')
        .innerText()
        .then((t) => !t.startsWith('0'))
    )
      await id('dat-lai-tem').click();
    m = await check('Chỉnh tem', frame, stamp);
    const g = await frame.boundingBox();
    await drag(g.x + g.width / 2, g.y + g.height / 2, -40, -30);
    n = await stamp.boundingBox();
    // Trừ quãng nhích đầu (Chromium giữ lại khoảng 15 px) dùng để phân biệt chạm với kéo.
    near(n.x - m.x, -40, 16, 'Chỉnh tem kéo một ngón');
    assert.match(await id('dem-goc-tem').innerText(), /^0/, 'Chụm và kéo không được đặt góc');
    const px = g.x + g.width * 0.4,
      py = g.y + g.height * 0.4;
    await page.touchscreen.tap(px, py);
    const corner = await id('goc-tem-1').boundingBox();
    near(corner.x + corner.width / 2, px, 2, 'Góc đặt đúng chỗ chạm (ngang)');
    near(corner.y + corner.height / 2, py, 2, 'Góc đặt đúng chỗ chạm (dọc)');
    // Hai ngón đặt ngay trên góc vừa chấm vẫn phóng được ảnh, góc không bị kéo đi.
    const before = await stamp.boundingBox();
    await send('touchStart', [px, py]);
    await send('touchStart', [px, py], [px + 60, py]);
    for (let k = 1; k <= 6; k++) {
      await send('touchMove', [px, py], [px + 60 + k * 5, py]);
      await page.waitForTimeout(20);
    }
    await send('touchEnd');
    await page.waitForTimeout(200);
    const after = await stamp.boundingBox(),
      moved = await id('goc-tem-1').boundingBox();
    assert(after.width > before.width * 1.3, 'Chụm trên góc tem phải phóng ảnh');
    near(
      (moved.x + moved.width / 2 - after.x) / after.width,
      (px - before.x) / before.width,
      0.01,
      'Góc tem giữ đúng điểm ảnh',
    );
    console.log('PASS chỉnh tem');

    // Lệnh quay lại của hệ thống ở buồng chụp chưa có ảnh: hỏi trước, chọn ở lại thì không rời màn
    await page.goto(base + '/wounds/w-3');
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: /Chụp/ }).last().click();
    await page.waitForURL('**/guided-capture**');
    await page.waitForTimeout(800);
    await page.goBack().catch(() => undefined);
    await page.getByText('Thoát buồng chụp?').waitFor();
    await page.getByRole('button', { name: 'Ở lại' }).click();
    await page.waitForTimeout(300);
    assert.match(page.url(), /guided-capture/, 'Chọn ở lại thì vẫn ở buồng chụp');
    await page.goBack().catch(() => undefined);
    await page.getByRole('button', { name: 'Thoát', exact: true }).click();
    await page.waitForURL((u) => !u.href.includes('guided-capture'));
    console.log('PASS hỏi trước khi rời buồng chụp');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
