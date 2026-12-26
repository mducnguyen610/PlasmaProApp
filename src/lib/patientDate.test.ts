import assert from 'node:assert/strict';

import { dayAhead, dayLong, dayPast, dayShort } from './patientDate.ts';

const today = '2026-12-22';
assert.equal(dayLong('2026-12-22', today), 'Hôm nay, thứ ba 22/12');
assert.equal(dayLong('2026-12-23', today), 'Ngày mai, thứ tư 23/12');
assert.equal(dayLong('2026-12-27', today), 'Chủ nhật, 27/12');
assert.equal(dayLong('2027-01-04', today), 'Thứ hai, 4/1/2027');
assert.equal(dayPast('2026-12-06', today), '6/12, 16 ngày trước');
assert.equal(dayPast('2026-12-21', today), '21/12, hôm qua');
assert.equal(dayPast(today, today), 'hôm nay');
assert.equal(dayPast('2025-12-22', today), '22/12/2025, 365 ngày trước');
assert.equal(dayShort('2026-12-06T08:00:00Z', today), '6/12');
assert.equal(dayAhead('2026-12-23', today), 'Ngày mai');
assert.equal(dayAhead('2026-12-25', today), 'Còn 3 ngày');
assert.equal(dayAhead('2027-01-01', today), '1/1/2027, còn 10 ngày');
console.log('patientDate: cách viết ngày cho bệnh nhân hợp lệ');
