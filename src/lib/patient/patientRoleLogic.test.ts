// Chạy: node src/lib/patient/patientRoleLogic.test.ts
// Kiểm thử logic vai trò bệnh nhân (mục III của yêu cầu): T01 đến T12 trên một bộ dữ liệu chung.
// Bộ dữ liệu: bệnh nhân P (bác sĩ phụ trách bs-1) có vết A (VT-01) và B (VT-02), mỗi vết một phác đồ, cùng ngày có phiên;
// bệnh nhân Q (bác sĩ bs-2); quản trị ad-1; máy D1, D2. Kịch bản đổi máy: P giữ D1, trả D1, nhận D2; D1 giao cho Q.
/* eslint-disable import/first */
// Đặt múi giờ tiến trình khác giờ Việt Nam để chắc ngày tính theo UTC+7 chứ không theo máy chạy kiểm thử (T12).
process.env.TZ = 'America/Los_Angeles';

import assert from 'node:assert/strict';
import { reportsVisibleTo } from '../access.ts';
import { courseProgress, localDay, sessionsForWound } from '../plan/course.ts';
import { patientHomeCourses } from './patientHome.ts';
import {
  dedupeSessions,
  deviceHolderAt,
  reconciledThrough,
  recordSession,
  resolveSessionLink,
  sessionOwner,
  sessionResultLabel,
  sessionsOfPatient,
  syncText,
  unlinkedSessions,
} from './patientSessions.ts';
import { NO_DOCTOR_EVALUATION, patientCanSeeImage, patientImagesOf, publishedEvaluations } from './patientView.ts';
import { canLoadPlan, inEffectVersion, loadBlocker, needsPatientAck } from '../plan/planVersion.ts';
import { reportTarget, startBlocker } from './patientFlow.ts';
import { todayTasks } from './patientToday.ts';
import { retakeBlocker, trainingImages } from '../images/imageLabel.ts';
import { settlePlans } from '../plan/planLifecycle.ts';
import { protocolSlots, scheduleItemKey, scheduleItems } from '../plan/sessionSchedule.ts';
import type { DeviceLinkLog, DeviceSession, TreatmentPlan } from '../types.ts';

const TODAY = '2026-11-27';
const at = (d: string, hm: string) => new Date(`${d}T${hm}:00+07:00`).toISOString();

const plan = (x: Partial<TreatmentPlan>): TreatmentPlan =>
  ({
    id: 'x',
    patientId: 'P',
    woundId: 'A',
    protocolId: 'prA',
    version: 1,
    status: 'active',
    confirmed: true,
    patientAckAt: at('2026-11-20', '08:00'),
    startDate: '2026-11-20',
    endDate: '2026-12-10',
    sessionsPerDay: 1,
    minIntervalMin: null,
    targetEnergyWh: null,
    reviewSchedule: '',
    notes: '',
    editedBy: 'bs-1',
    editedAt: at('2026-11-19', '09:00'),
    reason: '',
    durationSec: 60,
    doseLevel: 2,
    ...x,
  }) as TreatmentPlan;
const A1 = plan({ id: 'A1', woundId: 'A', protocolId: 'prA' });
const B1 = plan({ id: 'B1', woundId: 'B', protocolId: 'prB' });
const wounds = [
  { id: 'A', code: 'VT-01', patientId: 'P', location: 'Gót trái', status: 'active' },
  { id: 'B', code: 'VT-02', patientId: 'P', location: 'Cẳng chân phải', status: 'active' },
];
const patients = [
  { id: 'P', doctorId: 'bs-1', deviceId: 'D1' },
  { id: 'Q', doctorId: 'bs-2', deviceId: undefined as string | undefined },
];
const devices = [
  { id: 'D1', patientId: 'P' as string | undefined, assignedAt: at('2026-11-20', '07:00') },
  { id: 'D2', patientId: undefined as string | undefined },
];
const meP = { role: 'patient', locked: false, patientId: 'P' };
const S = (x: Partial<DeviceSession>): DeviceSession =>
  ({
    sessionId: 's',
    deviceId: 'D1',
    start: at(TODAY, '09:00'),
    durationMin: 1,
    energyWh: null,
    status: 'completed',
    source: 'device',
    ...x,
  }) as DeviceSession;
const link = (x: Partial<DeviceLinkLog>): DeviceLinkLog =>
  ({
    id: 'l',
    deviceId: 'D1',
    patientId: 'P',
    planId: 'B1',
    planVersion: 1,
    at: at(TODAY, '08:55'),
    by: 'u-P',
    transport: 'simulated',
    result: 'acked',
    attempts: 1,
    protocolVersion: 1,
    capsSource: 'table',
    ...x,
  }) as DeviceLinkLog;

