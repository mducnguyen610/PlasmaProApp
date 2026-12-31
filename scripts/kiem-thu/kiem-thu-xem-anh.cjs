// node scripts/kiem-thu/kiem-thu-xem-anh.cjs <URL web tĩnh> [thư mục ảnh]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [base, out] = process.argv.slice(2);
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ hasTouch: true });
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
      for (const [id, width, height] of [
        ['IMG9105', 300, 600],
        ['IMG9104', 600, 300],
      ]) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#537984';
        ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = '#ffcf68';
        ctx.lineWidth = 6;
        ctx.strokeRect(5, 5, width - 10, height - 10);
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, 100, 0, Math.PI * 2);
        ctx.stroke();
        const im = d.images.find((i) => i.id === id);
        im.uri = canvas.toDataURL();
        im.label.outline = [
          [0.1, 0.1],
          [0.9, 0.1],
          [0.5, 0.9],
        ];
      }
      localStorage.setItem(key, JSON.stringify(d));
    }, require('../chung/du-lieu-ho-so-vet.cjs')('2026-12-10'));
    const touch = await page.context().newCDPSession(page);
    async function swipe(element, dir) {
      const box = await element.boundingBox();
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      for (let i = -5; i <= 5; i++) {
        await touch.send('Input.dispatchTouchEvent', {
          type: i === -5 ? 'touchStart' : 'touchMove',
          touchPoints: [{ x: x + dir * i * 14, y }],
        });
        await page.waitForTimeout(22);
      }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(450);
    }
    for (const [width, height] of [
      [320, 568],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      const gallery = page.getByTestId('anh-xem-truoc');
      const modal = page.getByTestId('xem-anh-lon');
      const controls = page.getByTestId('thanh-xem-anh');
      const canvas = page.getByTestId('anh-toan-man-hinh');
      const at = (id) => page.waitForURL('**/images/' + id);
      const button = (name) => page.getByRole('button', { name, exact: true });
      await page.goto(base + '/images/IMG9105');
      await gallery.waitFor();
      await page.waitForTimeout(450);
      if (out) await page.screenshot({ path: out + '/album-' + width + '.png' });
      assert.equal(await page.getByTestId('album-mini-IMG9102').count(), 0);
      await gallery.tap();
      await controls.waitFor();
      await canvas.tap();
      await controls.waitFor({ state: 'hidden' });
      await canvas.tap();
      await controls.waitFor();
      await button('Phóng 2×').tap();
      await swipe(canvas, -1);
      await at('IMG9105');
      assert((await canvas.locator('img').first().boundingBox()).height > height);
      await button('Phóng 4×').tap();
      await button('Thu về 1×').tap();
      await swipe(canvas, -1);
      assert(await modal.isVisible());
      // Vuốt trong lớp toàn màn không đổi màn; đóng lại mới mở chi tiết của ảnh vừa xem.
      await at('IMG9105');
      await button('Đóng ảnh').tap();
      await at('IMG9101');
      await modal.waitFor({ state: 'hidden' });
      await swipe(gallery, 1);
      assert(!(await modal.isVisible()));
      await at('IMG9105');
      await page.getByTestId('album-mini-IMG9104').click();
      await page.getByTestId('anh-lon-IMG9104').waitFor();
      assert(await button('Ảnh sau').isDisabled());
      await at('IMG9104');
      console.log('PASS album, vuốt và ẩn điều khiển', width);
    }
    for (const [width, height] of [
      [320, 568],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      for (const id of ['IMG9105', 'IMG9104', 'IMG9103']) {
        await page.goto(base + '/images/' + id);
        const photo = page.getByTestId('anh-xem-truoc');
        await photo.waitFor();
        await page.waitForTimeout(400);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (out) await page.screenshot({ path: out + '/' + id + '-' + width + '.png' });
        await photo.click();
        const full = page.getByTestId('xem-anh-lon');
        await full.waitFor();
        const canvas = full.getByTestId('anh-toan-man-hinh').locator('img').first();
        const original = await canvas.boundingBox();
        assert(original.width >= width - 2 || original.height > height * 0.65);
        for (const factor of [2, 4, 1]) {
          await full.getByRole('button', { name: factor === 1 ? 'Thu về 1×' : 'Phóng ' + factor + '×' }).click();
          await page.waitForFunction(
            ([w, f]) =>
              Math.abs(
                document.querySelector('[data-testid="anh-toan-man-hinh"] img').getBoundingClientRect().width - w * f,
              ) < 1,
            [original.width, factor],
          );
        }
        if (out) await page.screenshot({ path: out + '/lon-' + id + '-' + width + '.png' });
        await full.getByRole('button', { name: 'Đóng ảnh' }).click();
        await full.waitFor({ state: 'hidden' });
        console.log('PASS', width, id);
      }
    }
    for (const id of ['IMG9105', 'IMG9104']) {
      await page.goto(base + '/images/' + id);
      await page.getByTestId('anh-xem-truoc').click();
      const full = page.getByTestId('anh-toan-man-hinh');
      const layer = full.locator('svg[viewBox="0 0 1 1"]').first();
      await layer.waitFor();
      await page.waitForFunction((portrait) => {
        const box = document
          .querySelector('[data-testid="anh-toan-man-hinh"] svg[viewBox="0 0 1 1"]')
          ?.getBoundingClientRect();
        return box && Math.abs(box.width / box.height - (portrait ? 0.5 : 2)) < 0.02;
      }, id === 'IMG9105');
      const size = await layer.boundingBox();
      if (out) await page.screenshot({ path: out + '/nhan-' + id + '.png' });
      await page.getByRole('button', { name: 'Phóng 2×' }).click();
      await page.waitForFunction(
        (w) =>
          Math.abs(
            document.querySelector('[data-testid="anh-toan-man-hinh"] svg[viewBox="0 0 1 1"]').getBoundingClientRect()
              .width -
              2 * w,
          ) < 1,
        size.width,
      );
      console.log('PASS lớp nhãn', id);
    }
    await page.goto(base + '/compare/w-3?truoc=IMG9105&sau=IMG9104');
    await page.getByTestId('khung-anh-truoc').click();
    const header = page.getByTestId('thanh-xem-anh');
    await header.waitFor();
    assert((await header.innerText()).includes('Trước'));
    await swipe(page.getByTestId('anh-toan-man-hinh'), -1);
    assert((await header.innerText()).includes('Sau'));
    await page.getByRole('button', { name: 'Đóng ảnh' }).click();
    await page.getByTestId('khung-anh-sau').waitFor();
    console.log('PASS cặp ảnh so sánh');

    await page.evaluate(() => {
      const key = 'plasmapro.demo.v2',
        d = JSON.parse(localStorage.getItem(key));
      const ids = ['IMG9105', 'IMG9104'];
      ids.forEach((id, i) =>
        Object.assign(
          d.images.find((x) => x.id === id),
          {
            captureSetId: 'SET-TEST',
            visitId: 'V-S',
            setRole: i ? 'supporting' : 'representative',
            setSeq: i + 1,
          },
        ),
      );
      d.captureSets = [
        {
          id: 'SET-TEST',
          patientId: 'p-3',
          woundId: 'w-3',
          visitId: 'V-S',
          imageIds: ids,
          representativeImageId: ids[0],
          status: 'active',
        },
      ];
      localStorage.setItem(key, JSON.stringify(d));
    });
    await page.goto(base + '/images/IMG9105');
    await page.getByTestId('anh-xem-truoc').tap();
    await header.waitFor();
    await swipe(page.getByTestId('anh-toan-man-hinh'), -1);
    assert.match(await header.innerText(), /Bổ\s+sung/);
    await page.getByRole('button', { name: 'Đóng ảnh' }).tap();
    assert.equal(await page.getByTestId('album-mini-IMG9101').count(), 0);
    await page.getByTestId('album-mini-IMG9105').tap();
    await page.getByTestId('anh-lon-IMG9105').waitFor();
    console.log('PASS bộ ảnh, vai trò và ảnh đại diện');

    const patient = await browser.newPage({ viewport: { width: 320, height: 568 } });
    patient.setDefaultTimeout(8000);
    patient.on('pageerror', (e) => errors.push(e.message));
    await patient.goto(base);
    await require('../chung/chon-vai-tro.cjs')(patient, 'benhnhan');
    await patient.evaluate(() => {
      const key = 'plasmapro.demo.v2',
        d = JSON.parse(localStorage.getItem(key));
      const baseImage = d.images[0];
      d.images = [0, 1, 2, 3, 4].map((i) => ({
        ...baseImage,
        id: 'PAT' + i,
        woundId: 'w-1',
        patientId: i === 4 ? 'p-2' : 'p-1',
        status: i === 3 ? 'excluded' : 'labeled',
        sharedWithPatientAt: i === 2 ? undefined : new Date().toISOString(),
      }));
      localStorage.setItem(key, JSON.stringify(d));
    });
    await patient.goto(base + '/images/PAT0');
    await patient.getByTestId('album-mini-PAT1').waitFor();
    assert.equal(await patient.locator('[data-testid^="album-mini-"]').count(), 2);
    assert.equal(await patient.getByTestId('screen-footer').count(), 0);
    await patient.getByTestId('anh-xem-truoc').click();
    await patient.getByTestId('thanh-xem-anh').waitFor();
    await patient.goto(base + '/images/PAT2');
    await patient.getByText('Không tìm thấy', { exact: true }).first().waitFor();
    assert.equal(await patient.getByTestId('anh-xem-truoc').count(), 0);
    console.log('PASS quyền xem của bệnh nhân');
    const admin = await browser.newPage({ viewport: { width: 320, height: 568 } });
    admin.setDefaultTimeout(8000);
    admin.on('pageerror', (e) => errors.push(e.message));
    await admin.goto(base);
    await require('../chung/chon-vai-tro.cjs')(admin, 'quantri');
    await admin.evaluate(() => {
      const key = 'plasmapro.demo.v2',
        d = JSON.parse(localStorage.getItem(key));
      const im = d.images[0];
      const patient = d.patients.find((p) => p.id === im.patientId);
      patient.researchConsent = true;
      patient.researchCode = 'RS-TEST';
      const canvas = document.createElement('canvas');
      canvas.width = 100;
      canvas.height = 200;
      const researchUri = canvas.toDataURL();
      canvas.width = 400;
      Object.assign(im, {
        demoAsset: undefined,
        source: 'doctor',
        uri: canvas.toDataURL(),
        researchUri,
        status: 'labeled',
        label: { quality: 'pass', confirmedAt: new Date().toISOString(), confirmedBy: 'u-bs1', imageType: 'baseline' },
      });
      localStorage.setItem(key, JSON.stringify(d));
    });
    await admin.goto(base + '/admin/dataset');
    // Màn Dữ liệu mở sẵn "Chỉnh màu" (bộ 5 ảnh có tem). Ảnh thử này chỉ có nhãn.
    await admin.getByText('Có nhãn', { exact: true }).click();
    await admin.getByTestId('anh-nghien-cuu').first().click();
    const modal = admin.getByTestId('xem-anh-lon');
    await modal.waitFor();
    await admin.waitForFunction(() => document.querySelector('[data-testid="xem-anh-lon"] img')?.naturalWidth === 100);
    assert(!(await modal.innerText()).includes('BN00'));
    await modal.getByRole('button', { name: 'Đóng ảnh' }).click();
    await admin.evaluate(() => {
      const key = 'plasmapro.demo.v2',
        d = JSON.parse(localStorage.getItem(key));
      d.accounts.find((a) => a.role === 'admin').researchAccess = false;
      localStorage.setItem(key, JSON.stringify(d));
    });
    await admin.reload();
    await admin.getByText('Tài khoản chưa có quyền xuất').waitFor();
    assert.equal(await admin.getByTestId('anh-nghien-cuu').count(), 0);
    console.log('PASS ảnh nghiên cứu và quyền truy cập');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
