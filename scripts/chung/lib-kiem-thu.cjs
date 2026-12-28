// Dùng chung cho kịch bản kiểm luồng trên bản web tĩnh: ghi kết quả, tìm nút, đọc kho, đổi vai trò trên cùng một máy.
const { pw, serve, open, KEY } = require('./lib-ba-vai-tro.cjs');
const chonVaiTro = require('./chon-vai-tro.cjs');

const vis = (l) => l.filter({ visible: true });
const wait = (p, t = 500) => p.waitForTimeout(t);
const id = (p, t) => vis(p.getByTestId(t)).last();
const btn = (p, name, exact = true) => vis(p.getByRole('button', { name, exact })).last();
const field = (p, name) => vis(p.getByLabel(name, { exact: true })).last();
const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
/** Chữ đang hiện trên màn, gộp khoảng trắng. */
const body = (p) =>
  p.evaluate(() => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT),
      out = [];
    while (w.nextNode()) {
      const e = w.currentNode.parentElement;
      if (e.checkVisibility() && e.getClientRects().length) out.push(w.currentNode.textContent);
    }
    return out.join(' ').replace(/\s+/g, ' ');
  });
const locked = async (l) => (await l.getAttribute('aria-disabled')) === 'true';
/** Sửa dữ liệu mô phỏng trước khi mở màn. Trang phải được mở lại để đọc dữ liệu mới. */
const seed = (p, src) =>
  p.evaluate(
    ([k, f]) => {
      const d = JSON.parse(localStorage.getItem(k));
      new Function('d', f)(d);
      localStorage.setItem(k, JSON.stringify(d));
    },
    [KEY, src],
  );
/** Trả lời bước "Trước khi kê" của phác đồ khi bước đó đang mở. */
async function truocKhiKe(p) {
  for (const t of [
    'goal-both',
    'bed_prep-cleaned',
    'moisture-moist',
    'limb_pulse-present',
    'sensation-intact',
    'caution-none',
  ]) {
    const o = id(p, 'ch-' + t);
    if (await o.count()) {
      await o.click();
      await wait(p, 120);
    }
  }
}
/** Điền các mục còn thiếu của phác đồ mới: mức, chế độ, thời gian, ngày kết thúc. Các mục này mở sẵn. */
async function dienThongSo(p, { muc = '2', cheDo = 'Cold', giay = '120', ketThuc = '10012027' } = {}) {
  await field(p, 'Ngày kết thúc').fill(ketThuc);
  await field(p, 'Thời gian mỗi lần điều trị (giây)').fill(giay);
  await vis(p.getByRole('radio', { name: cheDo, exact: true }))
    .last()
    .click();
  await wait(p, 200);
  await vis(p.getByRole('radio', { name: muc, exact: true }))
    .last()
    .click();
  await wait(p, 200);
}
/** Hộp "Đúng bệnh nhân này?" trước khi lưu phác đồ, giao máy. Nút khóa ngắn sau khi hiện. */
const dungBenhNhan = async (p) => {
  await id(p, 'doi-chieu-dung').waitFor();
  await wait(p, 900);
  await id(p, 'doi-chieu-dung').click();
};
/** Đăng xuất qua giao diện rồi vào vai trò khác, giữ nguyên dữ liệu trên máy. */
async function doiVaiTro(p, go, from, to) {
  await go({ bacsi: '/doctor/account', benhnhan: '/patient/account' }[from]);
  await btn(p, 'Đăng xuất').click();
  await id(p, 'hoi-dang-xuat').waitFor();
  await btn(p, 'Đăng xuất').click();
  await vis(p.getByTestId('demo-doctor')).waitFor();
  await chonVaiTro(p, to);
  const skip = btn(p, 'Bỏ qua');
  if (await skip.count()) {
    await skip.click();
    await wait(p);
  }
}

/** Chạy các nhóm, mỗi nhóm một trình duyệt sạch. Nhóm dừng giữa chừng được tính là lỗi và ghi ảnh khi có thư mục kết quả. */
async function chay({ web, only, out, groups }) {
  const rows = [];
  const rec = (code, name, ok, note = '') => {
    rows.push(!!ok);
    console.log(
      `${ok ? 'ĐẠT' : 'LỖI'} ${code} ${name}${ok ? '' : ` | ${String(note).replace(/\s+/g, ' ').slice(0, 300)}`}`,
    );
  };
  const server = await serve(require('path').resolve(web)),
    browser = await pw.chromium.launch();
  for (const [name, role, run] of groups) {
    if (only && !only.split(',').includes(name)) continue;
    const s = await open(browser, server.base, role);
    s.page.setDefaultTimeout(8000);
    try {
      await run({ ...s, rec, p: s.page, base: server.base });
    } catch (e) {
      rec(name, 'Nhóm chạy hết', false, e.message);
      if (out) {
        require('fs').mkdirSync(out, { recursive: true });
        await s.page.screenshot({ path: require('path').join(out, name + '.png') }).catch(() => {});
      }
    }
    rec(name + '-JS', 'Không có lỗi JavaScript', s.page.errors.length === 0, s.page.errors.join(' | '));
    await s.ctx.close();
  }
  await browser.close();
  server.close();
  console.log(`Kết quả: ${rows.filter(Boolean).length}/${rows.length} đạt.`);
  process.exit(rows.length && rows.every(Boolean) ? 0 : 1);
}
module.exports = {
  KEY,
  vis,
  wait,
  id,
  btn,
  field,
  store,
  body,
  locked,
  seed,
  truocKhiKe,
  dienThongSo,
  dungBenhNhan,
  doiVaiTro,
  chay,
};
