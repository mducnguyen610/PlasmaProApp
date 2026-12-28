// Câu hỏi một lần của bệnh nhân và vết, sau phiên, kết cục trên bản web tĩnh, dữ liệu mô phỏng.
// node scripts/kiem-thu/kiem-thu-cau-hoi-lieu-trinh.cjs <thư mục web> [nhóm: benh-nhan,vet,phien,quyen,bo-cuc] [thư mục ảnh]
const {
  wait,
  id,
  btn,
  field,
  store,
  body,
  seed,
  doiVaiTro,
  truocKhiKe,
  dienThongSo,
  vis,
  chay,
} = require('../chung/lib-kiem-thu.cjs');
const [web, only, out] = process.argv.slice(2);
if (out) require('fs').mkdirSync(out, { recursive: true });

const forms = async (p, kind) => ((await store(p)).clinicalForms ?? []).filter((f) => f.kind === kind);
const pick = async (p, ...codes) => {
  for (const c of codes) {
    await id(p, 'ch-' + c).click();
    await wait(p, 120);
  }
};
const save = async (p) => {
  await btn(p, 'Lưu').click();
  await wait(p, 900);
};
const done = async (p) => {
  const x = btn(p, 'Xong');
  if (await x.count()) {
    await x.click();
    await wait(p);
  }
};
const on = async (p, c) => (await id(p, 'ch-' + c).getAttribute('aria-checked')) === 'true';
const PATIENT = [
  'comorbidity-diabetes',
  'comorbidity-pad',
  'medication-none',
  'dialysis-no',
  'mobility-walking',
  'smoking-unable',
  'fitzpatrick-4',
  'implant-yes',
];
const cause = (group, subtype) =>
  `const w = d.wounds.find(w => w.id === 'w-3'); w.cause = { group: '${group}', subtype: '${subtype}', at: '2026-12-20T01:00:00Z', by: 'u-bs1' };`;
const photo = `d.images.push({ id: 'IMG-KT', woundId: 'w-3', patientId: 'p-3', uri: null, demoAsset: 7, ext: 'jpg', filename: 'kt.jpg', captureDate: '2026-12-22', uploadDate: '2026-12-22', uploadedBy: 'u-bs1', source: 'doctor', areaCm2: null, status: 'unlabeled', history: [], label: { quality: 'pass' } });`;

async function benhNhan({ p, go, rec }) {
  await go('/patients/p-3');
  rec(
    'BN-01',
    'Hồ sơ nhắc còn 7 câu chưa ghi',
    /Chưa ghi, 7 câu/.test(await id(p, 'ghi-yeu-to').innerText()),
    await body(p),
  );
  await id(p, 'ghi-yeu-to').click();
  await wait(p, 900);
  rec('BN-02', 'Không điền sẵn câu nào', !(await vis(p.locator('[data-testid^="ch-"][aria-checked="true"]')).count()));
  await save(p);
  rec(
    'BN-03',
    'Lưu khi trống: báo còn 7 câu, chưa lưu gì',
    /Còn 7 câu cần trả lời/.test(await body(p)) && !(await forms(p, 'patient')).length,
    await body(p),
  );
  await pick(p, ...PATIENT.slice(0, 2), 'comorbidity-none');
  rec(
    'BN-04',
    'Chọn "Không có" thì bỏ các bệnh đã chọn',
    (await on(p, 'comorbidity-none')) && !(await on(p, 'comorbidity-diabetes')),
  );
  await pick(p, ...PATIENT);
  rec(
    'BN-05',
    'Chọn bệnh thì bỏ "Không có"',
    !(await on(p, 'comorbidity-none')) && (await on(p, 'comorbidity-pad')) && (await on(p, 'smoking-unable')),
  );
  await save(p);
  const [f] = await forms(p, 'patient');
  rec(
    'BN-06',
    'Lưu đúng câu trả lời, người và bệnh nhân',
    f?.patientId === 'p-3' &&
      f.by === 'u-bs1' &&
      f.answers.comorbidity.join() === 'diabetes,pad' &&
      f.answers.smoking === 'unable' &&
      f.answers.fitzpatrick === '4',
    JSON.stringify(f),
  );
  await done(p);
  await go('/patients/p-3');
  rec('BN-07', 'Đã ghi đủ: dòng ghi "Đã ghi", vẫn mở lại được', /Đã ghi/.test(await id(p, 'ghi-yeu-to').innerText()));
  await id(p, 'ghi-yeu-to').click();
  await wait(p, 900);
  rec(
    'BN-08',
    'Mở lại: hiện câu trả lời đang có',
    (await on(p, 'comorbidity-diabetes')) && (await on(p, 'implant-yes')),
  );
  await pick(p, 'mobility-wheelchair');
  await save(p);
  const all = await forms(p, 'patient');
  rec(
    'BN-09',
    'Sửa: thêm bản ghi mới, giữ bản cũ',
    all.length === 2 && all[0].answers.mobility === 'walking' && all[1].answers.mobility === 'wheelchair',
    JSON.stringify(all),
  );
  // Bước Xem lại của phác đồ nhắc máy điện cấy lấy từ hồ sơ.
  await done(p);
  await seed(p, photo);
  await go('/plan/p-3?woundId=w-3');
  const trong = await body(p);
  await dienThongSo(p);
  await btn(p, /^Tiếp tục/).click();
  await wait(p, 700);
  await truocKhiKe(p);
  await pick(p, 'caution-tumor');
  await btn(p, 'Tiếp tục').click();
  await wait(p, 700);
  const t = await body(p);
  rec(
    'BN-10',
    'Phác đồ nhắc điều cần thận trọng, không đặt sẵn liều',
    /Cần thận trọng: u tại vết, có máy tạo nhịp hoặc máy điện cấy/.test(t) &&
      /Mức năng lượng Chưa chọn/.test(trong) &&
      /Chế độ Chưa chọn/.test(trong) &&
      /Thời gian mỗi lần Chưa nhập/.test(trong),
    t,
  );
}

