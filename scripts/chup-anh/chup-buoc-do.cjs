// Chạy luồng chụp của bác sĩ qua từng bước (đặc biệt Kiểm chứng, số đo thủ công, Đánh giá, Xem lại) và phiếu đánh giá
// có vị trí lúc đánh giá khác vị trí hiện tại; chụp ảnh từng màn (đầu màn và các lần cuộn) và ghi chữ hiển thị .txt để rà chữ.
// Camera giả (y4m), dữ liệu scripts/chung/du-lieu-ho-so-vet.cjs (luồng chụp) và du-lieu-vung-mo.cjs (phiếu), khung 390 x 844.
// node scripts/chup-anh/chup-buoc-do.cjs <baseURL> <thư mục ảnh> <thư mục media có wound.y4m>
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seedHsv = require('../chung/du-lieu-ho-so-vet.cjs');
const seedVm = require('../chung/du-lieu-vung-mo.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './anh-buoc-do';
const MEDIA = process.argv[4] || '/tmp/media';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = '2026-12-10';
const NOW = new Date('2026-12-10T09:30:00.000Z');

async function session(b) {
  const ctx = await b.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    locale: 'vi-VN',
    permissions: ['camera'],
  });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (u, t = 1800) => {
    await p.goto(BASE + u);
    await p.waitForTimeout(t);
  };
  const patch = (src) =>
    p.evaluate(
      ([k, s]) => {
        const d = JSON.parse(localStorage.getItem(k));
        localStorage.setItem(k, JSON.stringify(new Function('d', s)(d)));
      },
      [KEY, src],
    );
  await go('/', 800);
  await p.evaluate(() => localStorage.clear());
  await go('/', 1000);
  await require('../chung/chon-vai-tro.cjs')(p, 'bacsi');
  const skip = p.getByText('Bỏ qua');
  if (await skip.count()) {
    await skip.first().click();
    await p.waitForTimeout(500);
  }
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const btn = (name) => vis(p.getByRole('button', { name, exact: true })).last();
  const hasBtn = async (name) => (await vis(p.getByRole('button', { name, exact: true })).count()) > 0;
  const click = async (l, t = 450) => {
    await l.click();
    await p.waitForTimeout(t);
  };
  const tap = async (id, fx, fy) => {
    const box = await vis(p.locator(`[data-testid="${id}"]`))
      .last()
      .boundingBox();
    await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    await p.waitForTimeout(350);
  };
  const radio = (name) => vis(p.getByRole('radio', { name, exact: true })).first();
  let n = 0;
  const shot = async (prefix, label, scrolls = 3) => {
    n += 1;
    const name = `${prefix}-${String(n).padStart(2, '0')}-${label}`;
    await p.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelectorAll('*').forEach((e) => {
        if (e.scrollTop) e.scrollTop = 0;
      });
    });
    await p.waitForTimeout(250);
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    fs.writeFileSync(path.join(OUT, `${name}.txt`), await p.evaluate(() => document.body.innerText));
    for (let i = 1; i <= scrolls; i++) {
      const before = await p.evaluate(() =>
        [...document.querySelectorAll('*')].reduce((a, e) => a + e.scrollTop, window.scrollY),
      );
      await p.mouse.move(195, 500);
      await p.mouse.wheel(0, 650);
      await p.waitForTimeout(450);
      const after = await p.evaluate(() =>
        [...document.querySelectorAll('*')].reduce((a, e) => a + e.scrollTop, window.scrollY),
      );
      if (after === before) break;
      await p.screenshot({ path: path.join(OUT, `${name}-cuon${i}.png`) });
    }
    await p.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelectorAll('*').forEach((e) => {
        if (e.scrollTop) e.scrollTop = 0;
      });
    });
    await p.waitForTimeout(200);
  };
  const ADV = /^(Tiếp|Xác nhận|Dùng ảnh|Tiếp tục|Bỏ qua)/;
  const canAdv = async () => (await vis(p.getByRole('button', { name: ADV })).count()) > 0;
  const adv = async (t = 700) => {
    await vis(p.getByRole('button', { name: ADV }))
      .last()
      .click();
    await p.waitForTimeout(t);
  };
  const stepName = async () =>
    (
      (await vis(p.locator('[data-testid="ten-buoc"]'))
        .last()
        .innerText()
        .catch(() => '')) || ''
    ).trim();
  return { p, ctx, go, patch, has, btn, hasBtn, click, tap, radio, shot, stepName, vis, adv, canAdv };
}