// T01. Lịch theo vết: cùng ngày A và B là hai phiên riêng; thứ tự ổn định theo mã vết, không phụ thuộc thứ tự dữ liệu, không có ưu tiên.
{
  const input = {
    wounds,
    patientId: 'P',
    sessions: [],
    changes: [],
    today: TODAY,
    from: TODAY,
    to: TODAY,
    confirmedOnly: true,
  };
  const a = scheduleItems({ ...input, plans: [A1, B1] });
  const b = scheduleItems({ ...input, plans: [B1, A1], wounds: [...wounds].reverse() });
  assert.deepEqual(
    a.map((i) => i.woundCode),
    ['VT-01', 'VT-02'],
    'T01: hai buổi hôm nay, một cho mỗi vết',
  );
  assert.deepEqual(
    a.map((i) => i.key),
    b.map((i) => i.key),
    'T01: thứ tự không phụ thuộc thứ tự mảng',
  );
  assert.ok(
    a.every((i) => i.status === 'due_today'),
    'T01: cả hai đến hạn hôm nay',
  );
  // Trang chủ không tự chọn vết: nhiều vết đang điều trị thì treating trống, liệt kê tất cả.
  const home = patientHomeCourses([
    { w: wounds[1], plan: B1 },
    { w: wounds[0], plan: A1 },
  ]);
  assert.equal(home.treating, undefined, 'T01: không chọn vết đầu tiên');
  assert.deepEqual(
    home.treatingAll.map((c) => c.w.id),
    ['A', 'B'],
  );
}

// T02. Định danh buổi theo lịch là (mã phác đồ, ngày) của bác sĩ; không có mã phiên giả. Chọn B trả đúng phiên bản B1.
{
  const items = scheduleItems({
    plans: [A1, B1],
    wounds,
    patientId: 'P',
    sessions: [],
    changes: [],
    today: TODAY,
    from: TODAY,
    to: TODAY,
    confirmedOnly: true,
  });
  const b = items.find((i) => i.woundId === 'B')!;
  assert.equal(b.key, scheduleItemKey('prB', TODAY), 'T02: khóa phiên = (phác đồ, ngày)');
  assert.equal(b.versionId, 'B1', 'T02: phiên của B dùng phiên bản B1');
  assert.equal(b.protocolId, 'prB');
  assert.ok(!('sessionId' in b), 'T02: phiên chưa diễn ra không có mã phiên máy');
}

// T03. Ba sự kiện tách nhau: bác sĩ xác nhận, bệnh nhân xác nhận đã đọc đúng phiên bản, máy xác nhận nhận liệu trình.
{
  const d = { plans: [A1, { ...B1, patientAckAt: undefined }], wounds, patients, devices };
  const unacked = d.plans[1];
  assert.equal(needsPatientAck(unacked), true, 'T03: B1 chưa được bệnh nhân xác nhận đọc');
  assert.equal(canLoadPlan(unacked), false);
  assert.match(
    loadBlocker(d, meP, { patientId: 'P', woundId: 'B', planId: 'B1', deviceId: 'D1' })!,
    /chưa xác nhận đã đọc phác đồ/,
  );
  const acked = { ...d, plans: [A1, B1] };
  assert.equal(
    loadBlocker(acked, meP, { patientId: 'P', woundId: 'B', planId: 'B1', deviceId: 'D1' }),
    null,
    'T03: đủ điều kiện nạp B1 vào D1',
  );
  // Phiên bản của vết A không nạp được dưới tên vết B; máy không phải máy được giao thì chặn.
  assert.match(
    loadBlocker(acked, meP, { patientId: 'P', woundId: 'B', planId: 'A1', deviceId: 'D1' })!,
    /không thuộc vết thương đang chọn/,
  );
  assert.match(
    loadBlocker(acked, meP, { patientId: 'P', woundId: 'B', planId: 'B1', deviceId: 'D2' })!,
    /không phải máy bác sĩ giao/,
  );
  assert.match(
    loadBlocker(
      acked,
      { role: 'patient', locked: false, patientId: 'Q' },
      { patientId: 'P', woundId: 'B', planId: 'B1', deviceId: 'D1' },
    )!,
    /Chỉ bệnh nhân của hồ sơ/,
  );
  // Bác sĩ chưa xác nhận: bệnh nhân không thấy phiên bản trong lịch.
  const draftOnly = scheduleItems({
    plans: [{ ...B1, confirmed: false }],
    wounds,
    patientId: 'P',
    sessions: [],
    changes: [],
    today: TODAY,
    confirmedOnly: true,
  });
  assert.equal(draftOnly.length, 0, 'T03: phiên bản bác sĩ chưa xác nhận không hiện cho bệnh nhân');
}

