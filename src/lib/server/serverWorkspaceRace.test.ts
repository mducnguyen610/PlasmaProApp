// Chạy: node src/lib/server/serverWorkspaceRace.test.ts
// Thứ tự hoàn thành giữa tải ảnh nền, sửa nháp, ghi hồ sơ, tải lại và đóng phiên. Mọi yêu cầu do kiểm thử tự cho kết thúc.
import assert from 'node:assert/strict';
import { createServerClient, ServerError } from './serverApi.ts';
import { createServerWorkspace, type ServerRecord, type ServerWoundRecord } from './serverWorkspace.ts';

const wound = (extra: Partial<ServerWoundRecord> = {}): ServerWoundRecord => ({
  id: 'w1',
  patientId: 'p1',
  code: 'VT01',
  location: 'Gót chân',
  locationCode: null,
  startDate: '2026-12-01',
  status: 'active',
  version: 1,
  updatedAt: '2026-12-01T00:00:00Z',
  revisitAt: null,
  revisitDate: null,
  closureCheck1: null,
  followUpFrom: null,
  onsetDate: null,
  onsetUnknown: false,
  causes: [],
  ...extra,
});
const record = (extra: Partial<ServerRecord> = {}): ServerRecord => ({
  id: 'p1',
  code: 'BN001',
  identityMode: 'code_only',
  name: null,
  birthDate: null,
  birthYear: null,
  sex: null,
  phone: null,
  doctorId: 'u1',
  createdAt: '2026-12-01T20:00:00.000Z',
  version: 1,
  archivedAt: null,
  archivedBy: null,
  archiveReason: null,
  archiveEffectiveDate: null,
  researchConsent: null,
  consentAt: null,
  demographics: [],
  tracking: [],
  wounds: [wound()],
  images: [{ id: 'i1' }],
  ...extra,
});

const LIST = '/patients/mine?view=summary',
  P1 = '/patients/p1/record';
interface Call {
  path: string;
  method: string;
  body: any;
  resolve: (value: unknown) => void;
  reject: (e: Error) => void;
}
const tick = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve);
  });

/** Phiên đã mở với hồ sơ p1. Ảnh i1 đang tải. Yêu cầu sau đó nằm trong calls chờ kiểm thử trả lời. */
async function opened() {
  const calls: Call[] = [];
  let session: { url: string; user: { id: string; name: string; username: string; role: 'doctor' } } | null = null;
  let n = 0;
  const ask = (path: string, method = 'GET', body?: any) =>
    new Promise<any>((resolve, reject) => {
      calls.push({ path, method, body, resolve, reject });
    });
  const ws = createServerWorkspace(
    {
      current: () => session,
      logout: async () => undefined,
      request: async (path, method, body) =>
        path === '/devices' || path.startsWith('/drafts') ? [] : ask(path, method, body),
      image: (id, thumb) => ask(`${thumb ? 'thumb' : 'image'}:${id}`),
    },
    () => `new${++n}`,
  );
  /** Yêu cầu đang chờ đầu tiên của một đường dẫn. */
  const take = (path: string) => {
    const i = calls.findIndex((c) => c.path === path);
    assert.notEqual(
      i,
      -1,
      `không có yêu cầu ${path}, đang chờ: ${calls.map((c) => c.path).join(', ') || 'không có gì'}`,
    );
    return calls.splice(i, 1)[0];
  };
  const login = async (id: string, url = 'http://x', records: ServerRecord[] = [record()]) => {
    session = { url, user: { id, name: id, username: id, role: 'doctor' } };
    const done = ws.open();
    await tick();
    take(LIST).resolve(records);
    await done;
  };
  await login('u1');
  // Màn hình đang xem ảnh gốc i1.
  ws.needPhoto('i1', false);
  return {
    ws,
    calls,
    take,
    login,
    expire: () => {
      session = null;
    },
    ids: () => ws.state()!.records.map((r) => r.id),
  };
}

const failures: unknown[] = [];
/** Chạy hết mọi tình huống rồi mới báo lỗi, để thấy đủ tình huống hỏng. */
async function scenario(name: string, run: () => Promise<void>) {
  const late = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('quá thời gian chờ')), 2000).unref();
  });
  await Promise.race([run(), late]).catch((e) => {
    failures.push(e);
    console.error(`HỎNG: ${name}: ${(e as Error).message.split('\n')[0]}`);
  });
}

