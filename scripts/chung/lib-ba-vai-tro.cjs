// Danh sách màn và tiện ích dùng chung cho kịch bản chụp ảnh, kiểm thử giao diện Bệnh nhân và Quản trị viên (đồng bộ ba vai trò).
let pw;
try {
  pw = require('playwright');
} catch {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
const http = require('http');
const fs = require('fs');
const path = require('path');
const chonVaiTro = require('./chon-vai-tro.cjs');
const KEY = 'plasmapro.demo.v2';
const NOW = new Date('2026-12-22T02:00:00.000Z');

const PATIENT = (ids) => [
  ['n01-trang-chu', '/patient'],
  ['n02-lich-dieu-tri', '/patient/schedule'],
  ['n03-ho-so-lich-su', '/patient/history'],
  ['n04-thiet-bi', '/patient/device'],
  ['n05-cai-dat', '/patient/account'],
  ['n06-ho-so-vet', `/wounds/${ids.wound}`],
  ['n07-chuan-bi-phien', `/connect-device?woundId=${ids.wound}`],
  ['n08-theo-doi-phien', `/session-monitor?woundId=${ids.wound}`],
  ['n09-chi-tiet-phien', `/session-detail/${ids.session}`],
  ['n10-anh-sau-phien', `/patient-photo?sessionId=${ids.session}`],
  ['n11-bao-trieu-chung', `/report?kind=symptom&woundId=${ids.wound}`],
  ['n12-bao-su-co-may', '/report?kind=device'],
  ['n13-dot-dieu-tri', `/plan/${ids.patient}?woundId=${ids.wound}`],
  ['n14-huong-dan-lan-dau', '/onboarding?review=1'],
  ['n15-tro-giup', '/help'],
  ['n16-dieu-khoan', '/terms'],
  ['n17-can-cu-phap-ly', '/compliance'],
  ['n20-thong-bao', '/notifications'],
  ['n21-anh-vet', `/wounds/${ids.wound}?the=anh`],
  ['n22-nhan-xet', `/wounds/${ids.wound}?the=nhan-xet`],
  ['n23-lich-su-so-do', `/wound-history/${ids.wound}?tab=dien-tich`],
  ['n24-so-sanh-anh', `/compare/${ids.wound}`],
  ['n18-khong-co-quyen', '/admin-account/u-bs2'],
  ['n19-khong-tim-thay', '/khong-co-man-nay'],
];
const ADMIN = (ids) => [
  ['q01-trang-chu', '/admin'],
  ['q02-tai-khoan', '/admin/accounts'],
  ['q03-chi-tiet-tai-khoan', `/admin-account/${ids.doctor}`],
  ['q04-thiet-bi', '/admin/devices'],
  ['q05-chi-tiet-thiet-bi', `/devices/${ids.device}`],
  ['q06-du-lieu', '/admin/dataset'],
  ['q07-loi-dong-bo', '/admin/logs'],
  ['q08-chi-tiet-loi', `/admin-log/${ids.log}`],
  ['q09-tieu-chi', '/admin-criteria'],
  ['q10-chi-tiet-tieu-chi', `/admin-criteria/${ids.criterion}`],
  ['q11-khao-sat', '/admin-survey'],
  ['q12-chan-doan-usb', '/device-diagnostics'],
  ['q13-cai-dat', '/admin/account'],
  ['q17-thong-bao', '/notifications'],
  ['q14-tro-giup', '/help'],
  ['q15-dieu-khoan', '/terms'],
  ['q16-can-cu-phap-ly', '/compliance'],
];
const DOCTOR = (ids) => [
  ['b01-trang-chu', '/doctor'],
  ['b02-benh-nhan', '/doctor/patients'],
  ['b03-hinh-anh', '/doctor/images'],
  ['b04-danh-gia', '/doctor/evaluations'],
  ['b05-thiet-bi', '/doctor/devices'],
  ['b06-cai-dat', '/doctor/account'],
  ['b07-ho-so-bn', `/patients/${ids.patient}`],
  ['b08-ho-so-vet', `/wounds/${ids.wound}`],
  ['b09-thong-bao', '/notifications'],
  ['b10-chi-tiet-may', `/devices/${ids.device}`],
  ['b11-lap-phac-do', `/plan/${ids.patient}`],
  ['b12-dieu-khoan', '/terms'],
  ['b13-khao-sat', '/experience-survey'],
  ['b14-khao-sat-tieu-chi', '/criteria-survey'],
  ['b15-chon-vet-chup', `/patients/${ids.patient}?chup=1`],
  ['b16-lan-kham', `/visits/${ids.visit}?patientId=${ids.evalPatient}&woundId=${ids.evalWound}`],
  ['b17-chi-tiet-anh', `/images/${ids.image}`],
  ['b18-phieu', `/evaluations/${ids.evaluation}`],
  ['b19-phieu-vua-luu', `/evaluations/${ids.evaluation}?saved=1`],
  ['b20-dien-phieu', `/evaluate/${ids.wound}`],
  ['b21-so-sanh', `/compare/${ids.wound}`],
  ['b22-vet-moi', `/wound-new/${ids.patient}`],
  ['b23-sua-vet', `/wound-edit/${ids.wound}`],
  ['b24-nguyen-nhan', `/wound-cause/${ids.wound}`],
  ['b25-benh-nen-va-thuoc', `/clinical-form?kind=patient&id=${ids.patient}`],
  ['b26-sua-benh-nhan', `/patient-edit/${ids.patient}`],
  ['b27-phac-do-cua-vet', `/wound-plan/${ids.wound}`],
  ['b28-chi-tiet-phac-do', `/plan-detail/${ids.protocol}`],
  ['b29-doi-thong-so', `/plan/${ids.patient}?woundId=${ids.wound}`],
  ['b30-lich-su-vet', `/wound-history/${ids.wound}`],
  ['b31-bao-cao', `/reports/${ids.report}`],
  ['b32-huong-dan', '/help'],
  ['b33-can-cu-phap-ly', '/compliance'],
  ['b34-buong-chup', `/guided-capture?woundId=${ids.wound}`],
  ['b35-may-chu', '/server'],
];
const ROLES = { patient: ['benhnhan', PATIENT], admin: ['quantri', ADMIN], doctor: ['bacsi', DOCTOR] };

/** Phục vụ thư mục bản web tĩnh (npx expo export -p web), có đường lùi cho tuyến động. */
function serve(dir) {
  const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.ttf': 'font/ttf',
    '.svg': 'image/svg+xml',
    '.pdf': 'application/pdf',
    '.ico': 'image/x-icon',
  };
  const routes = [];
  const walk = (d, base = '') => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '_expo' || e.name === 'assets') continue;
      const r = base + '/' + e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), r);
      else if (r.includes('[') && r.endsWith('.html'))
        routes.push([
          new RegExp(
            '^' +
              r
                .replace(/\.html$/, '')
                .replace(/\/index$/, '')
                .replace(/[.+?^${}()|\\]/g, '\\$&')
                .replace(/\[[^\]]+\]/g, '[^/]+') +
              '$',
          ),
          r,
        ]);
    }
  };
  walk(dir);
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '') || '/index';
    const direct = [url, url + '.html', url + '/index.html']
      .map((u) => path.join(dir, u))
      .find((f) => f.startsWith(dir) && fs.existsSync(f) && fs.statSync(f).isFile());
    const file = direct || path.join(dir, (routes.find(([re]) => re.test(url)) || [0, '/+not-found.html'])[1]);
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) =>
    server.listen(0, () => ok({ base: `http://localhost:${server.address().port}`, close: () => server.close() })),
  );
}