// T04. B1 sang B2: bản chờ áp dụng không thay B1 trên màn bệnh nhân (lỗi video N02); phiên đang chạy giữ B1; B2 có hiệu lực thì
// phải đọc B2 trước khi nạp.
{
  const B2s = plan({
    id: 'B2',
    woundId: 'B',
    protocolId: 'prB',
    version: 2,
    status: 'scheduled',
    patientAckAt: undefined,
    effectiveFrom: '2026-11-30',
  } as Partial<TreatmentPlan>);
  assert.equal(
    inEffectVersion([A1, B1, B2s], 'P', 'B', { patientView: true })!.id,
    'B1',
    'T04: bản scheduled không thay đợt đang chạy',
  );
  // Bác sĩ ban hành B2 lúc phiên B1 đang chạy: phiên vẫn thuộc B1 (lần nạp máy đã nhận trước lúc bắt đầu).
  const B2 = { ...B2s, status: 'active' as const };
  const r = resolveSessionLink({
    links: [link({ id: 'l1' })],
    plans: [A1, { ...B1, status: 'ended' }, B2],
    patientId: 'P',
    deviceId: 'D1',
    startedAt: at(TODAY, '09:00'),
    woundId: 'B',
    linkId: 'l1',
  });
  assert.equal(r.link?.planId, 'B1', 'T04: phiên gắn phiên bản đã nạp thực tế');
  assert.equal(r.link?.planVersion, 1);
  // Sau khi B2 có hiệu lực, nạp lại B1 bị chặn, và B2 cần xác nhận đọc.
  const after = { plans: [A1, { ...B1, status: 'ended' as const }, B2], wounds, patients, devices };
  assert.match(
    loadBlocker(after, meP, { patientId: 'P', woundId: 'B', planId: 'B1', deviceId: 'D1' })!,
    /Bác sĩ đã đổi phác đồ/,
  );
  assert.match(
    loadBlocker(after, meP, { patientId: 'P', woundId: 'B', planId: 'B2', deviceId: 'D1' })!,
    /chưa xác nhận đã đọc phác đồ/,
  );
}

// T05. Liên kết phiên với lần nạp: không có lần nạp, lần gửi sau chưa có xác nhận, lệch vết đều không gắn vết nào.
{
  const base = { plans: [A1, B1], patientId: 'P', deviceId: 'D1', startedAt: at(TODAY, '09:00') };
  assert.equal(resolveSessionLink({ ...base, links: [] }).issue, 'no_load', 'T05: chưa nạp');
  assert.equal(
    resolveSessionLink({
      ...base,
      links: [link({ id: 'l1' }), link({ id: 'l2', at: at(TODAY, '08:58'), result: 'timeout' })],
    }).issue,
    'uncertain_load',
    'T05: lần gửi sau chưa có ACK',
  );
  assert.equal(
    resolveSessionLink({ ...base, woundId: 'A', links: [link({ id: 'l1' })] }).issue,
    'wound_mismatch',
    'T05: màn theo dõi mở vết A nhưng máy giữ B1',
  );
  // Lần nạp của máy khác hoặc của người khác không được dùng.
  assert.equal(resolveSessionLink({ ...base, links: [link({ id: 'l1', deviceId: 'D2' })] }).issue, 'no_load');
  // Lần nạp gần nhất máy đã nhận là của hồ sơ khác thì báo rõ là lệch hồ sơ (không phải "chưa nạp").
  assert.equal(resolveSessionLink({ ...base, links: [link({ id: 'l1', patientId: 'Q' })] }).issue, 'patient_mismatch');
  // Lần nạp sau giờ bắt đầu phiên không được dùng.
  assert.equal(resolveSessionLink({ ...base, links: [link({ id: 'l1', at: at(TODAY, '09:05') })] }).issue, 'no_load');
}

// T06. Tiến độ chỉ tính phiên gắn đúng vết; phiên B không làm thay đổi A; phiên chưa gắn vết không tính cho vết nào (bỏ "!s.woundId ||").
{
  const sessions = [
    S({ sessionId: 'sB', woundId: 'B', planId: 'B1', protocolId: 'prB', patientId: 'P' }),
    S({ sessionId: 'sX', start: at(TODAY, '10:00'), patientId: 'P' }),
  ];
  const prA = courseProgress(A1, sessionsForWound(sessions, 'A'), TODAY, null);
  const prB = courseProgress(B1, sessionsForWound(sessions, 'B'), TODAY, null);
  assert.equal(prA.done, 0, 'T06: A không đổi khi điều trị B');
  assert.equal(prB.done, 1, 'T06: B ghi một buổi');
  assert.deepEqual(
    unlinkedSessions(sessions).map((s) => s.sessionId),
    ['sX'],
    'T06: phiên chưa gắn vết giữ để đối soát',
  );
  const slotsA = protocolSlots({ versions: [A1], sessions, changes: [], today: TODAY });
  assert.equal(slotsA.find((s) => s.date === TODAY)!.status, 'due_today', 'T06: lịch A hôm nay vẫn đến hạn');
  const slotsB = protocolSlots({ versions: [B1], sessions, changes: [], today: TODAY });
  assert.equal(slotsB.find((s) => s.date === TODAY)!.status, 'completed', 'T06: lịch B hôm nay hoàn thành');
}

