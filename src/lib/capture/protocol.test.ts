import { searchCauses, frequentSites, frequentCauses } from '../wound/woundSuggestions.ts';
import assert from 'node:assert/strict';
import { similarPreview, evaluateCandidates, DEFAULT_ROI } from './quality.ts';
import { frontAdvice, shotWarnings } from './shotWarnings.ts';
import { angleName } from '../images/photoShape.ts';
import {
  frontIndex,
  shotViews,
  suggestedPhoto,
  alternativePhoto,
  checkOverlap,
  nearEdge,
  quickFrame,
  coverageComplete,
  coveragePairs,
  areaDifference,
  tissueDecisionProblem,
  diameter,
  framingProblem,
  otherAreas,
  protocolProblem,
  shotInstruction,
  sameView,
  tiltFromFrontal,
  requiredStamps,
  stampTilt,
  faceStamp,
  splitPlanes,
  stampsAround,
  faceAreaOf,
  faceAreas,
  facesPending,
} from './protocol.ts';
import { FIXED_STAMP, buildStampCalibration, segmentCmByStamp, type Quad } from '../measure/stampCalibration.ts';
import { confirmedArea, measureVersionOf } from '../assessment/assessmentMeasurement.ts';
import { confirmedArea as timelineArea } from '../wound/visits.ts';
import { issuesFor } from '../research/experienceSurvey.ts';
import { ageGroup } from '../research/research.ts';
import { searchSites, parseOnset, readOnset, onsetBefore } from '../wound/woundSites.ts';
import { causeProblem } from '../assessment/clinicalCatalog.ts';
import { recordReference, applyWoundCause } from './captureRecord.ts';
import type { AppData, WoundImage, Account } from '../types';
import type { CaptureMetadata, Framing } from './types';

