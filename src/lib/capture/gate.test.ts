// Chạy: node src/lib/capture/gate.test.ts
// Không còn đường bỏ qua kiểm tra; điều kiện thật sự khóa nút chụp và được kiểm lại lúc bấm chụp.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  captureGate,
  createShutter,
  galleryGate,
  gateRecord,
  gateRecordValid,
  guardedCapture,
  REQUIRED_CHECKS,
  type GateResult,
} from './gate.ts';
import { bounded, nextMetering } from './metering.ts';
import type { CaptureReadiness, LiveCheck } from './ar.ts';

let n = 0;
const tests: [string, () => unknown][] = [];
const t = (name: string, fn: () => unknown) => tests.push([name, fn]);

const chk = (key: LiveCheck['key'], ok: boolean | null, required = true): LiveCheck => ({
  key,
  label: key,
  ok,
  detail: `${key} ${ok}`,
  required,
});
const readiness = (checks: LiveCheck[]): CaptureReadiness => ({
  checks,
  ready: checks.every((c) => !c.required || c.ok === true),
  headline: '',
  tone: 'gray',
});
const stdOk = readiness([chk('wound', true), chk('light', true), chk('distance', null, false)]);
const arOk = readiness([
  chk('tracking', true),
  chk('wound', true),
  chk('light', true),
  chk('distance', true),
  chk('angle', null, false),
]);

