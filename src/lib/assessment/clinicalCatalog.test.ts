// Chạy: node src/lib/assessment/clinicalCatalog.test.ts
// Danh mục mã cố định, chọn một, chọn nhiều, nhãn loại trừ, không ép kết luận.
import assert from 'node:assert/strict';
import {
  ASSESSMENT_FIELD_LABEL,
  assessmentProblems,
  BODY_REGIONS,
  CATALOG_VERSION,
  CAUSE_GROUPS,
  causeProblem,
  causeText,
  draftFromLabels,
  evaluationBadge,
  evaluationLine,
  EXCLUSIVE,
  hasConflict,
  INFECTION_SIGNS,
  labelRows,
  labelsProblems,
  LEGACY_CATALOG_VERSION,
  locationProblem,
  locationText,
  PERIWOUND_SIGNS,
  SEVERITY_LEVELS,
  SKIN_OPTIONS,
  TISSUE_TYPES,
  toggleMulti,
  toLabels,
  type AssessmentDraft,
  type AssessmentLabels,
} from './clinicalCatalog.ts';

let n = 0;
const t = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log('ok', name);
};

const full: AssessmentDraft = {
  size: 2,
  depth: 1,
  necroticTissueType: 2,
  necroticTissueAmount: 1,
  granulationTissueType: 2,
  granulationTissueAmount: 3,
  edges: 2,
  periwoundSkinViability: ['erythema', 'edema'],
  exudate: 'low',
  infection: ['redness'],
  pain: 3,
  progress: 'insufficient',
  followUp: 'continue',
  symptomSource: 'doctor_exam',
  reviewDate: 'undetermined',
  visibleToPatient: false,
};

