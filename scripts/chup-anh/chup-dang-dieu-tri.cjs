// Chụp và kiểm màn theo dõi phiên của bệnh nhân (màn "Đang điều trị") trên bản web với THIẾT BỊ GIẢ LẬP, Playwright.
// Mock test: không thay cho thử trên Android, iOS hay máy thật.
// Chạy: node scripts/chup-anh/chup-dang-dieu-tri.cjs <baseURL> <thư mục kết quả> [moi|cu]
//   moi (mặc định): bản có bố cục "Đang điều trị", có kiểm DT-xx; cu: chỉ chụp bản trước để so sánh (cùng bước, cùng mốc đồng hồ).
// Đồng hồ trình duyệt do Playwright điều khiển (clock.install), nên hai bản dựng chụp ở cùng mốc đếm ngược (đã chạy 42 giây).
// Giả lập trả lời lệnh dừng ngay trong cùng lần gọi; để thấy trạng thái chờ máy xác nhận, kịch bản sửa bản dựng khi tải
// (chỉ trong trình duyệt kiểm thử): máy giả lập vẫn gửi bản tin running cho tới khi hẹn giờ trả "stopped" chạy, như máy thật đang xử lý lệnh.
// Mất kết nối: bấm "Ngắt kết nối" của màn Kết nối thiết bị đang nằm ẩn dưới ngăn xếp (web giữ màn trước), như rút cáp giữa phiên.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || '/tmp/chup-dang-dieu-tri';
const MODE = process.argv[4] || 'moi';
const NEW = MODE === 'moi';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const rec = (id, name, pass, detail = '') => {
  results.push({ id, name, result: pass ? 'ĐẠT' : 'LỖI', detail });
  console.log(pass ? 'ĐẠT ' : 'LỖI ', id, name, detail ? `| ${detail}` : '');
};
const ELAPSED = 42;

