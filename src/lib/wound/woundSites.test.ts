// Chạy: node src/lib/wound/woundSites.test.ts
// Chọn vị trí trước khi chụp: danh mục hiển thị hai bước, tên vị trí tự nhiên, bên cơ thể, vị trí "Khác", trùng vị trí, dữ liệu cũ.
import assert from 'node:assert/strict';
import { BODY_REGIONS, locationProblem, type LocationCode } from '../assessment/clinicalCatalog.ts';
import {
  sameLocationWounds,
  trackedSameLocation,
  woundDisplayName,
  woundLocationProblem,
  woundLocationText,
  woundShortName,
} from './woundLocation.ts';
import {
  areaOf,
  BODY_AREAS,
  catalogProblems,
  draftSummary,
  draftToLocation,
  isOtherSite,
  locationToDraft,
  naturalLocation,
  searchSites,
  SIDE_CHOICES,
  sideRuleOf,
  SURFACE_SITES,
  siteDraftProblem,
} from './woundSites.ts';

let n = 0;
const t = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log('ok', name);
};

t(
  'WS-01 nhóm hiển thị: 9 nhóm theo mẫu, "Khác" cuối; mã hợp lệ; không vị trí nào lặp giữa Chi trên/Bàn tay, Chi dưới/Bàn chân',
  () => {
    assert.deepEqual(
      BODY_AREAS.map((a) => a.label),
      [
        'Đầu và cổ',
        'Ngực và bụng',
        'Lưng',
        'Mông và vùng cùng cụt',
        'Chi trên',
        'Chi dưới',
        'Bàn tay',
        'Bàn chân',
        'Khác',
      ],
    );
    assert.equal(BODY_AREAS.length, 9);
    assert.equal(BODY_AREAS.at(-1)!.code, 'khac');
    assert.deepEqual(catalogProblems(), []);
    const chiTren = BODY_AREAS.find((a) => a.code === 'chi_tren')!.sites.map((s) => s.site);
    const banTay = BODY_AREAS.find((a) => a.code === 'ban_tay')!.sites.map((s) => s.site);
    assert.deepEqual(
      chiTren.filter((s) => banTay.includes(s) && !isOtherSite(s)),
      [],
    );
    const chiDuoi = BODY_AREAS.find((a) => a.code === 'chi_duoi')!.sites.map((s) => s.site);
    const banChan = BODY_AREAS.find((a) => a.code === 'ban_chan')!.sites.map((s) => s.site);
    assert.deepEqual(
      chiDuoi.filter((s) => banChan.includes(s) && !isOtherSite(s)),
      [],
    );
    assert.ok(banChan.includes('heel') && banChan.includes('foot_dorsum') && banChan.includes('toe_web'));
  },
);
t('WS-02 mọi vị trí đang hỗ trợ (kể cả vị trí chọn từ sơ đồ cơ thể cũ) đều có nhóm hiển thị', () => {
  for (const r of BODY_REGIONS)
    for (const s of r.sites) assert.ok(areaOf({ region: r.code, site: s.code, side: 'left' }), `${r.code}/${s.code}`);
});
t('WS-03 Bước 2: chưa đủ thì không xác nhận; không chọn sẵn bên; vị trí chi phải chọn Trái/Phải', () => {
  assert.equal(siteDraftProblem({}), 'Chọn vùng cơ thể.');
  assert.equal(siteDraftProblem({ area: 'ban_chan' }), 'Chọn vị trí cụ thể.');
  assert.equal(siteDraftProblem({ area: 'ban_chan', site: 'heel' }), 'Chọn bên cơ thể.');
  assert.equal(siteDraftProblem({ area: 'ban_chan', site: 'heel', side: 'midline' }), 'Chọn bên cơ thể.');
  assert.equal(draftSummary({ area: 'ban_chan', site: 'heel' }), null);
  assert.equal(draftSummary({ area: 'ban_chan', site: 'heel', side: 'left' }), 'Gót chân trái');
  assert.equal(draftSummary({ area: 'ban_tay', site: 'hand_dorsum', side: 'right' }), 'Mu bàn tay phải');
  assert.deepEqual(
    SIDE_CHOICES[
      sideRuleOf(
        BODY_AREAS.find((a) => a.code === 'ban_chan'),
        'heel',
      )!
    ],
    ['left', 'right'],
  );
});
t('WS-04 vị trí không phân bên (đường giữa) xác nhận được mà không chọn bên; vị trí có đường giữa ghi rõ', () => {
  const r = draftToLocation({ area: 'mong_cung_cut', site: 'sacrococcygeal' })!;
  assert.deepEqual(r.loc, { region: 'trunk', site: 'sacrococcygeal', side: 'midline', area: 'mong_cung_cut' });
  assert.equal(naturalLocation(r.loc), 'Vùng cùng cụt');
  assert.equal(draftSummary({ area: 'nguc_bung', site: 'chest', side: 'midline' }), 'Ngực (đường giữa)');
  assert.equal(locationProblem(r.loc), null);
});
t('WS-05 "Khác": phải nhập tên; tên tự nhiên dùng tên nhập; có bên "Không phân bên"', () => {
  assert.equal(siteDraftProblem({ area: 'ban_chan', site: 'lower_limb_other', side: 'left' }), 'Nhập tên vị trí.');
  assert.equal(
    siteDraftProblem({ area: 'khac', site: 'other_site', other: '   ', side: 'not_applicable' }),
    'Nhập tên vị trí.',
  );
  const r = draftToLocation({
    area: 'khac',
    site: 'other_site',
    other: ' mỏm  khuỷu sau mổ ',
    side: 'not_applicable',
  })!;
  assert.equal(r.detail, 'mỏm khuỷu sau mổ');
  assert.equal(naturalLocation(r.loc, r.detail), 'Mỏm khuỷu sau mổ');
  assert.equal(
    draftSummary({ area: 'ban_chan', site: 'lower_limb_other', other: 'mắt cá trong', side: 'right' }),
    'Mắt cá trong phải',
  );
  assert.equal(
    woundShortName({ location: woundLocationText(r.loc, r.detail), locationCode: r.loc }),
    'Mỏm khuỷu sau mổ',
  );
  assert.equal(woundLocationProblem(r.loc, ''), 'Nhập tên vị trí.');
});
t(
  'WS-06 hai vết cùng vị trí: cảnh báo không chặn; mã vị trí không phải khóa; vết đã kết thúc không tính; "Khác" chỉ trùng khi cùng tên',
  () => {
    const heelL: LocationCode = { region: 'lower_limb', site: 'heel', side: 'left' };
    const wounds = [
      {
        id: 'w1',
        patientId: 'p',
        code: 'VT01',
        location: 'Chi dưới · Gót chân · Trái',
        locationCode: heelL,
        status: 'active',
      },
      {
        id: 'w2',
        patientId: 'p',
        code: 'VT02',
        location: 'Chi dưới · Gót chân · Trái',
        locationCode: { ...heelL, area: 'ban_chan' },
        status: 'active',
      },
      {
        id: 'w3',
        patientId: 'p',
        code: 'VT03',
        location: 'Chi dưới · Gót chân · Phải',
        locationCode: { ...heelL, side: 'right' as const },
        status: 'active',
      },
      {
        id: 'w4',
        patientId: 'p',
        code: 'VT04',
        location: 'Chi dưới · Gót chân · Trái',
        locationCode: heelL,
        status: 'closed',
      },
      {
        id: 'w5',
        patientId: 'q',
        code: 'VT01',
        location: 'Chi dưới · Gót chân · Trái',
        locationCode: heelL,
        status: 'active',
      },
      {
        id: 'w6',
        patientId: 'p',
        code: 'VT05',
        location: 'Khác · Vị trí khác · vành tai',
        locationCode: { region: 'other' as const, site: 'other_site' as const, side: 'not_applicable' as const },
        status: 'active',
      },
    ];
    assert.deepEqual(
      trackedSameLocation(wounds, 'p', heelL).map((w) => w.code),
      ['VT01', 'VT02'],
    );
    assert.deepEqual(
      sameLocationWounds(wounds, 'p', heelL).map((w) => w.code),
      ['VT01', 'VT02', 'VT04'],
    );
    assert.equal(woundLocationProblem(heelL, '', trackedSameLocation(wounds, 'p', heelL)), null);
    const other: LocationCode = { region: 'other', site: 'other_site', side: 'not_applicable' };
    assert.deepEqual(
      trackedSameLocation(wounds, 'p', other, 'Vành tai').map((w) => w.code),
      ['VT05'],
    );
    assert.deepEqual(trackedSameLocation(wounds, 'p', other, 'mỏm khuỷu'), []);
    // Tên hiển thị phân biệt bằng mã vết.
    assert.equal(woundDisplayName(wounds[0], wounds), 'Gót chân trái · VT01');
  },
);
t('WS-07 dữ liệu cũ: chỉ có chữ, có mô tả phân biệt, mã cũ không có nhóm đều mở lại được', () => {
  assert.equal(woundShortName({ location: 'Gót chân phải' }), 'Gót chân phải');
  const handL: LocationCode = { region: 'upper_limb', site: 'hand', side: 'left' };
  assert.equal(
    woundShortName({ location: 'Chi trên · Bàn tay · Trái · mu bàn tay', locationCode: handL }),
    'Bàn tay trái · mu bàn tay',
  );
  assert.deepEqual(locationToDraft(handL), { area: 'ban_tay', site: 'hand', side: 'left', other: '' });
  assert.deepEqual(locationToDraft({ region: 'trunk', site: 'sacrococcygeal', side: 'midline' }), {
    area: 'mong_cung_cut',
    site: 'sacrococcygeal',
    side: undefined,
    other: '',
  });
  assert.equal(areaOf({ region: 'trunk', site: 'back', side: 'left' })!.code, 'lung');
  // Vị trí cũ từ sơ đồ (đường giữa) vẫn đọc được.
  assert.equal(
    woundShortName({
      location: 'Đầu và cổ · Cổ · Đường giữa',
      locationCode: { region: 'head_neck', site: 'neck', side: 'midline' },
    }),
    'Cổ (đường giữa)',
  );
});

