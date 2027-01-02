// node scripts/kiem-thu/kiem-thu-buong-chup.cjs <thư mục web tĩnh> [nhóm,...] [thư mục ảnh lỗi]
// Tự chụp khi cảnh thay đổi giữa chừng, nhắc trùng góc đường khoanh tay khi không nhận ra vết, chạm vào vết để tìm viền.
const { chay, id, btn, wait, body } = require('../chung/lib-kiem-thu.cjs');
const { lapCamera, canh } = require('../chung/lib-camera-gia.cjs');
const [, , web, only, out] = process.argv;

const chu = async (p) => (await id(p, 'huong-dan-chup').innerText()).replace(/\s+/g, ' ');
const dem = /Hãy giữ yên. Tự chụp sau [123] giây/;
const coAnh = (p, n) =>
  p
    .getByTestId('o-anh-' + n)
    .count()
    .then((k) => k > 0);
/** Tự hỏi lại thay cho waitForFunction vì đồng hồ của trang là đồng hồ giả. */
const choDem = async (p, t = 12000) => {
  for (const het = Date.now() + t; Date.now() < het; await wait(p, 100)) if (dem.test(await chu(p))) return true;
  return false;
};
const choAnh = (p, n, t = 12000) =>
  p
    .getByTestId('o-anh-' + n)
    .first()
    .waitFor({ timeout: t })
    .then(
      () => true,
      () => false,
    );

async function vao({ p, go }, dau) {
  await lapCamera(p, dau);
  await p.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
  await go('/guided-capture?woundId=w-1');
  await require('../chung/mo-buong-chup.cjs')(p);
  await id(p, 'huong-dan-chup').waitFor();
}
/** Ảnh 1 là góc nghiêng, máy chỉ tự chụp sau khi bác sĩ xác nhận góc. */
const xacNhanGoc = async (p) => {
  await id(p, 'xac-nhan-goc').click();
  await wait(p, 200);
};
/** Theo dõi liên tục, trả true nếu trong khoảng này không có ảnh nào. */
async function khongChup(p, n, t) {
  const het = Date.now() + t;
  while (Date.now() < het) {
    if (await coAnh(p, n)) return false;
    await wait(p, 200);
  }
  return true;
}
const chupTay = async (p, n) => {
  // Ảnh trước có cảnh báo thì phải chọn đi tiếp mới có nút chụp.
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
  // Ảnh cuối có cảnh báo thì máy dừng ở bộ ảnh để bác sĩ chọn, chưa sang bước đo.
  if (n === 5 && (await btn(p, 'Tiếp tục đo').count())) {
    await btn(p, 'Tiếp tục đo').click();
    await wait(p, 600);
  }
};

/** Chạm một điểm theo tỉ lệ 0..1 của phần tử. */
const cham = async (p, ten, x, y) => {
  const o = await id(p, ten).boundingBox();
  await p.mouse.click(o.x + o.width * x, o.y + o.height * y);
};
const hoi = async (p, xem, t = 6000) => {
  for (const het = Date.now() + t; Date.now() < het; await wait(p, 100)) if (await xem()) return true;
  return false;
};
const choNhac = (p, mau) => hoi(p, async () => mau.test(await chu(p)));
const choChu = (p, mau) => hoi(p, async () => mau.test(await body(p)));
/** Tâm của đa giác viền đầu tiên, theo tỉ lệ khung. null khi không có viền. */
const tamVien = (p, ten) =>
  p.evaluate((ten) => {
    const khung = [...document.querySelectorAll(`[data-testid="${ten}"]`)].find((e) => e.checkVisibility());
    const v = khung?.querySelector('polygon')?.getBoundingClientRect(),
      k = khung?.getBoundingClientRect();
    return v
      ? { x: (v.x + v.width / 2 - k.x) / k.width, y: (v.y + v.height / 2 - k.y) / k.height, rong: v.width / k.width }
      : null;
  }, ten);
/** Tâm khung lấy nét, theo tỉ lệ khung camera. */
const tamNet = async (p) => {
  const n = await id(p, 'vong-lay-net')
      .boundingBox()
      .catch(() => null),
    k = await id(p, 'khung-camera').boundingBox();
  return n ? { x: (n.x + n.width / 2 - k.x) / k.width, y: (n.y + n.height / 2 - k.y) / k.height } : null;
};
const shots = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2')).captureDrafts.at(-1).shots);
const trong = ([x, y], h) =>
  h.reduce((s, [a, b], i) => {
    const [c, d] = h[(i + h.length - 1) % h.length];
    return b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a ? !s : s;
  }, false);