// T07. Lịch sử theo bệnh nhân: P trả D1, nhận D2 vẫn thấy phiên cũ trên D1; D1 giao cho Q thì Q không thấy phiên của P.
{
  const ev = [
    { deviceId: 'D1', at: at('2026-11-20', '07:00'), kind: 'assign' as const, patientId: 'P' },
    { deviceId: 'D1', at: at('2026-11-24', '07:00'), kind: 'return' as const, patientId: 'P' },
    { deviceId: 'D2', at: at('2026-11-24', '08:00'), kind: 'assign' as const, patientId: 'P' },
    { deviceId: 'D1', at: at('2026-11-25', '07:00'), kind: 'assign' as const, patientId: 'Q' },
  ];
  const ctx = {
    devices: [
      { id: 'D1', patientId: 'Q' },
      { id: 'D2', patientId: 'P' },
    ],
    deviceEvents: ev,
  };
  const sessions = [
    S({ sessionId: 'old-P', deviceId: 'D1', start: at('2026-11-22', '09:00'), woundId: 'B' }), // bản ghi cũ chưa có patientId
    S({ sessionId: 'new-P', deviceId: 'D2', start: at('2026-11-26', '09:00'), woundId: 'B', patientId: 'P' }),
    S({ sessionId: 'Q-1', deviceId: 'D1', start: at('2026-11-26', '10:00'), patientId: 'Q' }),
  ];
  assert.equal(sessionOwner(sessions[0], ctx), 'P', 'T07: phiên cũ suy chủ theo lịch sử giao máy');
  assert.deepEqual(
    sessionsOfPatient(sessions, 'P', ctx).map((s) => s.sessionId),
    ['new-P', 'old-P'],
    'T07: P thấy cả phiên D1 và D2',
  );
  assert.deepEqual(
    sessionsOfPatient(sessions, 'Q', ctx).map((s) => s.sessionId),
    ['Q-1'],
    'T07: Q không thấy phiên của P trên D1',
  );
  // Máy không có nhật ký giao và không rõ ngày giao: không gán phiên cũ cho người đang giữ máy.
  assert.equal(sessionOwner(S({ deviceId: 'D9' }), { devices: [{ id: 'D9', patientId: 'Q' }] }), undefined);
}

// T08. Phân biệt hoàn thành, dừng, mất cáp, chưa đồng bộ; "Chưa đủ dữ liệu" thay cho "Đã bỏ lỡ" khi chưa đối soát.
{
  assert.equal(reconciledThrough(), null, 'T08: chưa có nguồn đối soát đầy đủ');
  assert.equal(sessionResultLabel(S({ status: 'completed', endState: 'done' })), 'Hoàn thành');
  assert.equal(sessionResultLabel(S({ status: 'interrupted', endState: 'stopped' })), 'Bị gián đoạn');
  assert.equal(sessionResultLabel(S({ status: 'interrupted', endState: 'error' })), 'Không thành công');
  assert.match(sessionResultLabel(S({ status: 'unknown' })), /Chưa đủ dữ liệu/, 'T08: mất cáp hoặc rời màn');
  assert.equal(syncText(S({ source: 'device' }), 'patient'), 'Mới lưu trên điện thoại này', 'T08: không giả đồng bộ');
  assert.equal(syncText(S({ source: 'device' }), 'doctor'), 'Mới lưu trên điện thoại này, chưa lên máy chủ');
  const yesterday = '2026-11-26';
  const slots = protocolSlots({
    versions: [B1],
    sessions: [S({ woundId: 'B', protocolId: 'prB', status: 'unknown', start: at(yesterday, '09:00') })],
    changes: [],
    today: TODAY,
  });
  assert.equal(slots.find((s) => s.date === yesterday)!.status, 'no_data', 'T08: phiên không rõ kết quả');
  assert.equal(
    slots.find((s) => s.date === '2026-11-25')!.status,
    'no_data',
    'T08: ngày qua không có bản ghi không phải bỏ lỡ',
  );
  const pr = courseProgress(B1, [], TODAY, null);
  assert.equal(pr.missed, 0, 'T08: không đếm bỏ lỡ khi chưa đối soát');
  assert.ok(pr.noData > 0);
}

// T09. Bỏ trùng bản ghi gửi lại cùng mã phiên.
{
  const list = [
    S({ sessionId: 'dup', patientId: 'P' }),
    S({ sessionId: 'dup', patientId: 'P' }),
    S({ sessionId: 'other', patientId: 'P' }),
  ];
  assert.equal(dedupeSessions(list).length, 2, 'T09');
  assert.equal(sessionsOfPatient(list, 'P', { devices: [] }).length, 2, 'T09: lịch sử không đếm trùng');
}

// T10. Ảnh bệnh nhân xem: chỉ ảnh bác sĩ duyệt cho xem; tách khỏi xác nhận nhãn và đồng ý nghiên cứu.
{
  const im = (x: object) => ({ id: 'i', woundId: 'B', captureDate: '2026-11-20', status: 'labeled', ...x }) as never;
  const imgs = [
    im({ id: 'shared', sharedWithPatientAt: at('2026-11-21', '09:00') }),
    im({ id: 'label-only', label: { confirmedAt: at('2026-11-21', '09:00') } }),
    im({ id: 'excluded', status: 'excluded', sharedWithPatientAt: at('2026-11-21', '09:00') }),
    im({ id: 'other-wound', woundId: 'A', sharedWithPatientAt: at('2026-11-21', '09:00') }),
  ];
  assert.deepEqual(
    patientImagesOf(imgs, 'B').map((i: { id: string }) => i.id),
    ['shared'],
    'T10: chỉ ảnh đã duyệt, cùng vết',
  );
  assert.equal(patientCanSeeImage(imgs[1]), false, 'T10: nhãn đã xác nhận không có nghĩa bệnh nhân được xem');
  assert.equal(patientCanSeeImage(imgs[2]), false, 'T10: ảnh Không sử dụng không hiện');
}