const q1: Quad = [
  [0.1, 0.1],
  [0.2, 0.1],
  [0.2, 0.2],
  [0.1, 0.2],
];
const q2: Quad = [
  [0.7, 0.7],
  [0.8, 0.7],
  [0.8, 0.8],
  [0.7, 0.8],
];
const frame: Framing = { mode: 'large', whole: true, stamps: [q1, q2] };
const single: Framing = { mode: 'standard', whole: true, stamps: [q1] };
const capture = { framing: single, width: 1000, height: 1000, imageSource: 'live_camera' } as CaptureMetadata;
const photos = Array.from({ length: 5 }, (_, i) => ({ ...capture, captureId: String(i) }));
const partial: Framing = { ...frame, mode: 'sections', whole: false };
const good = { ...capture, quality: { metrics: {}, warnings: [], sharpness: 'unknown' } } as CaptureMetadata;
const pattern = Array.from({ length: 256 }, (_, i) => (i * 73 + i * i * 37) % 251);
assert.equal(checkOverlap(pattern, undefined), false);
assert.equal(
  checkOverlap(
    pattern,
    pattern.map((_, i) => pattern[(i + 64) % 256]),
  ),
  false,
);
assert.equal(
  checkOverlap(
    pattern,
    pattern.map((_, i) => pattern[(i + 6) % 256]),
  ),
  false,
);
assert.equal(
  checkOverlap(
    pattern,
    pattern.map((_, i) => Math.round(120 + 90 * Math.cos(i * i))),
  ),
  true,
);
assert.equal(nearEdge({ x: 0, y: 0.3, width: 0.4, height: 0.2 }), true);
const better = { ...good, wound: { box: { x: 0.2, y: 0.2, width: 0.5, height: 0.5 } } } as CaptureMetadata;
const dim = { ...good, quality: { ...good.quality, warnings: ['light'] } };
assert.equal(alternativePhoto(dim, [{ ...better, referenceOnly: true }, better]), better);
assert.equal(alternativePhoto(good, [better]), undefined);
assert.equal(alternativePhoto({ ...dim, framing: partial }, [better]), undefined);
assert.ok(quickFrame(good, 'standard', [q1]));
assert.deepEqual(quickFrame(good, 'large', [q1, q2]), frame);
assert.equal(framingProblem(frame, 1000, 1000), null);
assert.deepEqual(quickFrame(good, 'sections', [q1, q2]), partial);
assert.equal(quickFrame(good, 'large', [q1]), null, 'vết lớn cần 2 tem');
assert.equal(quickFrame(good, 'large', [q1, q1]), null);
assert.deepEqual(quickFrame(good, 'standard', [q1, q2]), { ...single, stamps: [q1, q2] });
assert.equal(quickFrame(good, 'standard', []), null);
assert.equal(quickFrame(good, 'standard', [q1, q2, q1]), null);
assert.equal(quickFrame(good, 'sections', [q1]), null);
const q3: Quad = [
  [0.7, 0.15],
  [0.8, 0.15],
  [0.8, 0.25],
  [0.7, 0.25],
];
assert.equal(quickFrame(good, 'sections', [q1, q2, q3])?.stamps.length, 3);
assert.equal(quickFrame(good, 'sections', [q1, q2, q1]), null);
assert.equal(protocolProblem(photos.map((c, i) => (i % 2 ? c : { ...c, framing: frame }))), null);
assert.deepEqual(quickFrame(good, 'standard', [q1, q2, q3])?.stamps, [q1, q2, q3]);
assert.equal(
  protocolProblem(photos.map((c, i) => ({ ...c, framing: { ...single, stamps: i % 2 ? [q1, q2] : [q1, q2, q3] } }))),
  null,
);
assert.match(
  protocolProblem(photos.map((c) => ({ ...c, framing: { ...single, stamps: [q1, q2], readings: [] } }))) ?? '',
  /không khớp/,
);
assert.match(
  protocolProblem(
    photos.map((c) => ({
      ...c,
      framing: { ...single, color: { status: 'estimated', samples: [] } as unknown as NonNullable<Framing['color']> },
    })),
  ) ?? '',
  /không khớp/,
);
assert.equal(quickFrame({ ...good, quality: { ...good.quality, sharpness: 'fail' } }, 'standard', [q1]), null);
assert.ok(quickFrame({ ...good, quality: { ...good.quality, sharpness: 'warn' } }, 'standard', [q1]));
assert.equal(quickFrame({ ...good, imageSource: 'gallery' }, 'standard', [q1]), null);
assert.ok(quickFrame({ ...good, quality: { ...good.quality, lighting: 'warn' } }, 'standard', [q1]));
const parts = photos.map((c) => ({ ...c, framing: partial }));
assert.equal(protocolProblem(parts), null);
assert.ok(protocolProblem(parts.slice(1)));
assert.equal(shotInstruction('sections', 1).title, 'Phần 2/5');
assert.match(shotInstruction('sections', 1).detail, /vùng chung/);
for (let i = 0; i < 5; i++) {
  assert.match(shotInstruction('sections', i).detail, /Đủ tem$/);
  for (const mode of ['standard', 'sections'] as const)
    assert.doesNotMatch(shotInstruction(mode, i).detail, /\d+\s*tem/i);
}
assert.deepEqual(
  [0, 1, 2, 3, 4].map((i) => shotInstruction('large', i).title),
  ['Chính diện', 'Từ trái', 'Từ phải', 'Từ trên', 'Từ dưới'],
);
assert.equal(shotInstruction('standard', 0).detail, 'Lấy trọn bờ vết thương');
assert.doesNotMatch(shotInstruction('sections', 2).detail, /phải|trái/);
const refOnly = { ...capture, referenceOnly: true, framing: { whole: true, mode: 'standard' as const, stamps: [] } };
for (let i = 0; i < 5; i++) assert.ok(protocolProblem(photos.map((c, j) => (i === j ? refOnly : c))));
assert.ok(protocolProblem([refOnly, ...photos.slice(1)]));
for (const patch of [
  { framing: frame },
  { framing: { ...partial, whole: true } },
  { framing: { ...partial, stamps: [q1] } },
  { framing: { ...partial, stamps: [q1, q1] } },
  { automaticMeasurement: { areaCm2: 4 } },
  { wound: { areaCm2: 4 } },
  { manualReference: { areaCm2: 4 } },
]) {
  for (let i = 0; i < 5; i++)
    assert.ok(protocolProblem(parts.map((c, j) => (i === j ? ({ ...c, ...patch } as CaptureMetadata) : c))));
}
assert.equal(protocolProblem(photos), null);
assert.equal(
  protocolProblem(photos.map((c) => ({ ...c, framing: { ...frame, mode: 'standard', stamps: [q1] } }))),
  null,
);
assert.ok(protocolProblem(photos.slice(1)));
assert.ok(protocolProblem([...photos, capture]));
for (const patch of [
  { imageSource: 'gallery' },
  { gate: { profile: 'gallery_static' } },
  { framing: undefined },
  { framing: { ...single, stamps: [] } },
  { framing: { ...frame, whole: false } },
  { framing: { ...frame, stamps: [q1] } },
  { framing: { ...frame, stamps: [q1, q1] } },
]) {
  for (let i = 0; i < 5; i++)
    assert.ok(protocolProblem(photos.map((c, j) => (i === j ? ({ ...c, ...patch } as CaptureMetadata) : c))));
}
assert.ok(
  framingProblem(
    {
      ...frame,
      stamps: [
        q1,
        [
          [0.15, 0.15],
          [0.25, 0.15],
          [0.25, 0.25],
          [0.15, 0.25],
        ],
      ],
    },
    1000,
    1000,
  ),
);
const stamp = buildStampCalibration({
  imageId: 'i',
  corners: q1,
  size: FIXED_STAMP,
  imageWidth: 1000,
  imageHeight: 1000,
  by: 'test-doctor',
  at: 't',
});
const outline: Quad = [
  [0.25, 0.25],
  [0.55, 0.25],
  [0.55, 0.65],
  [0.25, 0.65],
];
assert.deepEqual(otherAreas([q1, q2], outline, 1000, 1000), [27, 27]);
assert.ok(Math.abs(segmentCmByStamp(diameter(outline, stamp), stamp)! - 7.5) < 1e-6);
assert.equal(diameter([], stamp), null);
const im = {
  capture,
  stamp,
  areaCm2: null,
  status: 'unlabeled',
  history: [],
  frameFit: 'within',
  stampReview: { accepted: true, areaCm2: 27, secondaryCm2: [27] },
  stampEstimate: { areaCm2: 27 },
} as unknown as WoundImage;
assert.equal(confirmedArea(im).value, 27);
assert.equal(measureVersionOf(im), measureVersionOf({ ...im, stampReview: { ...im.stampReview!, at: 't2' } }));
assert.notEqual(
  measureVersionOf(im),
  measureVersionOf({ ...im, stampReview: { ...im.stampReview!, accepted: false } }),
);
assert.match(issuesFor('UX-1')[7], /hướng đầu/);
assert.match(issuesFor('UX-2')[9], /diện tích/);
assert.equal(timelineArea(im), 27);
for (const invalid of [
  { ...im, status: 'excluded' as const },
  { ...im, stampEstimate: undefined },
  { ...im, stamp: { ...stamp, invalidatedAt: 't' } },
  { ...im, stampReview: undefined },
]) {
  assert.equal(confirmedArea(invalid).value, null);
  assert.equal(timelineArea(invalid), null);
}
const manual = recordReference(im, 23, 'Đo độc lập', 'a.jpg', 'test-doctor', 't');
assert.equal(confirmedArea(manual).value, 23);
assert.equal(manual.stampEstimate?.areaCm2, 27);
assert.equal(manual.capture?.manualReference.areaCm2, 23);
assert.notEqual(measureVersionOf(manual), measureVersionOf(im));
assert.deepEqual(searchSites('GÓT trái'), searchSites('got trai'));
assert.ok(searchSites('got trai').some((s) => s.draft.side === 'left'));
assert.deepEqual(searchSites('got phai trai'), []);
assert.equal(searchSites('cùi chỏ bên phải')[0].draft.site, 'elbow');
assert.equal(searchSites('co chan trai')[0].draft.site, 'ankle');
assert.equal(searchSites('gan ban chan')[0].draft.site, 'sole');
// Chưa gõ bên thì mỗi bên là một dòng gợi ý riêng.
assert.deepEqual(
  searchSites('got').map((h) => h.label),
  ['Gót chân · Trái', 'Gót chân · Phải'],
);
assert.equal(searchSites('xuong cut')[0].draft.site, 'sacrococcygeal');
for (const [term, code] of [
  ['dtđ', 'diabetic_foot_ulcer'],
  ['ĐTĐ', 'diabetic_foot_ulcer'],
  ['tm', 'venous'],
  ['tì', 'pressure_shear'],
  ['mo', 'incision'],
  ['bong', 'thermal_burn'],
  ['phong dien', 'electrical_burn'],
  ['tỳ đè', 'sustained_pressure'],
]) {
  assert.ok(
    searchCauses(term).some((c) => c.subtype === code),
    term,
  );
}
assert.equal(searchCauses('got trai').length, 0);
assert.equal(searchCauses('bong').length, 3);
const savedCauses = searchCauses('bong').map(({ group, subtype }, i) => ({
  group,
  subtype,
  by: 'test-doctor',
  at: '2026-01-0' + (i + 1),
}));
const ranked = frequentCauses([...savedCauses, savedCauses[0], { ...savedCauses[1], by: 'other' }], 'test-doctor');
assert.deepEqual(
  ranked.map((x) => x.subtype),
  ['thermal_burn', 'electrical_burn', 'chemical_burn'],
);
assert.deepEqual(frequentCauses(savedCauses, 'other'), []);
assert.equal(
  frequentCauses(
    searchCauses('').map((o) => ({ ...o, by: 'test-doctor', at: '2026-12-01' })),
    'test-doctor',
  ).length,
  4,
);
// Dữ liệu giả lập để kiểm tra thứ tự gợi ý và mốc thời gian.
const locs = ['heel', 'ankle', 'toe', 'foot', 'sole', 'heel'].map((site, i) => ({
  patientId: 'test-patient',
  locationCode: { region: 'lower_limb', site, side: 'left' },
  startDate: '2026-01-0' + (i + 1),
}));
const managed = {
  patients: [{ id: 'test-patient', doctorId: 'test-doctor' }],
  wounds: [...locs, { ...locs[1], locationBy: 'other' }],
} as AppData;
assert.deepEqual(
  frequentSites(managed, 'test-doctor').map((v) => v.site),
  ['heel', 'sole', 'foot', 'toe'],
);
assert.deepEqual(frequentSites(managed, 'other'), []);
const today = '2026-12-22';
assert.ok(parseOnset('29/02/2026', today).error);
assert.ok(parseOnset('23/12/2026', today).error);
assert.equal(parseOnset('11/2026', today).value, '2026-11');
assert.ok(readOnset('', today).error);
assert.equal(readOnset('', today, true).error, null);
assert.ok(readOnset('12/2026', today).error);
assert.ok(readOnset('05/12/2026', today, true).error);
assert.ok(readOnset('31/02/2026', today).error);
assert.ok(readOnset('23/12/2026', today).error);
assert.equal(readOnset('21/12/2026', today).value, '2026-12-21');
assert.equal(onsetBefore('2024-03-31', 1, 'tháng'), '29/02/2024');
assert.equal(onsetBefore('2026-01-01', 2, 'tuần'), '18/12/2025');
const cause = { group: 'unknown_cause', subtype: null, confirmation: 'insufficient' } as const;
assert.ok(causeProblem({ ...cause, confirmation: 'confirmed' }));
const actor = { id: 'test-doctor', role: 'doctor', locked: false } as Account;
const d = {
  patients: [{ id: 'test-patient', doctorId: 'test-doctor' }],
  wounds: [{ id: 'test-wound', patientId: 'test-patient', onsetDate: '2026-10' }],
} as AppData;
const update = (onset: string | null) => applyWoundCause(d, 'test-wound', cause, { actor, now: today, onset });
assert.equal(update('2026-11').wounds[0].onsetHistory?.[0].before, '2026-10');
assert.equal(update(null).wounds[0].onsetDate, undefined);
assert.throws(() => update('2026-02-30'));
const person = { demographics: [{ date: today, age: 43, sex: 'Nữ' as const, by: 'test-doctor' }] };
assert.equal(ageGroup(person, '2026-12-21'), null);
assert.equal(ageGroup(person, today), '40-49');
console.log('PASS bộ 5 ảnh, nhiều tem, đối chiếu AB, nguồn số đo, vị trí, thời điểm và nhóm tuổi');

