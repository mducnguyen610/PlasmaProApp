/* global __dirname */
// Dùng chung cho kiem-thu-14-muc-buong-chup.cjs: hồ sơ giả, camera giả, chụp đủ bộ và lưu phiếu, chạy được trên cả hai bản ứng dụng.
const path = require('node:path'),
  fs = require('node:fs');
const { pw, serve, KEY, NOW } = require('./lib-ba-vai-tro.cjs');
const { vis, wait, id, btn, field, store, body, seed } = require('./lib-kiem-thu.cjs');
const { lapCamera, canh } = require('./lib-camera-gia.cjs');
const moBuongChup = require('./mo-buong-chup.cjs');
const chonVaiTro = require('./chon-vai-tro.cjs');

const anhCu = (n) =>
  'data:image/jpeg;base64,' +
  fs.readFileSync(path.join(__dirname, `../../assets/public-wounds/wound_main-${n}.jpg`)).toString('base64');
const DAI = 'cạnh ngoài gót, gần mắt cá, phía trên mép băng ép cũ 2 cm'; // 58 ký tự

/** Hồ sơ giả. Mỗi ca dùng một bệnh nhân riêng, không dùng mã bệnh viện thật. Ngày trên máy thử là 22/12/2026. */
const DU_LIEU = `
  const by = d.accounts.find(a => a.role === 'doctor' && (!d.accounts.some(x => x.username === 'bacsi') || a.username === 'bacsi')).id;
  const bn = (id, code) => d.patients.push({ id, code, identity: 'code_only', researchCode: 'RS-KIEMTHU-' + code, doctorId: by, researchConsent: false, createdAt: '2026-12-20', demographics: [{ age: 61, sex: 'Nam', date: '2026-12-20', by }] });
  const got = { region: 'lower_limb', site: 'heel', area: 'ban_chan', side: 'right' };
  const vet = (id, patientId, code, extra) => d.wounds.push({ id, patientId, code, location: 'Gót chân phải', locationCode: got, locationBy: by, startDate: '2026-12-17', createdAt: '2026-12-20', status: 'active',
    cause: { group: 'burn', subtype: 'thermal_burn', by, at: '2026-12-20T03:00:00.000Z' }, ...extra });
  const anh = (id, woundId, patientId, uri, date) => d.images.push({ id, woundId, patientId, uri, ext: 'jpg', filename: id + '.jpg', captureDate: date, uploadDate: date, uploadedBy: by, source: 'doctor', areaCm2: null, status: 'unlabeled', researchReady: false, history: [] });
  bn('kt-ngay', 'KT-01'); vet('kt-v17', 'kt-ngay', 'KTV17', {}); vet('kt-v18', 'kt-ngay', 'KTV18', { startDate: '2026-12-18' });
  bn('kt-trung', 'KT-02'); vet('kt-ta', 'kt-trung', 'KTVTA', {}); vet('kt-tb', 'kt-trung', 'KTVTB', {});
  bn('kt-coanh', 'KT-03'); vet('kt-ca', 'kt-coanh', 'KTVCA', {}); vet('kt-cb', 'kt-coanh', 'KTVCB', {});
  anh('KTIMG1', 'kt-ca', 'kt-coanh', ${JSON.stringify(anhCu(1219))}, '2026-12-19'); anh('KTIMG2', 'kt-cb', 'kt-coanh', ${JSON.stringify(anhCu(1639))}, '2026-12-18');
  bn('kt-thieu', 'KT-04'); vet('kt-vt', 'kt-thieu', 'KTVVT', { location: '', locationCode: undefined });
  bn('kt-lan', 'KT-05'); vet('kt-l1', 'kt-lan', 'KTVL1', { location: '', locationCode: undefined }); vet('kt-l2', 'kt-lan', 'KTVL2', {}); vet('kt-cu', 'kt-lan', 'KTVCU', { location: 'Cẳng chân trái, ghi tay từ hồ sơ cũ', locationCode: undefined });
  bn('kt-don', 'KT-06'); vet('kt-d', 'kt-don', 'KTVD', {});
  bn('kt-dai', 'KT-07'); vet('kt-dd', 'kt-dai', 'KTVDD', { location: 'Gót chân phải · ${DAI}', locationCode: undefined });
`;
const daHoc = () => {
  const d = JSON.parse(localStorage.getItem('plasmapro.demo.v2'));
  d.accounts.forEach((a) => localStorage.setItem('plasmapro.capture.training.v5.' + a.id, 'done'));
};

