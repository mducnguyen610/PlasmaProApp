// node scripts/kiem-thu/kiem-thu-huong-dan.cjs <URL bản web tĩnh> [thư mục ảnh]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://localhost:8090';
const out = process.argv[3];
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(10000);
    const text = (s) => page.getByText(s, { exact: true }).last();
    const button = (name) => page.getByRole('button', { name, exact: true }).last();
    const help = page.locator('[data-testid="mo-huong-dan"]:visible').last();
    const open = async () => {
      await help.click();
      await page.waitForTimeout(450);
    };
    const readable = async () => {
      const steps = page.getByTestId('cac-buoc-huong-dan');
      await steps.waitFor();
      const rows = await steps.evaluate((el) =>
        Array.from(el.children, (row) => {
          const body = row.lastElementChild;
          const style = getComputedStyle(body);
          return (
            parseFloat(style.fontSize) >= 18 &&
            parseFloat(style.lineHeight) >= 26 &&
            body.scrollWidth <= body.clientWidth + 1 &&
            body.textContent.trim().length > 0
          );
        }),
      );
      assert(rows.length > 0 && rows.every(Boolean), 'Các bước phải đủ lớn và không tràn ngang');
    };
    const check = async (name) => {
      await page.waitForTimeout(300);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), name);
      if (out) await page.screenshot({ path: out + '/' + name + '.png' });
    };
    await page.goto(base);
    await require('../chung/chon-vai-tro.cjs')(page, 'bacsi');
    await help.waitFor();
    for (const [width, height] of [
      [320, 568],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(base + '/doctor');
      await open();
      await text('Theo chức năng').waitFor();
      await check('thu-vien-' + width);
      const closeButton = button('Đóng hướng dẫn');
      const backButton = button('Quay lại hướng dẫn');
      assert.equal(await backButton.count(), 0);
      assert((await closeButton.boundingBox()).x > width / 2);
      const body = page.getByTestId('noi-dung-huong-dan');
      await body.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await page.waitForTimeout(160);
      const offset = await body.evaluate((el) => el.scrollTop);
      assert(offset > 0);
      await text('Lỗi thường gặp').click();
      await backButton.waitFor();
      assert((await backButton.boundingBox()).x < width / 2);
      assert((await closeButton.boundingBox()).x > width / 2);
      await backButton.click();
      await text('Theo chức năng').waitFor();
      await page.waitForFunction(
        (y) => Math.abs(document.querySelector('[data-testid="noi-dung-huong-dan"]').scrollTop - y) < 2,
        offset,
      );
      await button('Chụp ảnh và gán nhãn').click();
      await text('Kiểm tra đường viền').waitFor();
      await button('Quay lại hướng dẫn').click();
      await text('Xem tài liệu').click();
      await text('Trang 1 / 14').waitFor();
      await readable();
      assert(await button('Trang trước').isDisabled());
      await button('Trang sau').click();
      await text('Trang 2 / 14').waitFor();
      await readable();
      await button('Phóng to 2×').click();
      await page.waitForFunction(() =>
        [...document.images].some((img) => img.src.includes('trang-02') && img.naturalWidth > 0),
      );
      await check('tai-lieu-' + width);
      if (width === 390) {
        for (let i = 3; i <= 14; i++) {
          await button('Trang sau').click();
          await text('Trang ' + i + ' / 14').waitFor();
          await readable();
          await page.waitForFunction(
            (part) => [...document.images].some((img) => img.src.includes(part) && img.naturalWidth > 0),
            'trang-' + String(i).padStart(2, '0'),
          );
        }
        assert(await button('Trang sau').isDisabled());
        const pdf = page
          .context()
          .waitForEvent('request', { predicate: (r) => r.url().includes('buong-chup.') && r.url().includes('.pdf') });
        await button('Mở PDF').click();
        const response = await page.request.get((await pdf).url());
        assert(response.ok());
        assert.equal((await response.body()).subarray(0, 5).toString(), '%PDF-');
      }
      await button('Quay lại hướng dẫn').click();
      const search = page.getByPlaceholder('Tìm hướng dẫn');
      for (const [q, lesson] of [
        ['chua hoan tat', 'Lần khám chưa hoàn tất'],
        ['doi va do lai', 'Chi tiết ảnh và đổi ảnh đại diện'],
        ['khao sat lai', 'Góp ý ứng dụng'],
        ['bat dau luot moi', 'Khảo sát tiêu chí'],
        ['sao luu', 'Lưu trữ và bảo vệ dữ liệu'],
        ['xoa vung', 'Chỉnh sửa hoặc xóa vùng mô'],
        ['hoan tac', 'Biểu tượng và thao tác trên ảnh'],
        ['chup lan kham moi', 'Bộ ảnh theo thời gian'],
      ]) {
        await search.fill(q);
        await text(lesson).click();
        await text('Lưu ý').waitFor();
        await button('Quay lại hướng dẫn').click();
        assert.equal(await search.inputValue(), q);
      }
      await search.fill('zzzzzz');
      await page.getByText(/Không tìm thấy hướng dẫn/).waitFor();
      await search.fill('duong vien');
      await text('Kiểm tra đường viền').click();
      await page
        .getByText(/Lưu đường viền/)
        .first()
        .waitFor();
      await button('Quay lại hướng dẫn').click();
      assert.equal(await search.inputValue(), 'duong vien');
      await button('Đóng hướng dẫn').click();
      await page.goto(base + '/doctor/patients');
      await page.getByTestId('nut-loc').last().waitFor();
      assert.equal(await page.getByRole('textbox').count(), 0);
      await open();
      await readable();
      await check('ho-so-' + width);
      assert.equal(await page.getByText('Mục đích', { exact: true }).count(), 0);
      await text('Xem hướng dẫn đầy đủ').click();
      for (const label of ['Mục đích', 'Cách thực hiện', 'Kết quả', 'Lưu ý']) await text(label).waitFor();
      await page.getByText(/Tìm đúng hồ sơ trong danh sách bệnh nhân phụ trách/).waitFor();
      await readable();
      await check('bai-ho-so-' + width);
      await button('Quay lại hướng dẫn').click();
      await text('Đã hiểu').waitFor();
      assert.equal(await button('Quay lại hướng dẫn').count(), 0);
      await text('Tất cả hướng dẫn').click();
      await text('Theo chức năng').waitFor();
      await button('Quay lại hướng dẫn').click();
      await text('Đã hiểu').click();
      await page.getByTestId('nut-loc').last().waitFor();
      // Buồng chụp có nút "Ôn cách chụp" riêng, nên xem bài chụp từ thư viện.
      await page.goto(base + '/doctor');
      await open();
      await button('Chụp ảnh và gán nhãn').click();
      await text('Chuẩn bị và chụp đủ 5 ảnh').click();
      await page
        .getByText(/ít nhất 1 tem rõ/)
        .or(page.getByText(/bằng 5 góc nhìn/))
        .first()
        .waitFor();
      await readable();
      await check('chup-' + width);
      await text('Xem tài liệu').click();
      await text('Trang 3 / 14').waitFor();
      await readable();
      await check('tom-tat-' + width);
      await button('Quay lại hướng dẫn').click();
      await text('Chuẩn bị và chụp đủ 5 ảnh').waitFor();
      await button('Đóng hướng dẫn').click();
      await page.goto(base + '/doctor/account');
      await page.getByTestId('cai-dat-thong-tin').waitFor();
      await text('Việc cần làm').waitFor();
      await text('Hướng dẫn').waitFor();
      await check('cai-dat-' + width);
      await page.goto(base + '/doctor');
      await open();
      await text('Theo chức năng').waitFor();
      await text('Đánh giá').click();
      await text('Phiếu đánh giá').click();
      await page.getByText(/Mỗi bộ ảnh có một phiếu đánh giá/).waitFor();
      await readable();
      await check('danh-gia-' + width);
      await button('Quay lại hướng dẫn').click();
      await text('Phiếu đánh giá').waitFor();
      await button('Quay lại hướng dẫn').click();
      await text('Theo dõi diễn biến').click();
      await text('Diễn biến vết thương').waitFor();
      await text('So sánh ảnh theo thời điểm chụp').waitFor();
      await button('Quay lại hướng dẫn').click();
      await search.fill('pin yeu');
      await text('Lỗi thường gặp').click();
      await page.getByTestId('su-co-tra-cuu-battery_low').waitFor();
      await button('Đóng hướng dẫn').click();
      await page.waitForURL('**/doctor');
      await help.waitFor();
      console.log('PASS', width, height);
    }
    // Hồ sơ mẫu có hai lần khám trong ngày. Không ghi vào dữ liệu bên ngoài phiên kiểm thử.
    await page.evaluate((src) => {
      const key = 'plasmapro.demo.v2';
      const d = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify(new Function('d', src)(d) ?? d));
    }, require('../chung/du-lieu-ho-so-vet.cjs')('2026-12-10'));
    for (const [route, lesson] of [
      ['experience-survey', 'Góp ý ứng dụng'],
      ['criteria-survey', 'Khảo sát tiêu chí'],
      ['wound-edit/w-3', 'Sửa vị trí'],
      ['visits/V-S?patientId=p-3', 'Lần khám'],
      ['images/IMG9105', 'Chi tiết ảnh và đổi ảnh đại diện'],
      ['wound-history/w-3', 'Diễn biến vết thương'],
    ]) {
      await page.goto(base + '/' + route);
      await open();
      await text(lesson).waitFor();
      await text('Xem hướng dẫn đầy đủ').click();
      await text('Lưu ý').waitFor();
      await button('Đóng hướng dẫn').click();
      assert.equal(new URL(page.url()).pathname, '/' + route.split('?')[0]);
    }
    assert.deepEqual(errors, []);
    console.log('PASS PDF và hướng dẫn theo màn hình');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
