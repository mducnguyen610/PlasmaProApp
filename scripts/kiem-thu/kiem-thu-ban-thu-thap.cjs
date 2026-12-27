// Bản thu thập ảnh (EXPO_PUBLIC_APP_VARIANT=thu-thap): khai bác sĩ, không lộ phác đồ và thiết bị, ghi nhận đồng ý, xuất dữ liệu.
// Dựng: EXPO_PUBLIC_APP_VARIANT=thu-thap npx expo export -p web --clear --output-dir dist-thu-thap
// Chạy: node scripts/kiem-thu/kiem-thu-ban-thu-thap.cjs <thư mục bản web thu thập> [thư mục ảnh kết quả] [thư mục bản web đầy đủ]
const fs = require('fs'),
  path = require('path');
const JSZip = require('jszip');
const { pw, serve, KEY, NOW } = require('../chung/lib-ba-vai-tro.cjs');
const { vis, wait, id, btn, field, store, body, seed } = require('../chung/lib-kiem-thu.cjs');
const [web, out, fullWeb] = process.argv.slice(2);
if (!web) throw new Error('Thiếu thư mục bản web thu thập.');
if (out) fs.mkdirSync(out, { recursive: true });

let failed = 0,
  total = 0;
const rec = (code, name, ok, note = '') => {
  total++;
  if (!ok) failed++;
  console.log(
    `${ok ? 'ĐẠT' : 'LỖI'} ${code} ${name}${ok ? '' : ' | ' + String(note).replace(/\s+/g, ' ').slice(0, 300)}`,
  );
};
// Nhãn thuộc phạm vi điều trị không được có trên màn của bản thu thập.
const TREATMENT =
  /phác đồ|máy plasma|sự cố máy|\bmáy TB-|HFP|buổi điều trị|liệu trình|đợt điều trị|giao máy|dữ liệu mô phỏng|bản trình diễn|quản trị viên/i;
const photo =
  'data:image/jpeg;base64,' +
  fs.readFileSync(path.join(__dirname, '../../assets/public-wounds/wound_main-1219.jpg')).toString('base64');
const DATA = `
  const doctor = d.accounts[0].id;
  d.patients.push({ id: 'p-t', code: 'BN-001', identity: 'code_only', researchCode: 'RS-KIEMTHU0001', doctorId: doctor, researchConsent: false, createdAt: '2026-12-20', demographics: [{ age: 61, sex: 'Nam', date: '2026-12-20', by: doctor }] });
  d.wounds.push({ id: 'w-t', patientId: 'p-t', code: 'VT01', location: 'Gót chân phải', startDate: '2026-12-20', status: 'active' });
  d.images.push({ id: 'IMG0001', woundId: 'w-t', patientId: 'p-t', uri: ${JSON.stringify(photo)}, ext: 'jpg', filename: 'BN-001_VT01_IMG0001.jpg', captureDate: '2026-12-20', uploadDate: '2026-12-20', uploadedBy: doctor, source: 'doctor', areaCm2: null, status: 'unlabeled', researchReady: false, history: [],
    label: { imageType: 'data_collection', outline: [[0.3,0.3],[0.7,0.3],[0.7,0.7],[0.3,0.7]], outlineSource: 'manual', confidence: 'certain', quality: 'pass', confirmedAt: '2026-12-20T03:00:00.000Z', confirmedBy: doctor } });
  d.counters = { image: 1, patient: 1 };`;

