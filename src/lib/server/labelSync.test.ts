// Chạy: node src/lib/server/labelSync.test.ts
import assert from 'node:assert/strict';
import { annotationFor, labelStatus } from './labelSync.ts';
import type { ImageLabel } from '../images/imageLabel.ts';

const label: ImageLabel = {
  imageType: 'baseline',
  outline: [
    [0, 0],
    [1, 0],
    [1, 1],
  ],
  outlineSource: 'manual',
  traits: { exudate: { level: 'low', note: '' } },
  note: '',
  quality: 'pass',
  updatedAt: 'x',
  updatedBy: 'u',
};
// Trường trống và người sửa không phải nội dung nhãn.
assert.equal(
  annotationFor(
    label,
    { ...label, note: undefined, updatedAt: 'y', traits: { exudate: { level: 'low' }, necrosis: {} } },
    3,
  ),
  null,
);
assert.deepEqual(annotationFor(undefined, label, 0), {
  imageType: 'baseline',
  outline: label.outline,
  outlineSource: 'manual',
  traits: { exudate: { level: 'low' } },
  quality: 'pass',
  baseVersion: 0,
  confirmed: false,
});
// Chỉ lần bấm xác nhận mới gửi confirmed. Xác nhận cũ đi kèm nội dung mới không được coi là xác nhận.
const done = { ...label, confirmedAt: 't1', confirmedBy: 'u' };
assert.equal(annotationFor(label, done, 1)!.confirmed, true);
assert.equal(annotationFor(done, done, 1), null);
assert.equal(annotationFor(done, { ...done, note: 'mới' }, 1)!.confirmed, false);
assert.equal(annotationFor(done, label, 1)!.confirmed, false);
assert.throws(() => annotationFor(label, { ...label, note: 'a'.repeat(2001) }, 1), /2000 ký tự/);
assert.throws(
  () =>
    annotationFor(
      label,
      {
        ...label,
        outline: [
          [0, 0],
          [2, 0],
          [1, 1],
        ],
      },
      1,
    ),
  /nằm trong ảnh/,
);

const research = {
  version: 1,
  confirmed: true,
  quality: 'pass' as const,
  confirmedAt: 't',
  confirmedBy: 'u',
  blockers: ['no_consent' as const],
};
assert.equal(labelStatus({ status: 'confirmed' }), null);
const status = labelStatus({ status: 'confirmed', label: done, research })!;
assert.deepEqual(
  [status.labeled, status.confirmed, status.qualityPass, status.eligible, status.blockers[0].label],
  ['confirmed', true, true, false, 'Chưa có đồng ý nghiên cứu'],
);
// Màn hình ghi "đã xác nhận" nhưng máy chủ không có: không tính là đã xác nhận.
assert.equal(
  labelStatus({
    status: 'confirmed',
    label: done,
    research: { ...research, confirmed: false, blockers: ['label_unsynced'] },
  })!.confirmed,
  false,
);
console.log('labelSync.test: đạt');
