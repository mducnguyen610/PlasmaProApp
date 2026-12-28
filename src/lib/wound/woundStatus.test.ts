// Chạy: node src/lib/wound/woundStatus.test.ts
// Giai đoạn B (CN1 H6, H7, H11; XN-12): trạng thái vết, trạng thái chung, thứ tự cập nhật, điều kiện xóa vết.
import assert from 'node:assert/strict';
import {
  lastExams,
  patientCareStatus,
  revisitDateBlocker,
  revisitFlagged,
  woundCareStatus,
  woundDeleteBlocker,
  woundUpdatedAt,
} from './woundStatus.ts';

const W = (x: object) => ({ id: 'w-1', status: 'active', startDate: '2026-10-01', ...x }) as never;
const plan = (woundId: string, status: string) => ({ woundId, status }) as never;

const none = new Map<string, number>();

assert.equal(woundCareStatus(W({}), [], none), 'not_treated', 'chưa từng có phác đồ');
assert.equal(woundCareStatus(W({}), [plan('w-1', 'draft')], none), 'not_treated', 'bản nháp không tính');
assert.equal(woundCareStatus(W({}), [plan('w-1', 'active')], none), 'treating');
assert.equal(
  woundCareStatus(W({ status: 'awaiting_closure' }), [plan('w-1', 'paused')], none),
  'treating',
  'tạm dừng chờ xác nhận liền vẫn là đang điều trị',
);
assert.equal(woundCareStatus(W({ status: 'follow_up' }), [plan('w-1', 'ended')], none), 'ended', 'đã lành');
assert.equal(woundCareStatus(W({ status: 'closed' }), [], none), 'ended', 'kết thúc theo dõi');
assert.equal(woundCareStatus(W({ revisitAt: '2026-11-20' }), [], none), 'revisit', 'bác sĩ đặt');
assert.equal(
  woundCareStatus(W({ revisitAt: '2026-11-20' }), [plan('w-1', 'active')], none),
  'treating',
  'đang điều trị ưu tiên hơn tái khám',
);
assert.equal(woundCareStatus(W({}), [plan('w-2', 'active')], none), 'not_treated', 'phác đồ của vết khác');
assert.equal(
  woundCareStatus(W({}), [plan('w-1', 'ended')], none),
  'revisit',
  'phác đồ đã kết thúc, chưa lành: tự hiện Cần tái khám (chốt 24/11/2026)',
);
assert.equal(
  woundCareStatus(W({}), [plan('w-1', 'ended'), plan('w-1', 'draft')], none),
  'revisit',
  'bản nháp mới không đổi trạng thái',
);

// Trạng thái chung theo ưu tiên
const ws = [W({ id: 'a', status: 'follow_up' }), W({ id: 'b', revisitAt: 'x' }), W({ id: 'c' })];
assert.equal(patientCareStatus(ws, [], none), 'revisit');
assert.equal(patientCareStatus(ws, [plan('c', 'active')], none), 'treating');
assert.equal(patientCareStatus([W({ id: 'a', status: 'closed' }), W({ id: 'c' })], [], none), 'not_treated');
assert.equal(patientCareStatus([W({ id: 'a', status: 'closed' })], [], none), 'ended');
assert.equal(patientCareStatus([], [], none), 'not_treated');

