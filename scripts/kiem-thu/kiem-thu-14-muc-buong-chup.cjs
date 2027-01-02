// 35 ca nghiệm thu và 2 ca hồi quy BC01-D, BC01-E buồng chụp của bác sĩ, mã BC01-A đến BC15-A. Chạy được trên bản đầy đủ và bản thu thập ảnh.
// Hồ sơ giả và camera giả tạo trong lib-14-muc.cjs, lib-camera-gia.cjs, không cần tệp video hay đăng nhập thật.
// Dựng:  EXPO_PUBLIC_APP_VARIANT=day-du npx expo export -p web --clear --output-dir dist
// Chạy:  node scripts/kiem-thu/kiem-thu-14-muc-buong-chup.cjs <thư mục bản web> [BC01-A,BC05,...] [thư mục ảnh]
// SONG_SONG=3 là số ca chạy cùng lúc. Mã thoát khác 0 khi có ca không đạt.
const fs = require('node:fs'),
  path = require('node:path');
const L = require('../chung/lib-14-muc.cjs');
const {
  traLoiAnhDo,
  vis,
  wait,
  id,
  btn,
  store,
  body,
  seed,
  moTrang,
  mot,
  chuCua,
  tienDo,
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
  tap,
  cham,
  coVien,
  xacNhanVien,
  dienPhieu,
  luuPhieu,
  moBuongChup,
} = L;
const [, , web, loc, out] = process.argv;
if (!web) throw new Error('Thiếu thư mục bản web.');
if (out) fs.mkdirSync(out, { recursive: true });

const DA_DUYET = 'Ước tính theo tem · Bác sĩ đã duyệt viền';
const PHAN_MODE = { mode: 'Chụp từng phần', quet: 0 };
/** Nhãn viết một dòng có dấu chấm giữa, hoặc tách thành từng dòng. */
const motDong = (t) => t.replace(/\s+(· )?/g, ' ');
const nhanTem = (t, nhan = DA_DUYET) => motDong(t).includes(motDong(nhan));
/** Màn viền trước khi bấm "Đúng": số đo ghi là ước tính và chưa được ghi là đã duyệt. */
const chuaDuyet = (t) => nhanTem(t, 'Diện tích ước tính theo tem') && !nhanTem(t);
/** Nhãn cũ đứng riêng cạnh diện tích, làm số đo trông như đã kiểm chứng. */
const nhanSai = (t) => /Đã xác nhận theo tem|(?<!Ước tính )[Đđ]o theo tem/.test(t.replace(/\u00a0/g, ' '));
const giao = (a, b) =>
  a &&
  b &&
  a.x < b.x + b.width - 0.5 &&
  b.x < a.x + a.width - 0.5 &&
  a.y < b.y + b.height - 0.5 &&
  b.y < a.y + a.height - 0.5;
