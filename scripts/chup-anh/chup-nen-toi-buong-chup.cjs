// Chụp ảnh TRƯỚC (master) và SAU (nhánh nền tối) cho buồng chụp của bác sĩ, từ màn camera tới Xem lại.
// Hai đường vào: chụp mới từ hồ sơ vết (BN003 · VT01, lượt LK02) và chỉnh nhãn ảnh bệnh nhân gửi (IMG9105).
// Cùng dữ liệu (scripts/chung/du-lieu-ho-so-vet.cjs), cùng camera giả (wound.y4m), khung 390 x 844, cùng thao tác.
// Ảnh chỉ để duyệt giao diện, không thay kiểm thử trên máy thật.
// node scripts/chup-anh/chup-nen-toi-buong-chup.cjs <baseURL> <thư mục ảnh> <thư mục media có wound.y4m>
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
const OUT = process.argv[3] || './anh-nen-toi';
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
  const addRegion = () => click(vis(p.getByRole('button', { name: /^Thêm vùng (mô hạt|giả mạc)$/i })).last(), 500);

  // Đường vào 1: chụp mới từ hồ sơ vết.
  await go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2000);
  await shot('00a-camera-chua-mo');
  await clickBtn('Mở camera', 1500);
  for (let k = 0; k < 30 && !(await hasBtn('Chụp ảnh')); k++) await p.waitForTimeout(500);
  await p.waitForTimeout(600);
  await shot('00b-camera-dang-ngam');
  await clickBtn('Chụp ảnh', 3500);
  await click(tid('khung-within'), 400);
  await shot('01-kiem-tra-anh');
  await clickBtn('Dùng ảnh này', 900);

  await shot('02a-chon-vet-ban-dau');
  await tap('anh-chon-vet', 0.47, 0.52);
  await shot('02b-chon-vet-da-cham');
  await clickBtn('Xác nhận điểm', 800);
  await shot('03a-huong-dau-ban-dau');
  await tap('anh-huong-dau', 0.5, 0.08);
  await shot('03b-huong-dau-da-cham');
  await clickBtn('Xác nhận hướng đầu', 800);
  await shot('04a-duong-vien-goi-y');
  await clickBtn('Khoanh lại', 800);
  await shot('04b-khoanh-lai');
  await drag('[aria-label="Điểm viền 1"]', 18, -10);
  await shot('04c-khoanh-lai-da-keo');
  await clickBtn('Lưu đường viền', 700);
  await clickBtn('Tiếp', 900);

  await shot('05a-vung-mo-chon-loai');
  await click(tid('loai-mo-granulation'), 300);
  await addRegion();
  await shot('05b-vung-mo-dang-khoanh');
  await drag('[aria-label$="điểm 1"]', 14, 8);
  await shot('05c-vung-mo-da-keo');
  await clickBtn('Xong vùng này', 500);
  await shot('05d-vung-mo-da-ghi-nhan');
  if (await has('them-vung-khac')) await click(tid('them-vung-khac'), 400);
  await shot('05e-them-vung-khac');
  await click(tid('loai-mo-slough'), 300);
  await addRegion();
  await shot('05f-gia-mac-dang-khoanh');
  await clickBtn('Xong vùng này', 500);
  await shot('05g-hai-vung');
  await click(tid('phong-to'), 500);
  await shot('05h-hai-vung-phong-2x');
  await click(tid('phong-to'), 300);
  await click(tid('phong-to'), 300);
  if (!(await clickBtn('Tiếp tục', 900))) await clickBtn('Tiếp', 900);

  await tap('anh-duong-dai', 0.33, 0.52);
  await tap('anh-duong-dai', 0.62, 0.52);
  await shot('06a-chieu-dai');
  await clickBtn('Xác nhận đường dài', 800);
  await tap('anh-duong-rong', 0.47, 0.38);
  await tap('anh-duong-rong', 0.47, 0.66);
  await shot('06b-chieu-rong');
  await clickBtn('Xác nhận đường rộng', 800);
  await shot('07a-kiem-chung');
  await shot('07b-kiem-chung-cuoi', 'so-do-thu-cong');
  await clickBtn('Tiếp', 900);
  await shot('08a-xem-lai');
  await p.evaluate(() => {
    document.querySelectorAll('*').forEach((e) => {
      if (e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible')
        e.scrollTop = e.scrollHeight;
    });
  });
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(OUT, '08b-xem-lai-cuoi.png') });
  console.log('ảnh', '08b-xem-lai-cuoi');

  // Đường vào 2: chỉnh nhãn ảnh bệnh nhân gửi (giữ ngày giờ, không tạo lượt).
  await clickBtn('Bước trước', 300);
  await go('/guided-capture?woundId=w-3&anh=IMG9105&tu=ho-so', 2400);
  await shot('10a-anh-benh-nhan-kiem-tra');
  await click(tid('khung-within'), 400);
  await clickBtn('Dùng ảnh này', 900);
  await tap('anh-chon-vet', 0.5, 0.5);
  await shot('10b-anh-benh-nhan-chon-vet');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
