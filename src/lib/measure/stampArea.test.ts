import assert from 'node:assert/strict';
import { stampArea, withStampArea } from './stampArea.ts';
import { progressInput } from '../wound/areaProgress.ts';
import { areaReview } from '../plan/course.ts';
import { chartPoints, woundSummary } from '../wound/woundSummary.ts';
import { measurementSource, previousMeasuredImage } from './measurementSource.ts';
import { confirmedArea } from '../wound/visits.ts';

// Bản ghi như captureRecord.applyStamp lưu: areaCm2 trống, số đo nằm ở stampReview.
const img = (id: string, date: string, area: number, extra: object = {}) => ({
  id,
  woundId: 'W1',
  captureDate: date,
  status: 'unlabeled',
  areaCm2: null as number | null,
  source: 'doctor' as const,
  history: [],
  stamp: { invalidatedAt: null },
  stampEstimate: { areaCm2: area },
  stampReview: { accepted: true, areaCm2: area, by: 'BS1', at: `${date}T02:00:00.000Z` },
  ...extra,
});
const two = [img('IMG1', '2026-11-01', 20), img('IMG2', '2026-12-01', 8)];

assert.equal(stampArea(two[0]), 20);
assert.deepEqual(
  two.map((i) => confirmedArea(i as never)),
  [20, 8],
);
assert.equal(withStampArea(two[0]).areaCm2, 20);
assert.equal(two[0].areaCm2, null, 'không sửa bản ghi gốc');
for (const bad of [
  { stampReview: { accepted: false, areaCm2: 20 } },
  { status: 'excluded' },
  { stamp: { invalidatedAt: '2026-11-02' } },
  { stampEstimate: { areaCm2: 19 } },
  { frameFit: 'beyond' },
])
  assert.equal(stampArea({ ...two[0], ...bad }), null, JSON.stringify(bad));

const progress = progressInput(two as never, 'W1', '2026-12-20');
assert.deepEqual(
  progress.points.map((p) => p.areaCm2),
  [20, 8],
);
assert.equal(progress.excluded.unmeasured, 0);
const review = areaReview(two as never, { startDate: '2026-11-01' }, '2026-12-20');
assert.equal(review.state, 'ok');
assert.equal(review.baseline, 20);
assert.equal(review.latest, 8);
assert.deepEqual(
  chartPoints(two).map((i) => i.areaCm2),
  [20, 8],
);
assert.equal(woundSummary(two, [], 'W1').newerUnmeasured.length, 0);
assert.equal(previousMeasuredImage(two, two[1])?.areaCm2, 20);
assert.deepEqual(measurementSource(two[0]), { by: 'BS1', at: '2026-11-01T02:00:00.000Z', method: 'Đo theo tem' });
console.log('stampArea: đạt');
