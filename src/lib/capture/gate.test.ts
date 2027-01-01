// Chạy: node src/lib/capture/gate.test.ts
// Chỉ camera chưa sẵn sàng mới khóa nút chụp, kiểm lại lúc bấm. Ánh sáng chỉ nhắc và chặn tự chụp.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  captureGate,
  createShutter,
  galleryGate,
  gateRecord,
  gateRecordValid,
  guardedCapture,
  lightOk,
  REQUIRED_CHECKS,
  type GateResult,
} from './gate.ts';
import { bounded, nextBias, nextMetering, NO_BIAS } from './metering.ts';
import { assessCapture, type LiveCheck } from './readiness.ts';

let n = 0;
const tests: [string, () => unknown][] = [];
const t = (name: string, fn: () => unknown) => tests.push([name, fn]);

const chk = (key: LiveCheck['key'], ok: boolean | null): LiveCheck => ({ key, label: key, ok, detail: `${key} ${ok}` });
const stdOk = [chk('wound', true), chk('light', true)];

t('GATE-01 camera sẵn sàng thì chụp được', () => {
  const g = captureGate({ cameraReady: true, checks: stdOk });
  assert.equal(g.allowed, true);
  assert.equal(g.profile, 'standard_live');
  assert.deepEqual(g.reasons, []);
});
t('GATE-02 thiếu sáng, chói, chưa đo được hoặc không thấy vết đều không khóa chụp tay', () => {
  for (const wound of [true, false, null])
    for (const light of [true, false, null]) {
      const g = captureGate({ cameraReady: true, checks: [chk('wound', wound), chk('light', light)] });
      assert.equal(g.allowed, true, `${wound} ${light}`);
      assert.equal(g.checks.find((c) => c.key === 'light')?.ok, light, 'vẫn báo đúng tình trạng ánh sáng');
    }
  assert.equal(captureGate({ cameraReady: true, checks: [] }).allowed, true);
});
t('GATE-03 camera chưa sẵn sàng thì chặn và nêu lý do', () => {
  const g = captureGate({ cameraReady: false, checks: stdOk });
  assert.equal(g.allowed, false);
  assert.match(g.reasons[0], /^Camera: /);
});
t('GATE-04 tự chụp chỉ khi đo được đủ sáng', () => {
  const lit = (light: boolean | null) => lightOk(captureGate({ cameraReady: true, checks: [chk('light', light)] }));
  assert.deepEqual([lit(true), lit(false), lit(null)], [true, false, false]);
  assert.equal(lightOk(captureGate({ cameraReady: true, checks: [] })), false);
});
t('GATE-05 đo sáng trên khung xem', () => {
  const at = (meanLuma: number | null, clippedFraction = 0, now = 100) =>
    assessCapture({ wound: { found: false, meanLuma, clippedFraction }, woundAt: 0, now }).find(
      (c) => c.key === 'light',
    )?.ok;
  assert.deepEqual([at(125), at(35), at(120, 0.3), at(null)], [true, false, false, null]);
  assert.equal(at(125, 0, 5000), null, 'khung cũ không dùng để kết luận');
  assert.equal(assessCapture({ wound: null, woundAt: null, now: 0 })[0].ok, null);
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
  const ok = captureGate({ cameraReady: true, checks: stdOk });
  const rec = gateRecord(ok, '2026-12-01T00:00:00Z');
  assert.equal(gateRecordValid(rec), true);
  assert.throws(() => gateRecord(captureGate({ cameraReady: false, checks: stdOk }), 'x'));
  // Bản ghi giả có passed nhưng thiếu điều kiện bắt buộc thì không hợp lệ.
  assert.equal(gateRecordValid({ ...rec, checks: rec.checks.filter((c) => c.key !== 'camera') }), false);
  assert.equal(
    gateRecordValid({ ...rec, checks: rec.checks.map((c) => (c.key === 'camera' ? { ...c, ok: null } : c)) }),
    false,
  );
  assert.equal(gateRecordValid({ ...rec, profile: 'ar_live' }), false);
  // Ảnh tối do bác sĩ chụp tay vẫn lưu được, hồ sơ giữ kết quả đo sáng.
  const dark = gateRecord(captureGate({ cameraReady: true, checks: [chk('light', false)] }), 'now');
  assert.equal(gateRecordValid(dark), true);
  assert.deepEqual(dark.checks[1], { key: 'light', ok: false, required: false });
  // Ảnh và bản nháp của các bản trước, khi độ sáng còn bắt buộc hoặc chụp bằng AR, vẫn hợp lệ.
  const old = (profile: 'standard_live' | 'ar_live', keys: string[]) =>
    gateRecordValid({ ...rec, profile, checks: keys.map((key) => ({ key, ok: true, required: true })) });
  assert.equal(old('standard_live', ['camera', 'light']), true);
  assert.equal(old('ar_live', ['camera', 'tracking', 'light', 'distance']), true);
  assert.equal(gateRecordValid(undefined), false);
  for (const keys of Object.values(REQUIRED_CHECKS)) assert.ok(keys.length >= 1);
});
t('GATE-08 kiểm lại lúc bấm: điều kiện hỏng ngay trước khi bấm thì không chụp', async () => {
  const shutter = createShutter();
  let shots = 0;
  let current: GateResult = captureGate({ cameraReady: true, checks: stdOk });
  current = captureGate({ cameraReady: false, checks: stdOk });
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
  const ok = () => captureGate({ cameraReady: true, checks: stdOk });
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
  assert.deepEqual(initial, { x: 0.5, y: 0.5, at: 0, focus: false });
  const target = { x: 0.75, y: 0.45 };
  assert.equal(nextMetering(target, initial, 500), null);
  const moved = nextMetering(target, initial, 800);
  assert.deepEqual(moved, { ...target, at: 800, focus: false });
  assert.equal(nextMetering({ ...target, x: 0.73 }, moved, 2500), null);
  assert.equal(nextMetering(target, moved, 3900)?.focus, false);
  assert.equal(nextMetering(target, moved, 5000)?.focus, false);
  assert.deepEqual(nextMetering({ x: -0.2, y: 0.8 }, moved, 2000), { x: 0.5, y: 0.5, at: 2000, focus: false });
});
t('Chỉ lấy nét theo điểm khi được yêu cầu, vết lúc thấy lúc mất không gây lấy nét lại', () => {
  let last = nextMetering(null, null, 0);
  let focused = 0;
  for (let at = 500; at <= 12000; at += 500) {
    const next = nextMetering(Math.floor(at / 1000) % 2 ? { x: 0.8, y: 0.3 } : null, last, at);
    if (next) last = next;
    if (next?.focus) focused++;
  }
  assert.equal(focused, 0);
  const tap = nextMetering({ x: 0.3, y: 0.3 }, last, 13000, true);
  assert.equal(tap?.focus, true);
  assert.equal(nextMetering(null, tap, 14500), null, 'giữ nét vừa lấy, không hủy vì vết nhảy chỗ');
  assert.equal(nextMetering(null, tap, 16000)?.focus, false, 'sau đó trở lại lấy nét liên tục');
});
t('Camera trả kết quả, lỗi hoặc quá hạn đều kết thúc chờ', async () => {
  assert.equal(await bounded(Promise.resolve(true), 100, false), true);
  assert.equal(await bounded(new Promise<boolean>(() => {}), 10, false), false);
  await assert.rejects(bounded(Promise.reject(new Error('camera')), 100, false));
});

