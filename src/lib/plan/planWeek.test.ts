import assert from 'node:assert/strict';
import { monthOf, shiftPeriod, weekDays, weekOf } from './planWeek.ts';

// 22/12/2026 là thứ ba.
assert.deepEqual(weekOf('2026-12-22'), [
  '2026-12-21',
  '2026-12-22',
  '2026-12-23',
  '2026-12-24',
  '2026-12-25',
  '2026-12-26',
  '2026-12-27',
]);
assert.equal(weekOf('2026-12-27')[0], '2026-12-21'); // chủ nhật thuộc tuần trước đó
assert.equal(weekOf('2027-01-01')[0], '2026-12-28');

const s = (date: string, status: 'completed' | 'upcoming' | 'no_data' | 'cancelled' | 'due_today') => ({
  date,
  status,
});
const states = weekDays(
  [
    s('2026-12-21', 'completed'),
    s('2026-12-22', 'completed'),
    s('2026-12-22', 'due_today'),
    s('2026-12-23', 'upcoming'),
    s('2026-12-24', 'cancelled'),
    s('2026-12-25', 'no_data'),
  ],
  '2026-12-22',
).map((d) => d.state);
assert.deepEqual(states, ['done', 'planned', 'planned', 'none', 'other', 'none', 'none']);

// Lịch tháng: 01/12/2026 là thứ ba, tháng 2/2027 vừa đúng bốn tuần.
const dec = monthOf('2026-12-22');
assert.deepEqual(dec.slice(0, 3), [null, '2026-12-01', '2026-12-02']);
assert.equal(dec.length, 35);
assert.equal(dec.filter(Boolean).length, 31);
assert.equal(monthOf('2027-02-15').length, 28);
assert.equal(monthOf('2028-02-01').filter(Boolean).at(-1), '2028-02-29');
assert.equal(shiftPeriod('2026-12-22', 1, 'week'), '2026-12-29');
assert.equal(shiftPeriod('2026-12-31', 1, 'month'), '2027-01-01');
assert.equal(shiftPeriod('2026-03-31', -1, 'month'), '2026-02-01');
console.log('planWeek.test: đạt');
