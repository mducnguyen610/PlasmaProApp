// Chạy: node src/lib/capture/draftSync.test.ts
// Gửi nháp lên máy chủ: chỉ gửi bản mới nhất, chỉ báo đã giữ khi đủ tệp, lỗi và máy khác sửa thì không mất nháp.
import assert from 'node:assert/strict';
import {
  createDraftSync,
  draftProblem,
  draftSummary,
  draftSyncInfo,
  memoryFiles,
  NO_IMAGE,
  type DraftsState,
} from './draftSync.ts';
import { ServerError } from '../server/serverApi.ts';

interface Call {
  path: string;
  method: string;
  body: any;
  resolve: (value?: unknown) => void;
  reject: (e: Error) => void;
}
const tick = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 2);
  });
const plan = (form: string, extra = {}) => ({
  id: 'pd-1',
  patientId: 'p1',
  woundId: 'w1',
  doctorId: 'u1',
  createdAt: 'x',
  updatedAt: 'x',
  form: { title: form },
  ...extra,
});
const shot = (key: string) => ({ key, uri: `blob:${key}`, ext: 'jpg' });
const capture = (keys: string[], extra = {}) =>
  ({
    id: 'nd-1',
    by: 'u1',
    params: {},
    scope: 'u1|w1',
    patientId: 'p1',
    woundId: 'w1',
    visitId: null,
    shots: keys.map(shot),
    representativeKey: keys[0],
    createdAt: 'x',
    updatedAt: 'x',
    history: [{ at: 'x', action: 'add', key: keys[0], oldUri: 'blob:cu' }],
    ...extra,
  }) as never;

function setup(retryMs = 100_000, readFails = false) {
  const calls: Call[] = [];
  const removed: string[] = [];
  let state: DraftsState | null = { drafts: {}, draftSync: {} };
  let n = 0;
  const sync = createDraftSync({
    request: (path, method = 'GET', body) =>
      new Promise((resolve, reject) => {
        calls.push({ path, method, body, resolve, reject });
      }),
    file: async (path) => (path.endsWith('/mat') ? null : `data:${path}`),
    files: {
      ...memoryFiles,
      read: async () => {
        if (readFails) throw new Error('hỏng');
        return new Blob(['x']);
      },
      remove: (uris) => {
        removed.push(...uris);
      },
    },
    newId: () => `r${++n}`,
    get: () => state,
    set: (change) => {
      state = { ...state!, ...change };
    },
    retryMs,
  });
  const take = async (method: string, path: string) => {
    await tick();
    const i = calls.findIndex((c) => c.method === method && c.path === path);
    assert.notEqual(
      i,
      -1,
      `không có ${method} ${path}, đang chờ: ${calls.map((c) => `${c.method} ${c.path}`).join(', ') || 'không có gì'}`,
    );
    return calls.splice(i, 1)[0];
  };
  const info = (kind: 'capture' | 'plan' | 'evaluation' = 'plan', id = kind === 'plan' ? 'pd-1' : 'nd-1') =>
    draftSyncInfo(state!, kind, id);
  const list = async (rows: unknown[]) => {
    const loading = sync.load();
    (await take('GET', '/drafts')).resolve(rows);
    (await loading)();
  };
  return {
    sync,
    calls,
    take,
    info,
    list,
    removed,
    state: () => state!,
    close: () => {
      state = null;
      sync.stop();
    },
  };
}
const PLAN = '/drafts/plan/pd-1';
const SET = '/drafts/capture/nd-1';
const conflict = (code = 'draft_conflict') => new ServerError('Máy khác đã sửa.', 409, code);

// Sửa liên tục khi đang gửi: chỉ một yêu cầu cùng lúc, lần sau gửi bản mới nhất và nêu lần đã xác nhận.
{
  const { sync, calls, take, info, state } = setup();
  sync.apply({ planDrafts: [plan('a')] });
  assert.equal(info()!.state, 'saving');
  assert.deepEqual(draftSummary(state()), { atRiskCount: 1, savingCount: 1, syncedCount: 0 });
  const first = await take('PUT', PLAN);
  sync.apply({ planDrafts: [plan('b')] });
  sync.apply({ planDrafts: [plan('c')] });
  await tick();
  assert.equal(calls.length, 0);
  first.resolve({ savedAt: 't1', missing: [] });
  const second = await take('PUT', PLAN);
  assert.equal(info()!.state, 'saving', 'bản mới chưa gửi xong');
  assert.equal(second.body.content.form.title, 'c');
  assert.deepEqual(second.body.base, ['r1', 'r3']);
  second.resolve({ savedAt: 't2', missing: [] });
  await tick();
  assert.deepEqual(info(), { kind: 'plan', id: 'pd-1', state: 'synced', savedAt: 't2' });
  assert.deepEqual(draftSummary(state()), { atRiskCount: 0, savingCount: 0, syncedCount: 1 });
}