(async () => {
  const b = await chromium.launch();
  const newPage = async (w = 390, h = 844) => {
    const ctx = await b.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: 2,
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });
    // Trì hoãn bản tin "stopped" của giả lập qua một hẹn giờ (đồng hồ giả của Playwright quyết định lúc nó đến).
    await ctx.route(/\/_expo\/static\/js\/web\/.*\.js$/, async (route) => {
      const res = await route.fetch();
      let body = await res.text();
      body = body.replace(
        /stopSession\(\)\{if\(!(\w+)\)return;const (\w+)=\1\.left;(\w+)\(\),(\w+)\('stopped',\2\)\}/,
        (m, s, n, d, a) =>
          `stopSession(){if(!${s})return;const ${n}=${s}.left;setTimeout(()=>{${d}();${a}('stopped',${n})},window.__STOP_DELAY_MS||0)}`,
      );
      await route.fulfill({ response: res, body });
    });
    const p = await ctx.newPage();
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    await p.clock.install({ time: new Date('2026-12-14T09:00:00+07:00') });
    return p;
  };
  const run = (p, ms) => p.clock.runFor(ms);
  const login = async (p, user) => {
    await p.goto(BASE + '/');
    await run(p, 1500);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill(user);
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click();
    await run(p, 1500);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) {
      await cb.first().click();
      await p.getByText('Đăng nhập', { exact: true }).last().click();
      await run(p, 1500);
    }
    const skip = p.getByText('Bỏ qua');
    if (await skip.count()) {
      await skip.first().click();
      await run(p, 800);
    }
  };
  const footer = (p) => p.locator('[data-testid="screen-footer"]:visible').last();
  // onLayout của react-native-web đo qua setTimeout (đồng hồ giả): cho đồng hồ chạy thêm 2 nhịp ngắn để bố cục đo lại trước khi chụp.
  const shot = async (p, name) => {
    for (let i = 0; i < 3; i++) {
      await p.waitForTimeout(80);
      await p.clock.runFor(20);
    }
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    fs.writeFileSync(path.join(OUT, `${name}.txt`), await p.evaluate(() => document.body.innerText));
  };
  // Đồng hồ đếm ngược đang hiện (bản cũ "2:18", bản mới "02:18").
  const clock = async (p) =>
    p.evaluate(() => {
      const els = [...document.querySelectorAll('div')].filter(
        (e) => e.offsetParent !== null && e.children.length === 0 && /^\d{1,2}:\d{2}$/.test(e.textContent.trim()),
      );
      const t = els.length ? els[els.length - 1].textContent.trim() : null;
      if (!t) return null;
      const [m, s] = t.split(':').map(Number);
      return { text: t, sec: m * 60 + s };
    });
  const liveStatus = async (p) => {
    const l = p.locator('[data-testid="trang-thai-phien"]:visible');
    return ((await l.count()) ? await l.last().getAttribute('aria-label') : '') || '';
  };
  const stopBtn = (p) => p.locator('[data-testid="dung-phien"]:visible');
  const seenNoScroll = async (p, t) => {
    const loc = p.getByText(t, { exact: true }).last();
    const bb = await loc.boundingBox();
    const vh = p.viewportSize().height;
    if (!bb) return { ok: false, why: 'không thấy' };
    const hit = await p.evaluate(
      ({ x, y }) => {
        const e = document.elementFromPoint(x, y);
        const btn = e && e.closest('[role="button"]');
        return btn ? btn.getAttribute('aria-label') : null;
      },
      { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 },
    );
    return {
      ok: bb.y >= 0 && bb.y + bb.height <= vh && hit === t,
      why: `đáy ${Math.round(bb.y + bb.height)}/${vh}${hit === t ? '' : `, điểm giữa trúng "${hit}"`}`,
    };
  };
  // Vào màn theo dõi qua luồng thật: Kết nối, Nạp phác đồ, Theo dõi phiên, Bắt đầu; chạy tới khi đã trôi ELAPSED giây.
  const startSession = async (p) => {
    await login(p, 'benhnhan');
    await p.goto(BASE + '/connect-device');
    await run(p, 1500);
    await footer(p).getByText('Kết nối', { exact: true }).click();
    await run(p, 1500);
    await footer(p).getByText('Nạp phác đồ vào máy', { exact: true }).click();
    await run(p, 2500);
    await footer(p).getByText('Theo dõi điều trị', { exact: true }).click();
    await run(p, 1500);
    await p.getByText('Bắt đầu điều trị', { exact: true }).click();
    await run(p, 50);
    const c0 = await clock(p);
    for (let i = 0; i < ELAPSED; i++) await run(p, 1000);
    await run(p, 50);
    return c0;
  };

  // ===== 1. Phiên đang chạy, mở lại app giữa phiên, yêu cầu dừng, máy xác nhận =====
  {
    const p = await newPage();
    const c0 = await startSession(p);
    const c1 = await clock(p);
    await shot(p, '01-dang-dieu-tri');
    fs.writeFileSync(
      path.join(OUT, 'moc.txt'),
      `Thời lượng ${c0 && c0.text}; chụp lúc còn ${c1 && c1.text} (đã chạy ${ELAPSED} giây).\n`,
    );
    if (NEW) {
      const st = await liveStatus(p);
      rec(
        'DT-01',
        'Đang chạy: vòng đếm ngược "Còn lại" theo bản tin máy, trạng thái "Đang điều trị"',
        !!c1 &&
          c0 &&
          c1.sec === c0.sec - ELAPSED &&
          st.startsWith('Đang điều trị') &&
          (await p.getByText('Còn lại', { exact: true }).count()) > 0,
        `${c0 && c0.text} → ${c1 && c1.text}; ${st}`,
      );
      const params = await p.locator('[data-testid="thong-so-phien"]:visible').innerText();
      rec(
        'DT-02',
        'Thẻ hai cột Mức, Thời lượng (chỉ đọc, không có nút), không có tên chế độ',
        /Mức[\s\S]*Thời lượng/.test(params) &&
          !/Chế độ/.test(params) &&
          (await p.locator('[data-testid="thong-so-phien"] [role="button"]').count()) === 0,
        params.replace(/\n/g, ' | '),
      );
      const head = await p.locator('[data-testid="dau-man-phien"]:visible').innerText();
      rec(
        'DT-03',
        'Đầu màn: "Plasma Pro" và "vị trí · mã vết" của phiên',
        /Plasma Pro/.test(head) && /· VT\d+/.test(head),
        head.replace(/\n/g, ' | '),
      );
      rec(
        'DT-04',
        'Vòng tròn chỉ hiển thị: không phải nút',
        (await p.locator('[data-testid="vong-dem-nguoc"]').getAttribute('role')) !== 'button' &&
          (await p.locator('[data-testid="vong-dem-nguoc"] [role="button"]').count()) === 0,
        '',
      );
    }
    // Đổi khổ màn ở cả hai bản (cùng số lần cho đồng hồ chạy), để các ảnh sau vẫn cùng mốc đếm ngược.
    const sizes = [];
    for (const [w, h] of [
      [390, 844],
      [375, 667],
      [360, 640],
      [320, 568],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      for (let i = 0; i < 6; i++) {
        await p.waitForTimeout(80);
        await run(p, 20);
      }
      if (NEW) {
        const r = await seenNoScroll(p, 'Dừng phiên');
        // Thân màn (vòng, trạng thái, thẻ thông số) nằm gọn trên chân màn, không phải cuộn.
        const fits = await p.evaluate(() => {
          const sv = [...document.querySelectorAll('div')]
            .filter(
              (e) =>
                e.offsetParent !== null &&
                getComputedStyle(e).overflowY !== 'visible' &&
                e.scrollHeight > 0 &&
                e.querySelector('[data-testid="vong-dem-nguoc"]'),
            )
            .pop();
          return sv ? sv.scrollHeight <= sv.clientHeight + 1 : false;
        });
        const orb = await p.locator('[data-testid="vong-dem-nguoc"]:visible').boundingBox();
        sizes.push(
          `${w}x${h}: ${r.ok && fits ? 'thấy' : 'LỖI'} ${r.why}, vòng ${orb ? Math.round(orb.width) : '?'}${fits ? ', không cuộn' : ', thân màn phải cuộn'}`,
        );
      }
      if (w === 360) await shot(p, '01b-man-thap-360x640');
    }
    await p.setViewportSize({ width: 390, height: 844 });
    for (let i = 0; i < 6; i++) {
      await p.waitForTimeout(80);
      await run(p, 20);
    }
    if (NEW)
      rec(
        'DT-05',
        '"Dừng phiên" thấy và bấm được không cần cuộn; màn thấp thì vòng nhỏ lại',
        sizes.every((x) => x.includes('thấy')),
        sizes.join('; '),
      );

    // Đưa app xuống nền 20 giây rồi mở lại (visibilitychange, AppState của react-native-web).
    const before = await clock(p);
    const t0 = await p.evaluate(() => Date.now());
    await p.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    for (let i = 0; i < 20; i++) await run(p, 1000);
    await p.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await run(p, 100);
    const after = await clock(p);
    const away = Math.round(((await p.evaluate(() => Date.now())) - t0) / 1000);
    // Hai bản dựng có thể lệch pha nhịp giây vài chục mili giây: chỉnh về cùng mốc 01:56 trước khi chụp để ảnh so sánh cùng số.
    for (let i = 0; i < 40 && ((await clock(p))?.sec ?? 0) > 116; i++) await run(p, 50);
    await shot(p, '02-mo-lai-sau-20-giay');
    if (NEW)
      rec(
        'DT-06',
        'Mở lại app sau 20 giây ở nền: đồng hồ theo đúng phiên (giảm đúng số giây đã trôi, sai lệch tối đa một nhịp), vẫn "Đang điều trị"',
        !!before &&
          !!after &&
          Math.abs(before.sec - after.sec - away) <= 1 &&
          (await liveStatus(p)).startsWith('Đang điều trị'),
        `${before && before.text} → ${after && after.text}, đã trôi ${away} giây`,
      );

    // Yêu cầu dừng: bản tin "stopped" chưa đến (hẹn giờ chưa chạy).
    const s0 = (await p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2') || '{}'))).sessions.length;
    await p.evaluate(() => {
      window.__STOP_DELAY_MS = 2500;
    });
    if (NEW) await stopBtn(p).click();
    else await p.getByText('Dừng điều trị', { exact: true }).last().click();
    await p.waitForTimeout(150);
    await shot(p, '03-dang-yeu-cau-dung');
    if (NEW) {
      const st = await liveStatus(p);
      const btn = stopBtn(p);
      const locked =
        (await btn.getAttribute('aria-disabled')) === 'true' &&
        (await btn.getAttribute('aria-label')) === 'Đang yêu cầu dừng';
      rec(
        'DT-07',
        'Sau khi bấm: dòng trạng thái và nút ghi "Đang yêu cầu dừng", nút khóa',
        st.startsWith('Đang yêu cầu dừng') && locked,
        st,
      );
      await btn.click({ force: true });
      await btn.click({ force: true });
      await p.waitForTimeout(100);
      rec(
        'DT-08',
        'Bấm thêm vẫn ở trạng thái chờ, không gửi lặp (chưa có bản tin kết thúc)',
        (await liveStatus(p)).startsWith('Đang yêu cầu dừng'),
        '',
      );
    }
    await run(p, 3000);
    await run(p, 200);
    await shot(p, '04-may-xac-nhan-dung');
    const s1 = (await p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2') || '{}'))).sessions.length;
    if (NEW)
      rec(
        'DT-09',
        'Chỉ khi máy gửi bản tin "stopped": về bố cục kết quả, "Máy đã xác nhận: Đã dừng", ghi đúng một phiên',
        (await p.getByText(/^Máy đã xác nhận: Đã dừng/).count()) > 0 &&
          (await stopBtn(p).count()) === 0 &&
          s1 === s0 + 1,
        `${s0}→${s1}`,
      );
    if (NEW) rec('DT-z1', 'Không có lỗi JS', p.errors.length === 0, p.errors.join(' | ').slice(0, 200));
    await p.context().close();
  }

  // ===== 2. Máy không xác nhận dừng: quá 5 giây =====
  if (NEW) {
    const p = await newPage();
    await startSession(p);
    await p.evaluate(() => {
      window.__STOP_DELAY_MS = 600000;
    });
    await stopBtn(p).click();
    for (let i = 0; i < 8; i++) await run(p, 1000);
    await shot(p, '05-chua-nhan-xac-nhan-dung');
    const st = await liveStatus(p);
    rec(
      'DT-10',
      'Quá 5 giây chưa có xác nhận: "Máy chưa báo đã dừng", giữ cảnh báo cũ, nút vẫn khóa, đồng hồ không tự kết luận',
      st.startsWith('Máy chưa báo đã dừng') &&
        (await p.getByText(/^Máy chưa báo đã dừng từ máy sau \d+ giây/).count()) > 0 &&
        (await stopBtn(p).getAttribute('aria-disabled')) === 'true',
      st,
    );
    await p.context().close();
  }

  // ===== 3. Mất kết nối giữa phiên =====
  {
    const p = await newPage();
    await startSession(p);
    // Màn Kết nối thiết bị còn trong ngăn xếp (ẩn): bấm "Ngắt kết nối" của màn đó bằng DOM, như rút cáp.
    const n = await p.evaluate(() => {
      const b = [...document.querySelectorAll('[role="button"]')].find(
        (e) => e.getAttribute('aria-label') === 'Ngắt kết nối',
      );
      if (b) b.click();
      return !!b;
    });
    await run(p, 1200);
    await shot(p, '06-mat-ket-noi');
    if (process.env.DEBUG_LAYOUT)
      console.log(
        JSON.stringify(
          await p.evaluate(() => {
            const r = (sel) => {
              const e = [...document.querySelectorAll(sel)].filter((x) => x.offsetParent !== null).pop();
              if (!e) return null;
              const b = e.getBoundingClientRect();
              return [Math.round(b.top), Math.round(b.height)];
            };
            return {
              head: r('[data-testid="dau-man-phien"]'),
              orb: r('[data-testid="vong-dem-nguoc"]'),
              status: r('[data-testid="trang-thai-phien"]'),
              foot: r('[data-testid="screen-footer"]'),
            };
          }),
        ),
      );
    if (NEW) {
      const st = await liveStatus(p);
      const c = await clock(p);
      rec(
        'DT-11',
        'Mất kết nối: "Mất kết nối với máy" thay "Đang điều trị", đồng hồ "--:--", giữ cảnh báo và nút Kết nối, không có nút Dừng',
        n &&
          st.startsWith('Mất kết nối với máy') &&
          !c &&
          (await p.getByText(/^Mất kết nối nên ứng dụng không gửi được yêu cầu dừng/).count()) > 0 &&
          (await footer(p).getByText('Kết nối', { exact: true }).count()) > 0 &&
          (await stopBtn(p).count()) === 0,
        st,
      );
    }
    await p.context().close();
  }

  // ===== 4. Phiên chạy hết giờ =====
  {
    const p = await newPage();
    const c0 = await startSession(p);
    const left = (await clock(p))?.sec ?? (c0 ? c0.sec : 600);
    await run(p, (left + 2) * 1000);
    await run(p, 300);
    await shot(p, '07-ket-thuc-phien');
    if (NEW)
      rec(
        'DT-12',
        'Hết giờ: máy báo "done" thì về bố cục kết quả ("Đã xong buổi điều trị hôm nay")',
        (await p.getByText(/^Đã xong buổi điều trị hôm nay/).count()) > 0 && (await stopBtn(p).count()) === 0,
        '',
      );
    await p.context().close();
  }

  await b.close();
  if (NEW) {
    fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
    const ok = results.filter((r) => r.result === 'ĐẠT').length;
    console.log(`${ok}/${results.length} đạt`);
    process.exitCode = ok === results.length ? 0 : 1;
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
