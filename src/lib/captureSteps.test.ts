// Chạy: node src/lib/captureSteps.test.ts
// 09/12/2026: luồng chụp và đánh dấu từng bước (mỗi màn một nhiệm vụ).
import assert from 'node:assert/strict';
// @ts-ignore TS5097
import { resumeMarkStep, captureSteps, labelEditSteps, withSetReview, photoKindText, photoMeasureText, pointInPolygon, saveTargetLabel, snapToOutline, staleMarks, suggestionFit } from './captureSteps.ts';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

t('CS-01 nằm trọn khung (luồng B): đánh dấu từng màn → Kiểm chứng → Xem lại (phiếu đánh giá mở sau khi lưu ảnh)', () => {
  assert.deepEqual(captureSteps('B', 'within', false), ['capture', 'fit', 'target', 'outline', 'verify', 'tissue', 'review']);
});
t('CS-02 quá lớn: giữ ảnh một phần đi thẳng Kiểm chứng; đánh dấu trên ảnh là tùy chọn (chọn vết, hướng đầu), không đo toàn vết', () => {
  assert.deepEqual(captureSteps('B', 'beyond', true), ['capture', 'fit', 'verify', 'review']);
  assert.deepEqual(captureSteps('B', 'beyond', true, true), ['capture', 'fit', 'target', 'head', 'verify', 'review']);
  assert.ok(!captureSteps('B', 'beyond', true, true).some((s) => s === 'outline' || s === 'tissue'));
});
t('CS-03 vết đã đóng, chỉ ghi nhận ảnh: bỏ đánh dấu, đo, Kiểm chứng; đi thẳng Xem lại', () => {
  assert.deepEqual(captureSteps('B', 'closed', false), ['capture', 'fit', 'review']);
  assert.deepEqual(captureSteps('B', 'skipped', false), ['capture', 'fit', 'review']);
});
t('CS-04 (15/12/2026) luồng A chọn bệnh nhân, vị trí trước khi chụp: cùng chuỗi bước với luồng B, không còn Bệnh nhân, Vết thương sau khi chụp', () => {
  assert.deepEqual(captureSteps('A', 'within', false), captureSteps('B', 'within', false));
  assert.deepEqual(captureSteps('A', 'within', false).slice(-3), ['verify', 'tissue', 'review']);
  assert.deepEqual(captureSteps('A', 'closed', false), ['capture', 'fit', 'review']);
  assert.ok(!captureSteps('A', 'beyond', true, true).some((s) => s === 'patient' || s === 'wound'));
});
t('CS-TEM (15/12/2026) Xác nhận tem trong Kiểm tra ảnh, mở nháp cũ tại đúng bước', () => {
  for (const l of [captureSteps('A', 'within', false), captureSteps('B', null, false), labelEditSteps('within', false)]) {
    assert.equal(l[l.indexOf('fit') + 1], 'target');
    assert.ok(!l.includes('calib'));
    assert.equal(resumeMarkStep(l, 'calib'), 'fit');
  }
  for (const f of ['beyond', 'closed', 'skipped'] as const) { assert.ok(!captureSteps('B', f, true, true).includes('calib')); assert.ok(!labelEditSteps(f, true, true).includes('calib')); }
});
t('CS-BO (16/12/2026) bộ ảnh: Xem lại bộ ảnh ngay sau Chụp ảnh, trước Kiểm tra ảnh đại diện; chỉnh nhãn ảnh đã có không có bước này', () => {
  assert.deepEqual(withSetReview(captureSteps('B', 'within', false)).slice(0, 4), ['capture', 'set', 'fit', 'target']);
  assert.deepEqual(withSetReview(captureSteps('A', 'closed', false)), ['capture', 'set', 'fit', 'review']);
  assert.deepEqual(withSetReview(withSetReview(captureSteps('B', null, false))), withSetReview(captureSteps('B', null, false)));
  assert.ok(!withSetReview(labelEditSteps('within', false)).includes('set'));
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
t('CS-07 đổi điểm chọn sau khi đã xác nhận viền: phải kiểm lại', () => {
  assert.deepEqual(staleMarks({ targetVersion: 1, outlineFor: 1 }), []);
  assert.deepEqual(staleMarks({ targetVersion: 2, outlineFor: 1 }), ['outline']);
});
t('CS-08 nhãn đích lưu và trạng thái ảnh', () => {
  assert.equal(saveTargetLabel('VT01', 'LK02'), 'Lưu vào VT01 · LK02');
  assert.equal(photoKindText('beyond'), 'Vết thương quá lớn');
  assert.equal(photoMeasureText('beyond'), 'Chưa có số đo toàn vết');
  assert.equal(photoKindText('within'), null);
});

t('CS-VM xác nhận diện tích trước vùng mô, chỉ ở nhánh nằm trọn khung; sửa nhãn ảnh đã có bắt đầu ở Kiểm tra ảnh', () => {
  const a = captureSteps('A', 'within', false);
  assert.equal(a[a.indexOf('outline') + 1], 'verify');
  assert.equal(a[a.indexOf('verify') + 1], 'tissue');
  for (const old of ['length', 'width']) {
    assert.equal(resumeMarkStep(a, old), 'tissue');
    assert.equal(resumeMarkStep(labelEditSteps('beyond', true), old), 'fit');
  }
  assert.equal(resumeMarkStep(a, 'verify'), 'verify');
  assert.deepEqual(labelEditSteps('within', false), ['fit', 'target', 'head', 'outline', 'verify', 'tissue', 'review']);
  assert.deepEqual(labelEditSteps('beyond', true), ['fit', 'verify', 'review']);
  assert.deepEqual(labelEditSteps('beyond', true, true), ['fit', 'target', 'head', 'verify', 'review']);
  assert.deepEqual(labelEditSteps('closed', false), ['fit', 'review']);
  for (const f of ['beyond', 'closed', 'skipped'] as const) assert.ok(!captureSteps('B', f, true, true).includes('tissue'));
});

t('Bắt cạnh gần điểm chạm, tính cả cạnh khép kín và tỷ lệ ảnh phóng to', () => {
  const poly: [number, number][] = [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]];
  const size = { w: 400, h: 200 };
  assert.deepEqual(snapToOutline([0.5, 0.25], poly, size), [0.5, 0.2]);
  assert.deepEqual(snapToOutline([0.18, 0.5], poly, size), [0.2, 0.5]);
  assert.deepEqual(snapToOutline([0.5, 0.25], poly, { w: 800, h: 400 }), [0.5, 0.25]);
  assert.deepEqual(snapToOutline([0.5, 0.5], null, size), [0.5, 0.5]);
});

console.log(`captureSteps: ${n}/${n} đạt`);
