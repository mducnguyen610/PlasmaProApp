// Hộp thông báo của ba vai trò luôn ở giữa màn hình, ở ba cỡ máy, dùng chung một bộ kiểu chữ:
// tiêu đề 22/31, nội dung 21 (nhãn phụ 18, 19), không chữ đậm ngoài nút, căn trái cùng một mép.
// node scripts/kiem-thu/kiem-thu-hop-giua-man.cjs <thư mục web> [thư mục ảnh]
const assert = require('node:assert/strict');
const path = require('node:path');
const { pw, serve, open } = require('../chung/lib-ba-vai-tro.cjs');
const [WEB, OUT] = process.argv.slice(2);
const SIZES = [
  [320, 568],
  [390, 844],
  [430, 932],
];

// Mỗi đoạn chữ trong hộp: cỡ, giãn dòng, phông, mép trái. Bỏ nút, ô nhập, hình minh họa.
const readText = (el) =>
  [...el.querySelectorAll('*')]
    .filter(
      (x) =>
        [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) &&
        !/ion|material/i.test(getComputedStyle(x).fontFamily) &&
        !x.closest('button,[role=button],input,textarea,svg') &&
        x.getClientRects().length,
    )
    .map((x) => {
      const c = getComputedStyle(x),
        r = x.getBoundingClientRect();
      return {
        text: x.textContent.trim().slice(0, 40),
        size: Math.round(parseFloat(c.fontSize)),
        line: Math.round(parseFloat(c.lineHeight)),
        font: c.fontFamily,
        align: c.textAlign,
        x: Math.round(r.left),
        head: !!x.closest('[role=heading],h1,h2,h3'),
      };
    });

// Xóa nháp của lượt trước, để mỗi bề rộng bắt đầu lại từ bước Kiểm tra ảnh.
const freshLabels = (page) =>
  page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('plasmapro.demo.v2'));
    localStorage.setItem('plasmapro.demo.v2', JSON.stringify({ ...data, labelDrafts: [] }));
    localStorage.removeItem('plasmapro.capture.guidance.seen.v1');
  });

