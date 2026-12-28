// Chạy: node src/lib/images/imageLabel.test.ts
// Giai đoạn B (CN2): trạng thái nhãn S1, đủ nhãn K3, xác nhận K1, tập huấn luyện N9/C1/C2, lịch sử N6, viền.
import assert from 'node:assert/strict';
import {
  applyLabelPatch,
  defaultOutline,
  isUnused,
  labelState,
  missingForConfirm,
  missingLabelParts,
  needsLabel,
  outlineAreaFraction,
  traceOutline,
  simplifyOutline,
  suggestImageType,
  trainingEligible,
  exportBlockers,
  eligibleImages,
  trainingImages,
  canExportResearch,
  labelDiff,
  type ImageLabel,
} from './imageLabel.ts';

const full: ImageLabel = {
  imageType: 'follow_up',
  outline: [
    [0.1, 0.1],
    [0.5, 0.1],
    [0.5, 0.5],
  ],
  outlineSource: 'ai_edited',
  traits: {
    granulation: { level: 'medium' },
    necrosis: { level: 'none' },
    exudate: { level: 'low', note: 'dịch trong' },
    periwound: { level: 'none' },
    infection: { level: 'none' },
  },
  confidence: 'certain',
  quality: 'pass',
};
const I = (x: object) => ({ id: 'IMG1', patientId: 'p-1', woundId: 'w-1', status: 'unlabeled', ...x }) as never;

// S1
assert.equal(labelState(I({})), 'unlabeled');
assert.equal(labelState(I({ label: { note: 'x' } })), 'draft');
assert.equal(labelState(I({ label: { imageType: 'baseline' } })), 'draft');
assert.equal(labelState(I({ label: full })), 'complete');
assert.equal(labelState(I({ label: { ...full, confirmedAt: 't', confirmedBy: 'u' } })), 'confirmed');
assert.equal(
  labelState(I({ label: { ...full, quality: 'fail', qualityReason: 'Mờ' } })),
  'rejected',
  'Không đạt thì Loại',
);
assert.equal(
  labelState(I({ label: { ...full, confirmedAt: 't' }, status: 'excluded', excludeReason: 'chụp nhầm' })),
  'rejected',
  'Không sử dụng thì Loại',
);
assert.equal(labelState(I({ status: 'excluded' })), 'rejected', 'ảnh đã loại ở dữ liệu cũ');
assert.equal(isUnused(I({ status: 'excluded' })), true);
assert.equal(needsLabel(I({})), true);
assert.equal(needsLabel(I({ label: { note: 'x' } })), true);
assert.equal(needsLabel(I({ label: full })), false);

// K3: loại ảnh + viền + 5 tính chất (tin cậy, chất lượng không thuộc K3)
assert.deepEqual(missingLabelParts(full), []);
assert.deepEqual(
  missingLabelParts({ ...full, confidence: undefined, quality: undefined }),
  [],
  'K3 không cần tin cậy, chất lượng',
);
assert.ok(
  missingLabelParts({
    ...full,
    outline: [
      [0, 0],
      [1, 1],
    ],
  }).includes('vùng vết'),
  'viền dưới 3 điểm',
);
assert.ok(
  missingLabelParts({ ...full, traits: { ...full.traits, infection: {} } })
    .join()
    .includes('nhiễm khuẩn'),
);
assert.ok(missingLabelParts({}).includes('loại ảnh'));
// K1: xác nhận cần thêm tin cậy và chất lượng Đạt
assert.deepEqual(missingForConfirm(full), []);
assert.ok(missingForConfirm({ ...full, confidence: undefined }).includes('mức tin cậy'));
assert.ok(
  missingForConfirm({ ...full, quality: 'fail' })
    .join()
    .includes('Đạt'),
);

// N9, C1, C2
const pYes = { id: 'p-1', researchConsent: true },
  pNo = { id: 'p-1', researchConsent: false };
