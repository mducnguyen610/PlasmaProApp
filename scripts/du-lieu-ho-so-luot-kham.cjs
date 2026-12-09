// 09/12/2026: bộ dữ liệu giả lập cho "hồ sơ và lượt khám" (ảnh trước/sau, kiểm thử), ngày giờ cố định theo yêu cầu.
// BN003 (p-3) có ba vết: VT01 cẳng chân phải (phác đồ nháp, chưa có lượt khám), VT02 gót chân trái (phác đồ đang áp dụng), VT03 cổ chân phải (chưa có phác đồ).
// Lượt khám: LK01 01/12/2026 09:10 (VT03 1 ảnh), LK02 08/12/2026 08:30 (VT02 2 ảnh), LK03 08/12/2026 15:00 (VT02 2 ảnh, VT03 1 ảnh;
// mỗi vết một phiếu revPWAT đã hoàn tất). Thêm một phiếu nháp VT02 gắn LK03, ảnh bệnh nhân gửi (VT03), ảnh cũ không có mã lượt ngày 08/12 (cùng ngày với hai lượt nên chưa xác định lượt, VT02), một báo cáo.
// Giờ Việt Nam = UTC+7: 09:10 = 02:10Z, 08:30 = 01:30Z, 15:00 = 08:00Z.
// Trả về thân hàm nhận d (AppData) và trả d đã sửa, để chạy trong trang (localStorage).
module.exports = function seedSource() {
  return `
    const D1 = '2026-12-01', D8 = '2026-12-08';
    const base = d.images.find((i) => i.source === 'demo') || d.images[0];
    const img = (id, woundId, date, area, asset, x) => ({ ...base, id, woundId, patientId: 'p-3', captureDate: date, uploadDate: date, areaCm2: area,
      status: area === null ? 'unlabeled' : 'labeled', source: 'demo', demoAsset: asset, label: { quality: 'pass', updatedAt: date + 'T02:05:00.000Z', updatedBy: 'u-bs1' }, labelHistory: [], visitId: undefined,
      measureMethod: area === null ? undefined : 'Thước đo trên vết thương', history: [], capture: undefined, verification: undefined, frameFit: undefined, ...x });
    d.wounds = d.wounds.filter((w) => w.patientId !== 'p-3').concat([
      { id: 'w-3', patientId: 'p-3', code: 'VT01', location: 'Chi dưới · Cẳng chân · Phải', locationCode: { region: 'lower_limb', site: 'lower_leg', side: 'right' }, startDate: '2026-11-25', status: 'active' },
      { id: 'w-4', patientId: 'p-3', code: 'VT02', location: 'Chi dưới · Gót chân · Trái', locationCode: { region: 'lower_limb', site: 'heel', side: 'left' }, startDate: '2026-12-08', status: 'active' },
      { id: 'w-5', patientId: 'p-3', code: 'VT03', location: 'Cổ chân phải', startDate: '2026-12-01', status: 'active' },
    ]);
    d.images = d.images.filter((i) => i.patientId !== 'p-3').concat([
      img('IMG9305', 'w-5', D1, 3.2, 4, { visitId: 'V-1' }),
      img('IMG9301', 'w-4', D8, 4.1, 2, { visitId: 'V-2' }),
      img('IMG9302', 'w-4', D8, null, 5, { visitId: 'V-2' }),
      img('IMG9303', 'w-4', D8, 3.6, 2, { visitId: 'V-3' }),
      img('IMG9304', 'w-4', D8, null, 6, { visitId: 'V-3' }),
      img('IMG9306', 'w-5', D8, 2.8, 4, { visitId: 'V-3' }),
      img('IMG9307', 'w-5', '2026-12-05', null, 4, { source: 'patient', uploadedBy: 'u-bn3' }),
      img('IMG9308', 'w-4', D8, null, 2),
    ]);
    d.visits = [
      { id: 'V-1', patientId: 'p-3', code: 'LK01', startedAt: D1 + 'T02:10:00.000Z', startedBy: 'u-bs1' },
      { id: 'V-2', patientId: 'p-3', code: 'LK02', startedAt: D8 + 'T01:30:00.000Z', startedBy: 'u-bs1' },
      { id: 'V-3', patientId: 'p-3', code: 'LK03', startedAt: D8 + 'T08:00:00.000Z', startedBy: 'u-bs1' },
    ];
    const pw = (s, total) => ({ version: 'revPWAT-2013-v2.0', scores: s, totalScore: total, selectedSkinFactors: [], status: 'complete', source: 'doctor' });
    const sc = (a) => ({ size: a[0], depth: a[1], necroticTissueType: a[2], necroticTissueAmount: a[3], granulationTissueType: a[4], granulationTissueAmount: a[5], edges: a[6], periwoundSkinViability: a[7] });
    const lab = (scores, total) => ({ catalogVersion: 'dhyhn-pwat-2026-12-02', pwat: pw(sc(scores), total), exudate: 'low', infection: ['none'], pain: 3,
      progress: 'insufficient', followUp: 'continue', symptomSource: 'doctor_exam', reviewDate: 'undetermined', visibleToPatient: true });
    const ev = (id, woundId, at, imageId, visitId, scores, total) => ({ id, woundId, patientId: 'p-3', imageId, visitId, date: D8, evaluatedAt: D8 + 'T' + at + ':00.000Z',
      capturedAt: null, doctorId: 'u-bs1', areaCm2: null, characteristics: '', symptoms: '', instructions: '', symptomSource: 'Bác sĩ thăm khám',
      trend: 'stable', visibleToPatient: true, labels: lab(scores, total) });
    d.evaluations = d.evaluations.filter((e) => !['w-3', 'w-4', 'w-5'].includes(e.woundId)).concat([
      ev('e-lk-2', 'w-4', '08:15', 'IMG9303', 'V-3', [2, 2, 1, 2, 2, 1, 1, 1], 12),
      ev('e-lk-3', 'w-5', '08:20', 'IMG9306', 'V-3', [1, 1, 1, 1, 2, 1, 1, 1], 9),
    ]);
    d.evaluationDrafts = [
      { id: 'nhap-lk-1', evaluationId: 'e-lk-9', woundId: 'w-4', patientId: 'p-3', doctorId: 'u-bs1', createdAt: D8 + 'T08:30:00.000Z', updatedAt: D8 + 'T08:35:00.000Z',
        imageId: 'IMG9304', visitId: 'V-3', draft: { size: 1, depth: 1 }, prefill: null, catalogVersion: 'dhyhn-pwat-2026-12-02' },
    ];
    const tpl = d.plans.find((x) => x.id === 'pl-1');
    d.plans = d.plans.filter((x) => x.patientId !== 'p-3').concat([
      { ...tpl, id: 'pl-lk-1', patientId: 'p-3', woundId: 'w-4', protocolId: 'pr-lk-1', version: 1, status: 'active', title: 'Phác đồ 01',
        phases: undefined, startDate: D8, endDate: '2026-12-22', timeWindow: { from: '08:30', to: '09:00' }, patientAckAt: undefined, supersededBy: undefined,
        editedAt: D8 + 'T03:00:00.000Z', reason: 'Lập phác đồ mới', statusLog: [], extensions: [] },
    ]);
    d.planDrafts = [{ id: 'pd-lk-1', patientId: 'p-3', woundId: 'w-3', doctorId: 'u-bs1', createdAt: D8 + 'T02:00:00.000Z', updatedAt: D8 + 'T02:10:00.000Z', form: {} }];
    d.reports = d.reports.filter((r) => r.patientId !== 'p-3').concat([{ id: 'r-lk-1', patientId: 'p-3', woundId: 'w-4', date: D8 + 'T10:00:00.000Z', kind: 'symptom', content: 'Gót chân trái hơi rát sau buổi chiếu.', painLevel: 4, handled: false }]);
    return d;
  `;
};
