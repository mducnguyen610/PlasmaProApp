// Chạy: node src/lib/capture/draftImages.test.ts
// Ảnh nháp của bộ ảnh lưu bền, mở lại sau khi đóng ứng dụng hoặc tải lại trang, dọn tệp đúng lúc.
// Nơi lưu giả lập trong bộ nhớ (thay IndexedDB, tệp máy); mỗi ca chạy độc lập, tệp kết thúc với mã lỗi nếu có ca lỗi.
import assert from 'node:assert/strict';
import {
  addShot,
  applyDropCaptureDraft,
  applySaveCaptureDraft,
  chooseRepresentative,
  draftOf,
  draftScope,
  newDraft,
  replaceShot,
} from './captureSet.ts';
import * as DI from './draftImages.ts';
import type { Account, AppData, CaptureSetDraft, CaptureShot } from '../types.ts';

let pass = 0;
const fails: string[] = [];
const t = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    pass++;
    console.log('ok', name);
  } catch (e) {
    fails.push(name);
    console.log('LỖI', name, '|', e instanceof Error ? e.message.split('\n')[0] : String(e));
  }
};
const need = <T>(name: string): T => {
  const f = (DI as Record<string, unknown>)[name];
  if (typeof f !== 'function') throw new Error(`chưa có hàm ${name}`);
  return f as T;
};

/** Nơi lưu giả lập: "đĩa" là Map; có thể đặt hết dung lượng sau n lần ghi. */
class MemoryStore implements DI.DraftImageBackend {
  disk = new Map<string, string>();
  writes = 0;
  failAfter = Infinity;
  async put(key: string, src: string) {
    if (this.writes >= this.failAfter)
      throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
    this.writes++;
    const id = `idb:nhap-${key}`;
    this.disk.set(id, src);
    return id;
  }
  async get(stored: string) {
    return this.disk.has(stored) ? `blob:hien-thi/${stored}` : null;
  }
  async remove(stored: string) {
    this.disk.delete(stored);
  }
}

const doctor: Account = { id: 'u-bs', role: 'doctor', name: 'BS', username: 'bs', locked: false };
const now = '2026-12-16T03:00:00.000Z';
const shot = (k: string): CaptureShot => ({
  key: k,
  uri: `blob:camera-tam/${k}`,
  ext: 'jpg',
  takenAt: now,
  width: 100,
  height: 80,
  capture: { captureId: 'CAP-' + k } as never,
});
const scope = draftScope('u-bs', { luong: 'cu', bn: 'p-1', vet: 'w-1', lk: 'V-1' });
const fresh = () =>
  newDraft({
    id: 'nd-1',
    by: 'u-bs',
    scope,
    params: { luong: 'cu', bn: 'p-1', vet: 'w-1', lk: 'V-1' },
    patientId: 'p-1',
    woundId: 'w-1',
    visitId: 'V-1',
    now,
  });
const data0 = () =>
  ({
    accounts: [doctor],
    patients: [{ id: 'p-1', doctorId: doctor.id }],
    wounds: [{ id: 'w-1', patientId: 'p-1' }],
    visits: [{ id: 'V-1', patientId: 'p-1' }],
    images: [],
    evaluations: [],
    counters: { image: 0, patient: 0 },
  }) as unknown as AppData;

/** Mô phỏng store.saveCaptureDraft: chép ảnh, ghi nháp, rồi mới bỏ tệp cũ. */
async function save(
  b: MemoryStore,
  d: AppData,
  display: CaptureSetDraft,
): Promise<{ d: AppData; display: CaptureSetDraft }> {
  const persist = need<typeof DI.persistDraftShots>('persistDraftShots');
  const stale = need<typeof DI.staleDraftFiles>('staleDraftFiles');
  const prev = draftOf(d, display.scope);
  const r = await persist(b, display);
  const next = applySaveCaptureDraft(d, r.persisted, doctor);
  for (const u of stale(prev, r.persisted)) await b.remove(u);
  return { d: next, display: r.display };
}
/** "Đóng ứng dụng, mở lại": dữ liệu qua JSON như khi ghi xuống bộ nhớ, ảnh hiển thị lấy lại từ nơi lưu. */
async function reopen(b: MemoryStore, d: AppData) {
  const back = JSON.parse(JSON.stringify(d)) as AppData;
  const stored = draftOf(back, scope)!;
  return { d: back, ...(await need<typeof DI.restoreDraft>('restoreDraft')(b, stored, now)) };
}

