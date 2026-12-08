// Chạy: node src/lib/captureSteps.test.ts
// 09/12/2026: luồng chụp và đánh dấu từng bước (mỗi màn một nhiệm vụ).
import assert from 'node:assert/strict';
// @ts-ignore TS5097
import { captureSteps, photoKindText, photoMeasureText, pointInPolygon, saveTargetLabel, staleMarks, suggestionFit } from './captureSteps.ts';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

t('CS-01 nằm trọn khung: đủ 8 màn theo thứ tự', () => {
  assert.deepEqual(captureSteps('B', 'within', false), ['capture', 'fit', 'target', 'head', 'outline', 'length', 'width', 'review']);
});
t('CS-02 vượt khung: chưa quyết định thì dừng ở Phân loại; giữ ảnh một phần thì bỏ các bước đo toàn vết', () => {
  assert.deepEqual(captureSteps('B', 'beyond', false), ['capture', 'fit', 'review']);
  assert.deepEqual(captureSteps('B', 'beyond', true), ['capture', 'fit', 'target', 'head', 'review']);
});
t('CS-03 vết đã đóng, chỉ ghi nhận ảnh: đi thẳng tới Xem lại', () => {
  assert.deepEqual(captureSteps('B', 'closed', false), ['capture', 'fit', 'review']);
  assert.deepEqual(captureSteps('B', 'skipped', false), ['capture', 'fit', 'review']);
});
t('CS-04 luồng A giữ Đánh giá, Bệnh nhân, Vết thương trước Xem lại', () => {
  assert.deepEqual(captureSteps('A', 'within', false).slice(-4), ['assess', 'patient', 'wound', 'review']);
  assert.deepEqual(captureSteps('A', 'closed', false), ['capture', 'fit', 'assess', 'patient', 'wound', 'review']);
});
t('CS-05 điểm trong đa giác', () => {
  const sq: [number, number][] = [[0.1, 0.1], [0.4, 0.1], [0.4, 0.4], [0.1, 0.4]];
  assert.equal(pointInPolygon([0.2, 0.2], sq), true);
  assert.equal(pointInPolygon([0.7, 0.2], sq), false);
  assert.equal(pointInPolygon([0.2, 0.2], [[0, 0], [1, 1]]), false);
});
t('CS-06 hai vết gần nhau: điểm chọn ngoài viền gợi ý thì viền đó là vùng khác', () => {
  const left: [number, number][] = [[0.1, 0.3], [0.35, 0.3], [0.35, 0.6], [0.1, 0.6]];
  assert.equal(suggestionFit(left, [0.2, 0.4]), 'contains_target');
  assert.equal(suggestionFit(left, [0.7, 0.4]), 'other_region');
  assert.equal(suggestionFit(null, [0.7, 0.4]), 'none');
});
t('CS-07 đổi điểm chọn sau khi đã xác nhận viền, đường đo: phải kiểm lại', () => {
  assert.deepEqual(staleMarks({ targetVersion: 1, outlineFor: 1, lengthFor: 1, widthFor: null }), []);
  assert.deepEqual(staleMarks({ targetVersion: 2, outlineFor: 1, lengthFor: 1, widthFor: 2 }), ['outline', 'length']);
});
t('CS-08 nhãn đích lưu và trạng thái ảnh', () => {
  assert.equal(saveTargetLabel('VT01', 'LK02'), 'Lưu vào VT01 · LK02');
  assert.equal(photoKindText('beyond'), 'Ảnh một phần');
  assert.equal(photoMeasureText('beyond'), 'Chưa có số đo toàn vết');
  assert.equal(photoKindText('within'), null);
});

console.log(`captureSteps: ${n}/${n} đạt`);
