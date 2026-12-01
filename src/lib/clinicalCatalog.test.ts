// Chạy: node src/lib/clinicalCatalog.test.ts
// 01/12/2026 (demo ĐH Y Hà Nội, mục 9, 10): danh mục mã cố định, chọn một, chọn nhiều, nhãn loại trừ, không ép kết luận.
import assert from 'node:assert/strict';
import {
  ASSESSMENT_FIELD_LABEL, assessmentProblems, BODY_REGIONS, CAUSE_GROUPS, causeProblem, causeText, EXCLUSIVE, hasConflict, INFECTION_SIGNS,
  locationProblem, locationText, PERIWOUND_SIGNS, SEVERITY_LEVELS, TISSUE_TYPES, toggleMulti, toLabels, type AssessmentDraft,
} from './clinicalCatalog.ts';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('ok', name); };

const full: AssessmentDraft = {
  severity: 'moderate', tissue: ['granulation', 'slough'], exudate: 'low', infection: ['redness'], periwound: ['erythema'],
  pain: 3, progress: 'insufficient', followUp: 'continue', symptomSource: 'doctor_exam', reviewDate: 'undetermined', visibleToPatient: false,
};

t('CAT-01 mã trong mỗi danh mục là duy nhất', () => {
  const lists = [SEVERITY_LEVELS, TISSUE_TYPES, INFECTION_SIGNS, PERIWOUND_SIGNS, BODY_REGIONS, CAUSE_GROUPS];
  for (const l of lists) assert.equal(new Set(l.map((o) => o.code)).size, l.length);
  const sites = BODY_REGIONS.flatMap((r) => r.sites.map((s) => s.code));
  assert.equal(new Set(sites).size, sites.length);
  const subs = CAUSE_GROUPS.flatMap((g) => g.subtypes.map((s) => s.code));
  assert.equal(new Set(subs).size, subs.length);
});
t('CAT-02 danh mục vị trí đủ 5 vùng, 24 vị trí; nguyên nhân 8 nhóm', () => {
  assert.equal(BODY_REGIONS.length, 5);
  assert.equal(BODY_REGIONS.flatMap((r) => r.sites).length, 24);
  assert.equal(CAUSE_GROUPS.length, 8);
});
t('CAT-03 chọn nhãn loại trừ bỏ các nhãn khác; chọn nhãn thường bỏ nhãn loại trừ', () => {
  assert.deepEqual(toggleMulti(['redness', 'swelling'], 'none_observed', EXCLUSIVE.infection), ['none_observed']);
  assert.deepEqual(toggleMulti(['none_observed'], 'redness', EXCLUSIVE.infection), ['redness']);
  assert.deepEqual(toggleMulti(['not_assessed'], 'none_observed', EXCLUSIVE.infection), ['none_observed']);
  assert.deepEqual(toggleMulti(['granulation'], 'slough', EXCLUSIVE.tissue), ['granulation', 'slough']);
  assert.deepEqual(toggleMulti(['granulation', 'slough'], 'slough', EXCLUSIVE.tissue), ['granulation']);
  assert.deepEqual(toggleMulti(['erythema'], 'normal', EXCLUSIVE.periwound), ['normal']);
});
t('CAT-04 nhãn mâu thuẫn bị báo lỗi khi kiểm (kể cả dữ liệu không đi qua toggleMulti)', () => {
  assert.ok(hasConflict(['redness', 'none_observed'], EXCLUSIVE.infection));
  const p = assessmentProblems({ ...full, infection: ['redness', 'none_observed'] }, '2026-12-01');
  assert.deepEqual(p.map((x) => x.field), ['infection']);
  const q = assessmentProblems({ ...full, periwound: ['normal', 'maceration'] }, '2026-12-01');
  assert.deepEqual(q.map((x) => x.field), ['periwound']);
});
t('CAT-05 bản nháp trống báo thiếu mọi trường, không chọn sẵn thay bác sĩ', () => {
  const p = assessmentProblems({}, '2026-12-01');
  assert.equal(p.length, Object.keys(ASSESSMENT_FIELD_LABEL).length);
});
t('CAT-06 đủ trường thì hợp lệ; toLabels gắn phiên bản danh mục', () => {
  assert.deepEqual(assessmentProblems(full, '2026-12-01'), []);
  const l = toLabels(full, '2026-12-01');
  assert.equal(l.catalogVersion.length > 0, true);
  assert.throws(() => toLabels({ ...full, severity: undefined }, '2026-12-01'));
});
t('CAT-07 đau 0..10 hoặc Không đánh giá được; mã lạ bị từ chối', () => {
  assert.deepEqual(assessmentProblems({ ...full, pain: 0 }, '2026-12-01'), []);
  assert.deepEqual(assessmentProblems({ ...full, pain: 'not_assessable' }, '2026-12-01'), []);
  assert.equal(assessmentProblems({ ...full, pain: 11 }, '2026-12-01')[0].field, 'pain');
  assert.equal(assessmentProblems({ ...full, pain: 2.5 }, '2026-12-01')[0].field, 'pain');
  assert.equal(assessmentProblems({ ...full, severity: 'critical' as never }, '2026-12-01')[0].field, 'severity');
  assert.equal(assessmentProblems({ ...full, tissue: ['bone' as never] }, '2026-12-01')[0].field, 'tissue');
});
t('CAT-08 không có lần trước thì tiến triển chỉ là Chưa đủ thông tin', () => {
  assert.equal(assessmentProblems({ ...full, progress: 'improving' }, '2026-12-01', { hasPrevious: false })[0].field, 'progress');
  assert.deepEqual(assessmentProblems({ ...full, progress: 'improving' }, '2026-12-01', { hasPrevious: true }), []);
});
t('CAT-09 ngày tái đánh giá: hôm nay trở đi hoặc Chưa xác định', () => {
  assert.deepEqual(assessmentProblems({ ...full, reviewDate: '2026-12-05' }, '2026-12-01'), []);
  assert.equal(assessmentProblems({ ...full, reviewDate: '2026-11-30' }, '2026-12-01')[0].field, 'reviewDate');
  assert.equal(assessmentProblems({ ...full, reviewDate: '05/12/2026' }, '2026-12-01')[0].field, 'reviewDate');
});
t('CAT-10 vị trí ba cấp và câu hiển thị', () => {
  assert.equal(locationProblem({ region: 'lower_limb', site: 'heel', side: 'right' }), null);
  assert.ok(locationProblem({ region: 'lower_limb', site: 'face', side: 'right' }));
  assert.ok(locationProblem({ region: 'lower_limb', site: 'heel' }));
  assert.equal(locationText({ region: 'lower_limb', site: 'heel', side: 'right' }), 'Chi dưới · Gót chân · Phải');
  assert.equal(locationText({ region: 'trunk', site: 'sacrococcygeal', side: 'not_applicable' }), 'Thân mình · Vùng cùng cụt');
});
t('CAT-11 nguyên nhân: nhóm, loại chi tiết thuộc nhóm, trạng thái xác nhận', () => {
  assert.equal(causeProblem({ group: 'pressure', subtype: 'pressure_shear', confirmation: 'suspected' }), null);
  assert.equal(causeProblem({ group: 'unknown_cause', subtype: null, confirmation: 'insufficient' }), null);
  assert.ok(causeProblem({ group: 'pressure', subtype: 'venous', confirmation: 'suspected' }));
  assert.ok(causeProblem({ group: 'pressure', subtype: null, confirmation: 'suspected' }));
  assert.ok(causeProblem({ group: 'burn', subtype: 'thermal_burn' }));
  assert.equal(causeText({ group: 'burn', subtype: 'thermal_burn', confirmation: 'confirmed' }), 'Bỏng · Bỏng nhiệt (đã xác định)');
});

console.log(`clinicalCatalog: ${n}/${n} đạt`);
