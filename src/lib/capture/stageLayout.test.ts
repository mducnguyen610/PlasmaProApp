import assert from 'node:assert/strict';
import { arcSpot, CELL, overlaps, pointsBox, stageLayout, type Direction } from './stageLayout.ts';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) <= 1, `${a} khác ${b}`);
// Đủ chỗ: khung sát hai mép, đúng 3:4, ô ảnh 66.
const tall = stageLayout({ width: 390, available: 660, ratio: 3 / 4, gap: 8 });
assert.deepEqual(tall, { frame: { width: 390, height: 520 }, cell: CELL.max, spare: 66 });
// Thiếu ít: chỉ thu ô ảnh.
const mid = stageLayout({ width: 390, available: 580, ratio: 3 / 4, gap: 8 });
assert.deepEqual(mid, { frame: { width: 390, height: 520 }, cell: 52, spare: 0 });
// Thiếu nhiều: ô ảnh ở mức tối thiểu, khung thu cả hai chiều.
for (const available of [300, 388, 460]) {
  const { frame, cell, spare } = stageLayout({ width: 360, available, ratio: 3 / 4, gap: 8 });
  assert.equal(cell, CELL.min);
  assert.equal(spare, 0);
  near((frame.width / 3) * 4, frame.height);
  near(frame.height + cell + 8, available);
}
assert.equal(stageLayout({ width: 390, available: 660, ratio: 1, gap: 8 }).frame.height, 390);

const W = 390,
  H = 520;
const inside = { x: 0, y: 0, width: W, height: H };
for (const side of ['trái', 'phải', 'lên', 'xuống'] as Direction[]) {
  const { box, arrow } = arcSpot(W, H, side, []);
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= W && box.y + box.height <= H, side);
  assert.ok(overlaps(box, inside));
  assert.ok(
    { trái: arrow.x < W / 3, phải: arrow.x > (W * 2) / 3, lên: arrow.y < H / 3, xuống: arrow.y > (H * 2) / 3 }[side],
    side,
  );
  // Tem nằm đúng giữa cạnh thì cung trượt đi chỗ khác.
  const stamp = { x: arrow.x - 20, y: arrow.y - 20, width: 40, height: 40 };
  assert.ok(!overlaps(arcSpot(W, H, side, [stamp]).box, stamp), side);
}

// Thông báo, đĩa góc và nút đèn có chỗ cố định. Cung của cả bốn hướng không đè lên chúng, kể cả trên máy 320×568.
for (const [width, height, room] of [
  [390, 520, 64],
  [230, 307, 54],
])
  for (const side of ['trái', 'phải', 'lên', 'xuống'] as Direction[]) {
    const fixed = [
      { x: 0, y: height - room - 24, width, height: room + 24 },
      { x: width - 60, y: 12, width: 48, height: 48 },
      ...(width > 300 ? [{ x: 12, y: 12, width: 104, height: 104 }] : []),
    ];
    const { box } = arcSpot(width, side === 'xuống' ? fixed[0].y : height, side, fixed);
    assert.ok(!fixed.some((b) => overlaps(b, box)), `${width} ${side} ${JSON.stringify(box)}`);
  }
assert.deepEqual(
  pointsBox(
    [
      [0.5, 0.5],
      [0.6, 0.7],
    ],
    100,
    100,
    5,
  ),
  { x: 45, y: 45, width: 20, height: 30 },
);
