// node scripts/kiem-thu-nam-anh.cjs <web URL> <camera.y4m có 2 tem> <thư mục ảnh chụp màn hình>
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [base,media,out] = process.argv.slice(2);
const large = process.env.STANDARD !== '1';
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROME, args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+media]});
 const width = Number(process.env.WIDTH || 390);
 const p = await browser.newPage({ viewport:{width,height:width===320?568:844},permissions:['camera'],locale:'vi-VN' });
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message); console.error(e.message)});
 p.on('dialog',d=>d.accept());
 p.setDefaultTimeout(8000);
 const shot = n => p.screenshot({path:out+'/'+width+'-'+n+'.png'});
 const btn = name => p.getByRole('button',{name,exact:true}).last();
 const click = async name => { await btn(name).click();await p.waitForTimeout(450); };
 const go = async path => { await p.goto(base+path);await p.waitForTimeout(1000); };
 const info = async () => console.log((await p.locator('body').innerText()).split('\n').slice(-18).join(' '));
 try {
   await go('/');
   await require('./chon-vai-tro.cjs')(p,'bacsi');
   await p.evaluate(()=>localStorage.setItem('plasmapro.capture.guidance.v1','off'));
   const skip = p.getByText('Bỏ qua');
   if(await skip.count()) await skip.first().click();
   await go('/guided-capture?woundId=w-1&lanKham=moi');
   await shot('prepare');
   if (process.env.BEFORE) return;
   if (large) await click('Vết thương lớn · Ít nhất 2 tem');
   await click('Bắt đầu chụp');
   assert.equal(await btn('Chọn ảnh có sẵn').count(),0);
   for(let i=1;i<=5;i++) {
     await p.getByTestId('nut-chup-bo').click();
     await btn('Ảnh đủ vết và tem').waitFor();
     if(i===1) { await shot('full'); await info(); }
     await click('Ảnh đủ vết và tem');
     if(i<5) assert.equal(await btn('Chọn ảnh này').count(),0);
     console.log('Ảnh',i);
   }
   await shot('set'); await click('Chọn ảnh này');
   await click('Kiểm tra từng tem');
   await shot('stamp'); await click('Xác nhận tem 1');
   if(large) await click('Xác nhận tem 2');
   await click('Xác nhận hiệu chuẩn');
   await p.getByTestId('anh-chon-vet').click(); await p.waitForTimeout(1000);
   await click('Xác nhận điểm');
   const draw = async r => {
     const field = p.getByTestId('ve-vien-moi').last();
     await field.scrollIntoViewIfNeeded();
     const b = await field.boundingBox();
     for (let k=0;k<=44;k++) {
       const a = k*Math.PI/22;
       await p.mouse.move(b.x+b.width*(.5+r*Math.cos(a)),b.y+b.height*(.5+r*Math.sin(a)));
       if (!k) await p.mouse.down();
     }
     await p.mouse.up(); await p.waitForTimeout(500);
   };
   if(process.env.DRAW || !await btn('Xác nhận đường viền').count()){
     await click(await btn('Chỉnh đường viền').count()?'Chỉnh đường viền':'Khoanh thủ công');
     await draw(.21); await shot('draw'); await click('Lưu đường viền'); await click('Tiếp');
   } else await click('Xác nhận đường viền');
   await click('Đo lại'); await info(); await shot('area');
   assert.match(await p.locator('body').innerText(),/AB =/);
   await click('Đồng ý với kết quả');
   await p.getByTestId('loai-mo-granulation').click();
   await p.getByRole('button',{name:/^Khoanh vùng/}).last().click();
   await draw(.09); await shot('tissue');
   await p.getByRole('button',{name:/^Xác nhận( vùng 1)?$/}).last().click();
   await p.waitForTimeout(550); await click('Tiếp tục'); await shot('review'); await info();
   await click('Lưu và đánh giá');
   await p.waitForURL(/\/evaluate\//); await p.waitForTimeout(800); await shot('evaluate');
   const data=await p.evaluate(()=>JSON.parse(localStorage.getItem('plasmapro.demo.v2')));
   const set=data.captureSets.at(-1);
   assert.equal(set.imageIds.length,5);
   const rep=data.images.find(im=>im.id===set.representativeImageId);
   assert.ok(rep.stampReview.accepted && rep.stampReview.distanceCm>0);
   assert.equal(rep.stampReview.secondaryCm2.length,large?1:0);
   assert.equal(rep.capture.manualReference.areaCm2,null);
   assert.equal(rep.tissue.regions.length,1);
   assert.ok(p.url().includes(rep.id));
   console.log('PASS',rep.id,rep.stampReview.areaCm2);
 } catch(e) { await info(); await shot('error'); throw e; }
 finally {await browser.close();}
 assert.deepEqual(errors,[]);
})().catch(e=>{console.error(e);process.exitCode=1;});
