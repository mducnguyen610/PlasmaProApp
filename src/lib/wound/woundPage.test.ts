// node src/lib/wound/woundPage.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeLine, firstAndLatest, pairDay, shortChange, visitState } from './woundPage.ts';
import type { Visit } from './visits.ts';

const visit = (date: string, areaCm2: number | null, areaMethod = 'Đo theo tem'): Visit =>
  ({
    key: date,
    date,
    inferred: false,
    imageIds: [],
    evaluations: [],
    sets: [],
    areaCm2,
    areaMethod,
  }) as unknown as Visit;

test('thay đổi diện tích: giảm, tăng, không đổi, dưới 1%', () => {
  const first = visit('2026-11-23', 20);
  assert.deepEqual(changeLine(visit('2026-12-22', 8), first), {
    main: '60%',
    arrow: 'down',
    number: true,
    sub: 'sau 29 ngày',
  });
  assert.equal(changeLine(visit('2026-12-22', 25), first).arrow, 'up');
  assert.equal(changeLine(visit('2026-12-22', 20), first).main, 'Không đổi');
  assert.equal(changeLine(visit('2026-12-22', 19.95), first).main, '< 1%');
  assert.equal(changeLine(visit('2026-11-23', 10), first).sub, 'trong cùng ngày');
});

test('thiếu số đo hoặc khác cách đo: không có phần trăm', () => {
  const first = visit('2026-11-23', 20);
  for (const line of [
    changeLine(visit('2026-12-22', null), first),
    changeLine(visit('2026-12-22', null), undefined),
    changeLine(visit('2026-12-22', 8), undefined),
    changeLine(visit('2026-12-22', 8), visit('2026-11-23', null)),
    changeLine(visit('2026-12-22', 8, 'Nhập từ phần mềm'), first),
  ]) {
    assert.equal(line.number, false);
    assert.equal(line.arrow, null);
    assert.doesNotMatch(line.main + line.sub, /%/);
  }
  assert.match(changeLine(visit('2026-12-22', 8, 'Nhập từ phần mềm'), first).sub, /cách khác/);
});

test('thay đổi ngắn chỉ có khi so được với lần liền trước', () => {
  assert.equal(shortChange(visit('2026-12-22', 8), undefined), null);
  assert.equal(shortChange(visit('2026-12-22', null), visit('2026-12-08', 10)), null);
  assert.deepEqual(shortChange(visit('2026-12-22', 8), visit('2026-12-08', 10)), { text: '20%', arrow: 'down' });
});

test('chưa có ảnh: không có cặp ảnh', () => {
  const pair = firstAndLatest([visit('2026-12-22', 8)], []);
  assert.equal(pair.latest, undefined);
  assert.equal(pair.first, undefined);
});

test('trạng thái lần khám: xác nhận lại đứng trước nháp, nháp đứng trước đã đánh giá', () => {
  assert.equal(visitState({ needsReconfirm: true, draft: true, evaluated: true }), 'reconfirm');
  assert.equal(visitState({ draft: true, evaluated: true }), 'draft');
  assert.equal(visitState({ draft: false, evaluated: true }), 'done');
  assert.equal(visitState({ draft: false, evaluated: false }), 'todo');
});

test('nhãn ngày trên ảnh bỏ năm khi cùng năm', () => {
  assert.equal(pairDay('23/11/2026', '2026-12-22'), '23/11');
  assert.equal(pairDay('23/11/2025', '2026-12-22'), '23/11/2025');
});