async function vet({ p, go, rec }) {
  await go('/clinical-form?kind=wound&id=w-1');
  await seed(p, "delete d.wounds.find(w => w.id === 'w-3').cause;");
  await go('/clinical-form?kind=wound&id=w-3');
  rec(
    'VT-01',
    'Chưa có nguyên nhân: chỉ hỏi tái phát, có lối ghi nguyên nhân',
    (await vis(p.locator('[data-testid^="cau-hoi-"]')).count()) === 1 &&
      (await btn(p, 'Ghi nguyên nhân').count()) + (await vis(p.getByText('Ghi nguyên nhân')).count()) > 0,
    await body(p),
  );
  await seed(p, cause('diabetic', 'diabetic_foot_ulcer'));
  await go('/wounds/w-3');
  rec('VT-02', 'Màn vết thương nhắc phân loại vết', /còn 4 câu/.test(await id(p, 'ghi-phan-loai').innerText()));
  await id(p, 'ghi-phan-loai').click();
  await wait(p, 900);
  await pick(p, 'recurrent-no', 'foot_site-forefoot', 'foot_pulse-present', 'protective_sensation-lost');
  await save(p);
  rec(
    'VT-03',
    'Vết đái tháo đường: lưu đủ bốn câu',
    (await forms(p, 'wound'))[0]?.answers.protective_sensation === 'lost',
    JSON.stringify(await forms(p, 'wound')),
  );
  await done(p);
  await seed(p, cause('surgical', 'incision'));
  await go('/clinical-form?kind=wound&id=w-3');
  rec(
    'VT-04',
    'Đổi nguyên nhân: hỏi ngày mổ, giữ câu tái phát',
    (await on(p, 'recurrent-no')) &&
      (await id(p, 'ch-surgery_date-o').isVisible()) &&
      !(await vis(p.getByTestId('cau-hoi-foot_site')).count()),
  );
  await id(p, 'ch-surgery_date-o').fill('01012030');
  await save(p);
  rec(
    'VT-05',
    'Ngày mổ sau hôm nay bị từ chối',
    /Ngày không được sau hôm nay/.test(await body(p)) && (await forms(p, 'wound')).length === 1,
    await body(p),
  );
  await id(p, 'ch-surgery_date-o').fill('10122026');
  await save(p);
  rec(
    'VT-06',
    'Ngày mổ hợp lệ: lưu dạng ngày chuẩn',
    (await forms(p, 'wound')).at(-1).answers.surgery_date === '2026-12-10',
    JSON.stringify(await forms(p, 'wound')),
  );
  await done(p);
  await seed(p, cause('vascular', 'venous'));
  await go('/clinical-form?kind=wound&id=w-3');
  await pick(p, 'compression-yes');
  await id(p, 'ch-abi-o').fill('9');
  await save(p);
  rec('VT-07', 'ABI ngoài 0 đến 3 bị từ chối', /Nhập số từ 0 đến 3/.test(await body(p)), await body(p));
  await id(p, 'ch-abi-o').fill('0,85');
  await save(p);
  rec(
    'VT-08',
    'ABI có dấu phẩy: lưu 0.85',
    (await forms(p, 'wound')).at(-1).answers.abi === 0.85,
    JSON.stringify(await forms(p, 'wound')),
  );
  await done(p);
  await go('/wounds/w-3');
  await id(p, 'menu-vet').click();
  await wait(p);
  const d = await body(p);
  rec('VT-09', 'Chi tiết vết hiện câu trả lời', /Chỉ số ABI 0,85/.test(d), d);
  await id(p, 'menu-ket-cuc').click();
  await wait(p, 900);
  await pick(p, 'events-recurrence');
  rec(
    'KC-01',
    'Chọn biến cố thì hiện ô ngày của biến cố đó',
    (await id(p, 'ch-recurrence_date-o').isVisible()) && !(await vis(p.getByTestId('ch-death_date-o')).count()),
  );
  await id(p, 'ch-recurrence_date-o').fill('20122026');
  await save(p);
  rec(
    'KC-02',
    'Lưu kết cục',
    (await forms(p, 'outcome'))[0]?.answers.recurrence_date === '2026-12-20',
    JSON.stringify(await forms(p, 'outcome')),
  );
}

