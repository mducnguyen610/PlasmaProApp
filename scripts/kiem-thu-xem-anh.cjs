// node scripts/kiem-thu-xem-anh.cjs <URL web tĩnh> [thư mục ảnh]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [base, out] = process.argv.slice(2);
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base);
    await require('./chon-vai-tro.cjs')(page, 'bacsi');
    await page.getByTestId('menu-trang-chu').waitFor();
    await page.evaluate(src => {
      const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
      new Function('d', src)(d);
      for (const [id, width, height] of [['IMG9105', 300, 600], ['IMG9104', 600, 300]]) {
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
        const im = d.images.find(i => i.id === id);
        im.uri = canvas.toDataURL();
        im.label.outline = [[0.1, 0.1], [0.9, 0.1], [0.5, 0.9]];
      }
      localStorage.setItem(key, JSON.stringify(d));
    }, require('./du-lieu-ho-so-vet.cjs')('2026-12-10'));
    for (const [width, height] of [[320,568], [390,844]]) {
      await page.setViewportSize({ width, height });
      for (const id of ['IMG9105','IMG9104','IMG9103']) {
        await page.goto(base + '/images/' + id);
        const photo = page.getByTestId('xem-anh-chi-tiet');
        await photo.waitFor();
        await page.waitForTimeout(400);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (out) await page.screenshot({ path: out + '/' + id + '-' + width + '.png' });
        await photo.click();
        const full = page.getByTestId('xem-anh-lon');
        await full.waitFor();
        const canvas = full.getByTestId('khung-anh-goc');
        const original = await canvas.boundingBox();
        assert(original.width >= width - 2 && original.height > height * 0.65);
        for (const factor of [2,4,1]) {
          await full.getByRole('button', { name: 'Phóng ' + factor + ' lần' }).click();
          await page.waitForFunction(([w, f]) => Math.abs(document.querySelector('[data-testid="xem-anh-lon"] [data-testid="khung-anh-goc"]').getBoundingClientRect().width - w*f) < 1, [original.width, factor]);
        }
        if (out) await page.screenshot({ path: out + '/lon-' + id + '-' + width + '.png' });
        await full.getByRole('button', { name: 'Đóng ảnh' }).click();
        await full.waitFor({ state: 'hidden' });
        if (id === 'IMG9103') {
          const buttons = await page.getByTestId('anh-cung-vet').getByRole('button').all();
          assert.equal(buttons.length, 2);
          assert.equal((await buttons[0].boundingBox()).y, (await buttons[1].boundingBox()).y);
        }
        console.log('PASS', width, id);
      }
    }
    for (const id of ['IMG9105', 'IMG9104']) {
      await page.goto(base + '/wound-history/w-3/anh/' + id + '?full=1&overlay=1');
      const full = page.getByTestId('anh-toan-man-hinh');
      const layer = full.locator('svg').first();
      await layer.waitFor();
      await page.waitForFunction(portrait => {
        const box = document.querySelector('[data-testid="anh-toan-man-hinh"] svg')?.getBoundingClientRect();
        return box && Math.abs(box.width / box.height - (portrait ? 0.5 : 2)) < 0.02;
      }, id === 'IMG9105');
      const size = await layer.boundingBox();
      if (out) await page.screenshot({ path: out + '/nhan-' + id + '.png' });
      await page.getByRole('button', { name: 'Phóng 2 lần' }).click();
      await page.waitForFunction(w => Math.abs(document.querySelector('[data-testid="anh-toan-man-hinh"] svg').getBoundingClientRect().width - 2*w) < 1, size.width);
      console.log('PASS lớp nhãn', id);
    }
    const admin = await browser.newPage({ viewport: { width: 320, height: 568 } });
    admin.setDefaultTimeout(8000);
    admin.on('pageerror', e => errors.push(e.message));
    await admin.goto(base);
    await require('./chon-vai-tro.cjs')(admin, 'quantri');
    await admin.evaluate(() => {
      const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
      const im = d.images[0];
      const patient = d.patients.find(p => p.id === im.patientId);
      patient.researchConsent = true;
      patient.researchCode = 'RS-TEST';
      const canvas = document.createElement('canvas');
      canvas.width = 100;
      canvas.height = 200;
      const researchUri = canvas.toDataURL();
      canvas.width = 400;
      Object.assign(im, { demoAsset: undefined, source: 'doctor', uri: canvas.toDataURL(), researchUri,
        status: 'labeled', label: { quality: 'pass', confirmedAt: new Date().toISOString(), confirmedBy: 'u-bs1', imageType: 'baseline' } });
      localStorage.setItem(key, JSON.stringify(d));
    });
    await admin.goto(base + '/admin/dataset');
    await admin.getByTestId('anh-nghien-cuu').first().click();
    const modal = admin.getByTestId('xem-anh-lon');
    await modal.waitFor();
    await admin.waitForFunction(() => document.querySelector('[data-testid="xem-anh-lon"] img')?.naturalWidth === 100);
    assert(!(await modal.innerText()).includes('BN00'));
    await modal.getByRole('button', { name: 'Đóng ảnh' }).click();
    await admin.evaluate(() => {
      const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
      d.accounts.find(a => a.role === 'admin').researchAccess = false;
      localStorage.setItem(key, JSON.stringify(d));
    });
    await admin.reload();
    await admin.getByText('Tài khoản chưa có quyền xuất').waitFor();
    assert.equal(await admin.getByTestId('anh-nghien-cuu').count(), 0);
    console.log('PASS ảnh nghiên cứu và quyền truy cập');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