t('CAT-01 mã trong mỗi danh mục là duy nhất', () => {
  const lists = [
    SEVERITY_LEVELS,
    TISSUE_TYPES,
    INFECTION_SIGNS,
    PERIWOUND_SIGNS,
    BODY_REGIONS,
    CAUSE_GROUPS,
    SKIN_OPTIONS,
  ];
  for (const l of lists) assert.equal(new Set(l.map((o) => o.code)).size, l.length);
  const sites = BODY_REGIONS.flatMap((r) => r.sites.map((s) => s.code));
  assert.equal(new Set(sites).size, sites.length);
  const subs = CAUSE_GROUPS.flatMap((g) => g.subtypes.map((s) => s.code));
  assert.equal(new Set(subs).size, subs.length);
});
t(
  'CAT-02 danh mục vị trí đủ 5 vùng, 47 vị trí (15/12/2026: thêm 15 mã; 28/12/2026: thêm 8; giữ đủ 24 mã cũ); nguyên nhân 8 nhóm',
  () => {
    assert.equal(BODY_REGIONS.length, 5);
    assert.equal(BODY_REGIONS.flatMap((r) => r.sites).length, 47);
    const old = [
      'head',
      'face',
      'neck',
      'chest',
      'abdomen',
      'back',
      'buttock',
      'sacrococcygeal',
      'shoulder',
      'upper_arm',
      'elbow',
      'forearm',
      'wrist',
      'hand',
      'finger',
      'thigh',
      'knee',
      'lower_leg',
      'ankle',
      'heel',
      'foot',
      'toe',
      'other_site',
      'unknown_site',
    ];
    const all = BODY_REGIONS.flatMap((r) => r.sites.map((s) => s.code as string));
    for (const c of old) assert.ok(all.includes(c), c);
    assert.equal(CAUSE_GROUPS.length, 8);
  },
);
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
  assert.deepEqual(
    p.map((x) => x.field),
    ['infection'],
  );
  const q = assessmentProblems({ ...full, periwoundSkinViability: ['none', 'maceration'] }, '2026-12-01');
  assert.deepEqual(
    q.map((x) => x.field),
    ['periwoundSkinViability'],
  );
  const r = assessmentProblems({ ...full, periwoundSkinViability: ['not_assessed', 'none'] }, '2026-12-01');
  assert.deepEqual(
    r.map((x) => x.field),
    ['periwoundSkinViability'],
  );
});
t('CAT-05 bản nháp trống báo thiếu mọi trường, không chọn sẵn thay bác sĩ', () => {
  const p = assessmentProblems({}, '2026-12-01');
  assert.equal(p.length, Object.keys(ASSESSMENT_FIELD_LABEL).length);
});
t('CAT-06 đủ trường thì hợp lệ; toLabels gắn phiên bản danh mục', () => {
  assert.deepEqual(assessmentProblems(full, '2026-12-01'), []);
  const l = toLabels(full, '2026-12-01');
  assert.equal(l.catalogVersion, CATALOG_VERSION);
  assert.notEqual(CATALOG_VERSION, LEGACY_CATALOG_VERSION);
  assert.throws(() => toLabels({ ...full, size: undefined }, '2026-12-01'));
  // Bản ghi mới không có trường của danh mục cũ.
  assert.equal('severity' in l, false);
  assert.equal('tissue' in l, false);
  assert.equal('periwound' in l, false);
});
t('CAT-07 đau 0..10 hoặc Không đánh giá được; mã lạ bị từ chối', () => {
  assert.deepEqual(assessmentProblems({ ...full, pain: 0 }, '2026-12-01'), []);
  assert.deepEqual(assessmentProblems({ ...full, pain: 'not_assessable' }, '2026-12-01'), []);
  assert.equal(assessmentProblems({ ...full, pain: 11 }, '2026-12-01')[0].field, 'pain');
  assert.equal(assessmentProblems({ ...full, pain: 2.5 }, '2026-12-01')[0].field, 'pain');
  assert.equal(assessmentProblems({ ...full, size: 5 as never }, '2026-12-01')[0].field, 'size');
  assert.equal(assessmentProblems({ ...full, depth: 1.5 as never }, '2026-12-01')[0].field, 'depth');
  assert.equal(
    assessmentProblems({ ...full, periwoundSkinViability: ['bone' as never] }, '2026-12-01')[0].field,
    'periwoundSkinViability',
  );
});
t('CAT-08 không có lần trước thì tiến triển chỉ là Chưa đủ thông tin', () => {
  assert.equal(
    assessmentProblems({ ...full, progress: 'improving' }, '2026-12-01', { hasPrevious: false })[0].field,
    'progress',
  );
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
  assert.equal(
    locationText({ region: 'trunk', site: 'sacrococcygeal', side: 'not_applicable' }),
    'Thân mình · Vùng cùng cụt',
  );
});
t('CAT-11 nguyên nhân: nhóm, loại chi tiết thuộc nhóm, trạng thái xác nhận', () => {
  assert.equal(causeProblem({ group: 'pressure', subtype: 'pressure_shear', confirmation: 'suspected' }), null);
  assert.equal(causeProblem({ group: 'unknown_cause', subtype: null, confirmation: 'insufficient' }), null);
  assert.ok(causeProblem({ group: 'pressure', subtype: 'venous', confirmation: 'suspected' }));
  assert.ok(causeProblem({ group: 'pressure', subtype: null, confirmation: 'suspected' }));
  assert.equal(causeProblem({ group: 'burn', subtype: 'thermal_burn' }), null);
  assert.equal(causeProblem({ group: 'unknown_cause', subtype: null }), null);
  assert.ok(causeProblem({ group: 'burn', subtype: null }));
  assert.equal(
    causeText({ group: 'burn', subtype: 'thermal_burn', confirmation: 'confirmed' }),
    'Bỏng · Bỏng nhiệt (đã xác định)',
  );
});