// Ảnh tải xong trước khi POST trả hồ sơ mới: hồ sơ vẫn hiện, ảnh vẫn giữ.
await scenario('Ảnh tải xong trước khi POST trả hồ sơ mới: hồ sơ vẫn hiện, ảnh vẫn giữ', async () => {
  const { ws, take, ids } = await opened();
  const made = ws.createPatient(50, 'Nam');
  await tick();
  take('image:i1').resolve('data:1');
  await tick();
  take('/patients').resolve(record({ id: 'p2', images: [] }));
  assert.equal(await made, 'p2');
  assert.deepEqual(ids(), ['p1', 'p2']);
  assert.equal(ws.state()!.files.i1, 'data:1');
});

// Sửa nháp giữa lúc ghi, và cập nhật vết: có cả kết quả lưu lẫn nháp mới.
await scenario('Sửa nháp giữa lúc ghi, và cập nhật vết: có cả kết quả lưu lẫn nháp mới', async () => {
  const { ws, take } = await opened();
  const saved = ws.updateWound('w1', { location: 'Mới' });
  await tick();
  ws.setDrafts({ planDrafts: [{ id: 'd1' } as never] });
  take('image:i1').resolve('data:1');
  await tick();
  take('/wounds/w1').resolve(wound({ version: 2, location: 'Mới' }));
  await saved;
  const state = ws.state()!;
  assert.deepEqual(
    [state.records[0].wounds[0].location, state.drafts.planDrafts?.length, state.files.i1],
    ['Mới', 1, 'data:1'],
  );
  // Lần ghi kế tiếp dùng đúng phiên bản vừa nhận.
  void ws.updateWound('w1', { location: 'Mới hơn' });
  await tick();
  assert.equal(take('/wounds/w1').body.version, 2);
});

// Tải lại lỗi trong lúc ảnh tải xong: báo lỗi, giữ dữ liệu và ảnh. Thử lại được thì hết lỗi.
await scenario('Tải lại lỗi trong lúc ảnh tải xong: báo lỗi, giữ dữ liệu và ảnh', async () => {
  const { ws, take, ids } = await opened();
  const reload = ws.refresh();
  await tick();
  take('image:i1').resolve('data:1');
  await tick();
  take(LIST).reject(new ServerError('mất mạng'));
  await reload;
  assert.deepEqual([ws.state()!.error, ids(), ws.state()!.files.i1], ['mất mạng', ['p1'], 'data:1']);
  const again = ws.refresh();
  await tick();
  take(LIST).resolve([record(), record({ id: 'p2', images: [] })]);
  await again;
  assert.deepEqual([ws.state()!.error, ids(), ws.state()!.files.i1], [null, ['p1', 'p2'], 'data:1']);
});

// Hết phiên trong cùng tình huống: báo cần đăng nhập lại.
await scenario('Hết phiên trong cùng tình huống: báo cần đăng nhập lại', async () => {
  const { ws, take, expire } = await opened();
  const reload = ws.refresh();
  await tick();
  ws.setDrafts({ planDrafts: [] });
  expire();
  take(LIST).reject(new ServerError('hết hạn', 401));
  await reload;
  assert.match(ws.state()!.error!, /Đã hết thời gian đăng nhập/);
});

// Xung đột phiên bản, rồi tải lại cũng lỗi: người gọi nhận lỗi xung đột, màn hình báo lỗi tải lại.
await scenario(
  'Xung đột phiên bản, rồi tải lại cũng lỗi: người gọi nhận lỗi xung đột, màn hình báo lỗi tải lại',
  async () => {
    const { ws, take } = await opened();
    const saved = ws.updateWound('w1', { location: 'Mới' });
    await tick();
    take('/wounds/w1').reject(new ServerError('Đã được người khác sửa.', 409));
    await tick();
    take('image:i1').resolve('data:1');
    await tick();
    take(P1).reject(new ServerError('mất mạng'));
    await assert.rejects(saved, /người khác sửa/);
    assert.equal(ws.state()!.error, 'mất mạng');
  },
);

