import { cameraGuidance, type GuidanceInput } from './cameraGuidance.ts';
import { ghostReducer, initialGhost, bandCorrelation, bandGeometry, luminanceGrid } from './ghostFrame.ts';
import assert from 'node:assert/strict';
import { holdProgress, inspectPreview, markerHint, movement, outlinePath, stampPreview } from './liveGuidance.ts';
import type { Quad } from '../stampCalibration';

assert.deepEqual(
  [0, 1, 2, 3, 4].map((i) => movement(false, i, 0)),
  [null, 'trái', 'phải', 'lên', 'xuống'],
);
assert.deepEqual(
  [0, 1, 2, 3].map((e) => movement(true, 1, e)),
  ['phải', 'xuống', 'trái', 'lên'],
);
assert.equal(movement(true, 0, 0), null);

const marker: Quad = [
  [0.3, 0.3],
  [0.7, 0.3],
  [0.7, 0.7],
  [0.3, 0.7],
];
assert.equal(markerHint([marker], false), undefined);
assert.match(markerHint([marker], true)!, /lóa/);
assert.match(markerHint([[[0, 0.3], ...marker.slice(1)] as Quad], false)!, /mép/);
assert.match(
  markerHint(
    [
      [
        [0.3, 0.3],
        [0.7, 0.3],
        [0.7, 0.5],
        [0.3, 0.5],
      ],
    ],
    false,
  )!,
  /méo/,
);

function frame(pixel: (x: number, y: number) => number, channels = 4) {
  const data = new Uint8Array(96 * 96 * channels);
  for (let i = 0; i < 96 * 96; i++) {
    const value = pixel(i % 96, Math.floor(i / 96));
    data.fill(value, i * channels, (i + 1) * channels);
  }
  return { data, width: 96, height: 96, channels };
}
const texture = frame((x, y) => (((x >> 2) + (y >> 2)) % 2 ? 80 : 160));
const first = inspectPreview(texture, null, 100)!;
const next = inspectPreview(texture, first, 600)!;
const quiet = inspectPreview(texture, next, 1100)!;
assert.equal(holdProgress(null, 1100), 0);
assert.equal(holdProgress(first, 100), 0);
assert.ok(holdProgress(next, 600) > 0 && holdProgress(next, 600) < 1);
assert.equal(holdProgress(quiet, 1100), 1);
assert.equal(holdProgress(quiet, 2000), 0);
assert.equal(holdProgress(inspectPreview(texture, quiet, 2000), 2000), 0);
assert.equal(
  inspectPreview(
    frame((x, y) => (x > 48 ? 60 : 140)),
    quiet,
    1500,
  )?.since,
  1500,
);
assert.equal(inspectPreview({ ...texture, channels: 3 }, null, 0), null);
assert.match(
  inspectPreview(
    frame(() => 8, 3),
    null,
    0,
  )!.hint!,
  /tối/,
);
assert.match(
  inspectPreview(
    frame(() => 251),
    null,
    0,
  )!.hint!,
  /quá sáng/,
);
assert.match(
  inspectPreview(
    frame(() => 100),
    null,
    0,
  )!.hint!,
  /lấy nét/,
);
const glare = frame((x, y) => (x > 36 && x < 60 && y > 36 && y < 60 ? 246 : 120));
assert.match(inspectPreview(glare, null, 0)!.hint!, /lóa/);
assert.doesNotMatch(inspectPreview(glare, null, 0, [marker])!.hint ?? '', /lóa/);
assert.equal(outlinePath(frame(() => 90)), '');
const original = glare.data.slice();
assert.match(outlinePath(glare), /^M/);
assert.deepEqual(glare.data, original);
console.log('PASS hướng máy, mất tín hiệu, độ ổn định, ánh sáng, tem và lớp viền');