// Bộ ảnh: chưa đủ tệp thì chưa phải đã giữ. Đường dẫn trên máy không gửi đi.
{
  const { sync, take, info } = setup();
  sync.apply({ captureDrafts: [capture(['a', 'b'])] });
  const put = await take('PUT', SET);
  assert.equal(JSON.stringify(put.body).includes('blob:'), false);
  put.resolve({ savedAt: 't', missing: ['a', 'b'] });
  (await take('POST', `${SET}/files/a`)).resolve({ missing: ['b'] });
  const b = await take('POST', `${SET}/files/b`);
  assert.equal(info('capture')!.state, 'saving');
  b.resolve({ missing: [] });
  await tick();
  assert.equal(info('capture')!.state, 'synced');
}
{
  const { sync, take, info } = setup(100_000, true);
  sync.apply({ captureDrafts: [capture(['a'])] });
  (await take('PUT', SET)).resolve({ savedAt: 't', missing: ['a'] });
  await tick();
  assert.equal(info('capture')!.state, 'failed');
  assert.match(info('capture')!.error!, /ảnh 1/);
}

// Mất mạng: giữ nháp, gửi lại cùng mã, tự gửi lại. Bấm thử lại mà vẫn lỗi thì ném.
{
  const { sync, take, info, state } = setup(10);
  sync.apply({ planDrafts: [plan('a')] });
  const lost = await take('PUT', PLAN);
  lost.reject(new ServerError('Không kết nối được máy chủ.'));
  await tick();
  assert.deepEqual(
    [info()!.state, info()!.error, draftSummary(state()).atRiskCount],
    ['failed', 'Không kết nối được máy chủ.', 1],
  );
  assert.match(draftProblem(info()!)!, /Chưa gửi được nháp/);
  assert.equal(draftProblem({ state: 'synced' }), null);
  assert.equal(draftProblem({ state: 'saving' }), null);
  await new Promise((resolve) => {
    setTimeout(resolve, 25);
  });
  const again = await take('PUT', PLAN);
  assert.equal(again.body.revision, lost.body.revision);
  again.reject(new ServerError('Hồ sơ đã lưu trữ.', 403));
  await tick();
  const failed = assert.rejects(sync.retry('plan', 'pd-1'), /đã lưu trữ/);
  (await take('PUT', PLAN)).reject(new ServerError('Hồ sơ đã lưu trữ.', 403));
  await failed;
  const ok = sync.retry('plan', 'pd-1');
  (await take('PUT', PLAN)).resolve({ savedAt: 't', missing: [] });
  await ok;
  assert.equal(info()!.state, 'synced');
}

// Máy khác sửa: không gửi đè, sửa tiếp vẫn chờ chọn. Giữ bản này thì ghi đè, lấy bản máy chủ thì thay.
{
  const { sync, calls, take, info, state } = setup();
  sync.apply({ planDrafts: [plan('a')] });
  (await take('PUT', PLAN)).reject(conflict());
  await tick();
  assert.equal(info()!.state, 'conflict');
  sync.apply({ planDrafts: [plan('b')] });
  await tick();
  assert.equal(calls.length, 0);
  const mine = sync.resolve('plan', 'pd-1', 'mine');
  const put = await take('PUT', PLAN);
  assert.deepEqual([put.body.overwrite, put.body.content.form.title], [true, 'b']);
  put.resolve({ savedAt: 't', missing: [] });
  await mine;
  assert.equal(info()!.state, 'synced');
  sync.apply({ planDrafts: [plan('c')] });
  (await take('PUT', PLAN)).reject(conflict());
  await tick();
  const theirs = sync.resolve('plan', 'pd-1', 'server');
  (await take('GET', '/drafts')).resolve([
    { kind: 'plan', id: 'pd-9', revision: 'x', savedAt: 's', files: [], content: plan('máy khác', { id: 'pd-9' }) },
  ]);
  await theirs;
  assert.deepEqual(
    state().drafts.planDrafts!.map((d) => [d.id, d.form.title]),
    [['pd-9', 'máy khác']],
  );
  assert.equal(draftSummary(state()).atRiskCount, 0);
}

// Tải lại danh sách: máy khác đã sửa thì báo, đã đóng thì bỏ. Nháp vừa sửa trong lúc tải không bị thay hay bỏ.
{
  const { sync, take, info, list, state } = setup();
  const row = (revision: string) => ({
    kind: 'plan',
    id: 'pd-1',
    revision,
    savedAt: 's',
    files: [],
    content: plan('gốc'),
  });
  await list([row('x1')]);
  assert.equal(info()!.state, 'synced');
  await list([row('x2')]);
  assert.equal(info()!.state, 'conflict');
  const mine = sync.resolve('plan', 'pd-1', 'mine');
  (await take('PUT', PLAN)).resolve({ savedAt: 't', missing: [] });
  await mine;
  const loading = sync.load();
  const get = await take('GET', '/drafts');
  sync.apply({ planDrafts: [plan('đang gõ')] });
  (await take('PUT', PLAN)).resolve({ savedAt: 't', missing: [] });
  await tick();
  get.resolve([]);
  (await loading)();
  assert.equal(state().drafts.planDrafts![0].form.title, 'đang gõ');
  await list([]);
  assert.deepEqual([state().drafts.planDrafts, info()], [[], undefined]);
}

