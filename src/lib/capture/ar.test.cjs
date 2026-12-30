/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const mod = { exports: {} };
new Function(
  'module',
  'exports',
  ts.transpileModule(fs.readFileSync(path.join(__dirname, 'ar.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
)(mod, mod.exports);
const { distanceSource, estimateAreaCm2, tiltCos } = mod.exports;
assert.equal(distanceSource('plane'), 'ar_plane');
assert.equal(distanceSource(undefined), 'none');

assert.equal(tiltCos([0, 0, -1], [0, 0, 1]), 1);
assert.equal(tiltCos(undefined, [0, 1, 0]), null);
const k = { fx: 1500, fy: 1500, cx: 720, cy: 960, width: 1440, height: 1920 };
const est = estimateAreaCm2({
  areaFraction: 0.05,
  imageWidth: 1440,
  imageHeight: 1920,
  intrinsics: k,
  distanceM: 0.3,
  point: { x: 0.5, y: 0.5 },
});
assert.equal(est.areaCm2, 55.3);
const half = estimateAreaCm2({
  areaFraction: 0.05,
  imageWidth: 720,
  imageHeight: 960,
  intrinsics: k,
  distanceM: 0.3,
  point: { x: 0.5, y: 0.5 },
});
assert.equal(half.areaCm2, 55.3, 'independent of saved resolution');
const tilted = estimateAreaCm2({
  areaFraction: 0.05,
  imageWidth: 1440,
  imageHeight: 1920,
  intrinsics: k,
  distanceM: 0.3,
  point: { x: 0.5, y: 0.5 },
  cameraForward: [0, -1, 0],
  planeNormal: [0, Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)],
});
assert.ok(tilted.areaCm2 > 63 && tilted.areaCm2 < 64.5, String(tilted.areaCm2));
assert.equal(
  estimateAreaCm2({
    areaFraction: 0.05,
    imageWidth: 1440,
    imageHeight: 1920,
    intrinsics: k,
    distanceM: 0.3,
    point: { x: 0.5, y: 0.5 },
    cameraForward: [1, 0, 0],
    planeNormal: [0, 1, 0],
  }),
  null,
  'too oblique',
);
assert.equal(
  estimateAreaCm2({
    areaFraction: 0,
    imageWidth: 1440,
    imageHeight: 1920,
    intrinsics: k,
    distanceM: 0.3,
    point: { x: 0.5, y: 0.5 },
  }),
  null,
);
console.log('ar: đọc dữ liệu AR của các bản trước đạt');
