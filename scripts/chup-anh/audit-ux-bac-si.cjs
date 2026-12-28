// Kiểm thử thăm dò độc lập, dùng dữ liệu demo cục bộ. Không chạy trong CI.
// CHROMIUM_PATH=... node scripts/chup-anh/audit-ux-bac-si.cjs <thư mục web> <thư mục kết quả> routes|matrix|tasks|stress
const fs = require('node:fs');
const path = require('node:path');
const { open, serve, pw, KEY } = require('../chung/lib-ba-vai-tro.cjs');
const seed = require('../chung/du-lieu-ho-so-vet.cjs')('2026-12-22');
const [web, dest, mode] = process.argv.slice(2);
const rows = [];
fs.mkdirSync(dest, { recursive: true });
const save = () => fs.writeFileSync(path.join(dest, mode + '.json'), JSON.stringify(rows, null, 2));
async function run() {
  const server = await serve(path.resolve(web));
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const { page, go, ctx } = await open(browser, server.base, 'doctor', { width: 1366, height: 768, seed });
    page.setDefaultTimeout(4500);
    const db = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
    const img = db.images.find((i) => i.id === 'IMG9103');
    img.independentArea = { areaCm2: 6, method: 'Thước đo trên vết thương', date: '2026-12-22', by: 'u-bs1' };
    async function load(d) {
      await page.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [KEY, d]);
    }
    await load(db);
    async function snapshot(id, extra = {}, shot = true) {
      await page.evaluate(() => document.fonts.ready);
      const state = await page.evaluate(
        (codes) => {
          const visible = (e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0;
          const body = document.body.innerText.replace(/\u00a0/g, ' ');
          const surface = [
            body,
            ...Array.from(document.querySelectorAll('[aria-label],[title],input,textarea,[alt]'), (e) =>
              [e.getAttribute('aria-label'), e.title, e.alt, e.value, e.placeholder].join(' '),
            ),
          ]
            .join('\n')
            .replace(/\s+/g, ' ');
          const patientCodeVisible =
            codes.some((code) => code && surface.includes(code)) ||
            /mã hồ sơ|nhập mã bệnh nhân|kiểm tra mã BN/i.test(surface);
          const buttons = [...document.querySelectorAll('[role="button"],button,[role="radio"],[role="tab"]')].filter(
            visible,
          );
          return {
            patientCodeVisible,
            url: location.pathname + location.search,
            viewport: [innerWidth, innerHeight],
            summary: body.slice(0, 600),
            tail: body.slice(-230),
            overflow: document.documentElement.scrollWidth - innerWidth,
            controls: buttons.length,
            small: buttons
              .filter((e) => {
                const r = e.getBoundingClientRect();
                return r.width < 24 || r.height < 24;
              })
              .map((e) => (e.ariaLabel || e.textContent).slice(0, 85))
              .slice(0, 12),
            missingName: buttons.filter((e) => !(e.ariaLabel || e.innerText || '').trim()).length,
            woundCodes: [...new Set(body.match(/\bVT\d+\b/g) || [])],
            inputs: [...document.querySelectorAll('input,textarea')].filter(visible).map((e) => e.placeholder),
          };
        },
        db.patients.map((p) => p.code),
      );
      if (shot) await page.screenshot({ path: path.join(dest, id + '.jpg'), type: 'jpeg', quality: 65 });
      rows.push({ id, ...extra, ...state, shot: shot ? id + '.jpg' : null });
      save();
    }
    if (mode === 'routes') {
      const ev = db.evaluations.find((e) =>
        db.patients.some(
          (p) => p.doctorId === 'u-bs1' && p.id === db.wounds.find((w) => w.id === e.woundId)?.patientId,
        ),
      );
      const session = db.sessions.find((s) => db.patients.some((p) => p.doctorId === 'u-bs1' && p.id === s.patientId));
      const routes = [
        '/doctor',
        '/doctor/patients',
        '/doctor/images',
        '/doctor/evaluations',
        '/doctor/devices',
        '/doctor/account',
        '/doctor/dataset',
        '/notifications',
        '/patients/new',
        '/patients/p-3',
        '/patient-info?id=p-3&from=edit',
        '/patient-edit/p-3',
        '/wound-new/p-3',
        '/wounds/w-3',
        '/wounds/w-3?the=danh-gia',
        '/wounds/w-3?the=phac-do',
        '/wound-edit/w-3',
        '/wound-cause/w-3',
        '/capture?bn=p-3',
        '/new-capture?bn=p-3',
        '/guided-capture?woundId=w-3',
        '/images/IMG9103',
        '/compare/w-3',
        '/wound-history/w-3',
        '/wound-history/w-3/anh/IMG9103',
        '/wound-history/w-3/ban-ghi/IMG9103?loai=photo',
        '/wound-history/w-3/dot-dieu-tri',
        '/measurements/IMG9103',
        '/evaluate/w-3',
        '/new-evaluation/w-3',
        '/evaluations/' + ev?.id,
        '/wound-assessments/w-3',
        '/visits/V-S?patientId=p-3',
        '/plan/p-3?woundId=w-3',
        '/plan-detail/pr-3',
        '/reports/r-93',
        '/devices',
        '/devices/' + db.devices[0]?.id,
        '/session-detail/' + session?.sessionId,
        '/criteria-survey',
        '/experience-survey',
        '/help',
        '/onboarding?review=1',
        '/terms',
        '/compliance',
        '/dept-templates',
        '/dept-template-edit',
        '/dept-assess/w-3',
        '/device-diagnostics',
        '/patients/not-found',
        '/doctor/images?scanned=p-3',
        '/register',
        '/activate',
      ];
      for (const [i, r] of routes.entries()) {
        await go(r);
        await snapshot('R' + String(i + 1).padStart(2, '0'), { requested: r });
      }
    }
    if (mode === 'matrix') {
      for (const [w, h] of [
        [1280, 720],
        [1366, 768],
        [1440, 900],
        [1536, 864],
        [1920, 1080],
        [2560, 1440],
        [768, 1024],
        [390, 844],
        [320, 568],
      ]) {
        await page.setViewportSize({ width: w, height: h });
        for (const screen of ['patients', 'images', 'evaluations', 'devices']) {
          await go('/doctor/' + screen);
          for (const z of [1, 1.25, 1.5, 2]) {
            await page.evaluate(async (z) => {
              document.documentElement.style.zoom = z;
              await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            }, z);
            await snapshot(
              [screen, w, z].join('-'),
              { w, h, z },
              screen === 'patients' && [1366, 1920, 390].includes(w) && [1, 2].includes(z),
            );
          }
        }
      }
    }
    if (mode === 'tasks') {
      const btn = (name) => page.getByRole('button', { name, exact: true }).last();
      const photo = '/doctor/images?scanned=p-3';
      for (const n of [1, 3, 10, 20]) {
        const d = structuredClone(db),
          source = d.wounds.find((w) => w.id === 'w-3');
        d.wounds = d.wounds.filter((w) => w.patientId !== 'p-3');
        for (let i = 0; i < n; i++)
          d.wounds.push({
            ...source,
            id: 'ux-w-' + i,
            code: 'VT' + (91 + i),
            startDate: '2026-12-' + String(i + 1).padStart(2, '0'),
            location:
              i < 3 ? source.location : i === 3 ? '' : source.location + ' ' + 'vùng sát bờ ngoài '.repeat(8) + i,
            locationCode: i === 3 ? undefined : source.locationCode,
          });
        await load(d);
        await go('/capture?bn=p-3');
        const radios = page.getByRole('radio');
        const names = await radios.evaluateAll((nodes) => nodes.map((e) => e.getAttribute('aria-label')));
        const enabledBefore = await btn('Chụp vết thương này').isEnabled();
        await radios.first().click();
        await snapshot('wounds-' + n, {
          n,
          names,
          enabledBefore,
          enabledAfter: await btn('Chụp vết thương này').isEnabled(),
        });
      }
      const d = structuredClone(db),
        pt = d.patients.find((p) => p.id === 'p-3');
      for (let i = 0; i < 1000; i++)
        d.patients.push({
          ...pt,
          id: 'ux-p-' + i,
          name: 'Nguyễn Hoàng Minh '.repeat(4).trim(),
          code: 'DEMO-HOSPITAL-' + String(i).padStart(12, '0'),
          deviceId: undefined,
        });
      await load(d);
      await go('/doctor/patients');
      await snapshot('volume', { added: 1000 });
      await btn('Trang sau').click();
      await snapshot('volume-page2');
      const cards = page.locator('[data-testid^="the-bn-"]');
      const targets = await cards.evaluateAll((ns) => ns.slice(0, 12).map((e) => e.getAttribute('data-testid')));
      for (const [i, target] of targets.entries()) {
        await page.getByTestId(target).click();
        await page.waitForURL(/\/patients\//);
        await page.getByTestId('thong-tin-ca-nhan').waitFor();
        const patientId = target.slice('the-bn-'.length);
        const matches = decodeURIComponent(new URL(page.url()).pathname) === '/patients/' + patientId;
        await page.goBack();
        await cards.first().waitFor();
        rows.push({ id: 'shift-' + i, patientId, matches, page: await page.getByTestId('phan-trang').innerText() });
        save();
        if (!(await page.getByTestId(targets[Math.min(i + 1, targets.length - 1)]).count()))
          await btn('Trang sau').click();
      }
      await load(db);
      await go(photo);
      const tabs = page.getByTestId('bo-loc-nhanh').getByRole('tab');
      await tabs.last().click();
      await snapshot('filter-before', { selected: await tabs.last().getAttribute('aria-selected') });
      const tile = page.locator('[data-testid^="anh-IMG"]').first();
      if (await tile.count()) {
        await tile.click();
        await page.waitForURL(/\/(anh|images)\//);
        await snapshot('photo-detail');
        await page.goBack();
        await tabs.first().waitFor();
        await snapshot('filter-back', { selected: await tabs.last().getAttribute('aria-selected') });
      }
      await page.reload();
      await tabs.first().waitFor();
      await snapshot('filter-refresh', { selected: await tabs.last().getAttribute('aria-selected') });
      for (const screen of ['patients', 'images', 'evaluations', 'devices']) {
        await go('/doctor/' + screen);
        await page.getByTestId('nut-loc').click();
        await snapshot('modal-' + screen);
        await page.keyboard.press('Tab');
        await snapshot(
          'tab-' + screen,
          {
            focus: await page.evaluate(() => [
              document.activeElement?.tagName,
              document.activeElement?.getAttribute('aria-label'),
              document.activeElement?.textContent?.slice(0, 60),
            ]),
          },
          false,
        );
      }
      await go('/doctor/devices');
      const q = page.getByRole('textbox').first();
      await q.fill('ZZZZ-no-match');
      await snapshot('no-device');
      await q.fill('tb001');
      await snapshot('device-search');
      await ctx.setOffline(true);
      await q.fill('ZZ4');
      await snapshot('offline-local');
      await ctx.setOffline(false);
      await go('/wound-edit/w-3');
      const edit = page.locator('input[value="mu bàn tay"]');
      await edit.fill('Mô tả đang soạn');
      await page.goBack();
      await snapshot('edit-back');
      await go('/wound-edit/w-3');
      await snapshot('edit-reopen', { restored: await page.locator('input[value="Mô tả đang soạn"]').count() });
    }
    if (mode === 'stress') {
      const d = structuredClone(db),
        w = d.wounds.find((x) => x.id === 'w-3');
      const long = 'Vùng sát bờ ngoài '.repeat(10);
      w.location = 'Chi trên · Bàn tay · Trái · ' + long;
      d.patients.find((x) => x.id === 'p-3').code = 'HOSPITAL-DEMO-0000000000000000000081';
      await load(d);
      await page.setViewportSize({ width: 320, height: 568 });
      await go('/capture?bn=p-3');
      await snapshot('long-picker', {
        expected: long.trim(),
        inText: (await page.locator('body').innerText()).includes(long.trim()),
      });
      await page.getByRole('radio').first().dblclick();
      await snapshot('double-select', { checked: await page.locator('[role="radio"][aria-checked="true"]').count() });
      const empty = structuredClone(db);
      empty.patients = [];
      empty.wounds = [];
      empty.images = [];
      empty.evaluations = [];
      await load(empty);
      await go('/doctor/patients');
      await snapshot('empty-list');
      const noSite = structuredClone(db);
      Object.assign(
        noSite.wounds.find((w) => w.id === 'w-3'),
        { location: null, locationCode: undefined },
      );
      await load(noSite);
      await go('/capture?bn=p-3');
      await snapshot('missing-location', {
        canReview: await page.getByText('Xem lại hồ sơ', { exact: true }).isVisible(),
      });
      for (const value of [null, undefined]) {
        const legacy = structuredClone(db);
        legacy.wounds.find((x) => x.id === 'w-3').location = value;
        await load(legacy);
        await go('/capture?bn=p-3');
        await snapshot('legacy-' + String(value), { runtime: [...page.errors] });
      }
    }
    rows.push({ id: 'runtime', errors: page.errors });
    save();
    const leaks = rows.filter((row) => row.patientCodeVisible).map((row) => row.id);
    if (leaks.length) throw new Error('Còn mã hồ sơ hoặc yêu cầu nhập mã tại ' + leaks.join(', '));
  } finally {
    await browser.close();
    server.close();
  }
}
run().catch((e) => {
  rows.push({ id: 'interrupted', error: String(e) });
  save();
  console.error(e);
  process.exitCode = 1;
});
