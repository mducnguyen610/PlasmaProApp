// Hồi quy bố cục Bệnh nhân và Quản trị viên trên bản web tĩnh: mọi màn, 5 cỡ khung, cỡ chữ 100, 115 và 130 %.
// node scripts/kiem-thu/kiem-thu-ba-vai-tro-bo-cuc.cjs <thư mục web> [vai trò] [chỉ các khung, ví dụ 320x568] [thư mục ảnh lỗi]
// Cỡ chữ lớn được mô phỏng bằng CSS, không thay cho kiểm thử trên điện thoại thật.
const path = require('path');
const { pw, serve, open } = require('../chung/lib-ba-vai-tro.cjs');
const [WEB, ROLES = 'patient,admin', SIZES = '320x568,360x800,390x844,414x896,430x932', OUT] = process.argv.slice(2);
const SCALES = [1, 1.15, 1.3];

/** Chạy trong trang: trả danh sách lỗi bố cục của màn đang hiện. */
function audit(scale) {
  const bad = [];
  const W = innerWidth,
    H = innerHeight;
  const seen = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const name = (e) =>
    (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.dataset.testid || e.tagName)
      .replace(/\s+/g, ' ')
      .slice(0, 50);
  const hidden = (e) => e.closest('[aria-hidden="true"]');
  const scrollers = [...document.querySelectorAll('div')].filter(
    (e) =>
      seen(e) && !hidden(e) && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1,
  );
  const inHScroll = (e) => {
    for (let p = e.parentElement; p; p = p.parentElement)
      if (
        /auto|scroll/.test(getComputedStyle(p).overflowX) &&
        p.scrollWidth > p.clientWidth + 1 &&
        getComputedStyle(p).overflowY !== 'auto'
      )
        return true;
    return false;
  };
  if (document.documentElement.scrollWidth > W + 1) bad.push('trang tràn ngang');
  const texts = [...document.querySelectorAll('div,span,h1,h2,h3,label')].filter(
    (e) =>
      [...e.childNodes].some(
        (n) =>
          n.nodeType === 3 && n.textContent.trim() && !/^[\ue000-\uf8ff\u{f0000}-\u{fffff}]+$/u.test(n.textContent),
      ) &&
      seen(e) &&
      !hidden(e),
  );
  for (const e of texts) {
    const range = document.createRange();
    range.selectNodeContents(e);
    const r = range.getBoundingClientRect(),
      box = e.getBoundingClientRect(),
      cs = getComputedStyle(e);
    if (!inHScroll(e) && (r.right > W + 1 || r.left < -1)) bad.push('chữ ra ngoài màn: ' + name(e));
    if (r.width > box.width + 2 && cs.overflow === 'hidden' && cs.textOverflow !== 'ellipsis')
      bad.push('chữ bị cắt ngang: ' + name(e));
    if (parseFloat(cs.fontSize) < 13 * scale - 0.01 && !e.closest('svg'))
      bad.push(`chữ nhỏ ${cs.fontSize}: ` + name(e));
    // Từ bị ngắt giữa chừng (tiếng Việt chỉ được xuống dòng ở khoảng trắng).
    // Địa chỉ web không có khoảng trắng nên được phép ngắt.
    for (const n of e.childNodes)
      if (n.nodeType === 3 && !/https?:\/\//.test(n.textContent))
        for (const m of n.textContent.matchAll(/[\p{L}\p{N}]+/gu)) {
          const w = document.createRange();
          w.setStart(n, m.index);
          w.setEnd(n, m.index + m[0].length);
          const tops = new Set([...w.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top / 6)));
          if (tops.size > 1) bad.push(`ngắt giữa từ "${m[0]}": ` + name(e));
        }
    // Chữ tràn khỏi nút hoặc ô chứa có bo nền. Khoảng trắng cuối dòng được phép thò ra, rộng khoảng 0,3 cỡ chữ.
    const btn = e.closest('[role="button"],[role="tab"],[role="radio"]');
    if (btn) {
      const b = btn.getBoundingClientRect();
      if (
        r.right > b.right + 2 + parseFloat(cs.fontSize) * 0.3 ||
        r.left < b.left - 2 ||
        (cs.webkitLineClamp === 'none' ? r.bottom : box.bottom) > b.bottom + 3 ||
        r.top < b.top - 3
      )
        bad.push('chữ tràn nút: ' + name(btn));
    }
  }
  for (const e of document.querySelectorAll(
    '[role="button"],[role="tab"],[role="radio"],[role="checkbox"],[role="switch"],[role="link"],[role="menuitem"],input,textarea,a',
  )) {
    if (!seen(e) || hidden(e)) continue;
    const r = e.getBoundingClientRect();
    // Công tắc web nằm trong hàng chạm được; ô nhập kiểu checkbox do trình duyệt vẽ.
    if (e.matches('input[type="checkbox"],input[type="file"]') || e.closest('[role="switch"]') !== null) continue;
    if (Math.min(r.width, r.height) < 43.5)
      bad.push(`vùng chạm ${Math.round(r.width)}x${Math.round(r.height)}: ` + name(e));
  }
  // Tiêu đề không chạm biểu tượng ở thanh tiêu đề (nút 48 px, biểu tượng 24 px ở giữa).
  for (const bar of document.querySelectorAll('[data-testid="thanh-tieu-de"]')) {
    if (!seen(bar) || hidden(bar)) continue;
    const h = bar.querySelector('[role="heading"],h1,h2');
    if (!h) continue;
    const range = document.createRange();
    range.selectNodeContents(h);
    const t = range.getBoundingClientRect();
    for (const b of bar.querySelectorAll('[role="button"]')) {
      const r = b.getBoundingClientRect();
      if (
        Math.min(t.right, r.right - 12) - Math.max(t.left, r.left + 12) > 1 &&
        Math.min(t.bottom, r.bottom) - Math.max(t.top, r.top) > 1
      )
        bad.push('tiêu đề đè nút: ' + name(h) + ' | ' + name(b));
    }
  }
  // Tương phản chữ với nền gần nhất (nền đặc).
  const rgb = (c) => {
    const m = c.match(/[\d.]+/g).map(Number);
    return { c: m.slice(0, 3), a: m[3] ?? 1 };
  };
  const lum = (c) => {
    const [r, g, b] = c.map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const e of texts) {
    if (e.closest('[aria-disabled="true"]') || e.closest('svg')) continue;
    let bg = null,
      skip = false;
    for (let p = e; p && !bg; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.backgroundImage !== 'none') {
        skip = true;
        break;
      }
      const x = rgb(cs.backgroundColor);
      if (x.a > 0.95) bg = x.c;
      else if (x.a > 0) {
        skip = true;
        break;
      }
    }
    if (skip) continue;
    const cs = getComputedStyle(e),
      fg = rgb(cs.color).c,
      a = lum(fg),
      b = lum(bg || [255, 255, 255]);
    const k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      px = parseFloat(cs.fontSize);
    if (k < (px >= 24 || (px >= 18.66 && /Bold/i.test(cs.fontFamily)) ? 3 : 4.5) - 0.02)
      bad.push(`tương phản ${k.toFixed(2)}: ` + name(e));
  }
  // Cuộn hết đáy: chữ và nút cuối không nằm dưới thanh tab.
  const tab = [...document.querySelectorAll('[role="tablist"]')].filter(
    (e) => seen(e) && !hidden(e) && e.getBoundingClientRect().bottom > H - 60 && e.getBoundingClientRect().top > H / 2,
  )[0];
  for (const s of scrollers) s.scrollTop = s.scrollHeight;
  if (tab) {
    const top = tab.getBoundingClientRect().top;
    for (const s of scrollers)
      for (const e of texts)
        if (s.contains(e) && !tab.contains(e) && !s.contains(tab) && e.getBoundingClientRect().bottom > top + 1)
          bad.push('thanh tab che: ' + name(e));
  }
  for (const s of scrollers) s.scrollTop = 0;
  return [...new Set(bad)];
}
function enlarge(k) {
  const all = [...document.querySelectorAll('div,span,h1,h2,h3,label,input,textarea')].map((e) => {
    const c = getComputedStyle(e);
    return [e, parseFloat(c.fontSize), parseFloat(c.lineHeight)];
  });
  // Biểu tượng (font Ionicons) không đổi theo cỡ chữ hệ thống trong bản thử này.
  for (const [e, f, l] of all) {
    if (
      /ionicons|material|ion/i.test(getComputedStyle(e).fontFamily) &&
      !/Google/i.test(getComputedStyle(e).fontFamily)
    )
      continue;
    e.style.setProperty('font-size', f * k + 'px', 'important');
    if (l) e.style.setProperty('line-height', l * k + 'px', 'important');
  }
}

