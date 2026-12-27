// Chụp ảnh TRƯỚC (master) và SAU (nhánh cải thiện giao diện bác sĩ) cho mọi màn bác sĩ, ở ba khung 360x800, 390x844, 430x932.
// Cùng dữ liệu (du-lieu-danh-gia-6-buoc.cjs, thêm một phiếu nháp và một lượt khám mở hôm nay), cùng giờ cố định, cùng thao tác.
// Mỗi màn: một ảnh khung nhìn và một ảnh toàn trang (-toan-trang). Ảnh chụp từ bản web đang chạy (Chromium), không dựng tay.
// node scripts/chup-anh/chup-giao-dien-bac-si.cjs <baseURL> <thư mục ảnh> <thư mục media có wound.y4m> [rộngxcao,...] [lọc tên]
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
const OUT = process.argv[3] || './anh-giao-dien-bac-si';
const MEDIA = process.argv[4] || '/tmp/media';
const SIZES = (process.argv[5] || '360x800,390x844,430x932').split(',').map((s) => s.split('x').map(Number));
const ONLY = process.argv[6] ? new RegExp(process.argv[6]) : null;
const KEY = 'plasmapro.demo.v2';
const NOW = new Date('2026-12-10T09:30:00.000Z');

/** Thêm: phiếu nháp của BN003 · VT02 trên IMG9303 (bước 2), lượt LK04 mở hôm nay của BN003. */
const EXTRA = `
  d.evaluationDrafts = [{ id: 'D-1', evaluationId: 'E-NHAP-1', woundId: 'w-4', patientId: 'p-3', doctorId: 'u-bs1',
    createdAt: '2026-12-10T08:00:00.000Z', updatedAt: '2026-12-10T08:20:00.000Z', imageId: 'IMG9303', visitId: 'V-3',
    draft: {}, prefill: null, catalogVersion: 'tieu-chi-v1', criteria: { version: 1, step: 1, entries: {} } }];
  d.visits = (d.visits || []).concat([{ id: 'V-OPEN', patientId: 'p-3', code: 'LK04', startedAt: '2026-12-10T08:50:00.000Z', startedBy: 'u-bs1' }]);
  return d;`;

const SCREENS = [
  ['01-trang-chu', '/doctor'],
  ['02-danh-sach-bn', '/doctor/patients'],
  ['03-bn-vet-thuong', '/patients/p-3'],
  ['04-bn-lich-su', '/patients/p-3?the=lan-kham'],
  ['05-bn-quan-ly', '/patients/p-3?the=quan-ly'],
  ['06-vet-anh', '/wounds/w-4'],
  ['07-vet-danh-gia', '/wounds/w-4?the=danh-gia'],
  ['08-vet-phac-do', '/wounds/w-4?the=phac-do'],
  ['09-so-sanh-anh', '/compare/w-4'],
  ['10-chi-tiet-anh', '/images/IMG9303'],
  ['11-anh-bn-gui', '/images/IMG9309'],
  ['12-chi-tiet-luot', '/visits/V-3?patientId=p-3'],
  ['13-phieu-6-buoc', '/evaluate/w-4?imageId=IMG9303'],
  ['14-xem-phieu', '/evaluations/e-lk-1'],
  ['16-lap-phac-do', '/plan/p-3?woundId=w-4'],
  ['17-hinh-anh', '/doctor/images'],
  ['18-danh-gia', '/doctor/evaluations'],
  ['19-thiet-bi', '/doctor/devices'],
  ['20-thong-bao', '/notifications'],
  ['21-cai-dat', '/doctor/account'],
  ['23-tao-ho-so', '/patients/new'],
  ['24-sua-ho-so', '/patient-edit/p-3'],
  ['25-them-vet', '/wound-new/p-3'],
  ['26-gan-vung-mo-mo-lai', '/guided-capture?woundId=w-4&anh=IMG9303&buoc=tissue&tu=ho-so'],
  ['27-camera', '/guided-capture?woundId=w-3&visitId=V-OPEN&tu=ho-so', 'camera'],
];

async function run(W, H) {
  const dir = path.join(OUT, `${W}x${H}`);
  fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch({
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`,
    ],
  });
  const ctx = await b.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 2,
    locale: 'vi-VN',
    permissions: ['camera'],
  });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (u, t = 1900) => {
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
  await patch(seed().replace(/return d;\s*$/, EXTRA));
  const top = async () => {
    await p.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelectorAll('*').forEach((e) => {
        if (e.scrollTop) e.scrollTop = 0;
      });
    });
    await p.waitForTimeout(250);
  };
  const shot = async (name) => {
    await top();
    await p.screenshot({ path: path.join(dir, `${name}.png`) });
    fs.writeFileSync(path.join(dir, `${name}.txt`), await p.evaluate(() => document.body.innerText));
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
  };
  for (const [name, url, mode] of SCREENS) {
    if (ONLY && !ONLY.test(name)) continue;
    try {
      await go(url, 2200);
      if (mode === 'camera') {
        const open = vis(p.getByRole('button', { name: 'Mở camera', exact: true })).last();
        if (await open.count()) await open.click({ timeout: 2500 }).catch(() => {});
        for (let k = 0; k < 30 && !(await vis(p.getByRole('button', { name: 'Chụp ảnh', exact: true })).count()); k++)
          await p.waitForTimeout(500);
        await p.waitForTimeout(600);
      }
      await shot(name);
    } catch (e) {
      console.log('lỗi', name, e.message.split('\n')[0]);
    }
  }
  await b.close();
}

(async () => {
  for (const [W, H] of SIZES) await run(W, H);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
