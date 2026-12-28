// Chạy: node src/lib/roles/inProgress.test.ts
// Mục "Đang thực hiện" ở Trang chủ bác sĩ.
import assert from 'node:assert/strict';
import { doctorInProgress } from './inProgress.ts';

const data = {
  patients: [
    { id: 'p1', code: 'BN001', doctorId: 'bs1' },
    { id: 'p2', code: 'BN002', doctorId: 'bs2' },
    { id: 'p3', code: 'BN003', doctorId: 'bs1', archivedAt: '2026-12-01T00:00:00.000Z' },
  ],
  wounds: [
    { id: 'w1', patientId: 'p1', code: 'VT01', location: 'Gót chân trái' },
    { id: 'w2', patientId: 'p2', code: 'VT01', location: 'Cẳng chân phải' },
    { id: 'w3', patientId: 'p3', code: 'VT01', location: 'Cổ chân' },
  ],
  images: [{ id: 'IMG1', patientId: 'p1', woundId: 'w1' }],
  evaluationDrafts: [
    {
      id: 'D1',
      woundId: 'w1',
      patientId: 'p1',
      doctorId: 'bs1',
      updatedAt: '2026-12-10T08:20:00.000Z',
      visitId: 'V1',
      criteria: { version: 1, step: 1, entries: {} },
    },
    { id: 'D2', woundId: 'w2', patientId: 'p2', doctorId: 'bs2', updatedAt: '2026-12-10T08:30:00.000Z' },
    { id: 'D3', woundId: 'w3', patientId: 'p3', doctorId: 'bs1', updatedAt: '2026-12-10T08:40:00.000Z' },
    {
      id: 'D4',
      woundId: 'w1',
      patientId: 'p1',
      doctorId: 'bs1',
      updatedAt: '2026-12-10T07:00:00.000Z',
      criteria: { version: 1, step: 6, entries: {} },
    },
  ],
  labelDrafts: [{ imageId: 'IMG1', by: 'bs1', at: '2026-12-10T08:10:00.000Z', step: 'tissue', state: '{}' }],
  visits: [
    { id: 'V1', patientId: 'p1', code: 'LK02', startedAt: '2026-12-10T08:00:00.000Z', startedBy: 'bs1' },
    { id: 'V0', patientId: 'p1', code: 'LK01', startedAt: '2026-12-09T08:00:00.000Z', startedBy: 'bs1' },
  ],
} as never;

const items = doctorInProgress(data, 'bs1', '2026-12-10');
// Chỉ việc của chính bác sĩ, hồ sơ chưa lưu trữ; mới trước.
assert.ok(items.every((i) => i.kind !== 'open_visit'));
assert.deepEqual(
  items.map((i) => i.key),
  ['nhap-D1', 'nhan-IMG1', 'nhap-D4'],
);
assert.equal(items[0].identity, 'Chưa ghi giới, tuổi');
assert.equal(items[0].detail, 'Gót chân trái');
assert.equal(items[0].context, 'Chưa ghi giới, tuổi · Gót chân trái');
assert.equal(items[0].step, 'Bước 2/6');
assert.deepEqual(items[0].href, { pathname: '/evaluate/[woundId]', params: { woundId: 'w1', nhap: 'D1' } });
assert.equal(items[2].step, 'Xem lại');
assert.equal(items[1].step, 'Gán vùng mô');
assert.deepEqual(items[1].href.params, { woundId: 'w1', anh: 'IMG1', tu: 'ho-so' });
// Lượt hôm qua không còn mở.
assert.equal(doctorInProgress(data, 'bs1', '2026-12-11').filter((i) => i.kind === 'open_visit').length, 0);
// Không có dữ liệu: mảng rỗng (Trang chủ ẩn khối).
assert.deepEqual(
  doctorInProgress(
    { ...(data as object), evaluationDrafts: [], labelDrafts: [], visits: [] } as never,
    'bs1',
    '2026-12-10',
  ),
  [],
);
assert.deepEqual(doctorInProgress(data, undefined, '2026-12-10'), []);
const trial = {
  ...(data as object),
  evaluationDrafts: [0, 3].map((step) => ({
    id: 'd' + step,
    woundId: 'w1',
    patientId: 'p1',
    doctorId: 'bs1',
    updatedAt: '2026-12-10',
    criteria: { version: 2, step },
  })),
  captureDrafts: [
    {
      id: 'a',
      patientId: 'p1',
      woundId: 'w1',
      by: 'bs1',
      params: { woundId: 'w1', lanKham: 'moi' },
      shots: [{}],
      updatedAt: '2026-12-11',
    },
  ],
} as never;
const tasks = doctorInProgress(trial, 'bs1', '2026-12-11');
assert.deepEqual(
  tasks.filter((t) => t.kind === 'evaluation_draft').map((t) => t.step),
  ['Bước 1/3', 'Xem lại'],
);
assert.deepEqual(tasks[0].href, { pathname: '/guided-capture', params: { woundId: 'w1', lanKham: 'moi' } });
assert.equal(
  doctorInProgress(trial, 'bs2', '2026-12-11').some((t) => t.kind === 'capture_draft'),
  false,
);
const intake = doctorInProgress(
  {
    ...data,
    captureDrafts: [
      {
        id: 'new',
        by: 'bs1',
        patientId: 'p1',
        params: { bn: 'p1', vung: 'ban_chan', kv: 'lower_limb', vt: 'heel', ben: 'left', mt: 'Sát bờ ngoài' },
        shots: [{}, {}, {}, {}, {}],
        annotation: { criteria: { version: 2, step: 3 } },
        updatedAt: '2026-12-20',
      },
    ],
  } as never,
  'bs1',
  '2026-12-20',
).find((x) => x.kind === 'capture_draft')!;
assert.equal(intake.detail, 'Gót chân trái · Sát bờ ngoài');
assert.equal(intake.step, '5/5 ảnh · Đang kiểm chứng');
console.log('inProgress: đạt');
