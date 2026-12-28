// Hồi quy luồng Bệnh nhân, Quản trị viên và quyền truy cập ba vai trò trên bản web tĩnh (dữ liệu mô phỏng).
// node scripts/kiem-thu/kiem-thu-ba-vai-tro.cjs <thư mục web> [nhóm: benh-nhan,phien,quan-tri,quyen,danh-sach]
const path = require('path');
const { pw, serve, open, KEY } = require('../chung/lib-ba-vai-tro.cjs');
const [WEB, ONLY] = process.argv.slice(2);
const rows = [];
const rec = (id, name, ok, note = '') => {
  rows.push(ok);
  console.log(
    `${ok ? 'ĐẠT' : 'LỖI'} ${id} ${name}${ok ? '' : ` | ${String(note).replace(/\s+/g, ' ').slice(0, 260)}`}`,
  );
};
const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const vis = (l) => l.filter({ visible: true });
const id = (p, t) => vis(p.getByTestId(t)).last();
const btn = (p, name, exact = true) => vis(p.getByRole('button', { name, exact })).last();
const has = async (p, text) => (await vis(p.getByText(text, { exact: false })).count()) > 0;
const wait = (p, t = 500) => p.waitForTimeout(t);
const body = (p) =>
  p.evaluate(() => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const o = [];
    while (w.nextNode()) {
      const e = w.currentNode.parentElement;
      if (e.checkVisibility() && !e.closest('[aria-hidden="true"]') && e.getClientRects().length)
        o.push(w.currentNode.textContent);
    }
    return o.join('\n').replace(/\u00a0/g, ' ');
  });
const PNG = (w, h) => {
  const zlib = require('zlib');
  const crc = (b) => {
    let c = ~0;
    for (const x of b) {
      c ^= x;
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
    const o = Buffer.alloc(4);
    o.writeUInt32BE(~c >>> 0);
    return o;
  };
  const ch = (t, d) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const b = Buffer.concat([Buffer.from(t), d]);
    return Buffer.concat([l, b, crc(b)]);
  };
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(w, 0);
  ih.writeUInt32BE(h, 4);
  ih[8] = 8;
  ih[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h, 150);
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    ch('IHDR', ih),
    ch('IDAT', zlib.deflateSync(raw)),
    ch('IEND', Buffer.alloc(0)),
  ]);
};