// Đăng nhập lại cùng tài khoản hoặc máy chủ khác: mọi kết quả của phiên trước bị bỏ, kể cả ảnh, lỗi tải lại và việc đang đợi.
for (const [user, url] of [
  ['u1', 'http://x'],
  ['u1', 'http://y'],
  ['u2', 'http://x'],
]) {
  await scenario(
    `Đăng nhập lại cùng tài khoản hoặc máy chủ khác: mọi kết quả của phiên trước bị bỏ, kể cả ảnh, lỗi tải lại và việc đang đợi (${user}, ${url})`,
    async () => {
      const { ws, calls, take, login, ids } = await opened();
      const oldImage = take('image:i1');
      const first = ws.createPatient(50, 'Nam');
      const queued = ws.createPatient(60, 'Nữ');
      const queuedCheck = assert.rejects(queued, /Đã ngắt với máy chủ/);
      await tick();
      const oldPost = take('/patients');
      ws.close();
      assert.equal(ws.state(), null);
      const reopened = login(user, url, [record({ id: 'p9' })]);
      oldPost.resolve(record({ id: 'p2' }));
      oldImage.resolve('data:cũ');
      await Promise.all([first, queuedCheck, reopened]);
      assert.deepEqual([ids(), ws.state()!.files, ws.state()!.error], [['p9'], {}, null]);
      // Việc đợi của phiên trước không được gửi bằng tài khoản mới.
      assert.equal(
        calls.some((c) => c.path === '/patients'),
        false,
      );
    },
  );
}

// Tải lại của phiên trước lỗi sau khi đã mở phiên mới: không ghi lỗi lên phiên mới.
await scenario('Tải lại của phiên trước lỗi sau khi đã mở phiên mới: không ghi lỗi lên phiên mới', async () => {
  const { ws, take, login } = await opened();
  const reload = ws.refresh();
  await tick();
  const old = take(LIST);
  ws.close();
  const reopened = login('u1');
  old.reject(new ServerError('mất mạng'));
  await Promise.all([reload, reopened]);
  assert.equal(ws.state()!.error, null);
});

// Đóng khi đang mở hồ sơ: không tự mở lại.
await scenario('Đóng khi đang mở hồ sơ: không tự mở lại', async () => {
  const { ws, take } = await opened();
  const reopen = ws.open();
  await tick();
  ws.close();
  take(LIST).resolve([record()]);
  await assert.rejects(reopen, /Đã ngắt với máy chủ/);
  assert.equal(ws.state(), null);
});

// Thao tác nhiều bước: đóng phiên giữa chừng thì bước sau không gửi bằng phiên mới. Nháp chỉ dọn khi lưu xong, trên bản nháp mới nhất.
await scenario('Thao tác nhiều bước: đóng phiên giữa chừng thì bước sau không gửi bằng phiên mới', async () => {
  const { ws, calls, take, login } = await opened();
  const steps = ws.send(async ({ request }) => {
    await request('/a', 'POST');
    await request('/b', 'POST');
  });
  const check = assert.rejects(steps, /Đã ngắt với máy chủ/);
  await tick();
  const a = take('/a');
  ws.close();
  const reopened = login('u1');
  a.resolve({});
  await Promise.all([check, reopened]);
  assert.equal(
    calls.some((c) => c.path === '/b'),
    false,
  );

  ws.setDrafts({ planDrafts: [{ id: 'd1' } as never] });
  const drop = (drafts: any) => ({ planDrafts: drafts.planDrafts.filter((d: any) => d.id !== 'd1') });
  const failed = ws.send(({ request }) => request('/c', 'POST'), drop);
  const failedCheck = assert.rejects(failed, /mất mạng/);
  await tick();
  take('/c').reject(new ServerError('mất mạng'));
  await tick();
  take(LIST).resolve([record()]);
  await failedCheck;
  assert.equal(ws.state()!.drafts.planDrafts!.length, 1);
  const ok = ws.send(({ request }) => request('/c', 'POST'), drop);
  await tick();
  ws.setDrafts({ planDrafts: [{ id: 'd1' } as never, { id: 'd2' } as never] });
  take('/c').resolve({});
  await tick();
  take(LIST).resolve([record()]);
  await ok;
  assert.deepEqual(
    ws.state()!.drafts.planDrafts!.map((d) => d.id),
    ['d2'],
  );
});

