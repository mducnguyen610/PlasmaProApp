// node scripts/kiem-thu-danh-sach-bac-si.cjs http://localhost:8679 [thư mục ảnh]
// Chỉ chạy trên demo cục bộ. Tăng chữ CSS và thu khung nhìn để mô phỏng bàn phím trên web.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8679';
const out = process.argv[3];
// Kiểm tra cùng một vùng cuộn trên ScrollView và FlatList.
async function checkScrollFilters(p, route, shot) {
  const filter = p.getByTestId('nut-loc').last();
  const compact = p.getByTestId('loc-thu-gon');
  const floating = p.getByTestId('loc-nhanh-khi-cuon');
  const strip = p.getByTestId('bo-loc-nhanh');
  const selected = () => strip.getByRole('tab', { selected: true }).innerText();
  const before = await selected();
  const list = await filter.evaluateHandle(el => {
    while (el && getComputedStyle(el).overflowY !== 'auto') el = el.parentElement;
    return el;
  });
  const move = async y => {
    await list.evaluate((el, pos) => { el.scrollTop = pos; }, y);
    await p.waitForTimeout(220);
    assert.ok(Math.abs((await list.evaluate(el => el.scrollTop)) - y) <= 1, route + ' bị nhảy khi cuộn');
  };
  await move(200);
  await compact.waitFor();
  const box = await compact.boundingBox();
  assert.ok(box.width >= 44 && box.height >= 44);
  assert.equal(await floating.count(), 0);
  assert.equal(await compact.getAttribute('aria-label'), await filter.getAttribute('aria-label'));
  await move(194);
  assert.equal(await floating.count(), 0, 'Đổi hướng nhẹ làm hiện hàng lọc');
  await compact.click();
  await p.getByTestId('bang-loc').waitFor();
  await p.getByRole('button', { name: 'Áp dụng', exact: true }).last().click();
  await p.getByTestId('bang-loc').waitFor({ state: 'hidden' });
  assert.equal(await list.evaluate(el => el.scrollTop), 194, 'Áp dụng lại tiêu chí cũ phải giữ vị trí');
  await move(150);
  await floating.waitFor();
  assert.equal(await strip.count(), 1);
  assert.equal(await selected(), before);
  const head = await p.getByTestId('khung-tieu-de').last().boundingBox();
  assert.ok(Math.abs((await floating.boundingBox()).y - head.y - head.height) <= 1);
  await shot(route.split('/')[1] + '-loc-khi-cuon');
  await move(196);
  assert.equal(await floating.count(), 0);
  await move(0);
  assert.equal(await compact.count(), 0);
  assert.equal(await selected(), before);
  // Đổi tiêu chí từ giữa danh sách phải thấy kết quả đầu, kể cả khi vẫn còn nhiều hàng.
  await move(200);
  await compact.click();
  const sheet = p.getByTestId('bang-loc');
  const key = route === 'doctor/patients' ? 'sort' : 'range';
  await sheet.getByTestId('loc-' + key).click();
  await sheet.getByRole('radio').nth(1).click();
  await sheet.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await sheet.waitFor({ state: 'hidden' });
  await p.getByTestId('loc-chip-' + key).waitFor();
  await compact.waitFor({ state: 'detached' });
  assert.equal(await list.evaluate(el => el.scrollTop), 0, route + ' bỏ qua đầu danh sách sau khi lọc');
  await filter.click();
  await sheet.getByTestId('loc-dat-lai').click();
  await sheet.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await sheet.waitFor({ state: 'hidden' });
  await p.getByTestId('loc-chip-' + key).waitFor({ state: 'detached' });
  if (route === 'doctor/images') {
    await move(200);
    await move(150);
    await floating.waitFor();
    const original = p.viewportSize();
    for (const viewport of [{ width: 844, height: 390 }, original]) {
      await p.setViewportSize(viewport);
      await p.waitForTimeout(400);
      assert.equal(await floating.count(), 0, 'Hàng lọc che nút lọc khi album đổi số cột');
      assert.equal(await compact.count(), 0);
      assert.equal(await strip.count(), 1);
      await filter.click({ trial: true });
    }
  }
  await list.dispose();
}

