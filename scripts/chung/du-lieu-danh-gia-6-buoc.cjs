// 14/12/2026: dữ liệu mô phỏng cho phiếu đánh giá 6 bước (ảnh trước/sau, kiểm thử), dựa trên du-lieu-vung-mo.cjs.
// BN003 (p-3), Gót chân trái VT02 (w-4): hai phiếu revPWAT cũ (e-lk-1, e-lk-2) và một phiếu theo mẫu của khoa cũ (e-khoa-1, 05/12/2026).
// IMG9303 (LK03): thêm đường bao bác sĩ khoanh, số đo dài rộng, diện tích xác nhận 3,6 cm² và hai vùng mô (mô hạt, giả mạc) chưa xác nhận,
// để bước Kích thước và Thành phần nền đọc từ Scan & Marking. VT01 (w-3) giữ nguyên.
const base = require('./du-lieu-vung-mo.cjs');
module.exports = function seedSource() {
  return base().replace(/return d;\s*$/, `
   {
    const outline = [[0.30, 0.30], [0.70, 0.28], [0.74, 0.62], [0.52, 0.74], [0.28, 0.64]];
    d.images = d.images.map((i) => i.id !== 'IMG9303' ? i : { ...i, areaCm2: 3.6, measureMethod: 'Thước đo trên vết thương', status: 'labeled', frameFit: 'within',
      target: { point: [0.5, 0.5], at: '2026-12-08T08:04:00.000Z', by: 'u-bs1' }, head: { deg: 0, source: 'doctor', at: '2026-12-08T08:04:00.000Z', by: 'u-bs1' },
      verification: { status: 'match', referenceAreaCm2: 3.6, referenceMethod: 'Thước đo trên vết thương', by: 'u-bs1', at: '2026-12-08T08:05:00.000Z' },
      label: { outline, outlineSource: 'manual', updatedAt: '2026-12-08T08:05:00.000Z', updatedBy: 'u-bs1' },
      dims: { lengthCm: 2.6, widthCm: 1.9, method: 'Thước đo trên vết thương' },
      tissue: { regions: [
        { id: 'R1', tissue: 'granulation', polygon: [[0.32, 0.32], [0.60, 0.31], [0.62, 0.58], [0.34, 0.60]] },
        { id: 'R2', tissue: 'slough', polygon: [[0.60, 0.33], [0.71, 0.32], [0.72, 0.58], [0.61, 0.58]] },
      ], version: 1, updatedAt: '2026-12-08T08:06:00.000Z', updatedBy: 'u-bs1', history: [] } });
    const e2 = d.evaluations.find((e) => e.id === 'e-lk-2');
    d.evaluations = d.evaluations.concat([{ ...e2, id: 'e-khoa-1', imageId: undefined, visitId: undefined, date: '2026-12-05', evaluatedAt: '2026-12-05T02:00:00.000Z', labels: undefined, snapshot: undefined, trend: 'insufficient',
      custom: { kind: 'dept-template', templateId: 'tpl-ngth-1', templateVersion: 2, templateName: 'Theo dõi vết mổ', departmentCode: 'K-NGTH',
        applied: [{ id: 'ngth-mep-mo', label: 'Tình trạng mép mổ', kind: 'choice' }, { id: 'ngth-do', label: 'Đỏ quanh vết mổ', kind: 'presence' }, { id: 'ngth-dau', label: 'Mức đau', kind: 'nrs' }],
        notInTemplate: [{ id: 'ngth-sung', label: 'Sưng' }],
        results: { 'ngth-mep-mo': { state: 'value', value: 'Hở một phần' }, 'ngth-do': { state: 'no_sign' }, 'ngth-dau': { state: 'value', value: 3 } },
        recordedBy: 'u-bs1', recordedAt: '2026-12-05T02:00:00.000Z' } }]);
   }
    return d;
  `);
};
