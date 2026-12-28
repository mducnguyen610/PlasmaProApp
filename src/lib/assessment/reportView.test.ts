// Chạy: node src/lib/assessment/reportView.test.ts
// Tab Quản lý: tên báo cáo ở Thông báo và báo cáo chưa xử lý của bác sĩ phụ trách.
import assert from 'node:assert/strict';
import { doctorReportText, occurredInput, openReportsFor, reportTimeLines, reportTitle } from './reportView.ts';
import type { SymptomReport } from '../types.ts';

{
  const wounds = [
    { id: 'a', patientId: 'p1', code: 'VT01', location: 'Tay phải' },
    { id: 'b', patientId: 'p2', code: 'VT01', location: 'Gót trái · phía ngoài' },
  ];
  const report = { patientId: 'p2', woundId: 'b', content: 'Vết VT01 hơi rát. ABCVT01 VT010' };
  assert.equal(doctorReportText(report, wounds), 'Vết Gót trái · phía ngoài hơi rát. ABCVT01 VT010');
  assert.equal(report.content, 'Vết VT01 hơi rát. ABCVT01 VT010');
  assert.equal(
    doctorReportText({ ...report, content: 'Vết thương VT01 (Gót trái · phía ngoài) có dấu hiệu mở lại.' }, wounds),
    'Vết thương Gót trái · phía ngoài có dấu hiệu mở lại.',
  );
}

{
  assert.equal(reportTitle({ kind: 'symptom', painLevel: 7 }), 'Bệnh nhân báo đau nhiều (7/10)');
  assert.equal(reportTitle({ kind: 'symptom', painLevel: 3 }), 'Bệnh nhân báo triệu chứng, đau 3/10');
  assert.equal(reportTitle({ kind: 'symptom' }), 'Bệnh nhân báo triệu chứng');
  assert.equal(reportTitle({ kind: 'device' }), 'Bệnh nhân báo sự cố máy');
  console.log('ok QL-BC-01 tên báo cáo theo loại và mức đau, không suy diễn xu hướng');
}

{
  const r = (id: string, patientId: string, date: string, handled = false): SymptomReport => ({
    id,
    patientId,
    date,
    kind: 'symptom',
    content: '',
    handled,
  });
  const data = {
    patients: [
      { id: 'p-1', doctorId: 'bs1' },
      { id: 'p-2', doctorId: 'bs1' },
      { id: 'p-3', doctorId: 'bs2' },
    ],
    reports: [
      r('a', 'p-1', '2026-12-08T01:00:00Z'),
      r('b', 'p-2', '2026-12-09T01:00:00Z'),
      r('c', 'p-1', '2026-12-09T02:00:00Z', true),
      r('d', 'p-3', '2026-12-09T03:00:00Z'),
    ],
  };
  assert.deepEqual(
    openReportsFor(data, 'bs1').map((x) => x.id),
    ['b', 'a'],
  );
  assert.deepEqual(
    openReportsFor(data, 'bs2').map((x) => x.id),
    ['d'],
  );
  assert.deepEqual(openReportsFor(data, undefined), []);
  assert.deepEqual(openReportsFor({ patients: data.patients }, 'bs1'), []);
  console.log(
    'ok QL-BC-02 báo cáo chưa xử lý của đúng bác sĩ phụ trách, mới trước; đã xử lý và hồ sơ người khác không vào',
  );
}

{
  const now = Date.parse('2026-12-27T03:00:00Z'); // 10:00 giờ Việt Nam
  assert.deepEqual(occurredInput('27/12/2026', '07:30', now), { at: '2026-12-27T00:30:00.000Z' });
  assert.deepEqual(occurredInput('26/12/2026', '23:59', now), { at: '2026-12-26T16:59:00.000Z' });
  const field = (day: string, time: string) => {
    const r = occurredInput(day, time, now);
    return 'field' in r ? r.field : null;
  };
  assert.equal(field('31/02/2026', '07:30'), 'day', 'ngày không có thật');
  assert.equal(field('', '07:30'), 'day');
  assert.equal(field('27/12/1990', '07:30'), 'day');
  assert.equal(field('27/12/2026', '24:00'), 'time');
  assert.equal(field('27/12/2026', '10:01'), 'time', 'giờ chưa tới');

  const r = {
    date: '2026-12-27T03:00:00Z',
    occurredAt: '2026-12-27T00:30:00Z',
    recordedAt: '2026-12-27T02:59:50Z',
    clockSkewSec: 0,
  };
  assert.deepEqual(
    reportTimeLines(r, true).map((l) => l.split(':')[0]),
    ['Xảy ra lúc', 'Nhận lúc'],
  );
  assert.deepEqual(
    reportTimeLines({ ...r, recordedAt: '2026-12-27T01:00:00Z' }, true).map((l) => l.split(':')[0]),
    ['Xảy ra lúc', 'Bệnh nhân lưu lúc', 'Nhận lúc'],
  );
  assert.equal(reportTimeLines({ date: r.date }, true)[0], 'Không rõ giờ xảy ra', 'báo cáo cũ không suy ra giờ');
  assert.match(reportTimeLines({ ...r, clockSkewSec: -3600 }, true).at(-1)!, /chậm khoảng 60 phút/);
  assert.match(reportTimeLines({ ...r, occurredAt: '2099-01-01T00:00:00Z' }, true).at(-1)!, /sau lúc bệnh nhân lưu/);
  console.log('ok giờ xảy ra: đọc ô nhập theo giờ Việt Nam, nêu đủ giờ xảy ra, lưu, nhận và điểm đáng ngờ');
}
