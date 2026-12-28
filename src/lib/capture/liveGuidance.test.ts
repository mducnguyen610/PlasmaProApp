import { aligned, autoStep } from './autoShot.ts';
import { emptyHold } from './steady.ts';
import { estimateOverlap, imageMotion } from './registration.ts';
import { relativePose } from './relativePose.ts';
import { cameraGuidance, type GuidanceInput } from './cameraGuidance.ts';
import { ghostReducer, initialGhost, bandCorrelation, bandGeometry, luminanceGrid } from './ghostFrame.ts';
import assert from 'node:assert/strict';
import {
  trackingFrame,
  holdProgress,
  inspectPreview,
  markerHint,
  movement,
  outlinePath,
  SCAN_INTERVAL,
  stampPreview,
} from './liveGuidance.ts';
import type { Quad } from '../measure/stampCalibration';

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
for (const edge of [0, 1, 2, 3] as const) {
  const section = (index: number) => derive({ mode: 'sections', index, edge, referenceVisible: index > 0 });
  assert.equal(section(0).tip, 'Lấy trọn bờ ' + ['trái', 'trên', 'phải', 'dưới'][edge] + ' và đủ tem');
  for (const n of [1, 2, 3])
    assert.equal(
      section(n).tip,
      ['Dịch sang phải', 'Dịch xuống dưới', 'Dịch sang trái', 'Dịch lên trên'][edge] + ', giữ vùng chung',
    );
  assert.equal(section(4).tip, 'Lấy trọn bờ ' + ['phải', 'dưới', 'trái', 'trên'][edge] + ', giữ vùng chung');
}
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

const rhombus: Quad = [
  [0.2, 0.3],
  [0.5, 0.3],
  [0.68, 0.54],
  [0.38, 0.54],
];
const skewed = stampPreview([rhombus], [false], 100).markers[0];
assert.ok(skewed.sideRatio > 0.999);
assert.ok(skewed.maxAngleErrorDeg! > 36);
assert.deepEqual(skewed.issues, ['skew']);
for (const q of [
  [marker[0], marker[2], marker[1], marker[3]],
  Array(4).fill([0.3, 0.3]),
  [marker[0], marker[1], [0.4, 0.4], marker[3]],
]) {
  assert.equal(stampPreview([q as Quad], [false], 0).markers[0].valid, false);
}
assert.equal(stampPreview([[...marker].reverse() as Quad], [false], 0).hint, undefined);
assert.ok(stampPreview([marker], [false], 0, texture).markers[0].issues.includes('unclear'));
assert.ok(
  stampPreview(
    [marker],
    [false],
    0,
    frame(() => 120),
  ).markers[0].issues.includes('unclear'),
);

// Reproducible pairs, with different content outside the intersection.
let seed = 1742;
function randomByte() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return 20 + ((seed >>> 24) % 190);
}
const source = Uint8Array.from({ length: 2500 }, randomByte);
function offsetGrid(dx: number, dy: number) {
  return source.map((_, i) => {
    const x = (i % 50) + dx,
      y = Math.floor(i / 50) + dy;
    return x >= 0 && x < 50 && y >= 0 && y < 50 ? source[x + 50 * y] * 0.89 + 18 + (randomByte() % 5) : randomByte();
  });
}
let matched = 0;
for (const edge of [0, 1, 2, 3] as const)
  for (const width of [8, 10, 11, 12, 13, 14, 20, 30, 40])
    for (const cross of [-5, 0, 4]) {
      const shift = (edge < 2 ? 1 : -1) * (50 - width);
      const dx = edge % 2 ? cross : shift,
        dy = edge % 2 ? shift : cross;
      const result = estimateOverlap(source, offsetGrid(dx, dy), edge)!;
      assert.equal(result.status, 'matched', JSON.stringify({ edge, width, cross, result }));
      assert.equal(result.dx, dx / 50);
      assert.equal(result.dy, dy / 50);
      assert.equal(result.fraction, (width * (50 - Math.abs(cross))) / 2500);
      assert.equal(result.support, 3);
      matched++;
    }
