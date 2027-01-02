/* global __dirname */
// node src/lib/capture/photoResources.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(file, mocks) {
  const source = fs.readFileSync(path.join(__dirname, file + '.ts'), 'utf8');
  const mod = { exports: {} };
  const code = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  new Function('module', 'exports', 'require', code)(mod, mod.exports, (name) => {
    assert.ok(name in mocks, name);
    return mocks[name];
  });
  return mod.exports;
}

async function run() {
  const source = 'file:///cache/original.jpg',
    sample = 'file:///cache/sample.jpg',
    copy = 'file:///cache/small.jpg';
  const camera = { takePictureAsync: async () => ({ uri: sample }) };
  for (const mode of ['success', 'render', 'save', 'empty', 'decode', 'same']) {
    const released = [],
      deleted = [];
    const rendered = {
      release: () => released.push('rendered'),
      saveAsync: async () => {
        if (mode === 'save') throw Error(mode);
        return { uri: mode === 'same' ? source : copy, base64: mode === 'empty' ? null : 'AA==' };
      },
    };
    const context = {
      release: () => released.push('context'),
      resize() {},
      renderAsync: async () => {
        if (mode === 'render') throw Error(mode);
        return rendered;
      },
    };
    const mocks = {
      './stampTrace': { TRACE: false, traceStamp: () => {} },
      'expo-image-manipulator': { ImageManipulator: { manipulate: () => context }, SaveFormat: { JPEG: 'jpeg' } },
      './tempPhoto': { discardTempPhoto: async (uris) => deleted.push(...uris) },
      './seedContour': {},
      './stampDetect': {},
      'react-native': { Platform: { OS: 'android' }, findNodeHandle: () => 1 },
      'expo-modules-core': { requireOptionalNativeModule: () => null },
      './viewAngle': { focalFromExif: () => null },
      './readFine': { WHOLE_SIDE: 800 },
      './colorGrid': {
        inspectCharts: () => ({ readings: [], stamps: [], evidence: [], color: { status: 'unavailable' } }),
      },
      './stampColor': { correctPixels() {}, fitSamples: () => ({ status: 'unavailable' }) },
      './quality': { evaluateCandidates: () => true, unknownQuality: () => false },
      './woundDetect': { detectWound: () => true },
      'jpeg-js': {
        decode() {
          if (mode === 'decode') throw Error(mode);
          return { data: new Uint8Array(4), width: 1, height: 1 };
        },
      },
    };
    mocks['./smallJpeg'] = load('smallJpeg', mocks);
    const { analyzeImage, detectInPhoto } = load('analyzeImage', mocks);
    const { readColorStamps } = load('readStamp', mocks);
    const { grabFrame } = load('grabFrame', mocks);
    for (const op of ['quality', 'detection', 'camera', 'color']) {
      if (op === 'camera' && mode === 'same') continue;
      released.length = deleted.length = 0;
      const call =
        op === 'color'
          ? readColorStamps(source, 1024, 768)
          : op === 'camera'
            ? grabFrame(camera)
            : op === 'quality'
              ? analyzeImage(source, {})
              : detectInPhoto(source);
      if (op === 'color' && mode === 'empty') await assert.rejects(call);
      else if ((op === 'camera' || op === 'color') && ['render', 'save', 'decode'].includes(mode))
        await assert.rejects(call, new RegExp(mode));
      else if (op === 'color') assert.deepEqual((await call).evidence, []);
      else assert.equal(!!(await call), mode === 'success' || mode === 'same', op + ' ' + mode);
      assert.deepEqual(released, mode === 'render' ? ['context'] : ['rendered', 'context']);
      const expected = ['render', 'save', 'same'].includes(mode) ? [] : [copy];
      if (op === 'camera') expected.push(sample);
      assert.deepEqual(deleted, expected, op + ' ' + mode);
      assert.ok(!deleted.includes(source));
    }
  }
  console.log('PASS dọn ảnh tạm và giải phóng tài nguyên khi thành công hoặc lỗi, giữ ảnh nguồn');

  for (const id of ['plasma_seg_v5', 'color_lab_otsu_v1']) {
    const { inspectCapabilities } = load('capabilities', {
      'expo-device': {},
      'expo-camera': { CameraView: { isAvailableAsync: async () => true } },
      expo: { requireOptionalNativeModule: () => null },
      'react-native': { Platform: { OS: 'android' } },
      '../ai': { getRecognizer: () => ({ id }), V5_ID: 'plasma_seg_v5' },
    });
    assert.equal((await inspectCapabilities('granted')).segmentationModelAvailable, id === 'plasma_seg_v5');
  }
  console.log('PASS nhận diện khả năng chạy V5 theo mô-đun có trong bản cài');
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
