// CHROME=... node scripts/kiem-thu/kiem-thu-bo-cuc-chup.cjs <web URL> <thư mục ảnh>
// Camera giả vẽ sẵn cảnh có một tem rõ (lib-camera-gia.cjs), không cần tệp video. Ảnh 1 chụp chính diện nên cảnh thẳng.
// Chạy lại với DARK=1 (cảnh tối) hoặc DENIED=1 để kiểm tra chụp tay khi thiếu sáng và quyền.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { lapCamera } = require('../chung/lib-camera-gia.cjs');
const [base, out] = process.argv.slice(2);
(async () => {
  const denied = !!process.env.DENIED,
    dark = !!process.env.DARK;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME,
    args: [...(denied ? [] : ['--use-fake-ui-for-media-stream']), '--use-fake-device-for-media-stream'],
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, permissions: denied ? [] : ['camera'] });
  if (!denied) await lapCamera(page, { camSau: true, toi: dark, nghieng: 0 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(20000);
  const id = (s) => page.getByTestId(s).last();
  const btn = (name) => page.getByRole('button', { name, exact: true }).last();
  const snap = (name) => page.screenshot({ path: out + '/' + name + '.png' });
  const click = async (locator) => {
    await locator.click();
    await page.waitForTimeout(420);
  };
  const go = async (path) => {
    await page.goto(base + path);
    await page.waitForTimeout(1000);
  };
  const signal = async (label, rgb, disabled) => {
    await page.waitForFunction(
      ([title, color, disabled]) => {
        const frame = document.querySelector('[data-testid="tin-hieu-chup"]');
        const shutter = document.querySelector('[data-testid="nut-chup-bo"]');
        return (
          frame?.getAttribute('aria-label')?.startsWith(title) &&
          shutter &&
          (shutter.getAttribute('aria-disabled') === 'true') === disabled &&
          [shutter, frame].every((el) => getComputedStyle(el).borderTopColor === color)
        );
      },
      [label, rgb, disabled],
    );
  };
  try {
    await go('/');
    await require('../chung/chon-vai-tro.cjs')(page, 'bacsi');
    await page.evaluate(() => {
      localStorage.setItem('plasmapro.capture.layout.v1', JSON.stringify({ expert: true, hand: 'left' }));
      localStorage.setItem('plasmapro.capture.guidance.v1', 'off');
    });
    await go('/guided-capture?woundId=w-1');
    await btn('Vừa khung').waitFor();
    await click(btn('Vừa khung'));
    await require('../chung/hoc-chup.cjs')(page);
    await page.reload();
    await click(btn('Vừa khung'));
    if (denied) {
      await id('cap-quyen-camera').waitFor();
      await snap('permission');
      await click(btn('Cấp quyền'));
      await page.waitForTimeout(1200);
      assert.equal(await id('tin-hieu-chup').count(), 0);
      assert.equal(await id('o-anh-1').count(), 0);
      await snap('denied');
      console.log('PASS camera permission');
      return;
    }
    // Mặc định bấm tay, bật tự chụp để kiểm cả hai trạng thái.
    await click(btn('Bật tự chụp'));
    await btn('Tạm dừng tự chụp').waitFor();
    for (const old of ['Tự chụp cả bộ', 'Tự chụp 3s', 'Chi tiết', 'Tùy chọn bộ ảnh', 'Chuyển sang chụp từng phần'])
      assert.equal(await btn(old).count(), 0);
    if (dark) {
      await page.waitForTimeout(4000);
      // Thiếu sáng: báo đỏ, nhắc bật flash, không tự chụp, nút chụp vẫn mở.
      await signal('Đỏ', 'rgb(255, 154, 165)', false);
      assert.equal(await id('nhan-tin-hieu').innerText(), 'Chưa nên chụp');
      assert.match(await id('huong-dan-chup').innerText(), /quá tối. Hãy bật flash/);
      assert.equal(await id('o-anh-1').count(), 0);
      await snap('dark');
      await page.setViewportSize({ width: 320, height: 568 });
      await page.waitForTimeout(700);
      await snap('dark320');
      const lamp = page.getByRole('switch', { name: 'Đèn flash', exact: true });
      assert.equal(await lamp.getAttribute('aria-checked'), 'false');
      await lamp.click();
      assert.equal(await lamp.getAttribute('aria-checked'), 'true');
      assert.match(await id('huong-dan-chup').innerText(), /vẫn còn tối. Hãy ra vị trí sáng hơn/);
      await snap('dark320-den');
      // Tối tới mức mất hết chi tiết: chụp được nhưng ảnh không tính vào bộ, lời nhắc nêu đúng nguyên nhân.
      await page.evaluate(() => {
        window.__canh.toi = 0.995;
      });
      await page.waitForTimeout(1000);
      await id('nut-chup-bo').click();
      await page.getByText(/Ảnh quá tối nên chưa dùng được/).waitFor();
      await snap('dark320-khong-tinh');
      assert.equal(await id('o-anh-1').count(), 0);
      // Thiếu sáng nhưng còn chi tiết: tem đọc trên bản làm sáng, ảnh được giữ.
      await page.evaluate(() => {
        window.__canh.toi = 0.75;
      });
      await page.waitForTimeout(1500);
      assert.match(await id('khung-camera').innerText(), /quá tối/);
      await id('nut-chup-bo').click();
      await id('o-anh-1').waitFor();
      await click(btn('Tiếp tục ảnh 2'));
      // Không thấy tem trong ảnh tối thì chuyển sang tìm tem bằng tay.
      await page.evaluate(() => {
        window.__canh.tem = false;
      });
      await page.waitForTimeout(1500);
      await id('nut-chup-bo').click();
      await btn('Tìm tem trong ảnh').waitFor();
      await snap('dark320-da-chup');
      console.log('PASS dark scene: manual shot, torch toggle');
      return;
    }
    // Ảnh 1 chính diện, máy thẳng: xanh ngay, không cần xác nhận góc.
    await signal('Xanh', 'rgb(122, 214, 166)', false);
    await id('vong-tu-chup').waitFor();
    await snap('green');
    await click(id('hoc-lai'));
    await id('hoc-chup-0').waitFor();
    await page.waitForTimeout(3300);
    await snap('replay');
    assert.equal(await page.locator('video').count(), 0);
    await click(btn('Đóng'));
    await btn('Bật tự chụp').waitFor();
    await page.waitForTimeout(3500);
    assert.equal(await id('o-anh-1').count(), 0);
    assert.equal(await id('vong-tu-chup').count(), 0);
    await snap('paused');
    for (const hand of ['left', 'right', 'center']) {
      await page.evaluate(
        (hand) => localStorage.setItem('plasmapro.capture.layout.v1', JSON.stringify({ expert: true, hand })),
        hand,
      );
      await page.reload();
      await click(btn('Vừa khung'));
      await btn('Bật tự chụp').waitFor();
      // Ảnh chính diện, máy thẳng: khung xanh cả khi bấm tay.
      await signal('Xanh', 'rgb(122, 214, 166)', false);
      for (const width of [320, 360, 390, 430]) {
        const height = width === 320 ? 568 : width === 360 ? 800 : width === 390 ? 844 : 932;
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(250);
        for (const scale of [1, 1.15, 1.3]) {
          await page.evaluate((scale) => {
            for (const el of document.querySelectorAll('div[dir="auto"]')) {
              if (!el.dataset.original) el.dataset.original = parseFloat(getComputedStyle(el).fontSize);
              el.style.fontSize = scale * el.dataset.original + 'px';
            }
          }, scale);
          await page.waitForTimeout(300);
          const [b, t, cam, head, foot, hint] = await Promise.all(
            ['nut-chup-bo', 'tu-chup', 'khung-camera', 'khung-tieu-de', 'screen-footer', 'huong-dan-chup'].map((k) =>
              id(k).boundingBox(),
            ),
          );
          assert.ok(b && t && b.x >= 0 && t.x >= 0 && Math.max(t.x + t.width, b.x + b.width) <= width + 1);
          assert.ok(Math.max(b.y + b.height, t.y + t.height) <= height + 1 && b.x + b.width <= t.x);
          assert.ok(Math.abs((b.x + b.width / 2) / width - 0.5) < 0.005);
          assert.ok(
            cam.y >= head.y + head.height - 1 && cam.y + cam.height <= foot.y + 1 && hint.y + hint.height <= foot.y + 1,
            JSON.stringify({ width, scale, cam, head, foot, hint }),
          );
          // Khung camera 3:4, thông báo nằm trong ảnh, dải 5 ảnh nằm giữa khung camera và nút chụp.
          const strip = await id('dai-anh').boundingBox();
          assert.ok(
            Math.abs(cam.width / cam.height - 0.75) < 0.01 &&
              hint.y >= cam.y &&
              hint.y + hint.height <= cam.y + cam.height,
            JSON.stringify({ width, scale, cam, hint }),
          );
          assert.ok(
            strip && strip.y >= cam.y + cam.height - 1 && strip.y + strip.height <= b.y + 1,
            JSON.stringify({ width, scale, strip, cam, b }),
          );
          if (hand === 'left') await snap('screen' + width + '-' + scale);
        }
      }
    }
    await click(id('nut-chup-bo'));
    await id('o-anh-1').waitFor();
    await signal('Cam', 'rgb(245, 199, 126)', false);
    await snap('amber');
    assert.deepEqual(errors, []);
    console.log('PASS 36 layouts, green and amber, replay, persistence');
  } catch (e) {
    await snap('error');
    console.error(errors, (await page.locator('body').innerText()).slice(-500));
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