// Hết phiên, đăng nhập lại khi hồ sơ còn mở: đúng tài khoản thì giữ nháp, tài khoản khác thì không.
for (const [user, kept] of [
  ['u1', 1],
  ['u2', 0],
] as const) {
  await scenario(`Đăng nhập lại khi hồ sơ còn mở (${user})`, async () => {
    const { ws, expire, login } = await opened();
    ws.setDrafts({ planDrafts: [{ id: 'd1' } as never] });
    expire();
    await login(user);
    assert.equal(ws.state()!.drafts.planDrafts?.length ?? 0, kept);
  });
}

// Mất phản hồi: gửi lại dùng cùng mã, kể cả khi ảnh tải xong giữa hai lần.
await scenario('Mất phản hồi: gửi lại dùng cùng mã, kể cả khi ảnh tải xong giữa hai lần', async () => {
  const { ws, take, ids } = await opened();
  const lost = assert.rejects(ws.createPatient(50, 'Nam'));
  await tick();
  const first = take('/patients');
  take('image:i1').resolve('data:1');
  await tick();
  first.reject(new ServerError('mất mạng'));
  await lost;
  const again = ws.createPatient(50, 'Nam');
  await tick();
  const second = take('/patients');
  assert.equal(second.body.id, first.body.id);
  second.resolve(record({ id: second.body.id, images: [] }));
  await again;
  assert.deepEqual(ids(), ['p1', first.body.id]);
});

const brief = (id = 'p1', extra: Partial<ServerRecord> = {}) =>
  record({
    id,
    summary: true,
    wounds: [wound({ id: `w-${id}`, patientId: id })],
    images: [{ id: `i-${id}` }],
    ...extra,
  });
const full = (id = 'p1', extra: Partial<ServerRecord> = {}) => ({ ...brief(id, extra), summary: undefined });

// Danh sách chỉ có bản gọn. Mở hồ sơ thì tải đúng hồ sơ đó, một lần. Lưu xong chỉ tải lại hồ sơ vừa sửa.
await scenario('Mở, lưu và tải lại chỉ đụng hồ sơ liên quan', async () => {
  const { ws, calls, take, login } = await opened();
  ws.close();
  calls.length = 0;
  await login('u1', 'http://x', [brief('p1'), brief('p2')]);
  assert.deepEqual(
    calls.map((c) => c.path),
    [],
  );
  const release = ws.hold('p1');
  const open = ws.openRecord('p1'),
    twice = ws.openRecord('p1');
  await tick();
  take(P1).resolve(full('p1'));
  await Promise.all([open, twice]);
  assert.deepEqual([ws.state()!.records.map((r) => !!r.summary), calls.length], [[false, true], 0]);
  // Màn vừa mở gọi tải lại ngay: bỏ qua vì vừa tải xong.
  await ws.refreshRecord('p1');
  assert.equal(calls.length, 0);
  const saved = ws.send(({ request }) => request('/x', 'POST'), undefined, 'p1');
  await tick();
  take('/x').resolve({});
  await tick();
  assert.deepEqual(
    calls.map((c) => c.path),
    [P1],
  );
  take(P1).resolve(full('p1', { code: 'BN-mới' }));
  await saved;
  assert.deepEqual(
    ws.state()!.records.map((r) => r.code),
    ['BN-mới', 'BN001'],
  );
  // Tải lại danh sách: hồ sơ đang mở vẫn đủ nội dung, hồ sơ khác nhận bản gọn mới.
  const again = ws.refresh();
  await tick();
  take(LIST).resolve([brief('p1'), brief('p2'), brief('p3')]);
  take(P1).resolve(full('p1'));
  await again;
  assert.deepEqual(
    ws.state()!.records.map((r) => !!r.summary),
    [false, true, true],
  );
  release();
});

// Mất mạng khi mở: báo lỗi cho màn đang mở, danh sách không đổi, thử lại được. Hồ sơ đã mở vẫn xem được.
await scenario('Mất mạng khi mở hồ sơ', async () => {
  const { ws, take, login } = await opened();
  ws.close();
  await login('u1', 'http://x', [brief('p1')]);
  const failed = assert.rejects(ws.openRecord('p1'), /mất mạng/);
  await tick();
  take(P1).reject(new ServerError('mất mạng'));
  await failed;
  assert.deepEqual([ws.state()!.records[0].summary, ws.state()!.error], [true, null]);
  const open = ws.openRecord('p1');
  await tick();
  take(P1).resolve(full('p1'));
  await open;
  const reload = ws.refresh();
  await tick();
  take(LIST).reject(new ServerError('mất mạng'));
  take(P1).reject(new ServerError('mất mạng'));
  await reload;
  assert.deepEqual([!!ws.state()!.records[0].summary, ws.state()!.error], [false, 'mất mạng']);
  await ws.openRecord('p1');
});