t('GATE-01 camera thường đạt khi camera sẵn sàng, có vết thương, đủ sáng; không đòi khoảng cách AR', () => {
  const g = captureGate({ ar: false, cameraReady: true, readiness: stdOk });
  assert.equal(g.allowed, true);
  assert.equal(g.profile, 'standard_live');
  assert.ok(!g.checks.some((c) => c.key === 'distance' || c.key === 'tracking'));
});
t(
  'GATE-02 camera thường vẫn chụp khi không tìm thấy vết, chặn khi thiếu sáng, camera chưa sẵn sàng, hoặc chưa xác định',
  () => {
    assert.equal(
      captureGate({ ar: false, cameraReady: true, readiness: readiness([chk('wound', false), chk('light', true)]) })
        .allowed,
      true,
    );
    assert.equal(
      captureGate({ ar: false, cameraReady: true, readiness: readiness([chk('wound', true), chk('light', false)]) })
        .allowed,
      false,
    );
    assert.equal(captureGate({ ar: false, cameraReady: false, readiness: stdOk }).allowed, false);
    // Chưa xác định (null) là chặn, không coi là đạt.
    assert.equal(
      captureGate({ ar: false, cameraReady: true, readiness: readiness([chk('wound', null), chk('light', true)]) })
        .allowed,
      true,
    );
    assert.equal(
      captureGate({ ar: false, cameraReady: true, readiness: readiness([chk('wound', true), chk('light', null)]) })
        .allowed,
      false,
    );
  },
);
t('GATE-03 thiếu hẳn một điều kiện bắt buộc thì chặn', () => {
  const g = captureGate({ ar: false, cameraReady: true, readiness: readiness([chk('wound', true)]) });
  assert.equal(g.allowed, false);
  assert.ok(g.reasons.some((r) => r.startsWith('light')));
});
t('GATE-04 AR đòi thêm theo dõi AR và khoảng cách', () => {
  assert.equal(captureGate({ ar: true, cameraReady: true, readiness: arOk }).allowed, true);
  assert.equal(
    captureGate({
      ar: true,
      cameraReady: true,
      readiness: readiness([chk('tracking', false), chk('wound', true), chk('light', true), chk('distance', true)]),
    }).allowed,
    false,
  );
  assert.equal(
    captureGate({
      ar: true,
      cameraReady: true,
      readiness: readiness([chk('tracking', true), chk('wound', true), chk('light', true), chk('distance', null)]),
    }).allowed,
    false,
  );
  assert.equal(
    captureGate({
      ar: true,
      cameraReady: true,
      readiness: readiness([chk('tracking', true), chk('wound', true), chk('light', true), chk('distance', false)]),
    }).allowed,
    false,
  );
  // Góc không bắt buộc nhưng sai rõ thì chặn (như assessCapture).
  assert.equal(
    captureGate({
      ar: true,
      cameraReady: true,
      readiness: readiness([
        chk('tracking', true),
        chk('wound', true),
        chk('light', true),
        chk('distance', true),
        chk('angle', false, false),
      ]),
    }).allowed,
    false,
  );
});
t('GATE-05 trạng thái đổi từ chưa đạt sang đạt rồi lại chưa đạt', () => {
  const seq = [
    readiness([chk('wound', null), chk('light', null)]),
    stdOk,
    readiness([chk('wound', false), chk('light', false)]),
  ];
  assert.deepEqual(
    seq.map((r) => captureGate({ ar: false, cameraReady: true, readiness: r }).allowed),
    [false, true, false],
  );
});
t('GATE-06 ảnh thư viện: kiểm riêng, nhãn nguồn riêng', () => {
  const okQ = {
    profileId: 'x',
    profileValidated: false as const,
    lighting: 'unknown' as const,
    sharpness: 'unknown' as const,
    reflection: 'unknown' as const,
    movement: 'unknown' as const,
    metrics: { meanLuma: 120, darkFraction: 0, clippedFraction: 0, laplacianVariance: 80, samples: 100 },
    warnings: [],
  };
  const g = galleryGate({ decoded: true, woundFound: true, quality: okQ });
  assert.equal(g.allowed, true);
  assert.equal(g.profile, 'gallery_static');
  for (const woundFound of [false, null]) {
    const manual = galleryGate({ decoded: true, woundFound, quality: okQ });
    assert.equal(manual.allowed, true);
    assert.equal(gateRecordValid(gateRecord(manual, 'now')), true);
    assert.equal(manual.checks.find((c) => c.key === 'wound')?.ok, woundFound);
    assert.equal(galleryGate({ decoded: true, woundFound, quality: { ...okQ, sharpness: 'warn' } }).allowed, false);
  }
  assert.equal(galleryGate({ decoded: true, woundFound: true, quality: { ...okQ, lighting: 'warn' } }).allowed, false);
  assert.equal(galleryGate({ decoded: true, woundFound: true, quality: { ...okQ, sharpness: 'warn' } }).allowed, false);
  assert.equal(galleryGate({ decoded: true, woundFound: true, quality: { ...okQ, metrics: null } }).allowed, false);
  assert.equal(galleryGate({ decoded: false, woundFound: null, quality: null }).allowed, false);
});
t('GATE-07 bản ghi cổng chỉ tạo từ kết quả đạt; kho kiểm lại bản ghi', () => {
  const ok = captureGate({ ar: false, cameraReady: true, readiness: stdOk });
  const rec = gateRecord(ok, '2026-12-01T00:00:00Z');
  assert.equal(gateRecordValid(rec), true);
  assert.throws(() => gateRecord(captureGate({ ar: false, cameraReady: false, readiness: stdOk }), 'x'));
  // Bản ghi giả có passed nhưng thiếu điều kiện bắt buộc thì không hợp lệ.
  assert.equal(gateRecordValid({ ...rec, checks: rec.checks.filter((c) => c.key !== 'light') }), false);
  assert.equal(
    gateRecordValid({ ...rec, checks: rec.checks.map((c) => (c.key === 'light' ? { ...c, ok: null } : c)) }),
    false,
  );
  assert.equal(gateRecordValid({ ...rec, profile: 'ar_live' }), false);
  assert.equal(gateRecordValid(undefined), false);
  for (const p of Object.keys(REQUIRED_CHECKS))
    assert.ok(REQUIRED_CHECKS[p as keyof typeof REQUIRED_CHECKS].length >= 2);
});
t('GATE-08 kiểm lại lúc bấm: điều kiện hỏng ngay trước khi bấm thì không chụp', async () => {
  const shutter = createShutter();
  let shots = 0;
  let current: GateResult = captureGate({ ar: false, cameraReady: true, readiness: stdOk });
  current = captureGate({
    ar: false,
    cameraReady: true,
    readiness: readiness([chk('wound', false), chk('light', false)]),
  });
  const r = await guardedCapture(
    shutter,
    () => current,
    async () => {
      shots++;
      return 'photo';
    },
  );
  assert.equal(r.ok, false);
  assert.equal(shots, 0);
  assert.equal(shutter.locked, false);
});
t('GATE-09 khóa nút chụp: bấm liên tiếp chỉ chụp một lần; khóa mở lại sau khi xong hoặc lỗi', async () => {
  const shutter = createShutter();
  let shots = 0;
  const ok = () => captureGate({ ar: false, cameraReady: true, readiness: stdOk });
  let release!: () => void;
  const slow = () =>
    new Promise<string>((res) => {
      shots++;
      release = () => res('p');
    });
  const first = guardedCapture(shutter, ok, slow);
  const second = await guardedCapture(shutter, ok, slow);
  assert.deepEqual([second.ok, (second as { reason?: string }).reason], [false, 'locked']);
  release();
  assert.equal((await first).ok, true);
  assert.equal(shots, 1);
  await assert.rejects(
    guardedCapture(shutter, ok, async () => {
      throw new Error('camera');
    }),
  );
  assert.equal(shutter.locked, false);
});
t('GATE-10 mã nguồn không còn chức năng "Vẫn chụp (bỏ qua kiểm tra)" hay tham số bỏ qua', () => {
  for (const f of ['src/app/guided-capture.tsx', 'src/components/capture/CaptureCamera.tsx']) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!src.includes('bỏ qua kiểm tra'), f);
    assert.ok(!/manualOverride/.test(src), f);
    assert.ok(!/Vẫn chụp/.test(src), f);
  }
});

