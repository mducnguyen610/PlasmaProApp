// Chạy: node src/lib/capture/draftShelf.test.ts
// Nháp hồ sơ máy chủ chưa gửi xong: tắt ứng dụng không mất, chỉ đúng tài khoản đọc lại, máy chủ nhận đủ thì xóa.
import assert from 'node:assert/strict';
import { createDraftShelf, SHELF_KEY } from './draftShelf.ts';
import {
  createDraftSync,
  draftProblem,
  draftsOnDevice,
  draftSummary,
  draftSyncInfo,
  memoryFiles,
  NO_IMAGE,
  type DraftsState,
} from './draftSync.ts';
import { ServerError } from '../server/serverApi.ts';

const tick = (ms = 10) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms * 5);
  });
const A = 'http://may|bs-a',
  B = 'http://may|bs-b';
const shot = (key: string) => ({ key, uri: `tam:${key}`, ext: 'jpg' });
const capture = (keys: string[], extra = {}) =>
  ({
    id: 'nd-1',
    by: 'bs-a',
    params: {},
    scope: 'bs-a|w1',
    patientId: 'p1',
    woundId: 'w1',
    visitId: null,
    shots: keys.map(shot),
    representativeKey: keys[0],
    createdAt: 'x',
    updatedAt: 'x',
    history: [],
    ...extra,
  }) as never;

/** Điện thoại: phần còn lại sau khi tắt ứng dụng. */
function phone() {
  const kv = new Map<string, string>();
  const photos = new Map<string, string>();
  const full = { on: false };
  const shelf = createDraftShelf(
    {
      getItem: async (k) => kv.get(k) ?? null,
      setItem: async (k, v) => {
        if (full.on) throw new Error('hết chỗ');
        kv.set(k, v);
      },
      removeItem: async (k) => {
        kv.delete(k);
      },
    },
    {
      put: async (key, src) => {
        photos.set(`luu:${key}`, src);
        return `luu:${key}`;
      },
      get: async (s) => (photos.has(s) ? s : null),
      remove: async (s) => {
        photos.delete(s);
      },
    },
  );
  return { kv, photos, shelf, full };
}
/** Máy chủ giả giữ nháp như server/src/drafts. */
function host() {
  const rows = new Map<string, any>();
  const net = { on: true };
  const sent: string[] = [];
  const request = async (path: string, method = 'GET', body?: any) => {
    await Promise.resolve();
    if (!net.on) throw new ServerError('Không kết nối được máy chủ.');
    if (path === '/drafts') return [...rows.values()].filter((r) => !r.closed).map((r) => ({ ...r }));
    const [, , kind, id, action, key] = path.split('/');
    const row = rows.get(id);
    const missing = () =>
      rows
        .get(id)
        .content.shots.map((s: any) => s.key)
        .filter((k: string) => !rows.get(id).files.includes(k));
    if (method === 'PUT') {
      if (row && !body.overwrite && row.revision !== body.revision && !body.base.includes(row.revision))
        throw new ServerError(
          row.closed ? 'Đã lưu thành hồ sơ.' : 'Máy khác đã sửa.',
          409,
          row.closed ? 'draft_closed' : 'draft_conflict',
        );
      if (row?.closed && !body.overwrite) throw new ServerError('Đã lưu thành hồ sơ.', 409, 'draft_closed');
      rows.set(id, { kind, id, revision: body.revision, savedAt: 't', content: body.content, files: row?.files ?? [] });
      return { savedAt: 't', missing: missing() };
    }
    if (action === 'files') {
      row.files.push(key);
      sent.push(key);
      return { missing: missing() };
    }
    if (action === 'close') {
      if (row) row.closed = true;
      return {};
    }
    throw new Error(path);
  };
  return { rows, net, sent, request };
}
let n = 0;
async function open(p: ReturnType<typeof phone>, h: ReturnType<typeof host>, owner = A) {
  let state: DraftsState | null = { drafts: {}, draftSync: {} };
  const readUris: string[] = [];
  const sync = createDraftSync({
    request: h.request,
    file: async () => null,
    files: {
      ...memoryFiles,
      read: async (uri) => {
        readUris.push(uri);
        return new Blob(['x']);
      },
    },
    shelf: { at: p.shelf, owner },
    newId: () => `r${++n}`,
    get: () => state,
    set: (c) => {
      state = { ...state!, ...c };
    },
    retryMs: 100_000,
  });
  (await sync.load())();
  await tick(30);
  return {
    sync,
    readUris,
    state: () => state!,
    info: () => draftSyncInfo(state!, 'capture', 'nd-1'),
    kill: () => {
      state = null;
      sync.stop();
    },
  };
}