// Lần khám mới làm hết "Cần tái khám".
{
  const T = (s: string) => new Map([['w-1', Date.parse(s)]]);
  const flagged = W({ revisitAt: '2026-12-10T03:00:00.000Z' });
  assert.equal(woundCareStatus(flagged, [], T('2026-12-10T02:59:00Z')), 'revisit', 'khám trước lúc đặt dấu');
  assert.equal(
    woundCareStatus(flagged, [], T('2026-12-12T02:00:00Z')),
    'not_treated',
    'khám sau lúc đặt dấu, chưa từng có phác đồ',
  );
  assert.equal(revisitFlagged(flagged, T('2026-12-12T02:00:00Z')), false);
  assert.equal(
    revisitFlagged(flagged, new Map([['w-2', Date.parse('2026-12-12T02:00:00Z')]])),
    true,
    'khám vết khác không gỡ dấu của vết này',
  );
  const done = (x: object) => ({ woundId: 'w-1', status: 'ended', endDate: '2026-12-20', ...x }) as never;
  assert.equal(
    woundCareStatus(W({}), [done({})], T('2026-12-20T03:00:00Z')),
    'revisit',
    'không rõ giờ kết thúc: khám cùng ngày chưa tính',
  );
  assert.equal(woundCareStatus(W({}), [done({})], T('2026-12-21T03:00:00Z')), 'examined');
  const expired = done({ status: 'expired' });
  assert.equal(woundCareStatus(W({}), [expired], none), 'revisit', 'phác đồ hết hạn không phải là chưa điều trị');
  assert.equal(woundCareStatus(W({}), [expired], T('2026-12-21T03:00:00Z')), 'examined');
  assert.equal(woundCareStatus(W({}), [expired, plan('w-1', 'active')], none), 'treating');
  const early = done({ statusLog: [{ at: '2026-12-05T03:00:00.000Z', by: 'u', action: 'end', reason: 'x' }] });
  assert.equal(
    woundCareStatus(W({}), [early], T('2026-12-06T03:00:00Z')),
    'examined',
    'kết thúc sớm: tính từ lúc kết thúc thật',
  );
  assert.equal(woundCareStatus(W({}), [early], T('2026-12-04T03:00:00Z')), 'revisit');
  const onServer = done({ endedAt: '2026-12-05T03:00:00.000Z' });
  assert.equal(
    woundCareStatus(W({}), [onServer], T('2026-12-06T03:00:00Z')),
    'examined',
    'hồ sơ máy chủ: giờ kết thúc ở endedAt',
  );
  assert.equal(woundCareStatus(W({}), [onServer], T('2026-12-04T03:00:00Z')), 'revisit');
  const late = done({ endedAt: '2026-12-25T03:00:00.000Z' });
  assert.equal(
    woundCareStatus(W({}), [late], T('2026-12-22T03:00:00Z')),
    'examined',
    'hết hạn, khám lại, rồi mới bấm kết thúc',
  );
  assert.equal(woundCareStatus(W({}), [late], T('2026-12-20T03:00:00Z')), 'revisit');
  assert.equal(
    woundCareStatus(W({}), [done({ endDate: '2027-02-01', supersededBy: 'p2' }), early], T('2026-12-06T03:00:00Z')),
    'examined',
    'phiên bản bị thay không tính',
  );
  assert.equal(
    woundCareStatus(W({ revisitAt: '2026-12-08T03:00:00.000Z' }), [early], T('2026-12-06T03:00:00Z')),
    'revisit',
    'đặt lại dấu sau khi khám',
  );
  assert.equal(
    patientCareStatus([W({}), W({ id: 'w-3', status: 'closed' })], [early], T('2026-12-06T03:00:00Z')),
    'examined',
  );

  const ev = (id: string, x: object = {}) => ({ id, woundId: 'w-1', date: '2026-12-12', ...x });
  const set = (id: string, x: object = {}) => ({
    id,
    woundId: 'w-1',
    status: 'complete',
    createdAt: '2026-12-12T05:00:00.000Z',
    ...x,
  });
  const exams = (evaluations: object[], captureSets: object[] = []) =>
    lastExams({ evaluations, captureSets } as never).get('w-1');
  assert.equal(exams([], [set('s1')]), undefined, 'bộ ảnh thiếu phiếu chưa phải lần khám');
  assert.equal(
    exams(
      [ev('e1', { evaluatedAt: '2026-12-12T09:00:00.000Z' })],
      [set('s1', { assessmentId: 'e1', capturedAt: '2026-12-12T04:00:00.000Z' })],
    ),
    Date.parse('2026-12-12T04:00:00Z'),
    'lấy giờ chụp, không lấy giờ lưu phiếu',
  );
  assert.equal(exams([ev('e1')]), Date.parse('2026-12-12T00:00:00+07:00'), 'phiếu cũ chỉ có ngày');
  assert.equal(
    exams([
      ev('e1', { evaluatedAt: '2026-12-12T09:00:00.000Z' }),
      ev('e0', { evaluatedAt: '2026-12-01T09:00:00.000Z' }),
    ]),
    Date.parse('2026-12-12T09:00:00Z'),
    'lấy lần gần nhất',
  );

  assert.equal(revisitDateBlocker(undefined, '2026-12-26'), null, 'ngày hẹn không bắt buộc');
  assert.equal(revisitDateBlocker('2026-12-26', '2026-12-26'), null);
  assert.ok(revisitDateBlocker('2026-12-25', '2026-12-26'));
}

// Mốc cập nhật gần nhất
const w1 = W({ startDate: '2026-10-01' });
assert.equal(woundUpdatedAt(w1, [], [], []), '2026-10-01');
assert.equal(
  woundUpdatedAt(
    w1,
    [{ woundId: 'w-1', uploadDate: '2026-11-01', captureDate: '2026-10-30' }],
    [{ woundId: 'w-1', editedAt: '2026-11-05T09:00:00Z' }],
    [{ woundId: 'w-2', start: '2026-12-01' }],
  ),
  '2026-11-05T09:00:00Z',
);
assert.equal(
  woundUpdatedAt(W({ updatedAt: '2026-11-22T00:00:00Z' }), [], [], [{ woundId: 'w-1', start: '2026-11-10T08:00:00Z' }]),
  '2026-11-22T00:00:00Z',
);

// Xóa vết: chỉ khi chưa có ảnh, phác đồ, phiên, đánh giá
const empty = { images: [], plans: [], sessions: [], evaluations: [] };
assert.equal(woundDeleteBlocker('w-1', empty), null);
assert.ok(woundDeleteBlocker('w-1', { ...empty, images: [{ woundId: 'w-1' }] })?.includes('1 ảnh'));
assert.ok(woundDeleteBlocker('w-1', { ...empty, plans: [{ woundId: 'w-1' }] })?.includes('phác đồ'));
assert.ok(woundDeleteBlocker('w-1', { ...empty, sessions: [{ woundId: 'w-1' }] })?.includes('phiên'));
assert.ok(woundDeleteBlocker('w-1', { ...empty, evaluations: [{ woundId: 'w-1' }] })?.includes('đánh giá'));
assert.equal(woundDeleteBlocker('w-1', { ...empty, images: [{ woundId: 'w-2' }] }), null, 'dữ liệu vết khác');

console.log('woundStatus.test: đạt');
