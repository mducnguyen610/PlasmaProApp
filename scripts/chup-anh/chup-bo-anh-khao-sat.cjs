// Chụp ảnh TRƯỚC (master) và SAU (nhánh bộ ảnh, V1.0, khảo sát) cho các màn đã có, cùng dữ liệu (du-lieu-ho-so-vet), cùng thao tác,
// 390×844. Màn mới chỉ có ảnh SAU (do kiem-thu-bo-anh-khao-sat.cjs chụp).
// node scripts/chup-anh/chup-bo-anh-khao-sat.cjs <baseURL> <thư mục ảnh> <thư mục media: wound.y4m>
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
const { quaHieuChuan, quaBoAnh } = require('../chung/lib-hieu-chuan.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './anh';
const MEDIA = process.argv[4] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';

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
  await p.clock.setFixedTime(new Date('2026-12-10T09:30:00.000Z'));
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (u, t = 1800) => {
    await p.goto(BASE + u);
    await p.waitForTimeout(t);
  };
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const btn = (name) => vis(p.getByRole('button', { name, exact: true })).last();
  const hasBtn = async (name) => (await vis(p.getByRole('button', { name, exact: true })).count()) > 0;
  const click = async (l, t = 500) => {
    await l.click({ timeout: 2500 }).catch(() => undefined);
    await p.waitForTimeout(t);
  };
  const clickBtn = async (name, t = 700) => {
    if (await hasBtn(name)) {
      await click(btn(name), t);
      return true;
    }
    return false;
  };
  const title = async () => ((await has('ten-buoc')) ? (await tid('ten-buoc').innerText()).trim() : '');
  const tap = async (id, fx, fy) => {
    const box = await tid(id).boundingBox();
    if (!box) return;
    await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    await p.waitForTimeout(400);
  };
  const shot = (name, full = false) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: full });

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
  await p.evaluate(
    ([k, s]) => {
      const d = JSON.parse(localStorage.getItem(k));
      localStorage.setItem(k, JSON.stringify(new Function('d', s)(d)));
    },
    [KEY, seedHsv('2026-12-10')],
  );

  // 01: khai báo vết mới (master: bước vị trí là bước cuối; nhánh: thêm bước Nguyên nhân).
  await go('/wound-new/p-3?chup=1');
  await click(tid('vung-chi_duoi'), 900);
  await click(tid('vi-tri-knee'), 300);
  await click(tid('ben-right'), 300);
  await shot('01a-vi-tri-vet-moi');
  if (await hasBtn('Xác nhận vị trí')) {
    await clickBtn('Xác nhận vị trí', 900);
    await shot('01b-buoc-cuoi-khai-bao');
  }
  // 02: buồng chụp trước khi chụp.
  await go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2200);
  await shot('02-buong-chup-truoc-khi-chup');
  await clickBtn('Mở camera', 1500);
  for (let k = 0; k < 30 && !(await hasBtn('Chụp ảnh')); k++) await p.waitForTimeout(400);
  await clickBtn('Chụp ảnh', 3500);
  await shot('03-sau-anh-dau-tien');
  await quaBoAnh(p);
  // 08: Hiệu chuẩn và đánh dấu.
  for (let k = 0; k < 30; k++) {
    const t = await title();
    if (/^Xem lại$/.test(t)) break;
    if (/Kiểm tra ảnh/.test(t)) {
      await click(tid('khung-within'), 300);
      await clickBtn('Dùng ảnh này', 900);
      continue;
    }
    if (/Hiệu chuẩn/.test(t)) {
      await shot('08-hieu-chuan');
      await quaHieuChuan(p);
      continue;
    }
    if (/Chọn điểm/.test(t)) {
      await tap('anh-chon-vet', 0.47, 0.52);
      await clickBtn('Xác nhận điểm', 700);
      continue;
    }
    if (/hướng/i.test(t)) {
      await tap('anh-huong-dau', 0.5, 0.08);
      await clickBtn('Xác nhận hướng đầu', 700);
      continue;
    }
    if (/viền/i.test(t)) {
      if (!(await clickBtn('Xác nhận đường viền', 800))) {
        await clickBtn('Khoanh thủ công', 700);
        await clickBtn('Lưu đường viền', 600);
        await clickBtn('Tiếp', 800);
      }
      continue;
    }
    if (/vùng mô/i.test(t)) {
      await click(tid('loai-mo-granulation'), 300);
      await click(vis(p.getByRole('button', { name: /^Thêm vùng mô hạt$/i })).last(), 500);
      await clickBtn('Xong vùng này', 500);
      if (!(await clickBtn('Tiếp tục', 800))) await clickBtn('Tiếp', 800);
      continue;
    }
    if (/dài/.test(t)) {
      await clickBtn('Bỏ qua đường dài', 700);
      continue;
    }
    if (/rộng/.test(t)) {
      await clickBtn('Bỏ qua đường rộng', 700);
      continue;
    }
    if (/Kiểm chứng/.test(t)) {
      await clickBtn('Tiếp', 800);
      continue;
    }
    break;
  }
  await shot('08b-xem-lai-truoc-khi-luu', true);
  if (!(await clickBtn('Lưu và đánh giá', 3000))) await clickBtn('Lưu ảnh chụp lại và đánh giá', 3000);
  // 10: phiếu đánh giá, màn đầu.
  await shot('10-phieu-danh-gia-man-1', true);
  // 09: hồ sơ vết, tab Ảnh.
  await go('/wounds/w-3', 2200);
  await shot('09-ho-so-vet-tab-anh', true);
  // 18: tab Đánh giá, biểu đồ diện tích theo lần khám.
  await go('/wounds/w-3?the=danh-gia', 2200);
  await shot('18-bieu-do-dien-tich', true);
  // Mục Đánh giá và Trang chủ bác sĩ.
  await go('/doctor/evaluations', 1800);
  await shot('19-muc-danh-gia');
  await go('/doctor', 1800);
  await shot('20-trang-chu-bac-si', true);
  await b.close();
  console.log('xong', fs.readdirSync(OUT).length, 'ảnh');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