// Mất mạng, chụp, tắt ứng dụng, mở lại có mạng: còn đủ ảnh, tự gửi, rồi xóa khỏi điện thoại.
{
  const p = phone(),
    h = host();
  let app = await open(p, h);
  app.sync.apply({ captureDrafts: [capture(['a', 'b'])] });
  await tick(40);
  assert.deepEqual(
    [h.rows.get('nd-1').files, p.kv.size, p.photos.size, app.info()!.state],
    [['a', 'b'], 0, 0, 'synced'],
    'gửi xong thì không còn gì trên điện thoại',
  );
  h.net.on = false;
  app.sync.apply({ captureDrafts: [capture(['a', 'b', 'c'])] });
  await tick(40);
  assert.deepEqual([app.info()!.state, app.info()!.onDevice], ['failed', true]);
  assert.deepEqual(
    [draftSummary(app.state()), draftsOnDevice(app.state())],
    [{ atRiskCount: 0, savingCount: 0, syncedCount: 0 }, 1],
  );
  assert.match(draftProblem(app.info()!)!, /đang lưu trên điện thoại này/);
  assert.equal(p.kv.get(SHELF_KEY)!.includes('tam:'), false, 'không ghi đường dẫn tạm');
  app.kill();

  // Tài khoản khác trên cùng điện thoại không thấy và không xóa mất.
  h.net.on = true;
  const other = await open(p, { ...host(), net: h.net }, B);
  assert.deepEqual(other.state().drafts, {});
  other.kill();
  await tick();

  app = await open(p, h);
  await tick(40);
  assert.equal((app.state().drafts.captureDrafts![0] as any).shots.length, 3);
  assert.deepEqual([app.info()!.state, h.sent.at(-1), app.readUris], ['synced', 'c', ['luu:may-chu-nd-1-c']]);
  assert.deepEqual([p.kv.size, p.photos.size], [0, 0]);
  app.kill();
}

// Mở lại khi chưa gửi được: xem được ảnh từ điện thoại. Bỏ một ảnh thì ảnh đó cũng bị xóa khỏi điện thoại.
{
  const p = phone(),
    h = host();
  let app = await open(p, h);
  h.net.on = false;
  app.sync.apply({ captureDrafts: [capture(['a', 'b'])] });
  await tick(30);
  app.kill();
  h.net.on = true;
  app = await open(p, {
    ...h,
    request: async (path: string, m?: string, b?: any) => {
      if (m) throw new ServerError('Không kết nối được máy chủ.');
      return h.request(path, m, b);
    },
  });
  assert.equal((app.state().drafts.captureDrafts![0] as any).shots[0].uri, NO_IMAGE);
  const { draft, missing } = await app.sync.restore('nd-1', 'x');
  assert.deepEqual([draft.shots.map((s: any) => s.uri), missing], [['luu:may-chu-nd-1-a', 'luu:may-chu-nd-1-b'], []]);
  app.sync.apply({ captureDrafts: [capture(['b'])] });
  await tick(30);
  assert.deepEqual([...p.photos.keys()], ['luu:may-chu-nd-1-b']);
  app.kill();
}

// Mất phản hồi của lần gửi cuối rồi tắt: gửi lại không bị coi là máy khác sửa.
{
  const p = phone(),
    h = host();
  let app = await open(p, {
    ...h,
    request: async (path: string, m?: string, b?: any) => {
      const r = await h.request(path, m, b);
      if (m) throw new ServerError('Không kết nối được máy chủ.');
      return r;
    },
  });
  app.sync.apply({ captureDrafts: [capture(['a'])] });
  await tick(30);
  app.kill();
  app = await open(p, h);
  await tick(30);
  assert.equal(app.info()!.state, 'synced');
  app.kill();
}

// Trong lúc tắt, máy khác sửa hoặc đã lưu thành hồ sơ: không ghi đè, chọn bản máy chủ thì xóa bản trên điện thoại.
for (const closed of [false, true]) {
  const p = phone(),
    h = host();
  let app = await open(p, h);
  app.sync.apply({ captureDrafts: [capture(['a'])] });
  await tick(30);
  h.net.on = false;
  app.sync.apply({ captureDrafts: [capture(['a', 'b'])] });
  await tick(30);
  app.kill();
  h.net.on = true;
  Object.assign(h.rows.get('nd-1'), { revision: 'may-khac', closed });
  app = await open(p, h);
  await tick(30);
  assert.deepEqual(
    [app.info()!.state, !!app.info()!.closed, app.info()!.onDevice, h.rows.get('nd-1').revision],
    ['conflict', closed, true, 'may-khac'],
  );
  await app.sync.resolve('capture', 'nd-1', 'server');
  await tick();
  assert.deepEqual([app.state().drafts.captureDrafts!.length, p.kv.size, p.photos.size], [closed ? 0 : 1, 0, 0]);
  app.kill();
}

// Bỏ nháp hoặc lưu thành hồ sơ thì xóa khỏi điện thoại. Hết dung lượng thì không báo là đã giữ và không để sót ảnh.
{
  const p = phone(),
    h = host();
  const app = await open(p, h);
  h.net.on = false;
  app.sync.apply({ captureDrafts: [capture(['a'])] });
  await tick(30);
  assert.equal(p.photos.size, 1);
  app.sync.apply({ captureDrafts: [] });
  await tick(30);
  assert.deepEqual([p.kv.size, p.photos.size], [0, 0]);
  p.full.on = true;
  app.sync.apply({ captureDrafts: [capture(['z'], { id: 'nd-1' })] });
  await tick(30);
  assert.deepEqual([app.info()!.onDevice, draftSummary(app.state()).atRiskCount, p.photos.size], [undefined, 1, 0]);
  assert.match(draftProblem(app.info()!)!, /Đừng đóng ứng dụng/);
  app.kill();
}
console.log('draftShelf.test: đạt');
