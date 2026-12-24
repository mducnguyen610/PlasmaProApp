// Gán vùng mô bằng một công cụ: chạm để tô, di tay để vẽ, làm tiếp để nối vùng. Camera giả, bản web tĩnh.
// node scripts/kiem-thu-vung-mo.cjs <thư mục web> [nhóm: cham,ve-tay,ket-hop,man-nho] [thư mục kết quả]
const { wait, id, btn, store, vis, chay } = require('./lib-kiem-thu.cjs');
const { lapCamera } = require('./lib-camera-gia.cjs');
const [web, only, out] = process.argv.slice(2);

/** Vùng mô trong nháp bộ ảnh đã tự lưu trên máy. */
const vung = async (p) => { const a = (await store(p)).captureDrafts?.at(-1)?.annotation; return a ? JSON.parse(a.state).regions : []; };
const dem = (p) => id(p, 'so-vung-da-co').innerText();
const nhac = (p) => id(p, 'cau-nhac-vung-mo').innerText();
const chup = (p, ten) => out && (require('fs').mkdirSync(out, { recursive: true }), p.screenshot({ path: `${out}/${ten}.png` }));

/** Chụp đủ 5 ảnh, khoanh viền tròn, xác nhận tem và diện tích, mở Gán vùng mô. */
async function toiVungMo({ p, go }) {
  await lapCamera(p, {});
  await p.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
  await go('/guided-capture?woundId=w-1');
  await require('./mo-buong-chup.cjs')(p); await wait(p, 1200);
  const dung = btn(p, 'Tạm dừng tự chụp'); if (await dung.count()) await dung.click();
  for (let i = 1; i <= 5; i++) {
    await wait(p, 500);
    if (i < 5 && await p.getByTestId('o-anh-' + i).count()) continue;
    await p.getByTestId('nut-chup-bo').click();
    if (i < 5) await p.getByTestId('o-anh-' + i).first().waitFor();
  }
  await btn(p, 'Khoanh thủ công').or(btn(p, 'Chỉnh sửa')).last().waitFor({ timeout: 20000 });
  if (!await p.getByTestId('ve-vien-moi').count()) {
    if (await btn(p, 'Chỉnh sửa').count()) await btn(p, 'Chỉnh sửa').click();
    await wait(p, 300);
    if (!await p.getByTestId('ve-vien-moi').count()) await btn(p, await btn(p, 'Chỉnh đường viền').count() ? 'Chỉnh đường viền' : 'Khoanh thủ công').click();
  }
  await ve(p, 0.5, 0.5, 0.3); await btn(p, 'Lưu đường viền').click();
  for (let k = 0; k < 12 && !await btn(p, 'Gán nhãn vùng mô').count(); k++) {
    for (const t of ['Xác nhận đường viền', 'Tiếp tục', 'Xác nhận diện tích', 'Tiếp'])
      if (await btn(p, t).count() && await btn(p, t).isEnabled()) { await btn(p, t).click(); break; }
    await wait(p, 900);
  }
  await btn(p, 'Gán nhãn vùng mô').click(); await wait(p);
}
async function ve(p, cx, cy, r) {
  const o = id(p, 've-vien-moi'); await o.scrollIntoViewIfNeeded();
  const b = await o.boundingBox();
  for (let k = 0; k <= 32; k++) {
    const a = (k * Math.PI) / 16;
    await p.mouse.move(b.x + b.width * (cx + r * Math.cos(a)), b.y + b.height * (cy + r * Math.sin(a)));
    if (!k) await p.mouse.down();
  }
  await p.mouse.up(); await wait(p, 700);
}
async function cham(p, x, y, lech = 0) {
  const o = id(p, 've-vien-moi'); await o.scrollIntoViewIfNeeded();
  const b = await o.boundingBox(), px = b.x + b.width * x, py = b.y + b.height * y;
  await p.mouse.move(px, py); await p.mouse.down(); if (lech) await p.mouse.move(px + lech, py, { steps: 3 });
  await p.mouse.up(); await wait(p, 900);
}

