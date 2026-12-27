// Phác đồ trên bản web tĩnh, dữ liệu mô phỏng: lập mới, đổi phiên bản, tạm dừng, hết hạn, gia hạn, hoãn và hủy phiên.
// Mỗi nhóm kiểm cả hai phía: bác sĩ thao tác, rồi bệnh nhân trên cùng máy có chạy được phiên hay không.
// node scripts/kiem-thu/kiem-thu-phac-do.cjs <thư mục web> [nhóm: lap-moi,phien-ban,tam-dung,het-han,lich] [thư mục kết quả]
const {
  wait,
  id,
  btn,
  field,
  store,
  body,
  locked,
  seed,
  truocKhiKe,
  dienThongSo,
  dungBenhNhan,
  doiVaiTro,
  vis,
  chay,
} = require('../chung/lib-kiem-thu.cjs');
const [web, only, out] = process.argv.slice(2);
const CONFIRM = /^Tôi xác nhận liều và lịch này/;
const PREP = '/connect-device?woundId=w-1';
const w1 = async (p) => (await store(p)).plans.filter((x) => x.woundId === 'w-1');
const active = async (p) => (await w1(p)).find((x) => !x.supersededBy);
// Nút khóa ngắn sau mỗi lần bấm để tránh bấm hai lần, nên chờ trước khi bấm tiếp.
const next = async (p, n = 1) => {
  for (let i = 0; i < n; i++) {
    await btn(p, /^Tiếp tục/).click();
    await wait(p, 700);
  }
};
const tick = (p) => vis(p.getByRole('checkbox', { name: CONFIRM })).last();
const sheet = (p) => id(p, 'bang-phac-do');
const menu = async (p, item) => {
  await id(p, 'menu-phac-do').click();
  await id(p, item).click();
  await sheet(p).waitFor();
};
/** Bệnh nhân kết nối máy giả lập rồi xem nút nạp phác đồ có dùng được không. */
async function napDuoc(p, go) {
  await go(PREP);
  // Bước đọc phác đồ và khi không có phác đồ đang áp dụng thì chân màn không có nút Kết nối.
  await wait(p, 600);
  if (await btn(p, 'Kết nối').count()) {
    await btn(p, 'Kết nối').click();
    await wait(p, 2500);
  }
  const load = btn(p, 'Nạp phác đồ vào máy');
  return (await load.count()) > 0 && !(await locked(load));
}

const photo = (
  quality,
  date = '2026-12-22',
) => `d.images = d.images.filter(x => x.id !== 'IMG-KT'); d.images.push({ id: 'IMG-KT', woundId: 'w-3', patientId: 'p-3', uri: null, demoAsset: 7, ext: 'jpg', filename: 'kt.jpg',
  captureDate: '${date}', uploadDate: '${date}', uploadedBy: 'u-bs1', source: 'doctor', areaCm2: null, status: 'unlabeled', history: [], label: { quality: '${quality}' } });`;

