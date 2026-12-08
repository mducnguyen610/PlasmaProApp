// 08/12/2026: bộ dữ liệu giả lập dùng chung cho ảnh trước/sau và kiểm thử "chỉnh UI/UX ba nhóm" (hồ sơ, chụp và marking, đánh giá).
// BN003 (p-3) có ba vết: VT01 cẳng chân phải (phác đồ nháp), VT02 gót chân trái (phác đồ đang áp dụng), VT03 mắt cá trái (chưa có phác đồ).
// Lượt khám: LK01 (6 ngày trước 09:00, VT02 có số đo), LK02 (3 ngày trước 09:00, VT02 chưa đo, VT01 có số đo),
// LK03 (hôm nay 08:30, VT02 và VT01), LK04 (hôm nay 15:00, VT02 ba ảnh). VT02 có bốn phiếu revPWAT đã hoàn tất (14, 12, 10, 8)
// và một phiếu nháp của bác sĩ phụ trách gắn LK04. Thêm ảnh bệnh nhân gửi, một ảnh cũ chưa xác định lượt và một báo cáo chưa xử lý.
// Trả về thân hàm nhận d (AppData) và trả d đã sửa, để chạy trong trang (localStorage).
module.exports = function seedSource(today) {
  return `
    const T = ${JSON.stringify(today)};
    const add = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
    const base = d.images.find((i) => i.source === 'demo') || d.images[0];
    const img = (id, woundId, date, area, asset, x) => ({ ...base, id, woundId, patientId: 'p-3', captureDate: date, uploadDate: date, areaCm2: area,
      status: area === null ? 'unlabeled' : 'labeled', source: 'demo', demoAsset: asset, label: { quality: 'pass', updatedAt: date + 'T02:05:00.000Z', updatedBy: 'u-bs1' }, labelHistory: [], visitId: undefined,
      measureMethod: area === null ? undefined : 'Thước đo trên vết thương', history: [], capture: undefined, verification: undefined, frameFit: undefined, ...x });
    d.wounds = d.wounds.filter((w) => w.patientId !== 'p-3').concat([
      { id: 'w-3', patientId: 'p-3', code: 'VT01', location: 'Chi dưới · Cẳng chân · Phải', locationCode: { region: 'lower_limb', site: 'lower_leg', side: 'right' }, startDate: add(T, -20), status: 'active' },
      { id: 'w-4', patientId: 'p-3', code: 'VT02', location: 'Chi dưới · Gót chân · Trái', locationCode: { region: 'lower_limb', site: 'heel', side: 'left' }, startDate: add(T, -10), status: 'active' },
      { id: 'w-5', patientId: 'p-3', code: 'VT03', location: 'Chi dưới · Mắt cá · Trái', locationCode: { region: 'lower_limb', site: 'ankle', side: 'left' }, startDate: add(T, -4), status: 'active' },
    ]);
    d.images = d.images.filter((i) => i.patientId !== 'p-3').concat([
      img('IMG9201', 'w-4', add(T, -6), 5.2, 2, { visitId: 'V-1' }),
      img('IMG9202', 'w-4', add(T, -3), null, 2, { visitId: 'V-2' }),
      img('IMG9203', 'w-3', add(T, -3), 6.4, 3, { visitId: 'V-2' }),
      img('IMG9204', 'w-4', T, 4.1, 2, { visitId: 'V-3' }),
      img('IMG9205', 'w-3', T, 6.0, 3, { visitId: 'V-3' }),
      img('IMG9206', 'w-4', T, 2.9, 2, { visitId: 'V-4' }),
      img('IMG9207', 'w-4', T, null, 5, { visitId: 'V-4' }),
      img('IMG9208', 'w-4', T, null, 6, { visitId: 'V-4' }),
      img('IMG9209', 'w-4', add(T, -1), null, 2, { source: 'patient', uploadedBy: 'u-bn3' }),
      img('IMG9210', 'w-4', add(T, -9), null, 2, { capture: { sourceDateKnown: false } }),
      img('IMG9211', 'w-5', add(T, -4), null, 4),
    ]);
    d.visits = [
      { id: 'V-1', patientId: 'p-3', code: 'LK01', startedAt: add(T, -6) + 'T02:00:00.000Z', startedBy: 'u-bs1' },
      { id: 'V-2', patientId: 'p-3', code: 'LK02', startedAt: add(T, -3) + 'T02:00:00.000Z', startedBy: 'u-bs1' },
      { id: 'V-3', patientId: 'p-3', code: 'LK03', startedAt: T + 'T01:30:00.000Z', startedBy: 'u-bs1' },
      { id: 'V-4', patientId: 'p-3', code: 'LK04', startedAt: T + 'T08:00:00.000Z', startedBy: 'u-bs1' },
    ];
    const pw = (s, total) => ({ version: 'revPWAT-2013-v2.0', scores: s, totalScore: total, selectedSkinFactors: [], status: 'complete', source: 'doctor' });
    const sc = (a) => ({ size: a[0], depth: a[1], necroticTissueType: a[2], necroticTissueAmount: a[3], granulationTissueType: a[4], granulationTissueAmount: a[5], edges: a[6], periwoundSkinViability: a[7] });
    const lab = (scores, total, progress) => ({ catalogVersion: 'dhyhn-pwat-2026-12-02', pwat: pw(sc(scores), total), exudate: 'low', infection: ['none'], pain: 3,
      progress, followUp: 'continue', symptomSource: 'doctor_exam', reviewDate: 'undetermined', visibleToPatient: true });
    const ev = (id, date, at, imageId, visitId, scores, total, progress) => ({ id, woundId: 'w-4', patientId: 'p-3', imageId, visitId, date, evaluatedAt: date + 'T' + at + ':00.000Z',
      capturedAt: null, doctorId: 'u-bs1', areaCm2: null, characteristics: '', symptoms: '', instructions: '', symptomSource: 'Bác sĩ thăm khám',
      trend: progress === 'improving' ? 'improving' : 'stable', visibleToPatient: true, labels: lab(scores, total, progress) });
    d.evaluations = d.evaluations.filter((e) => !['w-3', 'w-4', 'w-5'].includes(e.woundId)).concat([
      ev('e-ui-1', add(T, -6), '02:20', 'IMG9201', 'V-1', [2, 2, 2, 2, 2, 2, 1, 1], 14, 'insufficient'),
      ev('e-ui-2', add(T, -3), '02:20', 'IMG9202', 'V-2', [2, 2, 1, 2, 2, 1, 1, 1], 12, 'improving'),
      ev('e-ui-3', T, '01:50', 'IMG9204', 'V-3', [1, 2, 1, 1, 2, 1, 1, 1], 10, 'improving'),
      ev('e-ui-4', T, '08:15', 'IMG9206', 'V-4', [1, 1, 1, 1, 1, 1, 1, 1], 8, 'improving'),
    ]);
    d.evaluationDrafts = [
      { id: 'nhap-ui-1', evaluationId: 'e-ui-5', woundId: 'w-4', patientId: 'p-3', doctorId: 'u-bs1', createdAt: T + 'T08:18:00.000Z', updatedAt: T + 'T08:20:00.000Z',
        imageId: 'IMG9207', visitId: 'V-4', draft: { size: 1, depth: 1, exudate: 'low' }, prefill: null, catalogVersion: 'dhyhn-pwat-2026-12-02' },
    ];
    const tpl = d.plans.find((x) => x.id === 'pl-1');
    d.plans = d.plans.filter((x) => x.patientId !== 'p-3').concat([
      { ...tpl, id: 'pl-ui-1', patientId: 'p-3', woundId: 'w-4', protocolId: 'pr-ui-1', version: 1, status: 'active', title: 'Phác đồ 01',
        phases: undefined, startDate: add(T, -6), endDate: add(T, 8), timeWindow: { from: '08:30', to: '09:00' }, patientAckAt: undefined, supersededBy: undefined,
        editedAt: add(T, -6) + 'T03:00:00.000Z', reason: 'Lập phác đồ mới', statusLog: [], extensions: [] },
    ]);
    d.planDrafts = [{ id: 'pd-ui-1', patientId: 'p-3', woundId: 'w-3', doctorId: 'u-bs1', createdAt: T + 'T02:00:00.000Z', updatedAt: T + 'T02:10:00.000Z', form: {} }];
    d.reports = d.reports.filter((r) => r.patientId !== 'p-3').concat([{ id: 'r-ui-1', patientId: 'p-3', woundId: 'w-4', date: T + 'T06:00:00.000Z', kind: 'symptom', content: 'Gót chân trái hơi rát sau buổi chiếu.', painLevel: 4, handled: false }]);
    return d;
  `;
};
