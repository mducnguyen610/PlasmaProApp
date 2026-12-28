// Chạy: node src/lib/wound/visits.test.ts
// Lần khám, so sánh diện tích trên thẻ vết, ngày khám gần nhất và sắp xếp danh sách (tình huống F1, F5).
import assert from 'node:assert/strict';
import {
  areaTicks,
  visitAxis,
  adjacentPair,
  areaStats,
  cardArea,
  photoVisits,
  visitPhoto,
  areaTrend,
  compareArea,
  nextVisitCode,
  openVisit,
  patientVisits,
  visitLabel,
  visitsByDay,
  woundLooseImages,
  compareText,
  lastVisitDate,
  shortVisitDate,
  sortPatients,
  visitOfImage,
  visitSummary,
  woundVisits,
} from './visits.ts';

const img = (id: string, date: string, area: number | null, x: object = {}) => ({
  id,
  woundId: 'w',
  source: 'doctor',
  measureMethod: 'Thước giấy',
  status: area === null ? 'unlabeled' : 'labeled',
  areaCm2: area,
  captureDate: date,
  ...x,
});
const ev = (id: string, date: string, area: number | null, x: object = {}) => ({
  id,
  woundId: 'w',
  date,
  areaCm2: area,
  ...x,
});

// F1: ba lần khám 10, 8, 6 cm².
const three = [
  img('IMG1', '2026-11-01', 10, { visitId: 'V1' }),
  img('IMG2', '2026-11-08', 8, { visitId: 'V2' }),
  img('IMG3', '2026-11-15', 6, { visitId: 'V3' }),
];
const evs = [
  ev('e1', '2026-11-01', 10, { visitId: 'V1', imageId: 'IMG1' }),
  ev('e2', '2026-11-08', 8, { visitId: 'V2', imageId: 'IMG2' }),
  ev('e3', '2026-11-15', 6, { visitId: 'V3', imageId: 'IMG3' }),
];
let s = visitSummary(woundVisits('w', three, evs));
assert.equal(s.count, 3);
assert.equal(s.unmeasured, 0);
assert.equal(compareText(s.previous), 'Giảm 25%');
assert.equal(compareText(s.first), 'Giảm 40%');

// Lần giữa thiếu số đo: dòng "lần trước" thiếu dữ liệu, dòng "lần đầu" vẫn giảm 40%.
const midMissing = [three[0], img('IMG2', '2026-11-08', null, { visitId: 'V2' }), three[2]];
s = visitSummary(
  woundVisits('w', midMissing, [evs[0], ev('e2', '2026-11-08', null, { visitId: 'V2', imageId: 'IMG2' }), evs[2]]),
);
assert.equal(s.count, 3);
assert.equal(s.unmeasured, 1);
assert.equal(compareText(s.previous), 'Chưa đủ dữ liệu');
assert.equal(compareText(s.first), 'Giảm 40%');

// Thêm ảnh vào lần thứ ba: vẫn 3 lần khám.
const more = [...three, img('IMG4', '2026-11-15', null, { visitId: 'V3' })];
s = visitSummary(woundVisits('w', more, evs));
assert.equal(s.count, 3);
assert.equal(compareText(s.first), 'Giảm 40%', 'ảnh thêm chưa đo không đổi diện tích của lần ghi nhận');
assert.equal(visitOfImage(woundVisits('w', more, evs), 'IMG4')?.key, 'V3');

// Một lần khám: chưa có lần đối chiếu.
s = visitSummary(woundVisits('w', [three[0]], [evs[0]]));
assert.equal(s.count, 1);
assert.equal(compareText(s.previous), 'Chưa có lần đối chiếu');
assert.equal(compareText(s.first), 'Chưa có lần đối chiếu');
// Không có lần khám.
assert.equal(visitSummary([]).count, 0);

// Mốc bằng 0 và các trường hợp làm tròn.
assert.equal(compareArea(5, 0).kind, 'insufficient');
assert.equal(compareText(compareArea(5, 5)), 'Không đổi');
assert.equal(compareText(compareArea(12, 10)), 'Tăng 20%');
assert.equal(compareText(compareArea(9.99, 10)), 'Giảm dưới 1%');
assert.equal(compareText(compareArea(null, 10)), 'Chưa đủ dữ liệu');

