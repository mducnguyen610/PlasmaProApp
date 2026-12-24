// node scripts/kiem-thu-buong-chup.cjs <thư mục web tĩnh> [nhóm,...] [thư mục ảnh lỗi]
// Tự chụp khi cảnh thay đổi giữa chừng, nhắc trùng góc và đường khoanh tay khi không nhận ra vết.
const { chay, id, btn, wait, body } = require('./lib-kiem-thu.cjs');
const { lapCamera, canh } = require('./lib-camera-gia.cjs');
const [, , web, only, out] = process.argv;

const chu = async (p) => (await id(p, 'huong-dan-chup').innerText()).replace(/\s+/g, ' ');
const dem = /Giữ yên · [123] giây/;
const coAnh = (p, n) => p.getByTestId('o-anh-' + n).count().then((k) => k > 0);
/** Tự hỏi lại thay cho waitForFunction vì đồng hồ của trang là đồng hồ giả. */
const choDem = async (p, t = 12000) => {
  for (const het = Date.now() + t; Date.now() < het; await wait(p, 100)) if (dem.test(await chu(p))) return true;
  return false;
};
const choAnh = (p, n, t = 12000) => p.getByTestId('o-anh-' + n).first().waitFor({ timeout: t }).then(() => true, () => false);

async function vao({ p, go }, dau) {
  await lapCamera(p, dau);
  await p.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
  await go('/guided-capture?woundId=w-1');
  await require('./mo-buong-chup.cjs')(p);
  await id(p, 'huong-dan-chup').waitFor();
}
/** Theo dõi liên tục, trả true nếu trong khoảng này không có ảnh nào. */
async function khongChup(p, n, t) {
  const het = Date.now() + t;
  while (Date.now() < het) { if (await coAnh(p, n)) return false; await wait(p, 200); }
  return true;
}
const chupTay = async (p, n) => {
  if (await btn(p, 'Tạm dừng tự chụp').count()) await btn(p, 'Tạm dừng tự chụp').click();
  await wait(p, 450);
  await id(p, 'nut-chup-bo').click();
  if (n < 5) await p.getByTestId('o-anh-' + n).first().waitFor();
  await wait(p, 600);
};

const groups = [
  ['tem', 'doctor', async (s) => {
    const { p, rec } = s;
    await vao(s, { tem: false });
    await canh(p, { tem: true });
    rec('BC-01', 'Đủ tem và giữ yên thì bắt đầu đếm', await choDem(p), await chu(p));
    await canh(p, { tem: false });
    rec('BC-02', 'Mất tem khi đang đếm thì không chụp', await khongChup(p, 1, 5000));
    rec('BC-03', 'Mất tem thì ngừng đếm và nhắc đưa tem vào', !dem.test(await chu(p)) && /tem/i.test(await body(p)), await chu(p));
    await canh(p, { tem: true });
    const tu = Date.now();
    rec('BC-04', 'Thấy lại tem thì đếm lại từ đầu rồi chụp', await choAnh(p, 1) && Date.now() - tu >= 2900, `${Date.now() - tu} ms`);
  }],
  ['rung', 'doctor', async (s) => {
    const { p, rec } = s;
    await vao(s, { rung: 40 });
    rec('BC-05', 'Rung tay liên tục thì không tự chụp', await khongChup(p, 1, 7000));
    await canh(p, { rung: 0 });
    rec('BC-06', 'Hết rung thì tự chụp', await choAnh(p, 1), await chu(p));
  }],
  ['sang', 'doctor', async (s) => {
    const { p, rec } = s;
    await vao(s, { loa: true });
    const kin = await khongChup(p, 1, 6000);
    rec('BC-07', 'Lóa giữa khung thì không tự chụp', kin);
    rec('BC-08', 'Lóa thì có lời nhắc về ánh sáng', /lóa|chói|sáng/i.test(await body(p)), await body(p));
    await canh(p, { loa: false, toi: true });
    rec('BC-09', 'Quá tối thì không tự chụp', await khongChup(p, 1, 5000));
    await canh(p, { toi: false });
    rec('BC-10', 'Đủ sáng trở lại thì tự chụp', await choAnh(p, 1), await chu(p));
  }],
  ['cham', 'doctor', async (s) => {
    const { p, rec } = s;
    await vao(s, { cham: 350 });
    rec('BC-11', 'Mỗi khung mất thêm 350 ms vẫn tự chụp được', await choAnh(p, 1, 25000), await chu(p));
  }],
  ['ratcham', 'doctor', async (s) => {
    const { p, rec } = s;
    await vao(s, { cham: 1000 });
    rec('BC-12', 'Mỗi khung mất hơn 1 giây thì không tự chụp trên khung cũ', await khongChup(p, 1, 8000));
    await chupTay(p, 1);
    rec('BC-13', 'Máy rất chậm vẫn chụp tay được', await coAnh(p, 1));
  }],
  ['roi-app', 'doctor', async (s) => {
    const { p, rec } = s;
    await vao(s, { tem: false });
    await canh(p, { tem: true });
    if (!await choDem(p)) throw new Error('Không bắt đầu đếm');
    const an = (v) => p.evaluate((v) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    }, v);
    await an('hidden');
    rec('BC-14', 'Chuyển ứng dụng khi đang đếm thì không chụp', await khongChup(p, 1, 4000));
    await an('visible');
    rec('BC-15', 'Quay lại không tự chụp khi chưa bấm tiếp tục', await khongChup(p, 1, 5000));
    await btn(p, 'Tiếp tục tự chụp').click();
    rec('BC-16', 'Bấm tiếp tục thì tự chụp', await choAnh(p, 1), await chu(p));
  }],
  ['goc', 'doctor', async (s) => {
    const { p, rec } = s;
    await vao(s);
    await chupTay(p, 1);
    await chupTay(p, 2);
    rec('BC-17', 'Chụp lại đúng cảnh cũ thì báo gần trùng', /Ảnh gần trùng\. Thử góc khác/.test(await body(p)), await body(p));
    await canh(p, { dx: -90, dy: 60 });
    await wait(p, 1200);
    await chupTay(p, 3);
    rec('BC-18', 'Chỉ dịch máy mà không nghiêng thì báo góc gần giống', /Góc gần giống ảnh 1\. Nghiêng máy thêm/.test(await body(p)), await body(p));
    await canh(p, { nghieng: 25 });
    await wait(p, 1200);
    await chupTay(p, 4);
    rec('BC-19', 'Nghiêng 25° thì không báo trùng góc', !/gần trùng|gần giống/i.test(await body(p)), await body(p));
  }],
  ['khong-vet', 'doctor', async (s) => {
    const { p, rec } = s;
    await vao(s, { vet: false });
    await wait(p, 2500);
    rec('BC-20', 'Da không có vết: tem không bị khoanh thành vết', await p.locator('[data-testid="khung-camera"] polygon').count() === 0);
    for (let n = 1; n <= 5; n++) await chupTay(p, n);
    const ve = p.getByTestId('ve-vien-moi').or(btn(p, 'Khoanh thủ công')).first();
    rec('BC-21', 'Không nhận ra vết thì mở được đường khoanh tay', await ve.waitFor({ timeout: 8000 }).then(() => true, () => false), await body(p));
    const im = await p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2')).captureDrafts.at(-1).shots);
    rec('BC-22', 'Cả 5 ảnh không lưu viền giả', im.length === 5 && im.every((x) => !x.capture.wound), JSON.stringify(im.map((x) => x.capture.wound?.detector)));
  }],
];
chay({ web, only, out, groups });
