// Test only an isolated demo browser context, never a connected device.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8679';
async function check(browser, width, height, role) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => {
    errors.push('Native ' + d.type());
    void d.dismiss();
  });
  const button = (label, scope = p) => scope.getByRole('button', { name: label, exact: true }).last().click();
  // Thao tác ít dùng của ba vai trò nằm trong menu ba chấm.
  const menu = async (item, trigger = 'menu-tai-khoan') => {
    await p.getByTestId(trigger).last().click();
    await p.getByTestId(item).last().click();
  };
  const centered = async (name) => {
    const dialog = p.getByTestId(name);
    await dialog.waitFor();
    await p.waitForTimeout(380);
    const box = await dialog.boundingBox();
    assert.ok(
      Math.abs(box.x + box.width / 2 - width / 2) < 2 && Math.abs(box.y + box.height / 2 - height / 2) < 2,
      name,
    );
    assert.ok(box.width < width && box.height < height);
    if (process.argv[3]) await p.screenshot({ path: process.argv[3] + '/' + width + '-' + name + '.png' });
    return dialog;
  };
  try {
    await p.goto(base);
    await require('../chung/chon-vai-tro.cjs')(p, role);
    if (role === 'quantri') {
      await p.goto(base + '/admin-account/u-bs2');
      const locked = () =>
        p.evaluate(
          () => JSON.parse(localStorage.getItem('plasmapro.demo.v2')).accounts.find((x) => x.id === 'u-bs2').locked,
        );
      await menu('khoa-tai-khoan');
      await button('Hủy', await centered('dialog-danger'));
      assert.equal(await locked(), false);
      await menu('khoa-tai-khoan');
      await button('Khóa tài khoản', await centered('dialog-danger'));
      await button('Xong', await centered('dialog-success'));
      assert.equal(await locked(), true);
      await menu('mo-khoa');
      await button('Mở khóa', await centered('dialog-confirm'));
      await button('Xong', await centered('dialog-success'));
      assert.equal(await locked(), false);
      await p.goto(base + '/admin/devices');
      await p.getByTestId('menu-thiet-bi').last().click();
      await button('Đăng ký máy');
      const form = p.getByTestId('bang-dang-ky-thiet-bi');
      await form.waitFor();
      await p.waitForTimeout(380);
      const box = await form.boundingBox();
      assert.ok(Math.abs(box.y + box.height - height) < 2);
    } else if (role === 'benhnhan') {
      if (p.url().includes('/onboarding')) await button('Bỏ qua');
      await p.waitForURL((url) => url.pathname.startsWith('/patient'));
      await p.goto(base + '/notifications');
      await button('Bật nhắc lịch');
      await button('Đóng', await centered('dialog-error'));
    } else {
      await p.goto(base + '/doctor/account');
      await button('Đăng xuất');
      await button('Hủy', await centered('hoi-dang-xuat'));
      assert.ok(p.url().includes('/doctor/account'));
    }
    assert.deepEqual(errors, []);
    console.log('Đạt', role, width);
  } catch (e) {
    console.error(role, width, p.url(), (await p.locator('body').innerText()).slice(-180));
    throw e;
  } finally {
    await p.close();
  }
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    for (const role of ['quantri', 'benhnhan', 'bacsi'])
      await Promise.all([check(b, 320, 568, role), check(b, 390, 844, role)]);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
