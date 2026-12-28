// Chạy: node src/lib/variant.test.ts
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { featuresOf, routeAllowed, variantOf } from './variant.ts';
import { exportBlockers } from './images/imageLabel.ts';

const root = new URL('../../', import.meta.url);
// Không đặt biến, hoặc giá trị lạ trong gói JS, luôn là bản đầy đủ. app.config.js từ chối giá trị lạ lúc dựng.
assert.equal(variantOf(undefined), 'day-du');
assert.equal(variantOf('thu-thap'), 'thu-thap');
const full = featuresOf('day-du'),
  collect = featuresOf('thu-thap');
assert.deepEqual(
  [full.plan, full.devices, full.roles, full.demoData, full.consent, full.doctorExport],
  [true, true, true, true, true, false],
);
assert.deepEqual(
  [collect.plan, collect.devices, collect.roles, collect.demoData, collect.consent, collect.doctorExport],
  [false, false, false, false, false, true],
);

// Mọi màn trong mã: bản đầy đủ mở hết; bản thu thập chặn điều trị, thiết bị, vai trò khác và mọi màn chưa khai báo.
const routes = (readdirSync(new URL('src/app', root), { recursive: true }) as string[])
  .filter((f) => f.endsWith('.tsx') && !f.endsWith('_layout.tsx'))
  .map((f) => f.replaceAll('\\', '/').replace(/\.tsx$/, ''));
for (const r of routes) assert.equal(routeAllowed(r, 'day-du'), true, r);
for (const r of [
  'connect-device',
  'session-monitor',
  'device-diagnostics',
  'devices/index',
  'devices/[id]',
  'plan/[patientId]',
  'plan-detail/[protocolId]',
  'session-detail/[id]',
  'patient',
  'patient-photo',
  'admin',
  'admin-survey',
  'report',
  'reports/[id]',
  'schedule',
  'man-moi-chua-khai-bao',
])
  assert.equal(routeAllowed(r, 'thu-thap'), false, r);
// Tên trong danh sách cho phép phải khớp tệp thật: đổi tên màn mà quên sửa thì màn đó mất ở bản thu thập.
const listed = [
  ...readFileSync(new URL('src/lib/variant.ts', root), 'utf8')
    .match(/COLLECT_ROUTES = new Set\(\[([\s\S]*?)\]\)/)![1]
    .matchAll(/'([^']+)'/g),
].map((m) => m[1]);
assert.ok(listed.length > 20);
for (const r of listed) assert.ok(r === 'doctor' || routes.includes(r), 'Không có màn ' + r);

// Tên, mã ứng dụng của hai bản.
const config = createRequire(import.meta.url)('../../app.config.js') as (x: { config: Record<string, unknown> }) => {
  name: string;
  icon: string;
  web: { favicon: string };
  ios: { bundleIdentifier: string };
  android: { package: string; allowBackup?: boolean; adaptiveIcon: { foregroundImage: string } };
};
const base = JSON.parse(readFileSync(new URL('app.json', root), 'utf8')).expo;
const build = (v?: string) => {
  if (v === undefined) delete process.env.EXPO_PUBLIC_APP_VARIANT;
  else process.env.EXPO_PUBLIC_APP_VARIANT = v;
  return config({ config: structuredClone(base) });
};
assert.deepEqual(build(), base);
assert.deepEqual(build('day-du'), base);
const c = build('thu-thap');
assert.notEqual(c.name, base.name);
assert.equal(base.web.favicon, base.icon);
assert.equal(c.web.favicon, c.icon);
assert.notEqual(c.web.favicon, base.web.favicon);
assert.notEqual(c.android.package, base.android.package);
assert.notEqual(c.ios.bundleIdentifier, base.ios.bundleIdentifier);
assert.equal(c.android.allowBackup, false);
for (const f of [c.icon, c.android.adaptiveIcon.foregroundImage]) assert.ok(existsSync(new URL(f, root)), f);
assert.throws(() => build('thuthap'), /không hợp lệ/);
delete process.env.EXPO_PUBLIC_APP_VARIANT;

// Đồng ý nghiên cứu: bản đầy đủ chặn xuất khi chưa có, bản thu thập thì không. Hồ sơ từng ghi rút đồng ý vẫn bị chặn ở cả hai bản.
const today = '2026-12-25';
const patient = { id: 'p', researchConsent: false },
  withdrawn = { ...patient, consentForm: { code: 'PDY-01', by: 'u', at: 't' } };
const image = { patientId: 'p', label: { confirmedAt: today, quality: 'pass' } } as never;
assert.deepEqual(exportBlockers(image, patient, full.consent), ['no_consent']);
assert.deepEqual(exportBlockers(image, patient, collect.consent), []);
assert.deepEqual(exportBlockers(image, { ...withdrawn, researchConsent: true }, collect.consent), []);
for (const inApp of [full.consent, collect.consent])
  assert.deepEqual(exportBlockers(image, withdrawn, inApp), ['no_consent']);
assert.deepEqual(exportBlockers(image, { ...patient, id: 'khac' }, collect.consent), ['no_consent'], 'hồ sơ khác');
console.log('variant.test: đạt (' + routes.length + ' màn)');
