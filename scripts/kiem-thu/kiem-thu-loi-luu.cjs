// Bộ nhớ máy lỗi trên bản web tĩnh: ghi thất bại khi lưu báo cáo, phác đồ, phiên điều trị; dữ liệu hỏng; kho không đọc được.
// Lỗi được giả lập bằng cách cho localStorage ném lỗi như khi hết dung lượng.
// node scripts/kiem-thu/kiem-thu-loi-luu.cjs <thư mục web> [nhóm: bao-cao,phac-do,phien,khoi-phuc,hong,khong-doc] [thư mục kết quả]
const {
  KEY,
  wait,
  id,
  btn,
  field,
  store,
  body,
  vis,
  chay,
  truocKhiKe,
  dungBenhNhan,
} = require('../chung/lib-kiem-thu.cjs');
const [web, only, out] = process.argv.slice(2);
/** Bật lỗi ghi cho trang đang mở. Trả về hàm tắt lỗi. */
async function hetCho(p) {
  await p.evaluate((k) => {
    const set = Storage.prototype.setItem;
    window.__loiGhi = true;
    Storage.prototype.setItem = function (key, value) {
      if (key === k && window.__loiGhi) throw new DOMException('Hết dung lượng (giả lập)', 'QuotaExceededError');
      return set.call(this, key, value);
    };
  }, KEY);
  return () =>
    p.evaluate(() => {
      window.__loiGhi = false;
    });
}
const raw = (p) => p.evaluate((k) => localStorage.getItem(k), KEY);
const banner = (p) => id(p, 'persist-banner');
const closeDialog = async (p) => {
  await vis(p.getByRole('button', { name: /^(Đóng|Đã hiểu|Xong)$/ }))
    .last()
    .click();
  await wait(p);
};

async function baoCao({ p, go, rec }) {
  await go('/report?kind=symptom&woundId=w-1');
  await vis(p.getByRole('radio', { name: 'Mức đau 5' }))
    .last()
    .click();
  const box = vis(p.getByRole('textbox')).last();
  await box.fill('Đau nhẹ sau khi thay băng');
  const n = (await store(p)).reports.length,
    ok = await hetCho(p);
  await btn(p, 'Lưu báo cáo').click();
  await wait(p, 900);
  const text = await body(p);
  rec(
    'BC-01',
    'Lưu báo cáo thất bại: nói chưa lưu được, kèm hướng dẫn gọi 115, không báo đã lưu',
    /Chưa lưu được/.test(text) && /115/.test(text) && !/Đã lưu báo cáo/.test(text),
    text,
  );
  await closeDialog(p);
  rec(
    'BC-02',
    'Ở lại màn, giữ nội dung và mức đau',
    p.url().includes('/report') &&
      (await box.inputValue()) === 'Đau nhẹ sau khi thay băng' &&
      (await vis(p.getByRole('radio', { name: 'Mức đau 5' }))
        .last()
        .getAttribute('aria-checked')) === 'true' &&
      (await store(p)).reports.length === n,
  );
  await ok();
  await btn(p, 'Lưu báo cáo').click();
  await wait(p, 900);
  rec('BC-03', 'Hết lỗi, lưu lại: đúng một báo cáo', (await store(p)).reports.length === n + 1);
}

async function phacDo({ p, go, rec }) {
  await go('/plan/p-1?woundId=w-1');
  await btn(p, /^Đổi mức năng lượng/).click();
  await vis(p.getByRole('radio', { name: '3', exact: true }))
    .last()
    .click();
  await btn(p, /^Đổi lý do đổi/).click();
  await field(p, 'Lý do đổi thông số').fill('Thử lưu lỗi');
  for (let i = 0; i < 2; i++) {
    await btn(p, /^Tiếp tục/).click();
    await wait(p, 700);
    if (i === 0) await truocKhiKe(p);
  }
  const agree = vis(p.getByRole('checkbox', { name: /^Tôi xác nhận liều và lịch này/ })).last();
  await agree.click();
  const ok = await hetCho(p),
    count = async () => (await store(p)).plans.filter((x) => x.woundId === 'w-1').length;
  await btn(p, 'Lưu phiên bản 3').click();
  await dungBenhNhan(p);
  await wait(p, 900);
  const text = await body(p);
  rec(
    'LP-01',
    'Lưu phiên bản thất bại: báo chưa lưu, không báo đã lưu, bộ nhớ giữ bản cũ',
    /Chưa lưu được phiên bản/.test(text) && !/Đã lưu phiên bản mới/.test(text) && (await count()) === 1,
    text,
  );
  await closeDialog(p);
  rec(
    'LP-02',
    'Giữ dấu xác nhận và vẫn là phiên bản 3',
    (await agree.getAttribute('aria-checked')) === 'true' && (await btn(p, 'Lưu phiên bản 3').isVisible()),
    await body(p),
  );
  await ok();
  await btn(p, 'Lưu phiên bản 3').click();
  await dungBenhNhan(p);
  await btn(p, 'Xong').click();
  await wait(p);
  rec(
    'LP-03',
    'Hết lỗi, lưu lại: đúng một phiên bản mới có lý do đã nhập',
    (await count()) === 2 && (await store(p)).plans.some((x) => x.version === 3 && x.reason === 'Thử lưu lỗi'),
  );
}

