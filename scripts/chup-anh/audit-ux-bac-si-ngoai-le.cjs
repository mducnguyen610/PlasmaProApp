// CHROMIUM_PATH=... node scripts/chup-anh/audit-ux-bac-si-ngoai-le.cjs <thư mục web> <kết quả>
// Mô tả hành vi trên dữ liệu tổng hợp, không ghi hồ sơ thật. Ngoài CI bắt buộc.
const { open, serve, pw, KEY } = require('../chung/lib-ba-vai-tro.cjs');
const path = require('node:path'),
  fs = require('node:fs');
const [web, out] = process.argv.slice(2),
  rows = [];
async function run() {
  const server = await serve(path.resolve(web)),
    b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const {
      page: p,
      go,
      ctx,
    } = await open(b, server.base, 'doctor', {
      width: 1366,
      height: 768,
      seed: require('../chung/du-lieu-ho-so-vet.cjs')('2026-12-22'),
    });
    p.setDefaultTimeout(6000);
    const original = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
    const load = (d) => p.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [KEY, d]);
    async function record(id, details) {
      rows.push({ id, ...details });
      await p.screenshot({ path: path.join(out, id + '.jpg'), type: 'jpeg', quality: 65 });
      fs.writeFileSync(path.join(out, 'edges.json'), JSON.stringify(rows, null, 2));
    }
    const independent = structuredClone(original);
    independent.patients.find((x) => x.id === 'p-3').identity = 'code_only';
    await load(independent);
    await go('/patient-info?id=p-3&from=edit');
    await record('age-form', { text: await p.locator('body').innerText() });
    await go('/wound-history/w-3/ban-ghi/IMG9103?loai=anh');
    await record('history-record', { text: await p.locator('body').innerText() });
    for (const tab of ['patients', 'devices', 'images', 'evaluations']) {
      await go('/doctor/' + tab);
      await p.getByTestId('nut-loc').click();
      const panel = p.getByTestId('bang-loc');
      await panel.waitFor();
      await panel.evaluate(async (el) => {
        await Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished));
      });
      await p.waitForFunction(() => {
        const e = document.querySelector('[data-testid="bang-loc"]');
        if (!e) return false;
        const r = e.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight + 1;
      });
      await p
        .waitForFunction(
          () => !!document.activeElement?.closest('[aria-modal="true"],[role="dialog"]'),
          {},
          { timeout: 1500 },
        )
        .catch(() => {});
      const sequence = [];
      for (let i = 0; i < 6; i++) {
        await p.keyboard.press('Tab');
        sequence.push(
          await panel.evaluate((el) => ({
            inside: el.contains(document.activeElement),
            modal: !!document.activeElement?.closest('[aria-modal="true"],[role="dialog"]'),
            target:
              document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.slice(0, 40),
          })),
        );
      }
      await p.screenshot({ path: path.join(out, 'open-' + tab + '.jpg'), type: 'jpeg', quality: 65 });
      await p.keyboard.press('Escape');
      await record('keyboard-' + tab, { sequence, closed: !(await panel.isVisible()) });
    }
    await load(original);
    await go('/doctor/images?scanned=p-3');
    await p.getByTestId('nut-loc').click();
    await p.getByTestId('loc-wound').click();
    await p.getByRole('radio', { name: /Bàn tay trái/ }).click();
    const apply = p.getByRole('button', { name: 'Áp dụng', exact: true });
    await apply.click();
    const chip = p.getByTestId('loc-chip-wound');
    await chip.waitFor();
    await record('wound-filter-on', {
      label: await chip.innerText(),
      count: await p.getByTestId('dem-anh').innerText(),
    });
    await p.locator('[data-testid^="anh-IMG"]').first().click();
    await p.waitForURL(/\/anh\//);
    await p.goBack();
    await chip.waitFor();
    const fromBack = await chip.innerText();
    await p.reload();
    await p.getByTestId('nut-loc').waitFor();
    await record('wound-filter-refresh', {
      fromBack,
      afterRefresh: await chip.count(),
      scope: await p.getByTestId('bo-loc-benh-nhan').innerText(),
      text: await p.locator('body').innerText(),
    });
    const d = structuredClone(original);
    const r = d.reports.find((x) => x.id === 'r-93');
    r.content = 'Ghi nhận thử tại mặt ngoài. '.repeat(50).trim();
    await load(d);
    await go('/reports/r-93');
    await record('long-description', {
      length: r.content.length,
      hasFull: (await p.locator('body').innerText()).includes(r.content),
    });
    const im = d.images.find((x) => x.id === 'IMG9103');
    im.source = 'camera';
    im.uri = server.base + '/audit-image-absent.jpg';
    delete im.demoAsset;
    await p.route('**/audit-image-absent.jpg', (route) => route.fulfill({ status: 404, body: '' }));
    await load(d);
    await go('/images/IMG9103');
    await record('image-error', { text: await p.locator('body').innerText() });
    const other = await ctx.newPage();
    await other.goto(server.base + '/patients/p-3');
    await other.getByTestId('thong-tin-ca-nhan').waitFor();
    await go('/patients/p-1');
    await record('two-tabs', { first: p.url().split(server.base)[1], second: other.url().split(server.base)[1] });
    await other.close();
    const large = structuredClone(original),
      source = large.patients.find((p) => p.id === 'p-3');
    for (let i = 0; i < 100; i++)
      large.patients.push({ ...source, id: 'page-' + i, code: 'DEMO-' + String(i).padStart(3, '0') });
    await load(large);
    await go('/doctor/patients');
    await p.getByRole('button', { name: 'Trang sau', exact: true }).click();
    await p.getByText(/Trang.2\//).waitFor();
    const first = p.locator('[data-testid^="the-bn-"]').first();
    await record('page-change', {
      first: await first.getAttribute('data-testid'),
      box: await first.boundingBox(),
      height: await p.evaluate(() => innerHeight),
    });
    await load(original);
    await go('/wounds/w-3');
    await go('/wound-edit/w-3');
    const edit = p.locator('input[value="mu bàn tay"]');
    await edit.click();
    await edit.fill('Mô tả đang soạn');
    let warned = false;
    p.once('dialog', async (dialog) => {
      warned = dialog.type() === 'beforeunload';
      await dialog.dismiss();
    });
    await p.goBack({ timeout: 3000 }).catch((error) => {
      if (!warned) throw error;
    });
    if (!warned) await p.goForward();
    const value = await p.locator('input[placeholder="Ví dụ cách mắt cá 3 cm"]').inputValue();
    await record('lost-edit', { warned, value });
    await p.locator('input[placeholder="Ví dụ cách mắt cá 3 cm"]').fill('mu bàn tay');
    await p.evaluate(() => localStorage.removeItem('plasmapro.session.v1'));
    await go('/patients/p-3');
    await record('session-cleared', {
      route: p.url().split(server.base)[1],
      body: (await p.locator('body').innerText()).slice(0, 260),
    });
  } finally {
    await b.close();
    server.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
