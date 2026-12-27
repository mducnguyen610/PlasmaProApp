// Nhận ra bệnh nhân bằng vết thương: danh sách, hồ sơ tương tự, đối chiếu trước khi kê và giao máy, bệnh nhân tự xác nhận vết.
// node scripts/kiem-thu/kiem-thu-nhan-dien.cjs <thư mục web> [nhóm: danh-sach,ke-phac-do,giao-may,benh-nhan] [thư mục ảnh]
const path = require('path');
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
  dungBenhNhan,
  doiVaiTro,
  chay,
} = require('../chung/lib-kiem-thu.cjs');
const [web, only, out] = process.argv.slice(2);
const shot = (p, name) => out && p.screenshot({ path: path.join(out, name + '.png') });
/** p-2 thành hồ sơ dễ nhầm với p-1: cùng giới, gần tuổi, cùng vị trí vết. */
const TWIN = `const [a, b] = ['p-1', 'p-2'].map(i => d.patients.find(x => x.id === i)); const [wa, wb] = ['p-1', 'p-2'].map(i => d.wounds.find(x => x.patientId === i && x.status !== 'closed'));
  b.sex = a.sex; b.birthYear = (a.birthYear || 1958) + 1; delete b.birthDate; delete b.demographics; b.doctorId = a.doctorId; delete b.archivedAt; wb.location = wa.location; wb.locationCode = wa.locationCode;
  const [ia, ib] = d.images.filter(i => i.demoAsset); const day = '2026-12-06';
  d.images.push({ ...ia, id: 'ND-1', woundId: wa.id, patientId: 'p-1', captureDate: day, uploadDate: day }, { ...ib, id: 'ND-2', woundId: wb.id, patientId: 'p-2', captureDate: day, uploadDate: day });`;
const last = async (p) => (await store(p)).plans.filter((x) => x.woundId === 'w-1');

async function danhSach({ p, go, rec }) {
  await go('/doctor/patients');
  const before = await body(p);
  rec(
    'ND-01',
    'Danh sách: giới và tuổi, không có ngày tạo hồ sơ hay mã nội bộ',
    /(Nam|Nữ), \d+\s*tuổi/.test(before) && !/Hồ sơ tạo|BN\d{3}/.test(before),
    before,
  );
  await seed(p, TWIN);
  await go('/doctor/patients');
  const card = id(p, 'the-bn-p-1');
  rec(
    'ND-02',
    'Hai hồ sơ dễ nhầm: cả hai thẻ nhắc xem kỹ ảnh',
    /Có hồ sơ tương tự/.test(await card.innerText()) && /Có hồ sơ tương tự/.test(await id(p, 'the-bn-p-2').innerText()),
    await body(p),
  );
  await shot(p, 'danh-sach');
  await go('/patients/p-1');
  await id(p, 'xem-ho-so-tuong-tu').click();
  await id(p, 'so-anh-tuong-tu').waitFor();
  await wait(p);
  await shot(p, 'so-anh-tuong-tu');
  await field(p, 'Ghi chú nhận diện, không bắt buộc').fill('0912 345 678');
  await id(p, 'luu-ghi-chu-nhan-dien').click();
  await wait(p);
  rec(
    'ND-03',
    'Ghi chú nhận diện có số điện thoại: không lưu',
    !(await store(p)).patients.find((x) => x.id === 'p-1').cue && /Không ghi số điện thoại/.test(await body(p)),
    await body(p),
  );
  await go('/patients/p-1');
  await id(p, 'xem-ho-so-tuong-tu').click();
  await field(p, 'Ghi chú nhận diện, không bắt buộc').fill('đi nạng');
  await id(p, 'luu-ghi-chu-nhan-dien').click();
  await wait(p, 700);
  await go('/doctor/patients');
  rec(
    'ND-04',
    'Ghi chú nhận diện hiện trên thẻ của đúng hồ sơ',
    /đi nạng/.test(await id(p, 'the-bn-p-1').innerText()) && !/đi nạng/.test(await id(p, 'the-bn-p-2').innerText()),
    await body(p),
  );
  await go('/notifications');
  await shot(p, 'viec-can-lam');
  const jobs = await body(p);
  rec('ND-05', 'Việc cần làm: dòng việc có giới và tuổi', /tuổi/.test(jobs) && !/Hồ sơ tạo/.test(jobs), jobs);
}