// T11. Đánh giá đã công bố có ngày; chưa có thì đúng câu "Chưa có đánh giá của bác sĩ". Báo cáo đến đúng người.
{
  const ev = (x: object) => ({ id: 'e', woundId: 'B', date: '2026-11-20', visibleToPatient: true, ...x }) as never;
  const list = [
    ev({ id: 'e1' }),
    ev({ id: 'e2', date: '2026-11-25' }),
    ev({ id: 'hidden', date: '2026-11-26', visibleToPatient: false }),
  ];
  assert.deepEqual(
    publishedEvaluations(list, 'B').map((e: { id: string }) => e.id),
    ['e2', 'e1'],
    'T11: đã công bố, mới trước',
  );
  assert.deepEqual(publishedEvaluations(list, 'A'), []);
  assert.equal(NO_DOCTOR_EVALUATION, 'Chưa có đánh giá của bác sĩ');
  const reports = [
    { id: 'r1', patientId: 'P', kind: 'symptom' as const },
    { id: 'r2', patientId: 'P', kind: 'device' as const },
    { id: 'r3', patientId: 'Q', kind: 'symptom' as const },
  ];
  const acc = (x: object) => ({ id: 'u', name: 'u', role: 'doctor', locked: false, ...x }) as never;
  const d = { reports, patients };
  assert.deepEqual(
    reportsVisibleTo(acc({ role: 'patient', patientId: 'P' }), d).map((r) => r.id),
    ['r1', 'r2'],
    'T11: bệnh nhân thấy báo cáo của mình',
  );
  assert.deepEqual(
    reportsVisibleTo(acc({ id: 'bs-1' }), d).map((r) => r.id),
    ['r1', 'r2'],
    'T11: bác sĩ phụ trách thấy vết và máy',
  );
  assert.deepEqual(
    reportsVisibleTo(acc({ id: 'bs-3' }), d).map((r) => r.id),
    [],
    'T11: bác sĩ khác không thấy',
  );
  assert.deepEqual(
    reportsVisibleTo(acc({ role: 'admin' }), d).map((r) => r.id),
    ['r2'],
    'T11: quản trị chỉ thấy sự cố máy',
  );
}

// T12. Ngày Việt Nam (UTC+7) ở hai phía nửa đêm, không theo múi giờ máy chạy.
{
  assert.equal(localDay(at('2026-11-27', '23:59')), '2026-11-27', 'T12: 23:59 giờ Việt Nam vẫn là ngày 27');
  assert.equal(localDay(at('2026-11-28', '00:01')), '2026-11-28', 'T12: 00:01 giờ Việt Nam là ngày 28');
  const late = S({ woundId: 'B', protocolId: 'prB', start: at('2026-11-27', '23:59') });
  const early = S({ sessionId: 's2', woundId: 'B', protocolId: 'prB', start: at('2026-11-28', '00:01') });
  const slots = protocolSlots({ versions: [B1], sessions: [late, early], changes: [], today: '2026-11-28' });
  assert.equal(slots.find((s) => s.date === '2026-11-27')!.sessions.length, 1, 'T12: phiên 23:59 thuộc ngày 27');
  assert.equal(slots.find((s) => s.date === '2026-11-28')!.sessions.length, 1, 'T12: phiên 00:01 thuộc ngày 28');
}

// ---- Các ca bổ sung (T13 đến T23) ----
const QA1 = plan({ id: 'QA1', patientId: 'Q', woundId: 'QA', protocolId: 'prQ' });
const woundsPQ = [...wounds, { id: 'QA', code: 'VT-01', patientId: 'Q', location: 'Gót phải', status: 'active' }];
const base30 = (x: object = {}) => ({
  plans: [A1, B1, QA1],
  wounds: woundsPQ,
  patients,
  devices,
  deviceLinks: [] as DeviceLinkLog[],
  sessionChanges: [],
  ...x,
});

// T13. Cùng máy D1: ACK cho P lúc 08:00, sau đó ACK cho Q lúc 08:30 (máy đã giao Q). Phiên 09:00 không được gắn cho P.
{
  const links = [
    link({ id: 'p1', planId: 'B1', at: at(TODAY, '08:00') }),
    link({ id: 'q1', patientId: 'Q', planId: 'QA1', at: at(TODAY, '08:30') }),
  ];
  const common = { links, plans: [A1, B1, QA1], deviceId: 'D1', startedAt: at(TODAY, '09:00') };
  assert.equal(
    resolveSessionLink({ ...common, patientId: 'P', woundId: 'B' }).issue,
    'patient_mismatch',
    'T13: phiên sau lần nạp của Q không gắn cho P',
  );
  assert.equal(
    resolveSessionLink({ ...common, patientId: 'Q', woundId: 'QA' }).link?.planId,
    'QA1',
    'T13: phiên của Q gắn lần nạp của Q',
  );
  const before = resolveSessionLink({ ...common, patientId: 'P', woundId: 'B', startedAt: at(TODAY, '08:10') });
  assert.equal(
    before.link?.planId,
    'B1',
    'T13: phiên trước lần nạp của Q vẫn gắn lần nạp của P (giữ phiên bản lúc phiên chạy)',
  );
}