(async () => {
  if (OUT) require('fs').mkdirSync(OUT, { recursive: true });
  const srv = await serve(path.resolve(WEB));
  const b = await pw.chromium.launch();
  const jobs = [];
  for (const role of ROLES.split(',')) for (const s of SIZES.split(',')) jobs.push([role, ...s.split('x').map(Number)]);
  let checks = 0;
  const fails = [];
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      for (let job; (job = jobs.shift());) {
        const [role, w, h] = job;
        const { ctx, page, go, screens } = await open(b, srv.base, role, { width: w, height: h });
        for (const [name, url] of screens) {
          await go(url, 700);
          for (const k of SCALES) {
            if (k > 1) await page.evaluate(enlarge, k / SCALES[SCALES.indexOf(k) - 1]);
            await page.waitForTimeout(k > 1 ? 120 : 0);
            const bad = await page.evaluate(audit, k);
            checks++;
            for (const m of bad) fails.push(`${role} ${w} ${Math.round(k * 100)}% ${name}: ${m}`);
            if (OUT && bad.length)
              await page.screenshot({ path: path.join(OUT, `${name}-${w}-${Math.round(k * 100)}.png`) });
          }
        }
        for (const e of new Set(page.errors)) fails.push(`${role} ${w} lỗi trang: ${e}`);
        await ctx.close();
      }
    }),
  );
  await b.close();
  srv.close();
  fails.sort().forEach((f) => console.log('LỖI', f));
  console.log(`Đã kiểm ${checks} lượt màn, ${fails.length} lỗi.`);
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
