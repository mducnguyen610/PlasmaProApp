// node scripts/kiem-thu-tab-ho-so.cjs <URL web tĩnh> [thư mục ảnh]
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
    await require('./chon-vai-tro.cjs')(page,'bacsi');
    await page.getByTestId('menu-trang-chu').waitFor();
    const tabs = page.getByTestId('tab-noi-dung').first();
    const choose = async name => {
      const tab = tabs.getByRole('tab', { name, exact: true });
      await tab.click();
      await page.waitForTimeout(280);
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      assert.equal(await tabs.locator('[aria-selected="true"]').count(), 1);
      assert((await tab.boundingBox()).height >= 48);
    };
    for (const [width,height] of [[320,568],[390,844]]) {
      await page.setViewportSize({width,height});
      const snap = async name => {
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (out) await page.screenshot({ path: out+'/'+name+'-'+width+'.png' });
      };
      for (const [route,name,first,next] of [
        ['patients/p-3','benh-nhan','Vết thương','Lịch sử ghi nhận'],
        ['wounds/w-3','vet-thuong','Ảnh','Đánh giá'],
        ['doctor/evaluations','danh-gia',/^Cần đánh giá \(\d+\)$/,/^Đã đánh giá \(\d+\)$/],
        ['devices/d-1','may','Tổng quan','Nhật ký'],
        ['devices/d-3','chua-giao','Tổng quan','Nhật ký'],
      ]) {
        await page.goto(base+'/'+route);
        await tabs.waitFor();
        await page.waitForTimeout(360);
        await snap(name);
        await choose(next);
        if (name === 'may' || name === 'chua-giao') {
          await page.getByTestId('lich-su-may').waitFor();
          assert(!await page.getByTestId('quan-ly-may').isVisible());
          if (name === 'chua-giao') await page.getByText(/Thiết bị chưa được giao/).waitFor();
        }
        await snap(name+'-2');
        await choose(first);
        console.log('PASS',width,route);
      }
    }
    await page.evaluate(() => {
      const key='plasmapro.demo.v2';
      const data=JSON.parse(localStorage.getItem(key));
      data.devices.find(d=>d.id==='d-1').fault={message:'Lỗi mô phỏng',at:new Date().toISOString()};
      localStorage.setItem(key,JSON.stringify(data));
    });
    await page.goto(base+'/devices/d-1');
    const note = page.getByPlaceholder(/Ví dụ: đã kiểm tra/);
    await note.fill('Đang kiểm tra');
    await choose('Nhật ký');
    await choose('Tổng quan');
    assert.equal(await note.inputValue(),'Đang kiểm tra');
    assert.deepEqual(errors,[]);
    console.log('PASS giữ ghi chú');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1});