// Bỏ nháp: máy chủ chưa đóng được thì giữ lại. Lần gửi đầu còn treo thì đợi, để nháp không được tạo lại sau khi bỏ.
{
  const { sync, calls, take, info, state } = setup();
  sync.apply({ planDrafts: [plan('a')] });
  const put = await take('PUT', PLAN);
  const drop = sync.drop('plan', 'pd-1');
  await tick();
  assert.equal(calls.length, 0);
  put.resolve({ savedAt: 't', missing: [] });
  const failed = assert.rejects(drop, /mạng/);
  (await take('POST', `${PLAN}/close`)).reject(new ServerError('mất mạng'));
  await failed;
  assert.deepEqual([state().drafts.planDrafts!.length, info()!.state], [1, 'failed']);
  const done = sync.drop('plan', 'pd-1');
  (await take('POST', `${PLAN}/close`)).resolve({});
  await done;
  assert.deepEqual([state().drafts.planDrafts!.length, info()], [0, undefined]);
}

// Lưu chính thức xong khi nháp còn đang gửi: nháp biến mất ngay, kết quả về muộn không đưa trở lại, máy chủ được báo đóng.
{
  const { sync, take, info, state, removed } = setup();
  sync.apply({ captureDrafts: [capture(['a'])] });
  const put = await take('PUT', SET);
  sync.apply({ captureDrafts: [] });
  put.resolve({ savedAt: 't', missing: ['a'] });
  assert.deepEqual((await take('POST', `${SET}/close`)).body, {});
  assert.deepEqual([state().drafts.captureDrafts, info('capture'), removed.includes('blob:a')], [[], undefined, true]);
}

// Mở lại bộ ảnh: tải ảnh, ảnh máy chủ không có thì báo thứ tự. Mất mạng thì ném, không bỏ ảnh.
{
  const { sync, list, state, info } = setup();
  const content = {
    ...(capture(['a', 'mat']) as object),
    shots: [
      { key: 'a', ext: 'jpg' },
      { key: 'mat', ext: 'jpg' },
    ],
  };
  await list([{ kind: 'capture', id: 'nd-1', revision: 'x', savedAt: 's', files: ['a'], content }]);
  assert.equal(info('capture')!.state, 'failed', 'máy chủ thiếu tệp thì không phải đã giữ');
  assert.equal(state().drafts.captureDrafts![0].shots[0].uri, NO_IMAGE);
  const { draft, missing } = await sync.restore('nd-1', 'giờ');
  assert.deepEqual(
    [missing, draft.shots.map((s) => s.uri), draft.shots[0].storedUri],
    [[2], [`data:${SET}/files/a`], undefined],
  );
}
{
  let state: DraftsState = {
    drafts: { captureDrafts: [{ ...(capture(['a']) as object), shots: [{ ...shot('a'), uri: NO_IMAGE }] } as never] },
    draftSync: {},
  };
  const sync = createDraftSync({
    request: async () => [],
    file: async () => {
      throw new ServerError('mất mạng');
    },
    files: memoryFiles,
    newId: () => 'r',
    get: () => state,
    set: (c) => {
      state = { ...state, ...c };
    },
  });
  await assert.rejects(sync.restore('nd-1', 'giờ'), /mất mạng/);
  assert.equal(state.drafts.captureDrafts![0].shots.length, 1);
}

// Máy chủ bản cũ: nháp chỉ ở bộ nhớ, không gửi trường lạ. Đóng phiên thì không ghi gì thêm.
{
  const { sync, calls, take, info, state, close } = setup();
  const loading = sync.load();
  (await take('GET', '/drafts')).reject(new ServerError('Cannot GET', 404));
  (await loading)();
  sync.apply({ planDrafts: [plan('a')] });
  await tick();
  assert.deepEqual(
    [calls.length, info()!.state, draftSummary(state()).atRiskCount, sync.ref('plan', 'pd-1')],
    [0, 'sessionOnly', 1, {}],
  );
  await sync.drop('plan', 'pd-1');
  assert.equal(draftSummary(state()).atRiskCount, 0);
  close();
}
{
  const { sync, take, close } = setup();
  sync.apply({ planDrafts: [plan('a')] });
  const put = await take('PUT', PLAN);
  close();
  put.resolve({ savedAt: 't', missing: [] });
  await tick();
}

// Hai nháp của cùng một công việc chỉ đếm một lần.
{
  const two = {
    evaluationDrafts: [{ id: 'dr-1', captureSetId: 'cs' }, { id: 'dr-2', captureSetId: 'cs' }, { id: 'dr-3' }],
  } as never;
  assert.deepEqual(draftSummary({ drafts: two, draftSync: {} }), { atRiskCount: 2, savingCount: 0, syncedCount: 0 });
}
console.log('draftSync.test: đạt');
