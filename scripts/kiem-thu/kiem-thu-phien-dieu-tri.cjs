// Phiên điều trị với máy giả lập trên bản web tĩnh: đủ thời gian, dừng, mất kết nối giữa phiên, rời màn, tải lại trang.
// Đồng hồ trình duyệt được đẩy nhanh nên phiên 3 phút chạy trong vài giây. Không thay cho thử với máy thật.
// node scripts/kiem-thu/kiem-thu-phien-dieu-tri.cjs <thư mục web> [nhóm: du-gio,dung,mat-ket-noi,roi-man,tai-lai] [thư mục kết quả]
const { wait, id, btn, store, body, vis, chay } = require('../chung/lib-kiem-thu.cjs');
const [web, only, out] = process.argv.slice(2);
const sessions = async (p) => (await store(p)).sessions.filter((s) => s.source === 'device');
const PREP = '/connect-device?woundId=w-1';

async function nap(p, go) {
  await go(PREP);
  await btn(p, 'Kết nối').click();
  const load = btn(p, 'Nạp phác đồ vào máy');
  await load.waitFor();
  await wait(p, 1500);
  return load;
}
async function batDau({ p, go }) {
  await (await nap(p, go)).click();
  await btn(p, 'Bắt đầu điều trị').waitFor();
  await wait(p, 1000);
  await btn(p, 'Bắt đầu điều trị').click();
  await id(p, 'dung-phien').waitFor();
  await wait(p, 1200);
}
/** Ngắt đường truyền giả lập như khi rút cáp: lấy đối tượng transport từ hook đang chạy trên màn. */
const rutCap = (p) =>
  p.evaluate(() => {
    for (const el of document.querySelectorAll('*')) {
      const key = Object.keys(el).find((x) => x.startsWith('__reactFiber'));
      for (let f = key && el[key]; f; f = f.return)
        for (let h = f.memoizedState; h && typeof h === 'object' && 'next' in h; h = h.next) {
          const t = [h.memoizedState, ...(h.memoizedState?.deps ?? [])].find(
            (x) => x && x.kind === 'simulated' && typeof x.close === 'function',
          );
          if (t) {
            void t.close();
            return true;
          }
        }
    }
    return false;
  });

async function duGio({ p, go, rec }) {
  const load = await nap(p, go);
  await load.dblclick();
  await btn(p, 'Bắt đầu điều trị').waitFor();
  await wait(p, 600);
  rec(
    'DG-01',
    'Bấm nạp hai lần liền: ghi một lần nạp, máy nhận thì tự sang màn chờ máy bắt đầu',
    (await store(p)).deviceLinks.filter((x) => x.patientId === 'p-1' && x.at?.startsWith('2026-12-22')).length === 1 &&
      p.url().includes('/session-monitor'),
    p.url(),
  );
  rec(
    'DG-02',
    'Chưa bấm bắt đầu: nói rõ máy đã nhận và việc phải làm, chưa ghi phiên',
    /Máy đã nhận phác đồ/.test(await body(p)) &&
      /Bấm nút bắt đầu trên máy/.test(await body(p)) &&
      !(await sessions(p)).length,
    await body(p),
  );
  await btn(p, 'Bắt đầu điều trị').click();
  await id(p, 'dung-phien').waitFor();
  await p.clock.runFor(60000);
  await wait(p, 300);
  const clock = await id(p, 'dong-ho-phien').innerText();
  rec(
    'DG-03',
    'Sau một phút: đồng hồ còn khoảng hai phút, có mốc đang thực hiện',
    /0?1:5\d|0?2:0\d/.test(clock) && Object.keys((await store(p)).liveSessions ?? {}).length === 1,
    clock,
  );
  await p.clock.runFor(130000);
  await btn(p, 'Ghi cảm giác sau khi điều trị').waitFor();
  await wait(p);
  const end = await body(p);
  rec(
    'PH-01a',
    'Màn xong phiên: một thông báo nói đã xong và đã ghi, không lặp',
    (end.match(/đã ghi/gi) ?? []).length === 1 && /Đã điều trị xong\. Đã ghi lại/.test(end),
    end,
  );
  const list = await sessions(p),
    s = list[0];
  rec(
    'DG-04',
    'Đủ thời gian: ghi đúng một phiên hoàn thành, đúng vết, phiên bản và khoảng 3 phút',
    list.length === 1 &&
      s.status === 'completed' &&
      s.woundId === 'w-1' &&
      s.planVersion === 2 &&
      Math.abs(s.durationMin - 3) <= 0.1,
    JSON.stringify(list),
  );
  const text = await body(p);
  rec(
    'DG-05',
    'Màn kết quả: đã ghi, có lối chụp ảnh sau điều trị, không còn nút Dừng',
    /Đã ghi lại .* phút điều trị/.test(text) &&
      (await btn(p, 'Chụp ảnh sau điều trị').isVisible()) &&
      !(await vis(p.getByTestId('dung-phien')).count()),
    text,
  );
  rec(
    'DG-06',
    'Hết phiên thì bỏ mốc đang thực hiện',
    !Object.keys((await store(p)).liveSessions ?? {}).length,
    JSON.stringify((await store(p)).liveSessions),
  );
  await go('/patient/schedule');
  rec('DG-07', 'Mở lại lịch: phiên vẫn còn sau khi tải trang', (await sessions(p)).length === 1);
}