const session = (id, start, status) =>
  `{ sessionId: '${id}', deviceId: d.devices[0].id, patientId: 'p-3', woundId: 'w-3', start: '${start}', durationMin: 2, energyWh: null, status: '${status}', source: 'simulated' }`;
async function phien({ p, go, rec }) {
  await seed(
    p,
    `d.sessions.push(${session('KT-1', '2026-12-19T02:00:00Z', 'completed')}, ${session('KT-2', '2026-12-21T02:00:00Z', 'unknown')}); d.sessionNotes.push({ sessionId: 'KT-2', painBefore: 2, painAfter: 4, at: '2026-12-21T03:00:00Z' });`,
  );
  await go('/session-detail/KT-1');
  await btn(p, 'Ghi nhận sau phiên').click();
  await wait(p, 900);
  rec(
    'SP-01',
    'Phiên đầu, máy báo hoàn thành: không hỏi lại kết thúc và da sau phiên trước',
    !(await vis(p.getByTestId('cau-hoi-ending')).count()) &&
      !(await vis(p.getByTestId('cau-hoi-skin_24h')).count()) &&
      (await vis(p.locator('[data-testid^="cau-hoi-"]')).count()) === 3,
    await body(p),
  );
  await go('/session-detail/KT-2');
  rec(
    'SP-02',
    'Bác sĩ thấy ghi chú của bệnh nhân cạnh phần của mình',
    /Đau 2 → 4\/10/.test(await body(p)) && /Bác sĩ chưa ghi nhận sau phiên/.test(await body(p)),
    await body(p),
  );
  await btn(p, 'Ghi nhận sau phiên').click();
  await wait(p, 900);
  await pick(
    p,
    'pain_max-0',
    'feeling-stinging',
    'feeling-burning',
    'ending-early',
    'spacer-spacer',
    'skin_24h-redness',
  );
  await save(p);
  await done(p);
  const f = (await forms(p, 'session'))[0],
    t = await body(p);
  rec(
    'SP-03',
    'Lưu đủ năm câu, 0 là câu trả lời; ghi chú bệnh nhân không đổi',
    f?.sessionId === 'KT-2' &&
      f.answers.pain_max === 0 &&
      f.answers.feeling.join() === 'stinging,burning' &&
      (await store(p)).sessionNotes.find((n) => n.sessionId === 'KT-2').painAfter === 4,
    JSON.stringify(f),
  );
  rec(
    'SP-04',
    'Chi tiết phiên hiện kết quả vừa ghi',
    /Đau nhất khi chiếu 0\/10/.test(t) && (await btn(p, 'Sửa ghi nhận sau phiên').isVisible()),
    t,
  );
  await btn(p, 'Sửa ghi nhận sau phiên').click();
  await wait(p, 900);
  await pick(p, 'pain_max-5');
  await btn(p, 'Quay lại').click();
  await wait(p, 700);
  rec('SP-05', 'Rời khi chưa lưu thì hỏi', /Bỏ dữ liệu chưa lưu/.test(await body(p)), await body(p));
}