const stripes = source.map((_, i) => (i % 5 < 2 ? 90 : 180));
assert.equal(estimateOverlap(stripes, stripes, 0)?.status, 'ambiguous');
assert.equal(estimateOverlap(source, source, 0)?.status, 'duplicate');
// Same field after resampling/compression can have substantially lower correlation.
const degraded = source.map((v) => 0.55 * v + 0.45 * randomByte());
const stationary = estimateOverlap(source, degraded, 0)!;
assert.equal(stationary.status, 'duplicate');
assert.ok(stationary.correlation < 0.9 && stationary.correlation > 0.7);
assert.equal(stationary.fraction, 1);
assert.equal(estimateOverlap(source, offsetGrid(-38, 0), 0)?.status, 'weak');
assert.equal(estimateOverlap(source, offsetGrid(90, 90), 1)?.status, 'weak');
assert.equal(estimateOverlap(source, new Uint8Array(2500), 1)?.status, 'insufficient');
assert.equal(estimateOverlap(source, new Uint8Array(2499), 1), null);
// Skin is smooth, so its correlation peak is broad. That alone must not read as two positions.
const hills = Array.from({ length: 40 }, () => [randomByte(), randomByte(), randomByte()]);
const skin = (x: number, y: number) =>
  hills.reduce(
    (sum, [a, b, c]) => sum + (c - 115) * Math.exp(-((x - a / 2.3 + 10) ** 2 + (y - b / 2.3 + 10) ** 2) / 60),
    120,
  );
const smooth = (dx: number, dy: number) =>
  Uint8Array.from({ length: 2500 }, (_, i) => Math.max(0, Math.min(255, skin((i % 50) + dx, Math.floor(i / 50) + dy))));
for (const [edge, dx, dy] of [
  [0, 25, 2],
  [1, -2, 25],
  [0, 30, -2],
] as const) {
  const shift = estimateOverlap(smooth(0, 0), smooth(dx, dy), edge)!;
  assert.equal(shift.status, 'matched', JSON.stringify({ edge, dx, dy, shift }));
  assert.ok(Math.abs(shift.dx * 50 - dx) <= 1 && Math.abs(shift.dy * 50 - dy) <= 1);
}
// A strip narrower than the on-screen band needs near-identical detail.
const narrow = offsetGrid(40, 0);
assert.equal(estimateOverlap(source, narrow, 0)?.status, 'matched');
assert.equal(
  estimateOverlap(
    source,
    narrow.map((v) => 0.62 * v + 0.38 * randomByte()),
    0,
  )?.status,
  'weak',
);
const local = source.map((v, i) => (i < 650 ? v : 110));
assert.equal(estimateOverlap(local, local, 0)?.status, 'insufficient');
const section: Partial<GuidanceInput> = {
  mode: 'sections',
  referenceVisible: true,
  referenceGrid: source,
  guide: { ...quiet, band: offsetGrid(40, 0) },
};
assert.equal(derive(section).overlap?.status, 'matched');
for (const change of [
  { holding: true },
  { referenceVisible: false },
  { busy: true },
  { now: 2000 },
  { mode: 'standard' },
] as const) {
  assert.equal(derive({ ...section, ...change }).overlap, null);
}
console.log('PASS', matched, 'cặp chồng lấn, 4 hướng, lệch ngang, ánh sáng, ảnh trùng và tín hiệu yếu');

const shiftedGrid = offsetGrid(-5, 3);
const trackedMotion = imageMotion(source, shiftedGrid)!;
assert.equal(trackedMotion.status, 'tracked');
assert.ok(Math.abs(trackedMotion.dx - 0.1) < 0.001 && Math.abs(trackedMotion.dy + 0.06) < 0.001);
assert.equal(imageMotion(stripes, stripes)?.status, 'insufficient');
assert.notEqual(imageMotion(source, offsetGrid(80, 80))?.status, 'tracked');
assert.equal(imageMotion(source, null), null);
function rotated(degrees: number, scale: number) {
  const r = (degrees * Math.PI) / 180;
  return source.map((_, i) => {
    const x = (i % 50) - 24.5,
      y = Math.floor(i / 50) - 24.5;
    const u = Math.round(24.5 + (x * Math.cos(r) + y * Math.sin(r)) / scale),
      v = Math.round(24.5 + (y * Math.cos(r) - x * Math.sin(r)) / scale);
    return u >= 0 && u < 50 && v >= 0 && v < 50 ? source[50 * v + u] : randomByte();
  });
}
for (const degrees of [-5, 5])
  for (const scale of [0.96, 1, 1.04]) {
    const pose = imageMotion(source, rotated(degrees, scale))!;
    assert.equal(pose.status, 'tracked', JSON.stringify({ degrees, scale, pose }));
    assert.ok(Math.abs(pose.rotationDeg - degrees) < 1.6 && Math.abs(pose.scale - scale) < 0.035, JSON.stringify(pose));
  }
