import assert from 'node:assert/strict';

import { computeReminders } from './reminderRules.ts';
import { parseEveryDays, reviewDaysInput, reviewScheduleText } from './reviewCycle.ts';
import type { AppData, TreatmentPlan, Wound } from '../types';

const TODAY = '2026-12-26';
const wound = (id: string, location: string, extra: Partial<Wound> = {}) =>
  ({ id, patientId: 'P', code: id, location, status: 'active', startDate: '2026-12-01', ...extra }) as Wound;
const plan = (id: string, woundId: string, extra: Partial<TreatmentPlan> = {}) =>
  ({
    id,
    patientId: 'P',
    woundId,
    protocolId: `pr-${woundId}`,
    version: 1,
    status: 'active',
    confirmed: true,
    reviewSchedule: '',
    startDate: '2026-12-20',
    endDate: '2027-01-10',
    ...extra,
  }) as TreatmentPlan;
const image = (woundId: string, captureDate: string) => ({
  id: `im-${woundId}-${captureDate}`,
  woundId,
  patientId: 'P',
  captureDate,
});
const data = (d: { wounds: Wound[]; plans: TreatmentPlan[]; images?: unknown[]; evaluations?: unknown[] }) =>
  ({ images: [], evaluations: [], ...d }) as unknown as AppData;
const pick = (d: AppData, kind: string) =>
  computeReminders(d, 'P', TODAY)
    .filter((r) => r.kind === kind)
    .map((r) => [r.woundId, r.date]);

// Hai vết, hai chu kỳ: mỗi vết theo phác đồ của chính nó, dù phiên bản của vết kia cao hơn.
{
  const d = data({
    wounds: [wound('A', 'Cẳng chân'), wound('B', 'Bàn tay')],
    plans: [
      plan('A3', 'A', { version: 3, reviewSchedule: 'Tái đánh giá mỗi 7 ngày', endDate: '2027-01-05' }),
      plan('B1', 'B', { reviewSchedule: 'Tái đánh giá mỗi 14 ngày', endDate: '2027-01-20' }),
    ],
    images: [image('A', '2026-12-25'), image('B', '2026-12-25')],
  });
  assert.deepEqual(pick(d, 'photo'), [
    ['A', '2027-01-01'],
    ['B', '2027-01-08'],
  ]);
  assert.deepEqual(
    pick(d, 'plan'),
    [
      ['A', '2027-01-05'],
      ['B', '2027-01-20'],
    ],
    'nhắc ngày xem lại của cả hai phác đồ',
  );
  const titles = computeReminders(d, 'P', TODAY)
    .filter((r) => r.kind === 'plan')
    .map((r) => r.homeTitle);
  assert.ok(titles.every(Boolean) && titles[0] !== titles[1], 'nhiều phác đồ thì tiêu đề nêu vết');
}

// Vết không có phác đồ hoặc phác đồ không đặt chu kỳ thì không mượn chu kỳ của vết khác.
{
  const d = data({
    wounds: [wound('A', 'Cẳng chân'), wound('B', 'Bàn tay'), wound('C', 'Gót chân')],
    plans: [plan('A1', 'A', { reviewSchedule: 'Tái đánh giá mỗi 7 ngày' }), plan('B1', 'B', { version: 5 })],
  });
  assert.deepEqual(
    pick(d, 'photo').map(([w]) => w),
    ['A'],
  );
}

// Một phác đồ: giữ câu cũ. Chưa xác nhận, tạm dừng, hết hạn, hồ sơ khác: không nhắc. Quá hẹn thì nhắc hôm nay.
{
  const one = data({
    wounds: [wound('A', 'Cẳng chân')],
    plans: [plan('A1', 'A', { reviewSchedule: 'Tái đánh giá mỗi 7 ngày' })],
  });
  assert.deepEqual(pick(one, 'photo'), [['A', TODAY]]);
  assert.equal(computeReminders(one, 'P', TODAY).find((r) => r.kind === 'plan')!.homeTitle, undefined);
  for (const extra of [{ confirmed: false }, { status: 'paused' }, { patientId: 'Q' }] as Partial<TreatmentPlan>[]) {
    assert.deepEqual(
      computeReminders(
        data({
          wounds: [wound('A', 'Cẳng chân')],
          plans: [plan('A1', 'A', { reviewSchedule: 'Tái đánh giá mỗi 7 ngày', ...extra })],
        }),
        'P',
        TODAY,
      ),
      [],
    );
  }
  assert.deepEqual(
    pick(data({ wounds: [wound('A', 'Cẳng chân')], plans: [plan('A1', 'A', { endDate: '2026-12-25' })] }), 'plan'),
    [],
  );
}

// Ô nhập chu kỳ: câu lưu phải đọc lại được, không tự xóa lời bác sĩ ghi tự do.
assert.equal(parseEveryDays(reviewScheduleText('', '10')), 10);
assert.equal(reviewScheduleText('Tái đánh giá mỗi 7 ngày', '7'), 'Tái đánh giá mỗi 7 ngày');
assert.equal(
  reviewScheduleText('Khám lại mỗi 7 ngày, chụp ảnh', '7'),
  'Khám lại mỗi 7 ngày, chụp ảnh',
  'không đổi số ngày thì giữ câu cũ',
);
assert.equal(reviewScheduleText('Tái đánh giá mỗi 7 ngày', ''), '', 'xóa số ngày thì bỏ nhắc');
assert.equal(reviewScheduleText('Khi bệnh nhân đau', ''), 'Khi bệnh nhân đau');
assert.equal(reviewScheduleText('Khi bệnh nhân đau', '5'), 'Tái đánh giá mỗi 5 ngày');
assert.equal(reviewDaysInput(' '), null);
for (const bad of ['0', '-1', '2.5', 'a']) assert.ok(Number.isNaN(reviewDaysInput(bad)), bad);

console.log('reminderRules: đạt');