async function nhomCham(s) {
  const { p, rec } = s; await toiVungMo(s); await chup(p, '1-chon-mo');
  await id(p, 'loai-mo-granulation').click(); await wait(p);
  rec('VM-01', 'Chọn loại mô xong: câu nhắc nêu cả chạm và vẽ, chưa có vùng', /Chạm vào mô/.test(await nhac(p)) && /di tay/.test(await nhac(p)) && /Chưa có vùng/.test(await dem(p)), await nhac(p));
  rec('VM-02', 'Chưa có vùng thì chưa bấm được Xong', !await btn(p, 'Xong').isEnabled());
  await cham(p, 0.04, 0.04);
  rec('VM-03', 'Chạm ngoài viền vết: nhắc, không tô', /bên trong viền/.test(await nhac(p)) && /Chưa có vùng/.test(await dem(p)), await nhac(p));
  await cham(p, 0.5, 0.5, 5); await chup(p, '2-cham');
  let v = await vung(p);
  rec('VM-04', 'Chạm vào mô, tay xê dịch 5 px: tô một vùng, nguồn là chạm', /1 vùng/.test(await dem(p)) && v.length === 1 && v[0].source === 'tap', JSON.stringify(v).slice(0, 200) + await nhac(p));
  rec('VM-05', 'Vùng tô nằm trong viền đã khoanh', v[0]?.polygon.every(([x, y]) => Math.hypot(x - 0.5, y - 0.5) < 0.32), JSON.stringify(v[0]?.polygon));
  await cham(p, 0.5, 0.5);
  rec('VM-06', 'Chạm lại đúng chỗ đã tô: không thêm vùng', (await vung(p)).length === 1 && /đã được tô/.test(await nhac(p)), await nhac(p));
  await id(p, 'doi-mo-slough').click(); await cham(p, 0.5, 0.5);
  rec('VM-07', 'Đổi sang loại mô khác rồi chạm vào vùng đã gán: nhắc vùng nào đang giữ điểm đó', /thuộc Vùng 1/.test(await nhac(p)) && (await vung(p)).length === 1, await nhac(p));
  await id(p, 'hoan-tac-cac-vung').click(); await wait(p);
  rec('VM-08', 'Hoàn tác vẫn ở lại công cụ', /Chưa có vùng/.test(await dem(p)));
  await id(p, 'lam-lai-cac-vung').click(); await wait(p); await btn(p, 'Xong').click(); await wait(p);
  rec('VM-09', 'Làm lại rồi Xong: ra danh sách vùng', await vis(p.getByTestId(/^da-khoanh-/)).count() === 1); await chup(p, '3-xong');
}
async function nhomVe(s) {
  const { p, rec } = s; await toiVungMo(s); await id(p, 'loai-mo-granulation').click(); await wait(p);
  await ve(p, 0.4, 0.5, 0.07);
  rec('VM-10', 'Di tay khép nét: thêm vùng nguồn vẽ tay, ở lại công cụ', (await vung(p))[0]?.source === 'draw' && await vis(p.getByTestId('ve-vien-moi')).count() === 1, JSON.stringify(await vung(p)).slice(0, 200));
  await ve(p, 0.62, 0.5, 0.06);
  rec('VM-11', 'Nét cùng loại mô, tách rời: vùng thứ hai', (await vung(p)).length === 2);
  await ve(p, 0.51, 0.5, 0.08);
  const v = await vung(p);
  rec('VM-12', 'Nét bắc qua hai vùng cùng loại: nối thành một', v.length === 1 && v[0].source === 'draw', JSON.stringify(v.map((r) => [r.id, r.source])));
  await id(p, 'doi-mo-slough').click(); await ve(p, 0.5, 0.32, 0.05);
  rec('VM-13', 'Đổi loại mô ngay trên màn: vùng riêng của loại mới', (await vung(p)).map((r) => r.tissue).join() === 'granulation,slough', JSON.stringify((await vung(p)).map((r) => r.tissue)));
}
async function nhomKetHop(s) {
  const { p, rec, go } = s; await toiVungMo(s); await id(p, 'loai-mo-granulation').click(); await wait(p);
  await cham(p, 0.5, 0.5);
  const [a] = await vung(p), xa = a.polygon.reduce((m, q) => (q[0] > m[0] ? q : m));
  await ve(p, Math.min(xa[0], 0.85), xa[1], 0.06); await chup(p, '4-noi');
  let v = await vung(p);
  rec('VM-14', 'Chạm rồi vẽ thêm ở rìa: một vùng, giữ mã, nguồn chạm và vẽ', v.length === 1 && v[0].id === a.id && v[0].source === 'mixed', JSON.stringify(v.map((r) => [r.id, r.source])));
  await btn(p, 'Xong').click(); await wait(p);
  await vis(p.getByTestId(/^da-khoanh-/)).first().click(); await wait(p, 700); await chup(p, '5-sua');
  const xn = btn(p, 'Xác nhận vùng 1');
  await btn(p, 'Sửa một đoạn').click(); await wait(p);
  const nut = vis(p.locator('[aria-label$="điểm 1"], [aria-label="Điểm viền 1"]')).first(), b = await nut.boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2 - 14, b.y + b.height / 2 + 6, { steps: 5 }); await p.mouse.up(); await wait(p);
  await xn.click(); await wait(p, 900); v = await vung(p);
  rec('VM-15', 'Kéo điểm rồi xác nhận: ghi là bác sĩ đã sửa, giữ nguồn', v[0]?.edited === true && v[0].source === 'mixed', JSON.stringify([v[0]?.source, v[0]?.edited]));
  await go('/guided-capture?woundId=w-1', 2500);
  rec('VM-16', 'Tải lại trang: nháp giữ vùng, nguồn và dấu đã sửa', JSON.stringify(await vung(p)) === JSON.stringify(v));
}
async function nhomNho(s) {
  const { p, rec } = s; await toiVungMo(s); await p.setViewportSize({ width: 320, height: 640 }); await wait(p);
  await id(p, 'loai-mo-granulation').click(); await cham(p, 0.5, 0.5); await chup(p, '6-man-320');
  rec('VM-17', 'Màn 320 px: tô được, không tràn ngang', /1 vùng/.test(await dem(p)) && await p.evaluate(() => document.documentElement.scrollWidth <= 320), await nhac(p));
}
chay({ web, only, out, groups: [['cham', 'doctor', nhomCham], ['ve-tay', 'doctor', nhomVe], ['ket-hop', 'doctor', nhomKetHop], ['man-nho', 'doctor', nhomNho]] });
