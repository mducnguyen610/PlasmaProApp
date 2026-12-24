// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// Chạy với bản Expo web đã export. Mỗi ca chạy trong một ngữ cảnh trình duyệt riêng.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://localhost:8568';
const session = 'plasmapro.session.v1';
const data = 'plasmapro.demo.v2';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    for (const [role, id] of [['doctor','u-bs1'], ['patient','u-bn1'], ['admin','u-qt']]) {
      const width = role === 'doctor' ? 320 : 390;
      const p = await browser.newPage({ viewport: { width, height: width === 320 ? 568 : 844 } });
      p.setDefaultTimeout(6000);
      const pick = p.getByTestId('demo-' + role);
      await p.goto(base);
      await pick.waitFor();
      await p.evaluate(() => document.fonts.ready);
      assert.equal(await p.locator('input').count(), 0);
      assert.equal(await p.locator('[data-testid^="demo-"]').count(), 3);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.argv[3]) await p.screenshot({path: process.argv[3] + '/demo-' + width + '.png'});
      await pick.click();
      await p.waitForFunction(([k,id]) => localStorage.getItem(k) === id, [session,id]);
      await p.waitForURL(url => url.pathname.startsWith('/' + role) || (role === 'patient' && url.pathname === '/onboarding'));
      await p.reload();
      await p.waitForURL(url => url.pathname.startsWith('/' + role) || (role === 'patient' && url.pathname === '/onboarding'));
      await p.waitForTimeout(500);
      assert.equal(await p.evaluate(k => localStorage.getItem(k),session), id);
      if (role === 'doctor') {
        await p.goto(base + '/doctor/account');
        await p.getByRole('button', { name: 'Đăng xuất' }).click();
        await p.getByTestId('hoi-dang-xuat').getByRole('button', { name: 'Đăng xuất' }).click();
        await pick.waitFor();
        for (const route of ['/register','/activate']) {
          await p.goto(base + route);
          await pick.waitFor();
          assert.equal(await p.locator('input').count(), 0);
        }
        await p.evaluate(([key, sess]) => {
          const d = JSON.parse(localStorage.getItem(key));
          d.accounts.find(a => a.id === 'u-bs1').locked = true;
          d.accounts.find(a => a.id === 'u-qt').pendingApproval = true;
          d.accounts.find(a => a.id === 'u-bn1').passwordHash = 'custom';
          localStorage.setItem(key, JSON.stringify(d));
          localStorage.setItem(sess,'u-bs2');
        },[data,session]);
        await p.reload();
        await pick.waitFor();
        assert.equal(await p.getByText('Tài khoản demo không khả dụng').count(),3);
        await pick.click();
        assert.equal(await p.evaluate(k => localStorage.getItem(k),session),null);
      }
      console.log('OK',role);
      await p.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
