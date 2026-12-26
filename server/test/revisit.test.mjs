/** Ngày hẹn tái khám qua đúng mã nối máy chủ của ứng dụng: đặt, đọc lại ở máy khác, bỏ, và tự hết khi khám lại. */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { openApp, saveSet } from './app-helper.mjs';
import { startServer } from './helper.mjs';
import { localDay } from '../../src/lib/course.ts';
import { lastExams, revisitFlagged } from '../../src/lib/woundStatus.ts';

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