t('Không tìm thấy vết vẫn chụp và giữ đúng kết quả bộ dò trong hồ sơ', () => {
  const rec = gateRecord(captureGate({ cameraReady: true, checks: [chk('wound', false), chk('light', true)] }), 'now');
  assert.ok(gateRecordValid(rec));
  assert.deepEqual(
    rec.checks.find((c) => c.key === 'wound'),
    { key: 'wound', ok: false, required: false },
  );
});

for (const [name, fn] of tests) {
  await fn();
  n++;
  console.log('ok', name);
}
console.log(`capture/gate: ${n}/${tests.length} đạt`);

// Bù sáng: tem cháy thì giảm từng nấc có đáy, đủ sáng thì giữ, tối lại thì tăng về mức tự động.
{
  let bias = NO_BIAS;
  const step = (issue: Parameters<typeof nextBias>[0], at: number) => (bias = nextBias(issue, bias, at, at) ?? bias).ev;
  assert.equal(step(null, 0), 0);
  assert.equal(step('too_bright', 1000), -0.7);
  assert.equal(step('too_bright', 1300), -0.7, 'khung chụp trước khi camera kịp đổi thì bỏ qua');
  assert.equal(step('too_bright', 2000), -1.4);
  assert.equal(step(null, 3000), -1.4, 'đủ sáng thì giữ, không dao động');
  assert.equal(step('uneven', 4000), -1.4);
  for (let at = 5000; at < 12000; at += 1000) step('too_bright', at);
  assert.equal(bias.ev, -2.8);
  for (let at = 12000; at < 20000; at += 1000) step('dark', at);
  assert.equal(bias.ev, 0, 'không tăng quá mức tự động');
  step('too_bright', 21000);
  assert.equal(nextBias('uneven', bias, 22000, 22000, true)?.ev, 0, 'tem còn tối thì trả lại độ sáng');
  assert.equal(nextBias('uneven', bias, 22000, 22000), null);
}
