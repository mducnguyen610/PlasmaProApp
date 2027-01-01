// node src/lib/capture/steadyHand.test.ts
import assert from 'node:assert/strict';
import { createSteadyHand } from './steadyHand.ts';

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
const silent = createSteadyHand(0);
assert.equal(silent.done(300), false);
assert.equal(silent.done(400), true, 'máy không có cảm biến');
console.log('PASS chờ tay yên rồi mới chụp');
