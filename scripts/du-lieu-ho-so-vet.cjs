// 09/12/2026: dữ liệu mẫu cho kiểm thử và ảnh trước/sau "hồ sơ vết, phác đồ một chạm, biểu đồ diện tích".
// BN003 (p-3) có hai vết: VT01 (w-3, mu bàn tay trái) có phác đồ đang áp dụng (phiên bản 2), VT02 (w-4) chưa có phác đồ.
// Hôm nay: lượt sáng LK01 (09:00) khám cả hai vết; lượt chiều LK02 (15:10) khám lại VT01.
// Thêm: một lần cũ theo ngày chụp (VT01, 7 ngày trước, 9 cm²), một đánh giá cũ không số đo (từ dữ liệu mẫu), ảnh bệnh nhân gửi,
// ảnh cũ không mã lượt chụp hôm nay (chưa xác định lần khám vì hôm nay có hai lượt), một báo cáo triệu chứng chưa xử lý.
// Trả về thân hàm nhận d (AppData) và trả d đã sửa, để chạy trong trang (localStorage).
module.exports = function seedSource(today) {
  return `
    const T = ${JSON.stringify(today)};
    const add = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
    const base = d.images.find((i) => i.source === 'demo') || d.images[0];
    const img = (id, woundId, date, area, x) => ({ ...base, id, woundId, patientId: 'p-3', captureDate: date, uploadDate: date, areaCm2: area,
      status: area === null ? 'unlabeled' : 'labeled', source: 'demo', demoAsset: woundId === 'w-3' ? 3 : 2, label: { quality: 'pass', updatedAt: date + 'T02:05:00.000Z', updatedBy: 'u-bs1' }, labelHistory: [], visitId: undefined,
      measureMethod: area === null ? undefined : 'Thước đo trên vết thương', history: [], capture: undefined, ...x });
    d.wounds = d.wounds.filter((w) => w.patientId !== 'p-3').concat([
      { id: 'w-3', patientId: 'p-3', code: 'VT01', location: 'Chi trên · Bàn tay · Trái · mu bàn tay', locationCode: { region: 'upper_limb', site: 'hand', side: 'left' }, startDate: add(T, -26), status: 'active' },
      { id: 'w-4', patientId: 'p-3', code: 'VT02', location: 'Chi dưới · Cẳng chân · Phải', locationCode: { region: 'lower_limb', site: 'lower_leg', side: 'right' }, startDate: add(T, -7), status: 'active' },
    ]);
    d.images = d.images.filter((i) => i.patientId !== 'p-3').concat([
      img('IMG9100', 'w-3', add(T, -7), 9),
      img('IMG9101', 'w-3', T, 8, { visitId: 'V-S' }),
      img('IMG9102', 'w-4', T, null, { visitId: 'V-S' }),
      img('IMG9103', 'w-3', T, 6, { visitId: 'V-C' }),
      img('IMG9104', 'w-3', T, null),
      img('IMG9105', 'w-3', add(T, -1), null, { source: 'patient', uploadedBy: 'u-bn3' }),
    ]);
    d.visits = [
      { id: 'V-S', patientId: 'p-3', code: 'LK01', startedAt: T + 'T02:00:00.000Z', startedBy: 'u-bs1' },
      { id: 'V-C', patientId: 'p-3', code: 'LK02', startedAt: T + 'T08:10:00.000Z', startedBy: 'u-bs1' },
    ];
    const tpl = d.plans.find((x) => x.id === 'pl-1');
    const v = (id, version, status, x) => ({ ...tpl, id, patientId: 'p-3', woundId: 'w-3', protocolId: 'pr-3', version, status, title: 'Phác đồ 01',
      phases: undefined, startDate: T, endDate: add(T, 7), timeWindow: { from: '08:30', to: '09:00' }, patientAckAt: undefined, supersededBy: undefined,
      editedAt: T + 'T01:30:00.000Z', reason: version === 1 ? 'Lập phác đồ mới' : 'Giảm thời gian mỗi lần', statusLog: [], extensions: [], ...x });
    d.plans = d.plans.filter((x) => x.patientId !== 'p-3').concat([
      v('pl-3a', 1, 'ended', { supersededBy: 'pl-3b', editedAt: add(T, -2) + 'T02:00:00.000Z', startDate: add(T, -2) }),
      v('pl-3b', 2, 'active', { effectiveFrom: T, startDate: add(T, -2) }),
    ]);
    d.reports = d.reports.filter((r) => r.id !== 'r-93').concat([{ id: 'r-93', patientId: 'p-3', woundId: 'w-3', date: T + 'T06:00:00.000Z', kind: 'symptom', content: 'Vết VT01 hơi rát sau buổi chiếu.', painLevel: 4, handled: false }]);
    d.planDrafts = [];
    return d;
  `;
};