const ids = ['1', '2', '3', '4', '5'];
const checked = coveragePairs(ids);
assert.ok(coverageComplete(ids, checked));
assert.ok(!coverageComplete(ids, checked.slice(1)));
assert.ok(!coverageComplete(ids, [checked[0], checked[0], checked[2], checked[3]]));
for (let i = 0; i < 5; i++) {
  const changed = ids.map((id, index) => (index === i ? 'new' : id));
  assert.ok(!coverageComplete(changed, checked));
  assert.equal(coveragePairs(changed).filter((k) => checked.includes(k)).length, i === 0 || i === 4 ? 3 : 2);
}
assert.ok(tissueDecisionProblem(0, '   '));
assert.ok(tissueDecisionProblem(1, 'Không rõ'));
assert.equal(tissueDecisionProblem(0, 'Ranh giới không rõ'), null);
assert.equal(tissueDecisionProblem(1), null);
assert.deepEqual(areaDifference(20, 18), { absolute: 2, percent: 10 });
assert.equal(areaDifference(0, 18), null);
const pixels = new Uint8Array(32 * 32 * 4);
const testGrid = (v: number) => evaluateCandidates(pixels.fill(v), 32, 32, DEFAULT_ROI, []).previewGrid;
assert.ok(similarPreview(testGrid(90), testGrid(92)));
assert.ok(!similarPreview(testGrid(90), testGrid(120)));
assert.ok(!similarPreview(undefined, undefined));

