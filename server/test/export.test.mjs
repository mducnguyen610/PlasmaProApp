/** Gói xuất từ máy chủ: đủ số đo, vùng mô, phiếu, câu hỏi, phác đồ, phiên; đúng từ điển; không lộ mã thật. Chỉ dữ liệu mô phỏng. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import JSZip from 'jszip';
import { ID } from '../db/seed.mjs';
import { withLabelConfirmed, withLabelPatch } from '../../src/lib/images/imageLabel.ts';
import { localDay } from '../../src/lib/plan/course.ts';
import { splitForPatient } from '../../src/lib/naming.ts';
import { HEIGHT, WIDTH } from './fixtures.mjs';
import { now, openApp, saveSet } from './app-helper.mjs';
import { startServer } from './helper.mjs';

let server, storage, app, token;
const patientId = ID.patient1, woundId = ID.wound1;
const LEVELS = Object.fromEntries(['granulation', 'necrosis', 'exudate', 'periwound', 'infection'].map((k) => [k, { level: 'low', note: 'GHI CHÚ RIÊNG' }]));
before(async () => {
  storage = await mkdtemp(join(tmpdir(), 'plasma-xuat-'));
  process.env.STORAGE_DIR = storage;
  server = await startServer();
  await server.db.query('UPDATE account SET research_access = true WHERE id = $1', [ID.doctor1]);
  [app, token] = await Promise.all([openApp(server, 'bacsi1'), server.token('bacsi1')]);
});
after(async () => {
  await server?.stop();
  await rm(storage, { recursive: true, force: true });
});

const parse = (text) => {
  const [head, ...rows] = text.trim().split('\n').map((line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].slice(0, -1).map((m) => m[1].replace(/^"|"$/g, '').replaceAll('""', '"')));
  return rows.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? ''])));
};

test('dữ liệu nhập ở màn hình có đủ trong gói và khớp từ điển', async () => {
  const wound = app.data().wounds.find((w) => w.id === woundId);
  await app.clinical.saveClinicalForm({ kind: 'patient', patientId, answers: { comorbidity: ['diabetes', 'pad'], medication: ['none'], dialysis: 'no', mobility: 'walking', smoking: 'never', fitzpatrick: '4', implant: 'unable' } });
  await app.clinical.saveClinicalForm({ kind: 'wound', patientId, woundId, answers: { recurrent: 'yes' } });
  await app.clinical.saveClinicalForm({ kind: 'outcome', patientId, woundId, answers: { events: ['recurrence'], recurrence_date: localDay() } });
  const { imageId } = await saveSet(app, wound, { imageQuality: 'pass' });
  const me = app.actor().id;
  await app.clinical.updateImage(imageId, (im) => withLabelPatch(im, { imageType: 'follow_up', confidence: 'certain', quality: 'pass', note: 'GHI CHÚ RIÊNG', traits: LEVELS }, me, now()));
  await app.clinical.updateImage(imageId, (im) => withLabelConfirmed(im, me, now()));
  for (const p of app.data().plans.filter((p) => p.woundId === woundId && p.status !== 'ended')) await app.clinical.endPlan(p.protocolId, 'Dọn');
  const plan = await server.call('POST', '/plans', { token, body: {
    woundId, startDate: localDay(), endDate: localDay(new Date(Date.now() + 14 * 86400_000)), sessionsPerDay: 1, durationSec: 180, doseLevel: 2, treatmentMode: 'cold', notes: 'GHI CHÚ RIÊNG', reason: 'GHI CHÚ RIÊNG',
    extra: { confirmed: true, basisImageId: imageId, checks: { goal: 'both', bed_prep: 'cleaned', moisture: 'moist', limb_pulse: 'unable', sensation: 'intact', caution: ['none'] } },
  } });
  assert.equal(plan.status, 201, JSON.stringify(plan.body));
  const { rows: [device] } = await server.db.query('SELECT id FROM device LIMIT 1');
  await server.db.query(
    `INSERT INTO treatment_session (device_id, device_session_id, patient_id, wound_id, plan_id, started_at, duration_sec, status, source) VALUES ($1, 'MA-MAY-1', $2, $3, $4, now(), 170, 'completed', 'simulated')`,
    [device.id, patientId, woundId, plan.body.id]);
  await server.db.query("INSERT INTO symptom_report (patient_id, wound_id, kind, content, pain_level) VALUES ($1, $2, 'symptom', 'GHI CHÚ RIÊNG', 7)", [patientId, woundId]);

  const { body: set } = await server.call('POST', '/datasets', { token, body: { name: 'Bộ xuất' } });
  // Nhãn sửa sau khi đóng băng không được vào gói.
  await app.workspace.refresh();
  await app.clinical.updateImage(imageId, (im) => withLabelPatch(im, { confidence: 'uncertain' }, me, now()));
  const res = await server.raw(`/datasets/${set.id}/export`, token);
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.equal(res.status, 200, bytes.toString());
  // Cho kiểm bằng công cụ ngoài: KEEP_ZIP=/đường/dẫn.zip
  if (process.env.KEEP_ZIP) await writeFile(process.env.KEEP_ZIP, bytes);
  const zip = await JSZip.loadAsync(bytes);
  const files = Object.fromEntries(await Promise.all(Object.values(zip.files).filter((f) => !f.dir).map(async (f) => [f.name, f.name.endsWith('.jpg') ? null : await f.async('string')])));
  assert.deepEqual(Object.keys(files).sort(), ['README.txt', 'SHA256SUMS.txt', 'assessment-codes.json', 'capture-quality.json', 'clinical-codes.json', 'datapackage.json', 'dataset-info.json',
    'images/00001.jpg', 'labels.csv', 'labels.json', 'patients.csv', 'plans.csv', 'reports.csv', 'sessions.csv', 'tissue-codes.json', 'wounds.csv']);

  const [label] = JSON.parse(files['labels.json']);
  const { rows: [{ research_code }] } = await server.db.query('SELECT research_code FROM patient WHERE id = $1', [patientId]);
  assert.deepEqual([label.image_id, label.seq, label.filename, label.subject_code, label.capture_set_id, label.split], ['00001', 1, '00001.jpg', 'S0001', 'B00001', splitForPatient(research_code)]);
  assert.deepEqual([label.image_width, label.image_height, label.confidence, label.area_reference_cm2, label.area_reference_method], [WIDTH, HEIGHT, 'certain', 5.2, 'ruler_on_wound']);
  assert.deepEqual([label.tissue_state, label.tissue_regions[0].tissue_code, label.manual_dims_cm, label.stamp_count, label.frame_fit], ['confirmed', 'granulation', { length: 3.4, width: 1.6 }, 1, 'within']);
  assert.ok(label.stamp_estimate_cm2 > 0 && label.check_distance_cm > 0);
  // Phiếu còn khớp số đo sau khi đi qua jsonb (dims và framing đổi thứ tự khóa).
  assert.ok(label.criteria_version);
  assert.ok(label.assessment_codes.results.some((r) => r.code === 'DT' && r.value === '5.2'));
  assert.ok(Object.values(label.raters).every((r) => /^NG-[0-9a-f]{12}$/.test(r)));

  const tables = Object.fromEntries(['labels', 'patients', 'wounds', 'plans', 'sessions', 'reports'].map((t) => [t, parse(files[`${t}.csv`])]));
  assert.deepEqual([tables.labels[0].area_cm2, tables.labels[0].split, tables.labels[0].filename], ['5.2', label.split, '00001.jpg']);
  assert.deepEqual([tables.patients[0].subject_code, tables.patients[0].comorbidity, tables.patients[0].implant], ['S0001', 'diabetes|pad', 'unable']);
  assert.deepEqual([tables.wounds[0].recurrent, tables.wounds[0].events, tables.wounds[0].cause_group], ['yes', 'recurrence', 'trauma']);
  assert.match(tables.wounds[0].recurrence_day, /^\d+$/);
  const current = tables.plans.find((p) => p.goal);
  assert.deepEqual([current.goal, current.limb_pulse, current.energy_level, current.area_cm2, current.area_image_id], ['both', 'unable', '2', '5.2', '00001']);
  assert.ok(tables.sessions.some((s) => s.duration_sec === '170' && s.energy_level === '2'));

  const { report_kind, pain_level, handled, wound_code } = tables.reports.at(-1);
  assert.deepEqual([report_kind, pain_level, handled, wound_code], ['symptom', '7', '0', tables.wounds[0].wound_code]);

  const { resources } = JSON.parse(files['datapackage.json']);
  assert.ok(resources.every((r) => files[r.path] !== undefined));
  for (const [name, rows] of Object.entries(tables)) {
    const { fields } = resources.find((r) => r.name === name).schema;
    assert.deepEqual(fields.map((f) => f.name), Object.keys(rows[0]), name);
    for (const f of fields.filter((x) => x.categories)) for (const row of rows) {
      const v = row[f.name];
      assert.ok(v === '' || (v === 'unable' && f.missingValues) || f.categories.some((c) => String(c.value) === v), `${name}.${f.name}: ${v}`);
    }
  }
  const sums = Object.fromEntries(files['SHA256SUMS.txt'].trim().split('\n').map((l) => l.split('  ').reverse()));
  assert.equal(sums['labels.csv'], createHash('sha256').update(files['labels.csv']).digest('hex'));

  const { rows: [real] } = await server.db.query('SELECT code, name, phone FROM patient WHERE id = $1', [patientId]);
  const secrets = [...Object.values(real).filter(Boolean), research_code, patientId, woundId, imageId, me, device.id, plan.body.id, 'GHI CHÚ RIÊNG', 'MA-MAY-1', app.data().images.find((i) => i.id === imageId).captureSetId];
  const day = localDay();
  for (const [name, content] of Object.entries(files)) {
    if (!content) continue;
    for (const secret of secrets) assert.equal(content.includes(secret), false, `${name} có ${secret}`);
    // Ngày xuất chỉ nằm ở README.txt và datapackage.json.
    const body = name === 'datapackage.json' ? content.replace(/"created": "[^"]+"/, '') : content;
    if (name !== 'README.txt') { assert.equal(body.includes(day), false, `${name} có ngày thật`); assert.doesNotMatch(body, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/, name); }
  }
});