(async () => {
  const server = await serve(path.resolve(web)),
    browser = await pw.chromium.launch();
  const open = async (width, height, state) => {
    const ctx = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: out ? 2 : 1,
      locale: 'vi-VN',
      hasTouch: true,
      storageState: state,
      acceptDownloads: true,
    });
    const p = await ctx.newPage();
    await p.clock.install({ time: NOW });
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    return {
      ctx,
      p,
      go: async (u) => {
        await p.goto(server.base + u);
        await wait(p, 900);
      },
    };
  };
  const shot = async (p, name) => {
    if (out) await p.screenshot({ path: path.join(out, name + '.png') });
  };
  const { ctx, p, go } = await open(390, 844);
  p.setDefaultTimeout(8000);
  let state;
  try {
    await go('/');
    rec(
      'TT-01',
      'Mở lần đầu: không có màn chọn vai trò, có ô khai tên bác sĩ',
      (await id(p, 'khai-bac-si').isVisible()) && !(await p.getByTestId('demo-patient').count()),
      await body(p),
    );
    rec(
      'TT-02',
      'Kho trống: không tài khoản, hồ sơ, ảnh, máy mẫu',
      !(await store(p)) ||
        (await p.evaluate((k) => {
          const d = JSON.parse(localStorage.getItem(k));
          return ['accounts', 'patients', 'wounds', 'images', 'devices', 'plans', 'sessions', 'reports'].every(
            (x) => d[x].length === 0,
          );
        }, KEY)),
    );
    await shot(p, '01-khai-bac-si');
    await btn(p, 'Bắt đầu').click();
    await wait(p);
    rec('TT-03', 'Bỏ trống họ tên thì không vào được', /Nhập họ tên/.test(await body(p)));
    await field(p, 'Họ tên bác sĩ').fill('  bs. Nguyễn  Kiểm Thử ');
    await btn(p, 'Bắt đầu').click();
    await p.waitForURL('**/doctor');
    await wait(p, 800);
    const d1 = await store(p);
    rec(
      'TT-04',
      'Lưu một tài khoản bác sĩ, tên chuẩn hóa, có quyền xuất',
      d1.accounts.length === 1 &&
        d1.accounts[0].name === 'BS. Nguyễn Kiểm Thử' &&
        d1.accounts[0].role === 'doctor' &&
        d1.accounts[0].researchAccess,
      JSON.stringify(d1.accounts),
    );
    await p.reload();
    await wait(p, 900);
    rec(
      'TT-05',
      'Mở lại vẫn vào đúng tài khoản',
      p.url().endsWith('/doctor') && /BS\. Nguyễn Kiểm Thử/.test(await body(p)),
      p.url(),
    );

    await seed(p, DATA);
    await go('/doctor');
    const tabs = await vis(p.getByTestId('dieu-huong').getByRole('tab')).evaluateAll((l) =>
      l.map((x) => x.getAttribute('aria-label')),
    );
    rec(
      'TT-06',
      'Thanh dưới: Trang chủ, Bệnh nhân, Dữ liệu',
      tabs.join() === 'Trang chủ,Bệnh nhân,Dữ liệu',
      tabs.join(),
    );
    await shot(p, '02-trang-chu');

    const screens = {
      'trang-chu': '/doctor',
      'benh-nhan': '/doctor/patients',
      'hinh-anh': '/doctor/images',
      'danh-gia': '/doctor/evaluations',
      'du-lieu': '/doctor/dataset',
      'cai-dat': '/doctor/account',
      'ho-so': '/patients/p-t',
      vet: '/wounds/w-t',
      'vet-phac-do': '/wounds/w-t?the=phac-do',
      'mot-lan-kham': '/wounds/w-t?the=anh',
      'lich-su': '/wound-history/w-t',
      anh: '/images/IMG0001',
      chup: '/guided-capture?woundId=w-t',
      'phieu-danh-gia': '/evaluate/w-t',
      'sua-vet': '/wound-edit/w-t',
      'nguyen-nhan': '/wound-cause/w-t',
      'yeu-to': '/clinical-form?kind=patient&id=p-t',
      'phan-loai-vet': '/clinical-form?kind=wound&id=w-t',
      'so-sanh': '/compare/w-t',
      'them-benh-nhan': '/patients/new',
      'khao-sat': '/criteria-survey',
      'thong-bao': '/notifications',
      'dieu-khoan': '/terms',
    };
    const leaks = [],
      exposed = [];
    const checkPatientCode = async (name) => {
      const surface = await p.evaluate(() =>
        [
          document.body.innerText,
          ...Array.from(document.querySelectorAll('[aria-label],[title],[alt],input,textarea'), (e) =>
            [e.getAttribute('aria-label'), e.title, e.alt, e.value, e.placeholder].join(' '),
          ),
        ]
          .join('\n')
          .replace(/\s+/g, ' '),
      );
      if (/BN-001|mã hồ sơ|nhập mã bệnh nhân|đối chiếu mã bệnh nhân/i.test(surface)) exposed.push(name);
    };
    for (const [name, url] of Object.entries(screens)) {
      await go(url);
      await checkPatientCode(name);
      const text = await body(p),
        m = text.match(TREATMENT);
      if (m) leaks.push(`${name}: ${text.slice(Math.max(0, m.index - 40), m.index + 40)}`);
      if (text.length < 40) leaks.push(name + ': màn trống');
    }
    rec(
      'TT-07',
      `${Object.keys(screens).length} màn không có chữ về phác đồ, máy, dữ liệu mẫu`,
      !leaks.length,
      leaks.join(' || '),
    );

    const blocked = [
      '/doctor/devices',
      '/devices',
      '/devices/d-1',
      '/connect-device',
      '/session-monitor',
      '/wound-plan/w-t',
      '/device-diagnostics',
      '/plan/p-t',
      '/patient',
      '/patient/schedule',
      '/admin',
      '/admin/dataset',
      '/admin/accounts',
      '/report',
      '/patient-photo',
      '/onboarding',
    ];
    const bad = [];
    for (const u of blocked) {
      await go(u);
      if (new URL(p.url()).pathname !== '/doctor') bad.push(u + ' -> ' + new URL(p.url()).pathname);
    }
    rec('TT-08', `${blocked.length} đường dẫn ngoài phạm vi đều về Trang chủ`, !bad.length, bad.join(', '));

    await go('/help');
    await checkPatientCode('huong-dan');
    const help = await body(p);
    rec(
      'TT-09',
      'Hướng dẫn có bài đồng ý và xuất dữ liệu, không có Máy, Phác đồ',
      /Đồng ý và xuất dữ liệu/.test(help) && !/Phác đồ|Máy/.test(help),
      help,
    );

    await go('/doctor/dataset');
    const why = (await id(p, 'anh-con-thieu').innerText()).replace(/\s+/g, ' '),
      locked = await btn(p, 'Tải bộ dữ liệu').isDisabled();
    rec(
      'TT-10',
      'Chưa đồng ý: 0 ảnh đủ điều kiện, nêu lý do, nút xuất khóa',
      /\b0 ảnh đủ điều kiện/.test(await body(p)) && /Chưa có đồng ý nghiên cứu: 1 ảnh/.test(why) && locked,
      JSON.stringify({ why, locked }),
    );
    await shot(p, '03-du-lieu-chua-dong-y');

    await go('/patients/p-t');
    await shot(p, '04-ho-so-chua-dong-y');
    await btn(p, 'Ghi nhận phiếu đồng ý').click();
    await id(p, 'hop-dong-y').waitFor();
    await wait(p);
    await checkPatientCode('hop-dong-y');
    await btn(p, 'Lưu phiếu đồng ý').click();
    await wait(p, 300);
    rec(
      'TT-11',
      'Thiếu mã phiếu thì không lưu',
      /Nhập mã phiếu đồng ý/.test(await body(p)) && !(await store(p)).patients[0].researchConsent,
    );
    await field(p, 'Ngày ký').fill('31/12/2026');
    await field(p, 'Mã phiếu').fill('PDY-001');
    await btn(p, 'Lưu phiếu đồng ý').click();
    await wait(p, 300);
    rec(
      'TT-12',
      'Ngày ký sau hôm nay thì không lưu',
      /không được sau hôm nay/.test(await body(p)) && !(await store(p)).patients[0].researchConsent,
    );
    await field(p, 'Ngày ký').fill('20/12/2026');
    await shot(p, '05-nhap-phieu');
    await btn(p, 'Lưu phiếu đồng ý').click();
    await wait(p, 900);
    const d2 = await store(p),
      p2 = d2.patients[0];
    rec(
      'TT-13',
      'Lưu đồng ý, ngày ký, mã phiếu, người ghi và nhật ký',
      p2.researchConsent &&
        p2.consentDate === '2026-12-20' &&
        p2.consentForm.code === 'PDY-001' &&
        p2.consentForm.by === d2.accounts[0].id &&
        d2.patientEdits.length >= 2,
      JSON.stringify([p2, d2.patientEdits]),
    );
    await go('/patients/p-t');
    await shot(p, '06-ho-so-da-dong-y');

    await go('/doctor/dataset');
    await checkPatientCode('du-lieu-co-anh');
    rec(
      'TT-MA',
      'Không hiện hay yêu cầu mã hồ sơ trên màn hình, nhãn trợ năng và phiếu đồng ý',
      !exposed.length,
      exposed.join(', '),
    );
    rec('TT-14', 'Đã đồng ý: 1 ảnh đủ điều kiện', /1 ảnh đủ điều kiện/.test(await body(p)), await body(p));
    await shot(p, '07-du-lieu-san-sang');
    await p.getByText('Diện tích', { exact: true }).last().click();
    rec(
      'TT-TEN-1',
      'Ảnh thiếu diện tích vẫn cho đổi cách đặt tên',
      (await btn(p, 'Tải bộ dữ liệu').isDisabled()) && /Chọn cách đặt tên khác/.test(await body(p)),
    );
    await p.getByText('Tên gốc', { exact: true }).last().click();
    rec('TT-TEN-2', 'Chọn lại tên gốc cho phép tải đúng ảnh', await btn(p, 'Tải bộ dữ liệu').isEnabled());
    const [dl] = await Promise.all([p.waitForEvent('download'), btn(p, 'Tải bộ dữ liệu').click()]);
    const zip = await JSZip.loadAsync(fs.readFileSync(await dl.path())),
      names = Object.keys(zip.files);
    const labels = await zip.file('labels.json').async('string'),
      csv = await zip.file('labels.csv').async('string'),
      all = labels + csv + names.join();
    rec(
      'TT-15',
      'ZIP có 1 ảnh PNG, labels.csv, labels.json',
      names.filter((n) => /^images\/.+\.png$/.test(n)).length === 1 && JSON.parse(labels).length === 1,
      names.join(),
    );
    rec(
      'TT-16',
      'ZIP không lộ tên bác sĩ, mã bệnh nhân, mã phiếu; có mã nghiên cứu',
      !/Kiểm Thử|BN-001|PDY-001/.test(all) && /RS-KIEMTHU0001/.test(all) && !dl.suggestedFilename().includes('Nguy'),
      dl.suggestedFilename(),
    );
    rec(
      'TT-17',
      'Tên tệp ghi nguồn theo mã máy',
      /^thuthap_[0-9a-f]{6}_dataset_/.test(dl.suggestedFilename()),
      dl.suggestedFilename(),
    );

    await go('/patients/p-t');
    await btn(p, 'Ghi nhận rút đồng ý').click();
    await wait(p);
    await btn(p, 'Rút đồng ý').click();
    await wait(p, 800);
    await go('/doctor/dataset');
    rec(
      'TT-18',
      'Rút đồng ý: ảnh rời tệp xuất, mã phiếu còn để đối chiếu',
      /0 ảnh đủ điều kiện/.test(await body(p)) && (await store(p)).patients[0].consentForm.code === 'PDY-001',
    );
    rec(
      'TT-TEN-3',
      'Rút đồng ý thì ẩn tùy chọn đặt tên và khóa tải',
      !/Tên ảnh khi xuất/.test(await body(p)) && (await btn(p, 'Tải bộ dữ liệu').isDisabled()),
    );
    state = await ctx.storageState();
    await go('/doctor/account');
    await btn(p, 'Đăng xuất').click();
    await id(p, 'hoi-dang-xuat').waitFor();
    await btn(p, 'Đăng xuất').click();
    await wait(p, 900);
    await btn(p, 'Tiếp tục với BS. Nguyễn Kiểm Thử').click();
    await p.waitForURL('**/doctor');
    rec('TT-19', 'Đăng xuất rồi vào lại, dữ liệu còn nguyên', (await store(p)).patients.length === 1);
  } catch (e) {
    rec('TT', 'Kịch bản chạy hết', false, e.message);
    await shot(p, 'loi');
  }
  rec('TT-JS', 'Không có lỗi JavaScript', !p.errors.length, p.errors.join(' | '));
  await ctx.close();

  // Màn nhỏ: không tràn ngang ở các màn mới hoặc đổi bố cục.
  if (state) {
    const s = await open(320, 568, state),
      over = [];
    for (const [name, u] of [
      ['trang-chu', '/doctor'],
      ['ho-so', '/patients/p-t'],
      ['vet', '/wounds/w-t'],
      ['du-lieu', '/doctor/dataset'],
    ]) {
      await s.go(u);
      const w = await s.p.evaluate(
        () =>
          [...document.querySelectorAll('[role=button],[role=tab],input')]
            .filter((e) => e.checkVisibility() && e.getBoundingClientRect().width)
            .some((e) => {
              const r = e.getBoundingClientRect();
              return r.right > innerWidth + 1 || r.left < -1;
            }) || document.documentElement.scrollWidth > innerWidth,
      );
      if (w) over.push(name);
      await shot(s.p, '320-' + name);
    }
    rec('TT-20', 'Màn 320 × 568 không tràn ngang', !over.length, over.join());
    await s.ctx.close();
  }
  server.close();

  // Bản đầy đủ không đổi: vẫn chọn vai trò, vẫn có Thiết bị, Phác đồ, không có thẻ đồng ý trên giấy.
  if (fullWeb) {
    const f = await serve(path.resolve(fullWeb)),
      c = await browser.newContext({
        viewport: { width: 390, height: 844 },
        locale: 'vi-VN',
        deviceScaleFactor: out ? 2 : 1,
      }),
      q = await c.newPage();
    await q.clock.install({ time: NOW });
    await q.goto(f.base + '/');
    await wait(q, 900);
    const three =
      (await q.getByTestId('demo-doctor').count()) +
      (await q.getByTestId('demo-patient').count()) +
      (await q.getByTestId('demo-admin').count());
    await q.getByTestId('demo-doctor').click();
    await wait(q, 900);
    if (out) await q.screenshot({ path: path.join(out, 'day-du-trang-chu.png') });
    const t = await vis(q.getByTestId('dieu-huong').getByRole('tab')).evaluateAll((l) =>
      l.map((x) => x.getAttribute('aria-label')).join(),
    );
    await q.goto(f.base + '/wounds/w-1');
    await wait(q, 900);
    const wound = await body(q);
    await q.goto(f.base + '/patients/p-1');
    await wait(q, 900);
    if (out) await q.screenshot({ path: path.join(out, 'day-du-ho-so.png') });
    rec(
      'TT-21',
      'Bản đầy đủ giữ ba vai trò, Máy, Phác đồ, không có thẻ đồng ý trên giấy',
      three === 3 &&
        /Máy/.test(t) &&
        !/Dữ liệu/.test(t) &&
        /Phác đồ|Tiếp theo \d/.test(wound) &&
        !(await q.getByTestId('dong-y-thu-thap').count()),
      [three, t].join(' '),
    );
    await c.close();
    f.close();
  }
  await browser.close();
  console.log(`Kết quả: ${total - failed}/${total} đạt.`);
  process.exit(failed ? 1 : 0);
})();