const sharp = {
  ...better,
  quality: { ...better.quality, metrics: { ...better.quality.metrics!, laplacianVariance: 90 } },
};
const soft = {
  ...better,
  quality: { ...better.quality, metrics: { ...better.quality.metrics!, laplacianVariance: 40 } },
};
assert.equal(suggestedPhoto([soft, sharp]), soft);
assert.equal(suggestedPhoto([dim, soft, sharp]), sharp);
assert.equal(suggestedPhoto([dim, { ...sharp, referenceOnly: true }]), undefined);
assert.equal(suggestedPhoto([{ ...sharp, framing: partial }, soft]), undefined);

// Góc nghiêng suy từ độ dẹt của tem. Xoay, dịch và đổi khoảng cách không phải đổi góc.
const tag = (squeeze: number, turn = 0, scale = 0.1, x = 0.5, y = 0.5) => ({
  ...single,
  stamps: [
    (
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const
    ).map(([a, b]) => [
      x + scale * squeeze * (a * Math.cos(turn) - b * Math.sin(turn)),
      y + scale * (a * Math.sin(turn) + b * Math.cos(turn)),
    ]) as Quad,
  ],
});
const front = tag(1);
assert.ok(sameView(front, tag(1, 0.6, 0.07, 0.3, 0.7)));
assert.ok(sameView(tag(1, 0.5), tag(1, 2)));
for (const deg of [15, 25, 35]) {
  const seen = tiltFromFrontal(front, tag(Math.cos((deg * Math.PI) / 180), 0.4))!;
  assert.ok(Math.abs(seen - deg) < 0.5, `${deg} độ đọc thành ${seen}`);
  assert.ok(!sameView(front, tag(Math.cos((deg * Math.PI) / 180))));
}
assert.equal(tiltFromFrontal(front, undefined), null);
assert.equal(sameView(undefined, front), false);

