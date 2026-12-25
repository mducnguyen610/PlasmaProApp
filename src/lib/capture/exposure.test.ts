// node src/lib/capture/exposure.test.ts
import assert from 'node:assert/strict';
import { readExposure, uprightSize } from './exposure.ts';

const android = { ExposureTime: 0.0166, PhotographicSensitivity: 200, ISOSpeedRatings: 200, FNumber: 1.8, ExposureBiasValue: 0, WhiteBalance: 0,
  Orientation: 6, DateTimeOriginal: '2026:12:25 10:00:00', Model: 'SM-A556E', GPSLatitude: 21 };
assert.deepEqual(readExposure(android), { timeS: 0.0166, iso: 200, fNumber: 1.8, biasEv: 0, whiteBalance: 'auto' },
  'Chỉ giữ trường phơi sáng, bỏ thời điểm, mã máy và vị trí');
assert.deepEqual(readExposure({ ExposureTime: 0.01, ISOSpeedRatings: [64], WhiteBalance: 1 }),
  { timeS: 0.01, iso: 64, fNumber: null, biasEv: null, whiteBalance: 'manual' }, 'iPhone trả ISO dạng mảng');
// Máy ghi 0 khi không đọc được giá trị.
assert.equal(readExposure({ ExposureTime: 0, PhotographicSensitivity: 0, WhiteBalance: 0 }), undefined);
assert.equal(readExposure({ ExposureTime: NaN, ISOSpeedRatings: '200' }), undefined);
for (const empty of [undefined, null, {}]) assert.equal(readExposure(empty), undefined);

// Android trả kích thước chưa xoay khi bật EXIF.
for (const o of [5, 6, 7, 8]) assert.deepEqual(uprightSize(4000, 3000, { Orientation: o }, 'android'), { width: 3000, height: 4000, tagged: true });
assert.deepEqual(uprightSize(4000, 3000, { Orientation: 3 }, 'android'), { width: 4000, height: 3000, tagged: true });
for (const exif of [{ Orientation: 1 }, { Orientation: 0 }, {}, undefined])
  assert.deepEqual(uprightSize(3000, 4000, exif, 'android'), { width: 3000, height: 4000, tagged: false });
assert.deepEqual(uprightSize(3000, 4000, { Orientation: 6 }, 'ios'), { width: 3000, height: 4000, tagged: false }, 'iPhone đã trả kích thước sau khi xoay');
console.log('exposure: đạt');
