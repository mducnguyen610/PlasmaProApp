// Chụp trọn màn Bệnh nhân, Quản trị viên và các màn Bác sĩ đối chiếu từ bản web tĩnh.
// node scripts/chup-anh/chup-ba-vai-tro.cjs <thư mục web> <thư mục ảnh> [vai trò, cách nhau dấu phẩy] [rộng] [cao] [lọc tên]
const fs = require('fs');
const path = require('path');
const { pw, serve, open } = require('../chung/lib-ba-vai-tro.cjs');
const [WEB, OUT, ROLES = 'patient,admin,doctor', W = '390', H = '844', ONLY] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve(path.resolve(WEB));
  const b = await pw.chromium.launch();
  await Promise.all(
    ROLES.split(',').map(async (role) => {
      const { ctx, page, go, screens } = await open(b, srv.base, role, { width: +W, height: +H });
      for (const [name, url] of screens) {
        if (ONLY && !new RegExp(ONLY).test(name)) continue;
        await page.setViewportSize({ width: +W, height: +H });
        await go(url);
        // Kéo dài khung nhìn theo nội dung cuộn để ảnh thấy cả màn.
        const extra = await page.evaluate(() =>
          Math.max(
            0,
            ...[...document.querySelectorAll('div')]
              .filter((e) => e.offsetParent && /auto|scroll/.test(getComputedStyle(e).overflowY))
              .map((e) => e.scrollHeight - e.clientHeight),
          ),
        );
        if (extra > 0) {
          await page.setViewportSize({ width: +W, height: Math.min(+H + extra, 3200) });
          await page.waitForTimeout(250);
        }
        await page.screenshot({ path: path.join(OUT, name + '.png') });
        fs.writeFileSync(path.join(OUT, name + '.txt'), await page.evaluate(() => document.body.innerText));
      }
      if (page.errors.length) console.log(role, 'lỗi trang:', [...new Set(page.errors)]);
      await ctx.close();
    }),
  );
  await b.close();
  srv.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
