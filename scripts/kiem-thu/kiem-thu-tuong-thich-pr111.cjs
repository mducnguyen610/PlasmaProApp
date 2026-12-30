// Ca HC01 đến HC06: buồng chụp của bác sĩ đi cùng thẻ hồ sơ, bộ lọc "Còn việc" và quy tắc tem của PR #111.
// Chạy trên ba phiên bản (PR #111, nhánh buồng chụp, bản gộp) và hai bản ứng dụng. Hồ sơ giả, camera giả.
// Phần kiểm thẻ hồ sơ chỉ chạy khi bản dựng có thẻ mới; phần không có được ghi "không áp dụng", không tính là đạt.
// Chạy:  node scripts/kiem-thu/kiem-thu-tuong-thich-pr111.cjs <thư mục bản web> [HC01,HC06-320,...] [thư mục ảnh]
const fs = require('node:fs'),
  path = require('node:path');
const L = require('../chung/lib-14-muc.cjs');
const {
  vis,
  wait,
  id,
  btn,
  store,
  seed,
  moTrang,
  mot,
  chuCua,
  khung,
  hoi,
  soAnh,
  nhap,
  moiChu,
  vao,
  chup,
  chupBo,
  CAM_PHAN,
  PHAN,
  xacNhanVien,
  dienPhieu,
  luuPhieu,
  moBuongChup,
} = L;
const [, , web, loc, out] = process.argv;
if (!web) throw new Error('Thiếu thư mục bản web.');
if (out) fs.mkdirSync(out, { recursive: true });

const gon = (t) => t.replace(/[\s\u00a0]+/g, ' ').trim();
const dmy = (d) => d.slice(0, 10).split('-').reverse().join('/');
/** Mốc thời gian theo giờ Việt Nam. Ngày không có giờ thì không suy ra giờ. */
const mocVN = (t) => {
  if (!t.includes('T')) return dmy(t);
  const v = new Date(Date.parse(t) + 7 * 3600e3).toISOString();
  return `${dmy(v)} ${v.slice(11, 16)}`;
};
const TUOI_GIOI = /^(Nam|Nữ), \d+ tuổi$/;
const the = (p, bn) => id(p, 'the-bn-' + bn);
const docThe = async (p, bn) => {
  const o = the(p, bn);
  await o.waitFor();
  const lay = async (t) => {
    const x = o.getByTestId(t);
    return (await x.count()) ? gon(await x.first().innerText()) : null;
  };
  // Thẻ ghi mốc cập nhật rút gọn; hai mốc đầy đủ đọc từ nhãn trợ năng.
  const nhanDayDu = gon((await o.getAttribute('aria-label')) ?? '');
  const moc = (re, dau) => {
    const m = nhanDayDu.match(re);
    return m ? dau + m[1] : null;
  };
  return {
    ten: await lay('tieu-de-ho-so'),
    viTri: await lay('vi-tri-vet'),
    coNgayTao: /Hồ sơ tạo/.test(nhanDayDu + gon(await o.innerText())),
    sua: moc(/Cập nhật gần nhất (\d\d\/\d\d\/\d{4}(?: \d\d:\d\d)?)/, 'Cập nhật '),
    kham: await lay('kham-gan-nhat'),
    chu: gon(await o.innerText()),
    nhan: gon((await o.getAttribute('aria-label')) ?? ''),
  };
};
const ds = async (s, bn) => {
  await s.go('/doctor/patients');
  return docThe(s.p, bn);
};
const boSau = (d, vet) => d.captureSets.filter((x) => x.woundId === vet).at(-1);
// Camera giả khi mở lại nháp đôi lúc cho hai khung gần trùng. Chỉ tiếp tục
// với đúng cảnh báo này và nút cho phép của màn chụp, vẫn phải kiểm tra bờ và tem.
async function doBoAnh(p) {
  const tiep = btn(p, 'Tiếp tục đo');
  await id(p, 'anh-duong-vien').or(tiep).first().waitFor();
  if (await tiep.isVisible()) {
    await vis(p.getByText(/Ảnh 5 gần trùng ảnh [1-4]/))
      .first()
      .waitFor();
    await tiep.click();
  }
  await xacNhanVien(p);
}
const chupLuu = async (p) => {
  await chupBo({ p, canh: (x) => require('../chung/lib-camera-gia.cjs').canh(p, x) });
  await doBoAnh(p);
  await dienPhieu(p);
  return luuPhieu(p);
};

