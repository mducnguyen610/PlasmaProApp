// node scripts/kiem-thu-trang-chu-quet.cjs http://localhost:8568 /tmp/tra-cuu
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const seed = require('./du-lieu-ho-so-luot-kham.cjs');
const base = process.argv[2] || 'http://localhost:8568';
const out = process.argv[3] || '.';
const before = process.env.BEFORE === '1';

async function check(browser, width, height) {
  const p = await browser.newPage({ viewport: { width, height }, locale: 'vi-VN' });
  p.setDefaultTimeout(5500);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const tid = id => p.getByTestId(id).filter({ visible: true }).last();
  const button = name => p.getByRole('button', { name, exact: true }).last();
  const tap = async l => { await l.click(); await p.waitForTimeout(400); };
  const shot = name => p.screenshot({ path: out + '/' + width + '-' + name + '.png' });
  const go = async path => { await p.goto(base + path); await p.waitForTimeout(850); };
  try {
    await go('/');
    await require('./chon-vai-tro.cjs')(p, 'bacsi');
    if (await p.getByText('Bỏ qua').count()) await tap(p.getByText('Bỏ qua').filter({ visible: true }).first());
    await p.evaluate(src => {
      const key = 'plasmapro.demo.v2';
      const d = new Function('d', src)(JSON.parse(localStorage.getItem(key)));
      d.evaluationDrafts = [];
      d.labelDrafts = [];
      d.visits = d.visits.filter(v => v.startedAt < '2026-12-09');
      localStorage.setItem(key, JSON.stringify(d));
    }, seed());
    await go('/doctor/');
    await tid('o-evaluations').waitFor();
    assert.match(await tid('dang-thuc-hien').innerText(), /Không có công việc đang thực hiện/);
    await shot('empty');
    await p.evaluate(src => {
      const key = 'plasmapro.demo.v2';
      const d = new Function('d', src)(JSON.parse(localStorage.getItem(key)));
      d.labelDrafts = [{ imageId: 'IMG9305', by: 'u-bs1', at: '2026-12-09T09:00:00Z', step: 'point' }];
      // Thêm việc thứ tư để kiểm tra ngưỡng thu gọn 3 hàng của trang chủ.
      d.labelDrafts.push({ imageId: 'IMG9301', by: 'u-bs1', at: '2026-12-09T10:00:00Z', step: 'target' });
      d.visits.push({ id:'v-today', code:'LK04', patientId:'p-3', startedBy:'u-bs1', startedAt:new Date().toISOString() });
      localStorage.setItem(key, JSON.stringify(d));
    }, seed());
    await go('/doctor/');
    await tid('dang-thuc-hien').waitFor();
    await shot('busy');
    if (!before) {
      assert.equal(await tid('o-evaluations').locator('svg').count(), 1);
      assert.equal(await p.locator('[data-testid^="dang-lam-"]').count(), 3);
      assert.doesNotMatch(await tid('o-patients').innerText(), /[0-9]/);
      await tap(tid('canh-bao-bao-cao'));
      await tid('nhom-bao-cao').waitFor();
      await shot('reports');
      await tap(button('Quay lại'));
      await tap(p.getByText('Xem tất cả (4)', { exact: true }).last());
      await tid('dang-lam-nhap-nhap-lk-1').waitFor();
      assert.equal(await p.locator('[data-testid^="dang-lam-"]').count(), 4);
      await shot('all');
      await tap(p.getByText('Thu gọn', { exact: true }).last());
      const search = p.getByPlaceholder('Tìm mã bệnh nhân', { exact: true }).filter({visible:true});
      await search.fill('xyz');
      await p.getByText('Không tìm thấy hồ sơ phù hợp.').waitFor();
      await search.fill('bn003');
      await tap(tid('tim-p-3'));
      await tid('the-vet-VT02').waitFor();
      await tap(button('Quay lại'));
      assert.equal(await search.inputValue(), 'bn003');
      await tap(p.getByText('Hủy',{exact:true}).last());
      await tap(tid('quet-ma-bn'));
      assert.match(p.url(), /patients\/new.*from=capture/);
      await tap(button('Quay lại'));
      await p.addStyleTag({content:'[dir=auto],input{font-size:21px!important}'});
      await p.setViewportSize({width,height:height-200});
      await search.fill('BN003');
      await tid('tim-p-3').waitFor();
      await shot('keyboard');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    if (!before) {
      await p.setViewportSize({ width, height });
      await go('/doctor/devices');
      await tid('nhom-may-in_use').getByTestId('may-TB-001').waitFor();
      await tid('nhom-may-maintenance').getByTestId('may-TB-003').waitFor();
      await shot('devices');
      const q = p.getByLabel('Tìm theo mã máy, số sê-ri hoặc mã bệnh nhân').last();
      for (const key of ['tb001', 'BN001', 'HFP-0001']) {
        await q.fill(key);
        await tid('may-TB-001').waitFor();
        await tid('may-TB-002').waitFor({ state: 'hidden' });
      }
      await q.fill('');
      await tap(tid('nut-loc'));
      await tap(tid('loc-status'));
      await tap(p.getByRole('radio', { name: /khử khuẩn/ }).last());
      await tap(button('Áp dụng'));
      await tid('may-TB-001').waitFor({ state: 'hidden' });
      await tap(tid('may-TB-003'));
      assert.match(p.url(), /devices\/d-3/);
      await tap(button('Quay lại'));
      await tid('loc-chip-status').waitFor();
      await tap(tid('quet-ma-may'));
      await tap(button('Nhập mã thủ công'));
      assert.ok(await q.evaluate(e => document.activeElement === e));
      await p.evaluate(() => {
        const key = 'plasmapro.demo.v2';
        const d = JSON.parse(localStorage.getItem(key));
        d.devices.find(x => x.code === 'TB-002').fault = { message: 'Lỗi thử nghiệm', at: new Date().toISOString() };
        localStorage.setItem(key, JSON.stringify(d));
      });
      await go('/doctor/devices');
      await tid('may-TB-002').waitFor();
      assert.ok((await tid('may-TB-002').boundingBox()).y < (await tid('may-TB-003').boundingBox()).y);
      await shot('faults');
      await go('/doctor/account');
      await shot('settings');
      assert.equal(await tid('cai-dat-ca-nhan').count(), 0);
      assert.equal(await p.locator('input').count(), 0);
      await tap(tid('cai-dat-thong-tin').getByRole('button').first());
      await button('Điều khoản').waitFor();
      await tap(button('Đăng xuất'));
      await tid('hoi-dang-xuat').waitFor();
      await tap(button('Hủy'));
      await tid('hoi-dang-xuat').waitFor({ state: 'hidden' });
    }
    assert.deepEqual(errors, []);
    console.log('Đạt', width, height);
  } catch (e) {
    console.log(p.url(), errors, (await p.locator('body').innerText()).slice(0, 500));
    await shot('error');
    throw e;
  } finally { await p.close(); }
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try { await Promise.all([check(browser, 320, 568), check(browser, 390, 844)]); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
