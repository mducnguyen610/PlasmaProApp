// 10/12/2026: chụp ảnh trước/sau "nền trắng, bóng thẻ nhẹ, rút gọn chữ" toàn ứng dụng, cùng dữ liệu (du-lieu-vung-mo.cjs),
// cùng vai trò, cùng vị trí cuộn, khung 390 x 844, giờ cố định 10/12/2026 09:00 giờ VN. Ảnh chỉ để duyệt giao diện, không thay máy thật.
// node scripts/chup-nen-trang.cjs <baseURL> <thư mục ảnh> [lọc tên]
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('./du-lieu-vung-mo.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './anh';
const ONLY = process.argv[4] ? new RegExp(process.argv[4]) : null;
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const NOW = new Date('2026-12-10T02:00:00.000Z');

// [tên ảnh, đường dẫn, các lần cuộn (px, mỗi lần chụp thêm một ảnh)]
const DOCTOR = (ids) => [
  ['b01-trang-chu', '/doctor', [700]],
  ['b02-ho-so', '/doctor/patients', [700]],
  ['b03-hinh-anh', '/doctor/images', [700]],
  ['b04-danh-gia', '/doctor/evaluations', [700]],
  ['b05-thiet-bi', '/doctor/devices', [700]],
  ['b06-cai-dat', '/doctor/account', [700]],
  ['b07-du-lieu', '/doctor/dataset', [700]],
  ['b08-ho-so-bn-vet', '/patients/p-3', [700]],
  ['b09-ho-so-bn-lich-su', '/patients/p-3?the=lan-kham', [700]],
  ['b10-ho-so-bn-quan-ly', '/patients/p-3?the=quan-ly', [700]],
  ['b11-ho-so-vet-anh', '/wounds/w-4', [600, 600]],
  ['b12-ho-so-vet-danh-gia', '/wounds/w-4?the=danh-gia', [600]],
  ['b12b-danh-gia-vet-chua-do', '/wounds/w-3?the=danh-gia', []],
  ['b12c-danh-gia-bn001', '/wounds/w-1?the=danh-gia', []],
  ['b13-ho-so-vet-phac-do', '/wounds/w-4?the=phac-do', [600]],
  ['b14-xem-danh-gia', '/wound-assessments/w-4', [600]],
  ['b15-phieu-danh-gia', '/evaluations/e-lk-1', [700]],
  ['b16-chi-tiet-anh', '/images/IMG9301', [700]],
  ['b17-anh-bn-gui', '/images/IMG9309', [700]],
  ['b18-chi-tiet-luot', `/visits/${ids.visit}?patientId=p-3`, [700]],
  ['b19-luot-mot-vet', `/visits/${ids.visit}?patientId=p-3&woundId=w-4&anh=IMG9301`, [700]],
  ['b20-lap-phac-do', '/plan/p-3', [700, 700]],
  ['b21-chi-tiet-phac-do', `/plan-detail/${ids.plan}`, [700]],
  ['b22-tao-ho-so', '/patients/new', [700]],
  ['b23-sua-ho-so', '/patient-edit/p-3', [700]],
  ['b24-sua-vet', '/wound-edit/w-4', [600]],
  ['b25-them-vet', '/wound-new/p-3', [700]],
  ['b26-chup-moi', '/new-capture', [600]],
  ['b27-so-sanh-anh', '/compare/w-4', [700]],
  ['b28-lich-su-vet', '/wound-history/w-4', [700]],
  ['b29-dot-dieu-tri', '/wound-history/w-4/dot-dieu-tri', [600]],
  ['b30-thong-bao', '/notifications', [700]],
  ['b31-tro-giup', '/help', [700]],
  ['b32-may-danh-sach', '/devices', [700]],
  ['b33-may-chi-tiet', `/devices/${ids.device}`, [700]],
  ['b37-chi-tiet-phien', `/session-detail/${ids.session}`, [600]],
  ['b38-bao-cao', `/reports/${ids.report}`, [600]],
  ['b39-mau-khoa', '/dept-templates', [700]],
  ['b40-dien-phieu', '/evaluate/w-4', [700, 700]],
  ['b41-tuan-thu', '/compliance', [700]],
  ['b43-sua-mau-khoa', '/dept-template-edit', [700]],
  ['b44-danh-gia-moi', '/new-evaluation/w-4', [700]],
];
const PATIENT = (ids) => [
  ['n01-trang-chu', '/patient', [700]],
  ['n02-lich-dieu-tri', '/patient/schedule', [700]],
  ['n03-lich-su', '/patient/history', [700]],
  ['n04-thiet-bi', '/patient/device', [600]],
  ['n06-tai-khoan', '/patient/account', [700]],
  ['n07-chup-anh-sau-phien', `/patient-photo?sessionId=${ids.pSession}`, [600]],
  ['n09-chuan-bi-phien', `/connect-device?woundId=${ids.pWound}`, [700]],
  ['n11-theo-doi-phien', `/session-monitor?woundId=${ids.pWound}`, [700]],
  ['n12-bao-bat-thuong', `/report?kind=symptom&woundId=${ids.pWound}`, [600]],
  ['n13-dot-dieu-tri', `/wound-history/${ids.pWound}/dot-dieu-tri`, [600]],
  ['n08-ho-so-vet', `/wounds/${ids.pWound}`, [600]],
  ['n10-chi-tiet-phien', `/session-detail/${ids.pSession}`, [600]],
];
const ADMIN = (ids) => [
  ['q01-trang-chu', '/admin', [700]],
  ['q02-tai-khoan', '/admin/accounts', [700]],
  ['q03-thiet-bi', '/admin/devices', [700]],
  ['q04-nhat-ky', '/admin/logs', [700]],
  ['q05-du-lieu', '/admin/dataset', [700]],
  ['q06-cai-dat', '/admin/account', [700]],
  ['q07-chi-tiet-tai-khoan', '/admin-account/u-bs2', [600]],
  ['q08-chi-tiet-nhat-ky', `/admin-log/${ids.log}`, [600]],
  ['q09-thiet-bi-chi-tiet', `/devices/${ids.device}`, [700]],
  ['q10-chan-doan-ket-noi', '/device-diagnostics', [600]],
];
const PUBLIC = [
  ['c01-dang-nhap', '/', []],
  ['c02-dang-ky', '/register', [600]],
  ['c03-kich-hoat', '/activate', [600]],
  ['c04-dieu-khoan', '/terms', [700]],
  ['c05-tro-giup', '/help', [600]],
];

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const run = async (role, user, list) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'] });
    const p = await ctx.newPage();
    await p.clock.setFixedTime(NOW);
    p.on('dialog', (d) => d.accept());
    const go = async (url, t = 1700) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
    const shot = async (name) => {
      await p.screenshot({ path: path.join(OUT, `${name}.png`) }); console.log('ảnh', name);
      // Chữ hiển thị của cả màn (để rà chữ thừa), chỉ ghi ở ảnh đầu mỗi màn.
      if (!name.includes('-cuon')) fs.writeFileSync(path.join(OUT, `${name}.txt`), await p.evaluate(() => document.body.innerText));
    };
    const scroll = async (dy) => { await p.mouse.move(195, 480); await p.mouse.wheel(0, dy); await p.waitForTimeout(500); };
    await go('/', 800);
    await p.evaluate(() => localStorage.clear());
    await go('/', 1000);
    if (!user) {
      for (const [name, url, scrolls] of list) {
        if (ONLY && !ONLY.test(name)) continue;
        await go(url); await shot(name);
        for (let i = 0; i < scrolls.length; i++) { await scroll(scrolls[i]); await shot(`${name}-cuon${i + 1}`); }
      }
      await ctx.close(); return;
    }
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
    await p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, seed()]);
    const ids = await p.evaluate((k) => {
      const d = JSON.parse(localStorage.getItem(k));
      const me = d.accounts.find((a) => a.username === 'benhnhan');
      const pw = d.wounds.find((w) => w.patientId === me.patientId);
      return {
        visit: (d.visits || []).find((v) => v.id === 'V-2')?.id || 'V-2',
        plan: (d.plans.find((x) => x.woundId === 'w-4') || d.plans[0]).protocolId || d.plans[0].id,
        device: d.devices[0].id,
        session: d.sessions[0]?.sessionId,
        report: d.reports[0]?.id,
        log: (d.syncErrors || [])[0]?.id || 'x',
        pWound: pw?.id,
        pSession: (d.sessions.find((s) => s.patientId === me.patientId) || d.sessions[0])?.sessionId,
      };
    }, KEY);
    console.log(role, JSON.stringify(ids));
    for (const [name, url, scrolls] of list(ids)) {
      if (ONLY && !ONLY.test(name)) continue;
      try {
        await go(url, 2000); await shot(name);
        for (let i = 0; i < scrolls.length; i++) { await scroll(scrolls[i]); await shot(`${name}-cuon${i + 1}`); }
      } catch (e) { console.log('lỗi', name, e.message.split('\n')[0]); }
    }
    await ctx.close();
  };
  await run('cong', null, PUBLIC);
  await run('bac-si', 'bacsi', DOCTOR);
  await run('benh-nhan', 'benhnhan', PATIENT);
  await run('quan-tri', 'quantri', ADMIN);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
