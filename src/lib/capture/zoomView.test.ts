import assert from 'node:assert/strict';

import { clampView, FIT, freeCorner, nextZoom, placeUnder, pointUnder, visiblePart, zoomText } from './zoomView.ts';

const near = (a: readonly number[], b: readonly number[]) =>
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} khác ${b}`));

// Chụm hai ngón: điểm giữa hai ngón đứng yên khi mức phóng đổi.
const at: [number, number] = [0.7, 0.4];
const held = pointUnder(FIT, at);
for (const zoom of [1.5, 2, 3.3, 4]) near(pointUnder(placeUnder(held, at, zoom), at), held);

// Hai ngón cùng trượt thì ảnh đi theo.
near(pointUnder(placeUnder(held, [0.6, 0.45], 3), [0.6, 0.45]), held);

// Không kéo ảnh ra khỏi khung, không vượt mức phóng.
near(placeUnder([0, 0], [0.9, 0.9], 2).center, [0.25, 0.25]);
assert.equal(placeUnder(held, at, 9).zoom, 4);
assert.equal(placeUnder(held, at, 0.2).zoom, 1);
near(placeUnder(held, at, 0.2).center, [0.5, 0.5]);

// Tìm tem: đưa được mép ảnh vào giữa khung và phóng tới 12×.
near(clampView({ zoom: 1, center: [0, 1.4] }, { edge: true }).center, [0, 1]);
assert.equal(clampView({ zoom: 20, center: [0.5, 0.5] }, { max: 12, edge: true }).zoom, 12);

assert.deepEqual([1, 2, 4].map(nextZoom), [2, 4, 1]);
assert.deepEqual([1.4, 2.6, 3.95, 9].map(nextZoom), [2, 4, 1, 1]);
assert.deepEqual([1, 2.04, 2.46, 4].map(zoomText), ['1×', '2×', '2,5×', '4×']);
console.log('zoomView: đạt');

// Lớp nét vẽ chỉ dựng phần đang thấy: đúng bằng khung ở mọi mức phóng, không lớn theo ảnh.
for (const zoom of [1, 2, 4]) {
  const view = placeUnder([0.8, 0.3], [0.5, 0.5], zoom);
  const { left, top, side } = visiblePart(view);
  near([side * zoom], [1]);
  near([left, top], pointUnder(view, [0, 0]));
  near([left + side, top + side], pointUnder(view, [1, 1]));
}

// Nút phóng đổi góc khi che tem.
const tem = (x: number, y: number): [number, number][] => [
  [x, y],
  [x + 0.15, y],
  [x + 0.15, y + 0.11],
  [x, y + 0.11],
];
const khung = { width: 266, height: 354 };
assert.deepEqual(freeCorner(khung), {});
assert.deepEqual(freeCorner(khung, [tem(0.4, 0.4)]), {});
assert.deepEqual(freeCorner(khung, [tem(0.8, 0.85)]), { left: 8 });
assert.deepEqual(freeCorner(khung, [tem(0.8, 0.85), tem(0.05, 0.85)]), { top: 8 });
assert.deepEqual(freeCorner(khung, [tem(0.8, 0.85), tem(0.05, 0.85), tem(0.8, 0.02)]), { left: 8, top: 8 });
assert.deepEqual(freeCorner(khung, [tem(0.8, 0.85), tem(0.05, 0.85), tem(0.8, 0.02), tem(0.05, 0.02)]), {});