// Bản ghi cũ không có visitId: gom theo ngày; nhiều ảnh cùng ngày là một lần.
const legacy = [
  img('IMG0001', '2026-10-01', 12.5, { source: 'demo' }),
  img('IMG0002', '2026-10-08', 10.2, { source: 'demo' }),
  img('IMG0005', '2026-10-08', 10.4, { source: 'demo' }),
];
const lv = woundVisits('w', legacy, [ev('e-1', '2026-10-08', 10.2, { imageId: 'IMG0002' })]);
assert.equal(lv.length, 2);
assert.equal(lv[1].areaCm2, 10.2, 'ảnh mã nhỏ nhất của ngày');
// Ảnh bệnh nhân gửi không tạo lần khám.
assert.equal(woundVisits('w', [...legacy, img('IMG9', '2026-10-20', null, { source: 'patient' })], []).length, 2);
// Đánh giá cũ không gắn ảnh cùng ngày với ảnh: một lần.
assert.equal(woundVisits('w', [legacy[0]], [ev('e-x', '2026-10-01', null)]).length, 1);
// Đánh giá không có ảnh có số đo: lấy diện tích trên đánh giá.
assert.equal(woundVisits('w', [], [ev('e-y', '2026-10-03', 7)])[0].areaCm2, 7);
// Ảnh đã đo nhưng bị đánh dấu không dùng: không phải diện tích đã xác nhận.
assert.equal(woundVisits('w', [img('IMGx', '2026-10-01', 4, { status: 'excluded' })], [])[0].areaCm2, null);
// Bản ghi cũ cùng ngày với lần khám có mã: nhập vào lần đó.
assert.equal(
  woundVisits('w', [img('IMGa', '2026-11-01', null), img('IMGb', '2026-11-01', 5, { visitId: 'V9' })], []).length,
  1,
);

// F5: ngày khám gần nhất và sắp xếp.
const data = {
  images: [
    { ...img('A1', '2026-11-20', 3, { woundId: 'wa' }) },
    { ...img('B1', '2026-10-05', 3, { woundId: 'wb' }) },
    { ...img('B2', '2026-12-01', null, { woundId: 'wb', source: 'patient' }) },
    { ...img('D1', '2026-11-20', null, { woundId: 'wd' }) },
  ],
  evaluations: [] as ReturnType<typeof ev>[],
};
const woundsOf: Record<string, string[]> = { pa: ['wa'], pb: ['wb'], pc: [], pd: ['wd'] };
const last = (p: { id: string }) => lastVisitDate(woundsOf[p.id], data.images, data.evaluations);
assert.equal(last({ id: 'pb' }), '2026-10-05', 'ảnh bệnh nhân gửi không đổi ngày khám');
assert.equal(last({ id: 'pc' }), null);
const ps = [
  { id: 'pc', code: 'BN-003' },
  { id: 'pb', code: 'BN-002' },
  { id: 'pd', code: 'BN-004' },
  { id: 'pa', code: 'BN-001' },
];
assert.deepEqual(
  sortPatients(ps, 'recent', last).map((p) => p.id),
  ['pa', 'pd', 'pb', 'pc'],
  'gần đây; trùng ngày theo mã; chưa khám cuối',
);
assert.deepEqual(
  sortPatients(ps, 'oldest', last).map((p) => p.id),
  ['pb', 'pa', 'pd', 'pc'],
  'lâu chưa khám; chưa khám vẫn cuối',
);
assert.deepEqual(
  sortPatients(ps, 'code', last).map((p) => p.id),
  ['pa', 'pb', 'pc', 'pd'],
);
assert.deepEqual(sortPatients(ps, 'default', last), ps, 'mặc định giữ thứ tự người gọi');
// Phiếu nháp không nằm trong evaluations: không đổi ngày. Đánh giá chính thức mới: đổi.
assert.equal(lastVisitDate(['wb'], data.images, [ev('e-n', '2026-12-05', null, { woundId: 'wb' })]), '2026-12-05');