/** Đăng nhập và tạo hồ sơ giả một lần, các ca dùng lại trạng thái này trong ngữ cảnh trình duyệt riêng. */
async function chuanBi(web) {
  const server = await serve(path.resolve(web));
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const ctx = await browser.newContext({ locale: 'vi-VN' }),
    p = await ctx.newPage();
  await p.clock.install({ time: NOW });
  await p.goto(server.base + '/');
  const khai = p.getByTestId('khai-bac-si'),
    demo = p.getByTestId('demo-doctor');
  await khai.or(demo).first().waitFor();
  const thuThap = (await khai.count()) > 0;
  if (thuThap) {
    await field(p, 'Họ tên bác sĩ').fill('BS. Kiểm Thử');
    await btn(p, 'Bắt đầu').click();
    await p.waitForURL('**/doctor');
  } else await chonVaiTro(p, 'bacsi');
  await wait(p, 700);
  await seed(p, DU_LIEU);
  await p.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
  const state = await ctx.storageState();
  await ctx.close();
  return { server, browser, state, thuThap };
}

/** Mở một trang riêng cho ca. hoc: false để bác sĩ còn là người mới. */
async function moTrang(
  env,
  { width = 390, height = 844, hoc = true, cam = {}, chu = 1, scale = 1, camera = true } = {},
) {
  const ctx = await env.browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    locale: 'vi-VN',
    hasTouch: true,
    permissions: camera ? ['camera'] : [],
    storageState: env.state,
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(7000);
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(String(e.message).split('\n')[0]));
  await p.clock.install({ time: NOW });
  await lapCamera(p, { camSau: true, ...cam });
  await p.addInitScript(() => {
    const goc = navigator.mediaDevices.getUserMedia;
    window.__moCamera = 0;
    navigator.mediaDevices.getUserMedia = function (...a) {
      window.__moCamera++;
      return goc.apply(this, a);
    };
  });
  await p.addInitScript(() => {
    window.__bam = 0;
    document.addEventListener(
      'click',
      () => {
        window.__bam++;
      },
      true,
    );
  });
  if (chu !== 1)
    await p.addInitScript((chu) => {
      // Chữ lớn của hệ điều hành: nhân cỡ chữ và chiều cao dòng của mọi phần tử chữ, như kiem-thu-ba-vai-tro-bo-cuc.cjs.
      const lam = (root) =>
        root.querySelectorAll?.('[dir],input,textarea').forEach((e) => {
          if (e.dataset.chuLon) return;
          const s = getComputedStyle(e),
            f = parseFloat(s.fontSize),
            l = parseFloat(s.lineHeight);
          e.dataset.chuLon = '1';
          e.style.fontSize = f * chu + 'px';
          if (l) e.style.lineHeight = l * chu + 'px';
        });
      new MutationObserver(() => lam(document)).observe(document, { childList: true, subtree: true });
    }, chu);
  const go = async (url, t = 900) => {
    await p.goto(env.server.base + url);
    await wait(p, t);
  };
  if (hoc) {
    await go('/doctor', 200);
    await p.evaluate(daHoc);
  }
  return { ctx, p, go, canh: (doi) => canh(p, doi) };
}

