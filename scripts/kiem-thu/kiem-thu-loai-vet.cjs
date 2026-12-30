// Ba loại vết ở buồng chụp: vừa khung, vết lớn (2 tem hai phía), hai mặt (mỗi mặt một tem, đo riêng). Hồ sơ giả, camera giả.
// Chạy riêng cho từng bản ứng dụng: node scripts/kiem-thu/kiem-thu-loai-vet.cjs <thư mục web> [thư mục ảnh]
// Không thay kiểm thử trên điện thoại thật.
const path = require('node:path'),
  fs = require('node:fs');
const L = require('../chung/lib-14-muc.cjs');
const { wait, id, btn, vis, store, body, hoi, chuCua, mot } = L;
const [web, out] = process.argv.slice(2);
if (!web) {
  console.error('Thiếu thư mục web');
  process.exit(2);
}
if (out) fs.mkdirSync(out, { recursive: true });

const ket = [];
const rec = (ca, viec, dat, them = '') => {
  ket.push(!!dat);
  console.log((dat ? 'ĐẠT ' : 'LỖI ') + ca + ' ' + viec + (dat || !them ? '' : ' | ' + String(them).slice(0, 400)));
};
const anh = (p, ten) => (out ? p.screenshot({ path: path.join(out, ten + '.png') }) : null);
const cau = async (p, mau) => hoi(p, async () => mau.test(await chuCua(p, 'huong-dan-chup')));
const nhan = async (p) => await id(p, 'ten-buoc').innerText();

async function ca(env, ten, tuyChon, lam) {
  const s = await L.moTrang(env, { scale: out ? 2 : 1, ...tuyChon }),
    p = s.p;
  try {
    await lam(s, p);
    rec(ten + '-JS', 'Không có lỗi JavaScript', !p.errors.length, p.errors);
  } catch (e) {
    rec(ten, 'dừng giữa chừng', false, e.message + ' | ' + (await body(p).catch(() => '')));
    await anh(p, ten + '-dung');
  }
  await s.ctx.close();
}

const HAI_MAT = [
  { dx: 0, dy: 0, nghieng: 0, temNghieng: 35, tem2: [110, 700, 100, 40] },
  { dx: -60, dy: 30, nghieng: 0, temNghieng: 0, tem2: null },
  { dx: 60, dy: -60, nghieng: 0, temNghieng: 48, tem2: [110, 700] },
  { dx: -90, dy: 60, nghieng: 28, temNghieng: 0, tem2: null },
  { dx: 90, dy: 80, nghieng: 32, temNghieng: 0, tem2: [110, 700] },
];

