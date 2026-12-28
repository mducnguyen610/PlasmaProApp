// node scripts/kiem-thu/kiem-thu-ho-so-thong-bao-bac-si.cjs <URL web tĩnh>
// Dữ liệu mô phỏng riêng trong trình duyệt, không chạm hồ sơ ngoài phiên thử.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const chonVaiTro = require('../chung/chon-vai-tro.cjs');

async function check(browser, width, height) {
  const p = await browser.newPage({ viewport: { width, height }, baseURL: process.argv[2] });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const id = (key) => p.getByTestId(key);
  const read = async (locator) => (await locator.innerText()).replace(/\s+/g, ' ');
  const close = async (panel) => {
    await panel.getByRole('button', { name: 'Đóng', exact: true }).click();
    await panel.waitFor({ state: 'hidden' });
  };
  try {
    await p.goto('/');
    await chonVaiTro(p, 'bacsi');
    const ids = await p.evaluate(() => {
      const key = 'plasmapro.demo.v2';
      const d = JSON.parse(localStorage.getItem(key));
      const patient = d.patients.find((x) => x.code === 'BN001');
      delete patient.birthYear;
      delete patient.birthDate;
      patient.demographics = [{ age: 65, sex: 'Nam', date: '2026-12-01', by: patient.doctorId }];
      const device = d.devices.find((x) => x.id === patient.deviceId);
      device.fault = { at: '2026-12-23T01:00:00Z', message: 'Lỗi máy mô phỏng' };
      const plan = d.plans.find((x) => x.patientId === patient.id);
      plan.confirmed = true;
      plan.status = 'active';
      delete plan.patientAckAt;
      const image = d.images.find((x) =>
        d.patients.some((y) => y.id === x.patientId && y.doctorId === patient.doctorId && !y.archivedAt),
      );
      image.retakeRequested = 'Mờ';
      const report = d.reports.find((r) => r.kind === 'symptom' && !r.handled);
      report.painLevel = 8;
      localStorage.setItem(key, JSON.stringify(d));
      return { patient: patient.id, device: device.id, image: image.id, report: report.id };
    });
    await p.goto('/patients/' + ids.patient);
    assert.match(await read(id('thong-tin-ca-nhan')), /Nam, 65\s+tuổi/);
    await id('xem-loi-thiet-bi').click();
    assert.match(await read(id('chi-tiet-thiet-bi')), /Lỗi máy mô phỏng/);
    await close(id('chi-tiet-ho-so'));
    await id('xem-ghi-chu').click();
    assert.match(await read(id('chi-tiet-ho-so')), /Theo dõi gần đây/);
    await close(id('chi-tiet-ho-so'));

    await p.goto('/notifications');
    const fault = id('tb-loi-may-' + ids.device);
    const report = id('tb-bao-cao-' + ids.report);
    assert.match(await read(report), /Đau nhiều/);
    assert.match(await read(report), /8\/10/);
    assert.ok((await fault.boundingBox()).y < (await report.boundingBox()).y);
    const sheet = id('danh-sach-thong-bao');
    // Nhóm chỉ có một ảnh mở thẳng ảnh đó, nhóm nhiều mục mở bảng chọn.
    assert.match(await id('nhom-chup-lai').getAttribute('aria-label'), /\(1\)/);
    for (const group of ['chua-nhan', 'cho-xac-nhan']) {
      await id('nhom-' + group).click();
      await sheet.waitFor();
      assert.ok((await sheet.getByRole('button').count()) > 1);
      await close(sheet);
    }
    await fault.click();
    await p.waitForURL('**/devices/' + ids.device);
    await p.goto('/notifications?group=reports');
    await report.waitFor();
    assert.ok((await fault.boundingBox()).y < (await report.boundingBox()).y); // Một thứ tự ở mọi lối vào, máy báo lỗi đứng đầu
    await report.click();
    await p.waitForURL('**/reports/' + ids.report);
    await p.goto('/notifications?group=retakes');
    await sheet.getByText(/Mờ/).first().click();
    await p.waitForURL('**/images/' + ids.image);
    assert.deepEqual(errors, []);
    console.log('PASS hồ sơ và thông báo bác sĩ', width);
  } finally {
    await p.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const [w, h] of [
      [320, 568],
      [390, 844],
    ])
      await check(browser, w, h);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
