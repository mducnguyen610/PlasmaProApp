import assert from 'node:assert/strict';
import { captureTimeAt, recordDay, recordMoment, visitMoment, activityLabel, activityStamp, activityTime, byPeriod, patientActivity, patientCardDate, periodOf, periods, photoTime } from './activityGroups.ts';
import type { AppData, WoundImage } from './types';
import { evaluationList } from './evaluationList.ts';

const today = '2026-01-02';
const days = [today, '2026-01-01', '2025-12-30', '2025-12-29', '2025-12-26', '2025-12-25'];
assert.deepEqual(byPeriod(days, activityTime, today).map(g => [g.label, g.items.length]),
  [['Vừa thực hiện', 1], ['3 ngày qua', 2], ['7 ngày qua', 2], ['Gần đây', 1]]);
assert.equal(periodOf(activityTime('2026-01-01T17:00:00Z'), today), periods[0]);
assert.equal(periodOf(activityTime('2026-01-01T16:59:59Z'), today), periods[1]);
assert.deepEqual(byPeriod([], activityTime, today), []);
assert.equal(photoTime({ captureDate: days[4], uploadDate: today } as WoundImage), activityTime(days[4]));
assert.equal(photoTime({ capture: { sourceDateKnown: false }, uploadDate: today } as WoundImage), activityTime(today));
const d = {
  patients: [{ id: 'p', doctorId: 'd', createdAt: days[5] }],
  wounds: [{ id: 'w', patientId: 'p', startDate: days[5], revisitAt: '2026-02-01' }],
  plans: [], images: [{ patientId: 'p', label: { updatedAt: days[2] } }],
  evaluations: [], visits: [{ id: 'v', patientId: 'p', startedAt: days[5] }],
} as unknown as AppData;
assert.equal(patientActivity(d, 'd').get('p')?.time, activityTime(days[2]));
d.evaluationDrafts = [{ id: 'x', patientId: 'p', doctorId: 'd', woundId: 'w', visitId: 'v', updatedAt: today }] as AppData['evaluationDrafts'];
assert.equal(patientActivity(d, 'd').get('p')?.time, activityTime(today));
const row = evaluationList(d, 'd')[0];
assert.equal(row.activityAt, today);
assert.equal(row.date, days[5]);
const label = (iso: string) => activityLabel(activityStamp(iso), today).text;
assert.deepEqual(days.map(label), ['', '01/01', '30/12', '29/12', '26/12', '25/12/2025']);
assert.equal(label('2026-01-01T17:00:00Z'), '00:00');
assert.equal(label('2026-01-02T07:05:00Z'), '14:05');
assert.equal(label('2026-01-01T16:59:59Z'), '01/01');
assert.equal(patientActivity(d, 'd').get('p')?.hasTime, false);
d.images[0].label!.updatedAt = '2026-01-01T17:00:00Z';
assert.equal(patientActivity(d, 'd').get('p')?.hasTime, true);
assert.equal(patientCardDate(activityStamp(today)), '02/01/2026');
assert.equal(patientCardDate(activityStamp('2025-12-31T18:05:00Z')), '01:05 01/01/2026');
assert.equal(patientCardDate(patientActivity(d, 'd').get('p')), '00:00 02/01/2026');
assert.equal(patientCardDate(undefined), 'Chưa rõ');
assert.equal(patientCardDate(activityStamp('')), 'Chưa rõ');
assert.equal(recordDay(today, today), 'Hôm nay');
assert.equal(recordMoment('2026-01-01T17:00:00Z', today), 'Hôm nay · 00:00');
assert.equal(recordMoment('2025-12-26', today, '2025-12-26T08:00:00Z'), '26/12 · 15:00');
assert.equal(recordMoment('2025-12-25', today), '25/12/2025');
assert.equal(recordMoment(today, today, '2026-01-01T07:05:00Z'), 'Hôm nay');
const shots = ['07:05:09','07:05:43','07:06:00'].map(t => ({ at: today + 'T' + t + 'Z', inferred: false }));
assert.deepEqual(shots.map((_, i) => captureTimeAt(shots, i)), ['14:05:09','14:05:43','14:06']);
assert.equal(visitMoment({date: today, at: today, inferred: false}, today), 'Hôm nay');
assert.equal(visitMoment({date: today, at: today + 'T07:05:00Z', inferred: true}, today), 'Hôm nay');
console.log('activityGroups: đạt');