assert.equal(shortVisitDate('2026-11-20', '2026-12-08'), '20/11');
assert.equal(shortVisitDate('2025-11-20', '2026-12-08'), '20/11/2025');
// Lượt có mã và giờ. Sáng và chiều cùng ngày là hai điểm; ảnh cũ cùng ngày không đoán được lượt thì chưa xác định.
const recs = [
  { id: 'VS', patientId: 'p', code: 'LK01', startedAt: '2026-12-08T02:00:00Z' },
  { id: 'VC', patientId: 'p', code: 'LK02', startedAt: '2026-12-08T08:10:00Z' },
];
const day8 = [
  img('A1', '2026-12-08', 8, { visitId: 'VS' }),
  img('A2', '2026-12-08', null, { visitId: 'VS' }),
  img('A3', '2026-12-08', 6, { visitId: 'VC' }),
  img('B1', '2026-12-08', 4, { woundId: 'w2', visitId: 'VS' }),
  img('OLD', '2026-12-08', null),
  img('NODATE', '2026-11-01', null, { capture: { sourceDateKnown: false } }),
  img('HOME', '2026-12-08', null, { source: 'patient' }),
];
const vv = woundVisits('w', day8, [], recs);
assert.deepEqual(
  vv.map((v) => v.code),
  ['LK01', 'LK02'],
);
assert.equal(vv[0].areaFrom?.id, 'A1', 'diện tích đại diện truy được về ảnh');
assert.equal(visitLabel(vv[0], '2026-12-08'), '08/12 · 09:00');
assert.equal(visitLabel(vv[1], '2026-12-08'), '08/12 · 15:10');
const loose = woundLooseImages('w', day8, [], recs);
assert.deepEqual(loose.unassigned.map((i) => i.id).sort(), ['NODATE', 'OLD']);
assert.deepEqual(
  loose.patientSent.map((i) => i.id),
  ['HOME'],
);
const pv = patientVisits(['w', 'w2'], day8, [], recs, 'p');
assert.equal(pv.length, 2);
assert.equal(pv[1].code, 'LK01');
assert.deepEqual(
  pv[1].wounds.map((v) => v.woundId),
  ['w', 'w2'],
  'lượt sáng gồm hai vết',
);
assert.equal(nextVisitCode(recs, 'p'), 'LK03');
assert.equal(nextVisitCode(recs, 'q'), 'LK01');
assert.equal(openVisit(recs, 'p', '2026-12-08')?.id, 'VC');
assert.equal(openVisit(recs, 'p', '2026-12-09'), undefined);
// Lượt chưa đo: không có diện tích, không thành 0.
assert.equal(woundVisits('w', [img('Z', '2026-12-08', null, { visitId: 'VC' })], [], recs)[0].areaCm2, null);
// Ảnh cũ cùng ngày với đúng một lượt có mã: vẫn nhập vào lượt đó (như trước).
assert.equal(
  woundVisits('w', [img('A1', '2026-12-08', 8, { visitId: 'VS' }), img('OLD', '2026-12-08', null)], [], recs).length,
  1,
);

// Lần khám chỉ có ảnh một phần. Chưa đo: không có điểm. Có số đo độc lập đã xác nhận: điểm lấy số đo đó, nguồn là bản ghi đo thủ công.
const partNo = woundVisits('w', [img('P1', '2026-12-08', null, { visitId: 'VC', frameFit: 'beyond' })], [], recs);
assert.equal(partNo[0].areaCm2, null, 'ảnh một phần không suy diện tích');
assert.equal(partNo[0].areaFrom, null);
const indep = {
  areaCm2: 5.5,
  method: 'Thước đo trên vết thương',
  source: 'independent',
  confirmedBy: 'u',
  confirmedAt: 'x',
};
const partYes = woundVisits(
  'w',
  [img('P1', '2026-12-08', null, { visitId: 'VC', frameFit: 'beyond', independentArea: indep })],
  [],
  recs,
);
assert.equal(partYes[0].areaCm2, 5.5);
assert.deepEqual(partYes[0].areaFrom, { kind: 'measurement', id: 'P1' });
// Có ảnh toàn cảnh đã xác nhận cùng lần: ảnh toàn cảnh được ưu tiên, chạm điểm mở ảnh đó.
const both = woundVisits(
  'w',
  [
    img('A9', '2026-12-08', 6, { visitId: 'VC' }),
    img('P2', '2026-12-08', null, { visitId: 'VC', frameFit: 'beyond', independentArea: indep }),
  ],
  [],
  recs,
);
assert.equal(both[0].areaCm2, 6);
assert.deepEqual(both[0].areaFrom, { kind: 'image', id: 'A9' });

console.log('visits.test: đạt');

