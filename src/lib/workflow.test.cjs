/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const cache = {};
function load(file) {
  const full = path.resolve(__dirname, file.replace(/\.ts$/, '') + '.ts');
  if (cache[full]) return cache[full];
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(full, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('require', 'module', 'exports', code)(
    (name) => load(path.resolve(path.dirname(full), name)),
    mod,
    mod.exports,
  );
  cache[full] = mod.exports;
  return mod.exports;
}
const { latestEvaluation, patientSeverity, canManagePatient } = load('access');
// Giai đoạn B (CN2): tập huấn luyện lấy ảnh đã xác nhận nhãn (trainingImages), thay researchImages (ảnh đã nhập diện tích và bấm chia sẻ).
const { trainingImages } = load('images/imageLabel');
const { researchCsv, researchCaptureMetadata, researchLabels, ageGroup } = load('research/research');
const doctor = { id: 'd1', role: 'doctor', researchAccess: true, locked: false };
const tech = { id: 't1', role: 'admin', researchAccess: true, locked: false };
const patient = { id: 'u1', role: 'patient', locked: false };
const p = {
  id: 'p1',
  code: 'BN001',
  researchCode: 'RS-A1B2',
  name: 'PRIVATE_NAME',
  phone: 'PRIVATE_PHONE',
  birthYear: 1980,
  doctorId: doctor.id,
  researchConsent: true,
};
const label = {
  imageType: 'follow_up',
  outline: [
    [0.1, 0.1],
    [0.5, 0.1],
    [0.5, 0.5],
  ],
  outlineSource: 'ai',
  traits: {
    granulation: { level: 'medium' },
    necrosis: { level: 'none' },
    exudate: { level: 'low', note: 'PRIVATE_NOTE' },
    periwound: { level: 'none' },
    infection: { level: 'none' },
  },
  note: 'PRIVATE_NOTE',
  confidence: 'certain',
  quality: 'pass',
  confirmedAt: 'PRIVATE_TIME',
  confirmedBy: 'PRIVATE_DOCTOR',
  updatedBy: 'PRIVATE_DOCTOR',
};
const image = {
  id: 'IMG0001',
  patientId: p.id,
  woundId: 'w1',
  source: 'doctor',
  status: 'labeled',
  areaCm2: 12.5,
  ext: 'png',
  filename: 'old.png',
  captureDate: '2026-10-12',
  uploadDate: '2026-10-12',
  label,
};
const data = {
  patients: [p],
  accounts: [doctor, tech, patient],
  images: [image],
  wounds: [{ id: 'w1', patientId: p.id, code: 'VT01', status: 'active', startDate: '2026-10-01' }],
  evaluations: [],
  sessions: [],
};
assert.equal(canManagePatient(doctor, p), true);
assert.equal(canManagePatient({ ...doctor, id: 'other' }, p), false);
assert.equal(canManagePatient(patient, p), false);
assert.equal(trainingImages(data, tech).length, 1);
// Chỉ quản trị có quyền nghiên cứu mới xuất; bác sĩ không xuất tập huấn luyện.
for (const actor of [
  null,
  patient,
  doctor,
  { ...tech, locked: true },
  { ...tech, pendingApproval: true },
  { ...tech, researchAccess: false },
])
  assert.equal(trainingImages(data, actor).length, 0);
for (const patch of [
  { status: 'excluded' },
  { label: { ...label, confirmedAt: undefined } },
  { label: { ...label, quality: 'fail', qualityReason: 'Mờ' } },
  { label: undefined },
])
  assert.equal(trainingImages({ ...data, images: [{ ...image, ...patch }] }, tech).length, 0);
assert.equal(trainingImages({ ...data, images: [{ ...image, areaCm2: null }] }, tech).length, 1, 'không cần diện tích');
assert.equal(
  trainingImages({ ...data, images: [{ ...image, source: 'patient' }] }, tech).length,
  1,
  'ảnh bệnh nhân chụp đã xác nhận cũng vào',
);
assert.equal(trainingImages({ ...data, patients: [{ ...p, researchConsent: false }] }, tech).length, 0);
const two = { ...data, images: [image, { ...image, id: 'IMG0002', captureDate: '2026-10-20' }] };
const csv = researchCsv(two, two.images);
const labels = JSON.stringify(researchLabels(two, two.images));
const capture = {
  imageSource: 'gallery',
  width: 640,
  height: 480,
  roi: { x: 0.15, y: 0.15, width: 0.7, height: 0.7 },
  roiCoordinates: 'saved_image_normalized',
  quality: {
    profileId: 'experimental',
    profileValidated: false,
    lighting: 'unknown',
    sharpness: 'warn',
    metrics: null,
  },
  visualReview: { framing: true, lighting: false, sharpness: false, reviewedAt: 'PRIVATE_TIME' },
  manualReference: { confirmedBy: 'PRIVATE_DOCTOR', method: 'PRIVATE_NAME' },
  capabilities: { model: 'PRIVATE_DEVICE' },
  sessionId: 'PRIVATE_SESSION',
  capturedAt: 'PRIVATE_TIME',
};
const metadata = JSON.stringify(researchCaptureMetadata([{ ...image, capture }]));
{
  const color = {
    version: 'plasma15-srgb-1',
    status: 'estimated',
    validated: false,
    samples: [[]],
    rmse: 0.8,
    matrix: [
      [1, 0, 0, 0],
      [0, 1.03, 0, 0],
      [0, 0, 1.2, 0],
    ],
    extra: 'PRIVATE_NOTE',
  };
  const im = { ...image, capture: { ...capture, framing: { mode: 'standard', whole: true, stamps: [], color } } };
  const meta = researchCaptureMetadata([im])[0].capture.color_calibration;
  assert.deepEqual(meta.matrix_3x4, color.matrix);
  assert.deepEqual(researchLabels(data, [im])[0].color_calibration, meta);
  assert.ok(!JSON.stringify(meta).includes('PRIVATE_NOTE'));
  assert.equal(JSON.parse(metadata)[0].capture.color_calibration, null);
}
for (const privateValue of ['PRIVATE_TIME', 'PRIVATE_DOCTOR', 'PRIVATE_NAME', 'PRIVATE_DEVICE', 'PRIVATE_SESSION'])
  assert.equal(metadata.includes(privateValue), false);
assert.equal(JSON.parse(metadata)[0].automatic_area_cm2, null);
assert.equal(JSON.parse(metadata)[0].area_reference_cm2, 12.5);
for (const forbidden of [
  p.name,
  p.phone,
  p.code,
  String(p.birthYear),
  image.captureDate,
  'PRIVATE_NOTE',
  'PRIVATE_TIME',
  'PRIVATE_DOCTOR',
]) {
  assert.equal(csv.includes(forbidden), false, forbidden);
  assert.equal(labels.includes(forbidden), false, forbidden);
}
assert.match(csv, /RS-A1B2_VT01_IMG0001_area_12.5_cm2.png/);
const rows = csv
  .trim()
  .split('\n')
  .map((r) => r.split(','));
const col = (name) => rows[0].indexOf(name);
assert.equal(rows[1][col('split')], rows[2][col('split')]);
assert.equal(rows[1][col('days_since_start')], '11');
assert.equal(rows[2][col('capture_order')], '2');
assert.equal(rows[1][col('exudate')], 'low');
// revPWAT: dữ liệu nghiên cứu có điểm PWAT bác sĩ chấm, tách khỏi dự đoán AI (số thực, không làm tròn); bản ghi cũ ghi rõ thang cũ.
{
  const { buildPwat } = load('assessment/pwat');
  const pw = buildPwat(
    {
      size: 2,
      depth: 1,
      necroticTissueType: 0,
      necroticTissueAmount: 0,
      granulationTissueType: 1,
      granulationTissueAmount: 1,
      edges: 1,
    },
    ['erythema'],
  );
  const pwNa = buildPwat(
    {
      size: null,
      depth: 1,
      necroticTissueType: 0,
      necroticTissueAmount: 0,
      granulationTissueType: 1,
      granulationTissueAmount: 1,
      edges: 1,
    },
    ['none'],
  );
  const ai = {
    version: 'revPWAT-2013-v2.0',
    model: 'thu',
    at: 'PRIVATE_TIME',
    scores: { size: 2.4 },
    totalScore: null,
  };
  const ev = (id, imageId, labels) => ({
    id,
    imageId,
    woundId: 'w1',
    date: '2026-10-12',
    evaluatedAt: '2026-10-12T01:00:00Z',
    doctorId: 'PRIVATE_DOCTOR',
    labels,
  });
  const three = {
    ...data,
    images: [
      { ...image, pwatAi: [ai] },
      { ...image, id: 'IMG0002' },
      { ...image, id: 'IMG0003' },
    ],
    evaluations: [
      ev('e1', 'IMG0001', { catalogVersion: 'x', pwat: pw }),
      ev('e2', 'IMG0002', { catalogVersion: 'dhyhn-demo-2026-12-01', severity: 'mild' }),
      ev('e3', 'IMG0003', { catalogVersion: 'x', pwat: pwNa }),
    ],
  };
  const c = researchCsv(three, three.images)
    .trim()
    .split('\n')
    .map((r) => r.split(','));
  const k = (name) => c[0].indexOf(name);
  assert.equal(c[1][k('assessment_scale')], 'revPWAT-2013-v2.0');
  assert.equal(c[1][k('pwat_total')], '7');
  assert.equal(c[1][k('pwat_size')], '2');
  assert.equal(c[1][k('pwat_periwoundSkinViability')], '1');
  assert.equal(c[1][k('pwat_skin_factors')], 'erythema');
  assert.equal(c[2][k('assessment_scale')], 'legacy_catalog');
  assert.equal(c[2][k('pwat_total')], '');
  assert.equal(c[3][k('pwat_total')], '', 'thiếu một tiêu chí thì tổng trống, không thành 0');
  assert.equal(c[3][k('pwat_size')], '');
  assert.equal(c[3][k('pwat_status')], 'incomplete');
  const j = researchLabels(three, three.images);
  assert.equal(j[0].pwat.source, 'doctor');
  assert.equal(j[0].pwat.scores.size, 2);
  assert.equal(j[0].pwat_ai[0].scores.size, 2.4, 'AI giữ số thực');
  assert.equal(j[1].pwat, null);
  assert.equal(JSON.stringify(j).includes('PRIVATE_DOCTOR'), false);
  assert.equal(JSON.stringify(j).includes('PRIVATE_TIME'), false);
}
// Nhóm tuổi 10 năm lúc chụp, không ghi năm sinh (chốt 24/11/2026).
assert.equal(rows[1][col('age_group')], '40-49');
assert.equal(JSON.parse(labels)[0].age_group, '40-49');
assert.equal(ageGroup({ birthDate: '1980-12-01', birthYear: 1980 }, '2026-10-12'), '40-49');
assert.equal(
  ageGroup({ birthDate: '1976-12-01', birthYear: 1976 }, '2026-10-12'),
  '40-49',
  'chưa tới sinh nhật thì chưa tròn 50',
);
assert.equal(ageGroup({ birthDate: '1976-10-12', birthYear: 1976 }, '2026-10-12'), '50-59');
assert.equal(ageGroup({ birthYear: 1930 }, '2026-10-12'), '90+');
assert.equal(ageGroup({ birthYear: 0 }, '2026-10-12'), null);
assert.equal(ageGroup({ birthYear: 2030 }, '2026-10-12'), null);
assert.equal(JSON.parse(labels)[0].outline.length, 3);
assert.equal(
  researchCsv({ ...data, images: [{ ...image, areaCm2: null }] }, [{ ...image, areaCm2: null }]).includes(
    'RS-A1B2_VT01_IMG0001.png',
  ),
  true,
);
data.evaluations = [
  { id: 'e1', woundId: 'w1', date: '2026-10-12', severity: 'mild', visibleToPatient: true },
  { id: 'e2', woundId: 'w1', date: '2026-10-12', severity: 'severe', visibleToPatient: false },
];
assert.equal(latestEvaluation(data, 'w1', true).severity, 'mild');
assert.equal(latestEvaluation(data, 'w1').severity, 'severe');
assert.equal(patientSeverity(data, 'p1'), 'severe');
assert.equal(patientSeverity({ ...data, evaluations: [] }, 'p1'), undefined);
console.log('workflow: permission, consent, training set privacy, grouping and severity checks passed');

// Tên logic V1: mã cố định, không phụ thuộc thứ tự nhập, không đưa thông tin định danh vào tên.
{
  const { DATASET_CODES, datasetNames, selectedName } = load('research/datasetNames');
  const { DEFAULT_CATALOG, TRIAL_CATALOG } = load('assessment/criteriaCatalog');
  const { measureVersionOf } = load('assessment/assessmentMeasurement');
  // 25 mục đầu giữ đúng thứ tự phiên bản 1; mục và lựa chọn mới chỉ được thêm vào cuối.
  assert.deepEqual(
    DATASET_CODES.slice(0, 25).map((r) => r.id),
    DEFAULT_CATALOG.criteria.map((c) => c.id),
  );
  assert.deepEqual(DATASET_CODES.map((r) => r.id).sort(), TRIAL_CATALOG.criteria.map((c) => c.id).sort());
  for (const rule of DATASET_CODES) {
    const options = TRIAL_CATALOG.criteria.find((c) => c.id === rule.id).options;
    if (options) assert.deepEqual(rule.values.filter(Boolean).sort(), options.map((o) => o.code).sort(), rule.id);
    const old = DEFAULT_CATALOG.criteria.find((c) => c.id === rule.id)?.options;
    if (old)
      assert.deepEqual(rule.values.filter(Boolean).slice(0, old.length).sort(), old.map((o) => o.code).sort(), rule.id);
  }
  const im = { ...image, visitId: 'v1', captureSetId: 'set', setRole: 'representative' };
  const values = [
    5.2,
    3.1,
    12.5,
    0.5,
    'unattached',
    null,
    'soft_eschar',
    20,
    'healthy',
    60,
    15,
    5,
    'medium',
    'serous',
    false,
    ['pigment', 'dry', 'dry'],
    true,
    true,
    false,
    false,
    5,
    'no',
    ['spreading', 'purulent'],
    'improving',
    'delayed',
  ];
  const results = DATASET_CODES.slice(0, 25)
    .map(({ id }, i) => ({
      criterionId: id,
      status: values[i] === null ? 'not_applicable' : 'assessed',
      value: values[i],
      name: 'PRIVATE_NOTE',
    }))
    .reverse();
  const criteria = {
    captureSetId: 'set',
    imageId: im.id,
    confirmedAt: 'PRIVATE_TIME',
    catalogVersion: 1,
    measureVersion: measureVersionOf(im),
    tissueVersion: null,
    results,
  };
  const set = {
    id: 'set',
    patientId: im.patientId,
    visitId: im.visitId,
    woundId: im.woundId,
    representativeImageId: im.id,
    status: 'complete',
    assessmentId: 'ev',
  };
  const d = {
    ...data,
    images: [im],
    captureSets: [set],
    evaluations: [{ id: 'ev', woundId: im.woundId, imageId: im.id, criteria }],
  };
  const base = 'RS-A1B2_VT01_IMG0001';
  const names = {
    original: base + '.png',
    area: base + '_area_12.5_cm2.png',
    assessment:
      base +
      '_CD_5.2_CR_3.1_DT_12.5_DS_0.5_BO_2_LHT_2_HT_20_CLH_1_MH_60_BM_15_GM_5_LD_2_TD_1_MUI_0_DQ_1-3_DD_1_SN_1_TN_0_MN_0_DAU_5_DTG_0_NT_1-2_TT_1_LT_2.png',
  };
  assert.deepEqual(datasetNames(d, im).filenames, names);
  for (const mode of ['original', 'area', 'assessment', 'all']) {
    const [row] = researchLabels(d, [im], mode);
    assert.equal(row.filename, names[mode] ?? names.original);
    assert.equal(researchCsv(d, [im], mode).split('\n')[1].split(',')[1], row.filename);
    assert.equal(row.assessment_codes.results.length, 25);
    assert.ok(!JSON.stringify(row).includes('PRIVATE'));
  }
  assert.equal(selectedName(d, { ...im, areaCm2: null }, 'area'), null);
  assert.equal(selectedName(d, { ...im, areaCm2: 0 }, 'area'), base + '_area_0.0_cm2.png');
  assert.equal(selectedName(d, { ...im, areaCm2: 3 }, 'assessment'), null);
  assert.equal(selectedName(d, { ...im, setRole: 'supporting' }, 'assessment'), null);
  for (const patch of [
    { patientId: 'other' },
    { visitId: 'other' },
    { needsReconfirm: true },
    { status: 'replaced' },
    { assessmentId: 'old' },
    { representativeImageId: 'other' },
  ]) {
    assert.equal(selectedName({ ...d, captureSets: [{ ...set, ...patch }] }, im, 'assessment'), null);
  }
  criteria.results = [
    { criterionId: 'bed-necrotic-pct', status: 'no_sign', value: null },
    { criterionId: 'exu-amount', status: 'assessed', value: 'high' },
    { criterionId: 'sym-pain', status: 'unable', value: null },
    { criterionId: 'peri-skin', status: 'assessed', value: ['PRIVATE_NOTE'] },
  ];
  assert.equal(selectedName(d, im, 'assessment'), base + '_HT_0_LD_3.png');
  criteria.results = [];
  assert.equal(selectedName(d, im, 'assessment'), null);
  console.log('PASS 25 tiêu chí, tên ZIP/CSV/JSON, đổi phiếu, thiếu dữ liệu và quyền riêng tư');
}

{
  const readings = Array.from({ length: 5 }, (_, i) => ({
    detector: 'plasma-grid-v1',
    method: i % 2 ? 'assisted' : 'automatic',
    crop: { originX: 0, originY: 0, width: 640, height: 480 },
    rasterSize: [640, 480],
    centers: Array.from({ length: 9 }, (_, j) => [j / 10, 0.5]),
    samples: Array.from({ length: 9 }, (_, j) => [i, j, 111]),
    corners: [
      [0, 0],
      [0.5, 0],
      [0.5, 0.5],
      [0, 0.5],
    ],
    bad: true,
    note: 'PRIVATE_NOTE',
  }));
  const images = readings.map((r, i) => ({
    ...image,
    id: 'test' + i,
    capture: {
      ...capture,
      framing: {
        mode: 'standard',
        whole: true,
        stamps: [r.corners],
        readings: [r],
        color: { version: 'plasma15-srgb-1', status: 'unavailable', reason: 'quality' },
      },
    },
  }));
  const exported = researchCaptureMetadata(JSON.parse(JSON.stringify(images)));
  assert.equal(exported.length, 5);
  exported.forEach(({ capture }, i) => {
    const meta = capture.color_calibration;
    assert.equal(meta.reference_srgb_hex.length, 9);
    assert.equal(meta.reason, 'quality');
    assert.deepEqual(meta.readings[0].samples_rgb8, readings[i].samples);
    assert.deepEqual(meta.readings[0].centers, readings[i].centers);
    assert.equal(meta.readings[0].method, readings[i].method);
    assert.ok(!JSON.stringify(meta).includes('PRIVATE_NOTE'));
  });
}
