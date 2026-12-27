// Chụp ảnh TRƯỚC (master) và SAU (nhánh sửa) cho hướng dẫn từng thao tác khi đánh dấu ảnh, cùng dữ liệu, cùng ảnh nguồn,
// cùng mã vết (BN003 · VT01, lượt LK02), khung 390 x 844, cùng các thao tác. Ảnh chỉ để duyệt giao diện, không thay kiểm thử trên máy thật.
// node scripts/chup-anh/chup-huong-dan-danh-dau.cjs <baseURL> <thư mục ảnh> <thư mục media có wound.y4m>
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
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './anh-huong-dan';
const MEDIA = process.argv[4] || '/tmp/media';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = '2026-12-10';
const NOW = new Date('2026-12-10T09:30:00.000Z');

(async () => {
  const b = await chromium.launch({
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`,
    ],
  });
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
  await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi');
  await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await p.getByText('Đăng nhập', { exact: true }).last().click();
  await p.waitForTimeout(1300);
  const cb = p.getByRole('checkbox');
  if (await cb.count()) {
    await cb.first().click();
    await p.getByText('Đăng nhập', { exact: true }).last().click();
    await p.waitForTimeout(1200);
  }
  const skip = p.getByText('Bỏ qua');
  if (await skip.count()) {
    await skip.first().click();
    await p.waitForTimeout(500);
  }
  await patch(seedHsv(TODAY));
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const btn = (name) => vis(p.getByRole('button', { name, exact: true })).last();
  const hasBtn = async (name) => (await vis(p.getByRole('button', { name, exact: true })).count()) > 0;
  const click = async (l, t = 500) => {
    const ok = await l.click({ timeout: 2500 }).then(
      () => true,
      () => false,
    );
    await p.waitForTimeout(t);
    return ok;
  };
  const clickBtn = async (name, t = 700) => ((await hasBtn(name)) ? click(btn(name), t) : false);
  const tap = async (id, fx, fy) => {
    const box = await tid(id).boundingBox();
    await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    await p.waitForTimeout(400);
  };
  const top = async () => {
    await p.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelectorAll('*').forEach((e) => {
        if (e.scrollTop) e.scrollTop = 0;
      });
    });
    await p.waitForTimeout(250);
  };
  const shot = async (name, scrollTo) => {
    await top();
    if (scrollTo && (await has(scrollTo))) {
      await tid(scrollTo).scrollIntoViewIfNeeded();
      await p.waitForTimeout(300);
    }
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    fs.writeFileSync(path.join(OUT, `${name}.txt`), await p.evaluate(() => document.body.innerText));
    console.log('ảnh', name);
  };
  const drag = async (sel, dx, dy) => {
    const box = await vis(p.locator(sel)).first().boundingBox();
    if (!box) return false;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
    await p.mouse.move(x + dx, y + dy, { steps: 4 });
    await p.mouse.up();
    await p.waitForTimeout(400);
    return true;
  };

  await go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2000);
  await clickBtn('Mở camera', 1500);
  for (let k = 0; k < 30 && !(await hasBtn('Chụp ảnh')); k++) await p.waitForTimeout(500);
  await clickBtn('Chụp ảnh', 3500);
  await click(tid('khung-within'), 400);
  await clickBtn('Dùng ảnh này', 900);

  // 1. Chọn vết
  await shot('01a-chon-vet-ban-dau');
  await tap('anh-chon-vet', 0.47, 0.52);
  await shot('01b-chon-vet-da-cham');
  await clickBtn('Xác nhận điểm', 800);
  // 2. Hướng đầu
  await shot('02a-huong-dau-ban-dau');
  await tap('anh-huong-dau', 0.5, 0.08);
  await shot('02b-huong-dau-da-cham');
  await clickBtn('Xác nhận hướng đầu', 800);
  // 3. Đường viền
  await shot('03a-duong-vien-goi-y');
  await clickBtn('Khoanh lại', 800);
  await shot('03b-khoanh-lai');
  await drag('[aria-label="Điểm viền 1"]', 18, -10);
  await shot('03c-khoanh-lai-da-keo');
  // Chọn điểm rồi xóa tới khi còn 3 điểm để thấy lý do không xóa được.
  for (let k = 0; k < 12; k++) {
    const n = await vis(p.locator('[aria-label^="Điểm viền"]')).count();
    if (n <= 3) break;
    await click(vis(p.locator('[aria-label^="Điểm viền"]')).last(), 200);
    if (!(await clickBtn('Xóa điểm đang chọn', 250))) break;
  }
  await click(vis(p.locator('[aria-label^="Điểm viền"]')).last(), 200);
  await clickBtn('Xóa điểm đang chọn', 300);
  await shot('03d-con-ba-diem', 'khung-vien');
  // Hoàn tác về đường viền ban đầu rồi lưu.
  for (
    let k = 0;
    k < 14 &&
    (await btn('Hoàn tác')
      .isEnabled()
      .catch(() => false));
    k++
  )
    await click(btn('Hoàn tác'), 150);
  await clickBtn('Lưu đường viền', 700);
  await shot('03e-duong-vien-da-luu');
  await clickBtn('Tiếp', 900);
  // 4. Gán vùng mô
  await shot('04a-vung-mo-chon-loai');
  await click(tid('loai-mo-granulation'), 300);
  await shot('04b-vung-mo-chon-mo-hat');
  await click(vis(p.getByRole('button', { name: /^Thêm vùng (mô hạt|giả mạc)$/i })).last(), 500);
  await shot('04c-vung-mo-dang-khoanh');
  await drag('[aria-label$="điểm 1"], [aria-label="Điểm viền 1"]', 14, 8);
  await shot('04d-vung-mo-da-keo');
  if (await clickBtn('Xong vùng này', 500)) await shot('04e-vung-mo-da-ghi-nhan');
  if (await has('them-vung-khac')) {
    await click(tid('them-vung-khac'), 400);
    await shot('04f-them-vung-khac');
  }
  await click(tid('loai-mo-slough'), 300);
  await shot('04g-chon-gia-mac');
  await click(vis(p.getByRole('button', { name: /^Thêm vùng (mô hạt|giả mạc)$/i })).last(), 500);
  await shot('04g2-gia-mac-dang-khoanh');
  await clickBtn('Xong vùng này', 500);
  await shot('04h-hai-vung');
  if (!(await clickBtn('Tiếp tục', 900))) await clickBtn('Tiếp', 900);
  // 5. Chiều dài
  await shot('05a-chieu-dai-ban-dau');
  await tap('anh-duong-dai', 0.33, 0.52);
  await shot('05b-chieu-dai-dau-thu-nhat');
  await tap('anh-duong-dai', 0.62, 0.52);
  await shot('05c-chieu-dai-du-hai-dau');
  await clickBtn('Xác nhận đường dài', 800);
  await tap('anh-duong-rong', 0.47, 0.38);
  await tap('anh-duong-rong', 0.47, 0.66);
  await shot('05d-chieu-rong-du-hai-dau');
  await clickBtn('Xác nhận đường rộng', 800);
  // 6. Kiểm chứng
  await shot('06a-kiem-chung');
  await shot('06b-kiem-chung-dau-da-dat', 'dau-da-dat');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