// Tab "Lịch sử khám" nhóm theo ngày, mới nhất trước; hai lượt sáng, chiều cùng ngày là hai dòng trong một nhóm.
{
  const recs = [
    { id: 'V-1', patientId: 'p', code: 'LK01', startedAt: '2026-12-01T02:10:00.000Z' },
    { id: 'V-2', patientId: 'p', code: 'LK02', startedAt: '2026-12-08T01:30:00.000Z' },
    { id: 'V-3', patientId: 'p', code: 'LK03', startedAt: '2026-12-08T08:00:00.000Z' },
  ];
  const ims = [
    img('A', '2026-12-01', 3.2, { woundId: 'w3', visitId: 'V-1' }),
    img('B', '2026-12-08', 4.1, { woundId: 'w2', visitId: 'V-2' }),
    img('C', '2026-12-08', 3.6, { woundId: 'w2', visitId: 'V-3' }),
    img('D', '2026-12-08', 2.8, { woundId: 'w3', visitId: 'V-3' }),
  ];
  const g = visitsByDay(patientVisits(['w2', 'w3'], ims, [], recs, 'p'));
  assert.deepEqual(
    g.map((x) => [x.date, x.visits.map((v) => v.code)]),
    [
      ['2026-12-08', ['LK03', 'LK02']],
      ['2026-12-01', ['LK01']],
    ],
  );
  // Hồ sơ một vết chỉ có lượt có ghi nhận vết đó.
  assert.deepEqual(
    woundVisits('w3', ims, [], recs).map((v) => v.code),
    ['LK01', 'LK03'],
  );
  console.log('ok VIS-LS-01 nhóm lượt theo ngày, lượt cùng ngày tách dòng; lượt chỉ có vết khác không vào lịch sử vết');
}

// Mẫu nghiệm thu thẻ "Diễn biến diện tích".
{
  // LK02 4,1 cm² (hai ảnh cùng lượt), LK03 chưa đo: "Đã đo 1 trong 2 lần khám", không có dòng so sánh.
  const a = [
    img('IMG21', '2026-12-08', 4.1, { visitId: 'LK02' }),
    img('IMG22', '2026-12-08', null, { visitId: 'LK02' }),
    img('IMG23', '2026-12-08', null, { visitId: 'LK03' }),
  ];
  const t = areaTrend(woundVisits('w', a, []));
  assert.equal(t.headline, 'Đã đo 1 trong 2 lần khám');
  assert.deepEqual(t.lines, []);
  // Hai lượt đều đo: lần trước cũng là lần đầu, chỉ một dòng.
  const b = areaTrend(woundVisits('w', three.slice(0, 2), evs.slice(0, 2)));
  assert.equal(b.headline, 'Đã đo 2 trong 2 lần khám');
  assert.deepEqual(b.lines, [{ label: 'So với lần trước', text: 'Giảm 20%' }]);
  // Ba lượt đo đủ: hai dòng.
  const c = areaTrend(woundVisits('w', three, evs));
  assert.deepEqual(
    c.lines.map((l) => l.text),
    ['Giảm 25%', 'Giảm 40%'],
  );
  // Lượt giữa chưa đo: chỉ so với lần đầu.
  const d = areaTrend(
    woundVisits('w', midMissing, [evs[0], ev('e2', '2026-11-08', null, { visitId: 'V2', imageId: 'IMG2' }), evs[2]]),
  );
  assert.equal(d.headline, 'Đã đo 2 trong 3 lần khám');
  assert.deepEqual(d.lines, [{ label: 'So với lần đầu', text: 'Giảm 40%' }]);
  // Một lượt có số đo: không so sánh.
  assert.deepEqual(areaTrend(woundVisits('w', [three[0]], [evs[0]])).lines, []);
  console.log('visits areaTrend OK');
}

// cardArea, thẻ vết ở hồ sơ bệnh nhân.
{
  const { cardArea } = await import('./visits.ts');
  const v3 = woundVisits('w', three, evs);
  let c = cardArea(v3);
  assert.equal(c.latest?.areaCm2, 6);
  assert.equal(compareText(c.change!), 'Giảm 25%');
  assert.equal(c.adjacent, true);
  // Lần khám mới nhất chưa đo: số đo gần nhất vẫn là lần đo trước đó, so với lần đo trước nữa; không liền kề.
  const gap = [...three, img('IMG4', '2026-11-22', null, { visitId: 'V4' })];
  c = cardArea(woundVisits('w', gap, evs));
  assert.equal(c.latest?.key, 'V3');
  assert.equal(c.adjacent, true);
  const hole = [
    img('A', '2026-11-01', 10, { visitId: 'V1' }),
    img('B', '2026-11-08', null, { visitId: 'V2' }),
    img('C', '2026-11-15', 12, { visitId: 'V3' }),
  ];
  c = cardArea(woundVisits('w', hole, []));
  assert.equal(compareText(c.change!), 'Tăng 20%');
  assert.equal(c.adjacent, false);
  // Một lần đo: không có phần trăm. Chưa đo: không có gì, không coi là 0.
  c = cardArea(woundVisits('w', [img('A', '2026-11-01', 10, { visitId: 'V1' })], []));
  assert.equal(c.change, null);
  c = cardArea(woundVisits('w', [img('A', '2026-11-01', null, { visitId: 'V1' })], []));
  assert.equal(c.latest, null);
  assert.equal(c.change, null);
}

