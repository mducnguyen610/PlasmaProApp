// CHROME=... node scripts/kiem-thu-bo-cuc-chup.cjs <web URL> <camera.y4m> <output>
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [base,media,out] = process.argv.slice(2);
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME,args:[
    '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+media,
  ]});
  const page = await browser.newPage({viewport:{width:320,height:568},permissions:['camera']});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(15000);
  const id = s=>page.getByTestId(s).last();
  const btn = name=>page.getByRole('button',{name,exact:true}).last();
  const snap = name=>page.screenshot({path:out+'/'+name+'.png'});
  const click = async locator=>{await locator.click();await page.waitForTimeout(400)};
  const go = async path=>{await page.goto(base+path);await page.waitForTimeout(1200)};
  const open = async name=>{
    await go('/guided-capture?woundId=w-1');
    await click(btn(name));
    await id('tu-chup').waitFor();
  };
  const key='plasmapro.capture.layout.v1';
  const pref=async(hand,expert)=>{
    await page.waitForFunction(([key,hand,expert])=>{
      const value=JSON.parse(localStorage.getItem(key));
      return value?.hand===hand && value.expert===expert;
    },[key,hand,expert]);
  };
  const practice=async(name)=>{
    await id('tap-chup').waitFor();
    for(let i=1;i<=5;i++){
      assert.match(await id('tap-chup').innerText(),new RegExp(i+'/5'));
      if (i===2) await snap(name);
      if (i<5) await click(id('tap-anh-tiep'));
    }
    await click(id('dong-huong-dan-thao-tac'));
    assert.equal(await page.getByTestId('o-anh-1').count(),0);
  };
  try {
    await go('/');
    await require('./chon-vai-tro.cjs')(page,'bacsi');
    await page.evaluate(key=>localStorage.setItem(key,'{bad'),key);
    await open('Chụp toàn vết');
    await practice('whole');
    await click(btn('Chuyển sang chụp từng phần'));
    await practice('sections');
    await click(id('menu-bo-anh'));
    await click(id('nut-chup-left'));
    await pref('left',false);
    await click(id('chup-thu-gon'));
    await pref('left',true);
    await snap('settings');
    await click(btn('Đóng'));
    await open('Chụp toàn vết');
    await page.waitForTimeout(700);
    assert.equal(await page.getByTestId('hop-minh-hoa').count(),0);
    assert.equal(await page.getByRole('button',{name:'Xem cách chụp toàn vết',exact:true}).count(),0);
    await click(btn('Chi tiết'));
    await btn('Xem cách chụp toàn vết').waitFor();
    await click(btn('Thu gọn'));
    for(const hand of ['left','right','center']){
      if(hand!=='left'){
        await click(id('menu-bo-anh'));
        await click(id('nut-chup-'+hand));
        await pref(hand,true);
        await click(btn('Đóng'));
      }
      for (const width of [320,360,390,430]){
        const height=width===320?568:844;
        await page.setViewportSize({width,height});
        for(const scale of [1,1.15,1.3]){
          await page.evaluate(scale=>{
            for(const el of document.querySelectorAll('div[dir="auto"]')){
              if(!el.dataset.original) el.dataset.original=parseFloat(getComputedStyle(el).fontSize);
              el.style.fontSize=(scale*el.dataset.original)+'px';
            }
          },scale);
          await page.waitForTimeout(250);
          const b=await id('nut-chup-bo').boundingBox(), t=await id('tu-chup').boundingBox();
          assert.ok(b && t && b.x>=0 && t.x>=0 && Math.max(t.x+t.width,b.x+b.width)<=width+1);
          assert.ok(Math.max(b.y+b.height,t.y+t.height)<=height+1);
          assert.ok(b.x+b.width<=t.x || t.x+t.width<=b.x);
          const x=(b.x+b.width/2)/width;
          assert.ok(hand==='center'?Math.abs(x-.5)<.02:hand==='left'?x<.3:x>.7);
          if (width===320 && scale===1) await snap(hand);
        }
      }
    }
    await click(id('menu-bo-anh'));
    await click(id('chup-thu-gon'));
    await pref('center',false);
    await click(id('xem-lai-thao-tac'));
    await id('tap-chup').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS practice, replay, persistence, 36 shutter layouts');
  } catch(e) {
    await snap('error');
    console.error(errors, (await page.locator('body').innerText()).slice(-500));
    throw e;
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