async function open(browser, base, role, { width = 390, height = 844, seed, scale = 1 } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    locale: 'vi-VN',
    hasTouch: true,
    permissions: ['camera'],
  });
  const page = await ctx.newPage();
  // Đồng hồ vẫn chạy: khóa chống bấm hai lần và thời gian chờ của nút dùng performance.now.
  await page.clock.install({ time: NOW });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e.message).split('\n')[0]));
  await page.goto(base + '/');
  await page.waitForTimeout(700);
  await chonVaiTro(page, ROLES[role][0]);
  const skip = page.getByText('Bỏ qua', { exact: true });
  if (role === 'patient' && (await skip.count())) {
    await skip.first().click();
    await page.waitForTimeout(500);
  }
  if (seed)
    await page.evaluate(
      ([k, f]) => {
        const d = JSON.parse(localStorage.getItem(k));
        new Function('d', f)(d);
        localStorage.setItem(k, JSON.stringify(d));
      },
      [KEY, seed],
    );
  const ids = await page.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem(k));
    const me = d.accounts.find((a) => a.username === 'benhnhan') || d.accounts.find((a) => a.role === 'patient');
    const crit = (d.criteriaCatalogs || d.criteriaVersions || []).at?.(-1);
    // Phiếu theo bộ tiêu chí gần nhất và lần khám, ảnh của phiếu đó, cho các màn bác sĩ.
    const form = d.evaluations.filter((e) => e.criteria).at(-1) || d.evaluations.at(-1);
    const shot = d.images.find((i) => i.id === (form?.criteria?.imageId || form?.imageId));
    const plan = d.plans.find((x) => x.patientId === me.patientId);
    return {
      evaluation: form?.id,
      image: shot?.id || d.images[0]?.id,
      visit: shot?.visitId || form?.visitId,
      evalWound: form?.woundId,
      evalPatient: d.wounds.find((w) => w.id === form?.woundId)?.patientId,
      protocol: plan?.protocolId || plan?.id,
      report: d.reports[0]?.id,
      patient: me.patientId,
      wound: d.wounds.find((w) => w.patientId === me.patientId)?.id,
      session: d.sessions.find((s) => s.patientId === me.patientId)?.sessionId,
      doctor: d.accounts.filter((a) => a.role === 'doctor').at(-1).id,
      device: d.devices[0]?.id,
      log: d.syncErrors[0]?.id,
      criterion: (crit?.groups || crit?.criteria || [])[0]?.id || 'size-area',
    };
  }, KEY);
  const go = async (url, t = 900) => {
    await page.goto(base + url);
    await page.waitForTimeout(t);
  };
  return { ctx, page, ids, go, screens: ROLES[role][1](ids) };
}
module.exports = { pw, KEY, NOW, ROLES, serve, open };
