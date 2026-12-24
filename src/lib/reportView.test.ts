// Chạy: node src/lib/reportView.test.ts
// 09/12/2026 (tab Quản lý): tên báo cáo ở Thông báo và báo cáo chưa xử lý của bác sĩ phụ trách.
import assert from 'node:assert/strict';
import { doctorReportText, openReportsFor, reportTitle } from './reportView.ts';
import type { SymptomReport } from './types.ts';

{
  const wounds = [
    { id: 'a', patientId: 'p1', code: 'VT01', location: 'Tay phải' },
    { id: 'b', patientId: 'p2', code: 'VT01', location: 'Gót trái · phía ngoài' },
  ];
  const report = { patientId: 'p2', woundId: 'b', content: 'Vết VT01 hơi rát. ABCVT01 VT010' };
  assert.equal(doctorReportText(report, wounds), 'Vết Gót trái · phía ngoài hơi rát. ABCVT01 VT010');
  assert.equal(report.content, 'Vết VT01 hơi rát. ABCVT01 VT010');
  assert.equal(doctorReportText({ ...report, content: 'Vết thương VT01 (Gót trái · phía ngoài) có dấu hiệu mở lại.' }, wounds),
    'Vết thương Gót trái · phía ngoài có dấu hiệu mở lại.');
}

{
  assert.equal(reportTitle({ kind: 'symptom', painLevel: 7 }), 'Bệnh nhân báo đau nhiều (7/10)');
  assert.equal(reportTitle({ kind: 'symptom', painLevel: 3 }), 'Bệnh nhân báo triệu chứng, đau 3/10');
  assert.equal(reportTitle({ kind: 'symptom' }), 'Bệnh nhân báo triệu chứng');
  assert.equal(reportTitle({ kind: 'device' }), 'Bệnh nhân báo sự cố thiết bị');
  console.log('ok QL-BC-01 tên báo cáo theo loại và mức đau, không suy diễn xu hướng');
}

{
  const r = (id: string, patientId: string, date: string, handled = false): SymptomReport => ({ id, patientId, date, kind: 'symptom', content: '', handled });
  const data = {
    patients: [{ id: 'p-1', doctorId: 'bs1' }, { id: 'p-2', doctorId: 'bs1' }, { id: 'p-3', doctorId: 'bs2' }],
    reports: [r('a', 'p-1', '2026-12-08T01:00:00Z'), r('b', 'p-2', '2026-12-09T01:00:00Z'), r('c', 'p-1', '2026-12-09T02:00:00Z', true), r('d', 'p-3', '2026-12-09T03:00:00Z')],
  };
  assert.deepEqual(openReportsFor(data, 'bs1').map((x) => x.id), ['b', 'a']);
  assert.deepEqual(openReportsFor(data, 'bs2').map((x) => x.id), ['d']);
  assert.deepEqual(openReportsFor(data, undefined), []);
  assert.deepEqual(openReportsFor({ patients: data.patients }, 'bs1'), []);
  console.log('ok QL-BC-02 báo cáo chưa xử lý của đúng bác sĩ phụ trách, mới trước; đã xử lý và hồ sơ người khác không vào');
}
