import assert from 'node:assert/strict';
import test from 'node:test';

import { afterShot, cameraGate, createCameraGate, SETTLE_MS } from './cameraGate.ts';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('chờ ảnh dở xong rồi mới cho đóng hoặc mở', async () => {
  const gate = createCameraGate();
  assert.equal(await gate.idle(10), true);
  let finish = () => {};
  void gate.track(new Promise<void>((resolve) => (finish = resolve)));
  assert.equal(gate.busy, true);
  setTimeout(finish, 15);
  assert.equal(await gate.idle(1000), true);
  assert.equal(gate.busy, false);
});

test('ảnh treo không chặn camera mãi, ảnh lỗi cũng được coi là xong', async () => {
  const gate = createCameraGate();
  void gate.track(new Promise(() => {}));
  assert.equal(await gate.idle(10), false);
  assert.equal(gate.busy, false);
  gate.track(Promise.reject(new Error('hỏng'))).catch(() => {});
  assert.equal(await gate.idle(100), true);
});

test('mở sau lần đóng gần nhất phải nghỉ đủ', () => {
  let now = 1000;
  const gate = createCameraGate(() => now);
  assert.equal(gate.restLeft(400), 0);
  gate.closed();
  now += 150;
  assert.equal(gate.restLeft(400), 250);
  now += 400;
  assert.equal(gate.restLeft(400), 0);
});

test('đang chờ đóng thì không chụp thêm, mở lại thì chụp tiếp', () => {
  const gate = createCameraGate();
  gate.hold();
  assert.equal(gate.holding, true);
  gate.opened();
  assert.equal(gate.holding, false);
});

test('dòng kiểm tra nêu số lần đóng khi đang chụp', () => {
  let now = 0;
  const gate = createCameraGate(() => now);
  gate.opened();
  gate.framed();
  now = 5000;
  void gate.track(new Promise(() => {}));
  gate.closed();
  assert.equal(
    gate.report(),
    'Mở 1 lần, đóng khi đang chụp 1, khung treo 0, khung bị từ chối 0, hình cuối 5 giây trước',
  );
});

test('rời màn: chờ giao diện vẽ xong, chờ ảnh dở, bấm nhiều lần chỉ đi một lần', async () => {
  let left = 0;
  afterShot(() => left++);
  afterShot(() => left++);
  assert.equal(left, 0);
  assert.equal(cameraGate.holding, true);
  await wait(SETTLE_MS + 40);
  assert.equal(left, 1);
  void cameraGate.track(wait(150));
  afterShot(() => left++);
  await wait(SETTLE_MS + 20);
  assert.equal(left, 1);
  await wait(200);
  assert.equal(left, 2);
});
