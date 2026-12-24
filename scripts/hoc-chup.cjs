// Thực hành qua giao diện trước khi mở camera. Không đặt cờ hoàn thành thay bác sĩ.
const assert = require('node:assert/strict');
module.exports = async function learn(page, snap) {
  const id = key=>page.getByTestId(key).last();
  const click = async name=>{
    await page.getByRole('button',{name,exact:true}).last().click();
    await page.waitForTimeout(390);
  };
  await id('hoc-chup-0').waitFor();
  for(let i=0;i<5;i++){
    await id('hoc-chup-'+i).waitFor();
    assert.equal(await page.getByTestId('nut-chup-bo').count(),0);
    assert.equal(await page.locator('video').count(),0);
    if (snap) await snap('course'+i);
    if (i===2 || i===3) {
      for (let k=2;k<=5;k++) {
        await click('Thử ảnh '+k);
        assert.match(await id('hoc-chup-'+i).innerText(),new RegExp(k+'/5'));
        if (snap && k===2) await snap('practice'+i);
      }
    }
    if (i===4) {
      await click('Bấm chụp ngay');
      await page.getByText(/Cần thấy đủ tem trước/).last().waitFor();
      await click('Đưa tem vào khung');
    } else await click('Tiếp tục');
  }
};
