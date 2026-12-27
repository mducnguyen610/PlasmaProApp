// Dữ liệu mô phỏng cho "gán vùng mô" và hồ sơ vết ba tab (ảnh trước/sau, kiểm thử), dựa trên du-lieu-ho-so-luot-kham.cjs.
// BN003 (p-3), Gót chân trái VT02 (w-4): LK02 08/12/2026 08:30 (IMG9301, 4,1 cm²), LK03 08/12/2026 15:00 (IMG9303, chưa đo),
// mỗi lượt một ảnh và một phiếu revPWAT đã hoàn tất (08:30: 15/32, 15:00: 12/32, nhãn lâm sàng khác nhau), và một ảnh bệnh nhân tự chụp
// tại nhà mới hơn (IMG9309, 09/12/2026 08:00 = 01:00Z). VT01 (w-3) có hai ảnh cùng lượt LK01 (dữ liệu lịch sử, không tự xóa).
// Giờ Việt Nam = UTC+7.
const base = require('./du-lieu-ho-so-luot-kham.cjs');
module.exports = function seedSource() {
  return base().replace(
    /return d;\s*$/,
    `
   {
    const keep = d.images.filter((i) => i.patientId !== 'p-3' || !['IMG9302', 'IMG9304', 'IMG9308'].includes(i.id));
    const tplV = keep.find((i) => i.id === 'IMG9301');
    d.images = keep.map((i) => i.id === 'IMG9303' ? { ...i, areaCm2: null, status: 'unlabeled', measureMethod: undefined } : i).concat([
      { ...tplV, id: 'IMG9309', woundId: 'w-4', visitId: undefined, captureDate: '2026-12-09', uploadDate: '2026-12-09', capturedAt: '2026-12-09T01:00:00.000Z',
        source: 'patient', uploadedBy: 'u-bn3', demoAsset: 3, areaCm2: null, status: 'unlabeled', measureMethod: undefined, label: undefined, labelHistory: [],
        send: { state: 'saved_local', attempts: 1, lastTryAt: '2026-12-09T01:02:00.000Z' } },
      { ...tplV, id: 'IMG9310', woundId: 'w-3', visitId: 'V-1', captureDate: '2026-12-01', uploadDate: '2026-12-01', demoAsset: 5, areaCm2: null, status: 'unlabeled', measureMethod: undefined },
      { ...tplV, id: 'IMG9311', woundId: 'w-3', visitId: 'V-1', captureDate: '2026-12-01', uploadDate: '2026-12-01', demoAsset: 6, areaCm2: null, status: 'unlabeled', measureMethod: undefined },
    ]);
    if (!d.accounts.some((a) => a.id === 'u-bn3')) d.accounts = d.accounts.concat([{ id: 'u-bn3', role: 'patient', name: 'BN003', username: 'benhnhan3', locked: false, patientId: 'p-3', passwordHash: 'da-kich-hoat' }]);
    d.patients = d.patients.map((x) => x.id === 'p-3' ? { ...x, researchConsent: true, consentDate: '2026-12-01' } : x);
    const e2 = d.evaluations.find((e) => e.id === 'e-lk-2');
    const pw = (s, total) => ({ ...e2.labels.pwat, scores: s, totalScore: total });
    const sc = (a) => ({ size: a[0], depth: a[1], necroticTissueType: a[2], necroticTissueAmount: a[3], granulationTissueType: a[4], granulationTissueAmount: a[5], edges: a[6], periwoundSkinViability: a[7] });
    d.evaluations = d.evaluations.filter((e) => e.woundId !== 'w-4').concat([
      { ...e2, id: 'e-lk-1', imageId: 'IMG9301', visitId: 'V-2', evaluatedAt: '2026-12-08T01:40:00.000Z',
        labels: { ...e2.labels, pwat: pw(sc([2, 2, 2, 2, 2, 2, 2, 1]), 15), exudate: 'medium', infection: ['redness', 'swelling'], pain: 5, progress: 'insufficient' } },
      { ...e2, id: 'e-lk-2', imageId: 'IMG9303', visitId: 'V-3', evaluatedAt: '2026-12-08T08:15:00.000Z',
        labels: { ...e2.labels, pwat: pw(sc([2, 2, 1, 2, 2, 1, 1, 1]), 12), exudate: 'low', infection: ['none_observed'], pain: 3, progress: 'improving' } },
    ]);
    d.evaluations = d.evaluations.map((e) => e.labels && Array.isArray(e.labels.infection) && e.labels.infection.includes('none') ? { ...e, labels: { ...e.labels, infection: ['none_observed'] } } : e);
    d.evaluationDrafts = [];
   }
    return d;
  `,
  );
};
