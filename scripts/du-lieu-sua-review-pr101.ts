// 16/12/2026 (review PR 101): dữ liệu cho kiểm thử web và ảnh trước/sau khi sửa lỗi review.
// Đọc AppData (JSON, đã nạp dữ liệu mẫu du-lieu-ho-so-vet.cjs) từ stdin, ghi AppData đã thêm vào stdout.
// Dùng chính các hàm nghiệp vụ của ứng dụng (lib) để tạo phiếu đánh giá và phản hồi khảo sát, không ghi tay cấu trúc phiếu.
// Thêm:
// - VT02 (w-4) của BN003: một ảnh cũ 10 cm² (7 ngày trước) và bộ ảnh CS-R1 ở lần khám LK03 hôm nay: 3 ảnh, ảnh đại diện
//   IMG9121 đã đo 8 cm² (đường viền, kiểm chứng bằng thước, vùng mô), IMG9122 và IMG9123 là ảnh hỗ trợ chưa đo.
// - Một phiếu đánh giá V1.0 của bác sĩ bacsi (u-bs1) trên ảnh đại diện, gắn với bộ ảnh.
// - Một phiếu V1.0 của bacsi2 (u-bs2, khoa khác) để bác sĩ này đủ điều kiện khảo sát nhưng chưa gửi.
// - Phản hồi khảo sát đã gửi (lần 1) của bacsi cho đợt mặc định.
// Chạy: node scripts/du-lieu-sua-review-pr101.ts < du-lieu.json > du-lieu-moi.json
// @ts-ignore TS5097: Node chạy trực tiếp tệp .ts nên cần đuôi .ts
import * as CA from '../src/lib/criteriaAssessment.ts';
// @ts-ignore TS5097
import { currentCatalog } from '../src/lib/criteriaCatalog.ts';
// @ts-ignore TS5097
import { applySubmitResponse, DEFAULT_CAMPAIGN_ID, LIKERT_ITEMS, newResponse, surveyCriteria, type SurveyResponse } from '../src/lib/criteriaSurvey.ts';
// @ts-ignore TS5097
import type { AppData, CaptureSet, Evaluation, WoundImage } from '../src/lib/types.ts';

type P = [number, number];
const sq = (x: number, y: number, s: number): P[] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
const T = '2026-12-10';
const NOW = '2026-12-10T09:05:00.000Z';

