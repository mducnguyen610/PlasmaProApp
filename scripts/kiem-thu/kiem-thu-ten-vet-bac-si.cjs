// node scripts/kiem-thu/kiem-thu-ten-vet-bac-si.cjs dist
const assert = require('node:assert/strict');
const { open, serve, pw, KEY } = require('../chung/lib-ba-vai-tro.cjs');
const seed = require('../chung/du-lieu-ho-so-vet.cjs')('2026-12-22');
const extra = `
  const a = d.wounds.find(w => w.id === 'w-3'), b = d.wounds.find(w => w.id === 'w-4');
  b.locationCode = a.locationCode;
  b.location = 'Chi trên · Bàn tay · Trái · sát gốc ngón út, cách nếp cổ tay khoảng 3 cm';
  d.images.find(i => i.id === 'IMG9103').filename = 'BN003_VT01_IMG9103_area_6_cm2.jpg';
`;

async function run() {
  const server = await serve(require('path').resolve(process.argv[2] || 'dist'));
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const { page, go } = await open(browser, server.base, 'doctor', {
      width: 320,
      height: 568,
      seed: seed.replace('return d;', extra),
    });
    page.setDefaultTimeout(7000);
    const db = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
    const initial = await db();
    const scan = async (screen, expected) => {
      const visible = await page.evaluate(() =>
        [
          document.body.innerText,
          ...Array.from(document.querySelectorAll('[aria-label],input,textarea'), (e) =>
            [e.getAttribute('aria-label'), e.value, e.placeholder].join(' '),
          ),
        ]
          .join('\n')
          .replace(/\s+/g, ' '),
      );
      assert.doesNotMatch(visible, /VT\d+|mã vết/i, screen + ' còn mã vết');
      for (const patient of initial.patients) {
        assert.ok(!visible.includes(patient.code), screen + ' còn mã hồ sơ trong giao diện hoặc nhãn trợ năng');
      }
      assert.doesNotMatch(visible, /mã hồ sơ|nhập mã bệnh nhân|kiểm tra mã BN/i, screen);
      if (expected) assert.match(visible, expected, screen + ' thiếu vị trí hoặc mô tả');
      console.log('Đạt', screen);
    };
    const site = /Bàn tay trái · mu bàn tay/;
    for (const [url, expected] of [
      ['/doctor'],
      ['/doctor/patients'],
      ['/doctor/images'],
      ['/doctor/devices'],
      ['/devices/d-1'],
      ['/patients/p-3', site],
      ['/wounds/w-3', site],
      ['/wounds/w-3?the=phac-do', site],
      ['/visits/V-S?patientId=p-3&woundId=w-3', site],
      ['/capture?bn=p-3', /sát gốc ngón út/],
      ['/doctor/images?scanned=p-3', site],
      ['/doctor/evaluations'],
      ['/notifications'],
      ['/visits/V-S?patientId=p-3', site],
      ['/reports/r-93', site],
      ['/plan/p-3?woundId=w-3', site],
      ['/wound-history/w-3', site],
      ['/compare/w-3', site],
      ['/evaluate/w-3', site],
      ['/guided-capture?woundId=w-3'],
      ['/images/IMG9103', site],
    ]) {
      await go(url);
      await scan(url, expected);
    }
    await page.getByText('Thông tin chụp và lịch sử sửa', { exact: true }).click();
    await scan('Thông tin kỹ thuật', /IMG9103_area_/);
    await page.getByText('Sửa phần tên ảnh', { exact: true }).click();
    await scan('Sửa tên ảnh', /IMG9103_area_/);
    await go('/wound-edit/w-3');
    await scan('Sửa vị trí', /sát gốc ngón út/);
    await page.locator('input[value="mu bàn tay"]').fill('gần ngón cái');
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await scan('Xác nhận', /gần ngón cái/);
    await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await page.waitForTimeout(800);
    const after = await db();
    assert.match(after.wounds.find((w) => w.id === 'w-3').location, /gần ngón cái/);
    const links = (d) => [
      d.wounds.map((w) => [w.id, w.patientId, w.code]),
      d.images.map((i) => [i.id, i.woundId, i.filename]),
      d.evaluations.map((e) => [e.id, e.woundId]),
      d.reports.map((r) => [r.id, r.woundId, r.content]),
    ];
    assert.deepEqual(links(after), links(initial));
    assert.deepEqual(page.errors, []);
    console.log('Đạt sửa mô tả, giữ nguyên mã và liên kết dữ liệu');
  } finally {
    await browser.close();
    server.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
