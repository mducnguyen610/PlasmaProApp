// Thực hành qua giao diện trước khi mở camera. Không đặt cờ hoàn thành thay bác sĩ.
// Đi qua mọi bài đang mở, dù là cả khóa hay chỉ các bài còn thiếu của một chế độ. Trả về số thứ tự các bài đã học.
const assert = require('node:assert/strict');
module.exports = async function learn(page, snap) {
  const id = (key) => page.getByTestId(key).last();
  const open = page.getByTestId(/^hoc-chup-\d$/).filter({ visible: true });
  const click = async (name) => {
    await page.getByRole('button', { name, exact: true }).last().click();
    await page.waitForTimeout(390);
  };
  await open.first().waitFor();
  const done = [];
  while ((await open.count()) && done.length < 6) {
    const i = Number((await open.last().getAttribute('data-testid')).slice(-1));
    assert.ok(!done.includes(i), 'Bài ' + i + ' bị lặp');
    done.push(i);
    assert.equal(await page.getByTestId('nut-chup-bo').count(), 0);
    assert.equal(await page.locator('video').count(), 0);
    if (snap) await snap('course' + i);
    if (i === 2 || i === 3 || i === 5) {
      for (let k = 2; k <= 5; k++) {
        await click('Thử ảnh ' + k);
        assert.match(await id('hoc-chup-' + i).innerText(), new RegExp(k + '/5'));
        if (snap && k === 2) await snap('practice' + i);
      }
    }
    if (i === 4) {
      await click('Bấm chụp ngay');
      await page
        .getByText(/Cần thấy đủ tem trước/)
        .last()
        .waitFor();
      await click('Đưa tem vào khung');
      await page.waitForTimeout(300);
    } else
      await click(
        (await page.getByRole('button', { name: 'Xong', exact: true }).filter({ visible: true }).count())
          ? 'Xong'
          : 'Tiếp tục',
      );
  }
  return done;
};