async function lapMoi({ p, go, rec }) {
  const url = '/plan/p-3?woundId=w-3',
    blocked = async () => /Cần một ảnh chụp hôm nay/.test(await body(p)) && !(await btn(p, 'Tiếp tục').count());
  await go(url);
  rec(
    'LM-01',
    'Chưa có ảnh hôm nay: chặn lập phác đồ, có nút chụp ảnh',
    (await blocked()) && (await btn(p, 'Chụp ảnh vết thương').isVisible()),
    await body(p),
  );
  await seed(p, photo('pass', '2026-12-21'));
  await go(url);
  rec('LM-02', 'Ảnh đạt nhưng chụp hôm qua: vẫn chặn', await blocked(), await body(p));
  await seed(p, photo('fail'));
  await go(url);
  rec('LM-03', 'Ảnh hôm nay không đạt chất lượng: vẫn chặn', await blocked(), await body(p));
  await seed(p, photo('pass'));
  await go(url);
  await btn(p, /^Đổi ảnh căn cứ/).click();
  await wait(p, 300);
  rec(
    'LM-04',
    'Ảnh đạt hôm nay: mở biểu mẫu, đề xuất đúng ảnh',
    /Hôm nay có 1 ảnh đạt/.test(await body(p)) && /22\/12\/2026 Đề xuất/.test(await body(p)),
    await body(p),
  );

  const thuGon = !(await field(p, 'Số lần mỗi buổi').count()) && !(await field(p, 'Từ giờ, không bắt buộc').count());
  const moSan =
    (await field(p, 'Ngày kết thúc').isVisible()) &&
    (await field(p, 'Thời gian mỗi lần điều trị (giây)').isVisible()) &&
    (await vis(p.getByRole('radio', { name: 'Cold', exact: true })).count()) > 0;
  rec(
    'LM-05',
    'Còn trống: mục thiếu mở sẵn, nút ghi số mục thiếu và không đi tiếp được',
    moSan && (await locked(btn(p, 'Còn thiếu 4 mục'))),
    await body(p),
  );
  await dienThongSo(p, { ketThuc: '20122026' });
  rec(
    'LM-05a',
    'Chọn mức và chế độ: dòng thu lại, hiện giá trị',
    !(await vis(p.getByRole('radio', { name: 'Cold', exact: true })).count()) &&
      /Mức năng lượng 2/.test(await body(p)) &&
      /Chế độ Cold/.test(await body(p)),
    await body(p),
  );
  await next(p, 2);
  await btn(p, 'Lưu phác đồ').click();
  await wait(p);
  const errors = await body(p);
  rec(
    'LM-06',
    'Ngày kết thúc trước ngày bắt đầu bị từ chối: về màn thông số, mở đúng dòng, báo số lỗi của bước khác',
    /Ngày kết thúc phải sau ngày bắt đầu/.test(errors) &&
      (await field(p, 'Ngày kết thúc').isVisible()) &&
      /Bước Trước khi kê còn 1 lỗi/.test(errors) &&
      /Bước Xem lại còn 1 lỗi/.test(errors) &&
      !(await store(p)).plans.some((x) => x.woundId === 'w-3'),
    errors,
  );
  await field(p, 'Ngày kết thúc').fill('10012027');
  await btn(p, /^Đổi số lần/).click();
  rec(
    'LM-06c',
    'Một lần mỗi buổi: không hỏi giãn cách; dòng không bắt buộc thu gọn khi mới mở',
    !(await field(p, 'Giãn cách (phút)').count()) && thuGon,
    await body(p),
  );
  await field(p, 'Số lần mỗi buổi').fill('2');
  const gapShown = await field(p, 'Giãn cách (phút)').isVisible();
  await field(p, 'Số lần mỗi buổi').fill('1');
  rec('LM-06d', 'Hai lần mỗi buổi: hiện ô giãn cách', gapShown, await body(p));
  await btn(p, /^Đổi số ngày giữa hai lần chụp ảnh/).click();
  await field(p, 'Số ngày giữa hai lần chụp ảnh, không bắt buộc').fill('7');
  await next(p);
  rec(
    'LM-06a',
    'Đã thử lưu: sáu câu trước khi kê viền đỏ, ghi Chưa chọn',
    ((await body(p)).match(/Chưa chọn/g) ?? []).length === 6,
    await body(p),
  );
  await truocKhiKe(p);
  await next(p);

  await btn(p, 'Lưu nháp phác đồ Mu bàn tay trái').click();
  await btn(p, 'Xong').click();
  await wait(p);
  await go(url);
  await btn(p, /^Xem câu hỏi trước khi kê/).click();
  await wait(p, 700);
  rec(
    'LM-06b',
    'Mở lại nháp: giữ câu trả lời trước khi kê',
    (await id(p, 'ch-goal-both').getAttribute('aria-checked')) === 'true',
    await body(p),
  );
  await btn(p, 'Quay lại bước trước').click();
  await wait(p, 700);
  await btn(p, /^Đổi thời gian mỗi lần, 2 phút/).click();
  rec(
    'LM-07',
    'Lưu nháp, mở lại: giữ thời gian đã nhập, chưa thành phác đồ',
    (await field(p, 'Thời gian mỗi lần điều trị (giây)').inputValue()) === '120' &&
      !(await store(p)).plans.some((x) => x.woundId === 'w-3'),
    await body(p),
  );

  await next(p);
  await btn(p, 'Lưu phác đồ').click();
  await wait(p);
  rec(
    'LM-08',
    'Chưa đánh dấu xác nhận: không lưu được',
    /Bác sĩ cần xác nhận thông số và lịch/.test(await body(p)) &&
      !(await store(p)).plans.some((x) => x.woundId === 'w-3'),
    await body(p),
  );
  await tick(p).click();
  await btn(p, 'Lưu phác đồ').dblclick();
  await dungBenhNhan(p);
  await wait(p, 1200); // Lần bấm thứ hai có thể đóng luôn hộp báo thành công.
  const plans = (await store(p)).plans.filter((x) => x.woundId === 'w-3'),
    a = plans[0];
  rec(
    'LM-09',
    'Bấm lưu hai lần liền: chỉ một phác đồ, đúng liều, ngày và ảnh căn cứ',
    plans.length === 1 &&
      a.status === 'active' &&
      a.version === 1 &&
      a.doseLevel === 2 &&
      a.treatmentMode === 'cold' &&
      a.durationSec === 120 &&
      a.endDate === '2027-01-10' &&
      a.basisImageId === 'IMG-KT' &&
      a.reviewSchedule === 'Tái đánh giá mỗi 7 ngày' &&
      a.confirmed &&
      !a.patientAckAt &&
      a.checks.goal === 'both' &&
      a.checks.caution.join() === 'none',
    JSON.stringify(plans),
  );
}

