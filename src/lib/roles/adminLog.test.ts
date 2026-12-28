// Chạy: node src/lib/roles/adminLog.test.ts
import assert from 'node:assert/strict';
import { actionText, backupState, logTarget } from './adminLog.ts';

const NOW = Date.parse('2026-12-26T10:00:00Z');
const run = (hours: number, ok = true, detail: string | null = 'x') => ({
  at: new Date(NOW - hours * 3600_000).toISOString(),
  name: 'b',
  ok,
  detail,
});
assert.equal(backupState([], NOW).ok, false);
assert.equal(backupState([run(8)], NOW).ok, true);
assert.equal(backupState([run(27)], NOW).ok, false);
// Lần cuối lỗi thì báo, dù hôm qua có bản tốt.
assert.deepEqual(backupState([run(1, false, 'Hết chỗ.'), run(25)], NOW), {
  ok: false,
  text: 'Lần sao lưu gần nhất bị lỗi. Hết chỗ.',
});

const row = {
  seq: 1,
  at: 'x',
  actor: null,
  action: 'login_failed',
  targetName: null,
  patientCode: null,
  detail: '1.2.3.4',
};
assert.equal(logTarget(row), 'Tên không có trong hệ thống · 1.2.3.4');
assert.equal(logTarget({ ...row, targetName: 'bacsi1' }), 'bacsi1 · 1.2.3.4');
assert.equal(logTarget({ ...row, action: 'login', actor: 'bacsi1', targetName: 'bacsi1' }), 'bacsi1 · 1.2.3.4');
assert.equal(
  logTarget({ ...row, action: 'record_view', actor: 'bacsi1', patientCode: 'BN001', detail: null }),
  'bacsi1 · BN001',
);
assert.equal(
  logTarget({ ...row, action: 'patient_erase', detail: 'YC 01', patientCode: 'BN001' }),
  'Máy chủ · BN001 · YC 01',
);
assert.equal(actionText('viec_moi'), 'viec_moi');
console.log('adminLog: đạt');
