// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8679';
async function check(browser,width,height) {
  const p = await browser.newPage({viewport:{width,height}});
  p.setDefaultTimeout(6500);
  const btn = name => p.getByRole('button',{name,exact:true}).last().click();
  const read = () => p.evaluate(()=>JSON.parse(localStorage.getItem('plasmapro.demo.v2')));
  const shot = async name => {
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    if(process.argv[3]) await p.screenshot({path:process.argv[3]+'/'+width+name+'.png'});
  };
  try {
    await p.goto(base);
    await require('../chon-vai-tro.cjs')(p,'bacsi');
    await p.getByTestId('survey-ux').waitFor();
    await p.evaluate(()=>{
      const key="plasmapro.demo.v2", d=JSON.parse(localStorage.getItem(key));
      d.patients.forEach((x,i)=>x.researchCode??="RS-TEST-"+i);
      localStorage.setItem(key,JSON.stringify(d));
    });
    await p.reload();
    await p.getByTestId('nhac-khao-sat').scrollIntoViewIfNeeded();
    await shot('home');
    const before = await read();
    await p.getByTestId('survey-ux').click();
    let first;
    for (const repeat of [false,true]) {
      await btn(repeat?'Khảo sát lại':'Bắt đầu khảo sát');
      for(let i=0;i<18;i++) {
        if(i===0) await shot('ux');
        const score = repeat ? 3 : i%2 ? 1 : 5;
        await p.getByTestId('ux-'+i+'-'+score).click();
        if([4,9,12,17].includes(i)) await btn('Tiếp tục');
        if(i===4 && !repeat) {
          await p.getByTestId('ux-5-1').waitFor();
          await p.reload();
          await p.getByText(/Tiếp tục bản nháp/).click();
        }
      }
      await p.getByTestId('issue-1').click();
      await p.getByTestId('issue-0').click();
      await btn('Gửi khảo sát');
      await p.getByText(/Đã lưu phản hồi/).waitFor();
      await p.getByTestId('dialog-success').getByRole('button',{name:'Xong'}).click();
      const data = await read();
      const rows=data.experienceResponses;
      assert.equal(rows.length,repeat?2:1);
      assert.equal(rows.at(-1).sus,repeat?50:100);
      assert.deepEqual(rows.at(-1).issues,[0]);
      if(repeat) {assert.deepEqual(rows[0],first);assert.notEqual(first.id,rows[1].id);}
      else first=rows[0];
      for(const k of ['patients','wounds','images','evaluations','plans','surveyResponses']) assert.deepEqual(data[k],before[k]);
    }
    await p.evaluate(()=>{
      const key='plasmapro.demo.v2', d=JSON.parse(localStorage.getItem(key));
      const now=new Date().toISOString(), doctorId=d.accounts.find(x=>x.username==='bacsi').id;
      d.evaluations.push({id:'ux-eval',woundId:'w-3',patientId:'p-3',doctorId,date:now.slice(0,10),evaluatedAt:now,trend:'stable',
        criteria:{kind:'criteria',catalogVersion:d.surveyCampaigns[0].catalogVersion,confirmedBy:doctorId,confirmedAt:now,
          results:[],followUp:'continue',reviewDate:'undetermined',visibleToPatient:false}});
      localStorage.setItem(key,JSON.stringify(d));
    });
    await p.goto(base+'/evaluations/ux-eval?saved=1');
    await p.getByTestId('survey-after-save').waitFor();
    await shot('prompt');
    await btn('Để sau');
    await p.getByTestId('survey-after-save').waitFor({state:'hidden'});
    await p.goto(base+'/evaluations/ux-eval');
    await p.getByTestId('phieu-dang-xem').waitFor();
    assert.equal(await p.getByTestId('survey-after-save').count(),0);
    await p.goto(base+'/evaluations/ux-eval?saved=1');
    await btn('Thực hiện khảo sát');
    await p.getByTestId('khao-sat-mo').waitFor();
    console.log('Đạt',width,height);
  } catch(e) { console.error(p.url(),(await p.locator('body').innerText()).slice(-350));throw e; }
  finally {await p.close();}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM});
  try {await Promise.all([check(b,320,568),check(b,390,844)]);}
  finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