const conf = I({ label: { ...full, confirmedAt: 't', confirmedBy: 'u' } });
assert.equal(trainingEligible(conf, pYes), true);
assert.equal(trainingEligible(conf, pNo), false, 'C1: không đồng ý thì không vào tập');
assert.equal(trainingEligible(I({ label: full }), pYes), false, 'chưa xác nhận');
assert.equal(
  trainingEligible(I({ label: { ...full, confirmedAt: 't' }, status: 'excluded' }), pYes),
  false,
  'không sử dụng',
);
assert.equal(trainingEligible(conf, { id: 'p-2', researchConsent: true }), false, 'hồ sơ khác');
assert.equal(trainingEligible(conf, undefined), false);
assert.equal(
  trainingEligible(I({ source: 'patient', label: { ...full, confirmedAt: 't' } }), pYes),
  true,
  'ảnh bệnh nhân chụp cũng vào khi đã xác nhận',
);

// applyLabelPatch: lịch sử, bỏ xác nhận khi sửa
const a1 = applyLabelPatch(undefined, { imageType: 'baseline' }, 'u-bs1', 't1');
assert.equal(a1.label.imageType, 'baseline');
assert.equal(a1.label.updatedBy, 'u-bs1');
assert.equal(a1.events.length, 1);
assert.ok(a1.events[0].detail.includes('Ảnh ban đầu'));
const same = applyLabelPatch(a1.label, { imageType: 'baseline' }, 'u-bs1', 't2');
assert.equal(same.events.length, 0, 'không đổi thì không ghi lịch sử');
assert.equal(same.label, a1.label);
const confirmed: ImageLabel = { ...full, confirmedAt: 't', confirmedBy: 'u-bs1' };
const edited = applyLabelPatch(confirmed, { traits: { exudate: { level: 'high' } } }, 'u-bs1', 't3');
assert.equal(edited.label.confirmedAt, undefined, 'sửa sau xác nhận thì về Đang gán');
assert.deepEqual(
  edited.events.map((e) => e.action),
  ['save', 'unconfirm'],
);
assert.equal(edited.label.traits?.granulation?.level, 'medium', 'giữ tính chất khác');
assert.equal(edited.label.traits?.exudate?.level, 'high');
const q = applyLabelPatch({ quality: 'fail', qualityReason: 'Mờ' }, { quality: 'pass' }, 'u', 't');
assert.equal(q.label.qualityReason, undefined, 'Đạt thì bỏ lý do không đạt');

// Viền
const hull = Array.from({ length: 40 }, (_, i) => [i / 40, i / 40] as [number, number]);
assert.equal(simplifyOutline(hull).length, 12);
assert.equal(simplifyOutline(hull.slice(0, 5)).length, 5);
assert.equal(defaultOutline().length, 8);
assert.ok(defaultOutline().every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1));
assert.equal(
  outlineAreaFraction([
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]),
  1,
);
assert.equal(
  outlineAreaFraction([
    [0, 0],
    [1, 1],
  ]),
  0,
);

// Gợi ý loại ảnh
const imgs = [
  { id: 'A', captureDate: '2026-10-01' },
  { id: 'B', captureDate: '2026-10-10' },
];
assert.equal(
  suggestImageType({ id: 'A', woundId: 'w', captureDate: '2026-10-01', source: 'doctor' }, imgs),
  'baseline',
);
assert.equal(
  suggestImageType({ id: 'B', woundId: 'w', captureDate: '2026-10-10', source: 'doctor' }, imgs),
  'follow_up',
);
assert.equal(
  suggestImageType({ id: 'C', woundId: 'w', captureDate: '2026-10-11', source: 'patient', sessionId: 's' }, imgs),
  'post_session',
);