// T14. Lần gửi mới hơn chưa có xác nhận (hết giờ, NAK) sau một lần ACK: không biết máy giữ cấu hình nào, không gắn, không cho bắt đầu.
{
  for (const result of ['timeout', 'nak', 'disconnected'] as const) {
    const links = [link({ id: 'l1', at: at(TODAY, '08:00') }), link({ id: 'l2', at: at(TODAY, '08:40'), result })];
    assert.equal(
      resolveSessionLink({
        links,
        plans: [A1, B1],
        patientId: 'P',
        deviceId: 'D1',
        startedAt: at(TODAY, '09:00'),
        woundId: 'B',
      }).issue,
      'uncertain_load',
      `T14: ${result}`,
    );
    assert.match(
      startBlocker(base30({ deviceLinks: links }), meP, {
        patientId: 'P',
        woundId: 'B',
        deviceId: 'D1',
        now: at(TODAY, '09:00'),
      }) ?? '',
      /nạp phác đồ trước khi bắt đầu/,
      `T14: chặn bắt đầu khi ${result}`,
    );
  }
}

// T15. Hai vết đến lịch cùng ngày: hai việc riêng; vết đã nạp hiện "Máy đã nhận cấu hình", vết chưa nạp hiện "Nạp phác đồ".
{
  const d = base30({ deviceLinks: [link({ id: 'l1', planId: 'B1', at: at(TODAY, '08:00') })] });
  const tasks = todayTasks(d, {
    patientId: 'P',
    deviceId: 'D1',
    sessions: [],
    today: TODAY,
    now: at(TODAY, '09:00'),
    reconciledThrough: null,
    actor: meP,
  });
  assert.deepEqual(
    tasks.map((t) => `${t.item.woundCode}:${t.step}`),
    ['VT-01:load', 'VT-02:loaded'],
    'T15: hai phiên, mỗi vết một bước',
  );
  assert.deepEqual(
    tasks.map((t) => t.location),
    ['Gót trái', 'Cẳng chân phải'],
    'T15: có vị trí vết',
  );
  const unread = todayTasks(base30({ plans: [{ ...A1, patientAckAt: undefined }, B1] }), {
    patientId: 'P',
    deviceId: 'D1',
    sessions: [],
    today: TODAY,
    now: at(TODAY, '09:00'),
    reconciledThrough: null,
    actor: meP,
  });
  assert.equal(unread[0].step, 'read', 'T15: phiên bản chưa đọc thì bước tiếp là Đọc phác đồ');
  const noDev = todayTasks(base30(), {
    patientId: 'P',
    deviceId: undefined,
    sessions: [],
    today: TODAY,
    now: at(TODAY, '09:00'),
    reconciledThrough: null,
    actor: meP,
  });
  assert.match(noDev[0].reason ?? '', /Chưa được giao máy/, 'T15: không có máy thì nêu lý do cạnh nút');
}

// T16. Đổi phiên bản: B2 chờ áp dụng từ ngày 29 không thay B1 trước ngày đó; từ ngày 29 máy còn giữ B1 thì không bắt đầu được.
{
  const B2 = plan({
    id: 'B2',
    woundId: 'B',
    protocolId: 'prB',
    version: 2,
    status: 'scheduled',
    effectiveFrom: '2026-11-29',
    patientAckAt: undefined,
  });
  const links = [link({ id: 'l1', planId: 'B1', at: at(TODAY, '08:00') })];
  const today = settlePlans([A1, B1, B2], TODAY);
  assert.equal(today.find((p) => p.id === 'B1')!.status, 'active', 'T16: trước ngày hiệu lực B1 vẫn áp dụng');
  assert.equal(
    startBlocker(base30({ plans: today, deviceLinks: links }), meP, {
      patientId: 'P',
      woundId: 'B',
      deviceId: 'D1',
      now: at(TODAY, '09:00'),
    }),
    null,
    'T16: máy giữ B1 vẫn bắt đầu được hôm nay',
  );
  const later = settlePlans([A1, B1, B2], '2026-11-29');
  assert.equal(later.find((p) => p.id === 'B2')!.status, 'active', 'T16: B2 có hiệu lực đúng ngày');
  assert.match(
    startBlocker(base30({ plans: later, deviceLinks: links }), meP, {
      patientId: 'P',
      woundId: 'B',
      deviceId: 'D1',
      now: at('2026-11-29', '09:00'),
    }) ?? '',
    /Máy đang giữ phác đồ cũ/,
    'T16: cấu hình cũ trên máy bị chặn khi bắt đầu',
  );
}

