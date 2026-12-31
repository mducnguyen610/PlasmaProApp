// Kiểm thử các lỗi sửa sau đợt rà soát PR 105, bản web tĩnh, camera giả lập.
// node scripts/kiem-thu/kiem-thu-sua-loi-ra-soat.cjs <thư mục web> [thư mục ảnh]
const assert = require('node:assert/strict');
const path = require('node:path');
const { pw, serve, open } = require('../chung/lib-ba-vai-tro.cjs');
const [WEB, OUT] = process.argv.slice(2);

async function run() {
  const srv = await serve(path.resolve(WEB));
  const browser = await pw.chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const shot = (page, name) => OUT && page.screenshot({ path: path.join(OUT, name + '.png') });
  const cases = {
    'Bệnh nhân: quay lại khi camera mở chỉ đóng camera, xóa ảnh tạm, lưu được ảnh': async () => {
      const { page, go, ids } = await open(browser, srv.base, 'patient', { scale: 2 });
      page.setDefaultTimeout(8000);
      const button = (name) =>
        page
          .getByRole('button', { name, exact: typeof name === 'string' })
          .locator('visible=true')
          .last();
      const camera = page.getByTestId('patient-camera-frame');
      // Mở màn bằng điều hướng trong ứng dụng: quay lại giữa hai lần tải trang thì ứng dụng không chặn được.
      await go(`/session-detail/${ids.session}`, 1200);
      await button(/ảnh sau điều trị/i).click();
      await page.waitForURL(/patient-photo/);
      await page.getByText('Lau ống kính').waitFor();
      await page.waitForTimeout(500);
      await shot(page, 'anh-sau-dieu-tri');
      await button('Chụp ảnh').click();
      await camera.waitFor();
      await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0);
      await page.goBack();
      await camera.waitFor({ state: 'detached' });
      await page.waitForTimeout(500);
      await shot(page, 'sau-khi-quay-lai');
      assert.match(page.url(), /patient-photo/, 'quay lại khi camera mở không được rời màn');
      await page.getByText('cách vết thương 15–20 cm').waitFor();
      const take = async () => {
        await button('Chụp ảnh').click();
        await camera.waitFor();
        await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0);
        await page.waitForTimeout(800); // nút chỉ bật khi camera báo sẵn sàng
        await button('Chụp ảnh').click();
        await button('Lưu ảnh').waitFor();
        await page.waitForTimeout(500); // nút khóa cho tới khi xử lý ảnh xong
        return page.evaluate(() =>
          [...document.images]
            .map((i) => i.currentSrc || i.src)
            .filter((s) => /^(blob|data):/.test(s))
            .at(-1),
        );
      };
      const readable = (uri) =>
        page.evaluate(
          (u) =>
            fetch(u).then(
              (r) => r.ok,
              () => false,
            ),
          uri,
        );
      const uri = await take();
      assert.ok(uri && (await readable(uri)));
      await button('Chọn lại').click();
      await button('Chọn ảnh').waitFor(); // đã về trạng thái chưa có ảnh
      await page.waitForTimeout(500);
      if (uri.startsWith('blob:')) assert.equal(await readable(uri), false, 'ảnh tạm phải bị xóa khi chọn lại');
      await take();
      await button('Lưu ảnh').click();
      const status = page.getByTestId('trang-thai-gui');
      await status.getByText('Đã lưu trên điện thoại').waitFor();
      assert.doesNotMatch(await status.innerText(), /đã đến nơi/);
      await button('Xong').click();
      await button(/ảnh sau điều trị/i).click();
      await page.waitForURL(/patient-photo/);
      await page.evaluate(() => localStorage.setItem('plasmapro.test.sendMode', 'offline'));
      await take();
      await button('Lưu ảnh').click();
      await status.getByText('Chưa gửi được', { exact: true }).waitFor();
      assert.doesNotMatch(await status.innerText(), /đã đến nơi/);
      await page.evaluate(() => localStorage.setItem('plasmapro.test.sendMode', 'ok'));
      await button('Gửi lại').click();
      await status.getByText(/Máy chủ đã nhận được ảnh/).waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), /Ảnh chỉ lưu trên điện thoại/);
      await page.evaluate(() => localStorage.removeItem('plasmapro.test.sendMode'));
      await button('Xong').click();
      await page.waitForTimeout(800);
      assert.doesNotMatch(page.url(), /patient-photo/, 'sau khi lưu phải rời được màn');
      assert.deepEqual(page.errors, []);
      return uri.slice(0, 5);
    },
    'Bác sĩ: hướng dẫn mỗi thao tác tự hiện một lần, bật lại công tắc thì hiện lại': async () => {
      const { page, go } = await open(browser, srv.base, 'doctor', {
        seed: require('../chung/du-lieu-danh-gia-6-buoc.cjs')(),
      });
      page.setDefaultTimeout(8000);
      const layer = page.getByTestId('lop-huong-dan');
      // Minh họa tự hiện khi mở một thao tác gán nhãn. Buồng chụp dùng phần học riêng (hoc-chup.cjs).
      const visit = async () => {
        await page.evaluate(() => {
          const k = 'plasmapro.demo.v2',
            d = JSON.parse(localStorage.getItem(k));
          d.labelDrafts = [];
          localStorage.setItem(k, JSON.stringify(d));
        });
        await go('/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so', 1500);
        // Minh họa của bước Kiểm tra ảnh cũng chỉ tự hiện một lần. Đóng nó để tới bước cần kiểm.
        await page.waitForTimeout(500);
        if (await page.getByTestId('minh-hoa-fit').count()) await page.getByTestId('dong-huong-dan-thao-tac').click();
        for (const name of ['Bỏ qua hiệu chuẩn', 'Không có tem']) {
          await page.getByRole('button', { name, exact: true }).last().click();
          await page.waitForTimeout(450);
        }
        await page.waitForTimeout(700);
      };
      await visit();
      await layer.waitFor();
      await visit();
      await layer.waitFor(); // chưa chạm "Đã hiểu" thì lần sau vẫn hiện
      await page.getByTestId('dong-huong-dan-thao-tac').click();
      await visit();
      assert.equal(await layer.count(), 0);
      await page.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.seen.v1', '{hỏng'));
      await visit();
      await layer.waitFor(); // dữ liệu hỏng không làm lỗi màn
      const toggle = layer.getByRole('switch', { name: 'Hướng dẫn thao tác' });
      if (await toggle.count()) {
        await toggle.click();
        await toggle.click();
      }
      await page.waitForFunction(() => localStorage.getItem('plasmapro.capture.guidance.v1') !== 'off');
      await page.getByTestId('dong-huong-dan-thao-tac').click();
      assert.deepEqual(page.errors, []);
      return page.evaluate(() => localStorage.getItem('plasmapro.capture.guidance.seen.v1'));
    },
  };
  let failed = 0;
  await Promise.all(
    Object.entries(cases).map(([name, fn]) =>
      fn().then(
        (note) => console.log('ĐẠT', name, note ?? ''),
        (e) => {
          failed++;
          console.error('LỖI', name, e.message);
        },
      ),
    ),
  );
  await browser.close();
  srv.close();
  if (failed) process.exitCode = 1;
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