async function run() {
  const srv = await serve(path.resolve(WEB));
  const browser = await pw.chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  let count = 0;
  const fails = [];
  const roles = {
    doctor: ({ page, go, id, tap }) => [
      [
        'minh-hoa-thao-tac',
        'hop-minh-hoa',
        async () => {
          await freshLabels(page);
          await go('/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so', 2500);
          await id('khung-within').click();
          await tap('Bỏ qua hiệu chuẩn');
          await page.waitForTimeout(450);
          await tap('Không có tem');
        },
      ],
      [
        'minh-hoa-chinh-anh',
        'hop-minh-hoa',
        async () => {
          await freshLabels(page);
          await go('/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so', 2500);
          await tap('Thao tác');
          await tap(/^Hướng dẫn$/);
          await id('huong-dan-tu-dau').click();
        },
      ],
      [
        'huong-dan-nhanh',
        'hop-huong-dan-nhanh',
        async () => {
          await go('/doctor/patients');
          await id('mo-huong-dan').click();
        },
      ],
      [
        'dang-xuat',
        'hoi-dang-xuat',
        async () => {
          await go('/doctor/account');
          await tap(/^Đăng xuất/);
        },
      ],
      [
        'luu-tru-ho-so',
        'hop-luu-tru',
        async () => {
          // Hồ sơ đang giữ máy thì không lưu trữ được, nên chọn hồ sơ không giữ máy.
          const free = await page.evaluate(() => {
            const d = JSON.parse(localStorage.getItem('plasmapro.demo.v2'));
            const me = d.patients.find((p) => p.id === d.wounds.find((w) => w.id === 'w-4').patientId).doctorId;
            return d.patients.find(
              (p) => p.doctorId === me && !p.archived && !d.devices.some((x) => x.patientId === p.id),
            )?.id;
          });
          await go(`/patients/${free}`);
          await id('menu-ho-so').click();
          await page.waitForTimeout(450);
          await tap('Lưu trữ hồ sơ');
          await tap('Lưu trữ hồ sơ');
        },
      ],
      [
        'danh-dau-lanh',
        'dialog-confirm',
        async () => {
          await go('/wounds/w-4');
          await id('menu-vet').click();
          await page.waitForTimeout(450);
          await id('menu-da-lanh').click();
        },
      ],
    ],
    patient: ({ page, go, id, tap }) => [
      [
        'luu-bao-cao',
        'dialog-success',
        async () => {
          await go('/report?kind=device');
          await page.getByRole('textbox').locator('visible=true').last().fill('Máy không lên nguồn');
          await tap('Lưu báo cáo');
        },
      ],
      [
        'huong-dan-nhanh',
        'hop-huong-dan-nhanh',
        async () => {
          await go('/patient/schedule');
          await id('mo-huong-dan').click();
        },
      ],
      [
        'dang-xuat',
        'hoi-dang-xuat',
        async () => {
          await go('/patient/account');
          await tap(/^Đăng xuất/);
        },
      ],
    ],
    admin: ({ go, id, tap }) => [
      [
        'khoa-tai-khoan',
        'dialog-danger',
        async () => {
          await go('/admin-account/u-bs2');
          await id('menu-tai-khoan').click();
          await id('khoa-tai-khoan').click();
        },
      ],
      [
        'cap-quyen',
        'dialog-danger',
        async () => {
          await go('/admin-account/u-bs2');
          await id('menu-tai-khoan').click();
          await id('cap-quyen').click();
        },
      ],
      [
        'quyen-vai-tro',
        'bang-quyen',
        async () => {
          await go('/admin/accounts');
          await tap('Thao tác');
          await id('quyen-vai-tro').click();
        },
      ],
      [
        'bo-du-lieu',
        'dialog-danger',
        async () => {
          await go('/admin-criteria/size-area');
          await id('o-ten').fill('Diện tích thử');
          await tap('Quay lại');
        },
      ],
      [
        'khoi-phuc',
        'dialog-danger',
        async () => {
          await go('/admin/account');
          await tap(/^Dữ liệu trình diễn/);
          await tap(/^Khôi phục dữ liệu mô phỏng$/);
        },
      ],
      [
        'huong-dan-nhanh',
        'hop-huong-dan-nhanh',
        async () => {
          await go('/admin/accounts');
          await id('mo-huong-dan').click();
        },
      ],
      [
        'dang-xuat',
        'hoi-dang-xuat',
        async () => {
          await go('/admin/account');
          await tap(/^Đăng xuất/);
        },
      ],
    ],
  };
  await Promise.all(
    Object.entries(roles).map(async ([role, list]) => {
      const t = await open(browser, srv.base, role, {
        scale: OUT ? 2 : 1,
        seed: role === 'doctor' ? require('../chung/du-lieu-danh-gia-6-buoc.cjs')() : undefined,
      });
      const { page } = t;
      page.setDefaultTimeout(4000);
      const id = (x) => page.getByTestId(x).locator('visible=true').last();
      const tap = async (name) => {
        if (name === 'Thao tác') name = /^(Thao tác|Tùy chọn|Mở menu)/;
        await page
          .getByRole('button', { name })
          .or(page.getByRole('menuitem', { name }))
          .locator('visible=true')
          .last()
          .click();
        await page.waitForTimeout(450);
      };
      for (const [name, box, show] of list({ ...t, id, tap }))
        for (const [width, height] of SIZES) {
          const label = `${role} ${width} ${name}`;
          try {
            await page.setViewportSize({ width, height });
            await show();
            await id(box).waitFor();
            await page.waitForTimeout(600);
            const b = await id(box).boundingBox();
            assert.ok(Math.abs(b.x + b.width / 2 - width / 2) <= 1.5, `lệch ngang ${b.x + b.width / 2 - width / 2}`);
            assert.ok(
              Math.abs(b.y + b.height / 2 - height / 2) <= 1.5,
              `lệch dọc ${Math.round(b.y + b.height / 2 - height / 2)}`,
            );
            assert.ok(b.x >= 8 && b.y >= 8, 'hộp chạm mép màn hình');
            const texts = await id(box).evaluate(readText);
            assert.ok(
              texts.some((t) => t.head && t.size === 22 && t.line === 31),
              `tiêu đề ${JSON.stringify(texts.filter((t) => t.head))}`,
            );
            for (const t of texts) {
              assert.ok(!/Bold/.test(t.font), `chữ đậm "${t.text}"`);
              assert.ok(
                t.head || (t.size === 21 && t.line >= 27) || t.size === 19 || t.size === 18,
                `cỡ ${t.size}/${t.line} "${t.text}"`,
              );
              assert.ok(t.align !== 'center', `căn giữa "${t.text}"`);
            }
            // Hai nút cạnh nhau phải cao bằng nhau.
            const buttons = await id(box).evaluate((el) =>
              [...el.querySelectorAll('button,[role=button]')].map((x) => {
                const r = x.getBoundingClientRect();
                return { text: x.textContent.trim(), y: Math.round(r.top), h: Math.round(r.height) };
              }),
            );
            for (const a of buttons)
              for (const c of buttons)
                if (/^(Hủy|Ở lại)$/.test(a.text) && c.text && a !== c)
                  assert.ok(a.y !== c.y || a.h === c.h, `nút "${c.text}" cao ${c.h}, "${a.text}" cao ${a.h}`);
            count++;
          } catch (e) {
            fails.push(`${label}: ${e.message.split('\n')[0]}`);
          }
          if (OUT) await page.screenshot({ path: path.join(OUT, `${role}-${name}-${width}.png`) });
        }
      if (page.errors.length) fails.push(`${role}: ${page.errors[0]}`);
    }),
  );
  fails.forEach((f) => console.log('LỖI', f));
  console.log(`Đạt ${count} lượt hộp, ${fails.length} lỗi.`);
  await browser.close();
  srv.close();
  if (fails.length) process.exitCode = 1;
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