const mot = async (p, t) => (await vis(p.getByTestId(t)).count()) > 0;
const chuCua = async (p, t) => ((await mot(p, t)) ? (await id(p, t).innerText()).replace(/\s+/g, ' ').trim() : '');
const khung = (p, t) => id(p, t).boundingBox();
/** Hỏi lại tới khi đúng hoặc hết giờ. Đồng hồ của trang là đồng hồ giả nên không dùng waitForFunction. */
const hoi = async (p, xem, t = 6000) => {
  for (const het = Date.now() + t; Date.now() < het; await wait(p, 100)) if (await xem()) return true;
  return false;
};
/** Tiến độ của dải ảnh trên màn chụp. Không in số ra màn nên đọc từ nhãn trợ năng. */
const tienDo = async (p) => ((await mot(p, 'dai-anh')) ? await id(p, 'dai-anh').getAttribute('aria-label') : '');
const soAnh = (p) => vis(p.getByTestId(/^o-anh-\d$/)).count();
const nhap = async (p, vet) => (await store(p)).captureDrafts?.find((x) => x.woundId === vet || x.scope?.includes(vet));
/** Chữ và nhãn trợ năng đang có trên màn. */
const moiChu = (p) =>
  p.evaluate(() =>
    [
      document.body.innerText,
      ...[...document.querySelectorAll('[aria-label],input,textarea')]
        .filter((e) => e.checkVisibility())
        .map((e) => [e.getAttribute('aria-label'), e.value, e.placeholder].join(' ')),
    ]
      .join('\n')
      .replace(/\s+/g, ' '),
  );

async function vao(s, vet, { mode, quet, tuChup } = {}) {
  // Toàn vết bắt đầu bằng ảnh chính diện, nên cảnh mặc định là cảnh thẳng.
  if (!mode || mode === 'Vừa khung' || mode === 'Vết lớn') await s.canh({ nghieng: 0 });
  await s.go('/guided-capture?woundId=' + vet);
  await moBuongChup(s.p, { mode, quet, tuChup });
  await id(s.p, 'huong-dan-chup').waitFor();
}
const dungTuChup = async (p) => {
  if (await vis(p.getByRole('button', { name: 'Tạm dừng tự chụp' })).count()) {
    await btn(p, 'Tạm dừng tự chụp').click();
    await wait(p, 450);
  }
};
/** Chụp tay một ảnh. cho: số ảnh phải có sau đó, 0 khi ảnh cuối đưa sang màn khác. */
async function chup(p, cho) {
  await dungTuChup(p);
  await id(p, 'nut-chup-bo').click();
  if (cho) await hoi(p, async () => (await soAnh(p)) >= cho || !(await mot(p, 'nut-chup-bo')));
  await wait(p, 700);
}
/** Năm cảnh toàn vết khác góc, không sinh cảnh báo gần trùng. */
const GOC = [
  { dx: 0, dy: 0, nghieng: 0 },
  { dx: -90, dy: 40, nghieng: 25 },
  { dx: 90, dy: 50, nghieng: 32 },
  { dx: 30, dy: -70, nghieng: 38 },
  { dx: -40, dy: 100, nghieng: 28 },
];
/** Năm cảnh từng phần theo hướng quét sang phải, vùng chung khoảng 80%. */
const PHAN = [0, 1, 2, 3, 4].map((i) => ({ dx: 360 - 180 * i, dy: 0, nghieng: 0 }));
const CAM_PHAN = { temYen: true, tem2: [110, 700], hoaTiet: true, vet: false };
async function chupBo(s, { tu = 1, den = 5, canhBo = GOC } = {}) {
  await dungTuChup(s.p);
  for (let n = tu; n <= den; n++) {
    await s.canh(canhBo[n - 1]);
    await wait(s.p, 1100);
    await chup(s.p, n === 5 ? 0 : n);
  }
}
const cham = async (p, t, x = 0.5, y = 0.5) => {
  const o = await khung(p, t);
  await p.mouse.click(o.x + o.width * x, o.y + o.height * y);
};
const tap = async (p, t) => {
  await id(p, t).click();
  await wait(p, 260);
};
const chon = async (p, t, v) => {
  if (await mot(p, t + '-mo-bang')) await tap(p, t + '-mo-bang');
  await tap(p, t + '-' + v);
};

