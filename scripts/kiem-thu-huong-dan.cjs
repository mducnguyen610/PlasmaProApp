// node scripts/kiem-thu-huong-dan.cjs <URL bản web tĩnh> [thư mục ảnh]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://localhost:8090';
const out = process.argv[3];
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(10000);
    const text = s => page.getByText(s, { exact: true }).last();
    const button = name => page.getByRole('button', { name, exact: true }).last();
    const help = page.locator('[data-testid="mo-huong-dan"]:visible').last();
    const open = async () => { await help.click(); await page.waitForTimeout(450); };
    const check = async name => {
      await page.waitForTimeout(300);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), name);
      if (out) await page.screenshot({ path: out+'/'+name+'.png' });
    };
    await page.goto(base);
    await page.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi');
    await page.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await text('Đăng nhập').click();
    await page.waitForTimeout(1100);
    const cb = page.getByRole('checkbox');
    if (await cb.count()) { await cb.first().click(); await text('Đăng nhập').click(); }
    await help.waitFor();
    for (const [width,height] of [[320,568],[390,844]]) {
      await page.setViewportSize({ width,height });
      await page.goto(base+'/doctor');
      await open();
      await text('Theo chức năng').waitFor();
      await check('thu-vien-'+width);
      await button('Scan & Marking').click();
      await text('Đường viền').waitFor();
      await button('Quay lại hướng dẫn').click();
      assert.equal(await page.getByText(/Xem PDF|Xem tài liệu/).count(),0);
      const search = page.getByPlaceholder('Tìm hướng dẫn');
      await search.fill('zzzzzz');
      await page.getByText(/Không tìm thấy hướng dẫn/).waitFor();
      await search.fill('duong vien');
      await text('Đường viền').click();
      await page.getByText(/Khép viền/).first().waitFor();
      await button('Quay lại hướng dẫn').click();
      assert.equal(await search.inputValue(),'duong vien');
      await button('Đóng hướng dẫn').click();
      await page.goto(base+'/doctor/patients');
      const code = page.getByPlaceholder('Tìm mã BN').last();
      await code.fill('BN');
      await open();
      await check('ho-so-'+width);
      assert.equal(await page.getByText('Mục đích', { exact:true }).count(), 0);
      await text('Xem hướng dẫn đầy đủ').click();
      for (const label of ['Mục đích', 'Cách thực hiện', 'Kết quả', 'Lưu ý']) await text(label).waitFor();
      await page.getByText(/Mã bệnh nhân trong ứng dụng và mã vạch bệnh viện/).waitFor();
      await check('bai-ho-so-'+width);
      await button('Quay lại hướng dẫn').click();
      await text('Theo chức năng').waitFor();
      await button('Quay lại hướng dẫn').click();
      await text('Đã hiểu').click();
      assert.equal(await code.inputValue(),'BN');
      await page.goto(base+'/guided-capture?woundId=w-1&lanKham=moi');
      await open();
      await page.getByText(/Chụp 3–5 ảnh/).waitFor();
      await check('chup-'+width);
      await button('Đóng hướng dẫn').click();
      await page.goto(base+'/doctor/account');
      await page.getByTestId('cai-dat-ca-nhan').waitFor();
      await text('Thông báo').waitFor();
      assert.equal(await page.getByText(/^Hướng dẫn/).count(), 0);
      await check('cai-dat-'+width);
      await page.goto(base+'/doctor');
      await open();
      await text('Theo chức năng').waitFor();
      await text('Đánh giá').click();
      await text('Đánh giá vết thương').click();
      await page.getByText(/Mỗi phiếu ghi nhận tình trạng/).waitFor();
      await check('danh-gia-'+width);
      await button('Quay lại hướng dẫn').click();
      await text('Diễn biến vết thương').waitFor();
      await button('Quay lại hướng dẫn').click();
      await search.fill('pin yeu');
      await text('Lỗi thường gặp').click();
      await page.getByTestId('su-co-tra-cuu-battery_low').waitFor();
      await button('Đóng hướng dẫn').click();
      await page.waitForURL('**/doctor');
      await help.waitFor();
      console.log('PASS',width,height);
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
run().catch(e => { console.error(e); process.exitCode=1; });
