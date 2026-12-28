// node src/lib/patient/patientMatch.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanCue, CUE_MAX, recordLabel, similarRecords } from './patientMatch.ts';

const today = '2026-12-27';
const P = (id: string, age: number | undefined, sex: string, more = {}) => ({
  id,
  code: id,
  doctorId: 'bs1',
  researchConsent: false,
  createdAt: today,
  demographics: age === undefined ? undefined : [{ age, sex, date: today, by: 'bs1' }],
  ...more,
});
const heel = { region: 'lower_limb', site: 'heel', side: 'left' };
const W = (id: string, patientId: string, more = {}) => ({
  id,
  patientId,
  code: 'VT01',
  location: 'Gót chân trái',
  locationCode: heel,
  startDate: today,
  status: 'active',
  ...more,
});
const ids = (patients: object[], wounds: object[], woundId?: string) =>
  similarRecords({ patients, wounds } as never, patients[0] as never, today, woundId).map((x) => x.patient.id);

test('hồ sơ tương tự: cùng vị trí và bên, không khác giới, tuổi gần nhau', () => {
  const me = P('a', 68, 'Nam');
  assert.deepEqual(ids([me, P('b', 60, 'Nam')], [W('1', 'a'), W('2', 'b')]), ['b']);
  assert.deepEqual(ids([me, P('b', 57, 'Nam')], [W('1', 'a'), W('2', 'b')]), [], 'chênh 11 tuổi');
  assert.deepEqual(ids([me, P('b', 68, 'Nữ')], [W('1', 'a'), W('2', 'b')]), []);
  assert.deepEqual(
    ids(
      [me, P('b', 68, 'Nam')],
      [W('1', 'a'), W('2', 'b', { locationCode: { ...heel, side: 'right' }, location: 'Gót chân phải' })],
    ),
    [],
  );
});

test('thiếu giới hoặc tuổi thì vẫn nhắc', () => {
  assert.deepEqual(ids([P('a', 68, 'Nam'), P('b', undefined, '')], [W('1', 'a'), W('2', 'b')]), ['b']);
  assert.deepEqual(ids([P('a', 68, 'Nam'), P('b', 66, 'Chưa rõ')], [W('1', 'a'), W('2', 'b')]), ['b']);
});

test('bỏ qua hồ sơ lưu trữ, bác sĩ khác, vết đã kết thúc và chính hồ sơ đó', () => {
  const all = [
    P('a', 68, 'Nam'),
    P('luu', 68, 'Nam', { archivedAt: today }),
    P('khac', 68, 'Nam', { doctorId: 'bs2' }),
    P('dong', 68, 'Nam'),
  ];
  assert.deepEqual(
    ids(all, [W('1', 'a'), W('1b', 'a'), W('2', 'luu'), W('3', 'khac'), W('4', 'dong', { status: 'closed' })]),
    [],
  );
});

test('chỉ so vết được chọn; hồ sơ có hai vết trùng chỉ tính một lần', () => {
  const toe = { location: 'Mu bàn tay trái', locationCode: undefined };
  const all = [P('a', 68, 'Nam'), P('b', 68, 'Nam')];
  const wounds = [
    W('1', 'a'),
    W('2', 'a', toe),
    W('3', 'b', { location: ' mu bàn  tay trái', locationCode: undefined }),
    W('4', 'b', toe),
  ];
  assert.deepEqual(ids(all, wounds), ['b']);
  assert.deepEqual(ids(all, wounds, '1'), []);
});

test('một dòng cho danh sách máy', () => {
  const d = { patients: [], wounds: [W('1', 'a'), W('2', 'a')] } as never;
  assert.match(recordLabel(d, P('a', 68, 'Nam') as never), /^Nam, 68 tuổi · Gót chân trái và 1 vết khác$/);
});

test('ghi chú nhận diện: gộp khoảng trắng, chặn quá dài và số điện thoại', () => {
  assert.equal(cleanCue('  đi nạng,  khám sáng thứ hai '), 'đi nạng, khám sáng thứ hai');
  assert.throws(() => cleanCue('a'.repeat(CUE_MAX + 1)));
  assert.throws(() => cleanCue('gọi 0912 345 678'));
});