async function check(browser, width) {
  const height = width === 320 ? 568 : 844;
  const p = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.setDefaultTimeout(9000);
  const go = async route => { await p.goto(base + route); await p.waitForTimeout(600); };
  const shot = async name => { if (out) await p.screenshot({ path: out + '/' + width + '-' + name + '.png' }); };
  try {
    await go('/');
    await require('./chon-vai-tro.cjs')(p, 'bacsi');
    await p.evaluate(() => {
      const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
      const doctorId = d.accounts.find(a => a.username === 'bacsi').id;
      // Đủ hàng ảnh để kiểm tra đổi hướng trên cả màn cao.
      const photo = d.images.find(x => x.demoAsset && !x.replacedBy);
      for (let i = 0; i < 8; i++) d.images.push({ ...photo, id: 'album-test-' + i });
      d.visits ??= [];
      d.evaluationDrafts = Array.from({ length: 9 }, (_, i) => {
        const n = [3, 1, 2][i % 3], patientId = 'p-' + n, woundId = 'w-' + n;
        const visitId = 'fixture-' + i, now = '2026-12-' + (19-i) + 'T03:22:00.000Z';
        d.visits.push({ patientId, id: visitId, startedAt: now, code: 'LK0' + (9-i) });
        return { id: 'dr' + i, evaluationId: 'ev' + i, patientId, woundId, doctorId, visitId, createdAt: now, updatedAt: now };
      });
      localStorage.setItem(key, JSON.stringify(d));
    });
    await go('/doctor/evaluations');
    const rows = p.locator('[data-testid^="danh-gia-nhap-"]');
    await rows.first().waitFor();
    assert.equal(await rows.count(), 9);
    await shot('nhap');
    await p.evaluate(() => {
      const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
      d.patients.find(x => x.id === 'p-3').code = 'BN-2026-1234567890';
      localStorage.setItem(key, JSON.stringify(d));
    });
    for (const route of ['doctor/evaluations','doctor/patients','doctor/images','doctor/devices','doctor','evaluate/w-3','wound-new/p-3','criteria-survey']) {
      await go('/' + route);
      await p.getByTestId('thanh-tieu-de').first().waitFor();
      if (['doctor/patients', 'doctor/images', 'doctor/evaluations'].includes(route)) await checkScrollFilters(p, route, shot);
      if (route === 'doctor') await p.getByTestId('mo-benh-nhan').waitFor();
      if (route === 'doctor/patients') {
        await p.getByRole('tab', { name: 'Bệnh nhân', exact: true }).waitFor();
        const header = p.getByTestId('khung-tieu-de').last();
        assert.match(await header.innerText(), /Bệnh\s+nhân/);
        const scroll = p.getByTestId('nut-loc').last().locator('xpath=ancestor::div').filter({visible:true});
        const moved = await scroll.evaluateAll(nodes => {
          const view = nodes.find(e => getComputedStyle(e).overflowY === 'auto' && e.scrollHeight > e.clientHeight);
          if (!view) return false;
          view.scrollTop = 80;
          return view.scrollTop > 1;
        });
        if (width === 320) assert.ok(moved, 'Cần cuộn danh sách để kiểm tra tiêu đề');
        await p.waitForTimeout(200);
        assert.deepEqual(await header.evaluate(e => {
          const s = getComputedStyle(e);
          return [s.boxShadow, s.borderBottomWidth];
        }), ['none', '0px']);
        await shot('benh-nhan-cuon');
        await p.getByTestId('nut-loc').last().scrollIntoViewIfNeeded();
      }
      if (route === 'doctor/evaluations') {
        assert.match(await rows.first().innerText(), /Hồ sơ tạo/);
        assert.doesNotMatch(await p.locator('body').innerText(), /BN-2026-1234567890/);
      }
      for (const scale of [1,1.15,1.3]) {
        const overflow = await p.evaluate(k => {
          const text = [...document.querySelectorAll('[dir="auto"],input,textarea')].filter(el => getComputedStyle(el).fontFamily.includes('GoogleSans'));
          for (const el of text) {
            const cs = getComputedStyle(el);
            el.dataset.originalSize ||= cs.fontSize;
            el.dataset.originalLine ||= cs.lineHeight;
            el.style.fontSize = parseFloat(el.dataset.originalSize)*k + 'px';
            if (el.dataset.originalLine !== 'normal') el.style.lineHeight = parseFloat(el.dataset.originalLine)*k + 'px';
          }
          if (!text.length) throw Error('Không tìm thấy chữ để phóng to');
          return text.filter(el => {
            const r = el.getBoundingClientRect();
            const strip = el.closest('[data-testid="bo-loc-nhanh"] [data-testid="tab-noi-dung"]');
            const scrollable = strip && getComputedStyle(strip).overflowX === 'auto' && strip.scrollWidth > strip.clientWidth;
            return r.width > 0 && ((!scrollable && (r.left < -1 || r.right > innerWidth+1)) ||
              (el.scrollWidth > el.clientWidth+2 && el.tagName === 'DIV'));
          }).map(el => el.innerText);
        }, scale);
        if (['doctor/evaluations','doctor/patients','doctor/images','doctor/devices'].includes(route)) {
          await p.waitForTimeout(300);
          const strip = p.getByTestId('bo-loc-nhanh');
          const tabs = strip.getByRole('tab');
          const n = route === 'doctor/patients' || route === 'doctor/devices' ? 4 : 2;
          assert.equal(await tabs.count(), n);
          const boxes = await tabs.evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON()));
          assert.ok(boxes.every(b => b.height >= 48 && b.width >= 44 && b.y === boxes[0].y));
          assert.ok(await strip.evaluate(el => el.getBoundingClientRect().right <= innerWidth));
          const list = strip.getByTestId('tab-noi-dung');
          const slides = await list.evaluate(el => el.scrollWidth > el.clientWidth + 1);
          const choose = async (index, side) => {
            if (slides) {
              await strip.getByRole('button', { name: 'Cuộn bộ lọc sang ' + side }).click();
              await p.waitForTimeout(450);
            }
            const tab = tabs.nth(index);
            await tab.click();
            await p.waitForTimeout(400);
            assert.equal(await tab.getAttribute('aria-selected'), 'true');
            assert.equal(await strip.getByTestId('gach-chan-bo-loc').count(), 1);
            const line = await tab.getByTestId('gach-chan-bo-loc').boundingBox();
            const view = await list.boundingBox();
            assert.ok(line.x >= view.x-1 && line.x+line.width <= view.x+view.width+1, route+' '+width+' '+scale);
          };
          await choose(n-1, 'phải');
          await choose(0, 'trái');
        }
        if (scale === 1.3) await shot('lon-' + route.replace('/', '-'));
        assert.deepEqual(overflow, [], [width, route, scale, ...overflow].join(' '));
      }
      if (route === 'doctor/evaluations') {
        await rows.last().scrollIntoViewIfNeeded();
        await rows.last().evaluate(el => el.scrollIntoView({ block: 'start' }));
        await p.waitForTimeout(300);
        const last = await rows.last().boundingBox();
        const bar = await p.getByTestId('dieu-huong').boundingBox();
        assert.ok(last.y + last.height <= bar.y + 1, 'Thanh điều hướng che phiếu cuối');
        await p.setViewportSize({width, height:height-180});
        await go('/doctor/evaluations?scanned=absent&scanAt=2');
        await rows.first().waitFor({ state: 'hidden' });
        const empty = p.getByText('Không có phiếu phù hợp.');
        await empty.waitFor();
        await empty.evaluate(el => el.scrollIntoView({ block: 'center' }));
        await p.waitForTimeout(300);
        const tab = await p.getByTestId('dieu-huong').boundingBox();
        const box = await empty.boundingBox();
        assert.ok(box.y + box.height <= tab.y, 'Thanh điều hướng che thông báo');
        await shot('ban-phim');
        await p.setViewportSize({width,height});
      }
    }
    assert.deepEqual(errors, []);
    console.log('Đạt', width);
  } finally { await p.close(); }
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const runs = await Promise.allSettled([320,360,390,430].map(width => check(b,width)));
    for (const r of runs) if (r.status === 'rejected') { console.error(r.reason); process.exitCode = 1; }
  } finally { await b.close(); }
})();