/** Chờ màn viền có đề xuất, chưa có thì chạm vào vết để tìm. */
async function coVien(p) {
  await id(p, 'anh-duong-vien').waitFor();
  await wait(p, 900);
  if (!(await btn(p, 'Đúng').count())) {
    await cham(p, 'anh-duong-vien');
    await btn(p, 'Đúng').waitFor();
    await wait(p, 500);
  }
}
/** Trả lời câu hỏi về ảnh đo nếu đang hiện. Hỏi sau khi duyệt viền, bộ từng phần thì hỏi lúc lưu. */
async function traLoiAnhDo(p) {
  if (await mot(p, 'hoi-anh-dat')) {
    await btn(p, 'Đạt').click();
    await wait(p, 700);
  }
}
/** Từ màn viền: xác nhận bờ và tem, trả lời ảnh đo Đạt rồi sang phiếu. */
async function xacNhanVien(p) {
  await coVien(p);
  await btn(p, 'Đúng').click();
  await wait(p, 900);
  await traLoiAnhDo(p);
  await datHuong(p);
}
/** Chạm một lần trên ảnh đo để đặt hướng cơ thể, nếu màn đang hỏi. */
async function datHuong(p) {
  if (!(await mot(p, 'anh-huong-dau'))) return;
  const o = await id(p, 'anh-huong-dau').boundingBox();
  await p.mouse.click(o.x + o.width / 2, o.y + o.height * 0.85);
  await wait(p, 300);
  await btn(p, 'Xác nhận hướng').click();
  await wait(p, 700);
}
/** Điền phiếu tới bước Xem lại, chưa lưu. */
async function dienPhieu(p, { sections } = {}) {
  await wait(p, 600);
  if (sections) {
    await vis(p.getByRole('radio', { name: 'Chưa có số đo', exact: true }))
      .last()
      .click();
    await vis(p.getByRole('checkbox', { name: /Mô hạt/ }))
      .last()
      .click();
  } else {
    await btn(p, 'Ghi lý do không khoanh được').click();
    await p.getByLabel('Lý do không khoanh được vùng mô').last().fill('Ranh giới mô không rõ');
  }
  await btn(p, 'Tiếp tục').click();
  await wait(p);
  await tap(p, 'tc-size-edge-rolled');
  await tap(p, 'tc-size-undermining-none');
  await tap(p, 'tc-size-depth-class-superficial');
  await btn(p, 'Tiếp tục').click();
  await wait(p);
  await tap(p, 'tc-exu-amount-none');
  await tap(p, 'tc-peri-skin-intact');
  await btn(p, 'Tiếp tục').click();
  await wait(p);
  await tap(p, 'nguon-doctor_exam');
  await tap(p, 'tc-sym-pain-3');
  if (await mot(p, 'tc-course-progress-insufficient')) await tap(p, 'tc-course-progress-insufficient');
  await btn(p, 'Tiếp tục').click();
  await wait(p);
  await tap(p, 'tc-sym-infection-none_observed');
  await btn(p, 'Xem lại').click();
  await wait(p, 900);
}
/** Lưu phiếu, xác nhận đã xem các cảnh báo nếu có, trả lời ảnh đo Đạt. Trả về dữ liệu đã lưu. */
async function luuPhieu(p, { sections } = {}) {
  if (sections)
    await vis(p.getByRole('radio', { name: 'Đã phủ đủ' }))
      .last()
      .click();
  await wait(p);
  await btn(p, 'Lưu ảnh và phiếu').click();
  await wait(p, 600);
  if (await btn(p, 'Đã xem, lưu phiếu').count()) await btn(p, 'Đã xem, lưu phiếu').click();
  await wait(p, 400);
  await traLoiAnhDo(p);
  await p.waitForURL(/\/evaluations\//);
  await wait(p, 900);
  return store(p);
}
module.exports = {
  datHuong,
  traLoiAnhDo,
  KEY,
  NOW,
  DAI,
  tienDo,
  vis,
  wait,
  id,
  btn,
  field,
  store,
  body,
  seed,
  canh,
  chuanBi,
  moTrang,
  mot,
  chuCua,
  khung,
  hoi,
  soAnh,
  nhap,
  moiChu,
  vao,
  dungTuChup,
  chup,
  chupBo,
  GOC,
  PHAN,
  CAM_PHAN,
  cham,
  tap,
  chon,
  coVien,
  xacNhanVien,
  dienPhieu,
  luuPhieu,
  moBuongChup,
};