// T17. Gia hạn chưa xác nhận đọc: chặn phiên sau ngày kết thúc cũ, không chặn trước đó.
{
  const ext = { at: at(TODAY, '07:00'), by: 'bs-1', fromEnd: '2026-11-28', toEnd: '2026-12-20', reason: 'gia hạn' };
  const Bx = { ...B1, endDate: '2026-12-20', extensions: [ext] };
  const links = [link({ id: 'l1', planId: 'B1', at: at(TODAY, '08:00') })];
  const d = base30({ plans: [A1, Bx], deviceLinks: links });
  assert.equal(
    startBlocker(d, meP, { patientId: 'P', woundId: 'B', deviceId: 'D1', now: at('2026-11-28', '09:00') }),
    null,
    'T17: đến ngày kết thúc cũ vẫn làm được',
  );
  assert.match(
    startBlocker(d, meP, { patientId: 'P', woundId: 'B', deviceId: 'D1', now: at('2026-11-29', '09:00') }) ?? '',
    /gia hạn/,
    'T17: sau ngày kết thúc cũ bị chặn',
  );
  assert.match(
    loadBlocker(d, meP, { patientId: 'P', woundId: 'B', planId: 'B1', deviceId: 'D1', today: '2026-11-29' }) ?? '',
    /gia hạn/,
    'T17: nạp cũng bị chặn',
  );
  const acked = { ...Bx, extensions: [{ ...ext, ackAt: at('2026-11-29', '08:00') }] };
  assert.equal(
    startBlocker(base30({ plans: [A1, acked], deviceLinks: links }), meP, {
      patientId: 'P',
      woundId: 'B',
      deviceId: 'D1',
      now: at('2026-11-29', '09:00'),
    }),
    null,
    'T17: đã đọc gia hạn thì làm được',
  );
}

// T18. Mất USB trước phản hồi cuối: phiên "Chưa đủ dữ liệu", không là Hoàn thành, không cộng tiến độ.
{
  const s = S({ sessionId: 'usb', woundId: 'B', protocolId: 'prB', planId: 'B1', status: 'unknown' });
  assert.match(sessionResultLabel(s), /Chưa đủ dữ liệu/, 'T18');
  const slots = protocolSlots({ versions: [B1], sessions: [s], changes: [], today: '2026-11-28' });
  assert.notEqual(slots.find((x) => x.date === TODAY)!.status, 'completed', 'T18: lịch không ghi Hoàn thành');
  assert.equal(courseProgress(B1, [s], '2026-11-28', null).done, 0, 'T18: không cộng buổi đã xong');
}

// T19, T20. Đổi máy: phiên cũ của P trên D1 vẫn thuộc P (gửi ảnh sau phiên được); Q nhận D1 không thấy và không gửi ảnh cho phiên đó.
{
  const ev = [
    { deviceId: 'D1', at: at('2026-11-20', '07:00'), kind: 'assign' as const, patientId: 'P' },
    { deviceId: 'D1', at: at('2026-11-27', '12:00'), kind: 'return' as const, patientId: 'P' },
    { deviceId: 'D1', at: at('2026-11-27', '13:00'), kind: 'assign' as const, patientId: 'Q' },
  ];
  const ctx = { devices: [{ id: 'D1', patientId: 'Q' }], deviceEvents: ev };
  const old = S({ sessionId: 'old', deviceId: 'D1', start: at(TODAY, '09:00'), woundId: 'B', patientId: 'P' });
  const legacy = S({ sessionId: 'legacy', deviceId: 'D1', start: at(TODAY, '10:00'), woundId: 'B' });
  assert.equal(sessionOwner(old, ctx), 'P', 'T19: chủ phiên theo bản ghi, không theo người đang giữ máy');
  assert.equal(sessionOwner(legacy, ctx), 'P', 'T19: phiên cũ không ghi chủ suy theo lịch sử giao máy');
  assert.equal(deviceHolderAt('D1', at(TODAY, '14:00'), ctx), 'Q', 'T20: sau khi giao lại, người giữ máy là Q');
  assert.deepEqual(sessionsOfPatient([old, legacy], 'Q', ctx), [], 'T20: Q không thấy phiên cũ của P');
  assert.deepEqual(
    sessionsOfPatient([old, legacy], 'P', ctx)
      .map((x) => x.sessionId)
      .sort(),
    ['legacy', 'old'],
    'T19: P vẫn thấy phiên cũ',
  );
}

// T21. Báo sự cố sau khi bị thu hồi máy: không gắn máy nào (chưa xác định); đang giữ máy thì lưu mã máy; vết của hồ sơ khác bị từ chối.
{
  const d = {
    patients: [
      { id: 'P', deviceId: undefined },
      { id: 'Q', deviceId: 'D1' },
    ],
    wounds: woundsPQ,
  };
  assert.deepEqual(
    reportTarget(d, { patientId: 'P', kind: 'device' }),
    { deviceId: undefined, woundId: undefined },
    'T21: đã thu hồi máy thì máy chưa xác định',
  );
  assert.equal(reportTarget(d, { patientId: 'Q', kind: 'device' }).deviceId, 'D1', 'T21: lưu mã máy đang giữ lúc báo');
  assert.equal(
    reportTarget(d, { patientId: 'P', kind: 'symptom', woundId: 'B' }).woundId,
    'B',
    'T21: bất thường vết gắn đúng vết',
  );
  assert.throws(
    () => reportTarget(d, { patientId: 'P', kind: 'symptom', woundId: 'QA' }),
    /không thuộc hồ sơ/,
    'T21: vết của người khác',
  );
}

