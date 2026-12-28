import assert from 'node:assert/strict';
import { heldRows, heldTitle } from './heldView.ts';
import type { HeldChange } from '../types.ts';

const none = { devices: [], wounds: [], plans: [], patients: [] };
const held = (type: string, data: Record<string, unknown>): HeldChange => ({
  id: 'h',
  patientId: 'p1',
  type,
  data,
  message: '',
  acceptable: false,
  receivedAt: '2026-12-27T03:00:00Z',
});
const rows = (h: HeldChange) => Object.fromEntries(heldRows(h, none).map((r) => [r.label, r.value]));

const session = rows(
  held('session.create', { startedAt: '2026-12-27T02:50:00Z', durationSec: 180, status: 'completed', deviceId: 'la' }),
);
assert.equal(session['Trạng thái'], 'Hoàn thành');
assert.equal(session['Máy'], 'Không rõ mã');
assert.ok(session['Bắt đầu'].includes('09:50'), session['Bắt đầu']);
// Nội dung gốc có thể sai kiểu: hiện được gì thì hiện, không làm hỏng màn.
assert.deepEqual(
  rows(held('report.create', { content: 'Đau', painLevel: 'nhiều', occurredAt: 'hôm qua', woundId: 5 })),
  { 'Nội dung': 'Đau', 'Xảy ra lúc': 'hôm qua' },
);
assert.deepEqual(rows(held('khác', {})), {});
assert.equal(heldTitle({ type: 'khác' }), 'Bản ghi');
console.log('heldView.test: đạt');