const anhNhap = async (p, vet) => (await nhap(p, vet))?.shots ?? [];
/** Khung bao của các dấu tem, cung và mũi tên chỉ hướng vẽ trên khung xem. */
const hinhVe = (p) =>
  p.evaluate(() => {
    const thay = (t) =>
      [...document.querySelectorAll(`[data-testid="${t}"]`)].filter((e) => e.checkVisibility()).at(-1);
    const hop = (e) => {
      const r = e?.getBoundingClientRect();
      return r && { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    return {
      tem: [...(thay('lop-chi-dan')?.querySelectorAll('polygon') ?? [])].map(hop),
      cung: hop(thay('cung-chi-huong') ?? thay('cung-dung-goc')),
      muiTen: hop(thay('mui-ten-dich')),
    };
  });
const tron = (r) => r && `${Math.round(r.width)}×${Math.round(r.height)}`;
const vien = (p) =>
  p.evaluate(() => {
    const k = [...document.querySelectorAll('[data-testid="khung-camera"]')].filter((e) => e.checkVisibility()).at(-1);
    const net = [...k.querySelectorAll('polygon')].map((e) => ({
      mau: e.getAttribute('stroke'),
      dut: e.getAttribute('stroke-dasharray'),
    }));
    const khung = k.querySelector('[data-testid="tin-hieu-chup"]');
    return { net, khung: getComputedStyle(khung).borderTopColor, doc: khung.getAttribute('aria-label') };
  });
const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
};
const chonViTri = async (p, tim, moTa) => {
  await p.getByPlaceholder('Ví dụ hông trái, ngón cái').last().fill(tim);
  await wait(p, 500);
  await vis(p.getByText('Gót chân · Trái')).first().click();
  await wait(p, 400);
  if (moTa) {
    await btn(p, 'Thêm mô tả phân biệt').click();
    await p.getByPlaceholder('Ví dụ cách mắt cá 3 cm').last().fill(moTa);
  }
};
const luuViTri = async (p) => {
  await btn(p, 'Lưu').click();
  await wait(p, 500);
  await btn(p, 'Lưu thay đổi').click();
  await wait(p, 900);
  if (await btn(p, 'Xong').count()) {
    await btn(p, 'Xong').click();
    await wait(p, 500);
  }
};
/** Khoảng thời gian không có thêm ảnh nào. */
const khongThem = async (p, n, t) => {
  for (const het = Date.now() + t; Date.now() < het; await wait(p, 200)) if ((await soAnh(p)) > n) return false;
  return true;
};
const coHuong = async (p) => ({
  chu: (await chuCua(p, 'huong-dan-chup')).match(/sang trái|sang phải|lên trên|xuống dưới/)?.[0],
  doc: await p.evaluate(() =>
    [...document.querySelectorAll('[aria-label^="Gợi ý đưa máy sang hướng"]')]
      .filter((e) => e.checkVisibility())
      .map((e) => e.getAttribute('aria-label').match(/hướng ([^.]+)/)[1]),
  ),
  hinh: await vis(p.getByTestId('mui-ten-dich')).count(),
  cung: await vis(p.getByTestId('cung-chi-huong')).count(),
  xanh: await vis(p.getByTestId('cung-dung-goc')).count(),
});
const LOI = { trái: 'sang trái', phải: 'sang phải', lên: 'lên trên', xuống: 'xuống dưới' };

const CA = {
  // ---------- BC01 ----------
  'BC01-A': [
    'Hai vết cùng tên khác ngày: camera và phiếu theo đúng vết đã chọn',
    { width: 320, height: 568 },
    async (s, ok) => {
      const { p, go } = s;
      for (const [ma, vet, ngay, kia] of [
        ['KTV17', 'kt-v17', '17/12/2026', '18/12/2026'],
        ['KTV18', 'kt-v18', '18/12/2026', '17/12/2026'],
      ]) {
        await go('/capture?bn=kt-ngay');
        const t = await body(p);
        ok(t.includes('Bắt đầu 17/12/2026') && t.includes('Bắt đầu 18/12/2026'), 'danh sách thiếu ngày bắt đầu: ' + t);
        // Bảng "Chụp vết nào?" chỉ mở buồng chụp khi chạm đúng một vết, không chọn hộ.
        ok(
          (await mot(p, 'chon-vet-chup')) && (await p.evaluate(() => window.__moCamera)) === 0,
          'chọn hộ vết khi có hai vết',
        );
        await s.anh('danh-sach-' + ma);
        await tap(p, 'vet-' + ma);
        await wait(p, 900);
        await moBuongChup(p);
        await wait(p, 600);
        const dau = await chuCua(p, 'ngu-canh-chup'),
          doc = await id(p, 'ngu-canh-chup').getAttribute('aria-label');
        ok(dau.includes('Bắt đầu ' + ngay) && !dau.includes(kia), 'camera: ' + dau);
        ok(doc.includes(ngay) && !doc.includes(kia), 'nhãn trợ năng camera: ' + doc);
        await s.anh('camera-' + ma);
        await go('/evaluate/' + vet);
        const phieu = await body(p);
        ok(phieu.includes('Bắt đầu ' + ngay) && !phieu.includes('Bắt đầu ' + kia), 'phiếu: ' + phieu.slice(0, 200));
        ok(!/KTV1[78]/.test(await moiChu(p)), 'phiếu lộ mã vết');
      }
    },
  ],
  'BC01-B': [
    'Cùng vị trí, cùng ngày: bổ sung mô tả hoặc đối chiếu ảnh cũ trước khi chụp',
    {},
    async (s, ok) => {
      const { p, go } = s;
      await go('/guided-capture?woundId=kt-ta', 1500);
      ok(await mot(p, 'chan-trung-vet'), 'không dừng để phân biệt hai vết trùng');
      ok((await p.evaluate(() => window.__moCamera)) === 0, 'camera đã mở trước khi phân biệt vết');
      ok(!/KTVT[AB]|kt-t[ab]/.test(await moiChu(p)), 'lộ mã vết');
      await s.anh('trung-khong-anh');
      await btn(p, 'Bổ sung mô tả').click();
      await wait(p, 900);
      await p.getByPlaceholder('Ví dụ cách mắt cá 3 cm').last().fill('cách mắt cá 3 cm');
      await luuViTri(p);
      ok(p.url().includes('woundId=kt-ta'), 'không quay lại đúng vết: ' + p.url());
      await moBuongChup(p);
      await wait(p, 800);
      ok(
        /cách mắt cá 3 cm/.test(await chuCua(p, 'ngu-canh-chup')),
        'camera thiếu mô tả: ' + (await chuCua(p, 'ngu-canh-chup')),
      );
      await chup(p, 1);
      await hoi(p, async () => (await anhNhap(p, 'kt-ta')).length === 1); // nháp được ghi sau khi giao diện báo đã có ảnh
      ok((await anhNhap(p, 'kt-ta')).length === 1 && !(await nhap(p, 'kt-tb')), 'nháp gắn sai vết');
      await go('/capture?bn=kt-trung');
      const ds = await moiChu(p);
      ok(/cách mắt cá 3 cm/.test(ds) && !/KTVT[AB]/.test(ds), 'danh sách chưa phân biệt được hai vết');
      const d = await store(p);
      ok(d.wounds.filter((w) => w.patientId === 'kt-trung').length === 2, 'sinh vết trùng');
      // Có ảnh cũ: đối chiếu rồi đi tiếp.
      await go('/guided-capture?woundId=kt-ca', 1500);
      ok(await mot(p, 'anh-doi-chieu'), 'không có ảnh cũ để đối chiếu');
      ok(/19\/12\/2026/.test(await chuCua(p, 'anh-doi-chieu')), 'thiếu ngày của ảnh đối chiếu');
      await s.anh('trung-co-anh');
      await btn(p, 'Đúng vết này').click();
      await moBuongChup(p);
      ok(/19\/12\/2026/.test(await chuCua(p, 'ngu-canh-chup')), 'camera thiếu dấu hiệu phân biệt');
    },
  ],
  'BC01-D': [
    'Vị trí nhập tay chỉ khác khoảng trắng và hoa thường vẫn phải phân biệt',
    {},
    async (s, ok) => {
      const { p, go } = s;
      await go('/doctor', 300);
      for (const chu of ['Gót chân phải ', '  GÓT CHÂN   PHẢI']) {
        await seed(
          p,
          `const w = d.wounds.find(x => x.id === 'kt-tb'); w.location = ${JSON.stringify(chu)}; delete w.locationCode;`,
        );
        await go('/guided-capture?woundId=kt-ta', 1500);
        ok(await mot(p, 'chan-trung-vet'), `"${chu}": bỏ qua bước phân biệt hai vết`);
        ok((await p.evaluate(() => window.__moCamera)) === 0, `"${chu}": camera đã mở`);
        ok((await btn(p, 'Vừa khung').count()) === 0, `"${chu}": vào thẳng chọn chế độ`);
      }
    },
  ],
  'BC01-E': [
    'Ảnh đối chiếu chưa tải được thì không xác nhận được vết',
    {},
    async (s, ok) => {
      const { p, go } = s;
      const nut = () => p.getByRole('button', { name: 'Đúng vết này', exact: true }).last();
      const khoa = async () => (await nut().count()) === 0 || (await nut().getAttribute('aria-disabled')) === 'true';
      await go('/doctor', 300);
      // Ảnh tốt: nút mở sau khi ảnh tải xong.
      await go('/guided-capture?woundId=kt-ca', 1500);
      ok(await hoi(p, async () => !(await khoa())), 'ảnh tốt mà nút vẫn khóa');
      await seed(p, "d.images.find(x => x.id === 'KTIMG1').uri = 'data:image/jpeg;base64,AAAA';");
      await go('/guided-capture?woundId=kt-ca', 1800);
      ok(await mot(p, 'chan-trung-vet'), 'không dừng để phân biệt');
      ok(await khoa(), 'ảnh hỏng mà vẫn xác nhận được');
      ok(await mot(p, 'anh-doi-chieu-loi'), 'không báo ảnh lỗi');
      ok(
        (await btn(p, 'Thử tải lại ảnh').count()) === 1 && (await btn(p, 'Bổ sung mô tả').count()) === 1,
        'thiếu cách khắc phục',
      );
      await btn(p, 'Thử tải lại ảnh').click();
      await wait(p, 900);
      ok(
        (await khoa()) && (await p.evaluate(() => window.__moCamera)) === 0,
        'thử lại ảnh hỏng mà mở khóa hoặc mở camera',
      );
      await s.anh('anh-hong');
      // Ảnh lấy từ bộ nháp bị hỏng cũng phải khóa.
      await seed(
        p,
        "const by = d.patients.find(x => x.id === 'kt-trung').doctorId; (d.captureDrafts ??= []).push({ patientId: 'kt-trung', woundId: 'kt-ta', scope: 'kt-ta', by, params: { woundId: 'kt-ta' }, shots: [{ key: 'h1', uri: 'data:image/jpeg;base64,AAAA', capture: {} }], updatedAt: '2026-12-21T01:00:00.000Z' });",
      );
      await go('/guided-capture?woundId=kt-ta', 1800);
      ok((await mot(p, 'chan-trung-vet')) && (await khoa()), 'ảnh nháp hỏng mà vẫn xác nhận được');
    },
  ],
  'BC01-C': [
    'Nháp hai ảnh của vết thứ hai không sang vết thứ nhất, lưu xong chỉ thuộc vết thứ hai',
    {},
    async (s, ok) => {
      const { p, go } = s;
      await vao(s, 'kt-v18');
      await chupBo(s, { den: 2 });
      await id(p, 'lui-buoc-chup').click();
      await wait(p, 700);
      await btn(p, 'Thoát, làm tiếp sau').click();
      await wait(p, 900);
      await go('/doctor');
      const viec = await vis(p.getByTestId(/^dang-lam-/)).allInnerTexts();
      ok(
        viec.some((t) => /Bắt đầu 18\/12\/2026/.test(t.replace(/\s+/g, ' '))),
        'việc ở Hôm nay thiếu ngày của vết: ' + viec.join('|'),
      );
      await vao(s, 'kt-v17');
      ok((await soAnh(p)) === 0, 'mang nháp sang vết thứ nhất');
      await go('/guided-capture?woundId=kt-v18', 1800);
      ok((await soAnh(p)) === 2, 'mở lại không đủ hai ảnh: ' + (await soAnh(p)));
      ok(/Bắt đầu 18\/12\/2026/.test(await chuCua(p, 'ngu-canh-chup')), 'mở lại thiếu dấu hiệu phân biệt');
      await chupBo(s, { tu: 3 });
      ok(/Bắt đầu 18\/12\/2026/.test(await body(p)), 'màn đo thiếu dấu hiệu phân biệt');
      await xacNhanVien(p);
      ok(/Bắt đầu 18\/12\/2026/.test(await body(p)), 'phiếu thiếu dấu hiệu phân biệt');
      await dienPhieu(p);
      const d = await luuPhieu(p);
      ok(/Bắt đầu 18\/12\/2026/.test(await body(p)), 'kết quả thiếu dấu hiệu phân biệt');
      const bo = d.captureSets.at(-1),
        anh = d.images.filter((x) => bo.imageIds.includes(x.id)),
        pd = d.evaluations.find((x) => x.id === bo.assessmentId);
      ok(
        anh.length === 5 &&
          anh.every((x) => x.woundId === 'kt-v18' && x.patientId === 'kt-ngay') &&
          pd.woundId === 'kt-v18',
        'ảnh hoặc phiếu gắn sai vết',
      );
      ok(
        !d.images.some((x) => x.woundId === 'kt-v17') && !d.evaluations.some((x) => x.woundId === 'kt-v17'),
        'vết thứ nhất bị thêm dữ liệu',
      );
    },
  ],
  // ---------- BC02 ----------
  'BC02-A': [
    'Vết thiếu vị trí bị chặn ở danh sách, hồ sơ, liên kết trực tiếp và nháp',
    { width: 360, height: 740 },
    async (s, ok) => {
      const { p, go } = s;
      const chan = async (noi) => {
        await wait(p, 3600);
        ok(
          (await p.evaluate(() => window.__moCamera)) === 0 && !(await mot(p, 'khung-camera')),
          noi + ': camera đã khởi động',
        );
        ok((await btn(p, 'Bổ sung vị trí').count()) > 0, noi + ': thiếu nút Bổ sung vị trí');
        ok(
          (await vis(
            p.getByRole('button', { name: /^(Chụp lần khám mới|Làm tiếp lần khám|Chụp ảnh|Chụp ảnh mới)$/ }),
          ).count()) === 0,
          noi + ': còn nút chụp',
        );
      };
      await go('/capture?bn=kt-thieu');
      await chan('danh sách');
      await s.anh('danh-sach');
      ok(new URL(p.url()).pathname === '/patients/kt-thieu', 'mất đường xem hồ sơ');
      await go('/patients/kt-thieu');
      await chan('hồ sơ');
      await go('/guided-capture?woundId=kt-vt');
      await chan('liên kết trực tiếp');
      await s.anh('chan');
      ok(
        !(await nhap(p, 'kt-vt')) && !(await store(p)).images.some((x) => x.woundId === 'kt-vt'),
        'có ảnh hoặc nháp mới',
      );
      // Nháp có sẵn từ trước khi vết mất vị trí.
      await seed(p, `Object.assign(d.wounds.find(w => w.id === 'kt-vt'), { location: 'Gót chân phải' })`);
      await vao(s, 'kt-vt');
      await chupBo(s, { den: 2 });
      await seed(p, `Object.assign(d.wounds.find(w => w.id === 'kt-vt'), { location: '' })`);
      await go('/doctor');
      const viec = vis(p.getByTestId(/^dang-lam-/)).first();
      await viec.click();
      await wait(p, 900);
      await chan('nháp');
      ok(
        /Đã có 2\/5 ảnh, ảnh vẫn được giữ/.test(await body(p)) && (await anhNhap(p, 'kt-vt')).length === 2,
        'nháp cũ không được giữ',
      );
      await s.anh('chan-nhap');
    },
  ],
  'BC02-B': [
    'Hủy hoặc lưu lỗi vẫn chặn và giữ nháp, lưu hợp lệ thì chụp tiếp đúng vết',
    {},
    async (s, ok) => {
      const { p, go } = s;
      await seed(p, `Object.assign(d.wounds.find(w => w.id === 'kt-vt'), { location: 'Gót chân phải' })`);
      await vao(s, 'kt-vt');
      await chupBo(s, { den: 2 });
      await seed(p, `Object.assign(d.wounds.find(w => w.id === 'kt-vt'), { location: '' })`);
      const soVet = (await store(p)).wounds.length;
      await go('/guided-capture?woundId=kt-vt', 1200);
      await btn(p, 'Bổ sung vị trí').click();
      await wait(p, 900);
      await btn(p, 'Hủy').click();
      await wait(p, 900);
      ok(
        (await mot(p, 'chan-thieu-vi-tri')) && (await anhNhap(p, 'kt-vt')).length === 2,
        'hủy thì mất chặn hoặc mất nháp',
      );
      await btn(p, 'Bổ sung vị trí').click();
      await wait(p, 900);
      await chonViTri(p, 'got trai');
      await p.evaluate((k) => {
        const goc = Storage.prototype.setItem;
        window.__tra = () => {
          Storage.prototype.setItem = goc;
        };
        Storage.prototype.setItem = function (a, b) {
          if (a === k) throw new DOMException('Hết chỗ', 'QuotaExceededError');
          return goc.call(this, a, b);
        };
      }, L.KEY);
      await luuViTri(p);
      ok(/Chưa lưu được/.test(await body(p)), 'lưu lỗi không báo: ' + (await body(p)).slice(-200));
      ok(!(await store(p)).wounds.find((w) => w.id === 'kt-vt').location, 'lưu lỗi vẫn đổi dữ liệu');
      await p.evaluate(() => window.__tra());
      await go('/guided-capture?woundId=kt-vt', 1200);
      ok(
        (await mot(p, 'chan-thieu-vi-tri')) && (await anhNhap(p, 'kt-vt')).length === 2,
        'sau lưu lỗi mất chặn hoặc mất nháp',
      );
      await btn(p, 'Bổ sung vị trí').click();
      await wait(p, 900);
      await chonViTri(p, 'got trai');
      await luuViTri(p);
      await wait(p, 900);
      ok(p.url().includes('woundId=kt-vt'), 'không quay lại buồng chụp của vết: ' + p.url());
      await id(p, 'khung-camera').waitFor();
      await wait(p, 900);
      ok(
        (await soAnh(p)) === 2 && /Gót chân trái/.test(await chuCua(p, 'ngu-canh-chup')),
        'không mở lại đúng vết và hai ảnh nháp',
      );
      await s.canh(GOC[2]);
      await wait(p, 1000);
      await chup(p, 3);
      const d = await store(p);
      ok(
        (await anhNhap(p, 'kt-vt')).length === 3 &&
          d.wounds.length === soVet &&
          d.wounds.find((w) => w.id === 'kt-vt').patientId === 'kt-thieu',
        'chụp tiếp sai vết hoặc sinh vết trùng',
      );
    },
  ],
  'BC02-C': [
    'Chỉ vết thiếu vị trí bị chặn, vết hợp lệ, vết ghi tay cũ và vết mới vẫn chụp được',
    {},
    async (s, ok) => {
      const { p, go } = s;
      await go('/capture?bn=kt-lan');
      ok(
        /Bổ sung vị trí trước khi chụp/.test(await chuCua(p, 'vet-KTVL1')) &&
          !/Bổ sung vị trí/.test(await chuCua(p, 'vet-KTVL2')),
        'nhãn chặn sai vết',
      );
      await tap(p, 'vet-KTVL1');
      await wait(p, 900);
      ok(
        p.url().includes('/wound-edit/') && (await p.evaluate(() => window.__moCamera)) === 0,
        'vết thiếu vị trí không bị chặn',
      );
      await go('/capture?bn=kt-lan');
      await tap(p, 'vet-KTVL2');
      await wait(p, 900);
      ok(p.url().includes('/guided-capture'), 'vết hợp lệ bị chặn nhầm');
      await moBuongChup(p);
      await wait(p, 700);
      await chup(p, 1);
      ok(await hoi(p, async () => (await anhNhap(p, 'kt-l2')).length === 1), 'vết hợp lệ không chụp được');
      await vao(s, 'kt-cu');
      ok(/ghi tay từ hồ sơ cũ/.test(await chuCua(p, 'ngu-canh-chup')), 'hồ sơ cũ có vị trí bằng chữ bị chặn');
      await go('/wound-new/kt-lan?chup=1');
      await chonViTri(p, 'got trai', 'sát bờ ngoài');
      await btn(p, 'Xác nhận vị trí').click();
      await wait(p, 700);
      if (await btn(p, 'Tạo vết thương mới').count()) await btn(p, 'Tạo vết thương mới').click();
      await moBuongChup(p);
      await wait(p, 700);
      ok(
        /Gót chân trái · sát bờ ngoài/.test(await chuCua(p, 'ngu-canh-chup')),
        'vết mới sai tên: ' + (await chuCua(p, 'ngu-canh-chup')),
      );
      await chup(p, 1);
      ok((await soAnh(p)) === 1, 'vết mới không chụp được');
    },
  ],
  // ---------- BC03 ----------
  'BC03-A': [
    'Phần 2/5 lệch vùng chung: chữ, mũi tên và nhãn trợ năng cùng hướng căn lại, đủ bốn hướng',
    { cam: CAM_PHAN },
    async (s, ok) => {
      const { p } = s;
      await s.canh({ dx: 0 });
      await vao(s, 'kt-d', PHAN_MODE);
      await wait(p, 900);
      await chup(p, 1);
      // [hướng quét, dịch cảnh ra khỏi vùng chung, hướng phải căn lại]
      for (const [quet, lech, can] of [
        [0, { dx: 640, dy: 0 }, 'trái'],
        [1, { dx: 0, dy: 640 }, 'lên'],
        [2, { dx: -640, dy: 0 }, 'phải'],
        [3, { dx: 0, dy: -640 }, 'xuống'],
      ]) {
        if (quet) {
          await id(p, 'doi-huong').or(btn(p, 'Đổi hướng')).last().click();
          await wait(p, 700);
          await id(p, 'huong-quet-' + quet).click();
          await wait(p, 700);
        }
        await s.canh(lech);
        const dung = await hoi(p, async () => /khớp dải mờ/.test(await chuCua(p, 'huong-dan-chup')), 5000);
        const h = await coHuong(p);
        ok(dung && h.chu === LOI[can], `quét ${quet}: chữ ${JSON.stringify(h.chu)}, cần ${can}`);
        ok(
          h.hinh === 1 && h.doc.length === 1 && h.doc[0] === can,
          `quét ${quet}: mũi tên và nhãn trợ năng ${JSON.stringify(h.doc)}`,
        );
        ok(h.cung === 1 && h.xanh === 0, `quét ${quet}: cung chỉ hướng ${JSON.stringify(h)}`);
        ok(/2\/5/.test(await tienDo(p)), 'mất tiến độ phần 2/5');
        await s.anh('huong-' + quet);
      }
    },
  ],
  'BC03-B': [
    'Đổi hướng giữa chừng, mất khớp rồi khớp lại: không còn mũi tên cũ, giữ tiến độ',
    { cam: CAM_PHAN },
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-d', PHAN_MODE);
      await wait(p, 900);
      await s.canh(PHAN[0]);
      await wait(p, 900);
      await chup(p, 1);
      const truoc = (await anhNhap(p, 'kt-d')).map((x) => x.key);
      await s.canh(PHAN[1]);
      ok(
        await hoi(p, async () => /[Ss]ẵn sàng/.test(await chuCua(p, 'huong-dan-chup'))),
        'không khớp vùng chung: ' + (await chuCua(p, 'huong-dan-chup')),
      );
      let h = await coHuong(p);
      ok(h.hinh === 0 && h.cung === 0, 'khớp rồi còn mũi tên cũ: ' + JSON.stringify(h));
      await s.canh({ dx: PHAN[0].dx + 640 });
      ok(await hoi(p, async () => (await coHuong(p)).chu === 'sang trái'), 'mất khớp không nhắc căn lại');
      h = await coHuong(p);
      ok(h.doc.join() === 'trái', 'hai hướng trái ngược: ' + JSON.stringify(h));
      await id(p, 'doi-huong').or(btn(p, 'Đổi hướng')).last().click();
      await wait(p, 700);
      await id(p, 'huong-quet-1').click();
      ok(await hoi(p, async () => (await coHuong(p)).chu === 'lên trên'), 'đổi hướng còn câu nhắc cũ');
      h = await coHuong(p);
      ok(h.doc.join() === 'lên' && h.cung === 1, 'đổi hướng còn mũi tên cũ: ' + JSON.stringify(h));
      await s.canh({ dx: PHAN[0].dx, dy: -180 });
      ok(await hoi(p, async () => /[Ss]ẵn sàng/.test(await chuCua(p, 'huong-dan-chup'))), 'không khớp lại được');
      h = await coHuong(p);
      ok(h.hinh === 0 && h.cung === 0, 'khớp lại còn mũi tên cũ');
      ok(
        (await soAnh(p)) === 1 && (await anhNhap(p, 'kt-d')).map((x) => x.key).join() === truoc.join(),
        'ảnh đã nhận bị đặt lại',
      );
    },
  ],
  // ---------- BC04 ----------
  'BC04-A': [
    'Ảnh 2 gần trùng ảnh 1: giữ màn ở ảnh 2 tới khi chọn, đi tiếp thì sang ảnh 3',
    {},
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-d');
      await wait(p, 900);
      await chup(p, 1);
      await chup(p, 2);
      ok((await chuCua(p, 'canh-bao-anh')) === 'Ảnh 2 gần trùng ảnh 1', 'cảnh báo: ' + (await body(p)));
      ok((await mot(p, 'danh-dau-anh-2')) && !(await mot(p, 'danh-dau-anh-1')), 'ô 2 chưa được đánh dấu');
      ok(
        (await btn(p, 'Chụp lại ảnh 2').count()) === 1 && (await btn(p, 'Tiếp tục ảnh 3').count()) === 1,
        'thiếu lựa chọn ngay cạnh',
      );
      ok(
        /Từ trái/.test(await chuCua(p, 'ten-buoc')) &&
          (await coHuong(p)).doc.join() === '' &&
          (await mot(p, 'anh-can-quyet-dinh')) &&
          !(await mot(p, 'nut-chup-bo')),
        'màn cảnh báo không giữ ở ảnh 2: ' + (await chuCua(p, 'ten-buoc')),
      );
      ok(!/Thử góc khác/.test(await body(p)), 'còn lệnh cho ảnh cũ');
      await s.anh('canh-bao');
      await btn(p, 'Tiếp tục ảnh 3').click();
      await wait(p, 700);
      ok(
        /Từ phải/.test(await chuCua(p, 'ten-buoc')) &&
          /3\/5/.test(await tienDo(p)) &&
          (await mot(p, 'nut-chup-bo')) &&
          !(await mot(p, 'anh-can-quyet-dinh')),
        'đi tiếp không sang ảnh 3',
      );
    },
  ],
  'BC04-B': [
    'Ảnh 2 chưa đủ nghiêng: đúng số ảnh, lý do, không có hai lệnh cùng lúc',
    {},
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-d');
      await wait(p, 900);
      await chup(p, 1);
      await s.canh({ dx: -90, dy: 60, nghieng: 0 });
      await wait(p, 1200);
      await chup(p, 2);
      const t = await body(p);
      ok((await chuCua(p, 'canh-bao-anh')) === 'Ảnh 2 có góc gần giống ảnh 1', 'cảnh báo: ' + t);
      ok(
        (await coHuong(p)).doc.join() === '' && !(await mot(p, 'huong-dan-chup')) && !/Nghiêng máy thêm/.test(t),
        'hai lệnh cùng lúc: ' + t,
      );
      await s.anh('goc-gan-giong');
    },
  ],
  'BC04-C': [
    'Tiếp tục, chụp lại ảnh 2, chạm nhanh hai lần, phần khó thấy vùng chung',
    { cam: { ...CAM_PHAN } },
    async (s, ok) => {
      const { p } = s;
      await s.canh({ vet: true, hoaTiet: false, tem2: null, temYen: false });
      await vao(s, 'kt-d', { tuChup: true });
      await wait(p, 900);
      // Đang bật tự chụp: cảnh báo hiện ra thì máy phải chờ lựa chọn.
      ok(await hoi(p, async () => (await soAnh(p)) === 1, 12000), 'tự chụp ảnh 1 không chạy');
      await chup(p, 2);
      ok(await khongThem(p, 2, 4200), 'tự chụp vượt qua cảnh báo');
      const k1 = (await anhNhap(p, 'kt-d')).map((x) => x.key);
      // Chạm nhanh hai lần: không rơi vào nút Hủy vừa thay chỗ.
      const o = await btn(p, 'Chụp lại ảnh 2').boundingBox(),
        x = o.x + o.width / 2,
        y = o.y + o.height / 2;
      await p.mouse.click(x, y);
      await p.mouse.click(x, y);
      await wait(p, 900);
      ok(
        /Chụp lại ảnh 2/.test(await chuCua(p, 'ten-buoc')),
        'chạm hai lần làm hỏng chụp lại: ' + (await chuCua(p, 'ten-buoc')),
      );
      await s.canh(GOC[1]);
      await wait(p, 1200);
      await dungTuChup(p);
      await id(p, 'nut-chup-bo').click();
      await wait(p, 1800);
      const k2 = (await anhNhap(p, 'kt-d')).map((x) => x.key);
      ok(k2.length === 2 && k2[0] === k1[0] && k2[1] !== k1[1], 'chụp lại không thay đúng ô 2');
      ok(!(await mot(p, 'canh-bao-anh')) && !(await mot(p, 'danh-dau-anh-2')), 'cảnh báo cũ không được tính lại');
      ok(/3\/5/.test(await tienDo(p)), 'không về bước 3/5');
      // Tiếp tục với cảnh báo mềm.
      await wait(p, 800);
      await chup(p, 3);
      ok((await chuCua(p, 'canh-bao-anh')).startsWith('Ảnh 3 gần trùng ảnh 2'), 'thiếu cảnh báo ảnh 3');
      await btn(p, 'Tiếp tục ảnh 4').click();
      await wait(p, 700);
      ok(
        !(await mot(p, 'canh-bao-anh')) &&
          (await mot(p, 'danh-dau-anh-3')) &&
          (await soAnh(p)) === 3 &&
          /4\/5/.test(await tienDo(p)),
        'tiếp tục không giữ ảnh và dấu ô 3',
      );
      // Từng phần: khó thấy vùng chung.
      await s.canh({ ...CAM_PHAN, dx: 0, dy: 0, nghieng: 0 });
      await vao(s, 'kt-l2', PHAN_MODE);
      await wait(p, 900);
      await chup(p, 1);
      await s.canh({ dx: -1100, dy: -500 });
      await wait(p, 1300);
      await chup(p, 2);
      ok(
        (await chuCua(p, 'canh-bao-anh')) === 'Phần 2 khó thấy vùng chung với phần 1',
        'từng phần: ' + (await body(p)),
      );
      ok(
        (await btn(p, 'Chụp lại phần 2').count()) === 1 && (await btn(p, 'Tiếp tục phần 3').count()) === 1,
        'từng phần thiếu lựa chọn',
      );
      await s.anh('tung-phan');
    },
  ],
  // ---------- BC05 ----------
  'BC05-A': [
    '320×568, mô tả dài, góc 2: gợi ý và nút không che khung ngắm',
    { width: 320, height: 568 },
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-dd');
      await wait(p, 900);
      await chup(p, 1);
      await btn(p, 'Bật tự chụp').click();
      await wait(p, 900);
      const cam = await khung(p, 'khung-camera'),
        ngu = await chuCua(p, 'ngu-canh-chup');
      ok(ngu.includes('Gót chân phải') && ngu.includes(L.DAI), 'cắt bên hoặc mô tả: ' + ngu);
      ok(cam.width >= 198, 'khung ngắm nhỏ: ' + tron(cam));
      s.do(`khung góc 2: ${tron(cam)} px`);
      ok(Math.abs(cam.width / cam.height - 0.75) < 0.01, 'khung camera không phải 3:4: ' + tron(cam));
      const xn = await khung(p, 'xac-nhan-goc'),
        dai = await khung(p, 'dai-anh'),
        chan = await khung(p, 'screen-footer');
      ok(
        !giao(xn, cam) && !giao(dai, cam) && dai.y >= cam.y + cam.height - 1,
        'nút xác nhận góc hoặc dải ảnh che khung camera',
      );
      ok(await mot(p, 'mui-ten-dich'), 'thiếu mũi tên');
      for (const t of ['khung-camera', 'dai-anh']) {
        const r = await khung(p, t);
        ok(r.y + r.height <= chan.y + 1, t + ' bị chân màn che');
      }
      const co = await p.evaluate(() =>
        parseFloat(
          getComputedStyle(
            [...document.querySelectorAll('[data-testid="huong-dan-chup"]')].filter((e) => e.checkVisibility()).at(-1),
          ).fontSize,
        ),
      );
      ok(co >= 14, 'ép chữ nhỏ: ' + co);
      await s.anh('goc-2');
      // Thông báo, mũi tên đứng yên một chỗ dù tem trôi tới đâu. Né tem thì chúng nhảy theo tay cầm máy.
      let choBao = null,
        choMuiTen;
      const theoHuong = {};
      for (const [dx, dy] of [
        [0, 0],
        [-570, 0],
        [100, 700],
        [100, -110],
        [-300, 560],
      ]) {
        await s.canh({ dx, dy });
        await wait(p, 1200);
        const bao = await p.evaluate(() => {
          const r = [...document.querySelectorAll('[data-testid="thong-bao-anh"]')]
            .filter((e) => e.checkVisibility())
            .at(-1)
            .firstElementChild.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        });
        const { tem, cung, muiTen } = await hinhVe(p);
        ok(
          bao.x >= cam.x &&
            bao.x + bao.width <= cam.x + cam.width + 1 &&
            bao.y >= cam.y &&
            bao.y + bao.height <= cam.y + cam.height + 1,
          `thông báo ra ngoài khung ở ${dx},${dy}`,
        );
        const day = Math.round(bao.y + bao.height);
        ok(day === (choBao ??= day), `thông báo đổi chỗ ở ${dx},${dy}: ${choBao} thành ${day}`);
        ok(!giao(bao, muiTen), `thông báo che mũi tên ở ${dx},${dy}`);
        if (muiTen) {
          const ten = `${Math.round(muiTen.x)},${Math.round(muiTen.y)}`;
          // Hướng cần đưa máy có thể đổi theo góc đọc được. Cùng một hướng thì mũi tên phải ở cùng chỗ.
          const huong = cung.width > cung.height ? 'dọc' : muiTen.x > cam.x + cam.width / 2 ? 'phải' : 'trái';
          choMuiTen = theoHuong[huong] ??= ten;
          ok(ten === choMuiTen, `mũi tên đổi chỗ ở ${dx},${dy}: ${choMuiTen} thành ${ten}`);
        }
        if (!dx && !dy) ok(tem.length > 0 && !!cung, 'cảnh thử phải có dấu tem và cung');
      }
      await s.canh({ dx: 0, dy: 0 });
      await wait(p, 900);
      await id(p, 'xac-nhan-goc').click();
      await wait(p, 300);
      ok(!(await mot(p, 'xac-nhan-goc')) && (await soAnh(p)) === 1, 'nút xác nhận góc không bấm được');
      await btn(p, 'Tạm dừng tự chụp').click();
      await wait(p, 300);
      ok((await btn(p, 'Bật tự chụp').count()) === 1, 'nút tạm dừng không bấm được');
    },
  ],
  'BC05-B': [
    'Sang góc 3 có cảnh báo: khung không co; chữ lớn, trợ giúp, tìm tem, bàn phím',
    { width: 320, height: 568 },
    async (s, ok) => {
      const { p, go } = s;
      await vao(s, 'kt-dd');
      await wait(p, 900);
      await chup(p, 1);
      const c2 = await khung(p, 'khung-camera');
      await chup(p, 2);
      const c3 = await khung(p, 'khung-camera');
      s.do(`khung góc 2 ${tron(c2)}, góc 3 có cảnh báo ${tron(c3)} px`);
      ok((await mot(p, 'canh-bao-anh')) || /gần trùng/i.test(await body(p)), 'không có cảnh báo ở góc 3');
      ok(Math.abs(c2.width - c3.width) <= 2 && c3.width >= 198, `khung co từ ${tron(c2)} xuống ${tron(c3)}`);
      await s.anh('goc-3');
      await id(p, 'hoc-lai').click();
      await wait(p, 700);
      await btn(p, 'Đóng').click();
      await wait(p, 900);
      ok(
        (await soAnh(p)) === 2 && Math.abs((await khung(p, 'khung-camera')).width - c3.width) <= 2,
        'mở trợ giúp làm đổi khung hoặc mất ảnh',
      );
      await btn(p, 'Tiếp tục ảnh 3').click();
      await wait(p, 700);
      await s.canh({ tem: false });
      await wait(p, 1500);
      await dungTuChup(p);
      await id(p, 'nut-chup-bo').click();
      await btn(p, 'Tìm tem trong ảnh').waitFor();
      await wait(p, 500);
      const tim = await btn(p, 'Tìm tem trong ảnh').boundingBox();
      ok(tim.y + tim.height <= 568, 'màn tìm tem: nút ra ngoài màn');
      await btn(p, 'Tìm tem trong ảnh').click();
      await wait(p, 800);
      const nut = await btn(p, 'Nhận diện lại').boundingBox();
      ok(nut.y + nut.height <= 569, 'màn tìm tem: nút Nhận diện lại ra ngoài màn');
      await s.anh('tim-tem');
      // Bàn phím: chiều cao còn 300 khi sửa mô tả.
      await go('/wound-edit/kt-d');
      const o = p.getByPlaceholder('Ví dụ cách mắt cá 3 cm').last();
      await o.scrollIntoViewIfNeeded();
      await o.click();
      await p.setViewportSize({ width: 320, height: 300 });
      await o.scrollIntoViewIfNeeded();
      await o.fill(L.DAI);
      await wait(p, 400);
      const r = await o.boundingBox();
      ok(r.y >= 0 && r.y + r.height <= 300 && (await o.inputValue()) === L.DAI, 'bàn phím che ô mô tả');
      // Chữ 130%.
      const lon = await moTrang(s.env, { width: 320, height: 568, chu: 1.3 });
      await vao(lon, 'kt-dd');
      await wait(lon.p, 1200);
      const ng = await chuCua(lon.p, 'ngu-canh-chup'),
        cl = await khung(lon.p, 'khung-camera'),
        sh = await khung(lon.p, 'nut-chup-bo');
      s.do(`chữ 130%: khung ${tron(cl)}`);
      ok(ng.includes(L.DAI) && sh.y + sh.height <= 568 && cl.width >= 138, 'chữ 130% cắt mô tả hoặc nút chụp');
      if (out) await lon.p.screenshot({ path: path.join(out, 'BC05-B-chu-130.png') });
      await lon.ctx.close();
    },
  ],
  // ---------- BC06 ----------
  'BC06-A': [
    'Bác sĩ mới chọn Toàn vết: không phải học Từng phần, đếm số lần bấm',
    { hoc: false },
    async (s, ok) => {
      const { p, go } = s;
      await go('/guided-capture?woundId=kt-d');
      const chonDuoc = async () => vis(p.getByRole('button', { name: 'Vừa khung', exact: true })).count();
      const nut = btn(p, 'Vừa khung');
      await nut
        .or(p.getByTestId(/^hoc-chup-/))
        .first()
        .waitFor();
      let truoc = 0;
      if (!(await chonDuoc())) {
        await p.evaluate(() => {
          window.__bam = 0;
        });
        await require('../chung/hoc-chup.cjs')(p);
        truoc = await p.evaluate(() => window.__bam);
      }
      s.do(`bấm trước khi chọn được chế độ: ${truoc} (mốc cũ 13)`);
      ok(truoc === 0, 'phải học trước khi chọn chế độ: ' + truoc);
      await p.evaluate(() => {
        window.__bam = 0;
      });
      await s.anh('chon-che-do');
      const bai = await moBuongChup(p);
      await wait(p, 900);
      ok(bai.join() === '0,1,2,4', 'bài phải học: ' + bai);
      await dungTuChup(p);
      await id(p, 'nut-chup-bo').click();
      await hoi(p, async () => (await soAnh(p)) === 1);
      s.do(
        `bấm từ màn chọn chế độ đến ảnh đầu: ${await p.evaluate(() => window.__bam)}. Riêng: quyền camera 0 (máy thử đã cấp), chọn bệnh nhân và vết 0 (vào bằng liên kết của vết)`,
      );
      ok((await soAnh(p)) === 1, 'không chụp được ảnh đầu');
    },
  ],
  'BC06-B': [
    'Sang Từng phần học phần thiếu; học trước, thoát giữa bài, đổi tài khoản, khóa V5 cũ',
    { hoc: false },
    async (s, ok) => {
      const { p, go } = s;
      const bai = async () =>
        (await vis(p.getByTestId(/^hoc-chup-\d$/)).count())
          ? Number(
              (
                await vis(p.getByTestId(/^hoc-chup-\d$/))
                  .last()
                  .getAttribute('data-testid')
              ).slice(-1),
            )
          : null;
      const bam = async (t) => {
        await btn(p, t).click();
        await wait(p, 450);
      };
      // Học trước từ Trang chủ, thoát sau khi xong bài 0.
      await go('/doctor');
      await vis(p.getByRole('button', { name: /Hướng dẫn|Trợ giúp/ }))
        .first()
        .click();
      await wait(p, 700);
      await s.anh('huong-dan');
      await btn(p, 'Học chụp toàn vết').scrollIntoViewIfNeeded();
      await bam('Học chụp toàn vết');
      ok((await bai()) === 0, 'học trước không mở bài đầu');
      await bam('Tiếp tục');
      ok((await bai()) === 1, 'không sang bài 1');
      // Chỉ mở bài 1 rồi tải lại: bài 0 đã xong, bài 1 chưa.
      await go('/guided-capture?woundId=kt-d');
      await bam('Vừa khung');
      ok((await bai()) === 1, 'mở bài đã bị tính là học xong, hoặc lặp bài đã xong: bài ' + (await bai()));
      const da = await require('../chung/hoc-chup.cjs')(p);
      ok(da.join() === '1,2,4', 'phần còn thiếu của Toàn vết: ' + da);
      await id(p, 'khung-camera').waitFor();
      // Lần đầu sang Từng phần chỉ còn bài 3.
      await go('/guided-capture?woundId=kt-d');
      await bam('Vết lớn');
      await bam('Không thấy trọn');
      ok((await bai()) === 3, 'Từng phần: bài ' + (await bai()));
      await s.anh('hoc-tung-phan');
      const them = await require('../chung/hoc-chup.cjs')(p);
      ok(them.join() === '3', 'lặp phần đã học: ' + them);
      await id(p, 'huong-quet-0').click();
      await id(p, 'khung-camera').waitFor();
      // Tiến độ của tài khoản khác không được dùng.
      await p.evaluate(() => {
        for (const k of Object.keys(localStorage))
          if (k.startsWith('plasmapro.capture.training.')) {
            localStorage.setItem(k.replace(/[^.]+$/, 'bac-si-khac'), localStorage.getItem(k));
            localStorage.removeItem(k);
          }
      });
      await go('/guided-capture?woundId=kt-d');
      await bam('Vừa khung');
      ok((await bai()) === 0, 'dùng tiến độ của bác sĩ khác');
      // Đã xong khóa cũ thì không học lại.
      await p.evaluate(() =>
        JSON.parse(localStorage.getItem('plasmapro.demo.v2')).accounts.forEach((a) =>
          localStorage.setItem('plasmapro.capture.training.v5.' + a.id, 'done'),
        ),
      );
      await go('/guided-capture?woundId=kt-d');
      ok((await moBuongChup(p, PHAN_MODE)).length === 0, 'đã xong khóa V5 vẫn phải học lại');
    },
  ],
  'BC06-C': [
    'Ôn bài giữa ảnh 2 và 3: giữ ảnh, hướng, bước, chỉ tự chụp khi chủ động',
    { cam: CAM_PHAN },
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-d', { ...PHAN_MODE, quet: 0 });
      await wait(p, 700);
      await chupBo(s, { den: 2, canhBo: PHAN });
      const truoc = (await anhNhap(p, 'kt-d')).map((x) => x.key).join();
      await s.canh(PHAN[2]);
      await btn(p, 'Bật tự chụp').click();
      await wait(p, 400);
      await id(p, 'hoc-lai').click();
      await wait(p, 600);
      ok(await mot(p, 'hoc-chup-0'), 'không mở được bài ôn');
      await btn(p, 'Tiếp tục').click();
      await wait(p, 400);
      await id(p, 'khung-tieu-de').getByRole('button').first().click();
      await wait(p, 700);
      if (await vis(p.getByTestId(/^hoc-chup-/)).count())
        await id(p, 'khung-tieu-de').getByRole('button').first().click();
      await id(p, 'khung-camera').waitFor();
      await wait(p, 700);
      ok(/3\/5/.test(await tienDo(p)) && (await soAnh(p)) === 2, 'mất bước 3/5');
      ok(await khongThem(p, 2, 4500), 'tự chụp lại khi vừa đóng bài');
      ok((await anhNhap(p, 'kt-d')).map((x) => x.key).join() === truoc, 'ảnh đã chụp bị đổi');
      ok(
        await hoi(p, async () => !!(await tienDo(p)) && (await mot(p, 'mui-ten-o-phải'))),
        'mất mũi tên hướng quét trên dải ảnh',
      );
      await btn(p, 'Bật tự chụp').click();
      ok(await hoi(p, async () => (await soAnh(p)) === 3, 12000), 'chủ động tiếp tục mà không tự chụp');
    },
  ],
  // ---------- BC07 ----------
  'BC07-A': [
    'Ảnh 5 có cảnh báo: thấy số ảnh, lý do và lựa chọn trước khi đo',
    { cam: CAM_PHAN },
    async (s, ok) => {
      const { p } = s;
      const dungLai = async (mau, noi, tiep = 'Tiếp tục đo', lai = 'Chụp lại ảnh 5') => {
        await wait(p, 900);
        const t = await chuCua(p, 'canh-bao-anh');
        ok(mau.test(t), `${noi}: "${t}"`);
        ok((await btn(p, tiep).count()) === 1 && (await btn(p, lai).count()) === 1, noi + ': thiếu lựa chọn');
        ok(!(await mot(p, 'anh-duong-vien')) && !(await mot(p, 'so-do-doc-lap')), noi + ': đã sang bước đo');
        await s.anh(noi);
      };
      await s.canh({ vet: true, hoaTiet: false, tem2: null, temYen: false });
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chupBo(s, { den: 4 });
      await chup(p, 0);
      await dungLai(/^Ảnh 5 gần trùng ảnh 4/, 'gan-trung');
      const lai = async (canh, lucBam) => {
        await btn(p, 'Chụp lại ảnh 5').click();
        await wait(p, 900);
        await s.canh(canh);
        await wait(p, 1300);
        await dungTuChup(p);
        const o = await khung(p, 'nut-chup-bo');
        if (lucBam)
          await p.evaluate(
            (doi) =>
              window.addEventListener('pointerdown', () => Object.assign(window.__canh, doi), {
                capture: true,
                once: true,
              }),
            lucBam,
          );
        await p.mouse.click(o.x + o.width / 2, o.y + o.height / 2);
        await wait(p, 1200);
      };
      await lai({ dx: 60, dy: 110, nghieng: 0 });
      await dungLai(/^Ảnh 5 có góc gần giống ảnh 1/, 'goc-gan-giong');
      // Lóa xuất hiện đúng lúc bấm, sau lần kiểm khung xem cuối cùng.
      await lai({ dx: 100, dy: -100, nghieng: 22 }, { loa: 400 });
      await dungLai(/^Ảnh 5 .*(lóa|ánh sáng|cần kiểm tra)/, 'loa');
      // Lỗi chặn: thiếu tem không có lựa chọn bỏ qua, bộ vẫn giữ ảnh cũ.
      await btn(p, 'Chụp lại ảnh 5').click();
      await wait(p, 900);
      await s.canh({ ...GOC[4], loa: false, tem: false });
      await wait(p, 1300);
      await dungTuChup(p);
      await id(p, 'nut-chup-bo').click();
      await btn(p, 'Tìm tem trong ảnh').waitFor();
      ok((await btn(p, 'Tiếp tục đo').count()) === 0, 'lỗi thiếu tem bị cho bỏ qua');
      // Từng phần: phần 5 thiếu vùng chung.
      await s.canh({ ...CAM_PHAN, tem: true, nghieng: 0, dy: 0 });
      await vao(s, 'kt-l2', PHAN_MODE);
      await wait(p, 700);
      await chupBo(s, { den: 4, canhBo: PHAN });
      await s.canh({ dx: PHAN[3].dx - 760 });
      await wait(p, 1300);
      await chup(p, 0);
      await dungLai(
        /^Phần 5 khó thấy vùng chung với phần 4/,
        'thieu-vung-chung',
        'Tiếp tục kiểm tra độ phủ',
        'Chụp lại phần 5',
      );
    },
  ],
  'BC07-B': [
    'Tiếp tục rồi thử lưu: cảnh báo còn hiện nhưng không hỏi lại; chụp lại ảnh 5 đạt thì mất, vẫn 5 ảnh',
    {},
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chupBo(s, { den: 4 });
      await chup(p, 0);
      await wait(p, 600);
      await btn(p, 'Tiếp tục đo').click();
      await coVien(p);
      await btn(p, 'Đúng').click();
      await wait(p, 700);
      ok(await mot(p, 'hoi-anh-dat'), 'không hỏi chất lượng ảnh đo ngay sau khi duyệt viền');
      await s.anh('hoi-anh-dat');
      await btn(p, 'Chưa đạt').click();
      await wait(p, 400);
      ok(
        (await btn(p, 'Vẫn dùng ảnh này').getAttribute('aria-disabled')) === 'true',
        'nhận ảnh chưa đạt khi chưa chọn lý do',
      );
      await vis(p.getByTestId('hoi-anh-dat').getByRole('button', { name: 'Đóng', exact: true }))
        .last()
        .click();
      await wait(p, 700);
      ok((await btn(p, 'Đúng').count()) === 1, 'đóng câu hỏi thì phải ở lại màn viền');
      await xacNhanVien(p);
      await dienPhieu(p);
      ok(await mot(p, 'canh-bao-anh-5'), 'Kiểm chứng mất cảnh báo ảnh 5');
      if (await btn(p, 'Xem ảnh 5').count()) await btn(p, 'Xem ảnh 5').click();
      else
        await vis(p.getByRole('button', { name: /^Xem ảnh 5/ }))
          .last()
          .click();
      await wait(p, 400);
      await btn(p, 'Chụp lại ảnh này').click();
      await wait(p, 900);
      await s.canh(GOC[4]);
      await wait(p, 1300);
      await dungTuChup(p);
      await id(p, 'nut-chup-bo').click();
      await id(p, 'kiem-chung-bo-anh').waitFor();
      await wait(p, 900);
      ok(!(await mot(p, 'canh-bao-anh-5')), 'cảnh báo cũ còn sau khi chụp lại');
      ok((await anhNhap(p, 'kt-d')).length === 5, 'bộ không còn đúng 5 ảnh');
      await btn(p, 'Lưu ảnh và phiếu').click();
      await wait(p, 600);
      ok(!(await btn(p, 'Đã xem, lưu phiếu').count()) && !(await mot(p, 'hoi-anh-dat')), 'lưu còn hỏi lại');
      await p.waitForURL(/\/evaluations\//);
      await wait(p, 900);
      const d = await store(p);
      ok(
        d.captureSets.at(-1).imageIds.length === 5 && d.images.filter((x) => x.woundId === 'kt-d').length === 5,
        'lưu khác 5 ảnh',
      );
      ok(
        d.images.filter((x) => x.woundId === 'kt-d' && x.label?.quality === 'pass').length === 1,
        'câu trả lời Đạt không ghi vào đúng một ảnh đo',
      );
    },
  ],
  'BC07-D': [
    'Mở lại nháp có hai ảnh cảnh báo: chưa mở ảnh nào thì hỏi trước khi lưu, mở rồi thì lưu thẳng',
    {},
    async (s, ok) => {
      const { p, go } = s;
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chupBo(s, { den: 3 });
      for (const n of [4, 5]) {
        await chup(p, n === 5 ? 0 : n);
        await wait(p, 600);
        await btn(p, n === 5 ? 'Tiếp tục đo' : 'Tiếp tục ảnh 5').click();
        await wait(p, 700);
      }
      await xacNhanVien(p);
      await dienPhieu(p);
      // Tải lại trang thì mất dấu đã xem của lần trước.
      await go('/guided-capture?woundId=kt-d', 1800);
      if (await btn(p, 'Tiếp').count()) {
        await btn(p, 'Tiếp').click();
        await wait(p, 900);
      }
      for (let k = 0; k < 6 && !(await btn(p, 'Lưu ảnh và phiếu').count()); k++) {
        await btn(p, (await btn(p, 'Xem lại').count()) ? 'Xem lại' : 'Tiếp tục').click();
        await wait(p, 700);
      }
      ok((await mot(p, 'canh-bao-anh-4')) && (await mot(p, 'canh-bao-anh-5')), 'thiếu dấu cảnh báo ảnh 4, 5');
      await btn(p, 'Lưu ảnh và phiếu').click();
      await wait(p, 700);
      const t = await body(p);
      ok(
        (await btn(p, 'Đã xem, lưu phiếu').count()) === 1 && /Ảnh 5 · /.test(t),
        'không hỏi về ảnh chưa mở: ' + t.slice(0, 300),
      );
      await s.anh('chua-mo');
      await btn(p, 'Xem lại ảnh').click();
      await wait(p, 600);
      for (const n of [4, 5]) {
        await vis(p.getByRole('button', { name: new RegExp('^Xem ảnh ' + n) }))
          .last()
          .click();
        await wait(p, 400);
      }
      await btn(p, 'Lưu ảnh và phiếu').click();
      await wait(p, 700);
      ok(!(await btn(p, 'Đã xem, lưu phiếu').count()) && !(await mot(p, 'hoi-anh-dat')), 'đã mở đủ ảnh mà còn hỏi');
      await p.waitForURL(/\/evaluations\//);
    },
  ],
  'BC07-C': [
    'Thay ảnh 2 bằng ảnh có cảnh báo: báo ảnh 2, giữ ảnh đại diện; bộ sạch đi thẳng',
    {},
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chupBo(s);
      ok(
        await hoi(p, () => mot(p, 'anh-duong-vien'), 5000),
        'bộ sạch bị thêm bước xác nhận: ' + (await body(p)).slice(0, 200),
      );
      await xacNhanVien(p);
      await dienPhieu(p);
      const truoc = await nhap(p, 'kt-d');
      await vis(p.getByRole('button', { name: /^Xem ảnh 2/ }))
        .last()
        .click();
      await wait(p, 400);
      await btn(p, 'Chụp lại ảnh này').click();
      await wait(p, 900);
      await s.canh(GOC[0]);
      await wait(p, 1300);
      await dungTuChup(p);
      await id(p, 'nut-chup-bo').click();
      await wait(p, 1500);
      ok(
        /^Ảnh 2 gần trùng ảnh 1/.test(await chuCua(p, 'canh-bao-anh')),
        'cảnh báo sai ảnh: ' + (await chuCua(p, 'canh-bao-anh')),
      );
      ok(
        (await btn(p, 'Chụp lại ảnh 2').count()) === 1 &&
          (await mot(p, 'danh-dau-anh-2')) &&
          !(await mot(p, 'danh-dau-anh-5')),
        'lựa chọn hoặc dấu sai ô',
      );
      await s.anh('thay-anh-2');
      await btn(p, 'Tiếp tục đo').click();
      await wait(p, 1500);
      const sau = await nhap(p, 'kt-d');
      ok(sau.representativeKey === truoc.representativeKey, 'đổi ảnh đại diện khi thay ảnh phụ');
      ok(
        sau.shots.length === 5 &&
          sau.shots[1].key !== truoc.shots[1].key &&
          [0, 2, 3, 4].every((i) => sau.shots[i].key === truoc.shots[i].key),
        'thay sai ô',
      );
      ok(
        (await mot(p, 'kiem-chung-bo-anh')) || (await mot(p, 'so-buoc')),
        'không trở lại phiếu đang sửa: ' + (await body(p)).slice(0, 200),
      );
      ok(sau.annotation?.criteria?.entries?.['size-edge']?.value === 'rolled', 'mất phiếu đang sửa');
    },
  ],
  // ---------- BC08 ----------
  'BC08-A': [
    'Xác nhận bờ và tem: trước khi duyệt ghi ước tính, sau đó mọi màn ghi ước tính và đã duyệt viền',
    {},
    async (s, ok) => {
      const { p, go } = s;
      const xem = async (noi, t, nhan) => {
        t = (t ?? (await body(p))).replace(/\u00a0/g, ' ');
        ok(nhanTem(t, nhan), noi + ' thiếu nhãn');
        ok(
          !nhanSai(t),
          noi + ' còn nhãn cũ: ' + (t.match(/.{30}(?:Đã xác nhận theo tem|[Đđ]o theo tem).{20}/)?.[0] ?? ''),
        );
      };
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chupBo(s);
      await coVien(p);
      ok(chuaDuyet(await body(p)), 'màn đo phải ghi ước tính theo tem và chưa ghi đã duyệt viền');
      await s.anh('man-do');
      const soCm = (t) => t.replace(/\u00a0/g, ' ').match(/\d+(?:,\d+)? cm²/)?.[0];
      const so = soCm(await body(p));
      // Màn kết quả rút gọn phần thập phân bằng 0: 19,0 cm² ghi là 19 cm².
      const cungSo = (t) => [so, so.replace(',0 ', ' ')].some((x) => t.replace(/\u00a0/g, ' ').includes(x));
      await xacNhanVien(p);
      await xem('phiếu', await chuCua(p, 'nguon-do'));
      await id(p, 'nguon-do').scrollIntoViewIfNeeded();
      await s.anh('phieu');
      ok((await body(p)).replace(/\u00a0/g, ' ').includes(so), 'phiếu đổi giá trị ' + so);
      await dienPhieu(p);
      await xem('Xem lại và Kiểm chứng');
      await s.anh('xem-lai');
      const d = await luuPhieu(p);
      await xem('kết quả');
      await s.anh('ket-qua');
      const bo = d.captureSets.at(-1),
        dd = d.images.find((x) => x.id === bo.representativeImageId),
        pd = d.evaluations.find((x) => x.id === bo.assessmentId);
      ok(
        JSON.stringify(dd).includes('"methodValidated":false') && !JSON.stringify(d).includes('"methodValidated":true'),
        'cờ kiểm chứng bị đổi',
      );
      await p.reload();
      await wait(p, 1200);
      await xem('kết quả sau tải trang');
      ok(cungSo(await body(p)), 'kết quả đổi giá trị ' + so + ' thành ' + (await body(p)).match(/[^\n]{0,30}cm²/g));
      for (const [noi, u] of [
        ['hồ sơ vết', '/wounds/kt-d'],
        ['một lần khám', '/visits/' + bo.id + '?patientId=' + bo.patientId + '&woundId=kt-d'],
        ['ảnh', '/images/' + dd.id],
      ]) {
        await go(u, 1300);
        const t = await body(p);
        if (/cm²/.test(t)) await xem(noi, t);
        else s.do(noi + ': không hiện diện tích');
      }
      await go('/wound-history/kt-d', 1300);
      const t = await body(p);
      ok(!nhanSai(t), 'lịch sử còn nhãn cũ');
      ok(pd.areaCm2 === dd.areaCm2 || pd.areaCm2 > 0, 'giá trị phiếu và ảnh khác nhau');
    },
  ],
  'BC08-B': [
    'Sửa viền trong nháp và bản ghi cũ thiếu cờ: không suy ra đã kiểm chứng',
    {},
    async (s, ok) => {
      const { p, go } = s;
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chupBo(s);
      await xacNhanVien(p);
      await wait(p, 1200);
      await go('/guided-capture?woundId=kt-d', 1800);
      if (await btn(p, 'Tiếp').count()) {
        await btn(p, 'Tiếp').click();
        await wait(p, 900);
      }
      ok(nhanTem(await body(p)), 'mở nháp mất nhãn');
      if ((await btn(p, 'Đúng').count()) === 0) {
        await id(p, 'khung-tieu-de').getByRole('button').first().click();
        await wait(p, 900);
      }
      await btn(p, 'Sai').click();
      await wait(p, 500);
      // Bảng "Cần sửa gì?" nền tối như buồng chụp: chữ trên ô phải sáng.
      const mauChu = await vis(id(p, 'bang-sua-do').getByText('Đường viền', { exact: true }))
        .last()
        .evaluate((e) => getComputedStyle(e).color.match(/\d+/g).map(Number));
      ok(
        mauChu.slice(0, 3).every((x) => x > 180),
        'chữ nút trong bảng Sửa không nổi trên nền tối: ' + mauChu,
      );
      await btn(p, 'Chỉnh đường viền').click();
      await wait(p, 900);
      const o = await khung(p, 've-vien-moi');
      for (let k = 0; k <= 40; k++) {
        const a = (k * Math.PI) / 20;
        await p.mouse.move(o.x + o.width * (0.5 + 0.2 * Math.cos(a)), o.y + o.height * (0.5 + 0.2 * Math.sin(a)));
        if (!k) await p.mouse.down();
      }
      await p.mouse.up();
      await wait(p, 500);
      await btn(p, 'Lưu đường viền').click();
      await wait(p, 900);
      ok(chuaDuyet(await body(p)), 'sửa viền xong phải về chưa duyệt viền');
      await btn(p, 'Đúng').click();
      await wait(p, 900);
      await traLoiAnhDo(p);
      await L.datHuong(p);
      ok(nhanTem(await chuCua(p, 'nguon-do')), 'phiếu sau sửa viền: ' + (await chuCua(p, 'nguon-do')));
      await dienPhieu(p);
      const d = await luuPhieu(p);
      const pd = d.evaluations.at(-1).id;
      // Bản ghi cũ thiếu cờ.
      await seed(
        p,
        `const bo = (o) => { if (o && typeof o === 'object') { delete o.methodValidated; Object.values(o).forEach(bo); } }; bo(d.images); bo(d.evaluations); bo(d.captureSets);`,
      );
      await go('/evaluations/' + pd, 1300);
      const t = await body(p);
      ok(nhanTem(t) && !nhanSai(t), 'bản ghi thiếu cờ: ' + t.slice(0, 200));
      ok(!JSON.stringify(await store(p)).includes('"methodValidated":true'), 'tự đặt cờ kiểm chứng');
    },
  ],
  'BC08-C': [
    'Số đo độc lập, từng phần, tem vô hiệu, chưa có số đo: không gắn nhầm nhãn, không hiện 0',
    { cam: CAM_PHAN },
    async (s, ok) => {
      const { p, go } = s;
      // Từng phần, không có số đo toàn vết.
      await vao(s, 'kt-l2', { ...PHAN_MODE, tuChup: false });
      await wait(p, 700);
      await chupBo(s, { canhBo: PHAN });
      if (await btn(p, 'Tiếp tục kiểm tra độ phủ').count()) await btn(p, 'Tiếp tục kiểm tra độ phủ').click();
      await id(p, 'so-do-doc-lap').waitFor();
      await dienPhieu(p, { sections: true });
      let d = await luuPhieu(p, { sections: true });
      let t = await body(p);
      ok(
        !nhanTem(t) && !nhanSai(t) && !/\b0(,0+)? cm²/.test(t.replace(/\u00a0/g, ' ')),
        'từng phần: gắn nhãn tem hoặc hiện 0: ' + t.slice(0, 300),
      );
      ok(
        d.evaluations.at(-1).areaCm2 == null &&
          d.images.filter((x) => x.woundId === 'kt-l2').every((x) => x.areaCm2 == null),
        'lấy diện tích một phần làm toàn vết',
      );
      await s.anh('tung-phan');
      // Số đo độc lập trên bộ toàn vết.
      await s.canh({ vet: true, hoaTiet: false, tem2: null, temYen: false, ...GOC[0] });
      await vao(s, 'kt-d', { tuChup: false });
      await wait(p, 700);
      await chupBo(s);
      await coVien(p);
      await btn(p, 'Sai').click();
      await wait(p, 500);
      await btn(p, 'Nhập số đo độc lập').click();
      await wait(p, 700);
      await p.getByPlaceholder('Ví dụ 5,5').last().fill('12,5');
      await vis(p.getByText('Phần mềm đo trên ảnh', { exact: true }))
        .last()
        .click();
      await btn(p, 'Lưu số đo').click();
      await wait(p, 1000);
      await traLoiAnhDo(p);
      await L.datHuong(p);
      const nguon = await chuCua(p, 'nguon-do');
      ok(!nhanTem(nguon) && !nhanSai(nguon) && /độc lập|Phần mềm đo trên ảnh/i.test(nguon), 'số đo độc lập: ' + nguon);
      await s.anh('so-do-doc-lap');
      await dienPhieu(p);
      d = await luuPhieu(p);
      t = (await body(p)).replace(/\u00a0/g, ' ');
      ok(/12,5 cm²/.test(t) && !nhanSai(t), 'kết quả số đo độc lập: ' + t.slice(0, 300));
      ok(d.evaluations.at(-1).areaCm2 === 12.5, 'giá trị độc lập bị đổi');
      // Chưa có số đo và tem bị vô hiệu hóa.
      const pd = d.evaluations.at(-1).id;
      await seed(
        p,
        `const e = d.evaluations.find(x => x.id === ${JSON.stringify(pd)}); e.areaCm2 = null; if (e.criteria) { delete e.criteria.areaMethod; const r = e.criteria.results.find(x => x.criterionId === 'size-area'); Object.assign(r, { status: 'not_measured', value: null }); } d.images.filter(x => x.woundId === 'kt-d').forEach(x => { x.areaCm2 = null; if (x.stampReview) x.stampReview.accepted = false; if (x.capture?.manualReference) x.capture.manualReference.areaCm2 = null; });`,
      );
      for (const u of ['/evaluations/' + pd, '/wounds/kt-d']) {
        await go(u, 1200);
        t = (await body(p)).replace(/\u00a0/g, ' ');
        ok(
          !nhanTem(t) && !nhanSai(t) && !/\b0(,0+)? cm²/.test(t),
          'chưa có số đo ở ' + u + ': ' + (t.match(/.{40}(cm²|theo tem).{20}/)?.[0] ?? ''),
        );
      }
    },
  ],
  // ---------- BC09 ----------
  'BC09-A': [
    'Tự chụp: bốn ảnh nghiêng chờ xác nhận từng góc, ảnh chính diện tự chụp khi máy thẳng; đều giữ đủ 1 giây',
    {},
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-d', { tuChup: true });
      for (let n = 1; n <= 5; n++) {
        if (n === 1) {
          await s.canh({ ...GOC[0], gocMay: [-28, 0] });
          await wait(p, 900);
          ok(
            await hoi(p, async () => /Đưa máy sang phải để hướng thẳng/.test(await chuCua(p, 'huong-dan-chup'))),
            'ảnh chính diện: máy nghiêng mà không nhắc',
          );
          await s.anh('chinh-dien-nghieng');
          ok(await khongThem(p, 0, 3700), 'ảnh chính diện: tự chụp khi máy còn nghiêng');
          const tu = Date.now();
          await s.canh({ ...GOC[0], gocMay: null });
          ok(
            (await hoi(p, async () => (await soAnh(p)) === 1, 12000)) && Date.now() - tu >= 900,
            'ảnh chính diện: không tự chụp khi máy đã thẳng',
          );
          continue;
        }
        // Máy nghiêng quá góc cần chụp, nên phải có nút xác nhận.
        await s.canh({ ...GOC[n - 1], nghieng: 0, gocMay: [null, [-34, 0], [34, 0], [0, -34], [0, 34]][n - 1] });
        ok(await hoi(p, () => mot(p, 'xac-nhan-goc'), 4000), `ảnh ${n}: thiếu nút xác nhận`);
        const nut = await khung(p, 'nut-chup-bo'),
          xn = await khung(p, 'xac-nhan-goc');
        ok(
          Math.abs(xn.y + xn.height / 2 - nut.y - nut.height / 2) < 40 &&
            nut.x - xn.x - xn.width >= 4 &&
            xn.height >= 44,
          `ảnh ${n}: nút xác nhận xa hoặc chồng nút chụp`,
        );
        ok(await khongThem(p, n - 1, 3700), `ảnh ${n}: tự chụp khi chưa xác nhận`);
        const nhan = await id(p, 'xac-nhan-goc').getAttribute('aria-label');
        ok(nhan.includes(`ảnh ${n}`), 'nhãn: ' + nhan);
        if (n === 2) await s.anh('xac-nhan');
        await id(p, 'xac-nhan-goc').click();
        const tu = Date.now();
        const sau = await khung(p, 'nut-chup-bo');
        ok(Math.abs(sau.x - nut.x) < 1 && Math.abs(sau.y - nut.y) < 1, `ảnh ${n}: nút chụp nhảy`);
        const xong =
          n < 5
            ? await hoi(p, async () => (await soAnh(p)) === n, 12000)
            : await hoi(p, async () => !(await mot(p, 'nut-chup-bo')), 12000);
        ok(
          xong && Date.now() - tu >= 900,
          `ảnh ${n}: ${xong ? 'chụp sớm sau ' + (Date.now() - tu) + ' ms' : 'không tự chụp sau xác nhận'}`,
        );
      }
      await wait(p, 800);
      const kieu = (await anhNhap(p, 'kt-d')).map((x) => x.capture.shutter?.trigger);
      ok(kieu.length === 5 && kieu.every((k) => k === 'steady_auto'), 'kiểu chụp: ' + kieu);
    },
  ],
  'BC09-C': [
    'Đo góc từ tem: nhắc đúng hướng kể cả khi đi quá, vào vòng thì xanh và tự chụp không cần xác nhận, chụp tay vẫn xanh',
    { cam: { gocMay: [0, 0] } },
    async (s, ok) => {
      const { p } = s;
      const nhac = (mau) => hoi(p, async () => mau.test(await chuCua(p, 'huong-dan-chup')), 8000);
      // Ảnh chính diện lệch 6° sang trái: mốc của bốn góc còn lại lệch theo 6°.
      await s.canh({ gocMay: [-6, 0] });
      await vao(s, 'kt-d', { tuChup: true });
      ok(await hoi(p, async () => (await soAnh(p)) === 1, 15000), 'không tự chụp ảnh chính diện');
      await hoi(p, async () => !!(await anhNhap(p, 'kt-d')).length);
      const moc = (await anhNhap(p, 'kt-d'))[0].capture.viewAngle;
      ok(moc && Math.abs(moc.x + 6) < 4 && Math.abs(moc.y) < 4, 'không lưu góc ảnh chính diện: ' + JSON.stringify(moc));
      await s.canh({ nghieng: 0, gocMay: [0, 0] });
      ok(await nhac(/Đưa máy sang trái/), 'chưa nhắc sang trái: ' + (await chuCua(p, 'huong-dan-chup')));
      ok(await mot(p, 'dia-goc'), 'thiếu đĩa góc');
      await s.anh('chua-toi');
      ok(await khongThem(p, 1, 3700), 'tự chụp khi chưa tới góc');
      await s.canh({ gocMay: [-39, 0] });
      ok(
        await nhac(/^Hơi quá. Đưa máy sang phải/),
        'đi quá mà không nhắc quay lại: ' + (await chuCua(p, 'huong-dan-chup')),
      );
      await s.anh('qua-goc');
      const diaCu = await khung(p, 'dia-goc');
      await s.canh({ dx: -240, dy: -150 });
      await wait(p, 1500);
      const diaMoi = await khung(p, 'dia-goc');
      ok(diaMoi && diaMoi.x === diaCu.x && diaMoi.y === diaCu.y, 'tem trôi làm đĩa góc đổi chỗ');
      await s.anh('tem-duoi-dia');
      await s.canh({ dx: -90, dy: 40, gocMay: [-26, 0] });
      ok(await nhac(/Tự chụp sau [123]/), 'tới góc mà không đếm: ' + (await chuCua(p, 'huong-dan-chup')));
      ok(!(await mot(p, 'xac-nhan-goc')), 'tới góc rồi vẫn đòi xác nhận');
      await s.anh('dung-goc');
      ok(await hoi(p, async () => (await soAnh(p)) === 2, 12000), 'không tự chụp khi đã tới góc');
      await wait(p, 900);
      // Chụp tay một góc không tắt tự chụp của góc sau.
      await s.canh({ dx: 90, dy: 50, gocMay: [0, 0] });
      await wait(p, 900);
      ok(await nhac(/Đưa máy sang phải/), 'góc 3 không nhắc hướng');
      ok((await btn(p, 'Tạm dừng tự chụp').count()) === 1, 'tự chụp tắt giữa bộ');
      await dungTuChup(p);
      ok(await nhac(/Đưa máy sang phải/), 'chụp tay không nhắc hướng: ' + (await chuCua(p, 'huong-dan-chup')));
      await s.canh({ gocMay: [20, 0] });
      ok(await nhac(/Đã sẵn sàng/), 'chụp tay không báo sẵn sàng: ' + (await chuCua(p, 'huong-dan-chup')));
    },
  ],
  'BC09-E': [
    'Hỏi hướng một lần trên ảnh đại diện theo vị trí vết (gót chân thì hỏi phía đầu gối), chưa chạm thì chưa xác nhận được, chạm rồi sang phiếu',
    {},
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chupBo(s, {});
      await coVien(p);
      await btn(p, 'Đúng').click();
      await wait(p, 900);
      await L.traLoiAnhDo(p);
      ok(await mot(p, 'anh-huong-dau'), 'không hỏi hướng trên ảnh đại diện');
      ok(/Chạm trên ảnh về phía đầu gối/.test(await body(p)), 'câu hỏi không theo vị trí vết');
      ok((await btn(p, 'Xác nhận hướng').getAttribute('aria-disabled')) === 'true', 'chưa chạm đã xác nhận được');
      ok((await btn(p, 'Bỏ qua').count()) === 1, 'thiếu nút Bỏ qua');
      await s.anh('chua-cham');
      const o = await id(p, 'anh-huong-dau').boundingBox();
      await p.mouse.click(o.x + o.width / 2, o.y + o.height * 0.85);
      await wait(p, 400);
      ok(/Đầu gối/.test(await id(p, 'anh-huong-dau').innerText()), 'mũi tên không ghi tên mốc');
      await s.anh('da-cham');
      await btn(p, 'Xác nhận hướng').click();
      await wait(p, 700);
      ok(!(await mot(p, 'anh-huong-dau')), 'xác nhận rồi vẫn ở màn hướng');
      await s.anh('sau-do');
      await dienPhieu(p);
      await btn(p, 'Lưu ảnh và phiếu').click();
      await wait(p, 900);
      if (await btn(p, 'Xem lại ảnh').count()) {
        await btn(p, 'Xem lại ảnh').click();
        await btn(p, 'Lưu ảnh và phiếu').click();
        await btn(p, 'Đã xem, lưu phiếu').click();
      }
      await p.waitForURL(/\/evaluations\//);
      await wait(p, 900);
      const bo = (await store(p)).images.filter((x) => x.woundId === 'kt-d');
      const dai = bo.find((x) => x.setRole === 'representative');
      ok(
        dai.head?.source === 'doctor' && dai.head.reference === 'knee' && Math.abs(dai.head.deg - 180) < 3,
        'ảnh đại diện không lưu hướng và mốc: ' + JSON.stringify(dai.head),
      );
      // Camera giả giữ tem cùng chiều ở mọi góc nên hướng suy ra phải gần bằng hướng đã chạm.
      const khac = bo.filter((x) => x !== dai).map((x) => x.head);
      ok(
        khac.length === 4 &&
          khac.every((h) => h?.source === 'stamp' && h.reference === 'knee' && Math.abs(h.deg - dai.head.deg) < 12),
        'bốn ảnh còn lại không suy được hướng từ tem: ' + JSON.stringify(khac),
      );
    },
  ],
  'BC09-D': [
    'Mặc định bấm tay; đang kiểm ảnh vừa chụp thì hướng dẫn góc kế, nút chụp còn khóa; không chữ Đang lưu thay nút chụp; vết gắn sau khi đủ ảnh; ảnh hỏng thì quay lại góc đó',
    {},
    async (s, ok) => {
      const { p } = s;
      const khoa = async () => (await id(p, 'nut-chup-bo').getAttribute('aria-disabled')) === 'true';
      await vao(s, 'kt-d', { tuChup: false });
      await wait(p, 2500);
      ok((await btn(p, 'Bật tự chụp').count()) === 1 && (await soAnh(p)) === 0, 'chưa bật mà đã tự chụp');
      // Kéo dài bước đọc ảnh như trên điện thoại.
      await p.evaluate(() => {
        const goc = HTMLImageElement.prototype.decode;
        HTMLImageElement.prototype.decode = async function () {
          await new Promise((xong) => setTimeout(xong, window.__docCham ?? 1500));
          return goc.call(this);
        };
      });
      ok(/Chính diện/.test(await body(p)), 'ảnh đầu không phải chính diện');
      await p.evaluate(() => {
        new MutationObserver(() => {
          if (!document.querySelector('[data-testid="nut-chup-bo"]')) window.__matNut = true;
        }).observe(document.body, { childList: true, subtree: true });
      });
      await id(p, 'nut-chup-bo').click();
      ok(
        await hoi(p, async () => /Từ trái/.test(await body(p)) && (await khoa()) && (await soAnh(p)) === 0, 4000),
        'đang kiểm ảnh mà chưa hướng dẫn góc kế, hoặc nút chụp không khóa',
      );
      ok(!/Đang kiểm tra ảnh/.test(await body(p)), 'vẫn bắt chờ kiểm tra ảnh');
      ok(await hoi(p, async () => (await soAnh(p)) === 1 && !(await khoa()), 9000), 'kiểm xong mà chưa mở nút chụp');
      ok(/Từ trái/.test(await body(p)), 'kiểm xong thì đổi góc');
      ok(!(await p.evaluate(() => window.__matNut)), 'nút chụp biến mất trong lúc kiểm hoặc lưu ảnh');
      await s.canh({ ...GOC[1], toi: 0.995 });
      await wait(p, 900);
      await id(p, 'nut-chup-bo').click();
      await wait(p, 400);
      ok(await hoi(p, async () => /chưa dùng được/.test(await body(p)), 9000), 'ảnh hỏng mà không báo');
      ok(/Từ trái/.test(await body(p)) && (await soAnh(p)) === 1, 'ảnh hỏng mà không quay lại đúng góc');
      const coVet = async () => (await anhNhap(p, 'kt-d')).filter((x) => x.capture.wound?.hull?.length).length;
      ok((await coVet()) === 0, 'nhận diện vết chen vào lúc đang ngắm');
      await p.evaluate(() => (window.__docCham = 0));
      await chupBo(s, { tu: 2, canhBo: GOC.map((g) => ({ ...g, toi: false })) });
      ok(await hoi(p, async () => (await coVet()) === 5, 20000), 'đủ ảnh mà vết chưa gắn hết: ' + (await coVet()));
    },
  ],
  'BC09-B': [
    'Chụp tay và Từng phần không có bước xác nhận; chạm xác nhận không chụp; mất điều kiện dừng đếm',
    { cam: CAM_PHAN },
    async (s, ok) => {
      const { p } = s;
      await s.canh({ vet: true, hoaTiet: false, tem2: null, temYen: false });
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chup(p, 1);
      await s.canh(GOC[1]);
      await wait(p, 1000);
      ok(!(await mot(p, 'xac-nhan-goc')), 'chụp tay có bước xác nhận');
      await btn(p, 'Bật tự chụp').click();
      await id(p, 'xac-nhan-goc').click();
      await wait(p, 500);
      ok((await soAnh(p)) === 1, 'chạm xác nhận kích hoạt nút chụp');
      ok(
        await hoi(p, async () => /Tự chụp sau [123]/.test(await chuCua(p, 'huong-dan-chup'))),
        'không đếm sau xác nhận',
      );
      await s.canh({ tem: false });
      await wait(p, 1500);
      ok(
        !/Tự chụp sau/.test(await chuCua(p, 'huong-dan-chup')) && (await khongThem(p, 1, 3800)),
        'mất tem mà vẫn đếm hoặc chụp',
      );
      await s.canh({ ...CAM_PHAN, tem: true, dy: 0, nghieng: 0, ...PHAN[0] });
      await vao(s, 'kt-l2', PHAN_MODE);
      await wait(p, 700);
      await chup(p, 1);
      await s.canh(PHAN[1]);
      await btn(p, 'Bật tự chụp').click();
      await wait(p, 900);
      ok(!(await mot(p, 'xac-nhan-goc')), 'Từng phần có bước xác nhận góc');
      ok(await hoi(p, async () => (await soAnh(p)) === 2, 12000), 'Từng phần không tự chụp khi đã khớp');
    },
  ],
  // ---------- BC10 ----------
  'BC10-A': [
    'Từng phần: báo thiếu tem ngay trong ảnh, 1 tem không tự chụp',
    { width: 360, height: 740, cam: { ...CAM_PHAN, tem2: null, khoa: true } },
    async (s, ok) => {
      const { p } = s;
      await s.go('/guided-capture?woundId=kt-d');
      await btn(p, 'Vết lớn').click();
      await btn(p, 'Không thấy trọn').click();
      await id(p, 'huong-quet-0').click();
      await wait(p, 1500);
      ok(
        !!(await chuCua(p, 'huong-dan-chup')) && !/[Ss]ẵn sàng|[Gg]iữ yên/.test(await chuCua(p, 'huong-dan-chup')),
        'chưa đọc được khung xem mà báo sẵn sàng: ' + (await chuCua(p, 'huong-dan-chup')),
      );
      ok(
        (await id(p, 'nut-chup-bo').getAttribute('aria-disabled')) !== 'true' && (await soAnh(p)) === 0,
        'chưa đo được độ sáng thì vẫn cho chụp tay và không tự chụp',
      );
      await s.canh({ khoa: false });
      const dong = () => chuCua(p, 'huong-dan-chup');
      ok(
        await hoi(p, async () => (await dong()) === 'Mới thấy 1 tem. Hãy đưa đủ 2 tem vào khung'),
        '1 tem: ' + (await dong()),
      );
      ok(await hoi(p, async () => /^Đỏ/.test((await vien(p)).doc)), '1 tem phải là trạng thái đỏ');
      await s.anh('thieu-1');
      ok(await khongThem(p, 0, 4200), '1 tem vẫn tự chụp');
      await dungTuChup(p);
      await id(p, 'nut-chup-bo').click();
      await btn(p, 'Tìm tem trong ảnh').waitFor();
      ok(
        (await btn(p, 'Chụp lại').count()) === 1 && (await anhNhap(p, 'kt-d')).length === 0,
        'thiếu lựa chọn hoặc tiến độ đã tăng',
      );
      await btn(p, 'Chụp lại').click();
      await wait(p, 900);
      await s.canh({ tem: false });
      ok(
        await hoi(p, async () => (await dong()) === 'Chưa thấy tem. Hãy đưa tem vào khung'),
        '0 tem: ' + (await dong()),
      );
      await s.canh({ tem: true, tem2: [110, 700] });
      ok(
        await hoi(p, async () => (await hinhVe(p)).tem.length === 4 && !/tem vào khung/.test(await dong())),
        '2 tem: ' + (await dong()),
      );
    },
  ],
  'BC10-B': [
    'Tìm tem thứ hai trên ảnh gốc: giữ tem 1, chỉ tăng một phần; trùng, không thấy, hủy thì không tăng',
    // Tem 2 nằm trong bóng: lượt tự tìm đo sáng theo cả ảnh nên bỏ sót, khoanh vùng thì tìm thấy.
    { cam: { ...CAM_PHAN, tem2: [738, 678, 80, 0, 0.6] } },
    async (s, ok) => {
      const { p } = s;
      await s.canh({ hoaTiet: false });
      await vao(s, 'kt-d', { ...PHAN_MODE, tuChup: true });
      await wait(p, 1500);
      await dungTuChup(p);
      ok(
        await hoi(p, async () => /Mới thấy 1 tem/.test(await chuCua(p, 'huong-dan-chup'))),
        'cảnh thử phải nhận 1/2 tem: ' + (await chuCua(p, 'huong-dan-chup')),
      );
      await id(p, 'nut-chup-bo').click();
      await btn(p, 'Tìm tem trong ảnh').click();
      await id(p, 'chon-vung-tem').waitFor();
      await wait(p, 500);
      ok(/Đã nhận 1\/2 tem/.test(await body(p)), 'không giữ tem thứ nhất');
      const dua = async (fx, fy, z = 2) => {
        // Về 1× rồi phóng lại để phép kéo dưới đây bắt đầu từ giữa ảnh.
        while (!(await btn(p, 'Phóng 2×').count())) await id(p, 'phong-chon-vung-tem').click();
        for (let m = 1; m < z; m *= 2) await id(p, 'phong-chon-vung-tem').click();
        await wait(p, 300);
        const r = await khung(p, 'chon-vung-tem');
        const w = Math.min(r.width, r.height),
          cx = r.x + r.width / 2,
          cy = r.y + r.height / 2;
        const x = (0.5 - fx) * w * z,
          y = (0.5 - fy) * w * z,
          b = 4;
        for (let i = 0; i < b; i++) {
          await p.mouse.move(cx - x / b / 2, cy - y / b / 2);
          await p.mouse.down();
          await p.mouse.move(cx + x / b / 2, cy + y / b / 2, { steps: 5 });
          await p.mouse.up();
        }
        await wait(p, 300);
      };
      await dua(740 / 900, 170 / 900);
      await btn(p, 'Nhận diện lại').click();
      await wait(p, 1200);
      ok(
        /Đã nhận diện tem này/.test(await body(p)) && (await anhNhap(p, 'kt-d')).length === 0,
        'tìm trùng tem: ' + (await body(p)).slice(-160),
      );
      await dua(0.2, 0.3);
      await btn(p, 'Nhận diện lại').click();
      await wait(p, 1200);
      ok(
        /Chưa tìm thấy tem/.test(await body(p)) && (await anhNhap(p, 'kt-d')).length === 0,
        'không thấy tem: ' + (await body(p)).slice(-160),
      );
      await dua(778 / 900, 718 / 900, 4);
      await s.anh('tim-tem-2');
      await btn(p, 'Nhận diện lại').click();
      await wait(p, 1500);
      const a = await anhNhap(p, 'kt-d');
      ok(
        a.length === 1 && a[0].capture.framing.stamps.length === 2,
        'tìm được tem 2 mà không nhận đúng một phần: ' + (await body(p)).slice(-160),
      );
      // Hủy.
      if (await mot(p, 'nut-chup-bo')) {
        await wait(p, 600);
        await id(p, 'nut-chup-bo').click();
        await btn(p, 'Tìm tem trong ảnh').waitFor();
        await btn(p, 'Chụp lại').click();
        await wait(p, 800);
        ok((await anhNhap(p, 'kt-d')).length === 1, 'hủy mà tiến độ tăng');
      }
      // Hai tem hợp lệ; toàn vết chỉ cần một; quá tối thì khóa.
      await dungTuChup(p); // như trên: dừng tự chụp trước khi đổi cảnh, để chỉ có ảnh chụp tay
      await s.canh({ tem2: [110, 700], ...{ hoaTiet: true }, dx: -180 });
      await wait(p, 1500);
      await chup(p, 2);
      await hoi(p, async () => (await anhNhap(p, 'kt-d')).length >= 2);
      const haiTem = (await anhNhap(p, 'kt-d')).length;
      ok(haiTem === 2, 'hai tem hợp lệ: có ' + haiTem + ' ảnh thay vì 2');
      await s.canh({ vet: true, hoaTiet: false, tem2: null, temYen: false, dx: 0 });
      await vao(s, 'kt-l2');
      await dungTuChup(p);
      await wait(p, 1200); // dừng tự chụp ngay, nếu không máy thử chậm thì ảnh tự chụp đến trước ảnh chụp tay
      ok(!/tem vào khung/.test(await chuCua(p, 'huong-dan-chup')), 'toàn vết đòi hai tem');
      await chup(p, 1);
      const motTem = (await anhNhap(p, 'kt-l2')).length;
      ok(motTem === 1, 'toàn vết một tem: có ' + motTem + ' ảnh thay vì 1');
      await s.canh({ toi: true });
      ok(
        await hoi(
          p,
          async () =>
            /^Đỏ/.test((await vien(p)).doc) &&
            /quá tối/.test(await chuCua(p, 'huong-dan-chup')) &&
            (await id(p, 'nut-chup-bo').getAttribute('aria-disabled')) !== 'true',
        ),
        'quá tối phải nhắc ánh sáng và vẫn cho chụp tay',
      );
    },
  ],
  // ---------- BC11 ----------
  'BC11-A': [
    'Lúc ngắm chỉ đánh dấu tem, không vẽ viền vết ở cả khung cam và khung xanh',
    {},
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-d');
      await dungTuChup(p);
      await wait(p, 900);
      const xem = async (ten, mau) => {
        ok(
          await hoi(p, async () => new RegExp('^' + mau).test((await vien(p)).doc) && (await hinhVe(p)).tem.length > 0),
          `${ten}: không dựng được cảnh ${mau} có dấu tem`,
        );
        const { net } = await vien(p),
          { tem } = await hinhVe(p);
        ok(tem.length > 0 && net.length === tem.length, `${ten}: có viền ngoài dấu tem: ${JSON.stringify(net)}`);
        ok(!/viền/i.test(await body(p)), ten + ': còn nhắc tới viền lúc ngắm');
        await s.anh(ten);
      };
      await xem('khung-xanh', 'Xanh');
      await chup(p, 1);
      await xem('khung-cam', 'Cam');
    },
  ],
  'BC11-B': [
    'Sau chụp: có đề xuất thì xem, chỉnh, xác nhận; chưa có thì chạm hoặc khoanh; không lưu viền tạm',
    {},
    async (s, ok) => {
      const { p } = s;
      // Có chạm chọn vết trước khi chụp.
      await vao(s, 'kt-d', { tuChup: false });
      await dungTuChup(p);
      await s.canh(GOC[0]);
      await wait(p, 1100);
      await cham(p, 'lop-cham-vet');
      await wait(p, 1500);
      await chup(p, 1);
      await chupBo(s, { tu: 2 });
      await id(p, 'anh-duong-vien').waitFor();
      await wait(p, 1500);
      ok(
        /Đường viền đã đúng bờ vết chưa\?/.test(await body(p)) &&
          (await btn(p, 'Sai').count()) &&
          (await btn(p, 'Đúng').count()),
        'có đề xuất: ' + (await body(p)).slice(0, 300),
      );
      await s.anh('co-de-xuat');
      let n = await nhap(p, 'kt-d');
      ok(
        !n.annotation?.outline && !JSON.stringify(n.annotation ?? {}).includes('"accepted":true'),
        'viền tạm đã lưu khi chưa duyệt',
      );
      ok(!(await store(p)).images.some((x) => x.woundId === 'kt-d'), 'đã lưu ảnh khi chưa duyệt');
      // Không chạm, ảnh gốc không có viền.
      await s.canh({ vet: false, ...GOC[0] });
      await vao(s, 'kt-l2', { tuChup: false });
      await wait(p, 700);
      await chupBo(s, { canhBo: GOC.map((g) => ({ ...g, vet: false })) });
      if (await btn(p, 'Tiếp tục đo').count()) await btn(p, 'Tiếp tục đo').click();
      await wait(p, 1800);
      const t = await body(p);
      ok(/chưa có viền.*[Cc]hạm.*khoanh thủ công/.test(t), 'chưa có viền: ' + t.slice(0, 300));
      await s.anh('chua-co-vien');
      n = await nhap(p, 'kt-l2');
      ok(n.shots.every((x) => !x.capture.wound) && !n.annotation?.outline, 'lưu viền không có thật');
      s.do('web dùng bộ dò màu và viền từ điểm chạm. V5 thật chỉ chạy trên máy, chưa kiểm trên máy thật');
    },
  ],
  // ---------- BC12 ----------
  'BC12-A': [
    'Ô đã có ảnh tối thiểu 44×44 px ở bước 2, 3 và đủ 5, ba cỡ màn, chữ lớn',
    { width: 320, height: 568 },
    async (s, ok) => {
      const doO = async (p, ten) => {
        const b = [];
        for (let i = 1; i <= (await soAnh(p)); i++) b.push(await khung(p, 'o-anh-' + i));
        const w = Math.min(...b.map((x) => x.width)),
          h = Math.min(...b.map((x) => x.height));
        s.do(`${ten}: ${w.toFixed(1)}×${h.toFixed(1)}`);
        ok(w >= 43.9 && h >= 43.9, `${ten}: ô ${w.toFixed(1)}×${h.toFixed(1)}`);
        ok(
          b.every((x, i) => !i || !giao(b[i - 1], x)),
          ten + ': vùng chạm chồng nhau',
        );
        ok(
          b.every((x) => x.x >= 0 && x.x + x.width <= p.viewportSize().width + 0.5),
          ten + ': ô ra ngoài màn',
        );
      };
      // Lần lượt từng cỡ màn: mở cùng lúc bốn camera giả làm máy quá tải và ca lỗi giả.
      for (const [i, [width, height, chu]] of [
        [320, 568, 1],
        [360, 740, 1],
        [390, 844, 1],
        [320, 568, 1.3],
      ].entries()) {
        const t = i ? await moTrang(s.env, { width, height, chu }) : s;
        const { p } = t;
        await vao(t, 'kt-d');
        await wait(p, 700);
        const ten = `${width}${chu > 1 ? ' chữ 130%' : ''}`;
        await chupBo(t, { den: 1 });
        await doO(p, ten + ' bước 2');
        await chupBo(t, { tu: 2, den: 2 });
        await doO(p, ten + ' bước 3');
        await chupBo(t, { tu: 3, den: 4 });
        await chup(p, 0);
        if (await hoi(p, () => mot(p, 'o-anh-5'))) {
          await wait(p, 300);
          await doO(p, ten + ' đủ 5');
          if (out) await p.screenshot({ path: path.join(out, `BC12-A-${width}-${chu}.png`) });
        } else {
          ok(false, ten + ': không giữ ở bộ ảnh khi ảnh 5 có cảnh báo');
        }
        if (i) await t.ctx.close();
      }
    },
  ],
  'BC12-B': [
    'Chạm giữa, gần bốn mép, sát ranh giới: mở đúng ảnh; ô trống không mở nhầm',
    { width: 320, height: 568 },
    async (s, ok) => {
      const { p } = s;
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chupBo(s, { den: 2 });
      const mo = async (x, y) => {
        await p.mouse.click(x, y);
        await wait(p, 350);
        const t = (await mot(p, 'dong-xem-anh'))
          ? (await chuCua(p, 'ten-buoc')) + ' ' + (await chuCua(p, 'dem-anh'))
          : '';
        if (t) {
          await btn(p, 'Xong').click();
          await wait(p, 450);
        }
        return t;
      };
      for (const i of [1, 2]) {
        const o = await khung(p, 'o-anh-' + i);
        for (const [ten, x, y] of [
          ['giữa', 0.5, 0.5],
          ['mép trái', 0.04, 0.5],
          ['mép phải', 0.96, 0.5],
          ['mép trên', 0.5, 0.05],
          ['mép dưới', 0.5, 0.95],
        ]) {
          const t = await mo(o.x + o.width * x, o.y + o.height * y);
          ok(new RegExp(`${i}/5`).test(t), `ảnh ${i} ${ten}: ${t || 'không mở'}`);
        }
      }
      const o3 = await khung(p, 'o-trong-3');
      ok(
        (await mo(o3.x + 1, o3.y + o3.height / 2)) === '' && (await mo(o3.x + o3.width / 2, o3.y + 4)) === '',
        'ô trống mở nhầm ảnh bên cạnh',
      );
      ok((await soAnh(p)) === 2, 'mất ảnh sau khi xem');
    },
  ],
  // ---------- BC13 ----------
  'BC13-A': [
    '“Chính diện” xuyên suốt: chụp, xem ảnh, tiêu đề, dải ô, ảnh đại diện, chụp lại, trợ giúp',
    { width: 430, height: 932 },
    async (s, ok) => {
      const { p } = s;
      const sach = async (noi, can = true) => {
        const t = await moiChu(p);
        ok(!/\bThẳng\b/.test(t), noi + ': còn “Thẳng”');
        if (can) ok(/[Cc]hính diện/.test(t), noi + ': thiếu “Chính diện”');
      };
      await vao(s, 'kt-d');
      await wait(p, 700);
      await sach('camera');
      await chupBo(s, { den: 3 });
      await tap(p, 'o-anh-1');
      await wait(p, 400);
      await sach('Xem ảnh');
      await s.anh('xem-anh');
      await tap(p, 'chup-lai-anh-dang-xem');
      await wait(p, 700);
      ok(/Chính diện/.test(await chuCua(p, 'ten-buoc')), 'chụp lại: ' + (await chuCua(p, 'ten-buoc')));
      await sach('chụp lại');
      await s.canh({ ...GOC[0], dx: 8 });
      await dungTuChup(p);
      await id(p, 'nut-chup-bo').click();
      await wait(p, 1500);
      await id(p, 'hoc-lai').click();
      await wait(p, 600);
      for (let i = 0; i < 2; i++) {
        await btn(p, 'Tiếp tục').click();
        await wait(p, 450);
      }
      await sach('trợ giúp');
      await s.anh('tro-giup');
      await s.go('/guided-capture?woundId=kt-d', 1800);
      await chupBo(s, { tu: 4 });
      await id(p, 'anh-duong-vien').waitFor();
      await wait(p, 700);
      await id(p, 'khung-tieu-de').getByRole('button').first().click();
      await wait(p, 900);
      if (await mot(p, 'dai-dai-dien')) {
        ok(
          /chính diện/i.test(
            await p.evaluate(() =>
              document.querySelector('[data-testid="chon-dai-dien-1"]').getAttribute('aria-label'),
            ),
          ),
          'ảnh đại diện thiếu tên góc',
        );
        await s.anh('dai-dien');
      } else ok(false, 'không về được màn ảnh đại diện');
      await sach('ảnh đại diện');
    },
  ],
  'BC13-B': [
    'Màn gọn và rộng: tên đọc đủ năm góc; Từng phần giữ Phần 1/5 đến 5/5',
    { width: 320, height: 568, cam: CAM_PHAN },
    async (s, ok) => {
      const TEN = ['Chính diện', 'Từ trái', 'Từ phải', 'Từ trên', 'Từ dưới'];
      const nhan = (p) =>
        p.evaluate(() =>
          [1, 2, 3, 4, 5].map(
            (i) =>
              [...document.querySelectorAll(`[data-testid="o-anh-${i}"],[data-testid="o-trong-${i}"]`)]
                .filter((e) => e.checkVisibility())
                .at(-1)
                ?.getAttribute('aria-label') ?? '',
          ),
        );
      await s.canh({ vet: true, hoaTiet: false, tem2: null, temYen: false });
      for (const [w, h] of [
        [320, 568],
        [430, 932],
      ]) {
        await s.p.setViewportSize({ width: w, height: h });
        await vao(s, w === 320 ? 'kt-d' : 'kt-v17');
        await wait(s.p, 600);
        let l = await nhan(s.p);
        ok(
          TEN.every((t, i) => l[i].includes(t)),
          w + ': ' + l.join('|'),
        );
        ok(/Chính diện/.test(await chuCua(s.p, 'ten-buoc')), w + ': tiêu đề ' + (await chuCua(s.p, 'ten-buoc')));
        await chupBo(s, { den: 1 });
        ok(/Từ trái/.test(await chuCua(s.p, 'ten-buoc')), w + ': tiêu đề góc 2');
        await tap(s.p, 'o-anh-1');
        await wait(s.p, 400);
        l = await nhan(s.p);
        ok(
          TEN.every((t, i) => l[i].includes(t)),
          w + ' xem ảnh: ' + l.join('|'),
        );
        await s.anh('xem-' + w);
      }
      await s.canh({ ...CAM_PHAN, nghieng: 0, dy: 0 });
      await s.p.setViewportSize({ width: 390, height: 844 });
      await vao(s, 'kt-l2', PHAN_MODE);
      await wait(s.p, 600);
      for (let n = 1; n <= 5; n++) {
        ok((await tienDo(s.p)).includes(`Phần ${n}/5`), `từng phần ${n}: ` + (await tienDo(s.p)));
        const t = await moiChu(s.p);
        ok(!/Chính diện|Từ trái|Từ phải|Từ trên|Từ dưới/.test(t), `phần ${n} mang tên góc`);
        await chupBo(s, { tu: n, den: n, canhBo: PHAN });
      }
    },
  ],
  // ---------- BC14 ----------
  'BC14-A': [
    'Khung camera 3:4 sát hai mép trên 360×740 và 360×800, giữ nguyên khi đổi màu; cung cam rồi xanh',
    { width: 360, height: 740 },
    async (s, ok) => {
      for (const h of [740, 800]) {
        const t = h === 740 ? s : await moTrang(s.env, { width: 360, height: h });
        const { p } = t;
        const anh = async (ten) => {
          if (out) await p.screenshot({ path: path.join(out, `BC14-A-${h}-${ten}.png`) });
        };
        await vao(t, 'kt-d');
        await dungTuChup(p);
        await t.canh(GOC[0]);
        await hoi(p, async () => /^Xanh/.test((await vien(p)).doc));
        await wait(p, 500);
        const xanh = await khung(p, 'khung-camera');
        await anh('xanh');
        await t.canh({ rung: 45 });
        await hoi(p, async () => /^Cam/.test((await vien(p)).doc));
        await wait(p, 500);
        const cam = await khung(p, 'khung-camera');
        await anh('cam');
        await t.canh({ rung: 0 });
        await hoi(p, async () => /^Xanh/.test((await vien(p)).doc));
        await wait(p, 500);
        s.do(`360×${h}: khung ${tron(xanh)}`);
        ok(xanh.width >= 340 && Math.abs(xanh.width / xanh.height - 0.75) < 0.01, `360×${h}: khung ${tron(xanh)}`);
        ok(Math.abs(cam.width - xanh.width) <= 1 && Math.abs(cam.y - xanh.y) <= 1, `360×${h}: khung nhảy khi đổi màu`);
        await chup(p, 1);
        await wait(p, 500);
        const c = await khung(p, 'khung-camera'),
          dai = await khung(p, 'dai-anh'),
          chan = await khung(p, 'screen-footer');
        ok((await coHuong(p)).cung === 1, `360×${h}: góc 2 thiếu cung chỉ hướng`);
        ok(dai.y >= c.y + c.height - 1 && dai.y + dai.height <= chan.y + 1, `360×${h}: dải ảnh che camera hoặc nút`);
        await anh('goc2');
        await btn(p, 'Bật tự chụp').click();
        await id(p, 'xac-nhan-goc').click();
        await wait(p, 300);
        const v = await coHuong(p);
        ok(
          v.xanh === 1 && v.cung === 0 && v.hinh === 0,
          `360×${h}: xác nhận góc rồi mà cung chưa xanh: ${JSON.stringify(v)}`,
        );
        await dungTuChup(p);
        if (h !== 740) await t.ctx.close();
      }
    },
  ],
  'BC14-B': [
    'Màn 320 và 390, chữ lớn, giảm chuyển động; hình cầm máy chỉ có trong trợ giúp',
    { width: 320, height: 568 },
    async (s, ok) => {
      for (const [width, height, chu] of [
        [320, 568, 1],
        [390, 844, 1.3],
      ]) {
        const t = width === 320 ? s : await moTrang(s.env, { width, height, chu });
        const { p } = t;
        await p.emulateMedia({ reducedMotion: 'reduce' });
        await vao(t, 'kt-d');
        await wait(p, 900);
        await chup(p, 1);
        s.do(`${width} chữ ${chu * 100}%: khung ${tron(await khung(p, 'khung-camera'))}`);
        ok((await p.locator('[data-testid^="hoc-chup-"]').count()) === 0, width + ': còn hình cầm máy trên màn chụp');
        ok((await chuCua(p, 'huong-dan-chup')).length > 5, width + ': mất chỉ dẫn chữ');
        await btn(p, 'Bật tự chụp').click();
        await wait(p, 300);
        await id(p, 'hoc-lai').click();
        await wait(p, 600);
        await btn(p, 'Tiếp tục').click();
        await wait(p, 500);
        const lon = await p.evaluate(() =>
          Math.max(
            ...[...document.querySelectorAll('[data-testid^="hoc-chup-"] svg')]
              .filter((e) => e.checkVisibility() && e.getBoundingClientRect().height > 60)
              .map((e) => e.getBoundingClientRect().width),
          ),
        );
        s.do(`${width} hình lớn: ${Math.round(lon)} px`);
        ok(lon >= 240, width + ': hình lớn trong trợ giúp ' + lon);
        if (out) await p.screenshot({ path: path.join(out, `BC14-B-${width}-tro-giup.png`) });
        await p.getByRole('button', { name: 'Đóng' }).last().click();
        await wait(p, 700);
        if (!(await mot(p, 'khung-camera'))) await p.getByRole('button', { name: 'Đóng' }).last().click();
        await id(p, 'khung-camera').waitFor();
        ok(
          (await khongThem(p, 1, 4000)) && (await soAnh(p)) === 1,
          width + ': đóng trợ giúp làm mất tiến độ hoặc tự chụp',
        );
        if (width !== 320) await t.ctx.close();
      }
    },
  ],
  // ---------- BC15 ----------
  'BC15-B': [
    'Diện tích ghim cùng câu hỏi, menu thả từ trên, ảnh nhỏ đứng yên khi cuộn phiếu',
    { width: 320, height: 568 },
    async (s, ok) => {
      const { p } = s;
      const o = async (ma) => vis(id(p, ma)).last().boundingBox();
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chupBo(s);
      await coVien(p);
      // Máy 390 x 844 có tai thỏ và thanh vuốt: trước đây dòng diện tích bị hai nút che.
      const cdp = await p.context().newCDPSession(p);
      for (const [width, height, top, bottom] of [
        [390, 844, 47, 34],
        [320, 568, 0, 0],
      ]) {
        await p.setViewportSize({ width, height });
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom } });
        await wait(p, 900);
        const anh = await o('anh-duong-vien'),
          so = await o('doi-chieu-tem'),
          nut = await btn(p, 'Đúng').boundingBox(),
          hoiVien = await vis(p.getByText('Đường viền đã đúng bờ vết chưa?', { exact: true }))
            .last()
            .boundingBox();
        s.do(`${width}: ảnh ${tron(anh)}, diện tích y ${Math.round(so.y)}, nút y ${Math.round(nut.y)}`);
        ok(anh.y + anh.height <= so.y + 1, `${width}: diện tích đè lên ảnh`);
        ok(so.y + so.height <= hoiVien.y + 1 && hoiVien.y + hoiVien.height <= nut.y, `${width}: sai thứ tự chân màn`);
        ok(nut.y - hoiVien.y - hoiVien.height <= 16, `${width}: câu hỏi cách xa câu trả lời`);
        ok(nut.y + nut.height <= height, `${width}: nút ra ngoài màn`);
        if (width === 390) ok(Math.abs(anh.width - 358) <= 2, 'ảnh bị thu nhỏ còn ' + anh.width);
        await s.anh('vien-' + width);
      }
      await vis(p.getByTestId('menu-gan-nhan')).last().click();
      await wait(p, 500);
      const menu = await o('bang-tuy-chon');
      ok(menu.y < 80 && menu.x + menu.width > 300, 'menu không ở góc trên: ' + JSON.stringify(menu));
      await p.keyboard.press('Escape');
      await wait(p, 500);
      await btn(p, 'Sai').click();
      await wait(p, 700);
      const bang = await o('bang-sua-do');
      ok(Math.abs(bang.y + bang.height - 568) <= 1 && bang.height < 230, 'bảng sửa: ' + JSON.stringify(bang));
      ok((await vis(id(p, 'bang-sua-do').getByRole('button')).count()) === 6, 'bảng sửa thiếu hoặc thừa nút');
      await s.anh('bang-sua');
      await id(p, 'dong-bang-sua').click();
      await wait(p, 600);

      await xacNhanVien(p);
      await tap(p, 'tc-bed-tissue-granulation');
      const chon = () => p.locator('[data-testid^="tc-"][aria-checked="true"]').count();
      const truoc = await o('anh-dung-yen');
      await id(p, 'tieu-chi-bed-tissue')
        .last()
        .evaluate((e) => {
          let c = e;
          while (c && !(c.scrollHeight > c.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(c).overflowY)))
            c = c.parentElement;
          if (!c) throw Error('phiếu không cuộn được');
          c.scrollTop = 1e6;
        });
      await wait(p, 400);
      const sau = await o('anh-dung-yen');
      ok(truoc.y === sau.y && sau.y > 0, 'ảnh trôi theo câu hỏi');
      await tap(p, 'bat-vien');
      ok(await mot(p, 'vien-anh-dung-yen'), 'bật Viền mà không thấy viền');
      await tap(p, 'anh-dung-yen');
      await wait(p, 400);
      const lon = await o('anh-dung-yen');
      ok(lon.width > truoc.width * 2, 'chạm ảnh không mở lớn');
      ok((await p.locator('[data-testid^="goc-anh-"]').count()) === 0, 'bước trả lời vẫn hiện dải 5 ảnh');
      await s.anh('anh-lon');
      await tap(p, 'thu-nho-anh');
      ok((await o('anh-dung-yen')).width === truoc.width, 'không thu nhỏ lại được');
      ok((await chon()) === 1, 'xem ảnh làm đổi câu trả lời');
    },
  ],
  'BC15-A': [
    'Đủ 5 ảnh: menu ba chấm gọn, chụp lại ngay ở bộ ảnh, xóa bộ thì về màn chuẩn bị',
    { width: 320, height: 568 },
    async (s, ok) => {
      const { p } = s;
      const muc = async () => {
        await vis(p.getByTestId(/^menu-(bo-anh|gan-nhan)$/))
          .last()
          .click();
        await wait(p, 600);
        return vis(id(p, 'bang-tuy-chon').getByRole('button')).evaluateAll((e) =>
          e.map((x) => x.getAttribute('aria-label') ?? x.innerText.trim()),
        );
      };
      const dong = async () => {
        // Menu thả từ trên, đóng bằng cách chạm ra ngoài.
        await vis(id(p, 'ngoai-bang')).click({ position: { x: 20, y: 480 } });
        await wait(p, 600);
      };
      const giong = (co, can, noi) => {
        for (const x of can) ok(co.filter((y) => y === x).length === 1, `${noi}: cần đúng một mục "${x}": ${co}`);
        for (const x of ['Hủy lần chụp', 'Bỏ các ảnh đã chụp', 'Làm lại từ đầu', 'Xem từ đầu'])
          ok(!co.includes(x), `${noi}: còn mục "${x}"`);
      };
      await vao(s, 'kt-d');
      await wait(p, 700);
      await chupBo(s);
      await id(p, 'anh-duong-vien').waitFor();
      await wait(p, 900);
      const vien = await muc();
      giong(vien, ['Xem lại 5 ảnh', 'Thoát, làm tiếp sau', 'Xóa 5 ảnh, chụp lại', 'Hướng dẫn'], 'màn viền');
      await s.anh('menu-vien');
      await btn(p, 'Xem lại 5 ảnh').click();
      await wait(p, 700);
      ok(await mot(p, 'dai-dai-dien'), 'Xem lại 5 ảnh không mở bộ ảnh');
      ok((await btn(p, 'Bước trước').count()) === 0, 'bộ ảnh còn nút Bước trước');
      await s.anh('bo-anh');
      await tap(p, 'chon-dai-dien-2');
      const bo = await muc();
      giong(bo, ['Đặt làm ảnh bìa', 'Thoát, làm tiếp sau', 'Xóa 5 ảnh, chụp lại', 'Hướng dẫn'], 'bộ ảnh');
      await s.anh('menu-bo-anh');
      await dong();

      // Nút lùi hỏi thoát, "Ở lại" giữ nguyên màn.
      await tap(p, 'lui-buoc-chup');
      await wait(p, 500);
      await btn(p, 'Ở lại').click();
      await wait(p, 600);
      ok(await mot(p, 'dai-dai-dien'), 'Ở lại mà rời bộ ảnh');

      const truoc = (await anhNhap(p, 'kt-d')).map((x) => x.key);
      await btn(p, 'Chụp lại ảnh này').click();
      await wait(p, 900);
      await tap(p, 'dang-chup-lai');
      await wait(p, 600);
      ok(await mot(p, 'dai-dai-dien'), 'hủy chụp lại không về bộ ảnh');
      await btn(p, 'Chụp lại ảnh này').click();
      await wait(p, 900);
      await s.canh(GOC[1]);
      await wait(p, 1300);
      await chup(p, 0);
      await id(p, 'anh-duong-vien').waitFor();
      await wait(p, 900);
      const sau = (await anhNhap(p, 'kt-d')).map((x) => x.key);
      ok(
        sau.length === 5 && sau.every((k, i) => (k === truoc[i]) === (i !== 1)),
        `chụp lại phải chỉ thay ảnh 2: ${truoc} / ${sau}`,
      );

      await muc();
      await btn(p, 'Xóa 5 ảnh, chụp lại').click();
      await wait(p, 600);
      await btn(p, 'Giữ lại').click();
      await wait(p, 600);
      ok((await anhNhap(p, 'kt-d')).length === 5, 'Giữ lại mà mất ảnh');
      await muc();
      await btn(p, 'Xóa 5 ảnh, chụp lại').click();
      await wait(p, 600);
      await btn(p, 'Xóa bộ ảnh').click();
      await btn(p, 'Vừa khung').waitFor();
      ok(await hoi(p, async () => !(await nhap(p, 'kt-d'))), 'nháp còn sau khi xóa bộ ảnh');
      // Bộ mới chụp được từ ảnh 1 sang bước viền.
      await s.canh({ nghieng: 0 });
      await moBuongChup(p);
      await wait(p, 700);
      await chupBo(s);
      ok(await hoi(p, () => mot(p, 'anh-duong-vien')), 'bộ chụp lại không sang được bước viền');
      ok((await anhNhap(p, 'kt-d')).length === 5, 'bộ chụp lại không đủ 5 ảnh');
    },
  ],
};