async function phienBan({ p, go, rec }) {
  await go('/plan/p-1?woundId=w-1');
  rec('PB-00', 'Chưa đổi gì: không đi tiếp được', await locked(btn(p, 'Chưa có thay đổi')), await body(p));
  await btn(p, /^Đổi mức năng lượng/).click();
  await vis(p.getByRole('radio', { name: '5', exact: true }))
    .last()
    .click();
  await next(p);
  await truocKhiKe(p);
  await next(p);
  await tick(p).click();
  await btn(p, 'Lưu phiên bản 3').click();
  await wait(p);
  rec(
    'PB-01',
    'Thiếu lý do đổi thông số: không tạo phiên bản',
    /Nhập lý do đổi thông số/.test(await body(p)) && (await w1(p)).length === 1,
    await body(p),
  );
  await field(p, 'Lý do đổi thông số').fill('Giảm mức năng lượng');
  await next(p);
  const xem = (await id(p, 'xem-lai-thong-so').innerText()).replace(/\s+/g, ' ');
  rec(
    'PB-01a',
    'Xem lại: đủ mọi thông số, dòng đổi ghi cũ và mới, không có khối Giữ nguyên',
    /4 → 5/.test(xem) &&
      [
        'Mức năng lượng',
        'Chế độ',
        'Thời gian mỗi lần',
        'Lịch',
        'Khung giờ',
        'Số lần mỗi buổi',
        'Chụp ảnh lại',
        'Mốc xem lại',
        'Ghi chú',
      ].every((t) => xem.includes(t)) &&
      /1 thay đổi so với phiên bản 2/.test(xem) &&
      !/Giữ nguyên/.test(await body(p)),
    xem,
  );
  await tick(p).click();
  await btn(p, /^Sửa mức năng lượng/).click();
  await wait(p, 700);
  rec(
    'PB-01b',
    'Chạm một dòng ở màn xem lại: về màn thông số, mở đúng dòng đó',
    (await btn(p, /^Thu gọn mức năng lượng/).isVisible()) &&
      (await vis(p.getByRole('button', { name: /^Thu gọn/ })).count()) === 1,
    await body(p),
  );
  await vis(p.getByRole('radio', { name: '3', exact: true }))
    .last()
    .click();
  await next(p);
  rec(
    'PB-02',
    'Đổi liều sau khi đã xác nhận: bỏ dấu xác nhận',
    (await tick(p).getAttribute('aria-checked')) !== 'true',
    await body(p),
  );
  await tick(p).click();
  await btn(p, 'Lưu phiên bản 3').click();
  await dungBenhNhan(p);
  await btn(p, 'Xong').click();
  await wait(p);
  const all = await w1(p),
    v2 = all.find((x) => x.version === 2),
    v3 = all.find((x) => x.version === 3);
  rec(
    'PB-03',
    'Lưu phiên bản 3: bản cũ được thay thế nhưng còn trong lịch sử, bản mới chờ bệnh nhân đọc',
    all.length === 2 &&
      v2.status === 'ended' &&
      v2.supersededBy === v3.id &&
      v2.doseLevel === 4 &&
      v3.status === 'active' &&
      v3.doseLevel === 3 &&
      v3.protocolId === v2.protocolId &&
      !v3.patientAckAt,
    JSON.stringify(all.map((x) => [x.version, x.status, x.doseLevel])),
  );

  await go('/plan/p-1?woundId=w-1');
  await btn(p, /^Đổi khung giờ/).click();
  await field(p, 'Từ giờ, không bắt buộc').fill('14:00');
  await field(p, 'Đến giờ, không bắt buộc').fill('16:00');
  await next(p);
  const gio = await body(p);
  rec(
    'PB-03a',
    'Chỉ đổi khung giờ: bỏ qua bước Trước khi kê, màn xem lại vẫn có dòng đó, ghi Không cần hỏi lại',
    (await id(p, 'xem-lai-thong-so').isVisible()) &&
      /Trước khi kê Không cần hỏi lại/.test(gio) &&
      /14:00 đến 16:00/.test(gio) &&
      /1 thay đổi so với phiên bản 3/.test(gio),
    gio,
  );

  await doiVaiTro(p, go, 'bacsi', 'benhnhan');
  rec(
    'PB-04',
    'Bệnh nhân chưa xác nhận đã đọc: không nạp được phác đồ',
    !(await napDuoc(p, go)) && (await id(p, 'xac-nhan-phien-ban').isVisible()),
    await body(p),
  );
  const card = await id(p, 'xac-nhan-phien-ban').innerText();
  rec(
    'PB-05',
    'Thẻ xác nhận nêu mức mới, không hiện lý do sửa, tên chế độ hay số phiên bản',
    /Mức\s*3/.test(card) && !/Cold|Phiên bản/.test(card) && !/Giảm mức năng lượng|Lý do/.test(card),
    card,
  );
  await id(p, 'vet-dung').click();
  await btn(p, 'Tôi đã đọc').click();
  await wait(p, 900);
  await btn(p, 'Kết nối').click();
  await wait(p, 2500);
  rec(
    'PB-06',
    'Xác nhận đã đọc: ghi thời điểm và mở khóa nạp phác đồ',
    !!(await active(p)).patientAckAt && !(await locked(btn(p, 'Nạp phác đồ vào máy'))),
    await body(p),
  );
}