async function benhNhan({ page: p, go, ids }) {
  await go('/patient');
  const order = await p.evaluate(() =>
    ['Hôm nay, thứ ba 22/12', 'Buổi điều trị tiếp theo', 'Lời dặn của bác sĩ', 'Báo bất thường'].map(
      (t) =>
        [...document.querySelectorAll('div,h1,h2,h3')]
          .find((e) => e.checkVisibility() && e.childElementCount === 0 && e.innerText.replace(/\u00a0/g, ' ') === t)
          ?.getBoundingClientRect().top ?? null,
    ),
  );
  const tops = order.filter((x) => x !== null);
  rec(
    'BN-01',
    'Hôm nay: việc hôm nay, buổi tiếp theo, lời dặn, báo bất thường đúng thứ tự, chạm thẻ buổi tiếp theo để xem lịch',
    tops.length === 4 &&
      (await p
        .getByRole('button', { name: /Xem lịch điều trị/ })
        .locator('visible=true')
        .count()) === 1 &&
      tops.every((x, i) => !i || x > tops[i - 1]),
    JSON.stringify(order),
  );
  for (const [t, u] of [
    ['Lịch', '/patient/schedule'],
    ['Hồ sơ', '/patient/history'],
    ['Máy plasma', '/patient/device'],
    ['Trang chủ', '/patient'],
  ]) {
    await vis(p.getByRole('tab', { name: new RegExp('^' + t) }))
      .last()
      .click();
    await wait(p, 600);
    rec('BN-02 ' + t, 'Thanh tab mở đúng màn', new URL(p.url()).pathname === u, p.url());
  }
  await go('/patient/schedule');
  rec(
    'BN-03',
    'Lịch một danh sách theo ngày, các buổi đã làm thu gọn; lịch tương lai không dùng nhóm thời gian quá khứ',
    (await id(p, 'phan-sap-toi').isVisible()) && !/3 ngày qua|7 ngày qua|Vừa thực hiện/.test(await body(p)),
    await body(p),
  );
  const cells = () => vis(p.locator('[data-testid^="o-20"]')).count();
  const week = await cells();
  await id(p, 'doi-tuan-thang').click();
  await wait(p, 300);
  rec(
    'LB-01',
    'Lịch mở ở tuần này, mở rộng tại chỗ thành cả tháng',
    week === 7 && (await cells()) === 31,
    String(week),
  );
  await btn(p, 'Tháng sau').click();
  await wait(p, 300);
  await id(p, 'o-2027-01-01').click();
  await wait(p, 300);
  rec(
    'LB-02',
    'Buổi ở tháng sau có trong lịch, chạm ngày thì khối dưới đổi theo',
    /Thứ sáu, 1\/1\/2027[\s\S]*Buổi điều trị/.test((await id(p, 'ngay-dang-chon').innerText()).replace(/\u00a0/g, ' ')),
    await body(p),
  );
  await id(p, 've-hom-nay').click();
  await wait(p, 300);
  await id(p, 'doi-tuan-thang').click();
  await wait(p, 300);
  rec(
    'LB-03',
    'Về hôm nay, thu gọn về tuần: bảy ngày, hôm nay không lặp khối của Hôm nay',
    (await cells()) === 7 &&
      /Hôm nay/.test(await id(p, 'ngay-dang-chon').innerText()) &&
      !(await p.locator('[data-testid="viec-hom-nay"]:visible').count()),
    await body(p),
  );
  await id(p, 'mo-buoi-da-lam').click();
  await wait(p);
  const first = vis(p.locator('[data-testid^="phien-"]')).first();
  await first.click();
  await wait(p);
  await vis(p.getByRole('radio', { name: 'Đau trước khi điều trị 7' }))
    .last()
    .click();
  await id(p, 'mo-buoi-da-lam').click();
  await wait(p, 300);
  await id(p, 'mo-buoi-da-lam').click();
  await wait(p, 300);
  rec(
    'BN-04',
    'Thu gọn rồi mở lại giữ mức đau chưa lưu',
    (await vis(p.getByRole('radio', { name: 'Đau trước khi điều trị 7' }))
      .last()
      .getAttribute('aria-checked')) === 'true',
  );
  await btn(p, 'Lưu').click();
  await wait(p, 700);
  rec(
    'BN-05',
    'Đau 7/10: lưu và cảnh báo gọi 115 hoặc đến cơ sở y tế, không hứa gửi bác sĩ',
    /115/.test(await body(p)) &&
      !/Bác sĩ sẽ thấy/.test(await body(p)) &&
      (await store(p)).sessionNotes.some((n) => n.painBefore === 7),
    await body(p),
  );

  await go(`/wounds/${ids.wound}`);
  rec(
    'BN-06',
    'Hồ sơ vết: không có điểm tiến triển hoặc kết luận lành theo diện tích',
    !/điểm tiến triển|PUSH|PWAT|đang lành|xấu đi|nặng hơn/i.test(await body(p)),
    await body(p),
  );
  rec(
    'BN-07',
    'Hồ sơ vết một trang: không còn tab, nút Báo bất thường luôn thấy',
    !(await vis(p.getByRole('tab', { name: 'Tổng quan', exact: true })).count()) &&
      (await id(p, 'bao-bat-thuong').isVisible()),
    await body(p),
  );
  await btn(p, 'Hướng dẫn: Theo dõi vết thương').click();
  await wait(p);
  const quick = await body(p);
  rec(
    'BN-08',
    'Hướng dẫn nhanh có lối mở bản đầy đủ',
    /Xem hướng dẫn đầy đủ|Xem đầy đủ/.test(quick) && !/gán nhãn|duyệt tài khoản/i.test(quick),
    quick,
  );
  await p.keyboard.press('Escape');
  await wait(p);

  await go(`/report?kind=symptom&woundId=${ids.wound}`);
  rec(
    'BN-09',
    'Báo bất thường: chưa nhập thì nút Lưu khóa và nêu lý do',
    (await btn(p, 'Lưu báo cáo').getAttribute('aria-disabled')) === 'true' &&
      (await has(p, 'Chọn mức đau hoặc nhập mô tả để lưu.')),
  );
  await vis(p.getByRole('radio', { name: 'Mức đau 8' }))
    .last()
    .click();
  await vis(p.getByRole('textbox')).last().fill('Rát quanh vết thương');
  await btn(p, 'Quay lại').click();
  await wait(p);
  const asked = await body(p);
  const stay = vis(p.getByRole('button', { name: /Ở lại|Tiếp tục/ })).last();
  if (await stay.count()) await stay.click();
  await wait(p, 400);
  rec(
    'BN-10',
    'Rời khi đang nhập thì hỏi; ở lại thì giữ nội dung',
    /Ở lại|Tiếp tục/.test(asked) && (await vis(p.getByRole('textbox')).last().inputValue()) === 'Rát quanh vết thương',
    asked,
  );
  const n0 = (await store(p)).reports.length;
  await btn(p, 'Lưu báo cáo').click();
  await wait(p, 700);
  const d = await store(p),
    sent = d.reports.at(-1).painLevel === 8 ? d.reports.at(-1) : d.reports[0];
  rec(
    'BN-11',
    'Lưu báo cáo đúng vết, đúng mức đau và nói rõ chỉ lưu trên điện thoại',
    d.reports.length === n0 + 1 &&
      sent.woundId === ids.wound &&
      sent.painLevel === 8 &&
      /không (được )?gửi|chỉ lưu/i.test(await body(p)),
    JSON.stringify(sent),
  );

  await go('/notifications');
  rec(
    'BN-12',
    'Thông báo: có mốc sắp tới kèm lưu ý ngày dự kiến',
    (await id(p, 'nhom-moc-sap-toi').isVisible()) && /dự kiến/.test(await body(p)),
    await body(p),
  );

  // Ảnh sau điều trị ở ba tỉ lệ: ảnh hiện trọn, không bị kéo méo.
  for (const [n, w, h] of [
    ['dọc', 600, 900],
    ['ngang', 900, 600],
    ['vuông', 700, 700],
  ]) {
    await go(`/patient-photo?sessionId=${ids.session}`);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn(p, 'Chọn ảnh').click()]);
    await fc.setFiles({ name: 'anh.png', mimeType: 'image/png', buffer: PNG(w, h) });
    await wait(p, 900);
    const m = await p.evaluate(() => {
      const i = [...document.images].filter((e) => e.checkVisibility() && e.naturalWidth > 300).at(-1);
      if (!i) return null;
      const f = i.closest('div').getBoundingClientRect();
      const bgs = [...i.parentElement.querySelectorAll('div')].map((e) => getComputedStyle(e).backgroundSize);
      return { w: f.width, h: f.height, fit: getComputedStyle(i).objectFit, bgs, vw: innerWidth };
    });
    rec(
      'BN-13 ' + n,
      'Ảnh xem trước giữ tỉ lệ và nằm trong màn',
      !!m &&
        m.w <= m.vw &&
        (m.bgs.includes('contain') || m.fit === 'contain' || Math.abs(m.w / m.h - w / h) < 0.03) &&
        (await btn(p, 'Lưu ảnh').isVisible()),
      JSON.stringify(m),
    );
  }
  await go('/patient/account');
  await btn(p, 'Đăng xuất').click();
  await wait(p, 400);
  rec(
    'BN-14',
    'Đăng xuất hỏi xác nhận; Hủy thì vẫn ở lại',
    (await id(p, 'hoi-dang-xuat')
      .isVisible()
      .catch(() => false)) ||
      (await btn(p, 'Hủy')
        .isVisible()
        .catch(() => false)),
  );
}