async function quyen({ p, go, rec }) {
  await seed(p, "d.patients.find(x => x.id === 'p-3').archivedAt = '2026-12-20T00:00:00Z';");
  await go('/clinical-form?kind=patient&id=p-3');
  rec('Q-01', 'Hồ sơ đã lưu trữ: không mở được màn nhập', !(await vis(p.locator('[data-testid^="cau-hoi-"]')).count()));
  await seed(
    p,
    "delete d.patients.find(x => x.id === 'p-3').archivedAt; d.patients.find(x => x.id === 'p-3').doctorId = 'u-khac';",
  );
  await go('/clinical-form?kind=patient&id=p-3');
  rec('Q-02', 'Bác sĩ không phụ trách: không mở được', !(await vis(p.locator('[data-testid^="cau-hoi-"]')).count()));
  await go('/clinical-form?kind=patient&id=khong-co');
  rec('Q-03', 'Đường dẫn sai: báo không tìm thấy', !(await vis(p.locator('[data-testid^="cau-hoi-"]')).count()));
  await doiVaiTro(p, go, 'bacsi', 'benhnhan');
  await go('/clinical-form?kind=patient&id=p-1');
  rec('Q-04', 'Bệnh nhân: không mở được', !(await vis(p.locator('[data-testid^="cau-hoi-"]')).count()));
}

async function boCuc({ p, go, rec }) {
  await seed(
    p,
    cause('diabetic', 'diabetic_foot_ulcer') +
      photo +
      `d.sessions.push(${session('KT-1', '2026-12-19T02:00:00Z', 'completed')}, ${session('KT-2', '2026-12-21T02:00:00Z', 'unknown')});`,
  );
  for (const [w, h] of [
    [390, 844],
    [320, 568],
  ]) {
    await p.setViewportSize({ width: w, height: h });
    for (const [name, url] of [
      ['benh-nhan', '/clinical-form?kind=patient&id=p-3'],
      ['vet', '/clinical-form?kind=wound&id=w-3'],
      ['truoc-khi-ke', '/plan/p-3?woundId=w-3'],
      ['sau-phien', '/clinical-form?kind=session&id=KT-2'],
      ['ket-cuc', '/clinical-form?kind=outcome&id=w-3'],
    ]) {
      await go(url);
      if (name === 'truoc-khi-ke') {
        await btn(p, /^Xem câu hỏi trước khi kê/).click();
        await wait(p, 800);
      }
      const r = await p.evaluate(() => {
        const cells = [...document.querySelectorAll('[data-testid^="ch-"]')].filter(
          (e) => e.checkVisibility() && /radio|checkbox/.test(e.getAttribute('role') ?? ''),
        );
        return {
          overflow: document.documentElement.scrollWidth - innerWidth,
          small: cells.filter((e) => e.getBoundingClientRect().height < 44).length,
          wrapped: cells
            .filter((e) => {
              const t = e.querySelector('[dir]');
              return (
                t &&
                !/unable$/.test(e.dataset.testid) &&
                t.getBoundingClientRect().height > (innerWidth < 360 ? 50 : 26)
              );
            })
            .map((e) => e.textContent),
          n: cells.length,
        };
      });
      rec(
        `BC-${w}-${name}`,
        'Không tràn ngang, vùng chạm đủ 44, chữ lựa chọn một dòng (màn 320: tối đa hai)',
        r.n > 0 && r.overflow <= 0 && !r.small && !r.wrapped.length,
        JSON.stringify(r),
      );
      if (out) await p.screenshot({ path: `${out}/${w}-${name}.png` });
    }
  }
}

chay({
  web,
  only,
  out,
  groups: [
    ['benh-nhan', 'doctor', benhNhan],
    ['vet', 'doctor', vet],
    ['phien', 'doctor', phien],
    ['quyen', 'doctor', quyen],
    ['bo-cuc', 'doctor', boCuc],
  ],
});
