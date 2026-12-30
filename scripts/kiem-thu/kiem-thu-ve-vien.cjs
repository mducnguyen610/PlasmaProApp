// Vẽ viền bằng ngón tay: màn không bị kéo theo, ngón thứ hai không xóa nét, nét bị ngắt vẽ tiếp được. Camera giả, bản web tĩnh.
// node scripts/kiem-thu/kiem-thu-ve-vien.cjs <thư mục web> [nhóm: may-vua,may-nho] [thư mục kết quả]
const { wait, id, btn, body, vis, chay } = require('../chung/lib-kiem-thu.cjs');
const { lapCamera } = require('../chung/lib-camera-gia.cjs');
const [web, only, out] = process.argv.slice(2);

// Bản web chặn cuộn bằng touch-action, điện thoại thì không. Bỏ lớp chặn đó để vùng cuộn được thử như trên điện thoại.
const BO_CHAN = '*{touch-action:pan-x pan-y !important}';

/** Các vùng cuộn đang hiện chứa khung ảnh, và khoảng đã cuộn. */
const cuon = (p, khung) =>
  p.evaluate((khung) => {
    const o = [...document.querySelectorAll(`[data-testid="${khung}"]`)].find((e) => e.checkVisibility());
    const kq = [];
    for (let e = o?.parentElement; e; e = e.parentElement)
      if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY))
        kq.push({ top: Math.round(e.scrollTop), con: e.scrollHeight - e.clientHeight });
    return { top: Math.max(0, ...kq.map((k) => k.top)), con: Math.max(0, ...kq.map((k) => k.con)) };
  }, khung);

async function toiVe({ p, go }, width, height) {
  await p.setViewportSize({ width, height });
  await lapCamera(p, {});
  await p.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
  await go('/guided-capture?woundId=w-1');
  await require('../chung/mo-buong-chup.cjs')(p);
  await id(p, 'huong-dan-chup').waitFor();
  for (let n = 1; n <= 5; n++) {
    if (await p.getByTestId('tiep-tuc-canh-bao').count()) {
      await id(p, 'tiep-tuc-canh-bao').click();
      await wait(p, 700);
    }
    if (await btn(p, 'Tạm dừng tự chụp').count()) await btn(p, 'Tạm dừng tự chụp').click();
    await wait(p, 450);
    await id(p, 'nut-chup-bo').click();
    if (n < 5)
      await p
        .getByTestId('o-anh-' + n)
        .first()
        .waitFor();
    await wait(p, 600);
  }
  if (await btn(p, 'Tiếp tục đo').count()) await btn(p, 'Tiếp tục đo').click();
  await btn(p, 'Khoanh thủ công').or(btn(p, 'Chưa đúng')).last().waitFor({ timeout: 20000 });
  await wait(p, 1500);
}
async function moVe(p) {
  for (const t of ['Chưa đúng', 'Khoanh thủ công', 'Vẽ lại', 'Vẽ tự do'])
    if (!(await vis(p.getByTestId('ve-vien-moi')).count()) && (await btn(p, t).count())) {
      await btn(p, t).click();
      await wait(p);
    }
  await id(p, 've-vien-moi').waitFor();
}

