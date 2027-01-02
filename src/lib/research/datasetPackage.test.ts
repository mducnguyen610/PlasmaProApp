// Chạy: node src/lib/research/datasetPackage.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import {
  areaMethodCode,
  captureDevice,
  CHECKSUM_FILE,
  excludedImages,
  INFO_FILE,
  PACKAGE_SCHEMA_VERSION,
  raterCodes,
  sealPackage,
} from './datasetPackage.ts';
import { trainingImages } from '../images/imageLabel.ts';
import { researchCaptureMetadata, researchCsv, researchLabels } from './research.ts';
import type { AppData, WoundImage } from '../types.ts';

const sha256 = async (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const outline = [
  [0.1, 0.1],
  [0.5, 0.1],
  [0.5, 0.5],
];
const label = {
  imageType: 'baseline',
  outline,
  quality: 'pass',
  confidence: 'certain',
  confirmedAt: '2026-12-20T01:00:00Z',
  confirmedBy: 'u-PRIVATE-bs1',
  traits: Object.fromEntries(
    ['granulation', 'necrosis', 'slough', 'epithelial', 'exudate'].map((k) => [k, { level: 'low' }]),
  ),
};
const capture = {
  imageSource: 'live_camera',
  width: 640,
  height: 480,
  roi: { x: 0, y: 0, width: 1, height: 1 },
  roiCoordinates: 'saved_image_normalized',
  quality: { profileId: 'x', profileValidated: false, lighting: 'ok', sharpness: 'ok', metrics: null },
  visualReview: { framing: true, lighting: true, sharpness: true, reviewedAt: 'PRIVATE_TIME' },
  capabilities: { platform: 'android', model: 'Pixel 8', osVersion: '15', serial: 'PRIVATE_SERIAL' },
};
const img = (id: string, patch: object = {}) =>
  ({
    id,
    patientId: 'p1',
    woundId: 'w1',
    source: 'doctor',
    status: 'labeled',
    areaCm2: 4.5,
    captureDate: '2026-12-20',
    uploadDate: '2026-12-20',
    history: [],
    label,
    capture,
    verification: {
      status: 'confirmed',
      referenceAreaCm2: 4.5,
      referenceMethod: 'Thước đo trên vết thương',
      by: 'u-PRIVATE-bs2',
      at: 'PRIVATE_TIME',
    },
    ...patch,
  }) as unknown as WoundImage;
const measured = (referenceMethod: string | null, referenceAreaCm2: number | null = 4.5) =>
  img('M', { verification: { status: 'confirmed', referenceAreaCm2, referenceMethod, by: 'u-PRIVATE-bs2', at: '' } });

// 1. Cách đo: mã cố định, không đưa chữ bác sĩ tự ghi.
for (const [method, code] of [
  ['Thước đo trên vết thương', 'ruler_on_wound'],
  ['Phần mềm đo trên ảnh', 'photo_software'],
  ['Ước lượng AR, bác sĩ nhận', 'ar_estimate'],
  ['Đo theo tem', 'stamp_estimate'],
  ['PRIVATE_NOTE', 'other'],
  [null, 'not_recorded'],
  ['  ', 'not_recorded'],
] as const)
  assert.equal(areaMethodCode(measured(method)), code);
assert.equal(areaMethodCode(measured('Thước đo trên vết thương', null)), null, 'không có số đo thì không có cách đo');
assert.equal(
  areaMethodCode(img('M', { stampReview: { accepted: true, areaCm2: 4.5 } })),
  null,
  'số đo theo tem không phải tham chiếu',
);
assert.equal(
  areaMethodCode(img('M', { verification: undefined, measureMethod: 'Phần mềm đo trên ảnh' })),
  'photo_software',
);
assert.equal(
  areaMethodCode(
    img('M', { frameFit: 'beyond', independentArea: { areaCm2: 30, method: 'Thước đo trên vết thương' } }),
  ),
  'ruler_on_wound',
);

// 2. Thiết bị: chỉ dòng máy và hệ điều hành; ảnh thư viện không gán cho máy đang dùng.
assert.deepEqual(captureDevice(img('A')), { platform: 'android', model: 'Pixel 8', os_version: '15' });
assert.equal(captureDevice(img('A', { capture: { ...capture, imageSource: 'gallery' } })), null);
assert.equal(captureDevice(img('A', { capture: undefined })), null);
assert.equal(captureDevice(img('A', { capture: { ...capture, capabilities: undefined } })), null);

// Bộ dữ liệu: 1 ảnh vào gói, còn lại có lý do khác nhau; người thứ hai chưa đồng ý.
const data = {
  accounts: [{ id: 'a', role: 'admin', researchAccess: true, locked: false }],
  patients: [
    { id: 'p1', researchConsent: true, researchCode: 'RS-1', name: 'PRIVATE_NAME' },
    { id: 'p2', researchConsent: false, researchCode: 'RS-PRIVATE', name: 'PRIVATE_NAME' },
  ],
  wounds: [
    { id: 'w1', patientId: 'p1', code: 'VT01', startDate: '2026-12-01' },
    { id: 'w2', patientId: 'p2', code: 'VT01', startDate: '2026-12-01' },
  ],
  evaluations: [],
  sessions: [],
  captureSets: [],
  images: [
    img('IMG0001'),
    img('IMG0002'),
    img('IMG0003', { status: 'excluded', excludeReason: 'PRIVATE_NOTE' }),
    img('IMG0004', { label: { ...label, quality: 'fail', qualityReason: 'PRIVATE_NOTE' } }),
    img('IMG0005', { label: undefined, frameFit: 'beyond' }),
    img('IMG0006', { setRole: 'supporting', captureSetId: 'cs-1', label: undefined }),
    img('IMG0007', { retakeRequested: true }),
    img('IMG0008', {
      verification: { status: 'no_result', referenceAreaCm2: null, referenceMethod: null, by: '', at: '' },
      areaCm2: null,
    }),
    img('PRIVATE-IMG9', { patientId: 'p2', woundId: 'w2' }),
    img('PRIVATE-IMG10', { patientId: 'p2', woundId: 'w2', status: 'excluded' }),
  ],
} as unknown as AppData;
assert.deepEqual(
  trainingImages(data, data.accounts[0]).map((i) => i.id),
  ['IMG0001', 'IMG0002', 'IMG0008'],
  'điều kiện xuất giữ nguyên',
);

// 3. Ảnh bị loại.
const out = excludedImages(data, [data.images[0]], 'area');
assert.deepEqual(Object.fromEntries(out.images.map((i) => [i.image_id, i.reasons])), {
  IMG0002: ['not_selected'],
  IMG0003: ['excluded'],
  IMG0004: ['quality_fail'],
  IMG0005: ['frame_partial', 'awaiting_label'],
  IMG0006: ['supporting', 'awaiting_label'],
  IMG0007: ['invalid_source'],
  IMG0008: ['no_data_for_mode'],
});
assert.equal(out.no_consent_image_count, 2);
assert.equal(out.by_reason.awaiting_label, 2);
assert.ok(!JSON.stringify(out).includes('PRIVATE'), 'không lộ người chưa đồng ý hay lý do gõ bằng chữ');

// 4. Mã người gán nhãn: ổn định, phân biệt người, không chứa mã tài khoản.
const raters = await raterCodes(data, [data.images[0], data.images[7]], sha256);
const one = raters.get('IMG0001')!;
assert.match(one.label!, /^NG-[0-9a-f]{12}$/);
assert.notEqual(one.label, one.area, 'người gán nhãn và người đo khác nhau');
assert.equal(one.tissue, null);
assert.equal(one.assessment, null);
assert.equal(raters.get('IMG0008')!.area, null, 'không có số đo thì không có người đo');
assert.deepEqual((await raterCodes(data, [data.images[0]], sha256)).get('IMG0001'), one);
const tissue = { regions: [{ id: 'r' }], version: 2, confirmedVersion: 1, confirmedBy: 'u-PRIVATE-bs1' };
assert.equal((await raterCodes(data, [img('T', { tissue })], sha256)).get('T')!.tissue, null, 'vùng mô đang nháp');
assert.equal(
  (await raterCodes(data, [img('T', { tissue: { ...tissue, confirmedVersion: 2 } })], sha256)).get('T')!.tissue,
  one.label,
);
const old = img('T', {
  verification: undefined,
  measureMethod: 'Phần mềm đo trên ảnh',
  history: [{ at: '', by: 'u-PRIVATE-bs2', toArea: 4.5 }],
});
assert.equal((await raterCodes(data, [old], sha256)).get('T')!.area, one.area, 'ảnh cũ lấy người đo từ lịch sử');

// 5. Trường mới chỉ thêm vào cuối CSV, không đổi cột cũ.
const [head, row] = researchCsv(data, [data.images[0]])
  .trim()
  .split('\n')
  .map((r) => r.split(','));
assert.deepEqual(head.slice(-9), [
  'check_distance_cm',
  'area_method',
  'device_platform',
  'device_model',
  'device_os_version',
  'shot_view',
  'head_angle_deg',
  'head_reference',
  'head_source',
]);
assert.deepEqual(row.slice(-8, -4), ['ruler_on_wound', 'android', 'Pixel 8', '15']);
assert.equal(row.length, head.length);
const json = researchLabels(data, [data.images[0]]),
  quality = researchCaptureMetadata([data.images[0]]);
assert.equal(json[0].area_reference_method, 'ruler_on_wound');
assert.equal(quality[0].device!.model, 'Pixel 8');
assert.equal(quality[0].area_reference_source, 'clinician_manual');
assert.ok(!JSON.stringify([json, quality]).includes('PRIVATE'));

// 6. Mã kiểm tra phủ mọi tệp, kể cả tên tệp trong thư mục và dataset-info.json.
const zip = new JSZip();
zip.folder('images')!.file('a.png', new Uint8Array([1, 2, 3]));
zip.file('README.txt', 'Tiếng Việt');
await sealPackage(
  zip,
  { kind: 'original', image_count: 1, app: { version: '1.0.0', variant: 'thu-thap' }, excluded: out },
  sha256,
);
const read = await JSZip.loadAsync(await zip.generateAsync({ type: 'uint8array' }), { checkCRC32: true });
const sums = (await read.file(CHECKSUM_FILE)!.async('string'))
  .trim()
  .split('\n')
  .map((l) => l.split('  '));
assert.deepEqual(
  sums.map((s) => s[1]),
  ['README.txt', INFO_FILE, 'images/a.png'],
);
for (const [hash, name] of sums) assert.equal(hash, await sha256(await read.file(name)!.async('uint8array')));
const info = JSON.parse(await read.file(INFO_FILE)!.async('string'));
assert.equal(info.schema_version, PACKAGE_SCHEMA_VERSION);
assert.deepEqual(info.app, { version: '1.0.0', variant: 'thu-thap' });
assert.equal(info.excluded.no_consent_image_count, 2);
console.log('datasetPackage.test: đạt (cách đo, máy, ảnh bị loại, mã người gán, mã kiểm tra)');
