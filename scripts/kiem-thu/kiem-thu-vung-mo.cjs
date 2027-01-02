// Gán vùng mô bằng một công cụ: chạm để tô, di tay để vẽ, làm tiếp để nối vùng. Camera giả, bản web tĩnh.
// node scripts/kiem-thu/kiem-thu-vung-mo.cjs <thư mục web> [nhóm: cham,ve-tay,ket-hop,chong,vach,tay,man-nho,phong] [thư mục kết quả]
const { wait, id, btn, store, vis, chay } = require('../chung/lib-kiem-thu.cjs');
const { lapCamera } = require('../chung/lib-camera-gia.cjs');
const [web, only, out] = process.argv.slice(2);

/** Vùng mô trong nháp bộ ảnh đã tự lưu trên máy. */
const vung = async (p) => {
  const a = (await store(p)).captureDrafts?.at(-1)?.annotation;
  return a ? JSON.parse(a.state).regions : [];
};
/** Dòng trên ảnh: thông báo hoặc thao tác nhanh. */
const nhac = (p) =>
  vis(p.getByTestId(/^(cau-nhac-vung-mo|to-phan-con-lai|xoa-ca-vung)$/))
    .last()
    .innerText();
/** Mở một vùng để sửa từ menu ba chấm. */
const moSua = async (p, so) => {
  await id(p, 'menu-gan-nhan').click();
  await wait(p);
  await vis(p.getByRole('button', { name: new RegExp(`^Sửa vùng ${so} `) })).click();
  await wait(p, 700);
};
const chup = (p, ten) =>
  out && (require('fs').mkdirSync(out, { recursive: true }), p.screenshot({ path: `${out}/${ten}.png` }));

/** Chụp đủ 5 ảnh, khoanh viền tròn, xác nhận tem và diện tích, mở Gán vùng mô. */
async function toiVungMo({ p, go }) {
  await lapCamera(p, {});
  await p.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
  await go('/guided-capture?woundId=w-1');
  await require('../chung/mo-buong-chup.cjs')(p);
  await wait(p, 1200);
  const dung = btn(p, 'Tạm dừng tự chụp');
  if (await dung.count()) await dung.click();
  for (let i = 1; i <= 5; i++) {
    await wait(p, 500);
    if (i < 5 && (await p.getByTestId('o-anh-' + i).count())) continue;
    // Ảnh trước có cảnh báo thì phải chọn đi tiếp mới có nút chụp.
    if (await p.getByTestId('tiep-tuc-canh-bao').count()) {
      await p.getByTestId('tiep-tuc-canh-bao').click();
      await wait(p, 700);
    }
    await p.getByTestId('nut-chup-bo').click();
    if (i < 5)
      await p
        .getByTestId('o-anh-' + i)
        .first()
        .waitFor();
  }
  // Năm ảnh cùng một cảnh nên ảnh cuối có cảnh báo gần trùng.
  await wait(p, 900);
  if (await btn(p, 'Tiếp tục đo').count()) await btn(p, 'Tiếp tục đo').click();
  await btn(p, 'Khoanh thủ công').or(btn(p, 'Sai')).last().waitFor({ timeout: 20000 });
  if (!(await p.getByTestId('ve-vien-moi').count())) {
    // Nút chân màn bỏ qua lần bấm thứ hai trong 350 ms, kể cả khi nút đã đổi sang bước sau.
    await wait(p, 400);
    if (await btn(p, 'Sai').count()) await btn(p, 'Sai').click();
    await wait(p, 400);
    if (!(await p.getByTestId('ve-vien-moi').count()))
      await btn(p, (await btn(p, 'Chỉnh đường viền').count()) ? 'Chỉnh đường viền' : 'Khoanh thủ công').click();
  }
  await ve(p, 0.5, 0.5, 0.3);
  await btn(p, 'Lưu đường viền').click();
  for (let k = 0; k < 12 && !(await btn(p, 'Khoanh vùng mô trên ảnh').count()); k++) {
    for (const t of ['Đạt', 'Bỏ qua', 'Xác nhận đường viền', 'Tiếp tục', 'Đúng', 'Tiếp'])
      if ((await btn(p, t).count()) && (await btn(p, t).isEnabled())) {
        await btn(p, t).click();
        break;
      }
    await wait(p, 900);
  }
  await btn(p, 'Khoanh vùng mô trên ảnh').click();
  await wait(p);
}
async function ve(p, cx, cy, r) {
  const o = id(p, 've-vien-moi');
  await o.scrollIntoViewIfNeeded();
  const b = await o.boundingBox();
  for (let k = 0; k <= 32; k++) {
    const a = (k * Math.PI) / 16;
    await p.mouse.move(b.x + b.width * (cx + r * Math.cos(a)), b.y + b.height * (cy + r * Math.sin(a)));
    if (!k) await p.mouse.down();
  }
  await p.mouse.up();
  await wait(p, 700);
}
async function cham(p, x, y, lech = 0) {
  const o = id(p, 've-vien-moi');
  await o.scrollIntoViewIfNeeded();
  const b = await o.boundingBox(),
    px = b.x + b.width * x,
    py = b.y + b.height * y;
  await p.mouse.move(px, py);
  await p.mouse.down();
  if (lech) await p.mouse.move(px + lech, py, { steps: 3 });
  await p.mouse.up();
  await wait(p, 900);
}