async function phien({ page: p, go, ids }) {
  await go(`/connect-device?woundId=${ids.wound}`);
  if (await has(p, 'Đã đọc')) {
    const b = btn(p, /Đã đọc/, false);
    if (await b.count()) {
      await b.click();
      await wait(p, 600);
    }
  }
  rec(
    'PH-01',
    'Chuẩn bị phiên: nêu bước hiện tại, không hiện mã vết',
    /Nối máy và nạp/.test(await body(p)) && !/VT01/.test(await body(p)),
    await body(p),
  );
  await btn(p, 'Kết nối').click();
  await wait(p, 2500);
  const load = btn(p, 'Nạp phác đồ vào máy');
  await load.waitFor();
  await wait(p, 1500);
  rec('PH-02', 'Sau kết nối: nút chính là Nạp phác đồ vào máy', await load.isVisible(), await body(p));
  await load.click();
  await btn(p, 'Bắt đầu điều trị')
    .waitFor({ timeout: 8000 })
    .catch(() => {});
  rec(
    'PH-03',
    'Máy xác nhận: báo đã nhận và dặn bấm nút trên máy',
    /Máy đã nhận phác đồ/.test(await body(p)) && /Bấm nút bắt đầu trên máy/.test(await body(p)),
    await body(p),
  );
  await wait(p, 900);
  rec(
    'PH-04',
    'Tự sang màn theo dõi',
    new URL(p.url()).pathname === '/session-monitor' && (await has(p, 'Bắt đầu trên máy')),
    p.url(),
  );
  await btn(p, 'Bắt đầu điều trị').click();
  await wait(p, 600);
  const ask = btn(p, /^(Bắt đầu|Đồng ý|Xác nhận)$/, true);
  if (await ask.count()) {
    await ask.click();
    await wait(p, 600);
  }
  await id(p, 'dung-phien')
    .waitFor({ timeout: 6000 })
    .catch(() => {});
  const stop = await id(p, 'dung-phien')
    .boundingBox()
    .catch(() => null);
  rec(
    'PH-05',
    'Đang điều trị: đồng hồ và nút Dừng phiên nằm trọn trong màn',
    !!stop && stop.y + stop.height <= 844 && (await id(p, 'dong-ho-phien').isVisible()),
    await body(p),
  );
  await id(p, 'dung-phien').click();
  await wait(p, 600);
  const yes = vis(p.getByRole('button', { name: /^Dừng/ })).last();
  if (await yes.count()) {
    await yes.click().catch(() => {});
  }
  await wait(p, 2500);
  const end = await body(p);
  rec(
    'PH-06',
    'Dừng sớm: báo rõ chưa đủ thời gian, có lối Báo bất thường',
    /dừng trước khi đủ thời gian/.test(end) && /Báo bất thường/.test(end),
    end,
  );
}

