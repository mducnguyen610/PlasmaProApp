// node scripts/kiem-thu-chu-va-trang.cjs <baseURL> <thư mục chứa wound.y4m>
// Dùng dữ liệu demo độc lập cho từng vai trò, không lưu số đo.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const login = require('./chon-vai-tro.cjs');
const base = process.argv[2] || 'http://localhost:8090';
const camera = path.resolve(process.argv[3] || '.', 'wound.y4m');

async function checkText(p) {
  const issues = await p.evaluate(async () => {
    await document.fonts.ready;
    return [...document.querySelectorAll('div,span,input,textarea')].filter(el => {
      if (el.childElementCount || !el.clientWidth || !(el.innerText || el.placeholder)) return false;
      const css = getComputedStyle(el);
      if (/icon|material/i.test(css.fontFamily)) return false;
      return parseFloat(css.fontSize) < 14 || el.scrollWidth > el.clientWidth + 1;
    }).map(el => el.innerText || el.placeholder);
  });
  assert.deepEqual(issues, [], p.url() + ': chữ dưới 14 hoặc tràn ngang ' + issues.join(', '));
}

async function checkFlatHeader(p) {
  const header = p.getByTestId('khung-tieu-de').filter({ visible: true }).last();
  await header.waitFor();
  const top = await header.evaluate(h => {
    const view = h.nextElementSibling;
    view.scrollTop = 80;
    return view.scrollTop;
  });
  assert.ok(top > 1, 'Phải cuộn được nội dung để kiểm tra tiêu đề ' + p.url());
  await p.waitForTimeout(200);
  assert.equal(await header.evaluate(h => getComputedStyle(h).boxShadow), 'none');
  await header.evaluate(h => { h.nextElementSibling.scrollTop = 0; });
}

async function checkRole(browser, role, viewport) {
  const p = await browser.newPage({ viewport, permissions: ['camera'], locale: 'vi-VN' });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.setDefaultTimeout(12000);
  const text = name => p.getByText(name, { exact: true }).last();
  await p.goto(base);
  await login(p, role);
  // Lớp hướng dẫn lần đầu có kịch bản riêng (kiem-thu-dong-tac), tắt ở đây để kiểm khung ngắm.
  await p.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
  if (role === 'benhnhan' && p.url().includes('/onboarding')) {
    await text('Bỏ qua').click();
    await p.waitForURL('**/patient');
  }
  await text('Plasma Pro').waitFor();
  await checkText(p);
  if (role === 'benhnhan') {
    await p.goto(base + '/patient/schedule');
    const more = text('Xem các ngày tiếp theo');
    await more.waitFor();
    await checkFlatHeader(p);
    await checkText(p);
    await more.click();
    await text('Thu gọn lịch').click();
    await more.waitFor();
    const days = p.locator('[role="button"][aria-label^="Ngày "][aria-label*=" tháng "]:visible');
    assert.equal(await days.count(), 0);
    await text('Xem lịch tháng').click();
    await days.first().waitFor();
    assert.ok(await days.count() >= 28);
    await text('Ẩn lịch tháng').click();
    await days.first().waitFor({ state: 'hidden' });
    await p.goto(base + '/terms');
    const section = p.getByRole('button', { name: /^2\. Tài khoản/ });
    await section.waitFor();
    assert.equal(await section.getAttribute('aria-expanded'), 'false');
    await section.click();
    assert.equal(await section.getAttribute('aria-expanded'), 'true');
    await checkText(p);
  } else if (role === 'quantri') {
    await p.goto(base + '/admin-criteria');
    const groups = p.locator('[data-testid^="nhom-qt-"]');
    await groups.first().waitFor();
    assert.equal(await groups.count(), 6);
    const rows = groups.locator('[data-testid^="dong-"]');
    assert.equal(await rows.count(), 0);
    await checkText(p);
    for (const group of await groups.all()) await group.getByRole('button').first().click();
    assert.equal(await rows.count(), 25);
    await checkFlatHeader(p);
    await text('Xem trước').click();
    const preview = p.getByTestId('xem-truoc-1');
    await preview.getByRole('button').first().click();
    await preview.getByText(/Diện tích/).first().waitFor();
    await checkText(p);
  } else {
    await p.goto(base + '/images/IMG0003');
    const field = p.getByRole('textbox').first();
    await field.waitFor();
    await checkFlatHeader(p);
    await field.fill('12,5');
    await text('Xem trước tên sẽ lưu').click();
    await p.getByText(/area_/).first().waitFor();
    await text('Xem trước tên sẽ lưu').click();
    assert.equal(await field.inputValue(), '12,5');
    await p.goto(base + '/guided-capture?woundId=w-1');
    await p.getByTestId('khung-ngam').waitFor();
    await checkText(p);
    const hint = await p.getByTestId('goi-y-bo-anh').innerText();
    assert.match(hint.replace(/\u2060/g, ''), /3–5\s+ảnh/);
    const actions = await p.getByTestId('camera-actions').boundingBox();
    const message = await p.getByTestId('huong-dan-chup').boundingBox();
    assert.ok(message.y + message.height < actions.y);
    assert.ok(actions.y + actions.height <= viewport.height);
  }
  assert.deepEqual(errors, []);
  await p.close();
  console.log('Đạt', role, viewport.width);
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + camera] });
  try {
    for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
      for (const role of ['benhnhan', 'quantri', 'bacsi']) await checkRole(browser, role, viewport);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
