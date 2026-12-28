// Phiếu đánh giá nháp của bác sĩ trên bản web tĩnh: khi nào tạo nháp, tự lưu, mở lại, và hỏi khi mở phiếu cho ảnh khác.
// node scripts/kiem-thu/kiem-thu-phieu-nhap.cjs <thư mục web> [nhóm: mo-khong-nhap,tu-luu,anh-khac] [thư mục kết quả]
const { wait, id, btn, store, body, seed, vis, chay } = require('../chung/lib-kiem-thu.cjs');
const [web, only, out] = process.argv.slice(2);
const drafts = async (p) => ((await store(p)).evaluationDrafts ?? []).filter((x) => x.woundId === 'w-3');
const entries = (d) => d?.criteria?.entries ?? {};
/** Chọn một loại mô trong câu "Loại mô thấy được". Nhãn có thêm ", đang chọn" sau khi chọn. */
const mo = (p, ten) => id(p, 'tieu-chi-bed-tissue').getByRole('checkbox', { name: ten });

async function moKhongNhap({ p, go, rec }) {
  await go('/evaluate/w-3', 3000);
  rec(
    'PN-01',
    'Mở phiếu mà không nhập gì: không tạo nháp',
    !(await drafts(p)).length,
    `${(await drafts(p)).length} nháp`,
  );
  await go('/evaluate/w-3', 3000);
  await go('/evaluate/w-3', 3000);
  rec(
    'PN-02',
    'Mở phiếu trống nhiều lần: không dồn nháp trống',
    !(await drafts(p)).length,
    `${(await drafts(p)).length} nháp sau ba lần mở`,
  );
}

async function tuLuu({ p, go, rec }) {
  await go('/evaluate/w-3');
  await mo(p, 'Mô hạt').click();
  await wait(p, 2500);
  const all = (await drafts(p)).filter((x) => Object.keys(entries(x)).length),
    d = all[0];
  rec(
    'TL-01',
    'Nhập một mục: tự lưu vào một nháp của đúng vết, đúng bác sĩ',
    all.length === 1 &&
      d.patientId === 'p-3' &&
      d.doctorId === 'u-bs1' &&
      entries(d)['bed-tissue']?.value.join() === 'granulation',
    JSON.stringify(all),
  );
  await go('/evaluate/w-3?nhap=' + d.id);
  rec(
    'TL-02',
    'Mở lại nháp: giữ lựa chọn đã nhập',
    await mo(p, 'Mô hạt').isChecked(),
    await id(p, 'tieu-chi-bed-tissue').innerText(),
  );
  await mo(p, 'Mô hoại tử').click();
  await wait(p, 2500);
  const again = (await drafts(p)).filter((x) => Object.keys(entries(x)).length);
  rec(
    'TL-03',
    'Sửa tiếp: cập nhật cùng nháp, không tạo bản thứ hai',
    again.length === 1 &&
      again[0].id === d.id &&
      entries(again[0])['bed-tissue'].value.join() === 'granulation,necrotic',
    JSON.stringify(again.map((x) => [x.id, Object.keys(entries(x))])),
  );
  rec(
    'TL-04',
    'Nháp chưa thành phiếu chính thức',
    !(await store(p)).evaluations.some((e) => e.woundId === 'w-3' && e.id === d.evaluationId),
  );
}

async function anhKhac({ p, go, rec }) {
  await seed(
    p,
    `for (const n of [1, 2]) d.images.push({ id: 'IMG-KT' + n, woundId: 'w-3', patientId: 'p-3', uri: null, demoAsset: 7, ext: 'jpg', filename: 'kt.jpg', captureDate: '2026-12-22', uploadDate: '2026-12-22',
    uploadedBy: 'u-bs1', source: 'doctor', areaCm2: null, status: 'unlabeled', history: [], label: { quality: 'pass' } });`,
  );
  await go('/evaluate/w-3?imageId=IMG-KT1');
  await mo(p, 'Mô hạt').click();
  await wait(p, 2500);
  const first = (await drafts(p)).find((x) => x.imageId === 'IMG-KT1');
  rec(
    'AK-01',
    'Nháp gắn đúng ảnh đã chọn',
    !!first && Object.keys(entries(first)).length === 1,
    JSON.stringify(await drafts(p)),
  );
  await go('/evaluate/w-3?imageId=IMG-KT1', 1500);
  rec(
    'AK-02',
    'Mở lại đúng ảnh: tiếp tục nháp, không hỏi',
    !(await vis(p.getByTestId('chon-tao-moi')).count()) && (await drafts(p)).length === 1,
  );
  await go('/evaluate/w-3?imageId=IMG-KT2', 1500);
  const ask = await vis(p.getByTestId('chon-tao-moi')).count();
  rec(
    'AK-03',
    'Mở phiếu cho ảnh khác khi còn nháp: hỏi tạo mới, tiếp tục hoặc hủy',
    ask === 1 && (await id(p, 'chon-tiep-tuc-nhap').isVisible()) && (await id(p, 'chon-huy').isVisible()),
    await body(p),
  );
  await btn(p, 'Tạo đánh giá cho ảnh vừa chọn').click();
  await mo(p, 'Mô hạt').waitFor();
  await mo(p, 'Mô hoại tử').click();
  await wait(p, 2500);
  const all = await drafts(p),
    second = all.find((x) => x.imageId === 'IMG-KT2');
  rec(
    'AK-04',
    'Tạo mới: hai nháp tách riêng, dữ liệu không lẫn',
    all.length === 2 &&
      entries(second)['bed-tissue'].value.join() === 'necrotic' &&
      entries(all.find((x) => x.id === first.id))['bed-tissue'].value.join() === 'granulation',
    JSON.stringify(all.map((x) => [x.imageId, Object.keys(entries(x))])),
  );
}

chay({
  web,
  only,
  out,
  groups: [
    ['mo-khong-nhap', 'doctor', moKhongNhap],
    ['tu-luu', 'doctor', tuLuu],
    ['anh-khac', 'doctor', anhKhac],
  ],
});
