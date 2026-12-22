// node scripts/kiem-thu-nam-anh.cjs <web URL> <camera.y4m có 2 tem> <thư mục ảnh chụp màn hình>
// TWICE=1 kiểm tra hai bộ cùng vết trong ngày và kiểm tra phiếu từ lịch sử.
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
   const before=await p.evaluate(()=>JSON.parse(localStorage.getItem('plasmapro.demo.v2')));
   if(process.env.NEW) {
     // Hồ sơ mô phỏng, không dùng mã bệnh viện thật.
     await p.evaluate(()=>{
       const k='plasmapro.demo.v2', d=JSON.parse(localStorage.getItem(k));
       d.patients.find(x=>x.id==='p-1').identity='code_only';
       localStorage.setItem(k,JSON.stringify(d));
     });
     await go('/patient-info?id=p-1&from=capture');
     await click('Nữ'); await p.getByRole('textbox').first().fill('43'); await click('Tiếp tục');
     await go('/wound-new/p-1?chup=1');
     await p.getByPlaceholder('Ví dụ gót trái, vùng cùng cụt').fill('got trai');
     await p.getByText(/gót.*trái.*·/i).first().click();
     await click('Xác nhận vị trí');
     if(await btn('Tạo vết thương mới').count()) await click('Tạo vết thương mới');
     await p.getByText('Chọn',{exact:true}).first().click();
     await p.getByText('Chưa xác định',{exact:true}).first().click();
     await click('Tiếp tục chụp');
     await btn('Bắt đầu chụp').waitFor();
   } else await go('/guided-capture?woundId=w-1');
   const savedSets=[];
   for(let cycle=0;cycle<(process.env.TWICE?2:1);cycle++) {
   if (cycle) await go('/guided-capture?woundId=w-1');
   await btn('Bắt đầu chụp').waitFor();
   assert.equal(await p.getByTestId('chon-lan-kham').count(),0);
   await shot('prepare');
   if (process.env.BEFORE) return;
   if (large) await click('Vết thương lớn · Ít nhất 2 tem');
   await click('Bắt đầu chụp');
   assert.equal(await btn('Chọn ảnh có sẵn').count(),0);
   await p.getByTestId('nut-chup-bo').waitFor(); await shot('camera');
   for(let i=1;i<=5;i++) {
     await p.getByTestId('nut-chup-bo').click();
     await btn('Ảnh đủ vết và tem').waitFor();
     if(i===1) { await shot('full'); await info(); }
     await click('Ảnh đủ vết và tem');
     if(i<5) assert.equal(await btn('Chọn ảnh này').count(),0);
     console.log('Ảnh',i);
   }
   if(process.env.RESUME) {
     await btn('Chọn ảnh này').waitFor();
     await p.reload(); await p.waitForTimeout(1500);
     if(await btn('Tiếp').count()) await click('Tiếp');
   }
   await shot('set'); await click('Chọn ảnh này');
   await click('Kiểm tra từng tem');
   await shot('stamp'); await click('Xác nhận tem 1');
   if(large) await click('Xác nhận tem 2');
   await click('Xác nhận hiệu chuẩn');
   assert.equal(await p.getByTestId('anh-chon-vet').count(),0);
   await p.getByTestId('anh-duong-vien').or(p.getByTestId('ve-vien-moi')).first().waitFor(); await shot('outline');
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
     if(!await p.getByTestId('ve-vien-moi').count()) await click(await btn('Chỉnh đường viền').count()?'Chỉnh đường viền':'Khoanh thủ công');
     await draw(.21); await shot('draw'); await click('Lưu đường viền'); await click('Tiếp');
   } else await click('Xác nhận đường viền');
   await shot('estimate'); await click('Đo lại'); await info(); await shot('area');
   assert.match(await p.locator('body').innerText(),/AB =/);
   if(process.env.RECHECK) {
     await click('Kiểm tra lại tem'); await click('Kiểm tra từng tem');
     await click('Xác nhận tem 1');
     if(large) await click('Xác nhận tem 2');
     await click('Xác nhận hiệu chuẩn');
     await click('Đo lại');
     const a=p.getByLabel('Điểm A',{exact:true}).first();
     await a.scrollIntoViewIfNeeded();
     const box=await a.boundingBox();
     const read=async()=> (await p.locator('body').innerText()).match(/AB = [0-9,]+/)?.[0];
     const start=await read();
     await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
     await p.mouse.down(); await p.mouse.move(box.x+box.width/2+24,box.y+box.height/2-24,{steps:8}); await p.mouse.up();
     await p.waitForTimeout(300);
     assert.ok(start); assert.notEqual(await read(),start);
   }
   if (process.env.MANUAL) {
     await click('Ghi số đo thủ công');
     await p.getByPlaceholder('Ví dụ 5,5').fill('12,5');
     await p.getByText('Phần mềm đo trên ảnh',{exact:true}).last().click();
     await click('Lưu số đo'); await click('Tiếp');
   } else await click('Đồng ý với kết quả');
   await p.getByTestId('loai-mo-granulation').click();
   await p.getByRole('button',{name:/^Khoanh vùng/}).last().click();
   await draw(.09); await shot('tissue');
   await p.getByRole('button',{name:/^Xác nhận( vùng 1)?$/}).last().click();
   await p.waitForTimeout(550); await click('Điền phiếu');
   await p.waitForTimeout(1300); await shot('evaluate'); await info();
   const draft=await p.evaluate(()=>JSON.parse(localStorage.getItem('plasmapro.demo.v2')));
   assert.equal(draft.images.length,before.images.length+cycle*5);
   assert.equal(draft.evaluations.length,before.evaluations.length+cycle);
   assert.equal(draft.wounds.length,before.wounds.length);
   assert.ok(draft.captureDrafts.at(-1).annotation.criteria);
   assert.equal(await btn('Lưu ảnh và phiếu').count(),0);
   const tap=async id=>{await p.getByTestId(id).last().click();await p.waitForTimeout(240);};
   const pick=async(id,option)=>{await tap(id+'-mo-bang');await tap(id+'-'+option);};
   await pick('tc-size-edge','rolled');
   if(process.env.FORM_RESUME) {
     await click('Tùy chọn phiếu'); await click('Tạm dừng và thoát');
     await go('/guided-capture?woundId=w-1');
     if(await btn('Tiếp').count()) await click('Tiếp');
     await click('Chọn ảnh này'); await p.waitForTimeout(2000); await click('Điền phiếu');
     await p.waitForTimeout(1000);
     await click('Quay lại'); await click('Điền phiếu');
     assert.doesNotMatch(await p.getByTestId('tc-size-edge-mo-bang').innerText(),/Chọn một/i);
   }
   if(process.env.BACK) {
     await click('Chỉnh vùng mô'); await click('Điền phiếu');
     await p.waitForTimeout(1000);
     assert.equal((await p.evaluate(()=>JSON.parse(localStorage.getItem('plasmapro.demo.v2')))).captureDrafts.at(-1).annotation.criteria.entries['size-edge'].value,'rolled');
   }
   await pick('tc-bed-necrotic-pct','none');await pick('tc-bed-gran-pct','estimate');
   await p.getByTestId('tc-bed-gran-pct-uoc-luong-o-so').fill('18');
   await click('Tiếp tục'); await tap('tc-exu-amount-none');await tap('tc-peri-skin-intact');
   await click('Tiếp tục');await pick('nguon','doctor_exam');await tap('tc-sym-pain-3');
   await tap('tc-sym-infection-none_observed');
   if(await p.getByTestId('tc-course-progress-insufficient').count()) await tap('tc-course-progress-insufficient');
   await click('Xem lại'); await info();
   assert.equal(await btn('Lưu ảnh và phiếu').count(),0);
   await btn('Bổ sung').waitFor();
   await pick('huong','continue');await tap('ngay-undetermined');
   await shot('review');await info();
   await click('Lưu ảnh và phiếu');
   await p.waitForURL(/\/evaluations\//); await p.waitForTimeout(900);
   const data=await p.evaluate(()=>JSON.parse(localStorage.getItem('plasmapro.demo.v2')));
   if(process.env.NEW) {
     const demographic=data.patients.find(x=>x.id==='p-1').demographics.at(-1);
     assert.equal(demographic.age,43); assert.equal(demographic.sex,'Nữ');
     assert.equal(data.wounds.at(-1).cause.confirmation,'insufficient');
     assert.equal(data.wounds.at(-1).locationCode.side,'left');
   }
   const set=data.captureSets.at(-1);
   assert.equal(set.imageIds.length,5);
   const rep=data.images.find(im=>im.id===set.representativeImageId);
   assert.equal(rep.stampReview.accepted,!process.env.MANUAL);
   assert.ok(rep.stampReview.distanceCm>0);
   assert.equal(rep.stampReview.secondaryCm2.length,large?1:0);
   assert.equal(rep.capture.manualReference.areaCm2,process.env.MANUAL?12.5:null);
   assert.equal(rep.tissue.regions.length,1);
   assert.ok(!rep.target);
   assert.ok(p.url().includes(set.assessmentId));
   assert.equal(data.images.length,draft.images.length+5);
   assert.equal(data.evaluations.length,draft.evaluations.length+1);
   assert.ok(!data.captureDrafts.some(x=>x.id===draft.captureDrafts.at(-1).id));
   assert.deepEqual(data.visits,before.visits);
   assert.ok(set.capturedAt && !set.visitId && !rep.visitId);
   savedSets.push(set);
   assert.equal(new Set(savedSets.map(x=>x.id)).size,cycle+1);
   for(const current of savedSets) {
     assert.ok(data.captureSets.some(x=>x.id===current.id && x.status==='complete'));
     assert.ok(!data.evaluationDrafts.some(d=>d.captureSetId===current.id));
     assert.ok(data.evaluations.some(e=>e.id===current.assessmentId && e.imageId===current.representativeImageId && e.criteria.captureSetId===current.id && !e.visitId));
     assert.ok(data.images.filter(i=>current.imageIds.includes(i.id)).every(i=>!i.visitId && i.status!=='excluded'));
   }
   console.log('PASS',rep.id,rep.stampReview.areaCm2);
   }
   if(process.env.TWICE) {
     await go('/patients/p-1');
     await p.getByText('Lịch sử ghi nhận',{exact:true}).first().click();
     await p.getByTestId('lan-kham-'+savedSets[1].id).waitFor();
     await shot('history');
     await p.getByTestId('lan-kham-'+savedSets[0].id).click();
     await info();
     console.log('PASS hai bộ trong ngày có hai phiếu chính thức riêng');
   }
 } catch(e) { await info(); await shot('error'); throw e; }
 finally {await browser.close();}
 assert.deepEqual(errors,[]);
})().catch(e=>{console.error(e);process.exitCode=1;});