/** Đi qua luồng chụp; fit: 'within' hoặc 'beyond'. */
async function walk(b, prefix, fit) {
  const s = await session(b);
  const { p } = s;
  await s.patch(seedHsv(TODAY));
  await s.go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2000);
  const slug = (t) =>
    t
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  const done = new Set();
  for (let i = 0; i < 24; i++) {
    const st = await s.stepName();
    console.log(prefix, i, st);
    if (await s.hasBtn('Mở camera')) {
      await s.shot(prefix, 'chup-anh', 0);
      await s.click(s.btn('Mở camera'), 1500);
      let on = false;
      for (let k = 0; k < 30 && !on; k++) {
        await p.waitForTimeout(500);
        on = (await s.vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()) > 0;
      }
      await s.click(s.btn('Chụp ảnh'), 3500);
      continue;
    }
    if (st === 'Nhập diện tích thủ công') {
      await s.shot(prefix, 'so-do-thu-cong');
      await p.getByLabel(/Diện tích toàn vết/).fill(fit === 'beyond' ? '5,5' : '7,5');
      await p.waitForTimeout(200);
      await s.click(s.radio('Thước đo trên vết thương'), 250);
      const ind = s.vis(p.getByRole('checkbox', { name: /kết quả đo độc lập toàn vết/ }));
      if (await ind.count()) await s.click(ind.first(), 250);
      await s.click(s.btn('Lưu số đo'), 600);
      done.add('manual');
      continue;
    }
    if ((await s.has(`khung-${fit}`)) && !done.has('fit')) {
      await s.shot(prefix, 'kiem-tra-anh');
      await s.click(s.vis(p.locator(`[data-testid="khung-${fit}"]`)).last(), 400);
      await s.shot(prefix, 'kiem-tra-anh-da-chon');
      done.add('fit');
      if (await s.hasBtn('Dùng ảnh này')) await s.click(s.btn('Dùng ảnh này'), 800);
      else if (await s.canAdv()) await s.adv();
      continue;
    }
    if ((await s.hasBtn('Lưu ảnh')) && fit === 'beyond' && !done.has('keep')) {
      done.add('keep');
      await s.shot(prefix, 'vuot-khung-luu-anh');
      await s.click(s.btn('Lưu ảnh'), 900);
      continue;
    }
    if (await s.hasBtn('Giữ ảnh một phần')) {
      await s.shot(prefix, 'vuot-khung');
      await s.click(s.btn('Giữ ảnh một phần'), 700);
      continue;
    }
    if ((await s.has('anh-chon-vet')) && !done.has('target')) {
      await s.tap('anh-chon-vet', 0.47, 0.52);
      await s.shot(prefix, 'chon-vet');
      done.add('target');
      await s.adv();
      continue;
    }
    if ((await s.has('anh-huong-dau')) && !done.has('head')) {
      await s.tap('anh-huong-dau', 0.5, 0.08);
      await s.shot(prefix, 'huong-dau');
      done.add('head');
      await s.adv();
      continue;
    }
    if (await s.hasBtn('Xác nhận đường viền')) {
      await s.shot(prefix, 'duong-vien');
      await s.click(s.btn('Xác nhận đường viền'), 700);
      continue;
    }
    if ((await s.has('buoc-vung-mo')) && !done.has('tissue')) {
      await s.shot(prefix, 'vung-mo');
      done.add('tissue');
      await s.adv();
      continue;
    }
    if ((await s.has('anh-duong-dai')) && (await s.hasBtn('Xác nhận chiều dài'))) {
      await s.tap('anh-duong-dai', 0.33, 0.52);
      await s.tap('anh-duong-dai', 0.62, 0.52);
      await s.shot(prefix, 'chieu-dai');
      await s.click(s.btn('Xác nhận chiều dài'), 700);
      continue;
    }
    if ((await s.has('anh-duong-rong')) && (await s.hasBtn('Xác nhận chiều rộng'))) {
      await s.tap('anh-duong-rong', 0.47, 0.38);
      await s.tap('anh-duong-rong', 0.47, 0.66);
      await s.shot(prefix, 'chieu-rong');
      await s.click(s.btn('Xác nhận chiều rộng'), 700);
      continue;
    }
    if (st === 'Kiểm chứng') {
      if (!done.has('manual')) {
        await s.shot(prefix, 'kiem-chung');
        await s.click(s.vis(p.getByRole('button', { name: /^(Ghi|Sửa) số đo thủ công$/ })).last(), 600);
        continue;
      }
      await s.shot(prefix, 'kiem-chung-co-so-do');
      await s.adv(800);
      continue;
    }
    if (st === 'Đánh giá') {
      await s.shot(prefix, 'danh-gia');
      // Điền phiếu: mở từng dòng "Chọn mức" và chọn lựa chọn đầu; chụp một dòng đang mở.
      for (let k = 0; k < 24; k++) {
        const row = s.vis(p.getByText('Chọn mức', { exact: true })).first();
        if (!(await row.count())) break;
        await row.scrollIntoViewIfNeeded();
        await row.click();
        await p.waitForTimeout(350);
        if (k === 0) await s.shot(prefix, 'danh-gia-mo-dong', 0);
        const opt = s
          .vis(p.locator('[role="radio"]:not([aria-checked="true"]), [role="checkbox"]:not([aria-checked="true"])'))
          .first();
        if (await opt.count()) {
          await opt.scrollIntoViewIfNeeded();
          await opt.click();
          await p.waitForTimeout(300);
        }
        const ok = s.vis(p.getByRole('button', { name: /^(Xong|Đóng|Lưu)$/ }));
        if (await ok.count()) {
          await ok.last().click();
          await p.waitForTimeout(250);
        }
      }
      await s.shot(prefix, 'danh-gia-da-dien');
      if (await s.canAdv()) {
        await s.adv(900);
      }
      if ((await s.stepName()) === 'Đánh giá') {
        await s.shot(prefix, 'danh-gia-chua-qua');
        break;
      }
      continue;
    }
    if (st === 'Xem lại') {
      await s.shot(prefix, 'xem-lai', 5);
      break;
    }
    if (await s.canAdv()) {
      await s.shot(prefix, slug(st || 'buoc'));
      await s.adv();
      continue;
    }
    await s.shot(prefix, 'dung-' + slug(st || 'khong-ro'));
    break;
  }
  await s.ctx.close();
}

