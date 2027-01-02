// node scripts/kiem-thu/kiem-thu-camera-im-lang.cjs <thư mục web tĩnh>
// Camera không báo mở xong hoặc không trả ảnh, cũng không báo lỗi. Buồng chụp phải tự mở lại, hết cách thì báo và có nút mở lại.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { lapCamera } = require('../chung/lib-camera-gia.cjs');
const { serve } = require('../chung/lib-ba-vai-tro.cjs');

const doi = (page, trangThai) =>
  page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
    Object.defineProperty(document, 'hidden', { value: s === 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, trangThai);

/** Khung camera đang chạy không bao giờ trả ảnh chụp. Khung mở sau đó không bị ảnh hưởng. */
const treoAnh = (page) =>
  page.evaluate(() => {
    const video = document.querySelector('video');
    let nut = video[Object.keys(video).find((k) => k.startsWith('__reactFiber'))];
    let dem = 0;
    for (; nut; nut = nut.return)
      for (const o of [nut.stateNode, nut.ref?.current, nut.memoizedProps?.ref?.current])
        if (typeof o?.takePictureAsync === 'function' && !o.__treo) {
          o.__treo = true;
          o.takePictureAsync = () => new Promise(() => {});
          dem++;
        }
    return dem;
  });

async function moBuong(browser, base, soLanTreo) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await lapCamera(page, { camSau: true, nghieng: 0 });
  await page.addInitScript(() => {
    const goc = navigator.mediaDevices.getUserMedia;
    window.__goi = 0;
    navigator.mediaDevices.getUserMedia = (...a) => {
      const con = Number(sessionStorage.getItem('treo') ?? 0);
      window.__goi++;
      if (con < 1) return goc(...a);
      sessionStorage.setItem('treo', String(con - 1));
      return new Promise(() => {});
    };
  });
  const nut = (name) => page.getByRole('button', { name, exact: true }).last();
  await page.goto(base + '/');
  await page.waitForTimeout(1000);
  await require('../chung/chon-vai-tro.cjs')(page, 'bacsi');
  await page.evaluate(() => {
    localStorage.setItem('plasmapro.capture.layout.v1', JSON.stringify({ expert: true, hand: 'left' }));
    localStorage.setItem('plasmapro.capture.guidance.v1', 'off');
  });
  await page.goto(base + '/guided-capture?woundId=w-1');
  await nut('Vừa khung').click();
  await page.waitForTimeout(400);
  await require('../chung/hoc-chup.cjs')(page);
  await page.evaluate((n) => sessionStorage.setItem('treo', String(n)), soLanTreo);
  await page.reload();
  await nut('Vừa khung').click();
  const chup = page.getByTestId('nut-chup-bo').last();
  return {
    page,
    nut,
    chup,
    sanSang: () =>
      page.waitForFunction(() => {
        const n = document.querySelector('[data-testid="nut-chup-bo"]');
        return n && n.getAttribute('aria-disabled') !== 'true' && document.querySelector('video')?.readyState === 4;
      }),
    goi: () => page.evaluate(() => window.__goi),
    dong: () => context.close(),
  };
}

const CA = {
  'mở lần đầu bị treo thì tự mở lại': async (mo) => {
    const b = await mo(1);
    await b.sanSang();
    assert.equal(await b.goi(), 2);
    await b.dong();
  },
  'mở mãi không được thì báo và nút mở lại dùng được': async (mo) => {
    const b = await mo(2);
    await b.page.getByTestId('su-co-camera_silent').waitFor();
    assert.equal(await b.goi(), 2);
    await b.nut('Mở lại camera').click();
    await b.sanSang();
    assert.equal(await b.page.getByTestId('su-co-camera_silent').count(), 0);
    await b.dong();
  },
  'đã báo lỗi, rời ứng dụng rồi quay lại thì tự mở': async (mo) => {
    const b = await mo(2);
    await b.page.getByTestId('su-co-camera_silent').waitFor();
    await doi(b.page, 'hidden');
    await b.page.waitForTimeout(500);
    await doi(b.page, 'visible');
    await b.sanSang();
    await b.dong();
  },
  'bị ngắt giữa lúc chụp thì camera mở lại và chụp được': async (mo) => {
    const b = await mo(0);
    await b.sanSang();
    assert.ok((await treoAnh(b.page)) > 0);
    await b.chup.click();
    await b.page.locator('[data-testid="nut-chup-bo"][aria-disabled="true"]').waitFor();
    await doi(b.page, 'hidden');
    await b.page.waitForTimeout(500);
    await doi(b.page, 'visible');
    await b.sanSang();
    await b.chup.click();
    await b.page.getByRole('button', { name: /^Ảnh 1\/5, Chính diện, (?!đang chụp|chưa chụp)/ }).waitFor();
    await b.dong();
  },
  'không trả ảnh thì hết hạn, báo chụp lại và camera mở lại': async (mo) => {
    const b = await mo(0);
    await b.sanSang();
    assert.ok((await treoAnh(b.page)) > 0);
    await b.chup.click();
    await b.page.getByText('Camera chưa trả về ảnh. Hãy chụp lại.').first().waitFor();
    await b.sanSang();
    assert.equal(await b.goi(), 2);
    await b.dong();
  },
};

(async () => {
  const web = await serve(process.argv[2]);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });
  let hong = 0;
  try {
    await Promise.all(
      Object.entries(CA).map(async ([ten, chay]) => {
        try {
          await chay((n) => moBuong(browser, web.base, n));
          console.log('Đạt', ten);
        } catch (e) {
          hong++;
          console.log('KHÔNG ĐẠT', ten, '\n', e.message);
        }
      }),
    );
  } finally {
    await browser.close();
    web.close();
  }
  process.exit(hong ? 1 : 0);
})();