// Ảnh 3:4: tem vuông có tọa độ chuẩn hóa không vuông, độ nghiêng phải tính theo điểm ảnh.
const square = (cx: number, cy: number, squeeze = 1, turn = 0, r = 60): Quad =>
  (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([a, b]) => [
    (cx + r * squeeze * (a * Math.cos(turn) - b * Math.sin(turn))) / 900,
    (cy + r * (a * Math.sin(turn) + b * Math.cos(turn))) / 1200,
  ]) as Quad;
const flat = square(200, 300, 1, 0.5),
  leaning = square(650, 700, Math.cos((40 * Math.PI) / 180), 0.3);
assert.ok(stampTilt(flat, 900, 1200) < 0.5);
assert.ok(Math.abs(stampTilt(leaning, 900, 1200) - 40) < 0.5);
assert.ok(
  sameView({ ...single, stamps: [flat] }, { ...single, stamps: [square(400, 400, 1, 1.4)] }, 0.75),
  'xoay máy trên ảnh 3:4 không phải đổi góc',
);
assert.ok(splitPlanes({ ...frame, stamps: [flat, leaning] }, 900, 1200));
assert.ok(!splitPlanes({ ...frame, stamps: [flat, square(650, 700)] }, 900, 1200));
assert.ok(
  !splitPlanes({ ...frame, stamps: [leaning, square(200, 300, Math.cos((38 * Math.PI) / 180))] }, 900, 1200),
  'cả hai cùng nghiêng là do máy',
);
assert.ok(stampsAround([flat, leaning], [0.5, 0.45], 900, 1200));
assert.ok(!stampsAround([flat, square(250, 420)], [0.5, 0.45], 900, 1200));