/** Phiếu đánh giá có vị trí lúc đánh giá khác vị trí hiện tại của vết (vết đã sửa vị trí sau khi đánh giá). */
async function evalLocation(b) {
  const s = await session(b);
  await s.patch(seedVm());
  // Phiếu mẫu chưa có ảnh chụp ngữ cảnh lúc đánh giá: gắn snapshot với vị trí lúc đó (bằng vị trí hiện tại của vết).
  await s.patch(`const e = d.evaluations.find((x) => x.id === 'e-lk-1'); const w = d.wounds.find((x) => x.id === e.woundId);
    e.snapshot = e.snapshot || { location: w.location, detection: null, aiAreaCm2: null, aiAreaStatus: 'unavailable', referenceAreaCm2: null, referenceMethod: null, verification: null, imageSource: null, captureProfile: null };
    e.snapshot.location = w.location; return d;`);
  await s.go('/evaluations/e-lk-1', 2000);
  await s.shot('P', 'phieu-cung-vi-tri', 4);
  // Sau khi đánh giá, bác sĩ sửa vị trí vết: vị trí lúc đánh giá khác vị trí hiện tại.
  await s.patch(`const e = d.evaluations.find((x) => x.id === 'e-lk-1'); const w = d.wounds.find((x) => x.id === e.woundId);
    w.location = 'Chi dưới · Mắt cá · Trái'; w.locationCode = undefined; return d;`);
  await s.go('/evaluations/e-lk-1', 2000);
  await s.shot('P', 'phieu-vi-tri-khac', 4);
  await s.ctx.close();
}

(async () => {
  const b = await chromium.launch({
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`,
    ],
  });
  await walk(b, 'A', 'within');
  await walk(b, 'B', 'beyond');
  await evalLocation(b);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
