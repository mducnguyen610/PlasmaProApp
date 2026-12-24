// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// node scripts/da-bo/kiem-thu-phieu-danh-gia.cjs <baseURL> [thư mục ảnh]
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
        'sym-pain':3,'sym-infection':false,'course-progress':'improving'};
      const results = cat.criteria.map(c => ({criterionId:c.id, name:c.name, status:c.id in vals?'assessed':'empty',
        unit:c.unit, value:vals[c.id]??null, source:c.unit?'estimate':'manual'}));
      const img = {...d.images[0], id:'TEST-IMG', woundId:'w-3', patientId:'p-3', areaCm2:88};
      d.images.push(img);
      const e = {id:'demo-ev',woundId:'w-3',patientId:'p-3',doctorId,date:now.slice(0,10),evaluatedAt:now,trend:'improving',areaCm2:5.6,
        imageId:img.id, criteria:{kind:'criteria',imageId:img.id,catalogVersion:cat.version,confirmedBy:doctorId,confirmedAt:now,tissueCoverage:null,
          results,symptomSource:'doctor_exam',followUp:'continue',reviewDate:'2026-12-26',visibleToPatient:false}};
      d.evaluations.push(e,{...e,id:'no-photo',date:'2026-12-15',evaluatedAt:'2026-12-15T05:10:00Z',imageId:null,
        criteria:{...e.criteria,imageId:null,results:[]}});
      localStorage.setItem(key,JSON.stringify(d));
    }, TRIAL_CATALOG);
    await p.goto(base+'/evaluations/demo-ev');
    const main = p.getByTestId('ket-qua-chinh');
    await main.waitFor();
    assert.match(await main.innerText(), /5,6\s*cm²/);
    assert.match(await main.innerText(), /Cải\s*thiện/i);
    const groups = p.getByTestId('ket-qua-danh-muc');
    assert.equal(await groups.locator('[aria-expanded="false"]').count(),6);
    await shot('report');
    await p.getByTestId('anh-phieu').click();
    await btn('Phóng to');
    await p.getByText('2×',{exact:true}).waitFor();
    await btn('Thu nhỏ');
    await btn('Đóng ảnh');
    await btn('Thông tin phiếu');
    await p.getByText('Nguồn triệu chứng',{exact:true}).waitFor();
    await btn('Đóng');
    await p.getByTestId('nhom-ket-qua-2').getByRole('button').click();
    await groups.evaluate(el=>el.scrollIntoView({block:'start'}));
    await shot('detail');
    assert.doesNotMatch(await groups.innerText(), /Chưa\s+nhập|Ước\s+lượng/);
    await btn('Xem nguồn dữ liệu');
    assert.match(await groups.innerText(), /Ước\s+lượng/);
    await btn('Xem lịch sử vết thương');
    await p.waitForURL('**/wound-history/w-3*');
    await p.goto(base+'/evaluations/no-photo');
    await main.waitFor();
    assert.equal(await p.getByTestId('anh-phieu').count(),0);
    assert.doesNotMatch(await main.innerText(), /5,6|Cải\s*thiện/);
    await p.goto(base+'/evaluations/e-demo3');
    await p.getByTestId('tien-trien').waitFor();
    assert.deepEqual(errors,[]);
    console.log('Đạt',width,height);
  } finally { await p.close(); }
}
(async () => {
  const b = await chromium.launch({executablePath:process.env.CHROMIUM});
  try { await Promise.all([check(b,320,568),check(b,390,844)]); }
  finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