async function nhomCham(s) {
  const { p, rec } = s;
  await toiVungMo(s);
  await chup(p, '1-chon-mo');
  await id(p, 'loai-mo-granulation').click();
  await wait(p);
  rec(
    'VM-01',
    'Chọn loại mô xong: câu nhắc nêu cả chạm và khoanh, chưa có vùng',
    /Chạm hoặc khoanh/.test(await nhac(p)) && !(await vung(p)).length,
    await nhac(p),
  );
  rec('VM-02', 'Chưa có vùng thì chưa bấm được Xong', !(await btn(p, 'Xong').isEnabled()));
  await cham(p, 0.04, 0.04);
  rec(
    'VM-03',
    'Chạm ngoài viền vết: nhắc, không tô',
    /bên\strong\sviền/.test(await nhac(p)) && !(await vung(p)).length,
    await nhac(p),
  );
  await cham(p, 0.5, 0.5, 5);
  await chup(p, '2-cham');
  let v = await vung(p);
  rec(
    'VM-04',
    'Chạm vào mô, tay xê dịch 5 px: tô một vùng, nguồn là chạm',
    v.length === 1 && v[0].source === 'tap',
    JSON.stringify(v).slice(0, 200) + (await nhac(p)),
  );
  rec(
    'VM-05',
    'Vùng tô nằm trong viền đã khoanh',
    v[0]?.polygon.every(([x, y]) => Math.hypot(x - 0.5, y - 0.5) < 0.32),
    JSON.stringify(v[0]?.polygon),
  );
  await cham(p, 0.5, 0.5);
  rec(
    'VM-06',
    'Chạm lại đúng chỗ đã tô: không thêm vùng',
    (await vung(p)).length === 1 && /đã được tô/.test(await nhac(p)),
    await nhac(p),
  );
  await id(p, 'loai-mo-slough').click();
  await cham(p, 0.5, 0.5);
  rec(
    'VM-07',
    'Đổi sang loại mô khác rồi chạm vào vùng đã gán: cùng màu: nhắc khoanh, không chiếm cả vùng',
    /giống Mô hạt/.test(await nhac(p)) && (await vung(p)).length === 1,
    await nhac(p),
  );
  await id(p, 'hoan-tac-cac-vung').click();
  await wait(p, 900);
  rec('VM-08', 'Hoàn tác bỏ vùng vừa tô', !(await vung(p)).length, JSON.stringify(await vung(p)));
  await id(p, 'lam-lai-cac-vung').click();
  await wait(p, 900);
  await chup(p, '3-lam-lai');
  rec('VM-09', 'Làm lại khôi phục vùng', (await vung(p)).length === 1);
  await btn(p, 'Xong').click();
  await wait(p, 1200);
  rec('VM-30', 'Xong về thẳng phiếu đánh giá', !(await vis(p.getByTestId('khung-vung-mo')).count()));
}
async function nhomVe(s) {
  const { p, rec } = s;
  await toiVungMo(s);
  await id(p, 'loai-mo-granulation').click();
  await wait(p);
  await ve(p, 0.4, 0.5, 0.07);
  rec(
    'VM-10',
    'Di tay khép nét: thêm vùng nguồn vẽ tay, ở lại công cụ',
    (await vung(p))[0]?.source === 'draw' && (await vis(p.getByTestId('ve-vien-moi')).count()) === 1,
    JSON.stringify(await vung(p)).slice(0, 200),
  );
  await ve(p, 0.62, 0.5, 0.06);
  rec('VM-11', 'Nét cùng loại mô, tách rời: vùng thứ hai', (await vung(p)).length === 2);
  await ve(p, 0.51, 0.5, 0.08);
  const v = await vung(p);
  rec(
    'VM-12',
    'Nét bắc qua hai vùng cùng loại: nối thành một',
    v.length === 1 && v[0].source === 'draw',
    JSON.stringify(v.map((r) => [r.id, r.source])),
  );
  await id(p, 'loai-mo-slough').click();
  await ve(p, 0.5, 0.32, 0.05);
  rec(
    'VM-13',
    'Đổi loại mô ngay trên màn: vùng riêng của loại mới',
    (await vung(p)).map((r) => r.tissue).join() === 'granulation,slough',
    JSON.stringify((await vung(p)).map((r) => r.tissue)),
  );
}
async function nhomKetHop(s) {
  const { p, rec, go } = s;
  await toiVungMo(s);
  await id(p, 'loai-mo-granulation').click();
  await wait(p);
  await cham(p, 0.5, 0.5);
  // Máy bận thì tính vùng và tự lưu nháp lâu hơn thời gian chờ cố định trong cham().
  for (let k = 0; k < 20 && !(await vung(p)).length; k++) await wait(p, 250);
  const [a] = await vung(p),
    xa = a.polygon.reduce((m, q) => (q[0] > m[0] ? q : m));
  await ve(p, Math.min(xa[0], 0.85), xa[1], 0.06);
  await chup(p, '4-noi');
  let v = await vung(p);
  rec(
    'VM-14',
    'Chạm rồi vẽ thêm ở rìa: một vùng, giữ mã, nguồn chạm và vẽ',
    v.length === 1 && v[0].id === a.id && v[0].source === 'mixed',
    JSON.stringify(v.map((r) => [r.id, r.source])),
  );
  await moSua(p, 1);
  await chup(p, '5-sua');
  const xn = btn(p, 'Xác nhận vùng 1');
  await btn(p, 'Sửa một đoạn').click();
  await wait(p);
  const nut = vis(p.locator('[aria-label$="điểm 1"], [aria-label="Điểm viền 1"]')).first(),
    b = await nut.boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.mouse.move(b.x + b.width / 2 - 14, b.y + b.height / 2 + 6, { steps: 5 });
  await p.mouse.up();
  await wait(p);
  await xn.click();
  await wait(p, 900);
  v = await vung(p);
  rec(
    'VM-15',
    'Kéo điểm rồi xác nhận: ghi là bác sĩ đã sửa, giữ nguồn',
    v[0]?.edited === true && v[0].source === 'mixed',
    JSON.stringify([v[0]?.source, v[0]?.edited]),
  );
  await go('/guided-capture?woundId=w-1', 2500);
  rec(
    'VM-16',
    'Tải lại trang: nháp giữ vùng, nguồn và dấu đã sửa',
    JSON.stringify(await vung(p)) === JSON.stringify(v),
  );
}
const dienTich = (r) =>
  [r.polygon, ...(r.holes ?? [])].reduce(
    (n, g, k) =>
      n +
      ((k ? -1 : 1) *
        Math.abs(
          g.reduce((m, q, i) => {
            const t = g[(i + 1) % g.length];
            return m + q[0] * t[1] - t[0] * q[1];
          }, 0),
        )) /
        2,
    0,
  );