await t('P1-03a chụp 2 ảnh rồi đóng ứng dụng: nháp chỉ giữ đường dẫn bền, không giữ uri tạm của camera', async () => {
  const b = new MemoryStore();
  let dr = addShot(addShot(fresh(), shot('S1'), now), shot('S2'), now);
  const { d } = await save(b, data0(), dr);
  const persisted = draftOf(d, scope)!;
  assert.ok(
    persisted.shots.every((s) => s.uri.startsWith('idb:nhap-')),
    JSON.stringify(persisted.shots.map((s) => s.uri)),
  );
  assert.ok(!JSON.stringify(d).includes('blob:camera-tam'), 'không lưu blob URL tạm');
  assert.equal(b.disk.size, 2);
  dr = persisted;
});
await t('P1-03b mở lại, tiếp tục từ ảnh thứ 3', async () => {
  const b = new MemoryStore();
  const s1 = await save(b, data0(), addShot(addShot(fresh(), shot('S1'), now), shot('S2'), now));
  const r = await reopen(b, s1.d);
  assert.deepEqual(r.missing, []);
  assert.deepEqual(
    r.draft.shots.map((s) => s.key),
    ['S1', 'S2'],
  );
  assert.ok(r.draft.shots.every((s) => s.uri.startsWith('blob:hien-thi/')));
  const s2 = await save(b, r.d, addShot(r.draft, shot('S3'), now));
  assert.equal(draftOf(s2.d, scope)!.shots.length, 3);
  assert.equal(b.disk.size, 3, 'không chép lại ảnh đã lưu');
});
await t('P1-03c chụp 4 ảnh rồi tải lại trang: đúng thứ tự', async () => {
  const b = new MemoryStore();
  let dr = fresh();
  for (const k of ['S1', 'S2', 'S3', 'S4']) dr = addShot(dr, shot(k), now);
  const r = await reopen(b, (await save(b, data0(), dr)).d);
  assert.deepEqual(
    r.draft.shots.map((s) => s.key),
    ['S1', 'S2', 'S3', 'S4'],
  );
});
await t(
  'P1-03d thay một ảnh rồi thoát: ảnh mới mở lại được; tệp cũ bỏ sau khi lưu thành công, không trước',
  async () => {
    const b = new MemoryStore();
    let s = await save(
      b,
      data0(),
      addShot(addShot(addShot(fresh(), shot('S1'), now), shot('S2'), now), shot('S3'), now),
    );
    // Lưu lỗi (hết dung lượng) khi thay: tệp cũ vẫn còn, nháp cũ còn nguyên.
    b.failAfter = b.writes;
    const replaced = replaceShot(s.display, 'S2', shot('S2b'), now);
    await assert.rejects(() => save(b, s.d, replaced), /dung lượng/);
    assert.ok(b.disk.has('idb:nhap-S2'));
    assert.ok(!b.disk.has('idb:nhap-S2b'));
    assert.deepEqual(
      draftOf(s.d, scope)!.shots.map((x) => x.key),
      ['S1', 'S2', 'S3'],
    );
    b.failAfter = Infinity;
    s = await save(b, s.d, replaced);
    assert.ok(!b.disk.has('idb:nhap-S2'), 'tệp ảnh bị thay đã dọn');
    assert.ok(b.disk.has('idb:nhap-S2b'));
    const r = await reopen(b, s.d);
    assert.deepEqual(
      r.draft.shots.map((x) => x.key),
      ['S1', 'S2b', 'S3'],
    );
  },
);
await t('P1-03e khôi phục bộ ảnh đã chọn ảnh đại diện', async () => {
  const b = new MemoryStore();
  const dr = chooseRepresentative(
    addShot(addShot(addShot(fresh(), shot('S1'), now), shot('S2'), now), shot('S3'), now),
    'S2',
    now,
  );
  const r = await reopen(b, (await save(b, data0(), dr)).d);
  assert.equal(r.draft.representativeKey, 'S2');
});
await t(
  'P1-03f mất một tệp ảnh nháp: bỏ ảnh đó, báo chụp lại, giữ các ảnh còn lại; mất ảnh đại diện thì phải chọn lại',
  async () => {
    const b = new MemoryStore();
    const dr = chooseRepresentative(
      addShot(addShot(addShot(fresh(), shot('S1'), now), shot('S2'), now), shot('S3'), now),
      'S2',
      now,
    );
    const s = await save(b, data0(), dr);
    b.disk.delete('idb:nhap-S2');
    const r = await reopen(b, s.d);
    assert.deepEqual(r.missing, [2]);
    assert.deepEqual(
      r.draft.shots.map((x) => x.key),
      ['S1', 'S3'],
    );
    assert.equal(r.draft.representativeKey, null);
    assert.equal(r.draft.history.at(-1)!.action, 'missing');
    assert.match(need<typeof DI.missingText>('missingText')(r.missing), /ảnh 2/);
  },
);
await t('P1-03g hết dung lượng khi lưu ảnh mới: báo lỗi, không ghi nháp, không để lại tệp dở', async () => {
  const b = new MemoryStore();
  b.failAfter = 1;
  const d = data0();
  await assert.rejects(() => save(b, d, addShot(addShot(fresh(), shot('S1'), now), shot('S2'), now)), /dung lượng/);
  assert.equal(b.disk.size, 0, 'bỏ tệp vừa chép trong lần lỗi');
  assert.equal(draftOf(d, scope), undefined);
});
await t('P1-03h hủy nháp: dọn hết tệp nháp, không đụng ảnh chính thức', async () => {
  const b = new MemoryStore();
  const s = await save(b, data0(), addShot(addShot(fresh(), shot('S1'), now), shot('S2'), now));
  b.disk.set('/doc/wound-images/IMG0001.jpg', 'chinh-thuc');
  const dr = draftOf(s.d, scope)!;
  const after = applyDropCaptureDraft(s.d, dr.id);
  for (const u of need<typeof DI.draftFiles>('draftFiles')(dr)) await b.remove(u);
  assert.equal(draftOf(after, scope), undefined);
  assert.deepEqual([...b.disk.keys()], ['/doc/wound-images/IMG0001.jpg']);
  assert.equal(DI.isDraftFile('/doc/wound-images/IMG0001.jpg'), false);
  assert.equal(DI.isDraftFile('file:///doc/wound-images/nhap-S1.jpg'), true);
});
await t('P1-03i hoàn thành bộ ảnh: sau khi lưu chính thức không còn tệp nháp dư', async () => {
  const b = new MemoryStore();
  let dr = fresh();
  for (const k of ['S1', 'S2', 'S3']) dr = addShot(dr, shot(k), now);
  const s = await save(b, data0(), chooseRepresentative(dr, 'S1', now));
  // Lưu chính thức thành công (ảnh chép sang tệp IMG riêng), rồi mới bỏ nháp.
  const saved = draftOf(s.d, scope)!;
  for (const u of need<typeof DI.draftFiles>('draftFiles')(saved)) await b.remove(u);
  assert.equal(b.disk.size, 0);
});

console.log(`draftImages: đạt ${pass}/${pass + fails.length} ca`);
if (fails.length) {
  console.log('Ca lỗi:', fails.join('; '));
  process.exit(1);
}
