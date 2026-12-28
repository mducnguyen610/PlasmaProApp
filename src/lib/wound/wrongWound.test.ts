// Chạy: node src/lib/wound/wrongWound.test.ts
// Bệnh nhân báo phác đồ sai vết: chặn nạp, chặn bắt đầu, đưa lên đầu việc của bác sĩ, mở lại sau khi bác sĩ trả lời.
import assert from 'node:assert/strict';
import test from 'node:test';
import { localDay } from '../plan/course.ts';
import { doctorAlertRows, doctorTodo } from '../roles/doctorTodo.ts';
import { reportTarget } from '../patient/patientFlow.ts';
import { patientTasks } from '../patient/patientTasks.ts';
import { todayTasks } from '../patient/patientToday.ts';
import { loadBlocker } from '../plan/planVersion.ts';
import { reportTitle } from '../assessment/reportView.ts';
import type { AppData, SymptomReport, TreatmentPlan } from '../types.ts';
import { awaitsWrongWoundAnswer, WRONG_WOUND_WAITING } from './wrongWound.ts';

const today = localDay();
const plan = (x: Partial<TreatmentPlan> = {}): TreatmentPlan => ({
  id: 'v1',
  patientId: 'p',
  woundId: 'w',
  protocolId: 'pr',
  version: 1,
  status: 'active',
  sessionsPerDay: 1,
  minIntervalMin: null,
  targetEnergyWh: null,
  startDate: today,
  endDate: today,
  reviewSchedule: '',
  notes: '',
  editedBy: 'bs',
  editedAt: `${today}T01:00:00Z`,
  reason: '',
  confirmed: true,
  ...x,
});
const report = (x: Partial<SymptomReport> = {}): SymptomReport => ({
  id: 'r',
  patientId: 'p',
  woundId: 'w',
  planId: 'v1',
  protocolId: 'pr',
  kind: 'wrong_wound',
  date: `${today}T02:00:00Z`,
  content: 'x',
  handled: false,
  ...x,
});
const base = (plans: TreatmentPlan[], reports: SymptomReport[] = []) =>
  ({
    accounts: [],
    evaluations: [],
    images: [],
    sessions: [],
    captureSets: [],
    captureDrafts: [],
    evaluationDrafts: [],
    labelDrafts: [],
    visits: [],
    patients: [{ id: 'p', code: 'BN001', doctorId: 'bs', deviceId: 'd' }],
    wounds: [{ id: 'w', patientId: 'p', code: 'VT01', location: 'Cẳng chân', status: 'active' }],
    devices: [{ id: 'd', code: 'TB-1', patientId: 'p' }],
    plans,
    reports,
  }) as unknown as AppData;
const actor = { role: 'patient', locked: false, patientId: 'p' };
const load = (d: AppData, planId = 'v1') =>
  loadBlocker(d, actor, { patientId: 'p', woundId: 'w', planId, deviceId: 'd' });
const read = { patientAckAt: `${today}T01:30:00Z` };

test('đã đọc rồi mới báo: không nạp được; phiên bản mới của cùng phác đồ vẫn chặn; phác đồ khác thì không', () => {
  assert.equal(load(base([plan(read)])), null);
  assert.equal(load(base([plan(read)], [report()])), WRONG_WOUND_WAITING);
  assert.equal(load(base([plan({ ...read, id: 'v2', version: 2 })], [report()]), 'v2'), WRONG_WOUND_WAITING);
  assert.equal(load(base([plan({ ...read, id: 'moi', protocolId: 'pr2' })], [report()]), 'moi'), null);
  assert.equal(load(base([plan(read)], [report({ handled: true, outcome: 'plan_correct' })])), null);
  // Phác đồ cũ không có mã phác đồ chỉ khớp theo phiên bản, không khớp lẫn nhau.
  assert.equal(
    awaitsWrongWoundAnswer([report({ planId: 'khac', protocolId: undefined })], { id: 'v1', protocolId: undefined }),
    false,
  );
});

test('việc hôm nay và việc chờ của bệnh nhân: nêu đang chờ bác sĩ, không mời đọc phác đồ', () => {
  const input = {
    patientId: 'p',
    deviceId: 'd',
    sessions: [],
    today,
    now: new Date().toISOString(),
    reconciledThrough: null,
    actor,
  };
  const [before] = todayTasks(base([plan()]), input),
    [after] = todayTasks(base([plan()], [report()]), input);
  assert.deepEqual([before.step, before.reason], ['read', null]);
  assert.deepEqual([after.step, after.reason], ['read', WRONG_WOUND_WAITING]);
  assert.deepEqual(
    [patientTasks(base([plan()]), 'p').total, patientTasks(base([plan()], [report()]), 'p').total],
    [1, 0],
  );
});

test('bác sĩ: luôn hiện ở Làm trước với đúng vết, không đếm thêm ở mục chờ bệnh nhân đọc', () => {
  const d = base([plan()], [report()]);
  const [row] = doctorAlertRows(d, 'bs');
  assert.deepEqual([row.always, row.woundId, row.sub.split('\n')[0]], [true, 'w', 'Báo phác đồ sai vết']);
  assert.equal(doctorTodo(d, 'bs', today).waiting, 0);
  assert.equal(doctorTodo(base([plan()]), 'bs', today).waiting, 1);
  assert.equal(reportTitle({ kind: 'wrong_wound' }), 'Bệnh nhân báo phác đồ sai vết');
});

test('gắn vết và phác đồ theo phác đồ bị báo; phác đồ người khác thì không nhận', () => {
  const d = base([plan(), plan({ id: 'la', patientId: 'q' })]);
  assert.deepEqual(reportTarget(d, { patientId: 'p', kind: 'wrong_wound', planId: 'v1' }), {
    woundId: 'w',
    planId: 'v1',
    protocolId: 'pr',
  });
  assert.throws(() => reportTarget(d, { patientId: 'p', kind: 'wrong_wound', planId: 'la' }), /Không tìm thấy phác đồ/);
  assert.throws(() => reportTarget(d, { patientId: 'p', kind: 'wrong_wound' }), /Không tìm thấy phác đồ/);
});
