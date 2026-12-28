// Thanh điều hướng dưới của ba vai trò ở màn hẹp: nhãn cách mép ít nhất 12 px ở 320 px (TC13), không tự ngắt dòng, không chồng nhau, đủ vùng chạm, không che nội dung.
// node scripts/kiem-thu/kiem-thu-thanh-tab.cjs <thư mục web>
const path = require('path');
const { pw, serve, open } = require('../chung/lib-ba-vai-tro.cjs');
// TC13 đặt 12 px cho màn 320 px. Màn rộng hơn chỉ cần nằm trong lề 4 px của thanh.
const MIN_SIDE = (width) => (width === 320 ? 12 : 4),
  MIN_TOUCH = 44;

(async () => {
  const s = await serve(path.resolve(process.argv[2])),
    b = await pw.chromium.launch();
  let bad = 0,
    n = 0;
  await Promise.all(
    [
      ['patient', '/patient'],
      ['doctor', '/doctor'],
      ['admin', '/admin'],
    ].map(async ([role, home]) => {
      const { page: p, go, ctx } = await open(b, s.base, role);
      for (const [width, height] of [
        [320, 568],
        [360, 740],
        [390, 844],
        [430, 932],
      ]) {
        await p.setViewportSize({ width, height });
        await go(home);
        const m = await p.evaluate(() => {
          const shown = (e) => e.checkVisibility() && e.getClientRects().length;
          const bar = [...document.querySelectorAll('[data-testid="dieu-huong"]')].filter(shown).at(-1);
          const tabs = [...bar.querySelectorAll('[role=tab]')].filter(shown);
          const text = (t) => {
            // Chữ thật của nhãn, bỏ biểu tượng.
            const w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
            let last;
            while (w.nextNode())
              if (
                /\p{L}{2,}/u.test(w.currentNode.textContent) &&
                !/ionicons/i.test(getComputedStyle(w.currentNode.parentElement).fontFamily)
              )
                last = w.currentNode;
            const r = document.createRange();
            r.selectNodeContents(last);
            const q = r.getBoundingClientRect(),
              css = getComputedStyle(last.parentElement);
            return {
              name: last.textContent.replace(/\n/g, ' '),
              want: last.textContent.split('\n').length, // Màn hẹp chủ động chia nhãn thành hai dòng.
              left: q.left,
              right: q.right,
              lines: Math.round(q.height / parseFloat(css.lineHeight)) || 1,
              cut: last.parentElement.scrollWidth > last.parentElement.clientWidth + 1,
            };
          };
          const labels = tabs.map(text),
            boxes = tabs.map((t) => t.getBoundingClientRect());
          const sc = [...document.querySelectorAll('div')]
            .filter((e) => shown(e) && !bar.contains(e) && /auto|scroll/.test(getComputedStyle(e).overflowY))
            .sort((x, y) => y.scrollHeight - x.scrollHeight)[0];
          sc.scrollTop = sc.scrollHeight;
          const words = document.createTreeWalker(sc, NodeFilter.SHOW_TEXT);
          let bottom = 0;
          while (words.nextNode()) {
            const e = words.currentNode.parentElement;
            if (shown(e) && words.currentNode.textContent.trim())
              bottom = Math.max(bottom, e.getBoundingClientRect().bottom);
          }
          return {
            labels,
            boxes: boxes.map((r) => [r.width, r.height]),
            gap: bar.getBoundingClientRect().top - bottom,
          };
        });
        const L = m.labels,
          faults = [];
        if (L.length < (role === 'doctor' ? 3 : 4)) faults.push(`chỉ có ${L.length} tab`);
        if (L[0].left < MIN_SIDE(width) || width - L.at(-1).right < MIN_SIDE(width))
          faults.push(`sát mép: trái ${L[0].left.toFixed(1)}, phải ${(width - L.at(-1).right).toFixed(1)}`);
        for (const x of L) {
          if (x.lines > x.want) faults.push(`"${x.name}" tự ngắt dòng`);
          if (x.cut) faults.push(`"${x.name}" bị cắt`);
        }
        L.forEach((x, i) => {
          if (i && x.left < L[i - 1].right) faults.push(`"${x.name}" chồng "${L[i - 1].name}"`);
        });
        m.boxes.forEach(([w, h], i) => {
          if (w < MIN_TOUCH || h < MIN_TOUCH) faults.push(`"${L[i].name}" vùng chạm ${w.toFixed(0)} × ${h.toFixed(0)}`);
        });
        if (m.gap < 0) faults.push(`thanh tab che nội dung cuối ${(-m.gap).toFixed(0)} px`);
        n++;
        if (faults.length) bad++;
        console.log(
          `${faults.length ? 'LỖI' : 'ĐẠT'} ${role} ${width} × ${height}${faults.length ? ': ' + faults.join('; ') : ''}`,
        );
      }
      if (p.errors.length) {
        bad++;
        console.log('LỖI', role, p.errors[0]);
      }
      await ctx.close();
    }),
  );
  await b.close();
  s.close();
  console.log(`Đã kiểm ${n} lượt, ${bad} lỗi.`);
  process.exit(bad || n !== 12 ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
