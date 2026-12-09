// 09/12/2026: dữ liệu cho tab "Quản lý" của hồ sơ bệnh nhân (ảnh trước/sau, kiểm thử), dựa trên du-lieu-ho-so-luot-kham.cjs.
// BN003 (p-3): đã liên kết máy TB-003 và tài khoản bệnh nhân đã kích hoạt; một báo cáo chưa xử lý "Bệnh nhân báo đau tăng"
// (VT02 gót chân trái, 09/12/2026 08:45 giờ VN = 01:45Z) và một báo cáo sự cố máy đã xử lý.
// BN004 (p-4): hồ sơ mới, chưa liên kết máy, chưa có tài khoản, không có báo cáo.
const base = require('./du-lieu-ho-so-luot-kham.cjs');
module.exports = function seedSource() {
  return base().replace(/return d;\s*$/, `
    d.devices = d.devices.map((x) => x.id === 'd-3' ? { ...x, patientId: 'p-3', lifecycle: 'in_use', online: true, lastSync: '2026-12-09T01:00:00.000Z' } : x);
    d.patients = d.patients.filter((x) => x.id !== 'p-4').map((x) => x.id === 'p-3' ? { ...x, deviceId: 'd-3' } : x).concat([
      { id: 'p-4', code: 'BN004', researchCode: 'RS-DEMO004', name: 'Hồ sơ mới', doctorId: 'u-bs1', identity: 'code_only', researchConsent: false, createdAt: '2026-12-09' },
    ]);
    d.accounts = d.accounts.filter((a) => a.id !== 'u-bn3').concat([
      { id: 'u-bn3', role: 'patient', name: 'BN003', username: 'benhnhan3', locked: false, patientId: 'p-3', passwordHash: 'da-kich-hoat' },
    ]);
    d.reports = d.reports.filter((r) => r.patientId !== 'p-3').concat([
      { id: 'r-lk-1', patientId: 'p-3', woundId: 'w-4', date: '2026-12-09T01:45:00.000Z', kind: 'symptom', content: 'Bệnh nhân báo đau tăng ở gót chân trái sau buổi chiếu.', painLevel: 7, handled: false },
      { id: 'r-lk-2', patientId: 'p-3', deviceId: 'd-3', date: '2026-12-07T02:00:00.000Z', kind: 'device', content: 'Máy mất kết nối một lúc, đã tự kết nối lại.', handled: true },
    ]);
    return d;
  `);
};
