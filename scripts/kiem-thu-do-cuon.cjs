// Đo độ dài cuộn và số thẻ nổi ở 390 x 844 (DESIGN_SYSTEM.md mục 1.13).
// Dùng: node scripts/kiem-thu-do-cuon.cjs <thư mục web bản đầy đủ>
const { pw, serve, open } = require('./lib-ba-vai-tro.cjs');
// [vai trò, tuyến, số màn hình tối đa, số thẻ nổi tối đa]
const LIMITS = {
  patient: [['/patient', 1.17, 2], ['/patient/schedule', 1, 1], ['/patient/history', 1, 2], ['/patient/device', 1, 2], ['/patient/account', 1, 1], ['/notifications', 1, 0], ['/compliance', 1.1, 0]],
  doctor: [['/doctor', 1.05, 0], ['/doctor/patients', 1.7, 0], ['/doctor/account', 1, 1], ['/notifications', 1, 0], ['/devices/d-1', 1.3, 2]],
  admin: [['/admin', 1.2, 0], ['/admin/accounts', 1.1, 0], ['/admin/account', 1, 1], ['/admin-criteria', 1.05, 0], ['/admin-survey', 1.35, 1]],
};
(async () => {
  const browser = await pw.chromium.launch(), site = await serve(process.argv[2]);
  let bad = 0;
  const rec = (name, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'ĐẠT' : 'LỖI'} ${name}: ${got}`); };
  await Promise.all(Object.entries(LIMITS).map(async ([role, list]) => {
    const { page, go } = await open(browser, site.base, role);
    for (const [url, screens, cards] of list) {
      await go(url, 700);
      const m = await page.evaluate(() => {
        const all = [...document.querySelectorAll('*')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 200);
        const box = all.filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 200).sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
        return { ratio: box ? box.scrollHeight / box.clientHeight : 1, cards: all.filter((e) => getComputedStyle(e).boxShadow !== 'none' && e.getBoundingClientRect().height > 40).length };
      });
      rec(`CU ${role} ${url}`, m.ratio <= screens + 0.005 && m.cards <= cards, `${m.ratio.toFixed(2)} màn hình (tối đa ${screens}), ${m.cards} thẻ nổi (tối đa ${cards})`);
    }
    if (role === 'patient') {
      await go('/patient', 700);
      const row = await page.getByTestId('loi-vao-bao-bat-thuong').last().boundingBox(), bar = await page.getByTestId('dieu-huong').last().boundingBox();
      rec('CU-BT Báo bất thường nằm trên thanh tab khi chưa cuộn', row.y + row.height <= bar.y, `${Math.round(row.y + row.height)} / ${Math.round(bar.y)}`);
    }
  }));
  await browser.close(); site.close();
  process.exit(bad ? 1 : 0);
})();
