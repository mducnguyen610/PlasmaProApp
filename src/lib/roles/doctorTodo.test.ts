// Chạy: node src/lib/roles/doctorTodo.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { doctorAlertRows, doctorTodo } from './doctorTodo.ts';
import type { AppData } from '../types.ts';

const base = (over: object = {}) =>
  ({
    accounts: [],
    devices: [],
    images: [],
    evaluations: [],
    reports: [],
    plans: [],
    sessions: [],
    captureSets: [],
    captureDrafts: [],
    evaluationDrafts: [],
    labelDrafts: [],
    visits: [],
    patients: [
      { id: 'p1', code: 'BN001', doctorId: 'bs1' },
      { id: 'p2', code: 'BN002', doctorId: 'bs2' },
    ],
    wounds: [
      { id: 'w1', patientId: 'p1', code: 'VT01', location: 'Gót chân trái', status: 'active' },
      { id: 'w2', patientId: 'p2', code: 'VT01', location: 'Cẳng chân', status: 'active' },
    ],
    ...over,
  }) as unknown as AppData;
const report = (id: string, patientId = 'p1', handled = false) => ({
  id,
  patientId,
  kind: 'symptom',
  date: '2026-12-20T01:00:00.000Z',
  handled,
  content: '',
});

test('không có việc: không cảnh báo, không dòng nào', () => {
  assert.deepEqual(doctorTodo(base(), 'bs1', '2026-12-22'), { alerts: null, rows: [], waiting: 0, total: 0 });
});

test('một báo cáo mở thẳng báo cáo, nhiều báo cáo mở danh sách, báo cáo đã xử lý không tính', () => {
  const one = doctorTodo(base({ reports: [report('r1'), report('r2', 'p1', true)] }), 'bs1', '2026-12-22');
  assert.deepEqual(one.alerts?.href, { pathname: '/reports/[id]', params: { id: 'r1' } });
  assert.equal(one.total, 1);
  const two = doctorTodo(base({ reports: [report('r1'), report('r2')] }), 'bs1', '2026-12-22');
  assert.equal(two.alerts?.title, '2 báo cáo bất thường');
  assert.deepEqual(two.alerts?.href.params, { group: 'reports' });
});

test('không thấy việc của bác sĩ khác', () => {
  assert.equal(doctorTodo(base({ reports: [report('r1', 'p2')] }), 'bs1', '2026-12-22').total, 0);
});

test('vết cần tái khám chỉ có ở bản đầy đủ và mở đúng vết', () => {
  const d = base({
    wounds: [
      {
        id: 'w1',
        patientId: 'p1',
        code: 'VT01',
        location: 'Gót chân trái',
        status: 'active',
        revisitAt: '2026-12-20T00:00:00.000Z',
      },
    ],
  });
  const row = doctorTodo(d, 'bs1', '2026-12-22').rows.find((r) => r.kind === 'revisit');
  assert.deepEqual(row?.href, { pathname: '/wounds/[id]', params: { id: 'w1' } });
  assert.equal(
    doctorTodo(d, 'bs1', '2026-12-22', false).rows.some((r) => r.kind === 'revisit'),
    false,
  );
});

test('phiếu chưa hoàn tất đứng trước các nhóm khác', () => {
  const d = base({
    evaluationDrafts: [
      {
        id: 'D1',
        woundId: 'w1',
        patientId: 'p1',
        doctorId: 'bs1',
        updatedAt: '2026-12-10T08:20:00.000Z',
        criteria: { version: 1, step: 1, entries: {} },
      },
    ],
  });
  assert.equal(doctorTodo(d, 'bs1', '2026-12-22').rows[0]?.kind, 'unfinished');
});

test('Làm trước: máy báo lỗi, đau nhiều, rồi báo cáo còn lại; tên dòng là vị trí vết hoặc mã máy', () => {
  const d = base({
    patients: [
      {
        id: 'p1',
        code: 'BN001',
        doctorId: 'bs1',
        createdAt: '2026-12-05',
        demographics: [{ age: 68, sex: 'Nam', date: '2026-12-05', by: 'bs1' }],
      },
    ],
    devices: [
      { id: 'm1', code: 'PLA-01', patientId: 'p1', fault: { message: 'Quá nhiệt', at: '2026-12-21T01:00:00.000Z' } },
    ],
    reports: [
      { ...report('nhe'), woundId: 'w1', painLevel: 3 },
      { ...report('nang'), woundId: 'w1', painLevel: 8 },
      { ...report('la'), woundId: 'w2' },
    ],
  });
  const rows = doctorAlertRows(d, 'bs1');
  assert.deepEqual(
    rows.map((r) => [r.key, r.always, r.title, r.sub]),
    [
      ['tb-loi-may-m1', true, 'PLA-01', 'Máy báo lỗi: Quá nhiệt\nNam, 68 tuổi · Gót chân trái'],
      ['tb-bao-cao-nang', true, 'Gót chân trái', 'Đau nhiều 8/10\nNam, 68 tuổi'],
      ['tb-bao-cao-nhe', false, 'Gót chân trái', 'Đau 3/10\nNam, 68 tuổi'],
      ['tb-bao-cao-la', false, 'Chưa rõ vết thương', 'Báo triệu chứng\nNam, 68 tuổi · Gót chân trái'],
    ],
  );
});

test('bản ghi máy chủ giữ lại: nằm trong Làm trước, báo cáo luôn hiện; một bản ghi thì mở thẳng', () => {
  const held = (id: string, type: string) => ({
    id,
    patientId: 'p1',
    type,
    data: {},
    message: '',
    acceptable: false,
    receivedAt: '2026-12-21T01:00:00.000Z',
  });
  const d = base({ heldChanges: [held('h1', 'session.create')] });
  assert.deepEqual(doctorTodo(d, 'bs1', '2026-12-22').alerts, {
    reports: 0,
    faults: 0,
    held: 1,
    title: '1 bản ghi chờ xem',
    href: { pathname: '/held/[id]', params: { id: 'h1' } },
  });
  assert.equal(doctorTodo(d, 'bs2', '2026-12-22').alerts, null, 'chỉ bác sĩ phụ trách');
  const rows = doctorAlertRows(
    base({ heldChanges: [held('h1', 'session.create'), held('h2', 'report.create')] }),
    'bs1',
  );
  assert.deepEqual(
    rows.map((r) => [r.key, r.always, r.title]),
    [
      ['tb-ban-ghi-h2', true, 'Báo cáo của bệnh nhân'],
      ['tb-ban-ghi-h1', false, 'Lần điều trị'],
    ],
  );
});
