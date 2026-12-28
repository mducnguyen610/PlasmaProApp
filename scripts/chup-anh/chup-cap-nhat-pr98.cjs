// Ảnh TRƯỚC (PR 98 bản 76002ed) và SAU (PR 98 cập nhật theo yêu cầu 12:01, 12:03) cùng dữ liệu, cùng giờ, cùng thao tác.
// Bác sĩ: dữ liệu du-lieu-danh-gia-6-buoc.cjs + lần khám LK04 hôm nay chưa đo + hướng đầu hai ảnh lệch 90° + ảnh IMG9303 dọc (kt-anh/doc.png).
// Bệnh nhân, quản trị: dữ liệu mẫu mặc định. Ảnh chụp từ bản web đang chạy (Chromium), deviceScaleFactor 2.
// node scripts/chup-anh/chup-cap-nhat-pr98.cjs <baseURL> <thư mục ảnh>   (bản web phải có kt-anh/ từ scripts/cong-cu/tao-anh-kiem-thu-tem.py)
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('../chung/du-lieu-danh-gia-6-buoc.cjs');
const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || './anh-cap-nhat-pr98';
const KEY = 'plasmapro.demo.v2';
const NOW = new Date('2026-12-10T09:30:00.000Z');
const EXTRA = `
  d.visits = (d.visits || []).concat([{ id: 'V-OPEN', patientId: 'p-3', code: 'LK04', startedAt: '2026-12-10T08:50:00.000Z', startedBy: 'u-bs1' }]);
  d.images = d.images.map((i) => i.id === 'IMG9303' ? { ...i, uri: '${BASE}/kt-anh/doc.png', demoAsset: undefined, head: { deg: 0, source: 'doctor', at: 't', by: 'u-bs1' } }
    : i.id === 'IMG9301' ? { ...i, head: { deg: 90, source: 'doctor', at: 't', by: 'u-bs1' } } : i);
  d.images = d.images.concat([{ ...d.images.find((i) => i.id === 'IMG9301'), id: 'IMG9399', visitId: 'V-OPEN', captureDate: '2026-12-10', uploadDate: '2026-12-10', areaCm2: null, status: 'unlabeled', measureMethod: undefined, head: undefined }]);
  return d;`;
const DOCTOR = [
  ['bs-01-trang-chu', '/doctor'],
  ['bs-02-the-vet-anh-bia-doc', '/patients/p-3'],
  ['bs-03-vet-danh-gia', '/wounds/w-4?the=danh-gia'],
  ['bs-04-vet-phac-do', '/wounds/w-4?the=phac-do'],
  [
    'bs-05-vet-phac-do-du-chu-giai',
    '/wounds/w-4?the=phac-do',
    async (p) => {
      const l = p.getByRole('button', { name: /^Xem đủ chú giải$/ }).locator('visible=true');
      if (await l.count()) {
        await l.last().click();
        await p.waitForTimeout(400);
      }
    },
  ],
  ['bs-06-so-sanh-xoay-90', '/compare/w-4?truoc=IMG9301&sau=IMG9303'],
  ['bs-07-danh-sach-bn', '/doctor/patients'],
];
const PATIENT = [
  ['bn-01-trang-chu', '/patient'],
  ['bn-02-lich', '/patient/schedule'],
  ['bn-03-lich-su', '/patient/history'],
];
const ADMIN = [
  ['qt-01-trang-chu', '/admin'],
  ['qt-02-tai-khoan', '/admin/accounts'],
  ['qt-03-tieu-chi', '/admin-criteria'],
];

async function run(user, screens, W, H, seeded) {
  const dir = path.join(OUT, `${W}x${H}`);
  fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, locale: 'vi-VN' });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  p.on('dialog', (d) => d.accept());
  const go = async (u, t = 2200) => {
    await p.goto(BASE + u);
    await p.waitForTimeout(t);
  };
  await go('/', 800);
  await p.evaluate(() => localStorage.clear());
  await go('/', 1000);
  await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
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
  if (seeded)
    await p.evaluate(
      ([k, s]) => {
        const d = JSON.parse(localStorage.getItem(k));
        localStorage.setItem(k, JSON.stringify(new Function('d', s)(d)));
      },
      [KEY, seed().replace(/return d;\s*$/, EXTRA)],
    );
  for (const [name, url, act] of screens) {
    try {
      await go(url);
      if (act) await act(p);
      await p.screenshot({ path: path.join(dir, `${name}.png`) });
      const extra = await p.evaluate(() =>
        Math.max(
          0,
          ...[...document.querySelectorAll('*')]
            .map((e) => e.scrollHeight - e.clientHeight)
            .filter((x) => x > 0 && x < 20000),
        ),
      );
      if (extra > 8) {
        await p.setViewportSize({ width: W, height: Math.min(H + extra, 7000) });
        await p.waitForTimeout(500);
        await p.screenshot({ path: path.join(dir, `${name}-toan-trang.png`) });
        await p.setViewportSize({ width: W, height: H });
        await p.waitForTimeout(300);
      }
      console.log(`${W}x${H}`, name);
    } catch (e) {
      console.log('lỗi', name, e.message.split('\n')[0]);
    }
  }
  await b.close();
}

(async () => {
  for (const [W, H] of [
    [360, 800],
    [390, 844],
    [430, 932],
  ]) {
    const all = W === 390;
    await run('bacsi', all ? DOCTOR : DOCTOR.slice(0, 1), W, H, true);
    await run('benhnhan', all ? PATIENT : PATIENT.slice(0, 1), W, H, false);
    await run('quantri', all ? ADMIN : ADMIN.slice(0, 1), W, H, false);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