async function tamDung({ p, go, rec }) {
  const url = '/wounds/w-1?the=phac-do';
  await go(url);
  await menu(p, 'menu-tam-dung');
  await sheet(p).getByRole('button', { name: 'Tạm dừng', exact: true }).click();
  await wait(p);
  rec(
    'TD-01',
    'Tạm dừng khi chưa nhập lý do: giữ hộp, phác đồ vẫn áp dụng',
    (await sheet(p).isVisible()) && (await active(p)).status === 'active',
    await body(p),
  );
  await sheet(p).getByLabel('Lý do').fill('Da quanh vết kích ứng');
  await sheet(p).getByRole('button', { name: 'Tạm dừng', exact: true }).click();
  await wait(p, 900);
  const a = await active(p),
    log = a.statusLog?.at(-1);
  rec(
    'TD-02',
    'Tạm dừng: ghi trạng thái, người và lý do',
    a.status === 'paused' && log?.action === 'pause' && log.by === 'u-bs1' && log.reason === 'Da quanh vết kích ứng',
    JSON.stringify(log),
  );
  await doiVaiTro(p, go, 'bacsi', 'benhnhan');
  rec('TD-03', 'Đang tạm dừng: bệnh nhân không nạp được phác đồ', !(await napDuoc(p, go)), await body(p));
  await doiVaiTro(p, go, 'benhnhan', 'bacsi');
  await go(url);
  await btn(p, 'Tiếp tục phác đồ').click();
  await sheet(p).getByLabel('Lý do').fill('Hết kích ứng');
  await sheet(p)
    .getByRole('button', { name: /^Tiếp tục/ })
    .click();
  await wait(p, 900);
  rec(
    'TD-04',
    'Tiếp tục: phác đồ áp dụng lại, nhật ký có đủ hai lần',
    (await active(p)).status === 'active' && (await active(p)).statusLog.map((x) => x.action).join() === 'pause,resume',
    JSON.stringify((await active(p)).statusLog),
  );
  await doiVaiTro(p, go, 'bacsi', 'benhnhan');
  rec('TD-05', 'Sau khi tiếp tục: bệnh nhân nạp được phác đồ', await napDuoc(p, go), await body(p));
}

