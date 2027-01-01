import assert from 'node:assert/strict';
import {
  arcSpot,
  CELL,
  dialSpot,
  messageBox,
  messagePlace,
  overlaps,
  pointsBox,
  stageLayout,
  type Direction,
} from './stageLayout.ts';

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

// Khung 230×307 của máy 320×568: tem ở trên bên phải chỉ đẩy cung xuống vừa đủ, không xuống chỗ của thông báo.
{
  const stamp = { x: 162, y: 61, width: 40, height: 42 };
  const { box } = arcSpot(230, 307, 'phải', [stamp]);
  assert.ok(!overlaps(box, stamp));
  assert.ok(!overlaps(box, messageBox('bottom', { width: 230, height: 307 }, { width: 206, height: 54 }, 12)));
}

const both = (size: { width: number; height: number }) => ({ bottom: size, top: size });
const pill = { width: 240, height: 40 };
const low = pointsBox(
    [
      [0.5, 0.9],
      [0.6, 0.98],
    ],
    W,
    H,
  ),
  high = pointsBox(
    [
      [0.5, 0.02],
      [0.6, 0.08],
    ],
    W,
    H,
  );
const wound = pointsBox(
  [
    [0.2, 0.3],
    [0.8, 0.95],
  ],
  W,
  H,
);
assert.equal(messagePlace('bottom', inside, both(pill), 12, [], []), 'bottom');
assert.equal(messagePlace('bottom', inside, both(pill), 12, [low], []), 'top');
assert.equal(messagePlace('top', inside, both(pill), 12, [], []), 'bottom');
assert.equal(messagePlace('bottom', inside, both(pill), 12, [], [wound]), 'top');
// Hai mép đều vướng tem: giữ nguyên chỗ, không nhảy.
assert.equal(messagePlace('bottom', inside, both(pill), 12, [low, high], []), 'bottom');
assert.equal(messagePlace('top', inside, both(pill), 12, [low, high], []), 'top');
// Mép trên hẹp nên câu xuống nhiều dòng: xét cỡ của từng mép, không lấy cỡ mép này cho mép kia.
assert.equal(
  messagePlace(
    'top',
    inside,
    { top: { width: 94, height: 149 }, bottom: pill },
    12,
    [{ x: 0, y: inside.height - 120, width: inside.width, height: 40 }],
    [],
  ),
  'bottom',
);
// Che vết đỡ hơn che tem.
assert.equal(messagePlace('bottom', inside, both(pill), 12, [high], [wound]), 'bottom');

// Đĩa góc nhường tem và thông báo, hết chỗ thì ẩn.
{
  const frame = { width: 390, height: 520 };
  const low = messageBox('bottom', frame, { width: 220, height: 40 }, 12);
  assert.equal(dialSpot(frame, 88, 12, 48, low, [], 1)?.at, 1, 'chỗ đang đứng còn trống thì không nhảy');
  const spot = (avoid: Parameters<typeof dialSpot>[5], message = low) => {
    const box = dialSpot(frame, 88, 12, 48, message, avoid)?.box;
    return box ? [box.x, box.y] : null;
  };
  const stamp = { x: 20, y: 20, width: 40, height: 40 };
  assert.deepEqual(spot([]), [12, 12]);
  assert.deepEqual(spot([stamp]), [290, 72]);
  assert.deepEqual(
    spot([stamp, { ...stamp, x: 300, y: 100 }], messageBox('top', frame, { width: 220, height: 40 }, 12)),
    [12, 420],
  );
  assert.equal(spot([{ x: 0, y: 0, ...frame }]), null);
}
