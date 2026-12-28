import assert from 'node:assert/strict';
import { createSyncQueue, type PushResult, type QueuedChange } from './syncQueue.ts';

const memory = new Map<string, string>();
const storage = {
  getItem: async (k: string) => memory.get(k) ?? null,
  setItem: async (k: string, v: string) => {
    memory.set(k, v);
  },
};
const change = (changeId: string): QueuedChange => ({ changeId, type: 'session.create', data: {} });

let online = false;
let held = false;
const sent: string[][] = [];
const push = async (changes: QueuedChange[]): Promise<PushResult[]> => {
  if (!online) throw new Error('mất mạng');
  sent.push(changes.map((c) => c.changeId));
  return changes.map((c) => ({
    changeId: c.changeId,
    status: c.changeId === 'bad' ? 'rejected' : 'applied',
    message: 'sai',
    ...(held ? { held } : {}),
  }));
};

const queue = createSyncQueue(storage, 'q', push);
await Promise.all([queue.add(change('a')), queue.add(change('bad'))]);
await assert.rejects(queue.flush(), /mất mạng/);
assert.equal(await queue.pending(), 2);

// Mở lại ứng dụng: hàng đợi còn nguyên, gửi một lần, cùng changeId.
online = true;
const reopened = createSyncQueue(storage, 'q', push);
const [first, second] = await Promise.all([reopened.flush(), reopened.flush()]);
// Bị từ chối mà máy chủ chưa giữ bản gốc: còn trên máy, chỉ báo một lần, tự gửi lại ở lượt sau.
assert.deepEqual(first, { sent: 1, problems: [{ changeId: 'bad', message: 'sai', held: false }], pending: 1 });
assert.deepEqual(second, { sent: 0, problems: [], pending: 1 });
assert.deepEqual(sent, [['a', 'bad'], ['bad']]);

// Bản ghi mới đi trước và không bị bản ghi bị từ chối chặn.
await reopened.add(change('b'));
assert.deepEqual(await reopened.flush(), { sent: 1, problems: [], pending: 1 });
assert.deepEqual(sent.at(-1), ['b', 'bad']);

// Máy chủ báo đã giữ bản gốc thì điện thoại mới xóa.
held = true;
assert.deepEqual(await reopened.flush(), { sent: 0, problems: [], pending: 0 });
await reopened.add(change('bad'));
assert.deepEqual(await reopened.flush(), {
  sent: 0,
  problems: [{ changeId: 'bad', message: 'sai', held: true }],
  pending: 0,
});

// Ứng dụng đóng sau khi ghi ngăn riêng, trước khi bớt hàng đợi: không gửi một bản ghi hai lần trong một lượt.
held = false;
memory.set('q', JSON.stringify([change('bad')]));
memory.set('q.rejected', JSON.stringify([change('bad')]));
assert.equal((await reopened.flush()).pending, 1);
assert.deepEqual(sent.at(-1), ['bad']);

// Xác nhận đọc phiên bản đã thay: bỏ luôn.
memory.clear();
await reopened.add({ ...change('bad'), type: 'plan.ack' });
assert.equal((await reopened.flush()).pending, 0);
console.log('syncQueue.test: đạt');
