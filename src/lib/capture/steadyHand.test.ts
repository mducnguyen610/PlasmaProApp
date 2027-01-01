// node src/lib/capture/steadyHand.test.ts
import assert from 'node:assert/strict';
import { createMotion, createSteadyHand } from './steadyHand.ts';

const shaky = createSteadyHand(0);
for (let t = 0; t <= 600; t += 50) shaky.rotate([0.1, 0, 0], t);
assert.equal(shaky.done(600), false, 'đang rung thì chờ');
shaky.rotate([0.01, 0.01, 0], 650);
assert.equal(shaky.done(700), false, 'vừa yên thì chưa chụp');
shaky.rotate([0.2, 0, 0], 720);
shaky.rotate([0.01, 0, 0], 800);
assert.equal(shaky.done(900), false, 'rung lại thì tính từ đầu');
assert.equal(shaky.done(950), true);

const trembling = createSteadyHand(0);
for (let t = 0; t <= 1200; t += 50) trembling.rotate([0.1, 0, 0], t);
assert.equal(trembling.done(1200), true, 'không chờ mãi');
const focusing = createSteadyHand(0, false);
for (let t = 0; t <= 600; t += 50) focusing.rotate([0.01, 0, 0], t);
assert.equal(focusing.done(600), false, 'chưa lấy nét xong thì chưa chụp');
focusing.rotate([0.2, 0, 0], 1250);
focusing.ready(1300);
assert.equal(focusing.done(1300), false, 'lấy nét xong mà tay đang động thì chờ');
focusing.rotate([0.01, 0, 0], 1350);
assert.equal(focusing.done(1500), true);
const silent = createSteadyHand(0);
assert.equal(silent.done(300), false);
assert.equal(silent.done(400), true, 'máy không có cảm biến');
const motion = createMotion();
assert.equal(motion.fast(0), false, 'chưa có tín hiệu thì không bỏ khung');
for (let t = 0; t <= 500; t += 50) motion.rotate([0.8, 0, 0], t);
assert.equal(motion.fast(520), true);
assert.equal(motion.fast(900), false, 'tín hiệu cũ không dùng');
for (let t = 550; t <= 1800; t += 50) motion.rotate([0.02, 0, 0], t);
assert.equal(motion.fast(1810), false);
assert.equal(motion.calm(1810, 800), true);
assert.equal(motion.calm(1810, 3000), false);
console.log('PASS chờ tay yên rồi mới chụp');

// Tay cầm run nhẹ 3 độ/giây vẫn là yên. Tín hiệu đến dồn sau khi luồng JS bận thì tính theo giờ đo.
{
  const hand = createMotion();
  assert.equal(hand.quiet(0), null, 'chưa có cảm biến');
  for (let t = 0; t <= 600; t += 50) hand.rotate([0.05, 0, 0], 700, t);
  assert.equal(hand.quiet(700), true);
  for (let t = 650; t <= 900; t += 50) hand.rotate([0.5, 0, 0], 950, t);
  assert.equal(hand.quiet(950), false);
  assert.equal(hand.quiet(3000), null, 'mất tín hiệu');
}