// Vết trên hai mặt: ảnh toàn cảnh cần 2 tem, ảnh từng mặt cần 1 tem, mỗi mặt đo theo tem của mặt đó.
assert.deepEqual(
  [0, 1, 2, 3, 4].map((i) => requiredStamps('planes', i)),
  [2, 1, 1, 1, 1],
);
assert.deepEqual([requiredStamps('standard'), requiredStamps('large'), requiredStamps('sections', 3)], [1, 2, 2]);
assert.equal(quickFrame(good, 'planes', [q1], 0), null);
assert.deepEqual(quickFrame(good, 'planes', [q1], 1), { mode: 'planes', whole: false, stamps: [q1], view: 1 });
const planes = photos.map(
  (c, i) =>
    ({
      ...c,
      framing: { mode: 'planes' as const, whole: false, view: i, stamps: i ? [q1] : [q1, q2] },
    }) as CaptureMetadata,
);
assert.equal(protocolProblem(planes), null);
assert.ok(
  protocolProblem(planes.map((c, i) => (i === 2 ? { ...c, framing: { ...c.framing!, view: 1 } } : c))),
  'hai ảnh cùng một mặt',
);
assert.ok(protocolProblem(planes.map((c, i) => (i === 2 ? { ...c, framing: partial } : c))), 'trộn hai chế độ');
assert.ok(
  protocolProblem(planes.map((c, i) => (i ? c : { ...c, framing: { ...c.framing!, stamps: [q1] } }))),
  'toàn cảnh thiếu tem',
);
assert.equal(faceStamp({ ...planes[1].framing!, stamps: [leaning, flat] }, 900, 1200), 1);
const area = faceAreaOf(planes[1], outline, 0)!;
assert.equal(area, 27);
const measured = (joined: boolean, cm = area) =>
  planes.map((c, i) => (i === 1 || i === 2 ? { ...c, faceArea: { outline, stamp: 0, areaCm2: cm, joined } } : c));
assert.equal(protocolProblem(measured(false)), null);
assert.ok(protocolProblem(measured(false, 30)), 'diện tích phải khớp viền và tem');
assert.ok(
  protocolProblem(planes.map((c, i) => (i === 3 ? { ...c, faceArea: { outline, stamp: 0, areaCm2: area } } : c))),
  'ảnh nghiêng không dùng để đo',
);
assert.equal(faceAreas(measured(false)).total, null, 'chưa xác nhận đường ranh thì không cộng');
assert.equal(faceAreas(measured(true)).total, 54);
assert.equal(faceAreas(planes.map((c, i) => (i === 1 ? measured(true)[1] : c))).total, null);
assert.ok(facesPending(planes.map((capture) => ({ capture }))));
assert.ok(!facesPending(planes.map((capture) => ({ capture: { ...capture, faceArea: null } }))));

