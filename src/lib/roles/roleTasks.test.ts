import assert from 'node:assert/strict';

import { adminTasks } from './adminTasks.ts';
import { patientTasks } from '../patient/patientTasks.ts';

const plan = (o: object) => ({
  id: 'pl',
  patientId: 'A',
  woundId: 'w1',
  version: 1,
  status: 'active',
  confirmed: true,
  ...o,
});
const image = (o: object) => ({ id: 'i', patientId: 'A', woundId: 'w1', ...o });
const data = {
  patients: [
    { id: 'A', code: 'BN001', doctorId: 'bs' },
    { id: 'B', code: 'BN002', doctorId: '' },
    { id: 'C', code: 'BN003', doctorId: '', archivedAt: '2026-01-01' },
  ],
  plans: [
    plan({ id: 'p1' }),
    plan({ id: 'p2', patientAckAt: '2026-12-01' }),
    plan({ id: 'p3', patientId: 'B' }),
    plan({ id: 'p4', status: 'draft' }),
    plan({ id: 'p5', confirmed: false }),
  ],
  images: [
    image({ id: 'i1', retakeRequested: 'Ảnh mờ' }),
    image({ id: 'i2', retakeRequested: 'Ảnh mờ', replacedBy: 'i9' }),
    image({ id: 'i3' }),
    image({ id: 'i4', patientId: 'B', retakeRequested: 'x' }),
  ],
  devices: [
    { id: 'd1', code: 'TB-001', patientId: 'A', fault: { message: 'Lỗi', at: '2026-12-01' } },
    { id: 'd2', code: 'TB-002' },
    { id: 'd3', code: 'TB-003', fault: { message: 'Lỗi', at: '2026-12-05' } },
  ],
  accounts: [{ id: 'a1', pendingApproval: true }, { id: 'a2' }],
  syncErrors: [
    { id: 'e1', at: '2026-12-01', message: '', resolved: false },
    { id: 'e2', at: '2026-12-03', message: '', resolved: false },
    { id: 'e3', at: '2026-12-04', message: '', resolved: true },
  ],
  reports: [
    { id: 'r1', kind: 'device', handled: false, date: '2026-12-01', patientId: 'A' },
    { id: 'r2', kind: 'symptom', handled: false, date: '2026-12-02', patientId: 'A' },
    { id: 'r3', kind: 'device', handled: true, date: '2026-12-03', patientId: 'A' },
  ],
} as never;

const a = patientTasks(data, 'A');
assert.deepEqual(
  a.plans.map((x) => x.id),
  ['p1'],
  'Chỉ phác đồ đang áp dụng, bác sĩ đã xác nhận, bệnh nhân chưa đọc',
);
assert.deepEqual(
  a.retakes.map((x) => x.id),
  ['i1'],
  'Ảnh đã được thay thì không còn là việc chờ',
);
assert.equal(a.fault?.id, 'd1');
assert.equal(a.total, 2, 'Lỗi máy là cảnh báo, không tính vào số việc');
const b = patientTasks(data, 'B');
assert.deepEqual(
  [b.plans.map((x) => x.id), b.retakes.map((x) => x.id), b.fault],
  [['p3'], ['i4'], null],
  'Không lẫn dữ liệu của bệnh nhân khác',
);
assert.equal(patientTasks(data, undefined).total, 0);
assert.equal(patientTasks(data, 'khong-co').total, 0);

const q = adminTasks(data);
assert.deepEqual(
  q.errors.map((x) => x.id),
  ['e2', 'e1'],
  'Lỗi mới trước, bỏ lỗi đã xử lý',
);
assert.deepEqual(
  q.faults.map((x) => x.id),
  ['d3', 'd1'],
);
assert.deepEqual(
  q.reports.map((x) => x.id),
  ['r1'],
  'Quản trị viên không thấy báo cáo triệu chứng',
);
assert.deepEqual(
  q.unassigned.map((x) => x.id),
  ['B'],
  'Hồ sơ lưu trữ không cần phân công',
);
assert.equal(q.total, 4, 'Chỉ đếm việc quản trị viên tự xử lý được');
console.log('roleTasks: đạt');