const standard = { primaryGrid: source, guide: { ...quiet, band: shiftedGrid } };
assert.equal(derive(standard).pose?.source, 'image');
assert.equal(derive({ ...standard, index: 0 }).pose, null);
assert.equal(derive({ ...standard, now: 2000 }).pose, null);
console.log('PASS bám ảnh 2D, xoay, thu phóng, mất ảnh và reset');

// Independently construct a world-to-camera transform with a known optical centre.
function view(x: number, y: number, z: number, yaw = 0) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, -c * x - s * z, -y, s * x - c * z, 1];
}
const anchor = { sessionId: 'test', frameTimestampNs: 10, viewMatrix: view(1, 2, 3) };
const event = { ...ar.event, timestampNs: 11, viewMatrix: view(0.95, 2, 2.98, Math.PI / 12) };
const result = relativePose(anchor, event, 1)!;
assert.ok(Math.abs(result.rightM + 0.05) < 1e-6 && Math.abs(result.forwardM - 0.02) < 1e-6);
assert.ok(Math.abs(result.angleDeg - 15) < 1e-6 && Math.abs(result.yawDeg - 15) < 1e-6);
assert.equal(result.direction, 'expected');
assert.equal(relativePose(anchor, event, 2)?.direction, 'opposite');
assert.equal(relativePose(anchor, event, 3)?.direction, 'off_axis');
assert.equal(relativePose(anchor, { ...event, viewMatrix: view(1, 2, 3, Math.PI / 9) }, 2)?.direction, 'stationary');
for (const [index, x, y] of [
  [1, -0.03, 0],
  [2, 0.03, 0],
  [3, 0, 0.03],
  [4, 0, -0.03],
]) {
  assert.equal(relativePose(anchor, { ...event, viewMatrix: view(1 + x, 2 + y, 3) }, index)?.direction, 'expected');
}
const rotatedBase = { ...anchor, viewMatrix: view(1, 2, 3, Math.PI / 2) };
assert.equal(
  relativePose(rotatedBase, { ...event, viewMatrix: view(1, 2, 3.04, Math.PI / 2) }, 2)?.direction,
  'expected',
);
for (const change of [
  { state: 'limited' },
  { sessionId: 'new' },
  { timestampNs: 9 },
  { timestampNs: NaN },
  { viewMatrix: [] },
  { viewMatrix: Array(16).fill(0) },
  { viewMatrix: view(1, NaN, 1) },
] as const) {
  assert.equal(relativePose(anchor, { ...event, ...change }, 1), null);
}
const measured = { anchor, tracking: { event, at: 1100 } };
assert.equal(derive(measured).pose?.source, 'ar');
assert.equal(derive({ ...measured, now: 3000 }).pose, null);
assert.equal(derive({ ...measured, busy: true }).pose, null);
assert.equal(derive({ ...measured, mode: 'sections' }).pose, null);
console.log('PASS tư thế AR, bốn hướng, quay tại chỗ, mất tín hiệu, ma trận lỗi và đổi phiên');