// T22. Rút đồng ý nghiên cứu: ảnh của bệnh nhân không còn trong lần xuất tiếp theo.
{
  const label = {
    imageType: 'follow_up',
    outline: [
      [0.1, 0.1],
      [0.5, 0.1],
      [0.5, 0.5],
    ],
    outlineSource: 'ai_edited',
    confidence: 'certain',
    quality: 'pass',
    traits: {
      granulation: { level: 'medium' },
      necrosis: { level: 'none' },
      exudate: { level: 'low' },
      periwound: { level: 'none' },
      infection: { level: 'none' },
    },
    confirmedAt: at('2026-11-21', '09:00'),
    confirmedBy: 'bs-1',
  } as never;
  const images = [
    { id: 'i1', patientId: 'P', woundId: 'B', status: 'labeled', label },
    { id: 'i2', patientId: 'Q', woundId: 'QA', status: 'labeled', label },
  ] as never[];
  const admin = { role: 'admin', locked: false, researchAccess: true };
  const yes = trainingImages(
    {
      images,
      patients: [
        { id: 'P', researchConsent: true },
        { id: 'Q', researchConsent: true },
      ],
    },
    admin,
  ).map((i) => i.id);
  const no = trainingImages(
    {
      images,
      patients: [
        { id: 'P', researchConsent: false },
        { id: 'Q', researchConsent: true },
      ],
    },
    admin,
  ).map((i) => i.id);
  assert.deepEqual(yes, ['i1', 'i2'], 'T22: trước khi rút, ảnh đủ điều kiện của P có trong lần xuất');
  assert.deepEqual(no, ['i2'], 'T22: sau khi rút, ảnh của P không vào lần xuất; ảnh của Q giữ nguyên');
}

// T23. Yêu cầu chụp lại chỉ khi có lý do Không đạt theo tiêu chí (mờ, thiếu sáng, lệch khung, thiếu thước).
{
  assert.equal(retakeBlocker('Ảnh không đạt: Mờ'), null, 'T23: ảnh mờ');
  assert.match(retakeBlocker('Ảnh không đạt') ?? '', /Chọn lý do/, 'T23: thiếu lý do');
  assert.equal(retakeBlocker(null), null, 'T23: hủy yêu cầu luôn được');
}

// T24. Mất cáp hoặc rời màn rồi theo dõi lại cùng phiên: còn một bản ghi, giữ mã phiên và liên kết phác đồ cũ.
{
  const other = S({ sessionId: 'truoc', start: at(TODAY, '08:00') });
  const lost = S({
    sessionId: 'D1-1',
    status: 'unknown',
    durationMin: 1,
    patientId: 'P',
    woundId: 'B',
    planId: 'B1',
    planVersion: 1,
    protocolId: 'prB',
    linkId: 'l1',
  });
  const base = [other, lost];
  const done = S({
    sessionId: 'D1-1',
    durationMin: 3,
    endedAt: at(TODAY, '09:03'),
    endState: 'done',
    patientId: 'P',
    linkIssue: 'wound_mismatch',
  });
  const merged = recordSession(base, done);
  assert.equal(merged.length, 2, 'T24: không thêm bản ghi thứ hai');
  assert.equal(merged[0], other, 'T24: phiên khác giữ nguyên');
  assert.deepEqual(
    [merged[1].sessionId, merged[1].status, merged[1].durationMin, merged[1].endState],
    ['D1-1', 'completed', 3, 'done'],
  );
  assert.deepEqual(
    [merged[1].woundId, merged[1].planId, merged[1].linkId, merged[1].linkIssue],
    ['B', 'B1', 'l1', undefined],
    'T24: giữ liên kết đã xác định',
  );
  assert.equal(recordSession(merged, done), merged, 'T24: gửi lại không đổi gì');
  assert.equal(
    recordSession(merged, { ...lost, durationMin: 2 }),
    merged,
    'T24: bản "chưa đủ dữ liệu" đến muộn không đè kết quả máy báo',
  );
  // Mất lần nữa trước khi xong: vẫn một bản, chưa đủ dữ liệu, thời lượng dài hơn.
  const again = recordSession(base, { ...lost, durationMin: 2 });
  assert.deepEqual([again.length, again[1].status, again[1].durationMin], [2, 'unknown', 2]);
  assert.equal(recordSession(base, { ...lost }), base, 'T24: gửi lại bản không dài hơn thì bỏ');
  // Dừng hoặc lỗi sau khi nối lại: theo trạng thái máy báo, không thành hoàn thành.
  assert.equal(recordSession(base, { ...done, status: 'interrupted', endState: 'stopped' })[1].status, 'interrupted');
  // Khác máy, khác bệnh nhân, hoặc phiên bắt đầu sau: giữ hai bản ghi.
  for (const x of [{ deviceId: 'D2' }, { patientId: 'Q' }, { start: at(TODAY, '09:02') }]) {
    assert.equal(recordSession(base, { ...done, sessionId: 'moi', ...x }).length, 3, 'T24: ' + JSON.stringify(x));
  }
}

console.log('patientRoleLogic.test: đạt (T01 đến T24)');