// Tên góc trong hồ sơ, so sánh: bộ hai mặt không được gọi là "Từ trái", "Từ phải".
assert.equal(angleName({ captureSetId: 's', setSeq: 2, capture: planes[1] }), 'Mặt 1');
assert.equal(angleName({ captureSetId: 's', setSeq: 2, capture: { framing: { mode: 'standard' } } }), 'Từ trái');

// Ảnh chính diện chụp đầu tiên. Nháp cũ có ảnh chính diện ở vị trí 3 thì giữ nguyên. Góc đi theo từng ảnh, bộ cũ vẫn đọc theo vị trí.
assert.deepEqual(shotViews('standard', []), [0, 1, 2, 3, 4]);
assert.deepEqual(
  shotViews('standard', [{ view: 1 }, { view: 2 }]),
  [1, 2, 0, 3, 4],
  'nháp cũ chụp tiếp tới chính diện',
);
assert.deepEqual(
  shotViews('large', [{ view: 1 }, { view: 0 }]),
  [1, 0, 2, 3, 4],
  'xóa ảnh giữa bộ: ảnh còn lại giữ góc, ảnh sau lấp góc thiếu',
);
assert.deepEqual(shotViews('standard', [{}, {}]), [0, 1, 2, 3, 4], 'nháp cũ chụp tiếp, không lặp chính diện');
assert.deepEqual(shotViews('sections', [{}]), [0, 1, 2, 3, 4]);
assert.deepEqual(shotViews('planes', [{ view: 0 }]), [0, 1, 2, 3, 4]);
assert.equal(quickFrame(good, 'standard', [q1], 0)?.view, 0);
assert.equal(quickFrame(good, 'standard', [q1])?.view, undefined);
const seen = (view: number) => ({ ...good, captureId: 'v' + view, framing: { ...single, view } }) as CaptureMetadata;
const fresh = [1, 2, 0, 3, 4].map(seen);
assert.equal(frontIndex(fresh), 2);
assert.equal(frontIndex([seen(1)]), -1);
assert.equal(frontIndex([good, good]), 0);
assert.equal(protocolProblem(fresh), null);
assert.equal(protocolProblem([fresh[2], ...fresh.filter((_, i) => i !== 2)]), null);
assert.match(protocolProblem([...fresh.slice(0, 4), seen(3)])!, /cùng góc/);
assert.ok(framingProblem({ ...single, view: 5 }, 1000, 1000));
const boxed = fresh.map(
  (c) =>
    ({
      ...c,
      quality: { ...c.quality, metrics: { laplacianVariance: 1 } },
      wound: { box: { x: 0.3, y: 0.3, width: 0.3, height: 0.3 } },
    }) as CaptureMetadata,
);
assert.equal(suggestedPhoto(boxed), boxed[2], 'ưu tiên ảnh chính diện dù không phải ảnh đầu');
const inSet = (setSeq: number, view?: number) =>
  angleName({ captureSetId: 'B', setSeq, capture: { framing: { mode: 'standard', view } } });
assert.equal(inSet(3, 0), 'Chính diện');
assert.equal(inSet(1), 'Chính diện');
assert.equal(inSet(1, 1), 'Từ trái');
// Trước ảnh chính diện: đọc độ nghiêng của tem. Sau đó: đối chiếu với ảnh chính diện.
const lean = (deg: number, x = 0.4): Quad => {
  const w = 0.1 * Math.cos((deg * Math.PI) / 180);
  return [
    [x, 0.1],
    [x + w, 0.1],
    [x + w, 0.2],
    [x, 0.2],
  ];
};
/** Tem 15 mm ở giữa khung, máy cách 175 mm, lệch deg độ, vẽ đúng phối cảnh. */
const turnedStamp = (deg: number) =>
  [
    [-7.5, -7.5],
    [7.5, -7.5],
    [7.5, 7.5],
    [-7.5, 7.5],
  ].map(([u, v]) => {
    const a = (deg * Math.PI) / 180,
      z = 175 + u * Math.sin(a);
    return [0.5 + (u * Math.cos(a)) / z, 0.5 + v / z];
  }) as Quad;
