// Bác sĩ chụp và lưu trọn một lượt khám ở cả hai chế độ, kiểm liên kết dữ liệu, mở lại, lỗi lưu rồi thử lại và quyền camera.
// Hồ sơ giả, camera giả. Chạy riêng cho từng bản ứng dụng: node scripts/kiem-thu/kiem-thu-bon-to-hop.cjs <thư mục web> [thư mục ảnh]
// Không thay kiểm thử trên điện thoại thật.
const path = require('node:path'),
  fs = require('node:fs');
const L = require('../chung/lib-14-muc.cjs');
const { KEY, vis, wait, id, btn, store, body, moiChu } = L;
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
const anhMan = (p, ten) => (out ? p.screenshot({ path: path.join(out, ten + '.png') }) : null);

/** Chụp đủ 5 ảnh, xác nhận viền (Toàn vết), điền phiếu, lưu lần đầu gặp lỗi bộ nhớ, thử lại rồi mở lại. */
async function toHop(env, sections) {
  const ten = sections ? 'tung-phan' : 'toan-vet',
    ca = sections ? 'TP' : 'TV';
  const s = await L.moTrang(env, sections ? { cam: L.CAM_PHAN } : {}),
    p = s.p;
  try {
    const cu = await store(p);
    await L.vao(s, 'kt-d', sections ? { mode: 'Chụp từng phần', quet: 0 } : {});
    await L.chupBo(s, { canhBo: sections ? L.PHAN : L.GOC });
    await L.hoi(p, async () => (await L.nhap(p, 'kt-d'))?.shots.length === 5); // Ảnh cuối ghi vào nháp sau khi khung ảnh hiện.
    const nhap = await L.nhap(p, 'kt-d');
    rec(
      ca + '-01',
      'Đủ đúng 5 ảnh trong nháp, chưa tạo phiếu',
      nhap?.shots.length === 5 && (await store(p)).evaluations.length === cu.evaluations.length,
      nhap?.shots.length,
    );
    if (!sections) await L.xacNhanVien(p);
    await L.dienPhieu(p, { sections });
    await anhMan(p, ten + '-xem-lai');

    // Bộ nhớ máy đầy đúng lúc lưu: không báo đã lưu, không mất phiếu, bấm lại thì lưu một lần.
    if (sections) {
      await vis(p.getByRole('radio', { name: 'Đã phủ đủ' }))
        .last()
        .click();
      await wait(p);
    }
    await p.evaluate((k) => {
      const goc = Storage.prototype.setItem;
      window.__loiGhi = true;
      Storage.prototype.setItem = function (key, value) {
        if (key === k && window.__loiGhi) throw new DOMException('Hết dung lượng (giả lập)', 'QuotaExceededError');
        return goc.call(this, key, value);
      };
    }, KEY);
    const luu = async () => {
      await btn(p, 'Lưu ảnh và phiếu').click();
      await wait(p, 600);
      if (await btn(p, 'Đã xem, lưu phiếu').count()) await btn(p, 'Đã xem, lưu phiếu').click();
      await wait(p, 400);
      await L.traLoiAnhDo(p);
      await wait(p, 1500);
    };
    await luu();
    const loi = await body(p);
    await anhMan(p, ten + '-loi-luu');
    rec(
      ca + '-02',
      'Lưu gặp lỗi: báo chưa lưu được, không sang màn kết quả',
      /Chưa lưu được/.test(loi) &&
        !/\/evaluations\//.test(p.url()) &&
        (await store(p)).captureSets.length === cu.captureSets.length,
      loi,
    );
    await p.evaluate(() => {
      window.__loiGhi = false;
    });
    for (const nut of ['Đã hiểu', 'Đóng', 'OK'])
      if (await btn(p, nut).count()) {
        await btn(p, nut).click();
        await wait(p);
        break;
      }
    rec(
      ca + '-03',
      'Sau lỗi vẫn ở bước Xem lại, còn phiếu đã nhập',
      (await btn(p, 'Lưu ảnh và phiếu').count()) > 0,
      await body(p),
    );
    await luu();
    await p.waitForURL(/\/evaluations\//);
    await wait(p, 900);

    const moi = await store(p),
      them = (k) => moi[k].filter((x) => !(cu[k] || []).some((y) => y.id === x.id));
    const [bo] = them('captureSets'),
      [phieu] = them('evaluations'),
      anh = them('images');
    rec(
      ca + '-04',
      'Thử lại chỉ tạo một bộ ảnh, một phiếu, đúng 5 ảnh',
      them('captureSets').length === 1 && them('evaluations').length === 1 && anh.length === 5,
      [them('captureSets').length, them('evaluations').length, anh.length],
    );
    rec(
      ca + '-05',
      'Bộ ảnh, ảnh và phiếu cùng đúng bệnh nhân, vết, bác sĩ',
      [bo, phieu, ...anh].every((x) => x.patientId === 'kt-don' && x.woundId === 'kt-d') &&
        bo.doctorId === phieu.doctorId &&
        anh.every((x) => x.uploadedBy === bo.doctorId),
    );
    rec(
      ca + '-06',
      'Bộ giữ đúng 5 ảnh theo thứ tự chụp, ảnh đại diện nằm trong bộ',
      bo.status === 'complete' &&
        new Set(bo.imageIds).size === 5 &&
        bo.imageIds.every((x) => anh.some((a) => a.id === x)) &&
        bo.imageIds.includes(bo.representativeImageId) &&
        bo.imageIds.map((x) => anh.find((a) => a.id === x).capturedAt).every((t, i, ds) => !i || ds[i - 1] <= t),
    );
    // Phiếu theo giờ của ảnh đại diện, bộ ảnh theo giờ chụp sớm nhất.
    const anhDaiDien = anh.find((x) => x.id === bo.representativeImageId),
      gioSomNhat = anh.map((x) => x.capturedAt).sort()[0];
    rec(
      ca + '-07',
      'Phiếu gắn với bộ ảnh, ảnh đại diện và thời điểm khám',
      bo.assessmentId === phieu.id &&
        phieu.imageId === bo.representativeImageId &&
        phieu.capturedAt === anhDaiDien?.capturedAt &&
        bo.capturedAt === gioSomNhat,
      JSON.stringify([
        bo.assessmentId,
        phieu.id,
        phieu.imageId,
        bo.representativeImageId,
        phieu.capturedAt,
        anhDaiDien?.capturedAt,
        bo.capturedAt,
        gioSomNhat,
      ]),
    );
    rec(ca + '-08', 'Lưu xong thì hết nháp', !(await L.nhap(p, 'kt-d')));

    await s.go('/evaluations/' + phieu.id, 1300);
    const mo = await moiChu(p);
    await anhMan(p, ten + '-mo-lai');
    rec(
      ca + '-09',
      sections
        ? 'Mở lại phiếu: chưa có số đo, không hiện 0'
        : 'Mở lại phiếu: số đo còn nhãn ước tính, bác sĩ đã duyệt viền',
      /Gót chân phải/.test(mo) &&
        (sections ? !/(^|\s)0([.,]0+)? cm²/.test(mo) : /Ước tính theo tem\s+(· )?Bác sĩ đã duyệt viền/.test(mo)),
      mo,
    );
    await s.go('/images/' + bo.representativeImageId, 1300);
    const xem = await moiChu(p);
    rec(ca + '-10', 'Phiếu và màn ảnh không hiện mã vết', !/KTVD/.test(mo) && !/KTVD/.test(xem), xem);
    rec(ca + '-JS', 'Không có lỗi JavaScript', !p.errors.length, p.errors);
  } catch (e) {
    rec(ca, 'dừng giữa chừng', false, String(e.message) + ' | ' + (await body(p).catch(() => '')));
    await anhMan(p, ten + '-dung');
  }
  await s.ctx.close();
}

/** Chụp đủ 5 ảnh, không điền phiếu: lưu được vào hồ sơ. Bản thu thập mở thẳng mục Bộ 5 ảnh và tải được. */
async function chiAnh(env) {
  const s = await L.moTrang(env, {}),
    p = s.p;
  try {
    const cu = await store(p);
    await L.vao(s, 'kt-d', {});
    await L.chupBo(s, { canhBo: L.GOC });
    await L.hoi(p, async () => (await L.nhap(p, 'kt-d'))?.shots.length === 5);
    await wait(p, 1200);
    await btn(p, 'Lưu ảnh, điền phiếu sau').click();
    await wait(p, 500);
    await btn(p, 'Lưu ảnh').click();
    await p.waitForURL(/\/visits\//);
    await btn(p, 'Xong').click();
    await wait(p, 700);
    await anhMan(p, 'chi-anh-ho-so');
    rec('CA-00', 'Màn lần khám không có nút xem màu theo tem', !(await btn(p, 'Xem màu hiệu chỉnh theo tem').count()));
    const moi = await store(p),
      bo = moi.captureSets.at(-1);
    rec(
      'CA-01',
      'Chưa điền phiếu: lưu 5 ảnh, không tạo phiếu, hết nháp',
      moi.images.length === cu.images.length + 5 &&
        moi.evaluations.length === cu.evaluations.length &&
        !bo.assessmentId &&
        !(await L.nhap(p, 'kt-d')),
    );
    if (env.thuThap) {
      await s.go('/doctor/dataset', 1300);
      await anhMan(p, 'chi-anh-xuat');
      const taiVe = p.waitForEvent('download');
      await btn(p, 'Tải bộ ảnh').click();
      rec('CA-02', 'Bản thu thập: tải được bộ ảnh chưa có phiếu', /_color_/.test((await taiVe).suggestedFilename()));
    }
    rec('CA-JS', 'Không có lỗi JavaScript', !p.errors.length, p.errors);
  } catch (e) {
    rec('CA', 'dừng giữa chừng', false, String(e.message) + ' | ' + (await body(p).catch(() => '')));
    await anhMan(p, 'chi-anh-dung');
  }
  await s.ctx.close();
}

/** Từ chối quyền camera: giải thích, không có nút chụp dùng được, không tạo dữ liệu. */
async function quyen(env) {
  const s = await L.moTrang(env, {}),
    p = s.p;
  try {
    await p.addInitScript(() => {
      const chan = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
      navigator.mediaDevices.getUserMedia = chan;
      const hoi = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = (q) =>
        q.name === 'camera' ? Promise.resolve({ state: 'denied', onchange: null }) : hoi(q);
    });
    await s.go('/guided-capture?woundId=kt-d');
    await L.moBuongChup(p, {}).catch(() => {});
    await wait(p, 1200);
    const chu = await body(p),
      nut = vis(p.getByTestId('nut-chup-bo'));
    await anhMan(p, 'tu-choi-quyen');
    rec(
      'QC-01',
      'Từ chối quyền: nêu cần quyền camera, nút chụp không bấm được',
      /quyền/i.test(chu) &&
        (!(await nut.count()) ||
          (await nut.last().getAttribute('aria-disabled')) === 'true' ||
          (await nut.last().isDisabled())),
      chu,
    );
    rec(
      'QC-02',
      'Từ chối quyền: không tạo ảnh hoặc bộ ảnh, không lỗi JavaScript',
      !(await L.nhap(p, 'kt-d'))?.shots?.length && !p.errors.length,
      p.errors,
    );
  } catch (e) {
    rec('QC', 'dừng giữa chừng', false, e.message);
    await anhMan(p, 'quyen-dung');
  }
  await s.ctx.close();
}

(async () => {
  const env = await L.chuanBi(web);
  console.log('Bản ' + (env.thuThap ? 'thu thập ảnh' : 'đầy đủ'));
  await Promise.all([toHop(env, false), toHop(env, true), quyen(env)]);
  await chiAnh(env);
  await env.browser.close();
  console.log(`Kết quả: ${ket.filter(Boolean).length}/${ket.length} đạt.`);
  process.exit(ket.every(Boolean) ? 0 : 1);
})();