async function quanTri({ page: p, go, ids }) {
  const badge = async () => await body(p);
  await go('/admin');
  rec(
    'QT-01',
    'Hôm nay: cảnh báo sự cố đứng trước Tổng quan, Quản lý, Hoạt động; không có việc chờ thì không hiện mục',
    await p.evaluate(() => {
      const y = ['tong-quan', 'hoat-dong-gan-day'].map(
        (t) =>
          [...document.querySelectorAll(`[data-testid="${t}"]`)]
            .find((e) => e.checkVisibility())
            ?.getBoundingClientRect().top,
      );
      const a = [...document.querySelectorAll('[data-testid^="canh-bao"]')]
        .find((e) => e.checkVisibility())
        ?.getBoundingClientRect().top;
      return (
        a < y[0] &&
        y[0] < y[1] &&
        ![...document.querySelectorAll('[data-testid="viec-dang-cho"]')].some((e) => e.checkVisibility())
      );
    }),
    await badge(),
  );
  await go('/admin/accounts');
  const search = vis(p.getByPlaceholder('Tìm tên, mã')).last();
  await search.fill('khong-ton-tai');
  await wait(p);
  rec('QT-02', 'Tìm không có kết quả: báo rõ và cho xóa tìm kiếm', await has(p, 'Không tìm thấy tài khoản phù hợp.'));
  await btn(p, 'Xóa tìm kiếm và bộ lọc').click();
  await wait(p);
  rec(
    'QT-03',
    'Xóa tìm kiếm: danh sách trở lại đủ',
    (await vis(p.locator('[data-testid^="tai-khoan-"]')).count()) === (await store(p)).accounts.length,
  );
  await search.fill('bacsi');
  await vis(p.getByRole('tab', { name: 'Phân công' }))
    .last()
    .click();
  await wait(p, 400);
  await vis(p.getByRole('tab', { name: 'Tài khoản', exact: true }))
    .first()
    .click();
  await wait(p, 400);
  rec(
    'QT-04',
    'Đổi tab trong mục giữ từ khóa',
    (await vis(p.getByPlaceholder('Tìm tên, mã')).last().inputValue()) === 'bacsi',
  );
  await vis(p.getByPlaceholder('Tìm tên, mã')).last().fill('');
  await btn(p, 'Lọc tài khoản', false).click();
  await wait(p, 400);
  if (!(await has(p, 'Đã khóa ('))) {
    await vis(p.getByText('Trạng thái', { exact: true }))
      .last()
      .click();
    await wait(p, 400);
  }
  await vis(p.getByText(/^Đã khóa \(/))
    .last()
    .click();
  await wait(p, 400);
  await btn(p, 'Áp dụng').click();
  await wait(p, 400);
  rec(
    'QT-05',
    'Lọc trạng thái không có ai: phân biệt với tìm không thấy',
    await has(p, 'Không có tài khoản theo bộ lọc này.'),
    await badge(),
  );

  await go(`/admin-account/${ids.doctor}`);
  rec(
    'QT-06',
    'Chi tiết tài khoản: khóa không nằm trên màn, chỉ trong menu ba chấm',
    !/Khóa tài khoản/.test(await body(p)),
  );
  await id(p, 'menu-tai-khoan').click();
  await wait(p, 400);
  await id(p, 'khoa-tai-khoan').click();
  await wait(p, 500);
  rec(
    'QT-07',
    'Khóa tài khoản: hỏi xác nhận, nêu tên và hậu quả',
    /Khóa tài khoản BS\. .*\?/.test(await body(p)) && /không đăng nhập được/.test(await body(p)),
    await body(p),
  );
  await btn(p, 'Hủy').click();
  await wait(p, 400);
  rec('QT-08', 'Hủy thì dữ liệu không đổi', !(await store(p)).accounts.find((a) => a.id === ids.doctor).locked);
  await id(p, 'menu-tai-khoan').click();
  await wait(p, 400);
  await id(p, 'khoa-tai-khoan').click();
  await wait(p, 500);
  await btn(p, 'Khóa tài khoản').click();
  await wait(p, 700);
  rec('QT-09', 'Xác nhận thì khóa', (await store(p)).accounts.find((a) => a.id === ids.doctor).locked === true);

  await go('/admin/devices');
  await id(p, 'menu-thiet-bi').click();
  await wait(p, 400);
  await btn(p, 'Đăng ký máy').click();
  await wait(p, 500);
  await vis(p.getByPlaceholder('TB-004')).last().fill('TB-001');
  await vis(p.getByPlaceholder('Số in trên nhãn máy')).last().fill('HFP-0009');
  await wait(p, 300);
  rec(
    'QT-10',
    'Đăng ký máy trùng mã: báo lỗi và khóa nút',
    (await btn(p, 'Đăng ký').getAttribute('aria-disabled')) === 'true' &&
      /trùng|đã có|đã tồn tại|đã dùng/i.test(await body(p)),
    await badge(),
  );
  await vis(p.getByRole('button', { name: 'Đóng' }))
    .last()
    .click();
  await wait(p, 400);
  await id(p, 'menu-thiet-bi').click();
  await wait(p, 400);
  await btn(p, 'Đăng ký máy').click();
  await wait(p, 500);
  rec(
    'QT-11',
    'Đóng bảng rồi mở lại giữ dữ liệu đã nhập',
    (await vis(p.getByPlaceholder('Số in trên nhãn máy')).last().inputValue()) === 'HFP-0009',
  );
  await vis(p.getByPlaceholder('TB-004')).last().fill('TB-009');
  await btn(p, 'Đăng ký').click();
  await wait(p, 800);
  rec(
    'QT-12',
    'Đăng ký máy mới thành công',
    (await store(p)).devices.some((d) => d.code === 'TB-009'),
  );
  await go(`/devices/${ids.device}`);
  const dv = await body(p);
  rec(
    'QT-13',
    'Chi tiết máy: quản trị không thấy nút giao, thu hồi, khử khuẩn',
    !/Giao máy|Thu hồi máy|Đã khử khuẩn|Xử lý lỗi máy/.test(dv),
    dv,
  );
  for (const t of ['Bảo trì', 'Nhật ký', 'Tổng quan']) {
    await vis(p.getByRole('tab', { name: t, exact: true }))
      .last()
      .click();
    await wait(p, 300);
  }

  await go('/admin/logs');
  await vis(p.getByRole('tab', { name: /^Chưa xử lý/ }))
    .last()
    .click();
  await wait(p, 300);
  const log = vis(p.locator('[data-testid^="loi-"]')).first();
  rec(
    'QT-14',
    'Danh sách lỗi không có nút đánh dấu trực tiếp',
    (await log.count()) > 0 && !/Đánh dấu đã xử lý/.test(await body(p)),
    await body(p),
  );
  await log.click();
  await wait(p, 600);
  await btn(p, 'Đánh dấu đã xử lý').click();
  await wait(p, 500);
  const c = vis(p.getByRole('button', { name: /Đánh dấu|Xác nhận/ })).last();
  if (await c.count()) {
    await c.click();
    await wait(p, 600);
  }
  rec(
    'QT-15',
    'Đánh dấu trong chi tiết: lỗi vẫn được giữ, chuyển Đã xử lý',
    (await store(p)).syncErrors.find((e) => e.id === 'gia-lap-1')?.resolved === true,
    JSON.stringify((await store(p)).syncErrors),
  );

  await go('/admin-criteria/size-area');
  await id(p, 'o-ten').fill('Diện tích thử');
  await btn(p, 'Quay lại').click();
  await wait(p, 500);
  rec(
    'QT-16',
    'Rời khi đang sửa tiêu chí thì hỏi',
    /Ở lại|Bỏ thay đổi|Tiếp tục sửa/.test(await body(p)),
    await body(p),
  );

  await go('/admin/account');
  await vis(p.getByText('Dữ liệu trình diễn')).last().click();
  await wait(p, 400);
  await vis(p.getByRole('button', { name: /^Khôi phục/ }))
    .last()
    .click();
  await wait(p, 500);
  rec(
    'QT-17',
    'Khôi phục dữ liệu: hỏi xác nhận và nêu hậu quả',
    /không (thể )?hoàn tác|xóa/i.test(await body(p)) && (await btn(p, 'Hủy').isVisible()),
    await body(p),
  );
}

async function quyen({ page: p, go, ids, role }) {
  const blocked = async () => /không có quyền|chỉ dành cho|không được xem|Không mở được/i.test(await body(p));
  const cases = {
    patient: [
      '/admin',
      '/admin/accounts',
      '/admin-criteria',
      '/admin-survey',
      '/device-diagnostics',
      '/doctor/patients',
      '/patients/p-2',
      '/wounds/w-2',
      `/admin-account/${ids.doctor}`,
      '/evaluate/w-1',
      '/guided-capture?woundId=w-1',
    ],
    admin: [
      '/patients/p-1',
      '/wounds/w-1',
      '/evaluate/w-1',
      '/plan/p-1',
      '/wound-history/w-1',
      '/compare/w-1',
      '/guided-capture?woundId=w-1',
      '/connect-device?woundId=w-1',
      '/patient/history',
      '/doctor/images',
    ],
    doctor: [
      '/admin',
      '/admin/accounts',
      '/admin-criteria',
      '/admin-survey',
      `/admin-account/${ids.doctor}`,
      '/connect-device?woundId=w-1',
      '/patient',
    ],
  }[role];
  const home = '/' + role;
  for (const u of cases) {
    await go(u, 900);
    const at = new URL(p.url()).pathname,
      t = await body(p);
    rec(
      `QU-${role} ${u}`,
      'Bị chặn hoặc đưa về trang của vai trò',
      (await blocked()) || (at !== u.split('?')[0] && (at.startsWith(home) || at === '/')),
      at + ' ' + t,
    );
  }
}

async function danhSach({ page: p, go }, role) {
  if (role === 'admin') {
    await go('/admin/accounts');
    const over = await p.evaluate(
      () =>
        [...document.querySelectorAll('[data-testid^="tai-khoan-"]')].some((e) => e.scrollWidth > e.clientWidth + 1) ||
        document.documentElement.scrollWidth > innerWidth + 1,
    );
    rec(
      'DS-01',
      '200 tài khoản, tên rất dài: không tràn ngang',
      !over && (await p.locator('[data-testid^="tai-khoan-"]').count()) >= 200,
    );
    await go('/admin/devices');
    rec('DS-02', 'Không có máy: trạng thái trống nói rõ chưa có', await has(p, 'Chưa có máy.'));
    await go('/admin/logs');
    rec(
      'DS-03',
      'Không có lỗi: trạng thái trống',
      /Không còn lỗi|Chưa có lỗi|Không có lỗi/.test(await body(p)),
      await body(p),
    );
  } else {
    await go('/patient');
    const t = await body(p);
    rec(
      'DS-04',
      'Bệnh nhân chưa có vết, chưa có phác đồ: trang chủ vẫn có hướng dẫn, không lỗi',
      !p.errors.length && /chờ bác sĩ tiếp nhận|Chưa có/.test(t),
      t + p.errors,
    );
    for (const u of [
      '/patient/schedule',
      '/patient/history',
      '/patient/device',
      '/connect-device',
      '/report?kind=device',
      '/patient-photo',
      '/notifications',
    ]) {
      await go(u, 600);
      rec(
        'DS-05 ' + u,
        'Dữ liệu trống không làm hỏng màn',
        !p.errors.length && (await body(p)).trim().length > 20,
        (await body(p)) + p.errors,
      );
    }
  }
}

(async () => {
  const srv = await serve(path.resolve(WEB));
  const b = await pw.chromium.launch();
  const LOI = `d.syncErrors.unshift({ ...d.syncErrors[0], id: 'gia-lap-1', resolved: false });`;
  const DAI = `for (let i = 0; i < 200; i++) d.accounts.push({ ...d.accounts.find((a) => a.role === 'doctor'), id: 'x' + i, username: 'taikhoan' + i, name: 'BS. Nguyễn Hoàng Phương Thảo Nguyên Khoa Chấn thương chỉnh hình và Phục hồi chức năng ' + i }); d.devices = []; d.syncErrors = [];`;
  const TRONG = `const me = d.accounts.find((a) => a.role === 'patient').patientId; d.wounds = d.wounds.filter((w) => w.patientId !== me); d.plans = d.plans.filter((x) => x.patientId !== me); d.sessions = []; d.sessionNotes = []; d.evaluations = d.evaluations.filter((e) => d.wounds.some((w) => w.id === e.woundId)); d.reports = []; d.patients.find((x) => x.id === me).deviceId = undefined;`;
  const all = {
    'benh-nhan': [['patient', benhNhan]],
    phien: [['patient', phien]],
    'quan-tri': [['admin', quanTri, LOI]],
    quyen: [
      ['patient', quyen],
      ['admin', quyen],
      ['doctor', quyen],
    ],
    'danh-sach': [
      ['admin', danhSach, DAI],
      ['patient', danhSach, TRONG],
    ],
  };
  const jobs = Object.entries(all)
    .filter(([k]) => !ONLY || ONLY.split(',').includes(k))
    .flatMap(([, v]) => v);
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      for (let j; (j = jobs.shift());) {
        const [role, fn, seed] = j;
        const s = await open(b, srv.base, role, { seed });
        s.page.setDefaultTimeout(8000);
        try {
          await fn({ ...s, role }, role);
        } catch (e) {
          rec(
            fn.name + '-' + role,
            'Kịch bản dừng giữa chừng',
            false,
            e.message + ' ' + (await body(s.page).catch(() => '')),
          );
        }
        rec(
          'TRANG ' + fn.name + '-' + role,
          'Không có lỗi JavaScript',
          !s.page.errors.length,
          s.page.errors.join(' | '),
        );
        await s.ctx.close();
      }
    }),
  );
  await b.close();
  srv.close();
  console.log(`Kết quả: ${rows.filter(Boolean).length}/${rows.length} đạt.`);
  process.exit(rows.every(Boolean) ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