/** Nét hở từ điểm đầu tới điểm cuối. */
async function vach(p, x0, y0, x1, y1) {
  const b = await id(p, 've-vien-moi').boundingBox();
  await p.mouse.move(b.x + b.width * x0, b.y + b.height * y0);
  await p.mouse.down();
  await p.mouse.move(b.x + b.width * x1, b.y + b.height * y1, { steps: 14 });
  await p.mouse.up();
  await wait(p, 1000);
}
async function nhomChong(s) {
  const { p, rec, go } = s;
  await toiVungMo(s);
  await id(p, 'loai-mo-granulation').click();
  await wait(p);
  await cham(p, 0.5, 0.5);
  // Nháp ghi chậm khi máy tải nặng: chờ vùng đầu có trong máy, không chờ theo giờ.
  for (let i = 0; i < 40 && !(await vung(p)).length; i++) await wait(p, 150);
  const [a] = await vung(p);
  await id(p, 'loai-mo-slough').click();
  await ve(p, 0.47, 0.55, 0.05);
  await chup(p, '7-dao-nho');
  let v = await vung(p);
  rec(
    'VM-18',
    'Vẽ mô nhỏ bên trong mô lớn: mô lớn được khoét, không cộng trùng',
    v.length === 2 && v[0].holes?.length === 1 && Math.abs(dienTich(v[0]) + dienTich(v[1]) - dienTich(a)) < 0.001,
    JSON.stringify(v.map((r) => [r.tissue, r.holes?.length, dienTich(r)])),
  );
  await id(p, 'loai-mo-necrotic').click();
  await ve(p, 0.36, 0.5, 0.07);
  v = await vung(p);
  rec(
    'VM-19',
    'Vẽ đè một phần: vùng mới cắt vùng cũ',
    v.length === 3 && dienTich(v[0]) < dienTich(a) - dienTich(v[1]) - 0.002,
    JSON.stringify(v.map((r) => [r.tissue, dienTich(r)])),
  );
  await id(p, 'loai-mo-tissue_unknown').click();
  await ve(p, 0.6, 0.4, 0.04);
  v = await vung(p);
  rec(
    'VM-20',
    'Khác / không rõ là một lựa chọn riêng',
    v.at(-1).tissue === 'tissue_unknown',
    JSON.stringify(v.map((r) => r.tissue)),
  );
  await id(p, 'loai-mo-epithelial').click();
  await id(p, 'to-phan-con-lai').click();
  await wait(p, 900);
  v = await vung(p);
  await chup(p, '8-con-lai');
  rec(
    'VM-21',
    'Tô phần còn lại: gán biểu mô cho chỗ chưa gán, nguồn riêng',
    v.some((r) => r.tissue === 'epithelial' && r.source === 'rest'),
    JSON.stringify(v.map((r) => [r.tissue, r.source])),
  );
  const t = (await vis(p.getByRole('radio')).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).join(
    ' · ',
  );
  const tong = (t.match(/(\d+)%/g) ?? []).reduce((n, x) => n + parseInt(x, 10), 0);
  rec(
    'VM-22',
    'Tỷ lệ trên chấm mô: gần như đã gán hết, có Khác / không rõ',
    tong >= 97 && tong <= 102 && /Khác \/ không rõ, /.test(t),
    t,
  );
  await moSua(p, 1);
  await id(p, 'mo-lan').click();
  await chup(p, '10-mo-lan');
  await btn(p, 'Xác nhận vùng 1').click();
  await wait(p, 900);
  rec(
    'VM-23',
    'Đánh dấu mô lẫn: lưu trên vùng, không đổi hình',
    (await vung(p))[0].blend === true && (await vung(p))[0].holes?.length === v[0].holes?.length,
    JSON.stringify((await vung(p))[0]).slice(0, 200),
  );
  const cu = await vung(p);
  await go('/guided-capture?woundId=w-1', 2500);
  rec('VM-24', 'Tải lại trang: giữ lỗ và dấu mô lẫn', JSON.stringify(await vung(p)) === JSON.stringify(cu));
}
async function nhomVach(s) {
  const { p, rec } = s;
  await toiVungMo(s);
  await id(p, 'loai-mo-granulation').click();
  await wait(p);
  await cham(p, 0.5, 0.42);
  const [a] = await vung(p);
  rec(
    'VM-25',
    'Sau khi chạm: chạm hoặc khoanh tiếp, hoặc tô nốt phần còn lại',
    /Tô nốt|vạch một nét/.test(await nhac(p)),
    await nhac(p),
  );
  await vach(p, 0.12, 0.55, 0.88, 0.55);
  await chup(p, '11-vach');
  let v = await vung(p);
  rec(
    'VM-26',
    'Vạch ngang sau khi chạm: tô lại, dừng ở vạch',
    v.length === 1 && dienTich(v[0]) < 0.8 * dienTich(a) && Math.max(...v[0].polygon.map((q) => q[1])) < 0.57,
    JSON.stringify([dienTich(a), v.map(dienTich)]),
  );
  await id(p, 'loai-mo-slough').click();
  await cham(p, 0.5, 0.65);
  v = await vung(p);
  rec(
    'VM-27',
    'Chạm phía bên kia vạch: loại mô khác, cùng màu vẫn tách được',
    v.length === 2 && Math.min(...v[1].polygon.map((q) => q[1])) > 0.53,
    JSON.stringify(v.map((r) => [r.tissue, dienTich(r)])),
  );
  await id(p, 'tay').click();
  await wait(p);
  rec(
    'VM-28',
    'Chuyển sang Tẩy bỏ vạch chặn, vùng đã tô không đổi',
    JSON.stringify(await vung(p)) === JSON.stringify(v),
  );
  await id(p, 'loai-mo-slough').click();
  await id(p, 'phong-to').click();
  await wait(p);
  await chup(p, '12-phong');
  const khung = await p.getByTestId('vung-anh-chung').last().boundingBox(),
    anh = await id(p, 'khung-vung-mo').boundingBox();
  rec('VM-29', 'Phóng to ngay trong công cụ', anh.width > 1.8 * khung.width, JSON.stringify([khung.width, anh.width]));
}
async function nhomNho(s) {
  const { p, rec } = s;
  await toiVungMo(s);
  await p.setViewportSize({ width: 320, height: 640 });
  await wait(p);
  await id(p, 'loai-mo-granulation').click();
  await cham(p, 0.5, 0.5);
  await chup(p, '6-man-320');
  rec(
    'VM-17',
    'Màn 320 px: tô được, không tràn ngang',
    (await vung(p)).length === 1 && (await p.evaluate(() => document.documentElement.scrollWidth <= 320)),
    await nhac(p),
  );
}
/** Di cọ tẩy qua các điểm. */
async function xoa(p, ...diem) {
  const b = await id(p, 've-vien-moi').boundingBox(),
    at = ([x, y]) => [b.x + b.width * x, b.y + b.height * y];
  await p.mouse.move(...at(diem[0]));
  await p.mouse.down();
  for (const d of diem.slice(1)) await p.mouse.move(...at(d), { steps: 10 });
  await p.mouse.up();
  await wait(p, 900);
}
const tongDienTich = (v) => v.reduce((n, r) => n + dienTich(r), 0);
async function nhomTay(s) {
  const { p, rec } = s;
  await toiVungMo(s);
  await id(p, 'loai-mo-granulation').click();
  await wait(p);
  await ve(p, 0.5, 0.5, 0.2);
  const dau = await vung(p);
  await id(p, 'tay').click();
  await wait(p);
  rec(
    'VM-31',
    'Bật Tẩy: nhắc xoa, chỉ Tẩy được chọn',
    /Xoa để tẩy/.test(await nhac(p)) && (await vis(p.getByRole('radio', { checked: true })).count()) === 1,
    await nhac(p),
  );
  await xoa(p, [0.72, 0.5], [0.62, 0.5]);
  let v = await vung(p);
  await chup(p, '13-tay');
  rec(
    'VM-32',
    'Xoa mép vùng: bớt đúng một phần, ghi là đã sửa',
    v.length === 1 &&
      dienTich(v[0]) < dienTich(dau[0]) - 0.002 &&
      dienTich(v[0]) > 0.6 * dienTich(dau[0]) &&
      v[0].edited === true,
    JSON.stringify([tongDienTich(dau), tongDienTich(v)]),
  );
  await id(p, 'hoan-tac-cac-vung').click();
  await wait(p, 900);
  rec(
    'VM-33',
    'Hoàn tác lấy lại phần vừa tẩy',
    JSON.stringify(await vung(p)) === JSON.stringify(dau),
    JSON.stringify([dau, await vung(p)]),
  );
  await cham(p, 0.5, 0.5);
  v = await vung(p);
  await chup(p, '14-cham-tay');
  rec(
    'VM-34',
    'Chạm chỉ mất một chấm, có nút xóa cả vùng',
    v.length === 1 && dienTich(v[0]) > 0.9 * dienTich(dau[0]) && /Xóa cả vùng Mô hạt/.test(await nhac(p)),
    await nhac(p),
  );
  await id(p, 'xoa-ca-vung').click();
  await wait(p, 900);
  rec('VM-35', 'Xóa cả vùng theo nút trên ảnh', !(await vung(p)).length, JSON.stringify(await vung(p)));
  await id(p, 'hoan-tac-cac-vung').click();
  await wait(p, 900);
  rec('VM-36', 'Hoàn tác khôi phục vùng vừa xóa', (await vung(p)).length === 1);
}
/** Trên Android mỗi svg là một bitmap bằng cỡ của nó. Lớn hơn khung nhìn khi phóng 4× thì ứng dụng tắt. */
async function nhomPhong(s) {
  const { p, rec } = s;
  await toiVungMo(s);
  await id(p, 'loai-mo-granulation').click();
  await wait(p);
  for (const muc of [1, 2, 4]) {
    if (muc > 1) await btn(p, `Phóng ${muc}×`).click();
    await wait(p, 400);
    const o = await id(p, 've-vien-moi').boundingBox();
    // Khung ảnh có thể rộng ra khi bắt đầu phóng, nên suy từ cỡ ảnh đang phóng. Tâm khung lấy theo lớp nét vẽ.
    const lop = await id(p, 'lop-net-ve').boundingBox();
    const khung = { x: lop.x, y: lop.y, width: o.width / muc, height: o.height / muc };
    const x = khung.x + khung.width * 0.5,
      y = khung.y + khung.height * 0.5;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 24, y + 12, { steps: 4 });
    const lup = await id(p, 'kinh-lup').count();
    const lon = await p.evaluate(() =>
      [...document.querySelectorAll('svg')]
        .map((e) => e.getBoundingClientRect())
        .reduce((m, r) => (r.width * r.height > m[0] * m[1] ? [r.width, r.height] : m), [0, 0])
        .map(Math.round),
    );
    await chup(p, `phong-${muc}`);
    await p.mouse.up();
    await wait(p, 700);
    rec(
      `VM-4${muc}`,
      `Tô ở ${muc}×: có kính lúp, không lớp nét vẽ nào lớn hơn khung`,
      lup > 0 && (muc === 1 || o.width > lop.width * 1.5) && lon[0] <= khung.width + 2 && lon[1] <= khung.height + 2,
      JSON.stringify({ khung: [khung.width, khung.height].map(Math.round), anh: Math.round(o.width), lon }),
    );
  }
}
chay({
  web,
  only,
  out,
  groups: [
    ['cham', 'doctor', nhomCham],
    ['ve-tay', 'doctor', nhomVe],
    ['ket-hop', 'doctor', nhomKetHop],
    ['chong', 'doctor', nhomChong],
    ['vach', 'doctor', nhomVach],
    ['tay', 'doctor', nhomTay],
    ['man-nho', 'doctor', nhomNho],
    ['phong', 'doctor', nhomPhong],
  ],
});