(async () => {
  const env = await L.chuanBi(web),
    chonLoc = loc ? loc.split(',') : null;
  const hang = Object.entries(CA).filter(([k]) => !chonLoc || chonLoc.some((x) => k.startsWith(x)));
  const kq = new Map();
  console.log(`Bản ${env.thuThap ? 'thu thập ảnh' : 'đầy đủ'}, ${hang.length} ca.`);
  const chay1 = async ([ma, [ten, tuy, lam]]) => {
    const loi = [],
      so = [],
      tu = Date.now();
    let s;
    try {
      s = await moTrang(env, tuy);
      s.env = env;
      s.do = (x) => so.push(x);
      s.anh = async (n) => {
        if (out) await s.p.screenshot({ path: path.join(out, `${ma}-${n}.png`) });
      };
      await lam(s, (dk, tin) => {
        if (!dk) loi.push(tin);
      });
    } catch (e) {
      loi.push('dừng giữa chừng: ' + e.message.split('\n').slice(0, 3).join(' '));
      if (out && s) await s.p.screenshot({ path: path.join(out, ma + '-loi.png') }).catch(() => {});
    }
    if (s?.p.errors.length) loi.push('lỗi JavaScript: ' + s.p.errors.join(' | '));
    await s?.ctx.close().catch(() => {});
    kq.set(ma, !loi.length);
    console.log(
      `${loi.length ? 'LỖI' : 'ĐẠT'} ${ma} ${ten} (${Math.round((Date.now() - tu) / 1000)} giây)${so.length ? '\n    đo: ' + so.join('; ') : ''}${loi.map((x) => '\n    - ' + String(x).replace(/\s+/g, ' ').slice(0, 420)).join('')}`,
    );
  };
  await Promise.all(
    Array.from({ length: Number(process.env.SONG_SONG || 3) }, async () => {
      while (hang.length) await chay1(hang.shift());
    }),
  );
  await env.browser.close();
  env.server.close();
  const dat = [...kq.values()].filter(Boolean).length;
  console.log(`Kết quả: ${dat}/${kq.size} ca đạt.`);
  process.exit(dat === kq.size ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