let raw = '';
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  let d = JSON.parse(raw) as AppData;
  const doc = d.accounts.find((a) => a.username === 'bacsi')!;
  const doc2 = d.accounts.find((a) => a.username === 'bacsi2')!;
  const img = (id: string, seq: number | null, x: Partial<WoundImage>): WoundImage => ({
    id, woundId: 'w-4', patientId: 'p-3', uri: null, demoAsset: 2, ext: 'jpg', filename: `${id}.jpg`, captureDate: T, uploadDate: T, uploadedBy: doc.id,
    source: 'doctor', areaCm2: null, status: 'unlabeled', history: [], visitId: 'V-N',
    ...(seq ? { captureSetId: 'CS-R1', setSeq: seq, setRole: seq === 1 ? 'representative' : 'supporting' } : {}), ...x,
  } as WoundImage);
  const measured = (area: number): Partial<WoundImage> => ({
    areaCm2: area, measureMethod: 'Thước giấy', status: 'labeled', frameFit: 'within',
    verification: { status: 'match', referenceAreaCm2: area, referenceMethod: 'Thước giấy', by: doc.id, at: NOW },
    label: { outline: sq(0.3, 0.3, 0.38), outlineSource: 'manual', quality: 'pass', updatedAt: NOW, updatedBy: doc.id },
    dims: { lengthCm: 3.4, widthCm: 2.6, method: 'Thước giấy' },
    tissue: { regions: [{ id: 'R1', tissue: 'granulation', polygon: sq(0.3, 0.3, 0.38) }], version: 1, confirmedVersion: 1, updatedAt: NOW, updatedBy: doc.id },
  } as Partial<WoundImage>);
  d.images = d.images.filter((i) => i.woundId !== 'w-4').concat([
    img('IMG9120', null, { ...measured(10), captureDate: '2026-12-03', uploadDate: '2026-12-03', visitId: undefined, demoAsset: 2 }),
    img('IMG9121', 1, { ...measured(8), demoAsset: 2 }),
    img('IMG9122', 2, { demoAsset: 3 }),
    img('IMG9123', 3, { demoAsset: 1 }),
  ]);
  d.visits = [...(d.visits ?? []).filter((v) => v.id !== 'V-N'), { id: 'V-N', patientId: 'p-3', code: 'LK03', startedAt: T + 'T09:00:00.000Z', startedBy: doc.id }];
  const set: CaptureSet = { id: 'CS-R1', patientId: 'p-3', woundId: 'w-4', visitId: 'V-N', doctorId: doc.id, imageIds: ['IMG9121', 'IMG9122', 'IMG9123'], representativeImageId: 'IMG9121', status: 'complete', createdAt: NOW, updatedAt: NOW };
  d.captureSets = [...(d.captureSets ?? []).filter((s) => s.id !== 'CS-R1'), set];
  d.evaluations = d.evaluations.filter((e) => e.woundId !== 'w-4');

  const cat = currentCatalog(d);
  const crit = (id: string) => cat.criteria.find((c) => c.id === id)!;
  const rep = d.images.find((i) => i.id === 'IMG9121')!;
  const draft: CA.CriteriaDraft = {
    version: cat.version, step: 3, symptomSource: 'doctor_exam', followUp: 'continue', reviewDate: 'undetermined', visibleToPatient: false,
    ack: { measure: CA.measureVersionOf(rep), tissue: CA.tissueVersionOf(rep) },
    entries: {
      'size-edge': CA.entryFor(crit('size-edge'), 'attached'), 'bed-necrotic-pct': { status: 'no_sign', value: null },
      'exu-amount': CA.entryFor(crit('exu-amount'), 'none'), 'peri-skin': CA.entryFor(crit('peri-skin'), ['intact']),
      'sym-pain': CA.entryFor(crit('sym-pain'), 2), 'sym-infection': CA.entryFor(crit('sym-infection'), ['none_observed']),
    },
  };
  const s = CA.applySaveCriteriaDraft(d, { woundId: 'w-4', criteria: draft, imageId: 'IMG9121', visitId: 'V-N' }, { actor: doc, now: NOW, ids: { draftId: 'D-R1', evaluationId: 'E-R1' } });
  d = CA.applyFinalizeCriteria(s.data, s.draftId, { actor: doc, now: NOW, today: T }).data;

  // Phiếu V1.0 của bacsi2 (bệnh nhân của bác sĩ này không cần ảnh: tính điều kiện khảo sát theo phiếu đã hoàn thành).
  const e2: Evaluation = { id: 'E-R2', woundId: 'w-1', patientId: 'p-1', doctorId: doc2.id, date: '2026-12-09', evaluatedAt: '2026-12-09T03:00:00.000Z', trend: 'stable',
    criteria: { catalogVersion: cat.version, results: [], confirmedBy: doc2.id, confirmedAt: '2026-12-09T03:00:00.000Z' } } as unknown as Evaluation;
  d.evaluations = [...d.evaluations.filter((e) => e.id !== 'E-R2'), e2];

  // Phản hồi khảo sát đã gửi của bacsi: giữ cốt lõi, giữ bổ sung, đồng ý mức 4.
  const camp = (d.surveyCampaigns ?? []).find((c) => c.id === DEFAULT_CAMPAIGN_ID)!;
  const r: SurveyResponse = newResponse({ id: 'KS-R1', campaign: camp, doctor: doc, now: '2026-12-10T08:00:00.000Z' });
  r.partA = { departmentId: doc.departmentCode ?? null, woundGroups: ['trauma', 'surgical'], localScale: null };
  for (const c of surveyCriteria(cat, 'core')) r.criteria[c.id] = { placement: 'keep_core' };
  for (const c of surveyCriteria(cat, 'extra')) r.criteria[c.id] = { placement: 'keep_extra' };
  for (const it of LIKERT_ITEMS) r.likert[it.id] = 4;
  d = applySubmitResponse(d, r, { actor: doc, now: '2026-12-10T08:10:00.000Z' });
  process.stdout.write(JSON.stringify(d));
});
