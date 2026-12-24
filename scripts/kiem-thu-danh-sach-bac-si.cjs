// node scripts/kiem-thu-danh-sach-bac-si.cjs http://localhost:8679 [thư mục ảnh]
// Chỉ chạy trên demo cục bộ. Tăng chữ CSS và thu khung nhìn để mô phỏng bàn phím trên web.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8679';
const out = process.argv[3];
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
    for (const route of ['doctor/evaluations','doctor/patients','doctor/devices','doctor','evaluate/w-3','wound-new/p-3','criteria-survey']) {
      await go('/' + route);
      await p.getByTestId('thanh-tieu-de').first().waitFor();
      if (route === 'doctor') await p.getByTestId('quet-ma-bn').waitFor();
      if (route === 'doctor/patients') {
        await p.getByRole('tab', { name: 'Bệnh nhân', exact: true }).waitFor();
        const header = p.getByTestId('khung-tieu-de').last();
        assert.match(await header.innerText(), /Bệnh\s+nhân/);
        const scroll = p.getByRole('button',{name:'Quét mã bệnh nhân',exact:true}).last().locator('xpath=ancestor::div').filter({visible:true});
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
        await p.getByRole('button',{name:'Quét mã bệnh nhân',exact:true}).last().scrollIntoViewIfNeeded();
      }
      if (route === 'doctor/evaluations') assert.match(await rows.first().innerText(), /BN-2026-1234567890/);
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
            return r.width > 0 && (r.left < -1 || r.right > innerWidth+1 || el.scrollWidth > el.clientWidth+2 && el.tagName === 'DIV');
          }).map(el => el.innerText);
        }, scale);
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
