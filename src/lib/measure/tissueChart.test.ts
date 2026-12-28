// node src/lib/measure/tissueChart.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pctLabel, slicesOfComposition, slicesOfSaved } from './tissueChart.ts';

const comp = (pct: object, coverage: number, more = {}) => ({
  pct: { granulation: null, epithelial: null, slough: null, necrotic: null, tissue_unknown: null, ...pct },
  coverage,
  overlap: 0,
  outside: 0,
  ...more,
});
const saved = (id: string, value: number | null, status = 'assessed') => ({ criterionId: id, value, status }) as never;
const read = (s: ReturnType<typeof slicesOfComposition>) => s?.map((x) => [x.code, x.pct]);

test('phần chưa khoanh là lát riêng, không quy thành 100%', () => {
  assert.deepEqual(read(slicesOfComposition(comp({ granulation: 60, slough: 20 }, 80))), [
    ['granulation', 60],
    ['slough', 20],
    ['rest', 20],
  ]);
  assert.deepEqual(read(slicesOfComposition(comp({ granulation: 100 }, 100))), [['granulation', 100]]);
});
test('chưa khoanh, chồng nhau hoặc ngoài bờ: không vẽ', () => {
  for (const c of [
    null,
    undefined,
    comp({}, 0),
    comp({ granulation: 60, slough: 60 }, 80, { overlap: 40 }),
    comp({ granulation: 60 }, 60, { outside: 5 }),
  ])
    assert.equal(slicesOfComposition(c), null);
});
test('phiếu đã lưu: đọc số trong phiếu, phần đã khoanh còn lại là mô không xác định', () => {
  const rows = [saved('bed-gran-pct', 50), saved('bed-necrotic-pct', 10), saved('bed-slough-pct', null, 'empty')];
  const got = read(slicesOfSaved(rows, 75))!;
  assert.deepEqual(
    got.find((x) => x[0] === 'tissue_unknown'),
    ['tissue_unknown', 15],
  );
  assert.deepEqual(got.at(-1), ['rest', 25]);
  assert.deepEqual(read(slicesOfSaved(rows, null))!.at(-1), ['rest', 40]);
  assert.equal(slicesOfSaved([], 0), null);
  assert.equal(slicesOfSaved([saved('bed-gran-pct', 80), saved('bed-slough-pct', 60)], 100), null);
});
test('nhãn số', () => {
  assert.equal(pctLabel(0.4), '< 1%');
  assert.equal(pctLabel(62.6), '63%');
});