const preview = stampPreview([marker], [false], 1100);
const input: GuidanceInput = {
  now: 1100,
  mode: 'standard',
  index: 1,
  edge: 0,
  guide: quiet,
  preview,
  tracking: null,
  busy: false,
  allowed: true,
  holding: false,
  fallback: false,
  referenceGrid: null,
  referenceVisible: false,
  nearEdge: false,
  manualOutline: false,
  instruction: 'Góc 2',
};
const derive = (changes: Partial<GuidanceInput>) => cameraGuidance({ ...input, ...changes });
assert.equal(derive({}).direction, 'left');
assert.equal(derive({}).stability, 'steady');
assert.equal(derive({}).stamps.status, 'detected');
assert.equal(derive({}).stamps.overlay?.markers[0].sideRatio, 1);
assert.equal(derive({ nearEdge: true }).direction, null);
assert.equal(derive({ busy: true }).progress, 0);
assert.equal(derive({ allowed: false }).direction, null);
assert.equal(derive({ holding: true }).progress, 0);
assert.equal(derive({ guide: null }).stamps.overlay, null);
assert.equal(derive({ now: 2000 }).stability, 'unknown');
assert.equal(derive({ now: 2500 }).stamps.status, 'unknown');
assert.equal(derive({ now: 1000 }).stamps.count, null);
assert.equal(derive({ mode: 'sections' }).stamps.status, 'missing');
assert.equal(derive({ mode: 'sections', referenceVisible: true }).direction, 'right');
assert.equal(derive({ mode: 'sections', referenceVisible: false }).direction, null);
assert.equal(derive({ preview: stampPreview([marker], [true], 1100) }).stamps.status, 'review');
assert.deepEqual(
  stampPreview([marker, marker], [false, true], 1100).markers.map((m) => m.issues),
  [[], ['uneven']],
);
assert.equal(derive({ guide: inspectPreview(glare, null, 1100) }).quality?.code, 'glare');
const ar: GuidanceInput['tracking'] = {
  at: 1100,
  event: {
    state: 'normal',
    sessionId: 'test',
    planes: 1,
    depthEnabled: true,
    cameraForward: [0, 0, -1],
    planeNormal: [0, 0, 1],
    centerDistanceM: 0.18,
  },
};
assert.equal(derive({ tracking: ar }).ar.tiltDeg, 0);
assert.equal(derive({ tracking: ar, now: 3000 }).ar.distanceM, null);
assert.equal(derive({ tracking: { ...ar, event: { ...ar.event, state: 'limited' } } }).ar.tiltDeg, null);

// Slow changes below the adjacent-frame threshold must not accumulate into a full ring.
let drifting = first;
for (let i = 1; i <= 4; i++) {
  const shifted = frame((x, y) => (((x >> 2) + (y >> 2)) % 2 ? 80 : 160) + 3 * i);
  drifting = inspectPreview(shifted, drifting, 100 + i * 300)!;
}
assert.ok(holdProgress(drifting, 1300) < 1);

const reference = Uint8Array.from({ length: 2500 }, (_, i) => ((i * 31 + Math.floor(i / 50) * 9) % 165) + 20);
let layer = initialGhost;
for (const name of ['strong', 'outline', 'soft']) {
  layer = ghostReducer(layer, 'cycleLayer');
  assert.equal(layer.layer, name);
}
assert.equal(ghostReducer(ghostReducer(initialGhost, 'hold'), 'toggle').holding, false);
assert.equal(bandCorrelation(reference, new Uint8Array(2500), 0), null);
assert.equal(luminanceGrid(texture)?.length, 2500);
for (const edge of [0, 1, 2, 3] as const) {
  const box = bandGeometry(edge, false),
    current = new Uint8Array(2500);
  const from = [38, 1900, 0, 0][edge],
    to = [0, 0, 38, 1900][edge];
  assert.equal(Math.round(box.sourceX * 50 + box.sourceY * 2500), from);
  assert.equal(Math.round(box.left * 50 + box.top * 2500), to);
  for (let y = 0; y < (edge % 2 ? 12 : 50); y++)
    for (let x = 0; x < (edge % 2 ? 50 : 12); x++) {
      current[to + y * 50 + x] = reference[from + y * 50 + x] + 20;
    }
  assert.ok(bandCorrelation(reference, current, edge)! > 0.999);
  const model = derive({
    mode: 'sections',
    referenceVisible: true,
    referenceGrid: reference,
    guide: { ...quiet, band: current },
    edge,
  });
  assert.ok(model.bandCorrelation! > 0.999);
  assert.equal(model.stamps.status, 'missing');
  assert.equal(model.progress, 0);
  layer = ghostReducer(layer, 'cycleEdge');
}
assert.equal(layer.edge, 0);
console.log('PASS camera guidance contract, drift, AR freshness, marker evidence and four reference edges');