// Năm vết của một hồ sơ: hai vết trùng vị trí khác ngày, một mô tả dài, hai vị trí khác. Vết mới sửa nhất là kt-n5.
const NHIEU_VET = `
  const by = d.accounts.find(a => a.role === 'doctor' && (!d.accounts.some(x => x.username === 'bacsi') || a.username === 'bacsi')).id;
  d.patients.push({ id: 'kt-nhieu', code: 'KT-20', identity: 'code_only', researchCode: 'RS-KIEMTHU-20', doctorId: by, researchConsent: false, createdAt: '2026-12-12', demographics: [{ age: 58, sex: 'Nữ', date: '2026-12-12', by }] });
  const vet = (id, code, location, startDate, updatedAt) => d.wounds.push({ id, patientId: 'kt-nhieu', code, location, locationBy: by, startDate, createdAt: '2026-12-12', updatedAt, status: 'active', cause: { group: 'burn', subtype: 'thermal_burn', by, at: '2026-12-12T03:00:00.000Z' } });
  vet('kt-n1', 'KTVN1', 'Gót chân phải', '2026-12-10', '2026-12-12T03:00:00.000Z');
  vet('kt-n2', 'KTVN2', 'Gót chân phải', '2026-12-11', '2026-12-12T04:00:00.000Z');
  vet('kt-n3', 'KTVN3', 'Cẳng chân trái · ${L.DAI}', '2026-12-09', '2026-12-12T05:00:00.000Z');
  vet('kt-n4', 'KTVN4', 'Mu bàn tay trái', '2026-12-08', '2026-12-12T06:00:00.000Z');
  vet('kt-n5', 'KTVN5', 'Vùng cùng cụt', '2026-12-07', '2026-12-20T07:30:00.000Z');
`;
const VET = {
  'kt-n1': ['KTVN1', 'Gót chân phải', 'Bắt đầu 10/12/2026'],
  'kt-n2': ['KTVN2', 'Gót chân phải', 'Bắt đầu 11/12/2026'],
  'kt-n3': ['KTVN3', 'Cẳng chân trái', L.DAI],
  'kt-n4': ['KTVN4', 'Mu bàn tay trái', ''],
  'kt-n5': ['KTVN5', 'Vùng cùng cụt', ''],
};

/** Quy tắc tem sai: bắt mỗi góc chụp hoặc mỗi góc vết phải có tem riêng, hoặc đòi toàn vết từ hai tem. */
const TEM_SAI = /tem ở mỗi góc|[Mm]ỗi góc (chụp )?(cần|phải có)[^.]*tem|[Tt]oàn vết[^.]*ít nhất [2-9] tem/;