async function kePhacDo({ p, go, rec }) {
  await seed(p, TWIN);
  await go('/plan/p-1?woundId=w-1');
  await btn(p, /^Đổi khung giờ/).click();
  await field(p, 'Từ giờ, không bắt buộc').fill('14:00');
  await field(p, 'Đến giờ, không bắt buộc').fill('16:00');
  await btn(p, /^Đổi lý do đổi/).click();
  await field(p, 'Lý do đổi thông số').fill('Đổi giờ');
  await btn(p, /^Tiếp tục/).click();
  await wait(p, 700);
  await truocKhiKe(p);
  await btn(p, /^Tiếp tục/).click();
  await wait(p, 700);
  await p
    .getByRole('checkbox', { name: /^Tôi xác nhận liều/ })
    .last()
    .click();
  const n = (await last(p)).length,
    save = btn(p, 'Lưu phiên bản 3');
  await save.dblclick();
  await id(p, 'hop-doi-chieu').waitFor();
  await wait(p, 300);
  await shot(p, 'doi-chieu-ke-phac-do');
  rec(
    'ND-06',
    'Lưu phác đồ: hỏi đúng bệnh nhân, đặt ảnh hồ sơ tương tự cạnh nhau, chưa ghi gì',
    (await id(p, 'so-anh-tuong-tu').isVisible()) && (await last(p)).length === n,
    await body(p),
  );
  await id(p, 'doi-chieu-chua-chac').click();
  await wait(p, 600);
  rec(
    'ND-07',
    'Chưa chắc: không lưu, nêu lý do, giữ dữ liệu đã nhập',
    (await last(p)).length === n && /chưa chắc đúng bệnh nhân/.test(await body(p)) && /14:00/.test(await body(p)),
    await body(p),
  );
  await save.click();
  await dungBenhNhan(p);
  await wait(p, 900);
  rec('ND-08', 'Đúng: lưu một phiên bản', (await last(p)).length === n + 1, String((await last(p)).length));
}

async function giaoMay({ p, go, rec }) {
  await seed(
    p,
    `const p1 = d.patients.find(x => x.id === 'p-1'), m = d.devices.find(x => x.id === p1.deviceId); delete p1.deviceId; delete m.patientId; m.lifecycle = 'ready'; delete m.fault;
    d.images.push({ ...d.images.find(i => i.demoAsset), id: 'ND-1', woundId: 'w-1', patientId: 'p-1', captureDate: '2026-12-06', uploadDate: '2026-12-06' });`,
  );
  await go('/patients/p-1');
  await id(p, 'may-cua-benh-nhan').click();
  await wait(p);
  const give = btn(p, /^Giao /);
  const label = (await give.innerText()).trim();
  await give.click();
  await id(p, 'hop-doi-chieu').waitFor();
  await wait(p, 300);
  await shot(p, 'doi-chieu-giao-may');
  const text = await id(p, 'hop-doi-chieu').innerText();
  rec(
    'ND-09',
    'Giao máy: hộp có mã máy, giới và tuổi',
    text.includes(label.match(/TB-\d+/)[0]) && /tuổi/.test(text),
    text,
  );
  await id(p, 'doi-chieu-chua-chac').click();
  await wait(p, 600);
  rec(
    'ND-10',
    'Chưa chắc: máy chưa được giao',
    !(await store(p)).patients.find((x) => x.id === 'p-1').deviceId,
    await body(p),
  );
  await go('/patients/p-1');
  await id(p, 'may-cua-benh-nhan').click();
  await wait(p);
  await btn(p, /^Giao /).click();
  await dungBenhNhan(p);
  await wait(p, 900);
  rec(
    'ND-11',
    'Đúng: máy gắn với hồ sơ',
    !!(await store(p)).patients.find((x) => x.id === 'p-1').deviceId,
    await body(p),
  );
}