const nhom = (width, height) => async (s) => {
  const { p, ctx, rec } = s;
  await toiVe(s, width, height);
  const cdp = await ctx.newCDPSession(p);
  const cham = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const dangVe = async () => (await vis(p.getByTestId('ve-vien-moi')).count()) > 0;
  /** Vẽ cung từ bước `tu` tới bước `den` của vòng 40 bước, trả về khoảng màn bị kéo. */
  const cung = async (tu, den, { ngonHai, ket = 'touchEnd' } = {}) => {
    const b = await id(p, 've-vien-moi').boundingBox();
    const P = (k) => {
      const a = Math.PI + (k * Math.PI) / 20;
      return [b.x + b.width * (0.5 + 0.25 * Math.cos(a)), b.y + b.height * (0.5 + 0.25 * Math.sin(a))];
    };
    let keo = 0;
    await cham('touchStart', [P(tu)]);
    for (let k = tu + 1; k <= den; k++) {
      const them = ngonHai && k >= 15 && k <= 25 ? [[b.x + b.width * 0.9, b.y + b.height * 0.9]] : [];
      if (ngonHai && k === 15) await cham('touchStart', [P(k), ...them]);
      await cham('touchMove', [P(k), ...them]);
      await wait(p, 12);
      keo = Math.max(keo, (await cuon(p, 'khung-vien')).top);
    }
    await cham(ket, []);
    await wait(p, 400);
    return keo;
  };

  await p.addStyleTag({ content: BO_CHAN });
  await moVe(p);
  if (out) await p.screenshot({ path: `${out}/ve-vien-${width}.png` });
  let keo = await cung(0, 40);
  rec('VV-01', 'Vẽ một vòng: màn đứng yên, viền khép', keo === 0 && !(await dangVe()), `kéo ${keo} px`);

  await moVe(p);
  keo = await cung(0, 40, { ngonHai: true });
  rec('VV-02', 'Chạm thêm ngón khi đang vẽ: nét không mất', keo === 0 && !(await dangVe()), `kéo ${keo} px`);

  await moVe(p);
  await cung(0, 22, { ket: 'touchCancel' });
  const ngat = await body(p);
  if (out) await p.screenshot({ path: `${out}/ve-vien-${width}-ngat.png` });
  const cau = await id(p, 'cau-nhac').boundingBox(),
    huy = await btn(p, 'Hủy chỉnh sửa').boundingBox();
  rec('VV-03', 'Nét bị ngắt: giữ phần đã vẽ và nhắc vẽ tiếp', /Hãy vẽ tiếp từ điểm cuối/.test(ngat), ngat);
  const anh = await id(p, 'vung-anh-chung').boundingBox();
  rec(
    'VV-07',
    'Cảnh báo hiện trọn giữa ảnh và nút chân màn',
    cau.y >= anh.y + anh.height - 1 && cau.y + cau.height <= huy.y,
    JSON.stringify([anh, cau, huy]),
  );
  await cung(22, 40);
  rec('VV-04', 'Vẽ tiếp từ điểm cuối thì viền khép', !(await dangVe()));

  await btn(p, 'Sửa một đoạn').click();
  await wait(p);
  const diem = vis(p.locator('[aria-label^="Điểm viền"]'));
  let o = null;
  for (let i = 0; i < (await diem.count()); i++) {
    const b = await diem.nth(i).boundingBox();
    if (!o || b.y > o.y) o = b;
  }
  const x = o.x + o.width / 2,
    y = o.y + o.height / 2;
  // Máy nhỏ thì vùng chạm của các điểm chồng nhau, điểm nằm trên cùng mới là điểm được kéo.
  const ten = await p.evaluate(
    ([x, y]) => document.elementFromPoint(x, y).closest('[aria-label^="Điểm viền"]')?.getAttribute('aria-label'),
    [x, y],
  );
  const keoDiem = vis(p.locator(`[aria-label^="${ten}"]`)).last();
  const dau = (await keoDiem.boundingBox()).y;
  keo = 0;
  await cham('touchStart', [[x, y]]);
  for (let k = 1; k <= 15; k++) {
    await cham('touchMove', [[x, y - k * 4]]);
    await wait(p, 14);
    keo = Math.max(keo, (await cuon(p, 'khung-vien')).top);
  }
  await cham('touchEnd', []);
  await wait(p, 300);
  const di = Math.round(dau - (await keoDiem.boundingBox()).y);
  rec(
    'VV-05',
    'Kéo một điểm lên 60 px: điểm đi đúng, màn đứng yên',
    keo === 0 && Math.abs(di - 60) <= 2,
    `${di}/${keo}`,
  );

  await btn(p, 'Hoàn tác').scrollIntoViewIfNeeded();
  await btn(p, 'Hoàn tác').click({ trial: true });
  await btn(p, 'Lưu đường viền').click();
  for (let k = 0; k < 12 && !(await btn(p, 'Khoanh vùng mô trên ảnh').count()); k++) {
    for (const t of ['Đạt', 'Xác nhận đường viền', 'Tiếp tục', 'Đã đúng', 'Tiếp'])
      if ((await btn(p, t).count()) && (await btn(p, t).isEnabled())) {
        await btn(p, t).click();
        break;
      }
    await wait(p, 900);
  }
  await btn(p, 'Khoanh vùng mô trên ảnh').click();
  await wait(p);
  await id(p, 'loai-mo-granulation').click();
  await wait(p);
  if (out) await p.screenshot({ path: `${out}/ve-vien-${width}-mo.png` });
  const mo = await cuon(p, 've-vien-moi');
  rec('VV-06', 'Màn gán vùng mô khóa cuộn khi tô mà không giấu nút nào', mo.con <= 1, JSON.stringify(mo));

  const khung = await id(p, 've-vien-moi').boundingBox();
  await cham('touchStart', [[khung.x + khung.width / 2, khung.y + khung.height / 2]]);
  await cham('touchEnd', []);
  await wait(p, 1200);
  await id(p, 'menu-gan-nhan').click();
  await wait(p);
  await vis(p.getByRole('button', { name: /^Sửa vùng 1 / })).click();
  await wait(p, 700);
  await btn(p, 'Vẽ lại').click();
  await wait(p);
  if (out) await p.screenshot({ path: `${out}/ve-vien-${width}-sua-mo.png` });
  const sua = await cuon(p, 'khung-vung-mo');
  rec('VV-08', 'Vẽ lại một vùng mô: màn khóa cuộn mà không giấu nút nào', sua.con <= 1, JSON.stringify(sua));
};

chay({
  web,
  only,
  out,
  groups: [
    ['may-vua', 'doctor', nhom(390, 844)],
    ['may-nho', 'doctor', nhom(320, 568)],
  ],
});