const CA = {
  HC01: [
    'Hồ sơ một vết: mở, chụp, lưu, quay lại danh sách',
    {},
    async (s, ok, bo) => {
      const { p, go } = s;
      if (s.env.moi) {
        const t = await ds(s, 'kt-don');
        ok(
          TUOI_GIOI.test(t.ten) && t.viTri === 'Gót chân phải' && !t.chu.includes('vết thương'),
          'sai tên hoặc vị trí: ' + t.chu,
        );
        ok(!t.coNgayTao && t.sua === 'Cập nhật 20/12/2026 10:00', `ngày trên thẻ: ${t.sua}`);
        // Mốc chỉ có ngày thì không tự thêm giờ.
        await seed(p, "const w=d.wounds.find(x=>x.id==='kt-d'); delete w.cause; w.startDate='2026-12-20';");
        const trung = await ds(s, 'kt-don');
        ok(trung.sua === 'Cập nhật 20/12/2026', `mốc không có giờ: ${trung.sua}`);
        await seed(
          p,
          "const w=d.wounds.find(x=>x.id==='kt-d'); w.startDate='2026-12-17'; w.cause={group:'burn',subtype:'thermal_burn',by:d.patients.find(x=>x.id==='kt-don').doctorId,at:'2026-12-20T03:00:00.000Z'};",
        );
        await s.anh('truoc');
      } else bo('ngày và ảnh trên thẻ hồ sơ');
      const goc = (await store(p)).patients.find((x) => x.id === 'kt-don');
      await go('/doctor/patients');
      await the(p, 'kt-don').click();
      await p.waitForURL('**/patients/kt-don');
      await wait(p, 700);
      await btn(p, 'Chụp lần khám mới').click();
      await wait(p, 900);
      await moBuongChup(p);
      await wait(p, 600);
      const d = await chupLuu(p),
        set = boSau(d, 'kt-d');
      ok(set?.imageIds.length === 5, 'không lưu đủ năm ảnh');
      ok(d.patients.find((x) => x.id === 'kt-don').createdAt === goc.createdAt, 'ngày tạo hồ sơ bị đổi khi chụp');
      if (s.env.moi) {
        const t = await ds(s, 'kt-don');
        // Mốc đúng là lần ghi muộn nhất của bộ ảnh hoặc phiếu, lấy từ dữ liệu đã lưu.
        const e = d.evaluations.find((x) => x.id === set.assessmentId);
        const muon = [
          set.updatedAt,
          set.createdAt,
          e.updatedAt,
          e.evaluatedAt,
          e.createdAt,
          d.wounds.find((x) => x.id === 'kt-d').updatedAt,
        ]
          .filter((x) => x?.includes('T'))
          .sort()
          .at(-1);
        ok(!t.coNgayTao, 'thẻ hiện ngày tạo hồ sơ');
        ok(t.sua === 'Cập nhật ' + mocVN(muon), `thẻ ghi ${t.sua}, dữ liệu ghi ${mocVN(muon)}`);
        ok((await the(p, 'kt-don').locator('img').count()) > 0, 'thẻ chưa có ảnh đại diện sau khi chụp');
        await s.anh('sau');
      }
    },
  ],
  HC02: [
    'Năm vết, hai vết cùng vị trí, một mô tả dài: chụp, nháp, mở lại, đánh giá đúng vết đã chọn',
    {},
    async (s, ok, bo) => {
      const { p, go } = s;
      await go('/doctor', 300);
      await seed(p, NHIEU_VET);
      if (s.env.moi) {
        const t = await ds(s, 'kt-nhieu');
        const more = id(p, 'mo-rong-vet-kt-nhieu');
        ok(
          TUOI_GIOI.test(t.ten) &&
            t.viTri === 'Vùng cùng cụt' &&
            t.chu.includes('Mu bàn tay trái') &&
            t.nhan.includes('5 vết thương'),
          'thẻ đại diện: ' + t.chu,
        );
        ok(gon(await more.innerText()).includes('Xem thêm 3 vết khác'), 'thiếu số vết còn lại');
        const url = p.url();
        await more.click();
        const expanded = gon(await moiChu(p));
        ok(
          p.url() === url && (await more.getAttribute('aria-expanded')) === 'true',
          'mở rộng làm đổi màn hoặc sai trạng thái',
        );
        ok(
          expanded.includes(L.DAI) &&
            expanded.includes('Bắt đầu 10/12/2026') &&
            expanded.includes('Bắt đầu 11/12/2026') &&
            !/KTVN/.test(expanded),
          'mất mô tả, ngày phân biệt hoặc lộ mã vết',
        );
        await more.click();
        ok(
          (await more.getAttribute('aria-expanded')) === 'false' && !(await moiChu(p)).includes('Bắt đầu 10/12/2026'),
          'không thu gọn được',
        );
        const again = await docThe(p, 'kt-nhieu');
        ok(t.sua === again.sua, 'mở rộng làm đổi ngày hồ sơ');
      } else bo('thông tin đại diện trên thẻ');
      await go('/capture?bn=kt-nhieu');
      ok((await vis(p.getByRole('radio', { checked: true })).count()) === 0, 'tự chọn vết cập nhật gần nhất để chụp');
      const list = gon(await moiChu(p));
      ok(list.includes(L.DAI), 'danh sách cắt mô tả dài');
      ok(!/KTVN\d/.test(list), 'danh sách lộ mã vết');
      await s.anh('danh-sach');
      // Chụp hai ảnh cho ba vết khác vết đại diện, mỗi vết một nháp.
      for (const vet of ['kt-n1', 'kt-n2', 'kt-n3']) {
        const [ma, ten, dau] = VET[vet];
        await go('/capture?bn=kt-nhieu');
        await id(p, 'vet-' + ma).click();
        await wait(p, 900);
        ok(p.url().includes('woundId=' + vet), `chọn ${vet} nhưng mở ${p.url().split('?')[1]}`);
        await moBuongChup(p);
        await wait(p, 600);
        const cam = await chuCua(p, 'ngu-canh-chup');
        ok(cam.includes(ten) && cam.includes(dau) && !cam.includes('cùng cụt'), `${vet} camera: ${cam}`);
        await s.anh('camera-' + vet);
        await chupBo(s, { den: 2 });
        await id(p, 'lui-buoc-chup').click();
        await wait(p, 600);
        await btn(p, 'Thoát, làm tiếp sau').click();
        await wait(p, 800);
      }
      let d = await store(p);
      const khoa = (vet) =>
        (d.captureDrafts ?? []).filter((x) => x.woundId === vet).flatMap((x) => x.shots.map((y) => y.key));
      const keys = ['kt-n1', 'kt-n2', 'kt-n3'].map(khoa);
      ok(
        keys.every((k) => k.length === 2) && new Set(keys.flat()).size === 6,
        'nháp của ba vết lẫn nhau: ' + keys.map((k) => k.length),
      );
      ok(!khoa('kt-n4').length && !khoa('kt-n5').length, 'nháp gắn vào vết đại diện');
      // Mở lại nháp của vết giữa rồi đánh giá.
      await go('/guided-capture?woundId=kt-n2', 1800);
      ok(await hoi(p, async () => (await soAnh(p)) === 2), 'mở lại nháp không đủ hai ảnh: ' + (await soAnh(p)));
      ok((await chuCua(p, 'ngu-canh-chup')).includes('Bắt đầu 11/12/2026'), 'mở lại nháp thiếu dấu phân biệt');
      await chupBo(s, { tu: 3 });
      await doBoAnh(p);
      await dienPhieu(p);
      d = await luuPhieu(p);
      const set = boSau(d, 'kt-n2'),
        e = d.evaluations.find((x) => x.id === set?.assessmentId);
      ok(
        set?.imageIds.length === 5 &&
          d.images.filter((x) => set.imageIds.includes(x.id)).every((x) => x.woundId === 'kt-n2'),
        'ảnh gắn sai vết',
      );
      ok(e?.woundId === 'kt-n2', 'phiếu gắn sai vết');
      ok(
        !d.images.some((x) => x.patientId === 'kt-nhieu' && x.woundId !== 'kt-n2') &&
          !d.evaluations.some((x) => /^kt-n[1345]$/.test(x.woundId)),
        'vết khác bị thêm ảnh hoặc phiếu',
      );
      ok(khoa('kt-n1').length === 2 && khoa('kt-n3').length === 2, 'mất nháp của vết khác');
      ok(gon(await moiChu(p)).includes('Bắt đầu 11/12/2026'), 'kết quả thiếu dấu phân biệt');
    },
  ],
  HC03: [
    'Phân biệt sáu mốc ngày; chỉ mở xem thì mốc cập nhật giữ nguyên',
    {},
    async (s, ok, bo) => {
      const { p, go } = s;
      await go('/doctor', 300);
      // Tạo 10/12, bắt đầu 05/12, khám 14/12, chụp 15/12, đánh giá 16/12, cập nhật vết 18/12 có giờ.
      await seed(
        p,
        `const pt=d.patients.find(x=>x.id==='kt-coanh'), by=pt.doctorId; pt.createdAt='2026-12-10';
      d.wounds=d.wounds.filter(x=>x.id!=='kt-cb'); d.images=d.images.filter(x=>x.id!=='KTIMG2');
      const w=d.wounds.find(x=>x.id==='kt-ca'); w.startDate='2026-12-05'; w.updatedAt='2026-12-18T07:20:00.000Z'; w.cause.at='2026-12-10T03:00:00.000Z';
      (d.visits??=[]).push({id:'kt-lk',patientId:'kt-coanh',startedAt:'2026-12-14T02:00:00.000Z',code:'LK01'});
      const im=d.images.find(x=>x.id==='KTIMG1'); im.captureDate=im.uploadDate='2026-12-15'; im.visitId='kt-lk';
      d.evaluations.push({id:'kt-dg',woundId:'kt-ca',patientId:'kt-coanh',imageId:'KTIMG1',date:'2026-12-16',doctorId:by,areaCm2:null,characteristics:'',symptoms:'',symptomSource:'',trend:'insufficient',instructions:'',visibleToPatient:false,visitId:'kt-lk'});`,
      );
      const truoc = JSON.stringify(await store(p));
      if (s.env.moi) {
        const t = await ds(s, 'kt-coanh');
        ok(!t.coNgayTao && t.sua === 'Cập nhật 18/12/2026 14:20', `thẻ: ${t.sua}`);
        ok(!/05\/12|14\/12|15\/12|16\/12/.test(t.sua), 'dùng ngày bắt đầu, khám, chụp hoặc đánh giá thay mốc cập nhật');
        await s.anh('the');
      } else bo('ngày trên thẻ hồ sơ');
      for (const u of [
        '/patients/kt-coanh',
        '/wounds/kt-ca',
        '/capture?bn=kt-coanh',
        '/evaluations/kt-dg',
        '/guided-capture?woundId=kt-ca',
      ])
        await go(u, 900);
      await go('/capture?bn=kt-coanh');
      const c = gon(await moiChu(p));
      ok(!/Bắt đầu (?!05\/12\/2026)\d/.test(c), 'danh sách ghi sai ngày bắt đầu');
      const sau = await store(p),
        goc = JSON.parse(truoc);
      for (const k of ['patients', 'wounds', 'images', 'evaluations', 'visits'])
        ok(JSON.stringify(sau[k]) === JSON.stringify(goc[k]), 'chỉ mở xem mà dữ liệu đổi: ' + k);
      if (s.env.moi) {
        const t = await ds(s, 'kt-coanh');
        ok(t.sua === 'Cập nhật 18/12/2026 14:20', 'mở xem làm đổi mốc cập nhật: ' + t.sua);
      }
    },
  ],
  HC04: [
    'Bộ lọc việc còn lại, lưu trữ và sắp xếp: lý do và ngày nhất quán sau thao tác',
    {},
    async (s, ok, bo) => {
      const { p, go } = s;
      await go('/doctor', 300);
      await seed(p, NHIEU_VET);
      // Vết thứ năm có ảnh cũ cần chụp lại, hai vết ở đầu thẻ đều chưa có ảnh.
      await seed(
        p,
        `d.images.push({ ...d.images.find(x=>x.id==='KTIMG1'), id:'kt-cu-n1', patientId:'kt-nhieu', woundId:'kt-n1',
      captureDate:'2026-12-11', uploadDate:'2026-12-11', retakeRequested:'Ảnh mờ' });`,
      );
      await seed(
        p,
        "d.images.find(x=>x.id==='KTIMG1').retakeRequested='Ảnh mờ'; d.patients.find(x=>x.id==='kt-dai').archivedAt='2026-12-21';",
      );
      await vao(s, 'kt-v18');
      await chupBo(s, { den: 1 });
      await id(p, 'lui-buoc-chup').click();
      await wait(p, 600);
      await btn(p, 'Thoát, làm tiếp sau').click();
      await wait(p, 800);
      const loc2 = async () => {
        await go('/doctor/patients');
        await vis(p.getByText(s.env.moi ? 'Còn việc' : 'Chưa xong', { exact: true }))
          .first()
          .click();
        await wait(p, 700);
      };
      await loc2();
      await s.anh('con-viec');
      ok((await the(p, 'kt-ngay').count()) === 1, 'hồ sơ có nháp không vào bộ lọc');
      ok((await the(p, 'kt-coanh').count()) === 1, 'hồ sơ cần chụp lại không vào bộ lọc');
      ok((await the(p, 'kt-don').count()) === 0, 'hồ sơ không có việc vẫn vào bộ lọc');
      if (s.env.moi) {
        const a = await docThe(p, 'kt-ngay'),
          b = await docThe(p, 'kt-coanh');
        ok(
          a.chu.includes('Lần khám chưa hoàn tất') && a.nhan.includes('Lần khám chưa hoàn tất'),
          'thiếu lý do nháp: ' + a.chu,
        );
        ok(b.chu.includes('Cần chụp lại'), 'thiếu lý do chụp lại: ' + b.chu);
        ok(b.chu.includes('Ảnh chưa đủ nhãn'), 'thiếu lý do nhãn: ' + b.chu);
        ok(!/KTV|KTIMG|KT-0/.test(a.chu + a.nhan + b.chu + b.nhan), 'thẻ lộ mã nội bộ');
        const multi = await docThe(p, 'kt-nhieu');
        ok(
          multi.viTri === 'Vùng cùng cụt' && (await the(p, 'kt-nhieu').getByTestId('ho-so-chua-co-anh').count()) === 1,
          'dùng ảnh hoặc vị trí của vết khác cho thẻ',
        );
        for (const line of [multi.chu, multi.nhan]) {
          ok(
            line.includes('Gót chân phải · Bắt đầu 10/12/2026') &&
              line.includes('Cần chụp lại') &&
              !line.includes('11/12/2026') &&
              !line.includes('KTVN'),
            'sai vết cần chụp lại: ' + line,
          );
        }
        // Đổi sắp xếp không đổi mốc cập nhật.
        await id(p, 'nut-loc').click();
        await wait(p, 400);
        await id(p, 'loc-sort').click();
        await wait(p, 300);
        await vis(p.getByText('Mới khám nhất', { exact: true }))
          .last()
          .click();
        await btn(p, 'Áp dụng').click();
        await wait(p, 600);
        const c = await docThe(p, 'kt-ngay');
        ok(c.sua === a.sua && c.chu.includes('Lần khám chưa hoàn tất'), `đổi sắp xếp làm đổi thẻ: ${c.chu}`);
        await go('/doctor/patients');
        await id(p, 'menu-ho-so-bn').click();
        await wait(p, 300);
        await id(p, 'loi-vao-luu-tru').click();
        await wait(p, 600);
        const kho = await docThe(p, 'kt-dai');
        ok(!kho.coNgayTao && !!kho.sua, 'hồ sơ lưu trữ thiếu ngày: ' + kho.chu);
      } else bo('lý do trên thẻ và ngày khi đổi sắp xếp');
      // Chụp xong thì hết lý do nháp.
      await go('/guided-capture?woundId=kt-v18', 1800);
      ok(await hoi(p, async () => (await soAnh(p)) === 1), 'mở lại nháp không thấy ảnh');
      await chupBo(s, { tu: 2 });
      await doBoAnh(p);
      await dienPhieu(p);
      await luuPhieu(p);
      ok(!(await nhap(p, 'kt-v18')), 'lưu xong vẫn còn nháp');
      await loc2();
      if (s.env.moi && (await the(p, 'kt-ngay').count()))
        ok(!(await docThe(p, 'kt-ngay')).chu.includes('Lần khám chưa hoàn tất'), 'lưu xong thẻ vẫn ghi chưa hoàn tất');
    },
  ],
  HC05: [
    'Quy tắc tem thống nhất ở bài học, ôn, chuẩn bị, camera, trợ giúp, khi đổi chế độ',
    { hoc: false, cam: CAM_PHAN },
    async (s, ok) => {
      const { p, go } = s,
        thay = [];
      const doc = async (noi, can) => {
        const t = gon(await moiChu(p));
        thay.push(noi);
        ok(!TEM_SAI.test(t), `${noi}: đòi tem ở mỗi góc: ${t.match(TEM_SAI)?.[0]}`);
        for (const c of can) ok(c.test(t), `${noi}: thiếu ${c}`);
      };
      const MOT = /trọn vết thương và ít nhất 1 tem rõ/,
        HAI = /ít nhất 2 tem riêng biệt/;
      // Bài học chỉ nêu quy tắc của kiểu chụp đang chọn; học lần đầu, chưa chọn kiểu, thì nêu đủ.
      const qua = async (cho, can = [MOT, HAI]) => {
        for (let i = 0; i < 24 && (await vis(p.getByTestId(/^hoc-chup-\d$/)).count()); i++) {
          const bai = await vis(p.getByTestId(/^hoc-chup-\d$/))
            .last()
            .getAttribute('data-testid');
          await doc(`${cho} ${bai}`, bai === 'hoc-chup-0' ? [...can, /4 góc của tem/] : []);
          if (bai === 'hoc-chup-0') await s.anh(cho.replace(/\W+/g, '-') + '-tem');
          await vis(p.getByRole('button', { name: /^(Tiếp tục|Thử ảnh \d|Đưa tem vào khung|Xong)$/ }))
            .last()
            .click();
          await wait(p, 350);
        }
      };
      await go('/guided-capture?woundId=kt-d');
      await qua('học lần đầu'); // bản chưa có BC06 dạy trước khi chọn chế độ
      await doc('bước chuẩn bị', [/Dán 1 tem/, /Dán từ 2 tem/, /Mỗi mặt dán 1 tem/]);
      await s.anh('chuan-bi');
      await btn(p, 'Vết lớn').click();
      await btn(p, 'Không thấy trọn').click();
      await wait(p, 600);
      await qua('học từng phần', [HAI]);
      await id(p, 'huong-quet-0').click();
      await id(p, 'khung-camera').waitFor();
      await wait(p, 900);
      await doc('camera từng phần', []);
      ok(/[≥2]|2 tem/.test(gon(await moiChu(p))), 'camera từng phần không nêu số tem');
      await chupBo(s, { den: 2, canhBo: PHAN });
      await id(p, 'hoc-lai').click();
      await wait(p, 600);
      await qua('ôn giữa bộ ảnh', [HAI]);
      // Khi kết thúc bài ôn, khung ngắm có thể hiện muộn hơn lúc bài vừa đóng.
      const camera = id(p, 'khung-camera'),
        close = btn(p, 'Đóng');
      await camera.or(close).first().waitFor();
      if (!(await camera.isVisible())) await close.click();
      await camera.waitFor();
      ok(await hoi(p, async () => (await soAnh(p)) === 2), 'ôn giữa bộ làm mất ảnh: ' + (await soAnh(p)));
      // Đổi sang toàn vết, một tem là đủ.
      await go('/guided-capture?woundId=kt-v17');
      await btn(p, 'Vừa khung').click();
      await wait(p, 600);
      await qua('học toàn vết', [MOT]);
      await id(p, 'khung-camera').waitFor();
      await wait(p, 900);
      await doc('camera toàn vết', []);
      ok(!/≥\s?2 tem|cần 2 tem|đủ 2 tem/.test(gon(await moiChu(p))), 'camera toàn vết đòi hai tem');
      await chup(p, 1);
      ok((await soAnh(p)) === 1, 'một tem rõ mà không chụp được toàn vết');
      await go('/doctor');
      await id(p, 'mo-huong-dan').click();
      await wait(p, 600);
      await doc('trợ giúp', []);
      const muc = vis(p.getByRole('button', { name: /Chụp ảnh vết thương|Chụp vết thương|Chụp ảnh/ }));
      if (await muc.count()) {
        await muc.first().click();
        await wait(p, 600);
        await vis(p.getByText('Chuẩn bị và chụp đủ 5 ảnh', { exact: true }))
          .first()
          .click();
        await wait(p, 600);
        await doc('mục chụp trong trợ giúp', [MOT, HAI]);
        await s.anh('tro-giup');
      } else ok(false, 'không thấy mục chụp trong trợ giúp');
      s.do(thay.length + ' màn đã đọc');
    },
  ],
};

