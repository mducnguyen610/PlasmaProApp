// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// node scripts/da-bo/kiem-thu-xem-lai-phieu.cjs <baseURL> [thư mục ảnh]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { TRIAL_CATALOG } = require('../../src/lib/criteriaCatalog.ts');
const base = process.argv[2] || 'http://127.0.0.1:8679';
async function check(browser, width, height) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const btn = name => p.getByRole('button', { name, exact: true }).last().click();
  const shot = async name => {
    await p.waitForTimeout(400);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.argv[3]) await p.screenshot({ path: process.argv[3]+'/'+width+name+'.png' });
  };
  try {
    await p.goto(base);
    await require('../chon-vai-tro.cjs')(p,'bacsi');
    await p.evaluate(cat => {
      const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
      const doctorId = d.accounts.find(x => x.username === 'bacsi').id, now = '2026-12-19T05:10:00.000Z';
      const vals = {'size-length':3.5,'size-width':2,'size-area':5.6,'size-edge':'attached','bed-necrotic-pct':10,
        'bed-gran-pct':70,'bed-gran-quality':'healthy','exu-amount':'low','exu-type':'serous','peri-skin':['intact'],
        'sym-pain':3,'sym-infection':['none_observed'],'course-progress':'improving'};
      const results = cat.criteria.map(c => ({criterionId:c.id, name:c.name, status:c.id in vals?'assessed':'empty',
        unit:c.unit, value:vals[c.id]??null, source:c.unit?'estimate':'manual'}));
      const img = {...d.images[0], id:'TEST-IMG', woundId:'w-3', patientId:'p-3', areaCm2:5.6};
      d.images.push(img);
      const e = {id:'demo-ev',woundId:'w-3',patientId:'p-3',doctorId,date:now.slice(0,10),evaluatedAt:now,trend:'improving',areaCm2:5.6,
        imageId:img.id, criteria:{kind:'criteria',imageId:img.id,catalogVersion:cat.version,confirmedBy:doctorId,confirmedAt:now,tissueCoverage:null,
          results,symptomSource:'doctor_exam',followUp:'continue',reviewDate:'2026-12-26',visibleToPatient:false}};
      d.evaluations.push(e,{...e,id:'no-photo',date:'2026-12-15',evaluatedAt:'2026-12-15T05:10:00Z',imageId:null,
        criteria:{...e.criteria,imageId:null,results:[]}});
      d.evaluationDrafts=[{id:'r1',evaluationId:'new-ev',doctorId,woundId:'w-3',patientId:'p-3',imageId:img.id,createdAt:now,updatedAt:now,criteria:{...e.criteria,version:cat.version,step:3,entries:Object.fromEntries(results.filter(x=>x.status==='assessed').map(x=>[x.criterionId,x]))}}];
      localStorage.setItem(key,JSON.stringify(d));
    }, TRIAL_CATALOG);
    await p.goto(base+'/wound-assessments/w-3');
    const draft = p.getByTestId('the-phieu-nhap');
    assert.match(await draft.innerText(), /Xem lại/);
    assert.doesNotMatch(await draft.innerText(), /4\/6/);
    assert.match(await p.getByTestId('danh-gia-gan-nhat').innerText(), /V1.0/);
    await shot('draft');
    await draft.getByRole('button',{name:/^Tiếp tục phiếu đánh giá nháp/}).click();
    const id = name => p.getByTestId(name).last();
    await id('du-tieu-chi').waitFor();
    // Biểu tượng phóng to chỉ nằm trong thẻ kết quả ở màn xem lại.
    const summaryText = async () => (await id('ket-qua-chinh').innerText()).replace(/[\uE000-\uF8FF]/g,'').replace(/\s+/g,' ').trim();
    const summary = await summaryText();
    assert.match(await id('du-tieu-chi').innerText(), /Đã đủ mục bắt buộc/);
    assert.doesNotMatch(summary, /Kích thước/);
    assert.match(summary,/5,6\s*cm²/);
    assert.match(await id('trang-thai-nhap').innerText(),/Đã lưu nháp/);
    await id('anh-phieu').waitFor();
    await shot('review');
    const thumb = await id('ket-qua-chinh').getByTestId('anh-phieu').boundingBox();
    assert.ok(thumb.width >= 48 && thumb.height <= 80);
    await id('anh-phieu').click();
    await btn('Phóng to');
    await btn('Đóng ảnh');
    // Thay đổi cuối màn phải được tự lưu ngay cả khi không bấm chuyển bước.
    await id('ngay-undetermined').click();
    await id('nhap-chua-luu').waitFor({timeout:600});
    assert.equal(await id('trang-thai-nhap').count(),0);
    await id('trang-thai-nhap').waitFor();
    const data = () => p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2')));
    const saved = (await data()).evaluationDrafts;
    assert.deepEqual(saved.map(x => [x.id,x.criteria.reviewDate]),[['r1','undetermined']]);
    await p.reload();
    await id('ngay-undetermined').waitFor();
    assert.equal(await id('ngay-undetermined').getAttribute('aria-checked'),'true');
    await id('ket-qua-danh-muc').evaluate(el => el.scrollIntoView({block:'start'}));
    await id('nhom-ket-qua-2').getByRole('button').first().click();
    await shot('review-groups');
    assert.match(await id('nhom-ket-qua-2').innerText(), /70%/);
    await id('nhom-ket-qua-2').getByRole('button').first().click();
    for (let n=1;n<=6;n++) {
      await id('sua-nhom-'+n).click();
      await id('so-buoc').waitFor();
      assert.equal((await id('so-buoc').innerText()).replace(/\u00a0/g, ' '), 'Bước '+Math.ceil(n/2)+'/3');
      const stepBox = await id('so-buoc').boundingBox(), title = await id('ten-nhom').boundingBox();
      assert.ok(stepBox.y + stepBox.height <= title.y);
      await btn('Xem lại');
      await p.waitForTimeout(600); // Chờ hết khoảng chống nhấn liên tiếp của thanh thao tác.
      await id('du-tieu-chi').waitFor();
    }
    await btn('Lưu phiếu');
    const prompt = id('survey-after-save');
    await prompt.waitFor();
    await shot('review-saved');
    await prompt.getByRole('button',{name:'Thực hiện khảo sát',exact:true}).waitFor();
    const box = await prompt.boundingBox();
    assert.ok(Math.abs(box.x + box.width/2 - width/2) < 2);
    assert.ok(Math.abs(box.y + box.height/2 - height/2) < 2);
    await btn('Để sau');
    await p.waitForURL('**/evaluations/new-ev*');
    assert.equal(await summaryText(),summary);
    assert.equal(await p.getByTestId('sua-nhom-1').count(),0);
    const final = await data();
    assert.equal(final.evaluationDrafts.length,0);
    assert.deepEqual(final.evaluations.filter(e => e.id === 'new-ev').map(e => e.criteria.reviewDate),['undetermined']);
    assert.deepEqual(errors,[]);
    console.log('Đạt',width,height);
  } finally { await p.close(); }
}
(async () => {
  const b = await chromium.launch({executablePath:process.env.CHROMIUM});
  try { await Promise.all([check(b,320,568),check(b,390,844)]); }
  finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
