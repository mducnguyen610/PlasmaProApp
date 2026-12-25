import assert from 'node:assert/strict';
import { createSyncQueue, type PushResult, type QueuedChange } from './syncQueue.ts';

const memory = new Map<string, string>();
const storage = { getItem: async (k: string) => memory.get(k) ?? null, setItem: async (k: string, v: string) => { memory.set(k, v); } };
const change = (changeId: string): QueuedChange => ({ changeId, type: 'session.create', data: {} });

let online = false;
const sent: string[][] = [];
const push = async (changes: QueuedChange[]): Promise<PushResult[]> => {
  if (!online) throw new Error('mất mạng');
  sent.push(changes.map((c) => c.changeId));
  return changes.map((c) => ({ changeId: c.changeId, status: c.changeId === 'bad' ? 'rejected' : 'applied', message: 'sai' }));
};

const queue = createSyncQueue(storage, 'q', push);
await Promise.all([queue.add(change('a')), queue.add(change('bad'))]);
await assert.rejects(queue.flush(), /mất mạng/);
assert.equal(await queue.pending(), 2);

// Mở lại ứng dụng: hàng đợi còn nguyên, gửi một lần, cùng changeId.
online = true;
const reopened = createSyncQueue(storage, 'q', push);
const [first, second] = await Promise.all([reopened.flush(), reopened.flush()]);
assert.deepEqual(first, { sent: 1, rejected: ['sai'], pending: 0 });
assert.deepEqual(second, { sent: 0, rejected: [], pending: 0 });
assert.deepEqual(sent, [['a', 'bad']]);
console.log('syncQueue.test: đạt');
