import assert from 'node:assert/strict';
import test from 'node:test';

import { awaitShot, canReopen, openTimeout } from './cameraRevival.ts';

const never = new Promise<string>(() => {});

test('tự mở lại đúng một lần, lần sau chờ lâu hơn', () => {
  assert.equal(canReopen(0), true);
  assert.equal(canReopen(1), false);
  assert.ok(openTimeout(1) > openTimeout(0));
  assert.equal(openTimeout(9), openTimeout(1));
});

test('ảnh về kịp thì trả ảnh, lỗi của camera được giữ nguyên', async () => {
  const late: string[] = [];
  const ok = await awaitShot(
    Promise.resolve('a'),
    50,
    () => {},
    (v) => late.push(v),
  );
  assert.deepEqual(ok, { kind: 'done', value: 'a' });
  await assert.rejects(
    awaitShot(
      Promise.reject(new Error('hỏng')),
      50,
      () => {},
      () => {},
    ),
    /hỏng/,
  );
  assert.deepEqual(late, []);
});

test('ảnh không về thì hết hạn', async () => {
  const out = await awaitShot(
    never,
    10,
    () => {},
    () => {},
  );
  assert.equal(out.kind, 'timeout');
});

test('bị ngắt thì thôi chờ ngay và ảnh về muộn được chuyển đi xóa', async () => {
  const late: string[] = [];
  let stop = () => {};
  let deliver = (_: string) => {};
  const task = new Promise<string>((resolve) => (deliver = resolve));
  const out = awaitShot(
    task,
    5000,
    (f) => (stop = f),
    (v) => late.push(v),
  );
  stop();
  assert.equal((await out).kind, 'interrupted');
  deliver('muộn');
  await task;
  await Promise.resolve();
  assert.deepEqual(late, ['muộn']);
});
