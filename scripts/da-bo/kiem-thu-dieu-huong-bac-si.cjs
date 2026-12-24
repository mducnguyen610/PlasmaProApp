// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// node scripts/da-bo/kiem-thu-dieu-huong-bac-si.cjs <baseURL> [thư mục ảnh]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const seed = require('../du-lieu-ho-so-luot-kham.cjs');
const base = process.argv[2] || 'http://127.0.0.1:8568';
const out = process.argv[3];

async function check(browser, width, height) {
  const page = await browser.newPage({ viewport: {width, height}, permissions: [] });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
    if (out) await page.screenshot({path: out + '/' + width + '-' + name + '.png'});
  };
  try {
    await page.goto(base);
    await require('../chon-vai-tro.cjs')(page, 'bacsi');
    await page.evaluate(src => {
      const key = 'plasmapro.demo.v2';
      localStorage.setItem(key, JSON.stringify(new Function('d', src)(JSON.parse(localStorage.getItem(key)))));
    }, seed());
    await page.reload();
    await page.getByTestId('dang-thuc-hien').waitFor();
    for (const label of ['Hồ sơ bệnh nhân','Hình ảnh','Đánh giá','Thiết bị','Trang chủ']) {
      const tab = page.getByRole('tab', { name: new RegExp('^' + label + '(,|$)') }).filter({ visible: true });
      await tab.click();
      await page.waitForTimeout(650);
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      const filters = { 'Hồ sơ bệnh nhân': 'Lọc và sắp xếp', 'Hình ảnh': 'Lọc ảnh', 'Đánh giá': 'Lọc đánh giá', 'Thiết bị': 'Lọc thiết bị' };
      if (filters[label]) await page.getByRole('button', {name: filters[label]}).first().waitFor();
      if (['Đánh giá','Thiết bị'].includes(label)) {
        // SVG có thể tồn tại trong DOM nhưng bị nền viên thuốc che khuất.
        const svg = tab.locator('svg');
        assert.ok(await svg.evaluate(el => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return hit === el || el.contains(hit) || hit === el.parentElement;
        }), label);
        await shot(label === 'Đánh giá' ? 'assess' : 'device');
      }
    }
    await page.goto(base + '/plan/p-3?woundId=w-4');
    const toggle = page.getByText('Đổi vết thương',{exact:true});
    await toggle.waitFor();
    await shot('plan');
    await toggle.click();
    await page.getByRole('radio',{name:/VT03/}).waitFor();
    await page.goto(base + '/guided-capture?woundId=w-4&lanKham=moi&tu=ho-so');
    await page.getByTestId('cap-quyen-camera').waitFor();
    await page.getByText('Thư viện',{exact:true}).waitFor();
    assert.equal(await page.getByTestId('nut-chup-bo').count(),0);
    assert.equal(await page.getByTestId('tiep-bo-anh').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Đạt',width,height);
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM});
  try { await Promise.all([check(browser,320,568), check(browser,390,844)]); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