const taken = (view: number, deg: number, extra = {}) =>
  ({
    previewGrid: undefined,
    capture: { ...seen(view), framing: { ...single, view, stamps: [lean(deg)] }, ...extra },
  }) as unknown as Parameters<typeof shotWarnings>[0][number];
const kinds = (list: ReturnType<typeof taken>[]) =>
  shotWarnings(list, 'standard').map((x) => x.map((y) => y.kind).join());
assert.deepEqual(kinds([taken(1, 25), taken(2, 3)]), ['', 'same_view']);
assert.deepEqual(kinds([taken(0, 3), taken(1, 4)]), ['', 'same_view'], 'ảnh 2 so ngay với ảnh chính diện');
assert.deepEqual(kinds([taken(0, 3), taken(1, 25)]), ['', '']);
assert.deepEqual(kinds([taken(1, 25), taken(2, 28), taken(0, 3), taken(3, 25), taken(4, 2)]), [
  '',
  '',
  '',
  '',
  'same_view',
]);
assert.deepEqual(
  kinds([taken(1, 25), taken(2, 28), taken(0, 0, { framing: { ...single, view: 0, stamps: [turnedStamp(17)] } })]).at(
    -1,
  ),
  'tilt',
  'ảnh chính nghiêng quá 15° thì nhắc',
);
assert.deepEqual(kinds([taken(1, 25), taken(2, 28), taken(0, 13)]).at(-1), '');
// Ảnh chính diện thật của Sony XQ-AS52, máy lệch 10° và 13° mà độ dẹt ra 15° và 19° vì tem nằm phía trên khung: không nhắc chụp lại.
for (const stamp of [
  [
    [0.3162, 0.3282],
    [0.4249, 0.2956],
    [0.4666, 0.3814],
    [0.3583, 0.4113],
  ],
  [
    [0.4217, 0.2896],
    [0.5236, 0.2621],
    [0.5525, 0.3419],
    [0.4523, 0.3666],
  ],
] as Quad[]) {
  assert.ok(stampTilt(stamp, 3024, 4032) > 14.9);
  const front = taken(0, 0, { width: 3024, height: 4032, framing: { ...single, view: 0, stamps: [stamp] } });
  assert.equal(kinds([taken(1, 25), taken(2, 28), front]).at(-1), '');
}
// Máy sang trái 20°, tem nằm lệch 3 cm về cùng phía: tem gần như không dẹt nhưng góc đã đổi, không được báo chính diện.
const leftView: Quad = [
  [0.289211, 0.466352],
  [0.377292, 0.467354],
  [0.377292, 0.532646],
  [0.289211, 0.533648],
];
assert.ok(stampTilt(leftView, 900, 1200) < 11);
const sideShot = (stamp: Quad, view: number) => {
  const shot = taken(view, 0);
  return {
    ...shot,
    capture: { ...shot.capture, width: 900, height: 1200, framing: { ...shot.capture.framing!, stamps: [stamp] } },
  };
};
assert.deepEqual(kinds([sideShot(leftView, 1)]), ['']);
const advise = (quality: object, box = { x: 0.3, y: 0.3, width: 0.3, height: 0.3 }) =>
  frontAdvice({ quality: { ...good.quality, ...quality }, wound: { box } } as unknown as CaptureMetadata);
assert.equal(advise({}), null);
assert.match(advise({ lighting: 'warn' })!, /Ảnh trước bị tối/);
assert.match(advise({ lighting: 'warn', reflection: 'warn' })!, /lóa/);
assert.match(
  advise({ lighting: 'warn', metrics: { clippedFraction: 0.39, darkFraction: 0 } })!,
  /lóa/,
  'chói không bị báo là tối',
);
assert.match(advise({ reflection: 'warn' }, { x: 0, y: 0.3, width: 0.3, height: 0.3 })!, /lùi máy/);
console.log('PASS thứ tự chụp, ảnh chính diện ở vị trí 3');