// Lưu xong mà tải lại hồ sơ lỗi: báo lỗi, tải lại được thì hết báo.
await scenario('Lưu xong, tải lại hồ sơ lỗi', async () => {
  const { ws, take } = await opened();
  const saved = ws.send(({ request }) => request('/x', 'POST'), undefined, 'p1');
  await tick();
  take('/x').resolve({});
  await tick();
  take(P1).reject(new ServerError('mất mạng'));
  await saved;
  assert.equal(ws.state()!.error, 'mất mạng');
  const reload = ws.refreshRecord('p1');
  await tick();
  take(P1).resolve(record());
  await reload;
  assert.equal(ws.state()!.error, null);
});

// Mở nhiều hồ sơ: giữ hồ sơ đang mở trên màn, bỏ ảnh gốc của hồ sơ lâu không dùng, lần tải danh sách sau chỉ tải đủ các hồ sơ còn giữ.
await scenario('Mở nhiều hồ sơ', async () => {
  const { ws, calls, take, login } = await opened();
  const ids = Array.from({ length: 11 }, (_, i) => `h${i}`);
  ws.close();
  calls.length = 0;
  await login(
    'u1',
    'http://x',
    ids.map((id) => brief(id)),
  );
  ws.hold('h0');
  for (const id of ids) {
    const open = ws.openRecord(id);
    await tick();
    take(`/patients/${id}/record`).resolve(full(id));
    await open;
    ws.needPhoto(`i-${id}`, false);
    await tick();
    take(`image:i-${id}`).resolve(`data:${id}`);
    await tick();
  }
  assert.deepEqual([['i-h0', 'i-h1', 'i-h10'].map((k) => k in ws.state()!.files)], [[true, false, true]]);
  void ws.refresh();
  await tick();
  assert.deepEqual(
    calls
      .map((c) => c.path)
      .filter((p) => p !== LIST)
      .sort(),
    ['h0', 'h10', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9'].map((id) => `/patients/${id}/record`),
  );
});

// Ảnh thu nhỏ và ảnh gốc tách nhau. Không bao giờ trả ảnh thu nhỏ hay ảnh giữ chỗ khi cần ảnh gốc.
await scenario('Ảnh thu nhỏ không thay ảnh gốc', async () => {
  const { ws, calls, take } = await opened();
  take('image:i1').reject(new ServerError('mất mạng'));
  ws.needPhoto('i1', true);
  ws.needPhoto('i1', true);
  await tick();
  take('thumb:i1').resolve('data:nhỏ');
  await tick();
  assert.deepEqual([ws.state()!.files, ws.state()!.thumbs, calls.length], [{}, { i1: 'data:nhỏ' }, 0]);
  const lost = assert.rejects(ws.originalPhoto('i1'), /không còn trên máy chủ/);
  take('image:i1').resolve(null);
  await lost;
  const got = ws.originalPhoto('i1');
  take('image:i1').resolve('data:gốc');
  assert.deepEqual([await got, ws.state()!.files.i1], ['data:gốc', 'data:gốc']);
});

// Đăng xuất chậm: đăng nhập lại trong lúc chờ thì phiên mới không bị xóa.
await scenario('Đăng xuất chậm: đăng nhập lại trong lúc chờ thì phiên mới không bị xóa', async () => {
  let release = () => {};
  const client = createServerClient((async (url: string) => {
    if (url.endsWith('/auth/logout'))
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    return new Response(JSON.stringify({ accessToken: 'a', refreshToken: 'r', id: 'u1', role: 'doctor' }));
  }) as unknown as typeof fetch);
  await client.login('http://x', 'a', 'b');
  const leaving = client.logout();
  await tick();
  await client.login('http://x', 'a', 'b');
  release();
  await leaving;
  assert.notEqual(client.current(), null);
});
assert.equal(failures.length, 0, `${failures.length} tình huống hỏng`);
console.log('serverWorkspaceRace.test: đạt');