async function phien({ p, go, rec }) {
  await go('/connect-device?woundId=w-1');
  await btn(p, 'Kết nối').click();
  await btn(p, 'Nạp phác đồ vào máy').waitFor();
  await wait(p, 1500);
  await btn(p, 'Nạp phác đồ vào máy').click();
  await btn(p, 'Bắt đầu điều trị').waitFor();
  await wait(p, 1000);
  await btn(p, 'Bắt đầu điều trị').click();
  await id(p, 'dung-phien').waitFor();
  await wait(p, 1200);
  await hetCho(p);
  await id(p, 'dung-phien').click();
  await btn(p, 'Báo bất thường').waitFor();
  await wait(p, 900);
  const text = await body(p);
  rec(
    'PL-01',
    'Máy dừng nhưng lưu phiên không thành công: nói chưa lưu được, không nói đã lưu',
    /Chưa lưu được/.test(text) && !/Đã lưu, /.test(text),
    text,
  );
  rec('PL-02', 'Vẫn thấy máy đã xác nhận dừng', /Máy đã xác nhận/.test(text), text);
}

async function khoiPhuc({ p, go, rec }) {
  await p.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem(k));
    d.patients[0].name = 'Tên tạm';
    localStorage.setItem(k, JSON.stringify(d));
  }, KEY);
  await go('/admin/account');
  const ok = await hetCho(p);
  await vis(p.getByRole('button', { name: /^Dữ liệu trình diễn/ }))
    .last()
    .click();
  await wait(p);
  await vis(p.getByRole('button', { name: /^Khôi phục/ }))
    .last()
    .click();
  await wait(p);
  const yes = vis(p.getByRole('button', { name: /^Khôi phục/ })).last();
  if (await yes.count()) await yes.click();
  await wait(p, 1200);
  const name = async () => (await store(p)).patients[0].name;
  rec(
    'KP-01',
    'Khôi phục dữ liệu mà ghi thất bại: báo chưa lưu, bộ nhớ giữ nguyên bản cũ',
    (await name()) === 'Tên tạm' && /Chưa (lưu|khôi phục) được/.test(await body(p)),
    await body(p),
  );
  if (await banner(p).count()) {
    await banner(p).getByRole('button', { name: 'Thử lưu lại' }).click();
    await wait(p, 900);
    rec(
      'KP-02',
      'Thử lưu lại khi còn lỗi: báo vẫn chưa lưu được',
      /Vẫn chưa lưu được/.test(await banner(p).innerText()),
    );
    await ok();
    await banner(p).getByRole('button', { name: 'Thử lưu lại' }).click();
    await wait(p, 900);
    rec(
      'KP-03',
      'Hết lỗi, thử lại: thông báo tắt, bộ nhớ có bản khôi phục',
      !(await vis(p.getByTestId('persist-banner')).count()) && (await name()) !== 'Tên tạm',
    );
  }
}

async function hong({ p, go, rec }) {
  await p.evaluate((k) => localStorage.setItem(k, '{du-lieu-hong'), KEY);
  await go('/', 1500);
  const copies = await p.evaluate(
    (k) =>
      Object.keys(localStorage)
        .filter((x) => x.startsWith(k + '.khong-doc-duoc.'))
        .map((x) => localStorage.getItem(x)),
    KEY,
  );
  rec(
    'HO-01',
    'Dữ liệu hỏng: giữ một bản sao nguyên văn và báo cho người dùng',
    copies.length === 1 && copies[0] === '{du-lieu-hong' && /Không đọc được/.test(await banner(p).innerText()),
    JSON.stringify(copies),
  );
  await banner(p).getByRole('button', { name: 'Đã hiểu' }).click();
  await wait(p);
  rec(
    'HO-02',
    'Đã hiểu: tắt thông báo, ứng dụng dùng được với dữ liệu mẫu',
    !(await vis(p.getByTestId('persist-banner')).count()) &&
      (await id(p, 'canh-bao-bao-cao').isVisible()) &&
      /Trang chủ/.test(await body(p)),
    await body(p),
  );
}

async function khongDoc({ p, rec, base, ctx }) {
  const before = await raw(p);
  const q = await ctx.newPage();
  await q.addInitScript((k) => {
    const get = Storage.prototype.getItem;
    window.__docThat = () => get.call(localStorage, k);
    Storage.prototype.getItem = function (key) {
      if (key === k) throw new Error('Lỗi đọc (giả lập)');
      return get.call(this, key);
    };
  }, KEY);
  await q.goto(base + '/');
  await wait(q, 1500);
  rec(
    'KD-01',
    'Kho không đọc được: báo tạm không lưu',
    /Không đọc được bộ nhớ điện thoại/.test(await banner(q).innerText()),
  );
  await id(q, 'demo-doctor').click();
  await wait(q, 1200);
  rec(
    'KD-02',
    'Vẫn thao tác được nhưng không ghi đè dữ liệu cũ',
    (await q.evaluate(() => window.__docThat())) === before,
  );
}

chay({
  web,
  only,
  out,
  groups: [
    ['bao-cao', 'patient', baoCao],
    ['phac-do', 'doctor', phacDo],
    ['phien', 'patient', phien],
    ['khoi-phuc', 'admin', khoiPhuc],
    ['hong', 'doctor', hong],
    ['khong-doc', 'doctor', khongDoc],
  ],
});