t('WS-20 đùi, mắt cá ghi thêm mặt; ngón ghi thêm số; đầu gối không có mặt sau', () => {
  const thigh = { area: 'chi_duoi', site: 'thigh', side: 'right' } as const;
  assert.equal(siteDraftProblem(thigh), 'Chọn mặt.');
  assert.equal(draftSummary({ ...thigh, surface: 'front' }), 'Đùi phải (mặt trước)');
  const toe = { area: 'ban_chan', site: 'toe', side: 'left' } as const;
  assert.equal(siteDraftProblem(toe), 'Chọn ngón số mấy.');
  assert.equal(draftSummary({ ...toe, digit: '1' }), 'Ngón chân cái trái');
  assert.equal(siteDraftProblem({ area: 'chi_duoi', site: 'knee', side: 'left', surface: 'back' }), 'Chọn mặt.');
  const saved = draftToLocation({ ...thigh, surface: 'lateral' })!.loc;
  assert.equal(woundLocationText(saved), 'Chi dưới · Đùi · Phải · Mặt ngoài');
  assert.equal(
    woundShortName({ location: woundLocationText(saved, 'trên gối'), locationCode: saved }),
    'Đùi phải (mặt ngoài) · trên gối',
  );
  assert.deepEqual(locationToDraft(saved), { ...thigh, surface: 'lateral', other: '' });
  // Mã thừa không lọt vào vị trí không cần.
  assert.equal(
    draftToLocation({ area: 'ban_chan', site: 'heel', side: 'left', surface: 'front', digit: '2' })!.loc.digit,
    undefined,
  );
});