/** Phần tử chữ hoặc nút bị tràn ngang, bị cắt, hoặc nút thấp hơn 40 px. */
const doBoCuc = (p) =>
  p.evaluate(() => {
    const loi = [],
      W = innerWidth;
    if (document.documentElement.scrollWidth > W + 1)
      loi.push('trang tràn ngang ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll('[dir]')) {
      if (!e.checkVisibility() || !e.textContent.trim()) continue;
      const r = e.getBoundingClientRect(),
        s = getComputedStyle(e);
      let cuonNgang = false;
      for (let c = e.parentElement; c; c = c.parentElement)
        if (/auto|scroll/.test(getComputedStyle(c).overflowX) && c.scrollWidth > c.clientWidth + 1) cuonNgang = true;
      if (!cuonNgang && r.width && (r.left < -1 || r.right > W + 1)) loi.push('tràn: ' + e.textContent.slice(0, 40));
      if (
        (s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none') &&
        (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2)
      )
        loi.push('cắt chữ: ' + e.textContent.slice(0, 40));
    }
    return [...new Set(loi)];
  });
const NHO = (p) =>
  p.evaluate(() =>
    [
      ...document.querySelectorAll(
        '[data-testid^="the-bn-"],[data-testid^="mo-rong-vet-"],[data-testid^="vet-KT"],[data-testid="nut-chup-bo"],[data-testid="lui-buoc-chup"],[data-testid="hoc-lai"],[data-testid^="o-anh-"]',
      ),
    ]
      .filter((e) => e.checkVisibility())
      .map((e) => [e.dataset.testid, e.getBoundingClientRect()])
      .filter(([, r]) => r.width < 43.5 || r.height < 43.5)
      .map(([t, r]) => `${t} ${Math.round(r.width)}×${Math.round(r.height)}`),
  );
for (const width of [320, 360, 390, 414, 430]) {
  const height = { 320: 568, 360: 740, 390: 844, 414: 896, 430: 932 }[width];
  CA['HC06-' + width] = [
    `Màn ${width} px, chữ 100, 115, 130%: thẻ, danh sách vết, camera`,
    { width, height },
    async (s, ok, bo) => {
      for (const chu of [1, 1.15, 1.3]) {
        const t = chu === 1 ? s : await moTrang(s.env, { width, height, chu }),
          { p, go } = t,
          noi = `chữ ${Math.round(chu * 100)}%`;
        const xem = async (man) => {
          const l = await doBoCuc(p),
            n = await NHO(p);
          ok(!l.length, `${noi} ${man}: ${l.slice(0, 3).join('; ')}`);
          ok(!n.length, `${noi} ${man}: vùng chạm nhỏ ${n.join(', ')}`);
          if (out) await p.screenshot({ path: path.join(out, `HC06-${width}-${Math.round(chu * 100)}-${man}.png`) });
        };
        await go('/doctor', 300);
        await seed(p, NHIEU_VET);
        await seed(
          p,
          "d.images.find(x=>x.id==='KTIMG1').retakeRequested='Ảnh mờ'; d.wounds.find(x=>x.id==='kt-dd').updatedAt='2026-12-21T18:09:00.000Z';",
        );
        if (s.env.moi) {
          await go('/doctor/patients');
          const a = the(p, 'kt-dai');
          await a.scrollIntoViewIfNeeded();
          await wait(p, 200);
          const c = await docThe(p, 'kt-dai');
          ok(
            TUOI_GIOI.test(c.ten) && c.viTri.includes(L.DAI) && c.sua === 'Cập nhật 22/12/2026 01:09',
            `${noi} thẻ mất chữ: ${c.chu}`,
          );
          await xem('the');
          const more = id(p, 'mo-rong-vet-kt-nhieu');
          await more.click();
          await wait(p, 200);
          await xem('mo-rong');
          await more.click();
          await vis(p.getByText('Còn việc', { exact: true }))
            .first()
            .click();
          await wait(p, 500);
          ok((await docThe(p, 'kt-coanh')).chu.includes('Cần chụp lại'), noi + ' mất lý do');
          await xem('con-viec');
        } else if (chu === 1) bo('bố cục thẻ hồ sơ');
        await go('/capture?bn=kt-nhieu');
        ok(gon(await moiChu(p)).includes(L.DAI), noi + ' danh sách vết cắt mô tả');
        await xem('danh-sach-vet');
        await vao(t, 'kt-n3');
        // Chờ camera giả mở xong rồi dừng tự chụp trước khi kiểm từng khung.
        await id(p, 'tu-chup').waitFor();
        await L.dungTuChup(p);
        await chup(p, 1);
        await wait(p, 600);
        ok((await chuCua(p, 'ngu-canh-chup')).includes(L.DAI), noi + ' camera cắt mô tả');
        const chupO = await khung(p, 'nut-chup-bo'),
          cam = await khung(p, 'khung-camera');
        ok(
          chupO.y + chupO.height <= height + 1 && cam.y + cam.height <= chupO.y + 1,
          `${noi} camera che nút chụp hoặc nút ra ngoài màn`,
        );
        // Câu nhắc phải đọc được trọn vẹn, kể cả khi chân màn thêm dòng cảnh báo của ảnh vừa chụp.
        const troNhac = async (luc) => {
          const h = await khung(p, 'thong-bao-anh'),
            f = await khung(p, 'screen-footer');
          ok(h.y + h.height <= f.y + 1, `${noi} ${luc}: chân màn che câu nhắc ${Math.round(h.y + h.height - f.y)} px`);
        };
        await troNhac('camera');
        await xem('camera');
        await chup(p, 2);
        await wait(p, 500);
        ok(await mot(p, 'canh-bao-anh'), noi + ' ảnh trùng góc không sinh cảnh báo');
        await troNhac('có cảnh báo');
        await xem('canh-bao');
        if (chu === 1) {
          // đổi cỡ chữ của hệ điều hành khi đang chụp: không mất ảnh
          await p.evaluate(() =>
            document.querySelectorAll('[dir]').forEach((e) => {
              const c = getComputedStyle(e),
                l = parseFloat(c.lineHeight);
              e.style.fontSize = parseFloat(c.fontSize) * 1.3 + 'px';
              if (l) e.style.lineHeight = l * 1.3 + 'px';
            }),
          );
          await wait(p, 700);
          const n = await khung(p, 'tiep-tuc-canh-bao');
          ok(
            (await soAnh(p)) === 2 && n.y + n.height <= height + 1,
            'đổi cỡ chữ giữa chừng: mất ảnh hoặc nút đi tiếp ra ngoài màn',
          );
        }
        if (chu === 1.3) {
          // bàn phím mở ở màn sửa vị trí
          await go('/wound-edit/kt-n3');
          const o = vis(p.getByRole('textbox')).last();
          await o.waitFor();
          await p.setViewportSize({ width, height: Math.round(height * 0.55) });
          await o.scrollIntoViewIfNeeded();
          await o.click();
          await wait(p, 300);
          const r = await o.boundingBox();
          ok(r.y >= 0 && r.y + r.height <= Math.round(height * 0.55), 'bàn phím che ô nhập');
          ok(!(await doBoCuc(p)).some((x) => /^(trang )?tràn/.test(x)), 'bàn phím mở làm tràn ngang');
        }
        // Giải phóng camera trước khi chuyển cỡ chữ, cả ở trang đầu do bộ chạy quản lý.
        if (t === s) await go('/doctor', 100);
        else await t.ctx.close();
      }
    },
  ];
}

(async () => {
  const env = await L.chuanBi(web),
    chonLoc = loc ? loc.split(',') : null;
  const thu = await moTrang(env, { camera: false });
  await thu.go('/doctor/patients');
  env.moi = (await vis(thu.p.getByTestId('cap-nhat-ho-so')).count()) > 0;
  await thu.ctx.close();
  const hang = Object.entries(CA).filter(([k]) => !chonLoc || chonLoc.some((x) => k.startsWith(x))),
    kq = new Map();
  console.log(
    `Bản ${env.thuThap ? 'thu thập ảnh' : 'đầy đủ'}, ${env.moi ? 'có' : 'chưa có'} thẻ hồ sơ của PR #111, ${hang.length} ca.`,
  );
  const chay1 = async ([ma, [ten, tuy, lam]]) => {
    const loi = [],
      so = [],
      khong = [],
      tu = Date.now();
    let s;
    try {
      s = await moTrang(env, tuy);
      s.env = env;
      s.do = (x) => so.push(x);
      s.anh = async (n) => {
        if (out) await s.p.screenshot({ path: path.join(out, `${ma}-${n}.png`) });
      };
      await lam(
        s,
        (dk, tin) => {
          if (!dk) loi.push(tin);
        },
        (x) => khong.push(x),
      );
    } catch (e) {
      loi.push('dừng giữa chừng: ' + e.message.split('\n').slice(0, 3).join(' '));
      if (out && s) await s.p.screenshot({ path: path.join(out, ma + '-loi.png') }).catch(() => {});
    }
    if (s?.p.errors.length) loi.push('lỗi JavaScript: ' + s.p.errors.join(' | '));
    await s?.ctx.close().catch(() => {});
    kq.set(ma, !loi.length);
    console.log(
      `${loi.length ? 'LỖI' : 'ĐẠT'} ${ma} ${ten} (${Math.round((Date.now() - tu) / 1000)} giây)${khong.length ? '\n    không áp dụng: ' + khong.join('; ') : ''}${so.length ? '\n    đo: ' + so.join('; ') : ''}${loi.map((x) => '\n    - ' + gon(String(x)).slice(0, 420)).join('')}`,
    );
  };
  await Promise.all(
    Array.from({ length: Number(process.env.SONG_SONG || 3) }, async () => {
      while (hang.length) await chay1(hang.shift());
    }),
  );
  await env.browser.close();
  env.server.close();
  const dat = [...kq.values()].filter(Boolean).length;
  console.log(`Kết quả: ${dat}/${kq.size} ca đạt.`);
  process.exit(dat === kq.size ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