const groups = [
  [
    'tem',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      await vao(s, { tem: false, nghieng: 25 });
      // Chỉ đếm 1 giây nên bỏ tem ngay trong trang, không chờ kịch bản đọc chữ xong.
      await p.evaluate((mau) => {
        const nhip = setInterval(() => {
          if (!new RegExp(mau).test(document.body.innerText.replace(/\s+/g, ' '))) return;
          clearInterval(nhip);
          window.__daDem = true;
          Object.assign(window.__canh, { tem: false });
        }, 30);
      }, dem.source);
      await canh(p, { tem: true });
      await xacNhanGoc(p);
      const daDem = await p
        .waitForFunction(() => window.__daDem, null, { timeout: 12000 })
        .then(() => true)
        .catch(() => false);
      rec('BC-01', 'Đủ tem và giữ yên thì bắt đầu đếm', daDem, await body(p));
      await canh(p, { tem: false });
      rec('BC-02', 'Mất tem khi đang đếm thì không chụp', await khongChup(p, 1, 5000));
      rec(
        'BC-03',
        'Mất tem thì ngừng đếm và nhắc đưa tem vào',
        !dem.test(await chu(p)) && /tem/i.test(await body(p)),
        await chu(p),
      );
      await canh(p, { tem: true });
      const tu = Date.now();
      rec(
        'BC-04',
        'Thấy lại tem thì đếm lại từ đầu rồi chụp',
        (await choAnh(p, 1)) && Date.now() - tu >= 900,
        `${Date.now() - tu} ms`,
      );
    },
  ],
  [
    'rung',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      await vao(s, { rung: 40, nghieng: 25 });
      rec('BC-05', 'Rung tay liên tục thì không tự chụp', await khongChup(p, 1, 7000));
      await canh(p, { rung: 0 });
      await xacNhanGoc(p);
      rec('BC-06', 'Hết rung thì tự chụp', await choAnh(p, 1), await chu(p));
    },
  ],
  [
    'sang',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      await vao(s, { loa: true, nghieng: 25 });
      const kin = await khongChup(p, 1, 6000);
      rec('BC-07', 'Lóa giữa khung thì không tự chụp', kin);
      rec('BC-08', 'Lóa thì có lời nhắc về ánh sáng', /lóa|chói|sáng/i.test(await body(p)), await body(p));
      await canh(p, { loa: false, toi: true });
      rec('BC-09', 'Quá tối thì không tự chụp', await khongChup(p, 1, 5000));
      await canh(p, { toi: false });
      await xacNhanGoc(p);
      rec('BC-10', 'Đủ sáng trở lại thì tự chụp', await choAnh(p, 1), await chu(p));
    },
  ],
  [
    'cham',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      await vao(s, { cham: 350, nghieng: 25 });
      await xacNhanGoc(p);
      rec('BC-11', 'Mỗi khung mất thêm 350 ms vẫn tự chụp được', await choAnh(p, 1, 25000), await chu(p));
    },
  ],
  [
    'ratcham',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      await vao(s, { cham: 1000 });
      rec('BC-12', 'Mỗi khung mất hơn 1 giây thì không tự chụp trên khung cũ', await khongChup(p, 1, 8000));
      await chupTay(p, 1);
      rec('BC-13', 'Máy rất chậm vẫn chụp tay được', await coAnh(p, 1));
    },
  ],
  [
    'roi-app',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      await vao(s, { tem: false, nghieng: 25 });
      await canh(p, { tem: true });
      await xacNhanGoc(p);
      if (!(await choDem(p))) throw new Error('Không bắt đầu đếm');
      const an = (v) =>
        p.evaluate((v) => {
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));
        }, v);
      await an('hidden');
      rec('BC-14', 'Chuyển ứng dụng khi đang đếm thì không chụp', await khongChup(p, 1, 4000));
      await an('visible');
      rec('BC-15', 'Quay lại không tự chụp khi chưa bấm tiếp tục', await khongChup(p, 1, 5000));
      await btn(p, 'Bật tự chụp').click();
      // Rời ứng dụng thì góc có thể đã đổi, nên phải xác nhận lại.
      await xacNhanGoc(p);
      rec('BC-16', 'Bấm tiếp tục, xác nhận lại góc thì tự chụp', await choAnh(p, 1), await chu(p));
    },
  ],
  [
    'goc',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      await vao(s, { nghieng: 25 });
      await wait(p, 800);
      await chupTay(p, 1);
      await chupTay(p, 2);
      rec(
        'BC-17',
        'Chụp lại đúng cảnh cũ thì báo gần trùng',
        /Ảnh 2 gần trùng ảnh 1/.test(await body(p)),
        await body(p),
      );
      await canh(p, { nghieng: 0 });
      await wait(p, 1200);
      await chupTay(p, 3);
      rec('BC-35', 'Ảnh chính diện ở vị trí 3, chụp thẳng thì không nhắc', !/Ảnh 3/.test(await body(p)), await body(p));
      await canh(p, { nghieng: 25, dx: 40 });
      await wait(p, 1200);
      await chupTay(p, 4);
      rec('BC-19', 'Nghiêng 25° thì không báo trùng góc', !/gần trùng|gần giống/i.test(await body(p)), await body(p));
      await canh(p, { dx: -90, dy: 60, nghieng: 0 });
      await wait(p, 1200);
      await id(p, 'nut-chup-bo').click();
      rec(
        'BC-18',
        'Chỉ dịch máy mà không nghiêng thì báo góc gần giống',
        await choChu(p, /Ảnh 5 có góc gần giống ảnh 3/),
        await body(p),
      );
    },
  ],
  [
    'truoc-chinh-dien',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      await vao(s, { nghieng: 25 });
      await wait(p, 800);
      await chupTay(p, 1);
      await canh(p, { nghieng: 32, dx: 100, dy: -100 });
      await wait(p, 1000);
      // Lóa đúng lúc bấm, sau lần kiểm khung xem cuối cùng.
      await p.evaluate(() =>
        window.addEventListener('pointerdown', () => Object.assign(window.__canh, { loa: 260 }), {
          capture: true,
          once: true,
        }),
      );
      await chupTay(p, 2);
      await canh(p, { loa: false, nghieng: 0, dx: 0, dy: 0 });
      await btn(p, 'Tiếp tục ảnh 3').click();
      const nhac = async () =>
        (await p.getByTestId('truoc-anh-chinh').count()) ? (await id(p, 'truoc-anh-chinh').innerText()).trim() : '';
      rec(
        'BC-36',
        'Ảnh 2 bị lóa thì trước ảnh chính diện nhắc đúng một việc cần chỉnh',
        await hoi(p, async () => /Ảnh trước bị lóa/.test(await nhac())),
        await body(p),
      );
      if (out) await p.screenshot({ path: out + '/truoc-anh-chinh.png' });
      // Nút này nằm đúng chỗ nút vừa bấm, có khoảng chặn chạm đúp.
      await wait(p, 700);
      if (await btn(p, 'Bật tự chụp').count()) await btn(p, 'Bật tự chụp').click();
      rec('BC-37', 'Đang nhắc thì chưa tự chụp', await khongChup(p, 3, 3500));
      rec(
        'BC-38',
        'Hết lời nhắc thì tự chụp ảnh chính diện, không cần xác nhận góc',
        (await choAnh(p, 3, 15000)) && !(await nhac()),
        await body(p),
      );
      await wait(p, 900);
      const views = (await shots(p)).map((x) => x.capture.framing.view).join();
      rec('BC-39', 'Góc chụp lưu theo thứ tự trái, phải, chính diện', views === '1,2,0', views);
    },
  ],
  [
    'khong-vet',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      await vao(s, { vet: false });
      await wait(p, 2500);
      rec(
        'BC-20',
        'Da không có vết: trên khung ngắm chỉ có dấu tem',
        (await p.locator('[data-testid="khung-camera"] polygon').count()) ===
          (await p.locator('[data-testid="lop-chi-dan"] polygon').count()),
      );
      for (let n = 1; n <= 5; n++) await chupTay(p, n);
      const ve = p.getByTestId('ve-vien-moi').or(btn(p, 'Khoanh thủ công')).first();
      rec(
        'BC-21',
        'Không nhận ra vết thì mở được đường khoanh tay',
        await ve.waitFor({ timeout: 8000 }).then(
          () => true,
          () => false,
        ),
        await body(p),
      );
      const im = await p.evaluate(
        () => JSON.parse(localStorage.getItem('plasmapro.demo.v2')).captureDrafts.at(-1).shots,
      );
      rec(
        'BC-22',
        'Cả 5 ảnh không lưu viền giả',
        im.length === 5 && im.every((x) => !x.capture.wound),
        JSON.stringify(im.map((x) => x.capture.wound?.detector)),
      );
    },
  ],
  [
    'cham-vet',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      // Điểm chạm chỉ dùng cho ảnh sắp chụp, nên chạm trước ảnh chính diện.
      await vao(s, { nghieng: 25 });
      await wait(p, 800);
      await chupTay(p, 1);
      await canh(p, { nghieng: 32 });
      await wait(p, 800);
      await chupTay(p, 2);
      await canh(p, { nghieng: 0 });
      await wait(p, 1200);
      if (await btn(p, 'Tạm dừng tự chụp').count()) await btn(p, 'Tạm dừng tự chụp').click();
      rec(
        'BC-23',
        'Khung ngắm nhận chạm, trình đọc màn hình đọc được cách dùng',
        /tìm viền/i.test(await id(p, 'lop-cham-vet').getAttribute('aria-label')),
      );
      await cham(p, 'lop-cham-vet', 0.5, 0.5);
      rec(
        'BC-24',
        'Chạm vào vết thì hiện khung lấy nét và bám theo vết',
        await id(p, 'vong-lay-net')
          .waitFor({ timeout: 6000 })
          .then(
            () => true,
            () => false,
          ),
      );
      const truoc = await tamNet(p);
      await canh(p, { dx: -120 });
      await wait(p, 2000);
      const sau = await tamNet(p);
      rec(
        'BC-25',
        'Dịch máy thì khung lấy nét đi theo vết',
        !!truoc && !!sau && Math.abs(Math.abs(sau.x - truoc.x) - 120 / 900) < 0.04,
        JSON.stringify({ truoc, sau }),
      );
      // Khung xem trên máy tính lật gương còn ảnh thì không. Giữ vết lệch một bên để lộ lỗi đổi tọa độ.
      for (let n = 3; n <= 5; n++) await chupTay(p, n);
      const anh = await shots(p);
      rec(
        'BC-26',
        'Ảnh chụp giữ điểm chạm đúng bên, viền chứa điểm đó',
        !!anh[2].target &&
          anh[2].target[0] < 0.44 &&
          anh[2].capture.wound?.detector === 'tap_lab_v1' &&
          trong(anh[2].target, anh[2].capture.wound.hull),
        JSON.stringify([anh[2].target, anh[2].capture.wound?.detector]),
      );
      rec(
        'BC-27',
        'Màn Viền và diện tích đưa viền ra để xác nhận',
        await choChu(p, /Đường viền đã đúng bờ vết chưa\?/),
        await body(p),
      );
      await id(p, 'anh-duong-vien').scrollIntoViewIfNeeded();
      await cham(p, 'anh-duong-vien', 0.06, 0.94);
      rec(
        'BC-28',
        'Chạm vào da thì báo và giữ viền cũ',
        (await choChu(p, /Vẫn giữ viền gợi ý cũ/)) && !!(await tamVien(p, 'anh-duong-vien')),
        await body(p),
      );
      await p
        .getByRole('button', { name: /^(Xác nhận|Đúng$)/ })
        .last()
        .click();
      await wait(p, 800);
      rec(
        'BC-29',
        'Xác nhận xong thì chạm ảnh không đổi viền nữa',
        !/chạm vào giữa vết/i.test(await body(p)),
        await body(p),
      );
    },
  ],
  [
    'cham-da',
    'doctor',
    async (s) => {
      const { p, rec } = s;
      await vao(s, { vet: false });
      await btn(p, 'Tạm dừng tự chụp').click();
      await cham(p, 'lop-cham-vet', 0.4, 0.6);
      rec('BC-30', 'Chạm vào da không có vết thì báo chưa thấy bờ', await choNhac(p, /Chưa thấy bờ rõ/), await chu(p));
      rec(
        'BC-31',
        'Lời báo tự tắt, không vẽ viền giả',
        (await hoi(p, async () => !/Chưa thấy bờ rõ/.test(await chu(p)))) &&
          (await p.locator('[data-testid="khung-camera"] polygon').count()) ===
            (await p.locator('[data-testid="lop-chi-dan"] polygon').count()),
      );
      await canh(p, { vet: true });
      for (let n = 1; n <= 5; n++) await chupTay(p, n);
      rec(
        'BC-32',
        'Chưa chạm thì màn viền mời chạm hoặc khoanh',
        await choChu(p, /Chạm vào giữa vết để tìm viền, hoặc khoanh thủ công/),
        await body(p),
      );
      await cham(p, 'anh-duong-vien', 0.5, 0.5);
      rec(
        'BC-33',
        'Chạm vào vết trên ảnh đã chụp thì ra viền gợi ý',
        await choChu(p, /Đường viền đã đúng bờ vết chưa\?/),
        await body(p),
      );
      await wait(p, 1500);
      const dich = (await shots(p))[2].target;
      await p.reload();
      await wait(p, 2500);
      const con = (await shots(p))[2].target;
      rec(
        'BC-34',
        'Tải lại trang vẫn giữ điểm đã chạm',
        !!dich && JSON.stringify(dich) === JSON.stringify(con),
        JSON.stringify({ dich, con }),
      );
    },
  ],
];
chay({ web, only, out, groups });
