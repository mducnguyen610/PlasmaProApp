import assert from 'node:assert/strict';
import type { Point } from '../images/photoMarks';
import { continues, drawingTouch, isDrawn } from './strokeTouch.ts';

const size = { w: 300, h: 400 };
const line: Point[] = [
  [0.5, 0.2],
  [0.6, 0.3],
];
assert.equal(isDrawn([], size), false);
assert.equal(isDrawn([line[0], [0.51, 0.2]], size), false, 'ngón xê dịch 3 px vẫn là chạm');
assert.equal(isDrawn(line, size), true);

const finger = { identifier: 1, locationX: 10, locationY: 20 },
  palm = { identifier: 2, locationX: 250, locationY: 380 };
assert.equal(drawingTouch({ ...palm, touches: [finger, palm] }, 1), finger, 'lòng bàn tay di chuyển không kéo nét');
assert.equal(drawingTouch({ ...palm, touches: [palm] }, 1), null, 'ngón vẽ đã nhấc');
assert.equal(drawingTouch({ ...palm, touches: [] }, 1), null, 'lòng bàn tay nhấc sau cùng');
assert.equal(drawingTouch({ ...finger, touches: [] }, '1')?.locationX, 10, 'ngón vẽ nhấc');

assert.equal(continues(line, [0.62, 0.32], size), true, 'đặt tay gần điểm cuối');
assert.equal(continues(line, [0.2, 0.8], size), false, 'đặt tay chỗ khác');
assert.equal(continues([line[0]], line[0], size), false, 'chưa có nét');
