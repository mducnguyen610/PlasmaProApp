// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// node scripts/da-bo/kiem-thu-ngay-ho-so.cjs http://localhost:8680 [thư mục ảnh]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const seed = require('../du-lieu-ho-so-luot-kham.cjs');
const base = process.argv[2] || 'http://localhost:8680';
async function check(browser, width) {
  const p = await browser.newPage({ viewport: { width, height: width === 320 ? 568 : 844 } });
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const shot = async name => {
    await p.waitForTimeout(450);
    if (process.argv[3]) await p.screenshot({ path: process.argv[3] + '/' + width + name + '.png' });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  };
  const go = async (url, name) => {
    await p.goto(base + url);
    await p.getByTestId('thanh-tieu-de').first().waitFor();
    await shot(name);
  };
  await p.goto(base);
  await require('../chon-vai-tro.cjs')(p, 'bacsi');
  const recent = await p.evaluate(src => {
    const key = 'plasmapro.demo.v2';
    const day = n => new Date(Date.now() + 7*3600000 - n*86400000).toISOString().slice(0,10);
    const d = new Function('d', src.replaceAll('2026-12-08', day(0)).replaceAll('2026-12-01', day(4)))(JSON.parse(localStorage.getItem(key)));
    for (const im of d.images) if (im.patientId === 'p-3') im.demoAsset = 1177;
    // Lượt cũ có phiếu lưu muộn, không ghép ngày lưu với giờ khám.
    const v = { id:'V-old', patientId:'p-3', code:'LK00', startedAt:day(4)+'T03:25:00Z', startedBy:'u-bs1' };
    d.visits.push(v);
    d.evaluations.push({ ...d.evaluations.find(e => e.id === 'e-lk-2'), id:'late', visitId:v.id, imageId:undefined,
      date:day(2), evaluatedAt:day(2)+'T08:00:00Z' });
    localStorage.setItem(key, JSON.stringify(d));
    return day(4).split('-').reverse().slice(0,2).join('/');
  }, seed());
  await go('/patients/p-3','patient');
  assert.match(await p.getByTestId('kham-gan-nhat').innerText(), /Hôm nay · 15:00/);
  await go('/patients/p-3?the=lan-kham','history');
  for (const [id,time] of [['LK02','08:30'],['LK03','15:00']]) assert.ok((await p.getByTestId('lan-kham-'+id).innerText()).includes(time));
  await go('/wounds/w-4','photo');
  assert.match(await p.getByTestId('bo-anh-theo-lan-kham').innerText(), /Hôm nay · 15:00/);
  await p.getByRole('button',{ name:'Chọn lần khám' }).click();
  await shot('picker');
  await p.getByRole('radio',{ name:/LK02.*08:30/ }).click();
  await shot('second');
  assert.match(await p.getByTestId('bo-anh-theo-lan-kham').innerText(), /Hôm nay · 08:30/);
  await go('/wounds/w-4?the=danh-gia','assessment');
  const chart = p.getByTestId('bieu-do-dien-tich');
  await p.getByTestId('diem-dien-tich-LK03').waitFor();
  for (const time of ['08:30', '15:00']) assert.ok((await chart.textContent()).includes(time));
  assert.equal(await p.getByTestId('chi-so-lan-truoc').count(), 1);
  assert.equal(await p.getByTestId('chi-so-lan-dau').count(), 0);
  const late = p.getByTestId('dong-danh-gia-late');
  await late.scrollIntoViewIfNeeded();
  await shot('late');
  assert.ok((await late.innerText()).includes(recent+' · 10:25'));
  assert.match(await p.locator('body').innerText(), /Diễn biến diện tích/);
  assert.doesNotMatch(await p.locator('body').innerText(), /diễn biến (theo )?điểm/i);
  await go('/wound-assessments/w-4','saved');
  await p.getByTestId('lich-su-danh-gia').waitFor();
  assert.ok((await late.innerText()).includes(recent+' · 10:25'));
  const score = /\d+\s*\/\s*32|\d+\s*điểm/i;
  assert.equal(await p.getByTestId('tong-diem-gan-nhat').count(),0);
  assert.doesNotMatch(await p.getByTestId('danh-gia-gan-nhat').innerText(),/\/32|tổng\s+điểm|\d+\s*điểm/i);
  assert.doesNotMatch(await p.getByTestId('lich-su-danh-gia').innerText(),score);
  assert.doesNotMatch(await late.getAttribute('aria-label'),score);
  await late.click();
  await p.getByTestId('phieu-dang-xem').waitFor();
  assert.ok((await p.getByTestId('phieu-dang-xem').innerText()).includes(recent+' · 10:25'));
  await go('/wound-assessments/w-4','saved');
  assert.equal(await p.getByTestId('dien-bien-diem').count(), 0);
  assert.doesNotMatch(await p.locator('body').innerText(), /diễn biến (theo )?điểm|biểu đồ điểm/i);
  await go('/wound-history/w-4','timeline');
  await go('/visits/V-2?patientId=p-3&woundId=w-4','visit');
  assert.match(await p.locator('body').innerText(), /Hôm nay · 08:30/);
  // Nhiều điểm gần nhau từng khiến chạm LK05 mở nhầm LK06 hoặc LK07.
  await p.evaluate(() => {
    const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
    const image = d.images.find(im => im.id === 'IMG9303');
    for (let i = 4; i <= 13; i++) {
      const date = new Date(Date.now() + 7*3600000 - (18-i)*86400000).toISOString().slice(0,10);
      const code = 'LK'+String(i).padStart(2,'0');
      d.visits.push({id:code,code,patientId:'p-3',startedAt:date+'T03:00:00Z',startedBy:'u-bs1'});
      d.images.push({...image,id:'IMG99'+i,visitId:code,captureDate:date,uploadDate:date,areaCm2:3.6-(i%3)*0.1});
    }
    localStorage.setItem(key,JSON.stringify(d));
  });
  await go('/wounds/w-4?the=danh-gia','many');
  const strip = p.getByTestId('cuon-dien-tich');
  await p.getByTestId('diem-dien-tich-LK05').waitFor();
  assert.ok(await strip.evaluate(el => el.scrollWidth > el.clientWidth && Math.abs(el.scrollWidth-el.scrollLeft-el.clientWidth) < 2));
  assert.equal(await p.getByTestId('chi-so-lan-dau').count(), 1);
  const targets = strip.locator('[data-testid^="diem-dien-tich-"], [data-testid^="moc-chua-do-"]');
  assert.equal(await targets.count(), 13);
  const cells = await targets.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().toJSON()).sort((a,b) => a.x-b.x));
  cells.forEach((r,i) => assert.ok(r.width >= 44 && (!i || r.left >= cells[i-1].right - 0.01)));
  const point = p.getByTestId('diem-dien-tich-LK05');
  await point.scrollIntoViewIfNeeded();
  const box = await point.boundingBox();
  await p.mouse.click(box.x+box.width/2,box.y+box.height/2);
  await p.waitForURL('**/images/IMG995*');
  // Hai lần khám cùng ngày của một vết, mỗi lần có một nháp ở bước khác nhau.
  await p.evaluate(version => {
    const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
    const original = d.evaluationDrafts[0];
    d.evaluations = d.evaluations.filter(e => e.id !== 'e-lk-2');
    d.evaluationDrafts = [2,3].map(i => {
      const visitId = 'V-'+i, id = 'set-'+i;
      const ids = i === 2 ? ['IMG9302','IMG9301'] : ['IMG9304','IMG9303'];
      const at = d.visits.find(v => v.id === visitId).startedAt;
      (d.captureSets ??= []).push({id,visitId,patientId:'p-3',woundId:'w-4',doctorId:original.doctorId,imageIds:ids,
        representativeImageId:ids[1],status:'complete',createdAt:at,updatedAt:at});
      ids.forEach((imageId,j) => Object.assign(d.images.find(im => im.id === imageId),
        {captureSetId:id,setSeq:j+1,setRole:j ? 'representative' : 'supporting'}));
      return {...original,id:'draft-'+i,evaluationId:'next-'+i,imageId:ids[1],visitId,captureSetId:id,createdAt:at,updatedAt:at,
        criteria:{version,step:i-1,entries:{}},catalogVersion:'tieu-chi-v'+version};
    });
    localStorage.setItem(key,JSON.stringify(d));
  }, require('../../src/lib/criteriaCatalog.ts').TRIAL_CATALOG.version);
  const click = name => p.getByText(name,{exact:true}).last().click();
  await go('/doctor/evaluations?history=1','done');
  const row = p.getByTestId('danh-gia-late');
  const unfiltered = await row.innerText();
  assert.ok(unfiltered.includes(recent+' · 10:25') && unfiltered.includes('Cập nhật'));
  await p.getByRole('textbox').first().fill('BN003');
  await shot('filter');
  assert.equal(await row.innerText(),unfiltered);
  await go('/doctor/images','sets');
  for (const [id,time] of [['IMG9301','08:30'],['IMG9303','15:00']]) {
    assert.ok((await p.getByTestId('anh-'+id).innerText()).includes(time));
  }
  await go('/visits/V-2?patientId=p-3','two-photos');
  const [a,b] = await Promise.all(['IMG9301','IMG9302'].map(id => p.getByTestId('anh-'+id).boundingBox()));
  assert.ok(Math.abs(a.y-b.y)<1 && a.x+a.width<=b.x);
  const section = p.getByTestId('the-phieu-VT02');
  assert.match(await section.innerText(),/Bản nháp/);
  await section.getByTestId('phieu-nhap-VT02').click();
  await p.waitForURL(/nhap=draft-2/);
  await shot('draft2');
  await p.getByText('LK02 · Gót chân trái',{exact:true}).last().waitFor();
  await p.evaluate(() => {
    const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
    d.captureDrafts = [{id:'other',by:d.evaluationDrafts[1].doctorId,patientId:'p-3',woundId:'w-4',visitId:'V-3',
      params:{woundId:'w-4',visitId:'V-3'},shots:[{key:'test'}],updatedAt:d.evaluationDrafts[1].updatedAt}];
    localStorage.setItem(key,JSON.stringify(d));
  });
  await go('/wounds/w-4','visit3');
  await p.getByRole('button',{name:'Chọn lần khám'}).click();
  await p.getByRole('radio',{name:/LK02/}).click();
  await p.getByTestId('bo-anh-theo-lan-kham').getByText('LK02',{exact:true}).waitFor();
  await click('Đánh giá');
  await shot('keep-visit2');
  const form = await p.getByTestId('phieu-gan-nhat').innerText();
  assert.match(form,/LK02/);
  assert.match(form,/Bước 2\/3/);
  await click('Tiếp tục đánh giá');
  await p.waitForURL(/nhap=draft-2/);
  assert.equal(new URL(p.url()).searchParams.get('visitId'),'V-2');
  await go('/wound-assessments/w-4','both');
  const drafts = () => p.evaluate(() => JSON.parse(localStorage.getItem('plasmapro.demo.v2')).evaluationDrafts);
  const before = await drafts();
  assert.equal(before.length,2);
  assert.equal(await p.getByTestId('the-phieu-nhap').count(),2);
  await p.getByTestId('bo-nhap-draft-2').click();
  await click('Giữ nháp');
  assert.deepEqual(await drafts(),before);
  await p.getByTestId('mo-nhap-draft-3').click();
  await p.waitForURL(/nhap=draft-3/);
  await go('/wound-assessments/w-4','resume');
  await click('Thêm đánh giá mới');
  await p.getByTestId('chua-co-anh').waitFor();
  await shot('blank');
  assert.match(await p.locator('body').innerText(),/Bước 1\/3/);
  await click('Lưu nháp');
  await p.getByTestId('trang-thai-nhap').last().waitFor();
  const after = await drafts();
  assert.equal(after.length,before.length+1);
  assert.deepEqual(after.filter(d => before.some(old => old.id === d.id)),before);
  // Thay cả bộ ở LK02. Hai ảnh cũ và nháp của chúng chỉ còn trong lịch sử.
  await p.evaluate(() => {
    const key = 'plasmapro.demo.v2', d = JSON.parse(localStorage.getItem(key));
    const old = d.captureSets.find(x => x.id === 'set-2');
    const rep = d.images.find(im => im.id === old.representativeImageId);
    d.captureSets.push({...old,id:'current',imageIds:['current-rep'],representativeImageId:'current-rep'});
    d.images.push({...rep,id:'current-rep',captureSetId:'current',setSeq:1});
    Object.assign(old,{status:'replaced',replacedBy:'current'});
    for (const im of d.images.filter(x => x.captureSetId === old.id)) Object.assign(im,{status:'excluded',replacedBy:'current-rep'});
    localStorage.setItem(key,JSON.stringify(d));
  });
  const url = '/visits/V-2?patientId=p-3&woundId=w-4';
  await go(url,'replaced');
  assert.equal(await p.getByTestId('so-thu-tu-anh').innerText(),'Ảnh 1/1');
  assert.equal(await p.getByTestId('phieu-nhap-VT02').count(),0);
  const oldPhotos = p.getByText('Ảnh đã thay (2)',{exact:true});
  const oldBox = await oldPhotos.boundingBox(), area = await p.getByTestId('dien-tich-anh').boundingBox();
  assert.ok(oldBox.y + oldBox.height <= area.y);
  assert.match(await section.innerText(),/Chưa đánh\s+giá/);
  await section.getByTestId('dien-phieu-VT02').waitFor();
  await section.scrollIntoViewIfNeeded();
  await shot('no-form');
  await oldPhotos.click();
  await p.getByTestId('anh-cu-IMG9301').waitFor();
  await p.getByTestId('anh-cu-IMG9302').waitFor();
  await p.getByTestId('dien-phieu-VT02').click();
  await p.waitForURL(/evaluate.*current-rep/);
  await p.getByTestId('so-buoc').last().waitFor();
  assert.match(await p.getByTestId('so-buoc').last().innerText(),/Bước\s1/);
  await go('/wound-assessments/w-4','history');
  assert.equal(await p.getByTestId('bo-nhap-draft-2').count(),0);
  await p.getByTestId('the-nhap-cu').getByTestId('mo-nhap-draft-2').click();
  await p.getByTestId('nhap-chi-xem').waitFor();
  assert.equal(await p.getByTestId('menu-phieu').count(),0);
  assert.equal(await p.getByRole('button',{name:'Lưu nháp',exact:true}).count(),0);
  assert.deepEqual(await drafts(),after);
  await go(url,'retake');
  assert.equal(await p.getByText('Thêm ảnh vào lần khám này',{exact:true}).count(),0);
  await click('Chụp lại cả bộ');
  await p.getByText(/Khi lưu, ảnh mới sẽ thay toàn bộ/).waitFor();
  await shot('confirmation');
  await click('Hủy');
  assert.equal(new URL(p.url()).pathname,'/visits/V-2');
  await click('Chụp lại cả bộ');
  await p.getByText(/Khi lưu, ảnh mới sẽ thay toàn bộ/).waitFor();
  await click('Chụp lại cả bộ');
  await p.waitForURL(/guided-capture/);
  const params = new URL(p.url()).searchParams;
  assert.equal(params.get('visitId'),'V-2');
  assert.equal(params.get('thay'),'current-rep');
  assert.deepEqual(errors, []);
  await p.close();
  console.log('Đạt',width);
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try { await Promise.all([320,390].map(width => check(b,width))); } finally { await b.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
