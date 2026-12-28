// Chạy: node src/lib/images/woundImages.test.ts
// Ảnh bìa, thứ tự dải ảnh, dòng nguồn và thời gian của tab Ảnh.
import assert from 'node:assert/strict';
import { clinicalTags, tagsShown } from '../assessment/evaluationView.ts';
import { woundDisplayName } from '../wound/woundLocation.ts';
import { coverImage, imageSourceLine, imageWhen, woundImagesNewest } from './woundImages.ts';

const visits = [
  { id: 'V-2', code: 'LK02', startedAt: '2026-12-08T01:30:00.000Z' },
  { id: 'V-3', code: 'LK03', startedAt: '2026-12-08T08:00:00.000Z' },
];
const base = { woundId: 'w-4', status: 'labeled', captureDate: '2026-12-08', uploadDate: '2026-12-08' };
const a = { ...base, id: 'IMG9301', source: 'doctor', visitId: 'V-2' };
const b = { ...base, id: 'IMG9303', source: 'doctor', visitId: 'V-3', status: 'unlabeled' };
const home = {
  ...base,
  id: 'IMG9309',
  source: 'patient',
  captureDate: '2026-12-09',
  uploadDate: '2026-12-09',
  capturedAt: '2026-12-09T01:00:00.000Z',
};
const sentOnly = {
  ...base,
  id: 'IMG9320',
  source: 'patient',
  captureDate: '2026-12-10',
  uploadDate: '2026-12-10',
  send: { lastTryAt: '2026-12-10T02:05:00.000Z' },
};
const gone = {
  ...base,
  id: 'IMG9399',
  source: 'doctor',
  visitId: 'V-3',
  status: 'excluded',
  capturedAt: '2026-12-11T00:00:00.000Z',
};

assert.deepEqual(
  woundImagesNewest([a, b, home], 'w-4', visits).map((i) => i.id),
  ['IMG9309', 'IMG9303', 'IMG9301'],
);
assert.equal(coverImage([a, b, home], 'w-4', visits)?.id, 'IMG9309', 'ảnh bệnh nhân tự chụp mới nhất làm bìa');
assert.equal(coverImage([a, b, home, gone], 'w-4', visits)?.id, 'IMG9309', 'ảnh Không sử dụng không làm bìa');
// Ảnh chỉ biết giờ gửi (mới hơn) không làm bìa khi có ảnh biết giờ chụp.
assert.equal(coverImage([a, b, home, sentOnly], 'w-4', visits)?.id, 'IMG9309');
assert.equal(coverImage([sentOnly], 'w-4', visits)?.id, 'IMG9320');
assert.equal(imageWhen(sentOnly).kind, 'sent');
assert.equal(imageSourceLine(b, visits), 'Ảnh bác sĩ chụp · 08/12/2026 · 15:00');
assert.equal(imageSourceLine(a, visits), 'Ảnh bác sĩ chụp · 08/12/2026 · 08:30');
assert.equal(imageSourceLine(home, visits), 'Bệnh nhân tự chụp · 09/12/2026 · 08:00');
assert.equal(imageSourceLine(sentOnly, visits), 'Bệnh nhân gửi · Gửi lúc 10/12/2026 09:05');
// Ảnh thư viện không rõ ngày chụp: không dùng capture.capturedAt.
assert.equal(
  imageWhen({ ...a, capture: { capturedAt: '2020-01-01T00:00:00Z', sourceDateKnown: false } }, visits).iso,
  visits[0].startedAt,
);
// Nhãn lâm sàng của phiếu: tối đa 2 nhãn + "+N"; bỏ "Không ghi nhận", "Chưa đủ thông tin".
const tags = clinicalTags({
  labels: { exudate: 'medium', infection: ['redness', 'swelling'], progress: 'insufficient' },
} as never);
assert.deepEqual(tags, ['Dịch tiết vừa', 'Đỏ', 'Sưng']);
assert.deepEqual(tagsShown(tags), { shown: ['Dịch tiết vừa', 'Đỏ'], more: 1 });
assert.deepEqual(
  clinicalTags({ labels: { exudate: 'low', infection: ['none_observed'], progress: 'improving' } } as never),
  ['Cải thiện', 'Dịch tiết ít'],
);
// Tên vết: trùng vị trí và bên thì kèm mã vết.
const heel = { region: 'lower_limb', site: 'heel', side: 'left' } as const;
const w2 = { id: 'w-4', patientId: 'p-3', code: 'VT02', location: 'x', locationCode: heel };
const w9 = { id: 'w-9', patientId: 'p-3', code: 'VT09', location: 'x', locationCode: heel };
assert.equal(woundDisplayName(w2, [w2]), 'Gót chân trái');
assert.equal(woundDisplayName(w2, [w2, w9]), 'Gót chân trái · VT02');
assert.equal(woundDisplayName(w2, [w2, { ...w9, patientId: 'p-1' }]), 'Gót chân trái');
console.log('woundImages: đạt');