// Auto capture is armed for one frame only. A repeated preview cannot advance the timer.
const front = derive({ index: 0 });
// Ảnh chính diện: tem dẹt rõ thì nhắc và không tự chụp; ảnh nghiêng thì không coi là lỗi.
{
  const flat = (deg: number) => ({ ...preview, markers: preview.markers.map((m) => ({ ...m, tilt: deg })) });
  const tilted = derive({ index: 0, preview: flat(30) });
  assert.match(tilted.correction ?? '', /song song/);
  assert.equal(aligned(tilted, false), false);
  assert.equal(
    aligned(derive({ index: 0, preview: flat(15) }), false),
    true,
    'khung xem đọc góc thô nên chỉ chặn khi lệch rõ',
  );
  assert.equal(derive({ index: 1, preview: flat(30) }).correction, null);
}
assert.equal(aligned(front, false), true);
assert.equal(aligned(derive({}), true), false);
assert.equal(aligned(derive({ anchor, tracking: { event, at: 1100 } }), true), true);
assert.equal(aligned(derive({ anchor, tracking: { event, at: 1100 }, index: 2 }), true), false);
const two = stampPreview(
  [
    marker,
    [
      [0.05, 0.1],
      [0.2, 0.1],
      [0.2, 0.25],
      [0.05, 0.25],
    ],
  ],
  [false, false],
  1100,
);
const extraStamp = derive({ mode: 'standard', index: 0, preview: two });
assert.equal(extraStamp.stamps.status, 'detected');
assert.ok(!extraStamp.warning);
assert.equal(aligned(extraStamp, false), true);
assert.equal(aligned(derive({ index: 0, preview: stampPreview([], [], 1100) }), false), false);
assert.equal(aligned(derive({ mode: 'sections', index: 0, preview }), false), false);
const three = stampPreview(
  [
    ...two.markers.map((m) => m.corners),
    [
      [0.7, 0.7],
      [0.85, 0.7],
      [0.85, 0.85],
      [0.7, 0.85],
    ],
  ],
  [false, false, false],
  1100,
);
assert.equal(aligned(derive({ ...section, preview: three }), false), true);
assert.equal(aligned(derive({ ...section, preview: two }), false), true);
assert.equal(aligned(derive({ ...section, preview: two, referenceGrid: null }), false), false);
assert.equal(aligned(derive(section), false), false);
let hold = emptyHold();
for (let ms = 0; ms <= 3600; ms += 300) {
  const at = 1100 + ms;
  const guide = derive({ index: 0, guide: { ...quiet, at }, now: at, preview: { ...preview, at } });
  const step = autoStep(hold, guide, true, at, false);
  assert.equal(step.fire, ms === 3000);
  hold = step.state;
  assert.equal(autoStep(hold, guide, true, at + 150, false).progress, step.progress);
}
const started = autoStep(emptyHold(), front, true, 1100, false).state;
for (const change of [
  { allowed: false },
  { busy: true },
  { holding: true },
  { preview: null },
  { nearEdge: true },
  { guide: null },
  { preview: stampPreview([marker], [true], 1100) },
]) {
  assert.deepEqual(autoStep(started, derive(change), true, 1100, false).state, emptyHold());
}
assert.deepEqual(autoStep(started, front, false, 1100, false).state, emptyHold());
assert.deepEqual(autoStep(started, front, true, 2000, false).state, emptyHold());
console.log('PASS tự chụp một ảnh, ngắt đếm, hướng AR, tem và vùng chung');

// The countdown must finish on a camera that needs up to 500 ms per frame, not restart at each marker scan.
for (const cost of [50, 200, 350, 500]) {
  let at = 0,
    scanned = -Infinity,
    state = emptyHold(),
    fired = false;
  while (at < 12000 && !fired) {
    const began = at;
    const scan = at - scanned >= SCAN_INTERVAL;
    at += scan ? cost * 1.3 : cost;
    if (scan) scanned = at;
    const now = 1100 + at;
    const step = autoStep(
      state,
      derive({ index: 0, now, guide: { ...quiet, at: now }, preview: { ...preview, at: 1100 + scanned } }),
      true,
      now,
      false,
    );
    state = step.state;
    fired = step.fire;
    at += Math.max(60, 300 - (at - began));
  }
  assert.ok(fired, 'Tự chụp không hoàn tất khi mỗi khung mất ' + cost + ' ms');
}
// A marker scan between two tracking frames must not simulate movement.
for (const channels of [3, 4]) {
  const low = new Uint8Array(120 * 120 * channels);
  const high = new Uint8Array(360 * 360 * channels);
  for (let y = 0; y < 360; y++)
    for (let x = 0; x < 360; x++) {
      const i = Math.floor(y / 3) * 120 + Math.floor(x / 3);
      for (let c = 0; c < 3; c++) low[i * channels + c] = high[(y * 360 + x) * channels + c] = 60 + ((i * 17) % 140);
    }
  const normal = { width: 120, height: 120, channels, data: low };
  const scan = trackingFrame({ width: 360, height: 360, channels, data: high });
  const first = inspectPreview(normal, null, 100)!;
  const nextScan = inspectPreview(scan, first, 400)!;
  assert.deepEqual(first.grid, nextScan.grid);
  assert.equal(inspectPreview(normal, nextScan, 700)?.since, 100);
  // Khung 3:4: ảnh nhỏ và khung lớn thu về cùng lưới, không bóp méo thành khung vuông.
  const tall = (width: number) => {
    const height = (width / 3) * 4,
      k = width / 120,
      data = new Uint8Array(width * height * channels);
    for (let i = 0; i < width * height; i++)
      data.fill(
        60 + (((Math.floor(Math.floor(i / width) / k) * 120 + Math.floor((i % width) / k)) * 17) % 140),
        i * channels,
        (i + 1) * channels,
      );
    return { width, height, channels, data };
  };
  const fitted = trackingFrame(tall(360));
  assert.deepEqual([fitted.width, fitted.height], [120, 160]);
  assert.deepEqual(inspectPreview(tall(120), null, 100)!.grid, inspectPreview(fitted, null, 100)!.grid);
}
