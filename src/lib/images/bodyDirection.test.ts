import assert from 'node:assert/strict';
import { bodyView, headByStamp, referenceFor, stampTurn } from './bodyDirection.ts';
import { alignRotation, type HeadMark } from './photoMarks.ts';

/** Ảnh 3000 × 4000 có một tem xoay deg độ. mode đổi được để thử bộ nhiều tem. */
const image = (deg: number, mode = 'standard', count = 1) => {
  const r = (deg * Math.PI) / 180;
  const centers = Array.from({ length: 9 }, (_, i) => {
    const x = ((i % 3) - 1) * 100,
      y = (Math.floor(i / 3) - 1) * 100;
    return [
      (1500 + x * Math.cos(r) - y * Math.sin(r)) / 3000,
      (2000 + x * Math.sin(r) + y * Math.cos(r)) / 4000,
    ] as const;
  });
  return { capture: { width: 3000, height: 4000, framing: { mode, readings: Array(count).fill({ centers }) } } };
};
const head: HeadMark = { deg: 180, reference: 'wrist', source: 'doctor', at: '2027-01-02T00:00:00Z', by: 'D1' };

// Mốc theo vị trí vết: thân theo phía đầu, tay chân theo khớp kế tiếp về phía thân.
const at = (region: string, site: string) => referenceFor({ region, site } as never);
assert.equal(at('trunk', 'sacrococcygeal'), 'head');
assert.equal(at('upper_limb', 'hand_dorsum'), 'wrist');
assert.equal(at('upper_limb', 'forearm'), 'elbow');
assert.equal(at('upper_limb', 'upper_arm'), 'shoulder');
assert.equal(at('lower_limb', 'sole'), 'heel');
assert.equal(at('lower_limb', 'heel'), 'knee');
assert.equal(at('lower_limb', 'thigh'), 'hip');
assert.equal(at('head_neck', 'face'), 'vertex');
assert.equal(referenceFor(undefined), 'head');

// Máy xoay giữa hai ảnh: hướng xoay đúng bằng phần tem xoay.
assert.ok(Math.abs(stampTurn(image(30))! - stampTurn(image(0))! - 30) < 1e-6 || stampTurn(image(30))! < 0);
const moved = headByStamp({ ...image(10), head }, image(40))!;
assert.deepEqual([moved.deg, moved.reference, moved.source], [210, 'wrist', 'stamp']);
assert.equal(headByStamp({ ...image(350), head }, image(20))!.deg, 210);
// Không đọc được tem, hoặc nhiều tem: để trống, không đoán.
assert.equal(headByStamp({ ...image(0), head }, { capture: { width: 3000, height: 4000 } }), undefined);
assert.equal(headByStamp({ ...image(0), head }, image(0, 'large', 2)), undefined);
assert.equal(headByStamp(image(0), image(0)), undefined);

// Ngón tay hướng lên, cổ tay ở dưới: ảnh chụp từ dưới là từ phía cổ tay.
assert.equal(bodyView('Từ dưới', head), 'Từ phía cổ tay');
assert.equal(bodyView('Từ trên', head), 'Từ phía ngược với cổ tay');
assert.equal(bodyView('Từ trái', head), 'Từ bên phải, khi phía cổ tay ở trên');
assert.equal(bodyView('Chính diện', head), undefined);

// Khác mốc thì không xoay khi so sánh. Ảnh cũ không ghi mốc là phía đầu.
const old: HeadMark = { deg: 90, source: 'doctor', at: head.at, by: 'D1' };
assert.equal(alignRotation(head, old), null);
assert.equal(alignRotation(old, { ...old, deg: 0, reference: 'head' }), 90);
console.log('ok bodyDirection');
