// Đo độ dài cuộn và kiểm không có thẻ bóng lồng nhau ở 390 x 844 (DESIGN_SYSTEM.md mục 1.13).
// Dùng: node scripts/kiem-thu/kiem-thu-do-cuon.cjs <thư mục web bản đầy đủ>
const { pw, serve, open } = require('../chung/lib-ba-vai-tro.cjs');
// [vai trò, tuyến, số màn hình tối đa]
const LIMITS = {
  patient: [
    ['/patient', 1.17],
    ['/patient/schedule', 1],
    ['/patient/history', 1],
    ['/patient/device', 1],
    ['/patient/account', 1],
    ['/notifications', 1],
    ['/compliance', 1.1],
  ],
  doctor: [
    ['/doctor', 1.05],
    ['/doctor/patients', 1.7],
    ['/doctor/account', 1],
    ['/notifications', 1],
    ['/devices/d-1', 1.3],
  ],
  admin: [
    ['/admin', 1.2],
    ['/admin/accounts', 1.1],
    ['/admin/account', 1],
    ['/admin-criteria', 1.05],
    ['/admin-survey', 1.35],
  ],
};
(async () => {
  const browser = await pw.chromium.launch(),
    site = await serve(process.argv[2]);
  let bad = 0;
  const rec = (name, ok, got) => {
    if (!ok) bad++;
    console.log(`${ok ? 'ĐẠT' : 'LỖI'} ${name}: ${got}`);
  };
  await Promise.all(
    Object.entries(LIMITS).map(async ([role, list]) => {
      const { page, go } = await open(browser, site.base, role);
      for (const [url, screens] of list) {
        await go(url, 700);
        const m = await page.evaluate(() => {
          const all = [...document.querySelectorAll('*')].filter(
            (e) => e.checkVisibility() && e.getBoundingClientRect().width > 200,
          );
          const box = all
            .filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 200)
            .sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
          return {
            ratio: box ? box.scrollHeight / box.clientHeight : 1,
            nested: all.filter(
              (e) =>
                getComputedStyle(e).boxShadow !== 'none' &&
                (() => {
                  for (let x = e.parentElement; x; x = x.parentElement)
                    if (getComputedStyle(x).boxShadow !== 'none' && x.getBoundingClientRect().width > 200) return true;
                  return false;
                })(),
            ).length,
          };
        });
        rec(
          `CU ${role} ${url}`,
          m.ratio <= screens + 0.005 && !m.nested,
          `${m.ratio.toFixed(2)} màn hình (tối đa ${screens}), ${m.nested} thẻ bóng lồng nhau`,
        );
      }
      if (role === 'patient') {
        await go('/patient', 700);
        const row = await page.getByTestId('loi-vao-bao-bat-thuong').last().boundingBox(),
          bar = await page.getByTestId('dieu-huong').last().boundingBox();
        rec(
          'CU-BT Báo bất thường nằm trên thanh tab khi chưa cuộn',
          row.y + row.height <= bar.y,
          `${Math.round(row.y + row.height)} / ${Math.round(bar.y)}`,
        );
      }
    }),
  );
  await browser.close();
  site.close();
  process.exit(bad ? 1 : 0);
})();