async function hetHan({ p, go, rec }) {
  const url = '/wounds/w-1?the=phac-do';
  await seed(
    p,
    "const x = d.plans.find(x => x.id === 'pl-1'); x.endDate = '2026-12-21'; x.phases.at(-1).to = '2026-12-21';",
  );
  await go(url);
  const text = await body(p);
  rec(
    'HH-01',
    'Qua ngày kết thúc: thẻ ghi Hết hạn, nói rõ bệnh nhân không chạy được phiên',
    /Hết hạn/.test(text) &&
      /Bệnh nhân không điều trị được/.test(text) &&
      (await btn(p, 'Gia hạn').isVisible()) &&
      !(await btn(p, 'Đổi thông số').count()),
    text,
  );
  await id(p, 'menu-phac-do').click();
  await id(p, 'menu-gia-han').waitFor();
  rec('HH-02', 'Menu phác đồ hết hạn không còn Tạm dừng', !(await vis(p.getByTestId('menu-tam-dung')).count()));
  await go('/plan-detail/pr-demo-1');
  await btn(p, /^Lịch sử thay đổi/).click();
  await wait(p, 300);
  rec(
    'HH-03',
    'Lịch sử thay đổi ghi hết hạn do hệ thống',
    /Hết hạn \(tự động khi qua ngày kết thúc\) Tự động/.test(await body(p)),
    await body(p),
  );

  await doiVaiTro(p, go, 'bacsi', 'benhnhan');
  rec('HH-04', 'Bệnh nhân không nạp được phác đồ đã hết hạn', !(await napDuoc(p, go)), await body(p));
  const prep = await body(p);
  await go('/patient');
  const home = await body(p);
  rec(
    'HH-05',
    'Bệnh nhân được báo phác đồ đã hết hạn, không bị báo là bác sĩ chưa xác nhận',
    /hết hạn/i.test(prep) &&
      !/chưa xác nhận phác đồ|Hãy chọn vết thương ở trên/.test(prep + home) &&
      /hết hạn/i.test(home),
    `${prep.slice(60, 200)} / ${home.slice(0, 120)}`,
  );

  await doiVaiTro(p, go, 'benhnhan', 'bacsi');
  await go(url);
  await btn(p, 'Gia hạn').click();
  await sheet(p).waitFor();
  const extend = () => sheet(p).getByRole('button', { name: 'Gia hạn', exact: true }).click();
  await sheet(p).getByLabel('Lý do').fill('Vết chưa liền');
  await sheet(p).getByLabel('Ngày kết thúc mới').fill('21122026');
  await extend();
  await wait(p);
  rec(
    'HH-06',
    'Gia hạn tới ngày đã qua bị từ chối',
    (await sheet(p).isVisible()) && (await active(p)).endDate === '2026-12-21',
    await body(p),
  );
  await sheet(p).getByLabel('Ngày kết thúc mới').fill('05012027');
  await extend();
  await wait(p, 900);
  const a = await active(p);
  rec(
    'HH-07',
    'Gia hạn: áp dụng lại với ngày mới, không tạo phiên bản, chờ bệnh nhân đọc',
    a.status === 'active' &&
      a.endDate === '2027-01-05' &&
      a.version === 2 &&
      a.extensions?.length === 1 &&
      !a.extensions[0].ackAt &&
      (await w1(p)).length === 1,
    JSON.stringify([a.status, a.endDate, a.extensions]),
  );
  await doiVaiTro(p, go, 'bacsi', 'benhnhan');
  rec(
    'HH-08',
    'Chưa đọc ngày kết thúc mới: chưa nạp được',
    !(await napDuoc(p, go)) && (await id(p, 'xac-nhan-gia-han').isVisible()),
    await body(p),
  );
  await btn(p, 'Tôi đã đọc ngày kết thúc mới 05/01/2027').click();
  await wait(p, 900);
  await btn(p, 'Kết nối')
    .click()
    .catch(() => {});
  await wait(p, 2500);
  rec(
    'HH-09',
    'Đã đọc ngày mới: nạp được phác đồ',
    !!(await active(p)).extensions[0].ackAt && !(await locked(btn(p, 'Nạp phác đồ vào máy'))),
    await body(p),
  );
}