async function dung(ctx) {
  const { p, rec } = ctx;
  await batDau(ctx);
  await id(p, 'dung-phien').dblclick();
  await btn(p, 'Báo bất thường').waitFor();
  await wait(p);
  const list = await sessions(p),
    text = await body(p);
  rec(
    'DU-01',
    'Bấm Dừng hai lần liền: ghi một phiên gián đoạn, không tính là hoàn thành',
    list.length === 1 && list[0].status !== 'completed' && list[0].status !== 'unknown',
    JSON.stringify(list),
  );
  rec(
    'DU-02',
    'Máy xác nhận dừng, phiên mới không tự chạy',
    /Máy đã xác nhận/.test(text) && !(await vis(p.getByTestId('dung-phien')).count()),
    text,
  );
  await btn(p, 'Báo bất thường').click();
  await btn(p, 'Lưu báo cáo').waitFor();
  rec(
    'DU-03',
    'Báo bất thường mở đúng vết',
    !/BN001|VT01/.test(await body(p)) && /Cẳng chân trái/.test(await body(p)),
    await body(p),
  );
}

async function matKetNoi(ctx) {
  const { p, rec } = ctx;
  await batDau(ctx);
  rec('MK-01', 'Rút cáp giả lập được khi đang điều trị', await rutCap(p));
  await wait(p, 1200);
  const text = await body(p),
    list = await sessions(p);
  rec(
    'MK-02',
    'Mất kết nối: báo rõ, hướng dẫn cắm lại cáp và dùng nút dừng trên máy',
    /mất kết nối/i.test(text) && /cắm lại cáp/i.test(text) && /nút dừng trên máy/.test(text),
    text,
  );
  rec('MK-03', 'Không còn nút Dừng phiên vì không gửi được lệnh', !(await vis(p.getByTestId('dung-phien')).count()));
  rec(
    'MK-04',
    'Ghi một phiên "chưa đủ dữ liệu", không ghi hoàn thành',
    list.length === 1 && list[0].status === 'unknown',
    JSON.stringify(list),
  );
  const clock = await id(p, 'dong-ho-phien')
    .innerText()
    .catch(() => '');
  await p.clock.runFor(200000);
  await wait(p, 300);
  rec(
    'MK-05',
    'Đồng hồ không tự đếm tiếp và không tự báo xong khi mất kết nối',
    (await id(p, 'dong-ho-phien')
      .innerText()
      .catch(() => '')) === clock &&
      !/Đã điều trị xong/.test(await body(p)) &&
      (await sessions(p)).length === 1,
    clock,
  );
  await btn(p, 'Kết nối').click();
  await wait(p, 1500);
  rec(
    'MK-06',
    'Kết nối lại: chưa có bản tin mới thì không báo đang điều trị, không ghi thêm phiên',
    (await sessions(p)).length === 1 && /Chưa nhận được tin từ máy/.test(await body(p)),
    await body(p),
  );
}

async function roiMan(ctx) {
  const { p, rec } = ctx;
  await batDau(ctx);
  await btn(p, 'Quay lại').click();
  await id(p, 'leave-ask').waitFor();
  rec(
    'RM-01',
    'Rời màn khi đang điều trị: hỏi lại, nút Dừng vẫn dùng được',
    (await id(p, 'dung-phien').isVisible()) && /không làm máy dừng/.test(await body(p)),
    await body(p),
  );
  await btn(p, 'Ở lại').click();
  await wait(p);
  rec(
    'RM-02',
    'Ở lại: vẫn ở màn theo dõi, chưa ghi phiên',
    p.url().includes('/session-monitor') && !(await sessions(p)).length,
    p.url(),
  );
  await btn(p, 'Quay lại').click();
  await btn(p, 'Vẫn rời đi').click();
  await wait(p, 1200);
  const list = await sessions(p);
  rec(
    'RM-03',
    'Vẫn rời đi: rời một lần, ghi một phiên "chưa đủ dữ liệu"',
    !p.url().includes('/session-monitor') && list.length === 1 && list[0].status === 'unknown',
    JSON.stringify(list),
  );
}

async function taiLai(ctx) {
  const { p, rec } = ctx;
  await batDau(ctx);
  await p.reload();
  await wait(p, 1500);
  rec(
    'TL-01',
    'Tải lại trang giữa phiên: không hiện nút Bắt đầu khi máy chưa có phác đồ',
    !(await btn(p, 'Bắt đầu điều trị').count()) ||
      (await btn(p, 'Bắt đầu điều trị').getAttribute('aria-disabled')) === 'true',
    await body(p),
  );
  await btn(p, 'Kết nối').click();
  await wait(p, 1500);
  rec(
    'TL-02',
    'Kết nối lại: yêu cầu nạp phác đồ trước, không tính phiên cũ là hoàn thành',
    !(await btn(p, 'Bắt đầu điều trị').count()) && !(await sessions(p)).some((s) => s.status === 'completed'),
    await body(p),
  );
}

chay({
  web,
  only,
  out,
  groups: [
    ['du-gio', 'patient', duGio],
    ['dung', 'patient', dung],
    ['mat-ket-noi', 'patient', matKetNoi],
    ['roi-man', 'patient', roiMan],
    ['tai-lai', 'patient', taiLai],
  ],
});
