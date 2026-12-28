/** Tái khám qua đúng mã nối máy chủ của ứng dụng: ngày hẹn, và phác đồ kết thúc sớm. */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { openApp, saveSet } from './app-helper.mjs';
import { CHECKS } from './fixtures.mjs';
import { startServer } from './helper.mjs';
import { localDay } from '../../src/lib/plan/course.ts';
import { withLabelPatch } from '../../src/lib/images/imageLabel.ts';
import { protocolLastDay } from '../../src/lib/plan/sessionSchedule.ts';
import { lastExams, revisitFlagged, woundCareStatus } from '../../src/lib/wound/woundStatus.ts';

let server, storage;
before(async () => {
  storage = process.env.STORAGE_DIR = await mkdtemp(join(tmpdir(), 'plasma-anh-'));
  server = await startServer();
});
after(async () => {
  await server?.stop();
  await rm(storage, { recursive: true, force: true });
});

test('đặt, đọc lại, bỏ ngày hẹn; lần khám mới làm dấu hết hiệu lực', async () => {
  const app = await openApp(server, 'bacsi1');
  const { id } = app.data().wounds.find((w) => w.status === 'active' && app.data().patients.some((p) => p.id === w.patientId && !p.archivedAt));
  const woundIn = (a) => a.data().wounds.find((w) => w.id === id);
  const flagged = () => revisitFlagged(woundIn(app), lastExams(app.data()));
  const date = localDay(new Date(Date.now() + 7 * 86400_000));

  await app.workspace.updateWound(id, { revisit: true, revisitDate: date });
  assert.deepEqual([flagged(), woundIn(app).revisitDate], [true, date]);
  assert.equal(woundIn(await openApp(server, 'bacsi1')).revisitDate, date, 'mở lại ở máy khác');

  await app.workspace.updateWound(id, { revisit: false, revisitDate: undefined });
  assert.deepEqual([flagged(), woundIn(app).revisitDate], [false, undefined]);
  await app.workspace.updateWound(id, { revisit: true, revisitDate: undefined });
  assert.deepEqual([flagged(), woundIn(app).revisitDate], [true, undefined], 'không bắt buộc có ngày');
  await assert.rejects(app.workspace.updateWound(id, { revisit: true, revisitDate: '2020-01-01' }), /từ hôm nay/);

  await app.workspace.updateWound(id, { revisit: true, revisitDate: date });
  await saveSet(app, woundIn(app));
  assert.equal(flagged(), false, 'khám lại thì hết dấu');
});

test('phác đồ kết thúc sớm: khám lại trước ngày kết thúc dự kiến là đã tái khám', async () => {
  const app = await openApp(server, 'bacsi1');
  const wound = app.data().wounds.find((w) => w.status === 'active' && app.data().patients.some((p) => p.id === w.patientId && !p.archivedAt));
  const care = (a = app) => woundCareStatus(a.data().wounds.find((w) => w.id === wound.id), a.data().plans, lastExams(a.data()));
  const mine = () => app.data().plans.filter((p) => p.woundId === wound.id);
  for (const p of mine().filter((x) => x.status !== 'ended')) await app.clinical.endPlan(p.protocolId, 'Dọn');
  const { imageId } = await saveSet(app, wound);
  await app.clinical.updateImage(imageId, (im) => withLabelPatch(im, { quality: 'pass', confidence: 'certain' }, app.actor().id, new Date().toISOString()));
  const end = localDay(new Date(Date.now() + 14 * 86400_000));
  await app.clinical.savePlan({
    patientId: wound.patientId, woundId: wound.id, status: 'active', phases: [{ from: localDay(), to: end, pattern: 'daily', n: 1 }], sessionsPerDay: 1, minIntervalMin: 60, targetEnergyWh: null,
    doseLevel: 2, treatmentMode: 'cold', checks: CHECKS, durationSec: 120, secondsPerCm2: null, areaAtStart: 5.2, reviewAtDay: 28, startDate: localDay(), endDate: end,
    reviewSchedule: '', notes: '', reason: 'Lập phác đồ mới', confirmed: true, basisImageId: imageId,
  });
  const { protocolId } = mine().find((p) => p.status === 'active');
  const plan = () => mine().find((p) => p.protocolId === protocolId);
  assert.deepEqual([care(), 'endedAt' in plan()], ['treating', false]);
  await app.clinical.endPlan(protocolId, 'Kích ứng');
  assert.ok(Math.abs(Date.parse(plan().endedAt) - Date.now()) < 60_000);
  assert.equal(care(), 'revisit', 'lần khám trước lúc kết thúc chưa tính');
  assert.equal(protocolLastDay([plan()]), localDay(), 'lịch dừng ở ngày kết thúc thật');
  await saveSet(app, wound);
  assert.equal(care(), 'examined');
  assert.equal(care(await openApp(server, 'bacsi1')), 'examined', 'mở lại ở máy khác');
});