// FR17: lịch sử viền giữ hình trước và sau, kể cả khi chỉ dời một điểm (số điểm không đổi).
{
  const before: ImageLabel = {
    outline: [
      [0.1, 0.1],
      [0.5, 0.1],
      [0.5, 0.5],
    ],
    outlineSource: 'ai_edited',
  };
  const moved = applyLabelPatch(
    before,
    {
      outline: [
        [0.1, 0.1],
        [0.55, 0.12],
        [0.5, 0.5],
      ],
      outlineSource: 'ai_edited',
    },
    'u-bs1',
    't9',
  );
  assert.equal(moved.events.length, 1);
  assert.deepEqual(moved.events[0].outlineBefore, before.outline);
  assert.deepEqual(moved.events[0].outlineAfter, [
    [0.1, 0.1],
    [0.55, 0.12],
    [0.5, 0.5],
  ]);
  assert.ok(moved.events[0].detail.includes('chỉnh hình dạng, giữ 3 điểm'), moved.events[0].detail);
  const first = applyLabelPatch(
    undefined,
    {
      outline: [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      outlineSource: 'manual',
    },
    'u',
    't',
  );
  assert.equal(first.events[0].outlineBefore, null, 'trước đó chưa có viền');
  const other = applyLabelPatch(before, { note: 'x' }, 'u', 't');
  assert.equal(other.events[0].outlineAfter, undefined, 'không đổi viền thì không ghi hình');
  assert.deepEqual(
    labelDiff(
      {
        outline: [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
      },
      {
        outline: [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        outlineSource: 'manual',
      },
    ),
    ['Vùng vết: 3 → 4 điểm (khoanh thủ công)'],
  );
}

// FR15, FR16, FR18: một quy tắc điều kiện xuất; quyền tài khoản xét riêng.
{
  const P = { id: 'p-1', researchConsent: true };
  const ok = I({ status: 'labeled', label: { ...full, confirmedAt: 't', confirmedBy: 'u' } });
  assert.deepEqual(exportBlockers(ok, P), []);
  assert.deepEqual(exportBlockers(I({ label: full }), P), ['awaiting_label'], 'đủ nhãn nhưng chưa xác nhận');
  assert.deepEqual(exportBlockers(I({ label: { ...full, quality: 'fail', qualityReason: 'Mờ' } }), P), [
    'quality_fail',
  ]);
  assert.deepEqual(exportBlockers(ok, { id: 'p-1', researchConsent: false }), ['no_consent']);
  assert.deepEqual(exportBlockers({ ...ok, status: 'excluded' } as never, P), ['excluded']);
  assert.deepEqual(
    exportBlockers(I({}), { id: 'p-1', researchConsent: false }),
    ['awaiting_label', 'no_consent'],
    'liệt kê đủ lý do',
  );
  assert.equal(trainingEligible(ok, P), true);
  const data = { images: [ok, I({ id: 'IMG2', label: full })], patients: [P] };
  assert.equal(eligibleImages(data).length, 1);
  const admin = { role: 'admin', locked: false, researchAccess: true };
  assert.equal(canExportResearch(admin), true);
  assert.equal(canExportResearch({ ...admin, researchAccess: false }), false);
  assert.equal(canExportResearch({ role: 'doctor', locked: false, researchAccess: true }), false);
  assert.deepEqual(
    trainingImages(data as never, admin).map((x) => x.id),
    ['IMG1'],
    'tệp xuất = ảnh đủ điều kiện',
  );
  assert.deepEqual(
    trainingImages(data as never, { ...admin, researchAccess: false }),
    [],
    'không có quyền: rỗng, nhưng ảnh vẫn đủ điều kiện',
  );
}

console.log('imageLabel.test: đạt');

const rectangle: [number, number][] = [
  [0.1, 0.1],
  [0.8, 0.1],
  [0.8, 0.8],
  [0.1, 0.8],
];
for (const ratio of [0.75, 1, 16 / 9]) {
  assert.deepEqual(
    traceOutline([rectangle[0], [0.12, 0.1], [0.4, 0.1], ...rectangle.slice(1), rectangle[0]], ratio),
    rectangle,
  );
  assert.equal(
    traceOutline(
      [
        [0, 0],
        [0, 0],
      ],
      ratio,
    ).length,
    1,
  );
  const circle = traceOutline(defaultOutline(240), ratio);
  assert.ok(circle.length >= 8 && circle.length <= 32);
}
