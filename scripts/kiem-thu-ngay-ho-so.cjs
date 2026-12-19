// node scripts/kiem-thu-ngay-ho-so.cjs http://localhost:8680 [thư mục ảnh]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const seed = require('./du-lieu-ho-so-luot-kham.cjs');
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
  await require('./chon-vai-tro.cjs')(p, 'bacsi');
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
  assert.deepEqual(errors, []);
  await p.close();
  console.log('Đạt',width);
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try { await Promise.all([320,390].map(width => check(b,width))); } finally { await b.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