async function lich({ p, go, rec }) {
  await go('/wounds/w-1?the=phac-do');
  await btn(p, 'Xem lịch điều trị').click();
  await wait(p);
  await btn(p, 'Hoãn buổi 23/12/2026').click();
  await sheet(p).waitFor();
  await sheet(p).getByLabel('Ngày mới').fill('24122026');
  await sheet(p).getByLabel('Lý do').fill('Bệnh nhân bận');
  await sheet(p).getByRole('button', { name: /Hoãn/ }).last().click();
  await btn(p, 'Xong').click();
  await wait(p);
  await btn(p, 'Xem tất cả 28 buổi').click();
  await wait(p, 300);
  await btn(p, 'Hủy buổi 25/12/2026').click();
  await sheet(p).waitFor();
  await sheet(p).getByLabel('Lý do').fill('Nghỉ lễ');
  await sheet(p)
    .getByRole('button', { name: /^Hủy buổi/ })
    .last()
    .click();
  await btn(p, 'Xong').click();
  await wait(p);
  rec(
    'LI-01',
    'Hoãn và hủy phiên được lưu',
    JSON.stringify(await store(p)).includes('Bệnh nhân bận') &&
      JSON.stringify(await store(p)).includes('Nghỉ lễ') &&
      !(await vis(p.getByTestId('bang-phac-do')).count()),
    await body(p),
  );
  const text = await id(p, 'lich-dieu-tri').innerText();
  rec(
    'LI-02',
    'Lịch bác sĩ: có phiên 24/12, phiên 25/12 ghi đã hủy và không còn nút Hủy',
    /24\/12\/2026/.test(text) &&
      /hủy/i.test(await id(p, 'phien-2026-12-25').innerText()) &&
      !(await btn(p, 'Hủy buổi 25/12/2026').count()),
    text,
  );
  const done = await id(p, 'phien-2026-12-21').innerText();
  rec('LI-03', 'Phiên đã xong hiện ngày hoặc giờ thực tế đầy đủ', !/(^|\s)\/\d{4}/.test(done), done);
  await doiVaiTro(p, go, 'bacsi', 'benhnhan');
  await go('/patient/schedule');
  const mine = await id(p, 'phan-sap-toi').innerText();
  rec(
    'LI-04',
    'Lịch bệnh nhân: phiên 23/12 đã hoãn, 25/12 đã hủy, không lộ lý do nội bộ',
    /đã hoãn/i.test(mine) && /đã hủy/i.test(mine) && !/Bệnh nhân bận|Nghỉ lễ/.test(mine),
    mine,
  );
}

chay({
  web,
  only,
  out,
  groups: [
    ['lap-moi', 'doctor', lapMoi],
    ['phien-ban', 'doctor', phienBan],
    ['tam-dung', 'doctor', tamDung],
    ['het-han', 'doctor', hetHan],
    ['lich', 'doctor', lich],
  ],
});
