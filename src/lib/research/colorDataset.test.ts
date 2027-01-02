import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import { colorArchive, colorSets } from './colorDataset.ts';
import { trainingImages } from '../images/imageLabel.ts';
import type { AppData } from '../types.ts';

const members = Array.from({ length: 5 }, (_, i) => {
  const corners = [
    [0.1, 0.1],
    [0.3, 0.1],
    [0.3, 0.3],
    [0.1, 0.3],
  ];
  const reading = {
    corners,
    samples: Array.from({ length: 9 }, (_, j) => [i, j, 111]),
    centers: Array.from({ length: 9 }, () => [0.2, 0.2]),
    method: i === 1 ? 'assisted' : 'automatic',
    crop: { originX: 0, originY: 0, width: 480, height: 360 },
    rasterSize: [480, 360],
    bad: true,
    detector: 'plasma-grid-v1',
    notes: 'PRIVATE_NOTE',
  };
  return {
    id: 'IMG' + i,
    captureSetId: 's',
    setSeq: i + 1,
    setRole: i === 2 ? 'representative' : 'supporting',
    patientId: 'p',
    woundId: 'w',
    status: 'unlabeled',
    source: 'doctor',
    uri: 'PRIVATE_PATH',
    capture: {
      imageSource: 'live_camera',
      width: 480,
      height: 360,
      framing: {
        whole: true,
        mode: 'standard',
        stamps: [corners],
        readings: [reading],
        color: { status: 'unavailable', reason: 'quality', version: 'plasma15-srgb-1' },
      },
    },
  };
});
const data = {
  accounts: [{ id: 'a', role: 'admin', researchAccess: true, locked: false }],
  patients: [{ id: 'p', researchConsent: true, researchCode: 'RS-1', name: 'PRIVATE_NAME' }],
  wounds: [{ id: 'w', patientId: 'p' }],
  images: [...members].reverse(),
  captureSets: [
    {
      id: 's',
      patientId: 'p',
      woundId: 'w',
      imageIds: members.map((m) => m.id),
      representativeImageId: 'IMG2',
      status: 'complete',
    },
  ],
} as unknown as AppData;
assert.equal(trainingImages(data, data.accounts[0]).length, 0);
assert.equal(colorSets(data, 'a')[0].images.length, 5);
const png = (i: number) => readFileSync(new URL('../../../assets/demo/demo_' + i + '.png', import.meta.url));
const zip = await colorArchive(data, 'a', ['s'], async (im) => png(im.setSeq!));
const read = await JSZip.loadAsync(await zip.generateAsync({ type: 'uint8array' }), { checkCRC32: true });
const rows = JSON.parse(await read.file('manifest.json')!.async('string'));
assert.equal(rows.length, 5);
// Bộ chỉ có ảnh vẫn xuất, ghi rõ là chưa có phiếu.
assert.ok(
  rows.every((row: Record<string, unknown>) => row.assessment_status === 'none' && row.coverage_status === null),
);
const reviewed = structuredClone(data);
reviewed.captureSets![0].assessmentId = 'e';
assert.equal(colorSets(reviewed, 'a')[0].assessment, 'confirmed');
for (const im of reviewed.images) {
  const f = im.capture!.framing!;
  Object.assign(f, {
    whole: false,
    mode: 'sections',
    readings: undefined,
    stamps: [f.stamps[0], f.stamps[0].map(([x, y]) => [x + 0.5, y + 0.5])],
  });
}
assert.equal(colorSets(reviewed, 'a')[0].coverage, 'not_confirmed');
for (const [i, row] of rows.entries()) {
  assert.equal(row.set_seq, i + 1);
  assert.equal(row.image_id, members[i].id);
  assert.deepEqual(await read.file(row.filename)!.async('nodebuffer'), png(i + 1));
  const raw = await read.file(row.metadata)!.async('string');
  assert.ok(!raw.includes('PRIVATE_'));
  const meta = JSON.parse(raw);
  assert.equal(meta.filename, row.filename);
  assert.deepEqual(meta.color_calibration.readings[0].samples_rgb8, members[i].capture.framing.readings[0].samples);
  assert.equal(meta.color_calibration.readings[0].method, i === 1 ? 'assisted' : 'automatic');
}
for (const change of [
  (d: AppData) => {
    d.accounts[0].researchAccess = false;
  },
  (d: AppData) => {
    d.patients[0].researchConsent = false;
  },
  (d: AppData) => {
    d.images[0].patientId = 'foreign';
  },
  (d: AppData) => {
    d.images[0].status = 'excluded';
  },
  (d: AppData) => {
    d.images[0].capture!.framing!.stamps = [];
  },
  (d: AppData) => {
    d.captureSets![0].status = 'replaced';
  },
  (d: AppData) => {
    d.images.pop();
  },
]) {
  const d = structuredClone(data);
  change(d);
  assert.equal(colorSets(d, 'a').length, 0);
  await assert.rejects(
    colorArchive(d, 'a', ['s'], async () => png(1)),
    /quyền xuất/,
  );
}
await assert.rejects(
  colorArchive(data, 'a', ['s'], async () => new Uint8Array()),
  /không khớp/,
);
console.log('PASS ZIP màu đủ 5 cặp đúng thứ tự và kiểm tra quyền của cả bộ');