// areaStats, ba chỉ số tab Đánh giá.
{
  const { areaStats } = await import('./visits.ts');
  const st = areaStats(woundVisits('w', three, evs));
  assert.equal(st.current?.areaCm2, 6);
  assert.equal(compareText(st.previous!), 'Giảm 25%');
  assert.equal(compareText(st.first!), 'Giảm 40%');
  const one = areaStats(woundVisits('w', [img('A', '2026-11-01', 10, { visitId: 'V1' })], []));
  assert.equal(one.previous, null);
  assert.equal(one.first, null);
  assert.equal(one.unmeasuredLatest, null);
  // Lần khám mới nhất chưa có số đo: lần đo gần nhất vẫn là lần trước đó, unmeasuredLatest trỏ lần khám mới.
  const tail = areaStats(
    woundVisits(
      'w',
      [
        img('A', '2026-11-01', 10, { visitId: 'V1' }),
        img('B', '2026-11-08', 8, { visitId: 'V2' }),
        img('C', '2026-11-15', null, { visitId: 'V3' }),
      ],
      [],
    ),
  );
  assert.equal(tail.current?.areaCm2, 8);
  assert.equal(tail.unmeasuredLatest?.date, '2026-11-15');
  assert.equal(compareText(tail.previous!), 'Giảm 20%');
  // Hai số đo hợp lệ cách nhau bởi hai lần khám thiếu số đo: so hai số đo, không coi lần thiếu là 0.
  const holes = areaStats(
    woundVisits(
      'w',
      [
        img('A', '2026-11-01', 10, { visitId: 'V1' }),
        img('B', '2026-11-08', null, { visitId: 'V2' }),
        img('C', '2026-11-12', null, { visitId: 'V3' }),
        img('D', '2026-11-15', 5, { visitId: 'V4' }),
      ],
      [],
    ),
  );
  assert.equal(holes.current?.areaCm2, 5);
  assert.equal(compareText(holes.previous!), 'Giảm 50%');
  assert.equal(holes.unmeasuredLatest, null);
  // Chưa có số đo nào: không có lần đo gần nhất, không so sánh.
  const none = areaStats(woundVisits('w', [img('A', '2026-11-01', null, { visitId: 'V1' })], []));
  assert.equal(none.current, null);
  assert.equal(none.previous, null);
  assert.equal(none.unmeasuredLatest?.date, '2026-11-01');
}
console.log('visits: đạt');

{
  const photos = [
    { ...img('S', '2026-12-10', 3), setRole: 'supporting' as const },
    { ...img('R', '2026-12-10', 6.8), setRole: 'representative' as const },
  ];
  const v = woundVisits('w', photos, [], [])[0];
  assert.equal(visitPhoto(v, photos)?.id, 'R');
  assert.equal(visitPhoto(v, [photos[0]]), undefined);
  assert.equal(
    visitPhoto(
      v,
      photos.map((i) => ({ ...i, status: 'excluded' })),
    ),
    undefined,
  );
  assert.equal(
    visitPhoto(
      v,
      photos.map((i) => ({ ...i, setRole: undefined })),
    )?.id,
    'R',
  );
}

// Hai lượt cùng ngày: chọn theo khóa lượt, giữ đủ bộ ảnh, loại ảnh cũ và ảnh bệnh nhân.
{
  const date = '2026-12-17';
  const records = ['01:30', '07:00'].map((time, n) => ({
    id: 'v' + n,
    code: 'LK0' + (n + 1),
    startedAt: date + 'T' + time + ':00Z',
  }));
  const images = [
    img('A', date, null, { visitId: 'v0', setRole: 'representative' }),
    img('B', date, null, { visitId: 'v0', setRole: 'supporting' }),
    img('C', date, null, { visitId: 'v0', setRole: 'supporting' }),
    img('D', date, null, { visitId: 'v1' }),
    img('E', date, null, { visitId: 'v0', replacedBy: 'A' }),
    img('F', date, null, { visitId: 'v0', status: 'excluded' }),
    img('G', date, null, { source: 'patient' }),
    img('H', date, null, { visitId: 'v0', woundId: 'other' }),
  ];
  const visits = woundVisits('w', images, [], records);
  assert.deepEqual(visits.find((v) => v.key === 'v0')!.imageIds, ['A', 'B', 'C']);
  const choices = photoVisits(visits, images);
  assert.deepEqual(
    choices.map((c) => [c.visit.code, c.primary.id, [...c.ids]]),
    [
      ['LK02', 'D', ['D']],
      ['LK01', 'A', ['A', 'B', 'C']],
    ],
  );
}

