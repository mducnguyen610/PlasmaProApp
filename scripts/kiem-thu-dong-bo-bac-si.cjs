// node scripts/kiem-thu-dong-bo-bac-si.cjs <URL demo web cục bộ> [thư mục ảnh]
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const [base, out] = process.argv.slice(2);

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 320, height: 568 } });
    page.setDefaultTimeout(10000);
    const errors = [], problems = [];
    page.on('pageerror', e => errors.push(e.message));
    const go = path => page.goto(base + path);
    const tid = id => page.getByTestId(id);
    const btn = name => page.getByRole('button', { name, exact: typeof name === 'string' }).last();
    const footer = tid('screen-footer').last();
    const shot = async name => {
      if (!out) return;
      await page.waitForTimeout(280);
      await page.screenshot({ path: out + '/' + name + '.png' });
    };
    const bar = async () => {
      await footer.waitFor();
      const boxes = await footer.getByRole('button').evaluateAll(xs => xs.map(x => x.getBoundingClientRect().toJSON()));
      assert.equal(boxes.length, 2);
      const [left, right] = boxes;
      assert.ok(Math.abs(right.x - left.right - 12) < 1 && Math.abs(left.width * 1.5 - right.width) < 2);
      assert.ok(boxes.every(b => b.height >= 52));
    };
    const primary = async name => {
      await btn(name).waitFor();
      const labels = await page.getByRole('button').evaluateAll(nodes => nodes
        .filter(n => [...n.querySelectorAll('div')].some(x => x.innerText.trim() && getComputedStyle(x).backgroundColor === 'rgb(31, 103, 163)'))
        .map(n => n.getAttribute('aria-label').replace(/\s+/g, ' ')));
      assert.deepEqual(labels, [name]);
    };
    const identity = async (patient = 'BN003') => {
      const header = tid('thanh-tieu-de').last().locator('..');
      await header.getByLabel(/^Hồ sơ tạo /).waitFor();
      assert.doesNotMatch(await header.innerText(), /BN-?\d+/);
      const site = patient === 'BN003' ? 'Bàn tay trái · mu bàn tay' : 'Cẳng chân trái, mặt trước';
      await header.getByText(site, { exact: false }).first().waitFor();
      assert.doesNotMatch(await header.innerText(), /VT\d+/);
      assert.equal(await header.getByLabel(/Vết thương VT\d+/).count(), 0);
      assert.equal(await tid('clinical-context').count(), 0);
    };
    await go('/');
    await require('./chon-vai-tro.cjs')(page, 'bacsi');
    const session = await page.evaluate(src => {
      const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
      new Function('d', src)(d);
      const a = d.images.find(i => i.id === 'IMG9101');
      a.capturedAt = '2026-12-10T02:12:00Z';
      const b = d.images.find(i => i.id === 'IMG9103');
      delete b.capturedAt;
      Object.assign(d.images.find(i => i.id === 'IMG9104'), { frameFit: 'beyond',
        independentArea: { areaCm2: 15.5, method: 'Đo thủ công', confirmedBy: 'u-bs1', confirmedAt: a.capturedAt } });
      localStorage.setItem(key, JSON.stringify(d));
      return d.sessions.find(s => s.woundId === 'w-1').sessionId;
    }, require('./du-lieu-ho-so-vet.cjs')('2026-12-10'));

    for (const [width, height] of [[320,568],[360,780],[390,844],[430,932]]) {
      await page.setViewportSize({ width, height });
      await go('/wound-history/w-3?tab=anh&chonAnh=1&chon=IMG9101,IMG9103');
      const first = page.getByRole('checkbox', { name: /IMG9101/ });
      const second = page.getByRole('checkbox', { name: /IMG9103/ });
      await first.waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert.match(await first.innerText(), /09:12/);
      assert.doesNotMatch(await first.innerText(), /10\/12/);
      assert.match(await first.getAttribute('aria-label'), /10\/12\/2026/);
      assert.doesNotMatch(await second.innerText(), /10\/12|\d\d:\d\d/);
      await bar();
      await shot('chon-' + width);
      for (const [tile, mark] of [[first,'Trước'], [second,'Sau']]) {
        const area = tile.getByText(/cm²/);
        const badge = tile.getByText(mark, { exact: true });
        for (const scale of [1, 1.15, 1.3]) {
          await tile.evaluate((el, scale) => {
            for (const x of el.querySelectorAll('div')) {
              const c = getComputedStyle(x);
              if (x.children.length || !c.fontFamily.includes('GoogleSans')) continue;
              x.dataset.baseSize ??= c.fontSize;
              x.dataset.baseLine ??= c.lineHeight;
              x.style.fontSize = parseFloat(x.dataset.baseSize) * scale + 'px';
              if (parseFloat(x.dataset.baseLine)) x.style.lineHeight = parseFloat(x.dataset.baseLine) * scale + 'px';
            }
          }, scale);
          const a = await area.boundingBox(), b = await badge.boundingBox();
          assert.ok(a.y >= b.y + b.height, mark + ' che số đo');
        }
      }
      await shot('chu-lon-' + width);
      await btn('So sánh 2 ảnh').click();
      await btn(/Đổi ảnh trước/).waitFor();
      await bar();
      await go('/doctor/devices');
      const search = page.locator('input').first();
      await search.waitFor();
      await page.evaluate(() => document.fonts.ready);
      const fits = await search.evaluate(e => {
        const ctx = document.createElement('canvas').getContext('2d'), style = getComputedStyle(e);
        ctx.font = parseFloat(style.fontSize) * 1.3 + 'px ' + style.fontFamily;
        return !!e.placeholder && ctx.measureText(e.placeholder).width <= e.clientWidth;
      });
      // Ghi lại rồi chạy tiếp, để một lỗi bố cục không che các phần kiểm tra sau.
      if (!fits) problems.push('Chữ gợi ý ô tìm thiết bị bị cắt ở ' + width + ' px khi tăng chữ 1,3 lần');
      console.log('Đạt chọn ảnh, ngày giờ, thanh nút và tìm thiết bị', width);
    }

    for (const [width, height] of [[320,568],[390,844]]) {
      await page.setViewportSize({ width, height });
      await go('/wound-history/w-3/ban-ghi/IMG9103?loai=anh');
      await identity();
      await shot('ban-ghi-' + width);
      await page.getByText('Xem ảnh toàn màn', { exact: true }).click();
      await tid('anh-toan-man-hinh').waitFor();
      assert.equal(await tid('thong-tin-xem-truoc').count(), 0);
      await btn('Đóng ảnh').click();
      await page.waitForURL(/ban-ghi\/IMG9103/);
      await identity();

      await go('/evaluate/w-3');
      await primary('Tiếp tục');
      for (const id of ['doan-1', 'doan-2', 'doan-3']) assert.ok((await tid(id).boundingBox()).height >= 44);
      assert.ok((await btn(/Tình trạng bờ: Không thể/).boundingBox()).height >= 44);
      await shot('phieu-' + width);
      await go('/evaluate/w-3?imageId=IMG9103');
      // Phiếu chưa gắn ảnh vừa mở ở trên có thể đã tự lưu nháp. Khi đó ứng dụng hỏi trước khi tạo phiếu cho ảnh.
      const fresh = tid('chon-tao-moi').last();
      await fresh.or(btn('Gán nhãn vùng mô')).first().waitFor();
      if (await fresh.isVisible()) await fresh.click();
      await btn('Gán nhãn vùng mô').waitFor();
      await primary('Tiếp tục');
      await go('/images/IMG9103');
      await btn('Sửa số đo').waitFor();
      await primary('Tiếp tục gán nhãn');
      await go('/measurements/IMG9104');
      await identity();
      await go('/session-detail/' + session);
      await identity('BN001');
      for (const [path, name] of [
        ['/reports/r-93', 'Đánh dấu đã xử lý'],
        ['/wound-assessments/w-3', 'Thêm đánh giá mới'],
        ['/visits/V-S?patientId=p-3&woundId=w-3', 'Chụp bộ ảnh mới'],
      ]) {
        await go(path);
        await identity();
        const action = footer.getByRole('button', { name, exact: true });
        const box = await action.boundingBox();
        assert.ok(box.y + box.height <= height && box.y > height / 2, name);
        await shot(path.split('/')[1] + '-' + width);
      }
      console.log('Đạt toàn màn hình, ẩn mã hồ sơ, vùng chạm và hành động chính', width);
    }
    await go('/experience-survey');
    await btn('Bắt đầu khảo sát').click();
    for (let i = 0; i < 10; i++) {
      await tid('ux-' + i + '-3').click();
      if (i === 4 || i === 9) {
        await btn('Tiếp tục').click();
        await tid('ux-' + (i + 1) + '-3').waitFor();
        await bar();
      }
    }
    const na = page.getByRole('radio', { name: /Chưa sử dụng$/ });
    for (let i = 0; i < 3; i++) await na.nth(i).click();
    assert.equal(await page.getByRole('radio', { checked: true, name: /Chưa sử dụng$/ }).count(), 3);
    await primary('Tiếp tục');
    await shot('khao-sat');
    await tid('ux-10-4').click();
    assert.equal(await na.first().getAttribute('aria-checked'), 'false');
    assert.equal(await tid('ux-10-4').getAttribute('aria-checked'), 'true');
    assert.deepEqual(errors, []);
    console.log('Đạt khảo sát và trạng thái lựa chọn');
    assert.deepEqual(problems, []);
  } finally { await browser.close(); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