t('Đo sáng theo vùng, tránh săn nét khi khung dao động', () => {
  const initial = nextMetering(null, null, 0);
  assert.deepEqual(initial, { x: 0.5, y: 0.5, at: 0, focus: true });
  const target = { x: 0.75, y: 0.45 };
  assert.equal(nextMetering(target, initial, 500), null);
  const moved = nextMetering(target, initial, 800);
  assert.deepEqual(moved, { ...target, at: 800, focus: true });
  assert.equal(nextMetering({ ...target, x: 0.73 }, moved, 2500), null);
  assert.equal(nextMetering(target, moved, 3900)?.focus, false);
  assert.equal(nextMetering(target, moved, 5000)?.focus, true);
  assert.deepEqual(nextMetering({ x: -0.2, y: 0.8 }, moved, 2000), { x: 0.5, y: 0.5, at: 2000, focus: true });
});
t('Camera trả kết quả, lỗi hoặc quá hạn đều kết thúc chờ', async () => {
  assert.equal(await bounded(Promise.resolve(true), 100, false), true);
  assert.equal(await bounded(new Promise<boolean>(() => {}), 10, false), false);
  await assert.rejects(bounded(Promise.reject(new Error('camera')), 100, false));
});

t('Không tìm thấy vết vẫn chụp và giữ đúng kết quả bộ dò trong hồ sơ', () => {
  for (const ar of [true, false]) {
    const r = captureGate({
      ar,
      cameraReady: true,
      readiness: readiness([chk('tracking', true), chk('wound', false), chk('light', true), chk('distance', true)]),
    });
    const rec = gateRecord(r, '2026-12-18T00:00:00Z');
    assert.ok(gateRecordValid(rec));
    assert.deepEqual(
      rec.checks.find((c) => c.key === 'wound'),
      { key: 'wound', ok: false, required: false },
    );
  }
});

for (const [name, fn] of tests) {
  await fn();
  n++;
  console.log('ok', name);
}
console.log(`capture/gate: ${n}/${tests.length} đạt`);