{
  const visits = woundVisits(
    'w',
    [
      img('a', '2026-12-01', 10, { stampReview: { accepted: true, areaCm2: 10 }, stampEstimate: { areaCm2: 10 } }),
      img('b', '2026-12-02', null, { frameFit: 'beyond', independentArea: { method: 'Thước', areaCm2: 8 } }),
      img('c', '2026-12-03', null, { frameFit: 'beyond', independentArea: { method: 'Thước', areaCm2: 6 } }),
    ],
    [],
  );
  assert.equal(visits[0].areaMethod, 'Đo theo tem');
  assert.equal(visits[1].areaMethod, 'Đo độc lập · Thước');
  assert.equal(compareText(areaStats(visits).first!), 'Phương pháp đo khác hoặc chưa rõ');
  assert.equal(compareText(areaStats(visits).previous!), 'Giảm 25%');
  assert.equal(cardArea(visits.slice(0, 2)).change?.kind, 'insufficient');
}

// Phương pháp chưa rõ không cho phép suy ra % thay đổi, kể cả khi cả hai đều thiếu.
{
  const missing = three.map((i) => ({ ...i, measureMethod: undefined }));
  const visits = woundVisits('w', missing, evs);
  assert.equal(visitSummary(visits).previous.kind, 'insufficient');
  assert.equal(cardArea(visits).change?.kind, 'insufficient');
  assert.equal(areaStats(visits).first?.kind, 'insufficient');
  const verified = woundVisits(
    'w',
    [three[0], { ...three[1], verification: { referenceMethod: ' Thước  GIẤY ', referenceAreaCm2: 7 } }],
    [],
  );
  assert.equal(verified[1].areaCm2, 7);
  assert.equal(compareText(visitSummary(verified).previous), 'Giảm 30%');
}

const ordered = photoVisits(woundVisits('w', three, evs), three);
assert.deepEqual(adjacentPair(ordered, ordered[1].visit.key), { truoc: 'IMG1', sau: 'IMG2' });
assert.deepEqual(adjacentPair(ordered, ordered[2].visit.key), { truoc: 'IMG1', sau: 'IMG2' });
assert.deepEqual(adjacentPair(ordered, ordered[0].visit.key), { truoc: 'IMG2', sau: 'IMG3' });
assert.equal(adjacentPair(ordered, 'unknown'), null);
assert.equal(adjacentPair(ordered.slice(0, 1), ordered[0].visit.key), null);

for (const max of [0, 0.008, 0.8, 3.2, 8, 12, 38, 120, 10000]) {
  const ticks = areaTicks(max);
  assert.ok(ticks.length >= 4 && ticks.length <= 6 && ticks[0] === 0 && ticks.at(-1)! >= max);
  assert.ok(ticks.every((v, i) => !i || v > ticks[i - 1]));
}
assert.deepEqual(areaTicks(12), [0, 5, 10, 15]);
const series = woundVisits('w', three, evs).map((v, i) => ({
  ...v,
  at: ['2026-12-12T08:00:00+07:00', '2026-12-18T08:00:00+07:00', '2026-12-18T12:00:00+07:00'][i],
}));
const evenly = visitAxis(series, false, 300, 70);
assert.deepEqual(
  evenly.points.map((p) => p.x),
  [50, 150, 250],
);
const real = visitAxis(series, true, 300, 70);
const [x0, x1, x2] = real.points.map((p) => p.x);
assert.ok(Math.abs((x1 - x0) / (x2 - x1) - 36) < 1e-6);
assert.deepEqual(
  real.groups.map((g) => g.length),
  [1, 2],
);
assert.equal(visitAxis([series[0], series[0]], true, 300, 70).groups.length, 1);
assert.equal(
  visitAxis(
    series.map((v) => ({ ...v, at: undefined })),
    true,
    300,
    70,
  ).daysOnly,
  true,
);
assert.equal(visitAxis([series[0], { ...series[1], at: undefined }], true, 300, 70).omitted.length, 1);