t('CAT-12 revPWAT: 16 bước theo thứ tự 8 PWAT, 5 lâm sàng, 3 kế hoạch; lỗi trả theo đúng thứ tự', () => {
  const p = assessmentProblems({}, '2026-12-01').map((x) => x.field);
  assert.deepEqual(p, [
    'size',
    'depth',
    'necroticTissueType',
    'necroticTissueAmount',
    'granulationTissueType',
    'granulationTissueAmount',
    'edges',
    'periwoundSkinViability',
    'exudate',
    'infection',
    'pain',
    'progress',
    'symptomSource',
    'followUp',
    'reviewDate',
    'visibleToPatient',
  ]);
});
t('CAT-13 "Chưa đủ thông tin để chấm" lưu null, tổng null; khác 0', () => {
  const l = toLabels({ ...full, edges: 'na' }, '2026-12-01');
  assert.equal(l.pwat!.scores.edges, null);
  assert.equal(l.pwat!.totalScore, null);
  assert.equal(l.pwat!.status, 'incomplete');
  const z = toLabels({ ...full, edges: 0 }, '2026-12-01');
  assert.equal(z.pwat!.scores.edges, 0);
  assert.equal(typeof z.pwat!.totalScore, 'number');
  const s = toLabels({ ...full, periwoundSkinViability: ['not_assessed'] }, '2026-12-01');
  assert.equal(s.pwat!.scores.periwoundSkinViability, null);
  const n0 = toLabels({ ...full, periwoundSkinViability: ['none'] }, '2026-12-01');
  assert.equal(n0.pwat!.scores.periwoundSkinViability, 0);
});
t('CAT-14 tổng = 8 điểm thành phần (2+1+2+1+2+3+2+2 = 15); hiển thị "15/32"', () => {
  const l = toLabels(full, '2026-12-01');
  assert.equal(l.pwat!.totalScore, 15);
  assert.equal(labelRows(l, (d) => d)[0].value, '15/32');
  assert.match(evaluationLine(l), /^PWAT 15\/32/);
  assert.equal(evaluationBadge(l, undefined), 'PWAT 15/32');
  assert.equal(
    evaluationBadge(toLabels({ ...full, depth: 'na' }, '2026-12-01'), undefined),
    'PWAT Chưa đủ dữ liệu · 7/8 tiêu chí',
  );
});
t('CAT-15 đọc lại bản ghi đã lưu thành bản nháp giữ nguyên lựa chọn (Xem lại, Chi tiết ảnh dùng chung)', () => {
  for (const d of [
    full,
    { ...full, depth: 'na' as const },
    { ...full, periwoundSkinViability: ['none' as const] },
    { ...full, periwoundSkinViability: ['not_assessed' as const] },
  ]) {
    const l = toLabels(d, '2026-12-01');
    const back = draftFromLabels(l as AssessmentLabels & { pwat: NonNullable<AssessmentLabels['pwat']> });
    assert.deepEqual(toLabels(back, '2026-12-01'), l);
  }
});
t(
  'CAT-16 bản ghi danh mục cũ vẫn đọc được, ghi rõ danh mục cũ, không bị chuyển đổi; kho từ chối lưu mới theo thang cũ',
  () => {
    const old: AssessmentLabels = {
      catalogVersion: LEGACY_CATALOG_VERSION,
      severity: 'moderate',
      tissue: ['granulation'],
      exudate: 'low',
      infection: ['none_observed'],
      periwound: ['normal'],
      pain: 2,
      progress: 'insufficient',
      followUp: 'continue',
      symptomSource: 'doctor_exam',
      reviewDate: 'undetermined',
      visibleToPatient: false,
    };
    const rows = labelRows(old, (d) => d);
    assert.equal(rows[0].value, 'Danh mục cũ (trước revPWAT)');
    assert.ok(rows.some((r) => r.label === 'Mức độ' && r.value === 'Trung bình'));
    assert.match(evaluationLine(old), /^Danh mục cũ · Trung bình/);
    assert.equal(evaluationBadge(old, undefined), 'Trung bình (thang cũ)');
    assert.equal(evaluationBadge(undefined, 'severe'), 'Nặng (thang cũ)');
    assert.ok(labelsProblems(old, '2026-12-01').length > 0);
    assert.deepEqual(labelsProblems(toLabels(full, '2026-12-01'), '2026-12-01'), []);
  },
);

console.log(`clinicalCatalog: ${n}/${n} đạt`);