async function benhNhan({ p, go, rec }) {
  const photo = (shared) =>
    seed(
      p,
      `for (const x of d.plans) if (x.woundId === 'w-1') delete x.patientAckAt; d.images = d.images.filter(i => i.id !== 'ND-1');
    d.images.push({ ...d.images.find(i => i.demoAsset), id: 'ND-1', woundId: 'w-1', patientId: 'p-1', captureDate: '2026-12-06', uploadDate: '2026-12-06', sharedWithPatientAt: ${shared ? "'2026-12-06T03:00:00.000Z'" : 'undefined'} });`,
    );
  const pictures = () => id(p, 'vet-cua-ban').locator('img').count();
  await photo(false);
  await go('/connect-device?woundId=w-1');
  await id(p, 'vet-cua-ban').waitFor();
  await wait(p);
  rec(
    'ND-16',
    'Ảnh bác sĩ chưa cho xem: không hiện, chỉ hỏi theo vị trí',
    (await pictures()) === 0,
    String(await pictures()),
  );
  await photo(true);
  await go('/connect-device?woundId=w-1');
  await id(p, 'vet-cua-ban').waitFor();
  await wait(p);
  await shot(p, 'benh-nhan-xac-nhan');
  rec('ND-17', 'Ảnh bác sĩ đã cho xem: hiện trong câu hỏi', (await pictures()) > 0, await body(p));
  const read = btn(p, 'Tôi đã đọc');
  rec('ND-12', 'Phác đồ mới: chưa trả lời về vết thì chưa xác nhận đã đọc được', await locked(read), await body(p));
  await id(p, 'vet-khong-phai').click();
  await wait(p, 300);
  await shot(p, 'benh-nhan-khong-phai');
  rec(
    'ND-13',
    'Không phải: vẫn khóa, mời báo bác sĩ',
    (await locked(read)) && (await btn(p, 'Báo cho bác sĩ').isVisible()),
    await body(p),
  );
  await btn(p, 'Báo cho bác sĩ').click();
  await wait(p, 700);
  const note = p.getByText('Phác đồ không đúng vết thương của tôi.');
  rec(
    'ND-14',
    'Báo cho bác sĩ: nội dung điền sẵn',
    (await note.count()) > 0 ||
      (await p.evaluate(() =>
        [...document.querySelectorAll('textarea,input')].some((e) => /không đúng vết thương/.test(e.value)),
      )),
    await body(p),
  );
  await shot(p, 'benh-nhan-bao-sai-vet');
  await btn(p, 'Lưu báo cáo').click();
  await wait(p, 900);
  const sent = (await store(p)).reports.find((r) => r.kind === 'wrong_wound');
  rec(
    'ND-18',
    'Lưu: báo cáo gắn đúng phác đồ và vết',
    sent?.woundId === 'w-1' && (await last(p)).some((x) => x.id === sent.planId && x.protocolId === sent.protocolId),
    JSON.stringify(sent),
  );
  await go('/connect-device?woundId=w-1');
  await id(p, 'vet-cua-ban').waitFor();
  await wait(p);
  await shot(p, 'benh-nhan-cho-bac-si');
  rec(
    'ND-19',
    'Đã báo: mở lại màn vẫn khóa, không trả lời lại được',
    (await locked(read)) && !(await id(p, 'vet-dung').count()) && /Đang chờ bác sĩ trả lời/.test(await body(p)),
    await body(p),
  );
  await go('/plan/p-1?woundId=w-1');
  await wait(p);
  await shot(p, 'phac-do-cho-bac-si');
  rec('ND-20', 'Màn Phác đồ cũng khóa', await locked(read), await body(p));
  await go('/patient');
  await wait(p);
  await shot(p, 'trang-chu-cho-bac-si');
  await doiVaiTro(p, go, 'benhnhan', 'bacsi');
  await go('/notifications');
  await wait(p);
  await shot(p, 'bac-si-viec-can-lam');
  rec('ND-21', 'Bác sĩ: việc nêu rõ phác đồ sai vết', /Báo phác đồ sai vết/.test(await body(p)), await body(p));
  await go('/reports/' + sent.id);
  await wait(p);
  await shot(p, 'bac-si-bao-cao');
  await id(p, 'phac-do-dung-vet').click();
  await wait(p, 400);
  await shot(p, 'bac-si-hoi-dung-vet');
  await btn(p, 'Đúng vết').click();
  await wait(p, 900);
  await shot(p, 'bac-si-da-tra-loi');
  rec(
    'ND-22',
    'Bác sĩ trả lời đúng vết: phác đồ giữ nguyên, báo cáo đã xử lý',
    (await store(p)).reports.find((r) => r.id === sent.id).outcome === 'plan_correct' &&
      (await last(p)).some((x) => x.status === 'active'),
    await body(p),
  );
  await go('/doctor/account');
  await doiVaiTro(p, go, 'bacsi', 'benhnhan');
  await go('/connect-device?woundId=w-1');
  await id(p, 'vet-dung').waitFor();
  await wait(p);
  await shot(p, 'benh-nhan-duoc-tra-loi');
  rec(
    'ND-23',
    'Bệnh nhân được hỏi lại, thấy câu trả lời của bác sĩ',
    /Bác sĩ trả lời/.test(await body(p)),
    await body(p),
  );
  await id(p, 'vet-dung').click();
  await wait(p, 300);
  await read.click();
  await wait(p, 900);
  rec(
    'ND-15',
    'Đúng: xác nhận được và sang bước nối máy',
    (await last(p)).some((x) => x.patientAckAt) && (await btn(p, 'Kết nối').isVisible()),
    await body(p),
  );
  // Lần hai: bác sĩ trả lời sai vết thì phác đồ kết thúc.
  const plan = (await last(p)).find((x) => x.status === 'active');
  await seed(
    p,
    `d.reports.unshift({ id: 'r-sai', patientId: 'p-1', woundId: 'w-1', planId: '${plan.id}', protocolId: '${plan.protocolId}', kind: 'wrong_wound', content: 'Phác đồ không đúng vết thương của tôi.', date: new Date().toISOString(), handled: false })`,
  );
  await go('/patient');
  await doiVaiTro(p, go, 'benhnhan', 'bacsi');
  await go('/reports/r-sai');
  await wait(p);
  await id(p, 'phac-do-sai-vet').click();
  await wait(p, 400);
  await shot(p, 'bac-si-hoi-sai-vet');
  await btn(p, 'Kết thúc phác đồ').click();
  await wait(p, 900);
  rec(
    'ND-24',
    'Bác sĩ trả lời sai vết: phác đồ kết thúc',
    (await last(p)).every((x) => x.status === 'ended'),
    JSON.stringify((await last(p)).map((x) => x.status)),
  );
}

if (out) require('fs').mkdirSync(out, { recursive: true });
chay({
  web,
  only,
  out,
  groups: [
    ['danh-sach', 'doctor', danhSach],
    ['ke-phac-do', 'doctor', kePhacDo],
    ['giao-may', 'doctor', giaoMay],
    ['benh-nhan', 'patient', benhNhan],
  ],
});
