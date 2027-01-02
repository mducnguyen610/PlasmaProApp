// node scripts/kiem-thu/kiem-thu-nam-anh.cjs <web URL> <camera.y4m có 1 tem toàn vết hoặc 2 tem từng phần> <thư mục ảnh chụp màn hình>
// TWICE=1 kiểm tra hai bộ cùng vết trong ngày và kiểm tra phiếu từ lịch sử.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [base, media, out] = process.argv.slice(2);
// SECTIONS=1 chụp 5 phần. MANUAL=1 có thêm số đo độc lập toàn vết.
const sections = !!process.env.SECTIONS;
// EXTRA_STAMP=1 kiểm tra bộ 5 ảnh toàn vết có 2 tem.
const expectedStamps = Number(process.env.STAMP_COUNT || (sections || process.env.EXTRA_STAMP ? 2 : 1));
const useShot = sections ? 'Dùng phần này' : 'Dùng ảnh này';

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME,
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--use-file-for-fake-video-capture=' + media,
    ],
  });
  const width = Number(process.env.WIDTH || 390);
  const p = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : 844 },
    permissions: ['camera'],
    locale: 'vi-VN',
  });
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on('dialog', (d) => d.accept());
  p.setDefaultTimeout(20000);
  const shot = (n) => p.screenshot({ path: out + '/' + width + '-' + n + '.png' });
  const btn = (name) => p.getByRole('button', { name, exact: true }).last();
  const click = async (name) => {
    await btn(name).click();
    await p.waitForTimeout(450);
  };
  const go = async (path) => {
    await p.goto(base + path);
    await p.waitForTimeout(1000);
  };
  // Chọn chế độ trước, rồi học các bài còn thiếu của chế độ đó (nếu có).
  const mode = async (name) => {
    if (name === 'Chụp từng phần') {
      await click('Vết lớn');
      await click('Không thấy trọn');
    } else await click(name);
    if (await p.getByTestId(/^hoc-chup-\d$/).count()) await require('../chung/hoc-chup.cjs')(p, shot);
  };
  // Camera thử lặp một cảnh nên ảnh sau thường bị báo gần trùng. Chọn tiếp tục như bác sĩ, tự chụp chạy lại nếu trước đó đang bật.
  const accept = async () => {
    const go = p
      .getByRole('button', { name: /^Tiếp tục (đo|kiểm tra độ phủ|(ảnh|phần) \d)$/ })
      .filter({ visible: true })
      .last();
    await p.waitForTimeout(700);
    if (await go.count()) {
      await shot('notice');
      await go.click();
      await p.waitForTimeout(650);
    }
  };
  const info = async () => console.log((await p.locator('body').innerText()).split('\n').slice(-18).join(' '));
  try {
    await go('/');
    await require('../chung/chon-vai-tro.cjs')(p, 'bacsi');
    await p.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
    const skip = p.getByText('Bỏ qua');
    if (await skip.count()) await skip.first().click();
    const before = await p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2')));
    if (process.env.SCAN) {
      await go('/capture');
      await p.waitForURL(/doctor\/patients/);
      assert.equal(await p.getByRole('textbox').count(), 0);
      assert.equal(await p.getByRole('radio').count(), 0);
      await shot('scan');
      await go('/capture?bn=p-1');
      await p.getByTestId('bn-da-chon').waitFor();
      await shot('patient');
      await click('Đổi bệnh nhân');
      await p.waitForURL(/doctor\/patients/);
    }
    if (process.env.NEW) {
      // Hồ sơ mô phỏng, không dùng mã bệnh viện thật.
      await p.evaluate((quick) => {
        const k = 'plasmapro.demo.v2',
          d = JSON.parse(localStorage.getItem(k));
        d.patients.find((x) => x.id === 'p-1').identity = 'code_only';
        if (quick) {
          const by = d.patients.find((x) => x.id === 'p-1').doctorId;
          Object.assign(
            d.wounds.find((x) => x.id === 'w-1'),
            {
              location: 'Gót chân trái',
              locationBy: by,
              locationCode: { region: 'lower_limb', site: 'heel', area: 'ban_chan', side: 'left' },
              cause: { group: 'burn', subtype: 'thermal_burn', by, at: new Date().toISOString() },
            },
          );
        }
        localStorage.setItem(k, JSON.stringify(d));
      }, !!process.env.QUICK);
      await go('/patient-info?id=p-1&from=capture');
      await click('Nữ');
      await p.getByRole('textbox').first().fill('43');
      await click('Tiếp tục');
      await go('/wound-new/p-1?chup=1');
      if (process.env.QUICK) await click('Gót chân trái');
      else {
        await p.getByPlaceholder('Ví dụ hông trái, ngón cái').fill('got trai');
        await p.getByText('Gót chân · Trái').first().click();
      }
      await click('Thêm mô tả phân biệt');
      await p.getByPlaceholder('Ví dụ cách mắt cá 3 cm').fill('Sát bờ ngoài');
      await shot('site');
      await click('Xác nhận vị trí');
      if (await btn('Tạo vết thương mới').count()) await click('Tạo vết thương mới');
      assert.equal(await p.getByTestId('chon-nguyen-nhan').count(), 0);
    } else await go('/guided-capture?woundId=w-1');
    const savedSets = [];
    for (let cycle = 0; cycle < (process.env.TWICE ? 2 : 1); cycle++) {
      if (cycle) await go('/guided-capture?woundId=w-1');
      await btn('Vừa khung').waitFor();
      assert.equal(await p.getByTestId('chon-lan-kham').count(), 0);
      await shot('prepare');
      if (process.env.BEFORE) return;
      assert.equal(await btn('1 tem').or(btn('2 tem')).count(), 0);
      await shot('mode');
      await mode(sections ? 'Chụp từng phần' : 'Vừa khung');
      if (sections) {
        await shot('direction');
        await click('Sang phải');
      }
      if (process.env.SWITCH) {
        await p.getByTestId('lui-buoc-chup').click();
        if (sections) await p.getByTestId('lui-buoc-chup').click();
        await mode(sections ? 'Vừa khung' : 'Chụp từng phần');
        if (!sections) await click('Xuống dưới');
        await p.getByTestId('lui-buoc-chup').click();
        await mode(sections ? 'Chụp từng phần' : 'Vừa khung');
        if (sections) await click('Sang phải');
      }
      assert.equal(await btn('Chọn ảnh có sẵn').count(), 0);
      await p.getByTestId('nut-chup-bo').waitFor();
      for (const id of ['ten-buoc', 'huong-dan-chup', 'ngu-canh-chup', 'dai-anh'])
        await p.getByTestId(id).last().waitFor();
      assert.equal(
        await p
          .getByTestId('huong-dan-chup')
          .last()
          .evaluate((el) => getComputedStyle(el).color),
        'rgb(255, 255, 255)',
      );
      if (process.env.MISSING_STAMP && sections) {
        await p.getByText('Mới thấy 1 tem. Hãy đưa đủ 2 tem vào khung', { exact: true }).first().waitFor();
        await p.waitForTimeout(3800);
        assert.equal(await p.getByTestId('o-anh-1').count(), 0);
        await shot('missing');
        await p.getByTestId('nut-chup-bo').click();
        await btn('Tìm tem trong ảnh').waitFor();
        assert.equal(await p.getByTestId('chon-vung-tem').count(), 0);
        await p.getByText('Đã chụp · Còn thiếu 1 tem', { exact: true }).waitFor();
        await shot('missingChoice');
        await click('Tìm tem trong ảnh');
        await p.getByTestId('chon-vung-tem').waitFor();
        assert.match(await p.locator('body').innerText(), /Đã nhận 1\/2 tem/);
        assert.equal(await p.getByTestId('o-anh-1').count(), 0);
        await shot('retry');
        await click('Nhận diện lại');
        await p
          .getByText(/Chưa tìm thấy tem|Đã nhận diện tem này/)
          .last()
          .waitFor();
        await shot('retryError');
        await click('Chụp lại');
        await p.getByTestId('nut-chup-bo').waitFor();
        assert.equal(await p.getByTestId('o-anh-1').count(), 0);
        console.log('PASS không nhận phần thiếu tem khi chụp tự động và chụp tay');
        return;
      }
      if (!process.env.AUTO && !process.env.SERIES) await btn('Tạm dừng tự chụp').click();
      if (process.env.COLOR) {
        // Mỗi tem nhận được có hai nét khung trên lớp chỉ dẫn.
        await p.waitForFunction(
          (n) => document.querySelectorAll('[data-testid="lop-chi-dan"] polygon').length === n * 2,
          expectedStamps,
        );
      }
      await shot('camera');
      for (let i = 1; i <= 5; i++) {
        if (i === 2) {
          assert.equal(await btn(sections ? 'Chuyển sang chụp toàn vết' : 'Chuyển sang chụp từng phần').count(), 0);
          await shot('second');
          if (process.env.DRAFT) {
            await p.getByTestId('lui-buoc-chup').click();
            await btn('Thoát, làm tiếp sau').waitFor();
            await p.waitForTimeout(400);
            await shot('draft');
            await click('Thoát, làm tiếp sau');
            await go('/guided-capture?woundId=w-1');
            await p.getByTestId('o-anh-1').waitFor();
            await btn('Tiếp tục tự chụp').waitFor();
            await shot('restored');
          }
        }
        if (process.env.SERIES && i === 2) {
          await p.waitForTimeout(3700);
          assert.equal(await p.getByTestId('o-anh-2').count(), 0);
          if (sections) await click('Tạm dừng tự chụp'); // Cùng một khung hình, chưa có phần mới.
        }
        if (i === 2 && sections) {
          await p.getByTestId('vung-chong-lan').waitFor();
          assert.equal(await p.getByRole('button', { name: /Đổi lớp ảnh trước/ }).count(), 0);
          const camera = await p.getByTestId('khung-camera').boundingBox();
          const header = await p.getByTestId('khung-tieu-de').last().boundingBox();
          const footer = await p.getByTestId('screen-footer').last().boundingBox();
          assert.ok(
            camera.y >= header.y + header.height - 1 && camera.y + camera.height <= footer.y + 1,
            JSON.stringify({ camera, header, footer }),
          );
          // Ô đang chụp trên dải ảnh mang mũi tên theo hướng quét.
          await p.getByTestId('mui-ten-o-phải').waitFor();
          // Kiểu họa tiết của camera thử có thể làm vùng chung mơ hồ hoặc thiếu chi tiết.
          const guide = p
            .getByTestId('huong-dan-chup')
            .filter({ hasText: /thêm một chút|khớp dải mờ|Căn một chi tiết trùng với dải mờ/ })
            .last();
          await guide.waitFor();
          const action = await guide.innerText();
          if (/thêm một chút/.test(action)) {
            await p.getByTestId('mui-ten-dich').waitFor();
          } else {
            const unclear = /Căn một chi tiết/.test(action);
            if (!unclear) assert.match(action, /Dịch máy sang trái đến khi khớp dải mờ/);
            // Mũi tên theo đúng câu nhắc: căn lại sang trái, hoặc không có khi chưa rõ hướng.
            assert.equal(await p.getByTestId('mui-ten-dich').count(), unclear ? 0 : 1);
            assert.equal(await p.getByLabel(/^Gợi ý dịch máy sang hướng trái/).count(), unclear ? 0 : 1);
          }
          await shot('ghost');
          await click('Đổi hướng');
          await click('Xuống dưới');
          await p.getByTestId('vung-chong-lan').waitFor();
          await btn('Tiếp tục tự chụp').waitFor();
          const top = await p.getByTestId('vung-chong-lan').boundingBox();
          assert.ok(top.width > top.height);
          await shot('vertical');
          await click('Đổi hướng');
          await click('Sang phải');
          await btn('Tiếp tục tự chụp').waitFor();
        }
        if (process.env.SERIES && i === 1) {
          await btn('Tạm dừng tự chụp').waitFor();
          await p
            .getByTestId('huong-dan-chup')
            .filter({ hasText: /Giữ.*[123]/ })
            .waitFor();
          await p.waitForTimeout(560);
          await shot('auto');
        } else if (process.env.SERIES && !sections) {
          await p.getByTestId('xac-nhan-goc').waitFor();
          assert.match(await p.getByTestId('huong-dan-chup').innerText(), /^Dịch máy /);
          await p.getByTestId('mui-ten-dich').waitFor();
          await shot('confirm' + i);
          if (i === 2) {
            await p.getByTestId('xac-nhan-goc').click();
            await p
              .getByTestId('huong-dan-chup')
              .filter({ hasText: /Giữ.*[123]/ })
              .waitFor();
            await click('Tạm dừng tự chụp');
            await p.waitForTimeout(3300);
            assert.equal(await p.getByTestId('o-anh-2').count(), 0);
            await click('Tiếp tục tự chụp');
            await p.getByTestId('xac-nhan-goc').waitFor();
          }
          await p.getByTestId('xac-nhan-goc').click();
          await p
            .getByTestId('huong-dan-chup')
            .filter({ hasText: /Giữ.*[123]/ })
            .waitFor();
          await shot('angle' + i);
        } else if (process.env.AUTO && i === 1) {
          const automatic = p.getByTestId('tu-chup');
          await p
            .getByTestId('huong-dan-chup')
            .filter({ hasText: /Giữ.*[123]/ })
            .waitFor();
          await p.waitForTimeout(560);
          await shot('auto');
          await automatic.click();
          await shot('paused');
          await p.waitForTimeout(3500);
          assert.equal(await p.getByTestId('o-anh-1').count(), 0);
          await automatic.click();
        } else {
          if (sections && i >= 2) {
            await p.waitForTimeout(1200);
            await shot('phase' + i);
          }
          if (process.env.AUTO && i === 2 && (await btn('Tạm dừng tự chụp').count())) await click('Tạm dừng tự chụp');
          await p.getByTestId('nut-chup-bo').click();
        }
        // ASSIST=1 SECTIONS=1 dùng hai tem ở x=20% và 80%, y=50%.
        // Tem phải chỉ đủ độ phân giải khi cắt vùng từ ảnh gốc.
        if (process.env.ASSIST && sections) {
          await click('Tìm tem trong ảnh');
          const spot = p.getByTestId('chon-vung-tem');
          await spot.waitFor();
          assert.match(await p.locator('body').innerText(), /Đã nhận 1\/2 tem/);
          for (const direction of [1, -1]) {
            if (direction === 1) await click('Phóng 2×');
            const r = await spot.boundingBox();
            const x = r.x + r.width * (direction === 1 ? 0.12 : 0.88),
              y = r.y + r.height * 0.5;
            await p.mouse.move(x, y);
            await p.mouse.down();
            await p.mouse.move(x + direction * 0.6 * r.width, y, { steps: 12 });
            await p.mouse.up();
            await click('Nhận diện lại');
            if (direction === 1) await p.getByText(/Đã nhận diện tem này/).waitFor();
          }
        }
        const added =
          i === 5
            ? sections
              ? p.getByTestId('so-do-doc-lap')
              : p.getByTestId('anh-duong-vien')
            : p.getByTestId('o-anh-' + i);
        if (i === 5) {
          await added
            .or(p.getByRole('button', { name: /^Tiếp tục (đo|kiểm tra độ phủ)$/ }))
            .filter({ visible: true })
            .first()
            .waitFor();
          await accept();
        }
        await added.waitFor();
        if (i < 5) await accept();
        assert.equal(await btn(useShot).count(), 0);
        assert.equal(await p.getByTestId('kiem-chung-bo-anh').count(), 0);
        console.log('Ảnh', i);
        // Chân màn dùng chung khóa chống chạm đúp 350 ms, kể cả sau ảnh cuối.
        await p.waitForTimeout(450);
      }
      if (process.env.RESUME) {
        await p.waitForTimeout(1500);
        await p.reload();
        await p.waitForTimeout(1500);
        if (await btn('Tiếp').count()) await click('Tiếp');
        await accept();
      }
      if (process.env.PAUSE_SET) {
        await p.getByTestId('lui-buoc-chup').click();
        await click('Lưu nháp và chụp vết khác');
        await p.waitForURL(/\/capture\?bn=p-1/);
        await go('/guided-capture?woundId=w-1');
        if (await btn('Tiếp').count()) await click('Tiếp');
      }
      let draw;
      const checkCoverage = async () => {
        if (process.env.PARTIAL) {
          await p.getByRole('radio', { name: 'Chưa phủ hết' }).click();
          assert.ok(await btn('Lưu ảnh và phiếu').isDisabled());
          await p.getByPlaceholder('Ví dụ không thể xoay chân').fill('Không thể đổi tư thế');
        } else await p.getByRole('radio', { name: 'Đã phủ đủ' }).last().click();
      };
      const confirmStamps = async () => {
        await btn('Tiếp tục').waitFor();
        assert.equal(await btn('Chỉnh tem 1').count(), 0);
        assert.equal(await p.getByTestId('chon-vung-tem').count(), 0);
        await shot('stamp');
        await click('Tiếp tục');
      };
      assert.equal(await p.getByTestId('anh-chon-vet').count(), 0);
      if (process.env.PHOTOS_ONLY) {
        await p.waitForTimeout(1300);
        await shot('truoc-khi-luu');
        await click('Lưu ảnh, điền phiếu sau');
        await p.waitForTimeout(450);
        await shot('hoi-luu-anh');
        await click('Lưu ảnh');
        await p.waitForURL(/\/visits\//);
        await click('Xong');
        await p.waitForTimeout(700);
        await shot('ho-so-chua-co-phieu');
        const now = await p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2')));
        const set = now.captureSets.at(-1);
        assert.equal(now.images.length, before.images.length + 5);
        assert.equal(now.evaluations.length, before.evaluations.length);
        assert.equal(now.captureDrafts.length, 0);
        assert.equal(set.assessmentId, undefined);
        assert.equal(set.coverageReview, undefined);
        // Mở lại để điền phiếu.
        await click('Điền phiếu');
        await p.waitForTimeout(1300);
        await shot('dien-phieu-sau');
        assert.match(p.url(), /evaluate|guided-capture/);
        // Bệnh nhân đồng ý nghiên cứu thì bộ ảnh chưa có phiếu xuất được ngay.
        await p.evaluate(() => {
          const k = 'plasmapro.demo.v2',
            d = JSON.parse(localStorage.getItem(k));
          for (const x of d.patients) x.researchConsent = x.id === 'p-1';
          d.accounts.find((a) => a.role === 'admin').researchAccess = true;
          for (const key of Object.keys(localStorage)) if (/session/i.test(key)) localStorage.removeItem(key);
          localStorage.setItem(k, JSON.stringify({ ...d, session: null, sessionUserId: null }));
        });
        await go('/');
        if (await p.getByTestId('demo-admin').count()) {
          await require('../chung/chon-vai-tro.cjs')(p, 'quantri');
          await go('/admin/dataset');
          assert.match(await p.getByTestId('so-anh-du-dieu-kien').innerText(), /1\sbộ\s·\s5\sảnh/);
          await shot('xuat-du-lieu');
          const saving = p.waitForEvent('download');
          await click('Tải bộ ảnh');
          assert.match((await saving).suggestedFilename(), /_color_.*\.zip$/);
        } else console.log('CHƯA ĐĂNG XUẤT', Object.keys(await p.evaluate(() => ({ ...localStorage }))), p.url());
        assert.deepEqual(errors, []);
        return;
      }
      if (sections) {
        await p.getByTestId('so-do-doc-lap').waitFor();
        await p.getByTestId('so-buoc').waitFor();
        assert.equal(await btn('Về phiếu đánh giá').count(), 0);
        assert.equal(await btn('Chỉnh vùng mô').count(), 0);
        await shot('partial');
        assert.equal(await btn('Đúng').count(), 0);
        assert.equal(await p.getByPlaceholder('Ví dụ 5,5').count(), 0);
        if (process.env.MANUAL) {
          await p.getByRole('radio', { name: 'Có số đo', exact: true }).click();
          await p.getByPlaceholder('Ví dụ 5,5').fill('12,5');
          await p.getByText('Thước đo trên vết thương', { exact: true }).last().click();
        } else {
          await p
            .getByRole('radio', { name: process.env.UNABLE ? 'Không thể đo' : 'Chưa có số đo', exact: true })
            .click();
          if (process.env.UNABLE)
            await p.getByTestId('so-do-doc-lap').getByRole('textbox').fill('Không đặt được thước');
        }
      } else {
        await p.getByTestId('anh-duong-vien').or(p.getByTestId('ve-vien-moi')).first().waitFor();
        await shot('outline');
        draw = async (r) => {
          const field = p.getByTestId('ve-vien-moi').last();
          await field.scrollIntoViewIfNeeded();
          const b = await field.boundingBox();
          for (let k = 0; k <= 44; k++) {
            const a = (k * Math.PI) / 22;
            await p.mouse.move(b.x + b.width * (0.5 + r * Math.cos(a)), b.y + b.height * (0.5 + r * Math.sin(a)));
            if (!k) await p.mouse.down();
            if (k === 12 && r > 0.1) {
              await p.getByTestId('kinh-lup').waitFor({ timeout: 2000 });
              await shot('lens');
            }
          }
          await p.mouse.up();
          await p.waitForTimeout(500);
        };
        await btn('Khoanh thủ công').or(btn('Sai')).last().waitFor();
        if (process.env.DRAW && (await btn('Sai').count())) await click('Sai');
        if (process.env.DRAW || !(await btn('Sai').count())) {
          if (!(await p.getByTestId('ve-vien-moi').count()))
            await click((await btn('Chỉnh đường viền').count()) ? 'Chỉnh đường viền' : 'Khoanh thủ công');
          await draw(0.21);
          await shot('draw');
          await click('Lưu đường viền');
        }
        const comparison = p.getByTestId('doi-chieu-tem').last();
        await comparison.waitFor();
        assert.match(await comparison.innerText(), /ước tính\s+theo\s+tem[\s\S]*cm²/);
        const badge = await p.getByTestId('uoc-tinh-tem').boundingBox();
        const bar = await p.getByTestId('screen-footer').last().boundingBox();
        // Diện tích ghim trong chân màn, thấy ngay không phải cuộn.
        assert.ok(badge.y >= bar.y && badge.y + badge.height <= bar.y + bar.height, JSON.stringify({ badge, bar }));
        await p.getByTestId('vi-tri-cac-tem').waitFor();
        assert.equal(await p.getByTestId('vi-tri-cac-tem').locator('polygon').count(), expectedStamps * 2);
        assert.equal(await p.getByText(/Chênh lệch hai tem|Chênh lệch lớn nhất/).count(), 0);
        await shot('estimate');
        if (expectedStamps > 1) {
          await p.getByText('Xem chi tiết hiệu chuẩn', { exact: true }).last().click();
          const delta = p
            .getByText(expectedStamps === 2 ? /Chênh lệch hai tem/ : /Chênh lệch lớn nhất với tem chính/)
            .last();
          await delta.waitFor();
          await delta.evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await p.waitForTimeout(400);
          await shot('calibration');
          await p.getByText('Xem chi tiết hiệu chuẩn', { exact: true }).last().click();
        }
        if (process.env.DIRECT) await click('Đúng');
        else {
          await click('Sai');
          await click('Kiểm tra chiều dài');
          await info();
          await shot('area');
          assert.match(await p.locator('body').innerText(), /AB =/);
          if (process.env.RECHECK) {
            await click('Sai');
            await click('Kiểm tra lại tem');
            await confirmStamps();
            await click('Sai');
            await click('Kiểm tra chiều dài');
            const a = p.getByLabel('Điểm A', { exact: true }).first();
            await a.scrollIntoViewIfNeeded();
            const box = await a.boundingBox();
            const read = async () => (await p.locator('body').innerText()).match(/AB = [0-9,]+/)?.[0];
            const start = await read();
            await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            await p.mouse.down();
            await p.mouse.move(box.x + box.width / 2 + 24, box.y + box.height / 2 - 24, { steps: 8 });
            await p.mouse.up();
            await p.waitForTimeout(300);
            assert.ok(start);
            assert.notEqual(await read(), start);
          }
          if (process.env.UNMEASURED) {
            await click('Sai');
            await click('Không đo được vết này');
            assert.ok(await btn('Tiếp tục không có số đo').isDisabled());
            await p.getByPlaceholder('Ví dụ không xác định rõ bờ').fill('Không rõ bờ');
            await click('Tiếp tục không có số đo');
          } else if (process.env.MANUAL) {
            await click('Sai');
            await click('Nhập số đo độc lập');
            await p.getByPlaceholder('Ví dụ 5,5').fill('12,5');
            await p.getByText('Phần mềm đo trên ảnh', { exact: true }).last().click();
            await click('Lưu số đo');
          } else await click('Đúng');
        }
        // Hỏi ảnh đo ngay sau khi duyệt viền.
        await click('Đạt');
        assert.equal(await btn('Bỏ qua gán vùng mô').count(), 0);
        if (process.env.NO_TISSUE) {
          await p.getByRole('checkbox', { name: 'Không thể khoanh vùng mô' }).last().click();

          await p.getByPlaceholder('Nhập lý do').fill('Ranh giới mô không rõ');
        } else {
          await click('Khoanh vùng mô trên ảnh');
          await p.getByTestId('loai-mo-granulation').click();
          await draw(0.09);
          await shot('tissue');
          await p.getByTestId('hoan-tac-cac-vung').click();
          await p.getByTestId('lam-lai-cac-vung').click();
          if (process.env.MULTI) {
            await p.getByTestId('loai-mo-slough').click();
            await draw(0.05);
            await p.getByTestId('hoan-tac-cac-vung').click();
          }
          await p.waitForTimeout(700);
          await shot('beforeform');
          await click('Xong');
        }
      }
      await p.waitForTimeout(1300);
      await shot('evaluate');
      await info();
      const draft = await p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2')));
      assert.equal(draft.images.length, before.images.length + cycle * 5);
      assert.equal(draft.evaluations.length, before.evaluations.length + cycle);
      assert.equal(draft.wounds.length, before.wounds.length);
      assert.ok(draft.captureDrafts.at(-1).annotation.criteria);
      assert.equal(await btn('Lưu ảnh và phiếu').count(), 0);
      const tap = async (id) => {
        await p.getByTestId(id).last().click();
        await p.waitForTimeout(240);
      };
      const pick = async (id, option) => {
        if (await p.getByTestId(id + '-mo-bang').count()) await tap(id + '-mo-bang');
        await tap(id + '-' + option);
      };
      if (sections) {
        assert.equal(await btn('Khoanh vết thương').count(), 0);
      }
      if (process.env.NEW) {
        const date = p.getByTestId('thoi-diem-khoi-phat').last();
        await date.waitFor();
        assert.equal(await date.inputValue(), '');
        assert.equal(await p.getByText('Mức độ xác định nguyên nhân').count(), 0);
        await shot('intake');
        if (process.env.QUICK) {
          await p.getByTestId('nguyen-nhan-thuong-dung').getByRole('radio', { name: 'Bỏng nhiệt' }).click();
        } else {
          await click('Chọn nguyên nhân');
          const search = p.getByTestId('tim-nguyen-nhan').last();
          await search.fill('tm');
          await p.getByRole('radio', { name: 'Suy tĩnh mạch', exact: true }).last().waitFor();
          await search.fill(process.env.UNKNOWN ? 'khong ro' : 'bong');
          await shot('causes');
          await p
            .getByRole('radio', { name: process.env.UNKNOWN ? 'Chưa xác định' : 'Bỏng nhiệt', exact: true })
            .last()
            .click();
        }
        if (process.env.BLANK) {
          assert.ok(process.env.UNKNOWN);
        } else if (process.env.UNKNOWN) {
          await click('Không rõ ngày');
          assert.equal(await date.count(), 0);
        } else {
          await click('Tính lùi');
          await p.getByRole('textbox').last().fill('2');
          await click('tuần');
          await p
            .getByRole('button', { name: /Dùng ngày [0-9]/ })
            .last()
            .click();
          await click('Sửa thông tin vết thương');
          assert.match(await date.inputValue(), /^\d{2}\/\d{2}\/\d{4}$/);
          await date.fill('29022024');
          assert.match(await p.getByTestId('tom-tat-khoi-phat').innerText(), /29.02.2024/);
        }
        await shot('entered');
      } else assert.equal(await p.getByTestId('chon-nguyen-nhan').count(), 0);
      if (sections) {
        await p
          .getByRole('checkbox', { name: /Mô hạt/ })
          .last()
          .click();
      } else if (process.env.REGIONS) {
        // Chọn loại mô đã vẽ: tỷ lệ của vùng được ghi kèm.
        await tap('tc-bed-tissue-granulation');
      } else if (!process.env.NO_TISSUE) await tap('tc-bed-tissue-granulation');
      await click('Tiếp tục');
      await pick('tc-size-edge', 'rolled');
      await tap('tc-size-undermining-none');
      await tap('tc-size-depth-class-superficial');
      if (process.env.FORM_RESUME) {
        const resumeUrl = p.url();
        await click('Tùy chọn phiếu');
        await click('Tạm dừng và thoát');
        await go(resumeUrl.slice(base.length));
        if (await btn('Tiếp').count()) await click('Tiếp');
        await p.getByTestId('so-buoc').waitFor();
        await p.waitForTimeout(1000);
        await click('Quay lại');
        await click('Quay lại');
        await click(sections ? 'Về phiếu đánh giá' : 'Đúng');
        if (!(await p.getByTestId('tc-size-edge-rolled').count())) await click('Tiếp tục');
        assert.equal(await p.getByTestId('tc-size-edge-rolled').last().getAttribute('aria-checked'), 'true');
      }
      if (process.env.BACK) {
        await click('Quay lại');
        await click(sections ? 'Quay lại' : 'Chỉnh vùng mô');
        await click(sections ? 'Về phiếu đánh giá' : 'Xong');
        await p.waitForTimeout(1000);
        if (!(await p.getByTestId('tc-size-edge-rolled').count())) await click('Tiếp tục');
        assert.equal(
          (await p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2')))).captureDrafts.at(-1)
            .annotation.criteria.entries['size-edge'].value,
          'rolled',
        );
      }
      await click('Tiếp tục');
      await tap('tc-exu-amount-none');
      if (process.env.FILTER) {
        await tap('tc-peri-skin-dermatitis');
        await tap('tc-peri-skin-dry');
        assert.equal(await p.getByTestId('tc-peri-skin-dermatitis').last().getAttribute('aria-checked'), 'true');
      }
      await tap('tc-peri-skin-intact');
      await click('Tiếp tục');
      await pick('nguon', 'doctor_exam');
      await tap('tc-sym-pain-3');
      if (await p.getByTestId('tc-course-progress-insufficient').count()) await tap('tc-course-progress-insufficient');
      await click('Tiếp tục');
      await tap('tc-sym-infection-none_observed');
      await click('Xem lại');
      await info();
      if (process.env.BLANK) {
        await btn('Bổ sung').waitFor();
        assert.equal(await btn('Lưu ảnh và phiếu').count(), 0);
        await click('Bổ sung');
        await click('Không rõ ngày');
        await click('Xem lại');
      }
      await btn('Lưu ảnh và phiếu').waitFor();
      assert.equal(await p.getByTestId('ke-hoach-theo-doi').count(), 0);
      assert.doesNotMatch(await p.locator('body').innerText(), /Hướng theo dõi|Ngày tái đánh giá/);
      assert.equal(await p.getByTestId(/^sua-nhom-/).count(), 3);
      await shot('review');
      await info();
      if (process.env.REVIEW_EDIT)
        for (const i of [1, 2, 3]) {
          await p.getByTestId('sua-nhom-' + i).click();
          await p
            .getByLabel(new RegExp('^Bước ' + [1, 3, 4][i - 1] + '/5'))
            .last()
            .waitFor();
          await click('Xem lại');
          await btn('Lưu ảnh và phiếu').waitFor();
        }
      await p.getByTestId('kiem-chung-bo-anh').waitFor();
      assert.ok(draft.captureDrafts.at(-1).shots.every((x) => !x.capture.visualReview.framing));
      assert.equal(await btn('Xem màu hiệu chỉnh theo tem').count(), 0);
      if (process.env.WARNINGS) {
        await p.getByTestId('canh-bao-anh-2').waitFor();
        if (!sections) await click('Xem ảnh 2');
        assert.match((await p.locator('body').innerText()).replaceAll('\u00a0', ' '), /Gần trùng ảnh 1/);
      }
      if (process.env.PRIMARY && !sections) {
        await click('Xem ảnh 1');
        await click('Chụp lại ảnh này');
        await click('Chụp lại');
        await p.getByTestId('nut-chup-bo').click();
        await accept();
        await p.getByTestId('anh-duong-vien').waitFor();
        await p.waitForTimeout(500); // Chân màn vừa dựng lại sau khi thay ảnh, bấm ngay có thể trượt.
        if (!(await btn('Sai').count())) {
          if (!(await p.getByTestId('ve-vien-moi').count())) await click('Khoanh thủ công');
          await draw(0.21);
          await click('Lưu đường viền');
        }
        await click('Sai');
        await click('Kiểm tra chiều dài');
        await click('Đúng');
        await p.getByTestId('so-buoc').waitFor();
        if (process.env.NEW) {
          assert.match(await p.getByTestId('tom-tat-khoi-phat').innerText(), /29.02.2024/);
          assert.match(await p.locator('body').innerText(), /Bỏng nhiệt/);
        }
        assert.equal(await p.getByTestId('tc-size-edge-rolled').last().getAttribute('aria-checked'), 'true');
        await click('Ghi lý do không khoanh được');
        await p.getByLabel('Lý do không khoanh được vùng mô').last().fill('Ranh giới mô không rõ');
        assert.equal(await btn('Tiếp tục').count(), 0);
        await click('Xem lại');
        await btn('Lưu ảnh và phiếu').waitFor();
      }
      if (!sections && process.env.RETAKE) {
        await click('Xem ảnh 3');
        await click('Chụp lại ảnh này');
        await p.getByTestId('nut-chup-bo').click();
        await accept();
        await p.getByTestId('kiem-chung-bo-anh').waitFor();
      }
      if (process.env.COVER) {
        await click('Xem ảnh 2');
        await click('Đặt làm ảnh bìa');
        await click('Xem ảnh 1');
      }
      if (sections) {
        assert.ok(await btn('Lưu ảnh và phiếu').isDisabled());
        assert.equal(await p.getByTestId('du-tieu-chi').count(), 0);
        await click('Chọn độ phủ để lưu');
        await p.waitForTimeout(250);
        const sectionTop = await p.getByTestId('tong-quan-do-phu').boundingBox();
        const headerBottom = await p.getByTestId('khung-tieu-de').last().boundingBox();
        assert.ok(
          sectionTop.y >= headerBottom.y + headerBottom.height - 1 &&
            sectionTop.y < headerBottom.y + headerBottom.height + 55,
          JSON.stringify({ sectionTop, headerBottom }),
        );
        assert.ok(await p.getByRole('radio', { name: 'Đã phủ đủ' }).evaluate((el) => el === document.activeElement));
        await shot('coverage');
        await checkCoverage();
        if (process.env.PARTIAL) await shot('reason');
        await p.getByTestId('du-tieu-chi').waitFor();
        if (process.env.REVIEW_RESUME) {
          await click('Tùy chọn phiếu');
          await click('Tạm dừng và thoát');
          await go('/doctor');
          const task = p.getByTestId(/^dang-lam-/).first();
          await task.waitFor();
          if (process.env.NEW) assert.match(await task.innerText(), /Gót chân trái/);
          await task.click();
          await p.getByTestId('kiem-chung-bo-anh').waitFor();
          await p.getByTestId('du-tieu-chi').waitFor();
          if (process.env.PARTIAL)
            assert.equal(await p.getByPlaceholder('Ví dụ không thể xoay chân').inputValue(), 'Không thể đổi tư thế');
        }
        if (process.env.ZOOM) {
          await click('Xem phần 1');
          await p
            .getByLabel('Phóng to phần 1', { exact: true })
            .last()
            .evaluate((el) => el.scrollIntoView({ block: 'start' }));
          await p.waitForTimeout(300);
          await shot('pair');
          await p.getByLabel('Phóng to phần 1', { exact: true }).last().click();
          await click('Đóng');
          await click('Thu gọn');
        }
        if (process.env.RETAKE) {
          const part = process.env.FIRST ? 1 : 3;
          await click('Xem phần ' + part);
          await click('Chụp lại phần ' + part);
          await btn('Tiếp tục tự chụp').waitFor();
          await p.getByTestId('vung-chong-lan').waitFor({ state: part === 1 ? 'hidden' : 'visible' });
          await p.waitForTimeout(550);
          await shot('retake');
          const bar = await p.getByTestId('screen-footer').last().boundingBox();
          const shutter = await p.getByTestId('nut-chup-bo').boundingBox();
          // Dải 5 ảnh nằm trên nút chụp.
          for (const [k, limit] of [
            ['khung-camera', bar],
            ['huong-dan-chup', bar],
            ['dai-anh', shutter],
          ]) {
            const rect = await p.getByTestId(k).last().boundingBox();
            assert.ok(rect && rect.y + rect.height <= limit.y + 1, JSON.stringify({ k, rect, limit }));
          }
          await p.getByTestId('nut-chup-bo').click();
          await accept();
          await p.getByTestId('kiem-chung-bo-anh').last().waitFor();
          assert.ok(await btn('Lưu ảnh và phiếu').isDisabled());
          await checkCoverage();
        }
      }
      await p
        .getByTestId(sections ? 'tong-quan-do-phu' : 'kiem-chung-bo-anh')
        .evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await p.waitForTimeout(380);
      await shot('completed');
      const flagged =
        (await p
          .getByTestId(/^canh-bao-anh-\d$/)
          .filter({ visible: true })
          .count()) > 0;
      if (!sections) {
        // Ảnh lớn trải hết bề ngang thẻ. Chạm ô hoặc vuốt ảnh thì số ảnh và ảnh lớn đổi cùng nhau.
        const pager = p.getByTestId('xem-anh-bo').last();
        const card = await p.getByTestId('ket-qua-chinh').last().boundingBox();
        assert.ok(Math.abs((await pager.boundingBox()).width - card.width) <= 2, 'ảnh lớn không trải hết thẻ');
        const at = async (n) => {
          await p.waitForFunction(
            (n) => [...document.querySelectorAll('[data-testid="so-anh-bo"]')].pop()?.textContent === `${n}/5`,
            n,
          );
          await p.waitForFunction((n) => {
            const box = [...document.querySelectorAll('[data-testid="xem-anh-bo"]')].pop().getBoundingClientRect();
            const page = [...document.querySelectorAll(`[data-testid="anh-bo-${n}"]`)].pop().getBoundingClientRect();
            return Math.abs(box.left - page.left) < 3;
          }, n);
        };
        await p.getByTestId('chon-dai-dien-4').last().click();
        await at(4);
        await p.getByTestId('anh-bo-4').evaluate((el) => {
          let scroller = el.parentElement;
          while (!/auto|scroll/.test(getComputedStyle(scroller).overflowX)) scroller = scroller.parentElement;
          // react-native-web thay scrollTo của phần tử bằng bản nhận { x, y }, nên gọi thẳng hàm gốc.
          Element.prototype.scrollTo.call(scroller, { left: el.clientWidth * 4, behavior: 'smooth' });
        });
        await at(5);
        await p.getByTestId('anh-bo-5').click();
        await p.getByTestId('xem-anh-lon').waitFor();
        await p.getByRole('button', { name: 'Đóng ảnh' }).click();
        await p.getByTestId('xem-anh-lon').waitFor({ state: 'detached' });
        await p.getByTestId('chon-dai-dien-1').last().click();
        await at(1);
      }
      if (flagged) {
        // Dải ảnh là lối xem cảnh báo duy nhất: chạm ô có dấu thì lý do hiện ngay trên ảnh.
        const marked = p.getByTestId(/^canh-bao-anh-\d$/).filter({ visible: true });
        for (let i = 0; i < (await marked.count()); i++) {
          const n = (await marked.nth(i).getAttribute('data-testid')).slice(-1);
          await p
            .getByRole('button', { name: new RegExp(`^Xem (ảnh|phần) ${n}(,|$)`) })
            .last()
            .click();
          await p
            .getByTestId('ly-do-canh-bao')
            .or(p.getByText(new RegExp(`^Phần ${n} · `)))
            .last()
            .waitFor();
        }
        await shot('warnings');
      }
      await click('Lưu ảnh và phiếu');
      // Hộp cảnh báo chỉ hiện khi còn ảnh có cảnh báo mà bác sĩ chưa xem lúc chụp hay ở bước này.
      await p.waitForTimeout(700);
      if (await btn('Xem lại ảnh').count()) {
        assert.ok(flagged);
        await click('Xem lại ảnh');
        await click('Lưu ảnh và phiếu');
        await click('Đã xem, lưu phiếu');
      }
      if (await p.getByTestId('hoi-anh-dat').count()) await click('Đạt');
      await p.waitForURL(/\/evaluations\//);
      await p.waitForTimeout(900);
      const data = await p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2')));
      if (process.env.NEW) {
        const demographic = data.patients.find((x) => x.id === 'p-1').demographics.at(-1);
        assert.equal(demographic.age, 43);
        assert.equal(demographic.sex, 'Nữ');
        const created = data.wounds.at(-1);
        assert.ok(!('confirmation' in created.cause));
        assert.equal(created.cause.group, process.env.UNKNOWN ? 'unknown_cause' : 'burn');
        assert.equal(created.cause.subtype, process.env.UNKNOWN ? null : 'thermal_burn');
        assert.equal(created.onsetDate, process.env.UNKNOWN ? undefined : '2024-02-29');
        assert.equal(!!created.onsetUnknown, !!process.env.UNKNOWN);
        assert.match(created.location, /Sát bờ ngoài/);
        assert.equal(data.wounds.at(-1).locationCode.side, 'left');
      }
      assert.equal(await p.getByTestId('survey-after-save').count(), 0);
      assert.match(await p.getByTestId('da-luu-phieu').innerText(), /Đã lưu đánh\s+giá/);
      await shot('saved');
      const set = data.captureSets.at(-1);
      assert.equal(set.imageIds.length, 5);
      if (process.env.SERIES && !process.env.RETAKE) {
        const triggers = set.imageIds.map((id) => data.images.find((im) => im.id === id).capture.shutter);
        assert.equal(triggers.filter((s) => s.trigger === 'steady_auto').length, sections ? 1 : 5);
      }
      if (process.env.AUTO && !process.env.RETAKE) {
        const triggers = set.imageIds.map((id) => data.images.find((im) => im.id === id).capture.shutter);
        assert.equal(triggers.filter((s) => s.trigger === 'steady_auto').length, 1);
        assert.equal(triggers[0].holdMs, 3000);
        assert.equal(triggers[0].stabilitySource, 'preview_frames');
        assert.ok(triggers.slice(1).every((s) => s.trigger === 'manual'));
      }
      if (sections && process.env.UNABLE)
        assert.equal(
          data.images.find((im) => im.id === set.representativeImageId).unavailableAreaReason,
          'Không đặt được thước',
        );
      if (process.env.COLOR)
        for (const im of data.images.filter((i) => set.imageIds.includes(i.id))) {
          const color = im.capture.framing.color;
          assert.equal(color.status, 'estimated');
          assert.equal(color.samples.length, expectedStamps);
          assert.equal(color.validated, false);
        }
      for (const im of data.images.filter((i) => set.imageIds.includes(i.id))) {
        assert.equal(im.capture.framing.mode, sections ? 'sections' : 'standard');
        const { stamps, readings } = im.capture.framing;
        assert.equal(stamps.length, expectedStamps);
        assert.equal(readings.length, stamps.length);
        readings.forEach((r, i) => {
          assert.equal(r.method, process.env.ASSIST && sections && i === 1 ? 'assisted' : 'automatic');
          assert.deepEqual(r.corners, stamps[i]);
          assert.equal(r.samples.length, 9);
          assert.equal(r.centers.length, 9);
        });
      }
      assert.ok(
        data.images
          .filter((i) => set.imageIds.includes(i.id))
          .every((i) => i.capture.visualReview.framing && i.capture.visualReview.reviewedAt),
      );
      const evaluation = data.evaluations.find((e) => e.id === set.assessmentId);
      assert.ok(
        !('followUp' in evaluation.criteria) && !('reviewDate' in evaluation.criteria) && !('nextReview' in evaluation),
      );
      const rep = data.images.find((im) => im.id === set.representativeImageId);
      if (process.env.COVER) {
        assert.equal(rep.setSeq, 1);
        assert.deepEqual(
          data.images.filter((i) => i.captureSetId === set.id && i.displayCover).map((i) => i.setSeq),
          [2],
        );
      }
      const gran = evaluation.criteria.results.find((r) => r.criterionId === 'bed-gran-pct');
      if (process.env.REGIONS && !process.env.PRIMARY) assert.equal(gran.source, 'region_estimate');
      if (process.env.PRIMARY) {
        assert.notEqual(gran?.source, 'region_estimate');
        assert.equal(evaluation.criteria.results.find((r) => r.criterionId === 'sym-pain').value, 3);
      }
      if (sections) {
        assert.deepEqual(evaluation.criteria.results.find((r) => r.criterionId === 'bed-tissue').value, [
          'granulation',
        ]);
        assert.ok(set.coverageReview?.by);
        assert.equal(set.coverageReview.status, process.env.PARTIAL ? 'partial' : 'full');
        assert.equal(set.coverageReview.captureIds.length, 5);
        if (process.env.PARTIAL) assert.equal(set.coverageReview.reason, 'Không thể đổi tư thế');
        const independent = process.env.MANUAL ? 12.5 : null;
        assert.equal(
          evaluation.criteria.results.find((r) => r.criterionId === 'size-area').status,
          process.env.MANUAL ? 'assessed' : process.env.UNABLE ? 'unable' : 'not_measured',
        );
        if (process.env.MANUAL) assert.match(evaluation.criteria.areaMethod, /Đo độc lập/);
        assert.equal(rep.independentArea?.areaCm2 ?? null, independent);
        assert.equal(data.evaluations.find((e) => e.id === set.assessmentId).areaCm2 ?? null, independent);
        for (const im of data.images.filter((i) => set.imageIds.includes(i.id))) {
          assert.equal(im.frameFit, 'beyond');
          assert.equal(im.capture.framing.whole, false);
          assert.equal(im.capture.framing.stamps.length, expectedStamps);
          assert.ok(!im.stampReview && !im.stampEstimate && !im.label?.outline);
          assert.equal(im.areaCm2, null);
          assert.equal(im.capture.automaticMeasurement.areaCm2, null);
        }
      } else if (process.env.UNMEASURED) {
        assert.equal(rep.unavailableAreaReason, 'Không rõ bờ');
        assert.equal(rep.areaCm2, null);
        assert.equal(evaluation.areaCm2, null);
        assert.ok(!rep.stampReview?.accepted);
      } else {
        assert.equal(rep.stampReview.accepted, !process.env.MANUAL);
        if (!process.env.DIRECT) assert.ok(rep.stampReview.distanceCm > 0);
        assert.equal(rep.stampReview.secondaryCm2.length, expectedStamps - 1);
        if (!process.env.MANUAL) assert.ok(rep.stampReview.secondaryCm2.every((area) => area > 0));
        assert.equal(rep.capture.manualReference.areaCm2, process.env.MANUAL ? 12.5 : null);
        if (process.env.NO_TISSUE || process.env.PRIMARY)
          assert.equal(rep.capture.tissueUnavailableReason, 'Ranh giới mô không rõ');
        else assert.equal(rep.tissue.regions.length, 1);
      }
      assert.ok(!rep.target);
      assert.ok(p.url().includes(set.assessmentId));
      assert.equal(data.images.length, draft.images.length + 5);
      assert.equal(data.evaluations.length, draft.evaluations.length + 1);
      assert.ok(!data.captureDrafts.some((x) => x.id === draft.captureDrafts.at(-1).id));
      assert.deepEqual(data.visits, before.visits);
      assert.ok(set.capturedAt && !set.visitId && !rep.visitId);
      savedSets.push(set);
      assert.equal(new Set(savedSets.map((x) => x.id)).size, cycle + 1);
      for (const current of savedSets) {
        assert.ok(data.captureSets.some((x) => x.id === current.id && x.status === 'complete'));
        assert.ok(!data.evaluationDrafts.some((d) => d.captureSetId === current.id));
        assert.ok(
          data.evaluations.some(
            (e) =>
              e.id === current.assessmentId &&
              e.imageId === current.representativeImageId &&
              e.criteria.captureSetId === current.id &&
              !e.visitId,
          ),
        );
        assert.ok(
          data.images
            .filter((i) => current.imageIds.includes(i.id))
            .every((i) => !i.visitId && i.status !== 'excluded'),
        );
      }
      console.log('PASS', rep.id, rep.stampReview?.areaCm2 ?? rep.independentArea?.areaCm2 ?? null);
    }
    if (process.env.TWICE) {
      await go('/patients/p-1');
      await p.getByText('Lịch sử khám', { exact: true }).first().click();
      await p.getByTestId('lan-kham-' + savedSets[1].id).waitFor();
      await shot('history');
      await p.getByTestId('lan-kham-' + savedSets[0].id).click();
      await info();
      console.log('PASS hai bộ trong ngày có hai phiếu chính thức riêng');
    }
  } catch (e) {
    await info();
    await shot('error');
    throw e;
  } finally {
    await browser.close();
  }
  assert.deepEqual(errors, []);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