(async () => {
  const env = await L.chuanBi(web);

  const chonLoai = ca(env, 'CL', {}, async (s, p) => {
    await s.go('/guided-capture?woundId=kt-d');
    await btn(p, 'Vừa khung').waitFor();
    rec(
      'CL-01',
      'Có đúng ba loại vết',
      (await btn(p, 'Vết lớn').count()) &&
        (await btn(p, 'Hai mặt').count()) &&
        !(await btn(p, 'Không thấy trọn').count()),
    );
    await anh(p, 'chon-loai-vet');
    await btn(p, 'Vết lớn').click();
    await wait(p, 400);
    rec(
      'CL-02',
      'Vết lớn hỏi tiếp có thấy trọn vết không',
      (await btn(p, 'Thấy trọn vết').count()) && (await btn(p, 'Không thấy trọn').count()),
    );
    await anh(p, 'vet-lon');
    await id(p, 'lui-buoc-chup').click();
    await wait(p, 400);
    rec('CL-03', 'Nút quay lại về ba loại vết', await btn(p, 'Hai mặt').count());
    await s.canh({ tem2: [110, 700, 100, 40] });
    await btn(p, 'Vừa khung').click();
    await id(p, 'huong-dan-chup').waitFor();
    await wait(p, 1100);
    await L.chup(p, 1);
    rec(
      'CL-04',
      'Vừa khung mà hai tem khác mặt phẳng thì báo ngay',
      await hoi(p, async () => /không cùng mặt phẳng/.test(await chuCua(p, 'canh-bao-anh'))),
      await chuCua(p, 'canh-bao-anh'),
    );
    await anh(p, 'canh-bao-hai-mat');
  });

  const vetLon = ca(env, 'VL', {}, async (s, p) => {
    await L.vao(s, 'kt-d', { mode: 'Vết lớn' });
    rec('VL-01', 'Tiêu đề ghi Vết lớn', /^Vết lớn/.test(await nhan(p)), await nhan(p));
    rec(
      'VL-02',
      'Một tem thì nhắc lấy tem phía đối diện',
      await cau(p, /lấy cả tem ở phía đối diện/),
      await chuCua(p, 'huong-dan-chup'),
    );
    await anh(p, 'vet-lon-thieu-tem');
    await s.canh({ tem2: [690, 260] });
    await wait(p, 1100);
    await L.chup(p, 1);
    rec(
      'VL-03',
      'Hai tem cùng một phía thì báo',
      await hoi(p, async () => /cùng một phía/.test(await chuCua(p, 'canh-bao-anh'))),
      await chuCua(p, 'canh-bao-anh'),
    );
    await id(p, 'chup-lai-canh-bao').click();
    await wait(p, 900);
    await s.canh({ tem2: [110, 700] });
    await wait(p, 1100);
    await L.chup(p, 1);
    rec('VL-04', 'Hai tem ở hai phía thì không báo', !(await mot(p, 'canh-bao-anh')), await chuCua(p, 'canh-bao-anh'));
    await L.chupBo(s, { tu: 2 });
    await L.coVien(p);
    const n = await L.nhap(p, 'kt-d');
    rec(
      'VL-05',
      'Đủ 5 ảnh, mỗi ảnh hai tem, đo trên ảnh chính diện',
      n.shots.length === 5 &&
        n.shots.every((x) => x.capture.framing.mode === 'large' && x.capture.framing.stamps.length === 2) &&
        n.representativeKey === n.shots[2].key &&
        n.shots.map((x) => x.capture.framing.view).join() === '1,2,0,3,4',
    );
    rec('VL-06', 'Có so diện tích theo hai tem', /Lệch/.test(await body(p)), await body(p));
    await anh(p, 'vet-lon-vien');
  });

  const haiMat = ca(env, 'HM', {}, async (s, p) => {
    await L.vao(s, 'kt-d', { mode: 'Hai mặt' });
    rec(
      'HM-01',
      'Ảnh đầu là toàn cảnh, thiếu tem thì nhắc cả hai mặt',
      /Toàn cảnh/.test(await nhan(p)) && (await cau(p, /lấy tem của cả hai mặt/)),
      (await nhan(p)) + (await chuCua(p, 'huong-dan-chup')),
    );
    await L.dungTuChup(p);
    await s.canh(HAI_MAT[0]);
    await wait(p, 1100);
    rec(
      'HM-02',
      'Tem nghiêng ở mặt kia không bị coi là lỗi',
      !/Máy đang nghiêng|méo/.test(await chuCua(p, 'huong-dan-chup')),
      await chuCua(p, 'huong-dan-chup'),
    );
    await anh(p, 'hai-mat-toan-canh');
    await L.chup(p, 1);
    for (let n = 2; n <= 5; n++) {
      await s.canh(HAI_MAT[n - 1]);
      await wait(p, 1100);
      const ten = ['', '', 'Mặt 1', 'Mặt 2', 'Mặt 1 nghiêng', 'Mặt 2 nghiêng'][n];
      rec(
        'HM-03.' + n,
        'Tiêu đề ảnh ' + n + ' là ' + ten + ', không có mũi tên dịch máy',
        (await nhan(p)).endsWith(ten) && !(await mot(p, 'mui-ten-dich')),
        await nhan(p),
      );
      if (n === 2) {
        await btn(p, 'Tiếp tục tự chụp').click();
        await wait(p, 900);
        rec('HM-04', 'Tự chụp phải chờ bác sĩ xác nhận đúng mặt', await hoi(p, () => mot(p, 'xac-nhan-goc')));
        await anh(p, 'hai-mat-mat-1');
      }
      await L.chup(p, n === 5 ? 0 : n);
      if (n < 5 && (await mot(p, 'tiep-tuc-canh-bao'))) {
        rec('HM-05.' + n, 'Bộ ảnh đúng cách không có cảnh báo', false, await chuCua(p, 'canh-bao-anh'));
        await id(p, 'tiep-tuc-canh-bao').click();
        await wait(p);
      }
    }
    await id(p, 'do-mat-1').waitFor();
    for (const mat of [1, 2]) {
      await id(p, 'do-mat-' + mat).waitFor();
      await wait(p, 1200);
      if (!(await btn(p, 'Đã đúng').count())) {
        await L.cham(p, 'anh-do-mat');
        await btn(p, 'Đã đúng').waitFor();
        await wait(p, 500);
      }
      if (mat === 2)
        rec(
          'HM-06',
          'Mặt 2 có hai tem trong ảnh, tự chọn tem nằm thẳng',
          await vis(p.getByRole('radiogroup', { name: 'Tem nằm trên mặt 2' })).count(),
        );
      await anh(p, 'do-mat-' + mat);
      await btn(p, 'Đã đúng').click();
      await wait(p, 900);
    }
    rec('HM-07', 'Chưa xác nhận ranh chung thì không cộng', !/Tổng hai mặt/.test(await body(p)));
    await id(p, 'ranh-chung').click();
    await wait(p, 900);
    rec(
      'HM-08',
      'Xác nhận ranh chung thì có tổng, ghi ước tính',
      /Tổng hai mặt/.test(await body(p)) && /Ước tính/.test(await body(p)),
    );
    await anh(p, 'tong-hai-mat');
    const [, a, b] = (await L.nhap(p, 'kt-d')).shots.map((x) => x.capture);
    const canhTem = (q) =>
      Math.hypot((q[1][0] - q[0][0]) * 3, (q[1][1] - q[0][1]) * 4) /
      Math.hypot((q[3][0] - q[0][0]) * 3, (q[3][1] - q[0][1]) * 4);
    rec(
      'HM-09',
      'Mỗi mặt đo theo tem nhìn thẳng của mặt đó',
      [a, b].every((c) => c.faceArea.areaCm2 > 0 && Math.abs(canhTem(c.framing.stamps[c.faceArea.stamp]) - 1) < 0.1),
      JSON.stringify([a, b].map((c) => c.faceArea?.stamp)),
    );
    await btn(p, 'Điền phiếu').click();
    await wait(p, 900);
    await L.dienPhieu(p, { sections: true });
    await anh(p, 'hai-mat-phieu');
    const d = await L.luuPhieu(p, { sections: true });
    const bo = d.captureSets.at(-1),
      cacAnh = bo.imageIds.map((x) => d.images.find((i) => i.id === x));
    rec(
      'HM-10',
      'Lưu đủ 5 ảnh và số đo hai mặt, không ghi diện tích toàn vết',
      cacAnh.length === 5 &&
        cacAnh.filter((i) => i.capture.faceArea?.areaCm2 > 0).length === 2 &&
        cacAnh.every((i) => i.areaCm2 == null && !i.stampReview),
    );
    await s.go('/images/' + bo.representativeImageId, 1300);
    rec(
      'HM-11',
      'Trang ảnh ghi diện tích từng mặt và tổng',
      /Diện tích mặt 1/.test(await body(p)) &&
        /Diện tích mặt 2/.test(await body(p)) &&
        /Tổng hai mặt/.test(await body(p)),
    );
    await anh(p, 'trang-anh-hai-mat');
  });

  const nho = ca(env, 'NH', { width: 320, height: 568 }, async (s, p) => {
    await s.go('/guided-capture?woundId=kt-d');
    await btn(p, 'Hai mặt').waitFor();
    rec(
      'NH-01',
      'Màn 320×568 thấy cả ba loại vết, không tràn ngang',
      (await btn(p, 'Hai mặt').isVisible()) &&
        (await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)),
    );
    await anh(p, 'chon-loai-vet-320');
  });

  await Promise.all([chonLoai, vetLon, haiMat, nho]);
  await env.browser.close();
  env.server.close?.();
  console.log(`Kết quả: ${ket.filter(Boolean).length}/${ket.length} đạt.`);
  process.exit(ket.every(Boolean) ? 0 : 1);
})();