t('WS-21 vết cũ chưa ghi mặt vẫn cảnh báo trùng; khác mặt hoặc khác ngón thì không', () => {
  const at = (extra: Partial<LocationCode>) =>
    ({ region: 'lower_limb', site: 'thigh', side: 'right', ...extra }) as LocationCode;
  const w = (locationCode: LocationCode) => ({
    id: 'w',
    patientId: 'p',
    code: 'VT01',
    status: 'active',
    locationCode,
    location: woundLocationText(locationCode),
  });
  assert.equal(sameLocationWounds([w(at({}))], 'p', at({ surface: 'front' })).length, 1);
  assert.equal(sameLocationWounds([w(at({ surface: 'back' }))], 'p', at({ surface: 'front' })).length, 0);
  const toe = (digit: '1' | '2') => at({ site: 'toe', digit });
  assert.equal(sameLocationWounds([w(toe('1'))], 'p', toe('2')).length, 0);
});

t('WS-22 gợi ý: từ thường dùng ra tên chuẩn, đủ bên và mặt', () => {
  const labels = (q: string) => searchSites(q).map((h) => h.label);
  assert.deepEqual(labels('đùi p'), [
    'Đùi · Phải · Mặt trước',
    'Đùi · Phải · Mặt sau',
    'Đùi · Phải · Mặt trong',
    'Đùi · Phải · Mặt ngoài',
  ]);
  assert.ok(labels('hông').includes('Mấu chuyển lớn · Trái'));
  assert.ok(labels('hông').includes('Bẹn · Phải'));
  assert.equal(labels('ngón chân cái trái')[0], 'Ngón chân cái · Trái');
  assert.equal(searchSites('mắt cá ngoài phải')[0].draft.surface, 'lateral');
  for (const q of ['mấu chuyển', 'bẹn', 'tầng sinh môn', 'nách', 'chẩm', 'khoeo', 'mỏm cụt', 'ngón cái', 'ngón 2'])
    assert.ok(labels(q).length, q);
  assert.deepEqual(labels('cạnh sẹo cũ'), []);
  // Mỗi dòng gợi ý chỉ còn thiếu tối đa bên, mặt, số ngón: không dòng nào mang mã ngoài danh mục.
  for (const h of searchSites('mặt trước trái'))
    assert.ok(!h.draft.surface || SURFACE_SITES[h.draft.site!]!.includes(h.draft.surface));
});

console.log(`woundSites: ${n}/${n} đạt`);

// Thời điểm khởi phát.
{
  const { parseOnset, onsetText } = await import('./woundSites.ts');
  const today = '2026-12-16';
  assert.deepEqual(parseOnset('', today), { value: null, error: null });
  assert.deepEqual(parseOnset('03/12/2026', today), { value: '2026-12-03', error: null });
  assert.deepEqual(parseOnset('12/2026', today), { value: '2026-12', error: null });
  assert.match(parseOnset('17/12/2026', today).error!, /sau hôm nay/);
  assert.match(parseOnset('01/2027', today).error!, /sau hôm nay/);
  assert.match(parseOnset('31/02/2026', today).error!, /Ngày không hợp lệ/);
  assert.match(parseOnset('hôm qua', today).error!, /dạng/);
  assert.equal(onsetText('2026-12'), 'Tháng 12/2026');
  assert.equal(onsetText('2026-12-03'), '03/12/2026');
  assert.equal(onsetText(undefined), 'Chưa rõ');
  console.log('woundSites: thời điểm khởi phát đạt');
}
