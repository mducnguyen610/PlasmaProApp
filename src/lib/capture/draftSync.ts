/**
 * Giữ nháp của hồ sơ máy chủ (bộ ảnh đang chụp, phiếu, phác đồ) trên máy chủ, để đăng xuất hoặc đóng ứng dụng không mất.
 * Nội dung nháp nằm ở ServerState.drafts, trạng thái ở ServerState.draftSync. Mỗi nháp gửi lần lượt, chỉ gửi bản mới nhất.
 * "synced" chỉ đặt khi máy chủ trả lời đã có đủ nội dung và mọi tệp ảnh. Chưa synced thì giữ thêm một bản trên máy (draftShelf.ts), synced rồi thì xóa. Chạy được bằng node để kiểm thử.
 */
import { restoreDraft } from './draftImages.ts';
import { ServerError } from '../server/serverApi.ts';
import type { DraftShelf, ShelvedDraft } from './draftShelf';
import type { AppData, CaptureSetDraft, CaptureShot, EvaluationDraftRecord, PlanDraftRecord } from '../types';

export type DraftKind = 'capture' | 'evaluation' | 'plan';
/**
 * sessionOnly: máy chủ chưa có chức năng giữ nháp, nháp chỉ ở bộ nhớ. saving: đang gửi. synced: máy chủ có đủ nội dung và tệp.
 * failed: chưa gửi được, còn trong bộ nhớ. conflict: máy khác đã sửa, bỏ hoặc hoàn tất nháp này, chờ bác sĩ chọn bản giữ lại.
 */
export type DraftSyncState = 'sessionOnly' | 'saving' | 'synced' | 'failed' | 'conflict';
/** onDevice: bản mới nhất đang được giữ trên máy này, tắt ứng dụng không mất. closed: máy chủ báo nháp đã lưu thành hồ sơ hoặc đã bỏ. */
export interface DraftSyncInfo {
  kind: DraftKind;
  id: string;
  state: DraftSyncState;
  savedAt?: string;
  error?: string;
  onDevice?: boolean;
  closed?: boolean;
}
/** atRiskCount: số công việc sẽ mất thay đổi nếu rời phiên lúc này. Không gồm phần đang giữ trên máy (draftsOnDevice). */
export interface DraftSummary {
  atRiskCount: number;
  savingCount: number;
  syncedCount: number;
}

export type LocalDrafts = Pick<AppData, 'evaluationDrafts' | 'planDrafts' | 'captureDrafts'>;
export type DraftSyncMap = Record<string, DraftSyncInfo>;
export interface DraftsState {
  drafts: LocalDrafts;
  draftSync: DraftSyncMap;
}
type DraftRecord = CaptureSetDraft | EvaluationDraftRecord | PlanDraftRecord;
type Row = { kind: DraftKind; id: string; revision: string; savedAt: string; content: DraftRecord; files: string[] };

/** Ảnh của nháp trong lúc mở hồ sơ. Màn chụp xóa tệp tạm khi rời màn nên phải giữ bản riêng. */
export interface DraftFiles {
  keep(name: string, uri: string): Promise<string>;
  /** Tệp vừa tải về (data URL) → đường dẫn hiện được và đọc lại được. */
  put(name: string, dataUrl: string): Promise<string>;
  read(uri: string): Promise<Blob>;
  remove(uris: string[]): void;
  clear(): void | Promise<void>;
}
export const memoryFiles: DraftFiles = {
  keep: async (_name, uri) => uri,
  put: async (_name, url) => url,
  read: async (uri) => (await fetch(uri)).blob(),
  remove: () => {},
  clear: () => {},
};

/** Ảnh chưa tải xong hoặc máy chủ không có tệp. Để trống thì thẻ ảnh sẽ hiện ảnh mẫu của ứng dụng. */
export const NO_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAMzMzAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
const FIELD = { capture: 'captureDrafts', evaluation: 'evaluationDrafts', plan: 'planDrafts' } as const;
const KINDS = Object.keys(FIELD) as DraftKind[];
const keyOf = (kind: DraftKind, id: string) => `${kind}:${id}`;
const listOf = (drafts: LocalDrafts, kind: DraftKind) => (drafts[FIELD[kind]] ?? []) as DraftRecord[];
const shotsOf = (record: DraftRecord) => ('shots' in record ? record.shots : []);

/** Một công việc: một ngữ cảnh chụp, một bộ ảnh đang đánh giá, một vết đang lập phác đồ. */
const scopeOf = (kind: DraftKind, record: DraftRecord) => {
  if (kind === 'capture') return (record as CaptureSetDraft).scope;
  if (kind === 'plan') return `vet:${record.woundId}`;
  const { captureSetId } = record as EvaluationDraftRecord;
  return captureSetId ? `bo:${captureSetId}` : `phieu:${record.id}`;
};

/** Đường dẫn ảnh chỉ có nghĩa trên máy đang chụp nên không gửi. */
function toContent(record: DraftRecord): object {
  if (!('shots' in record)) return record;
  return {
    ...record,
    shots: record.shots.map(({ uri: _uri, storedUri: _stored, ...shot }) => shot),
    history: record.history.map(({ oldUri: _old, ...event }) => event),
  };
}
const fromContent = (content: DraftRecord): DraftRecord =>
  'shots' in content ? { ...content, shots: content.shots.map((s) => ({ ...s, uri: NO_IMAGE })) } : content;

export const draftSyncInfo = (state: DraftsState, kind: DraftKind, id: string): DraftSyncInfo | undefined =>
  state.draftSync[keyOf(kind, id)];
/** Câu báo khi nháp chưa an toàn trên máy chủ vì mất mạng hoặc máy khác sửa. Các trạng thái khác không cần báo. */
export const draftProblem = ({
  state,
  error,
  onDevice,
}: Pick<DraftSyncInfo, 'state' | 'error' | 'onDevice'>): string | null =>
  state === 'failed'
    ? `Chưa gửi được nháp lên máy chủ. ${onDevice ? 'Nháp đang lưu trên điện thoại này.' : 'Đừng đóng ứng dụng.'} Nháp tự gửi lại khi có mạng.`
    : state === 'conflict'
      ? (error ?? 'Máy khác đã sửa nháp này.')
      : null;
type Job = Pick<DraftSyncInfo, 'state' | 'onDevice'>[];
const synced = (job: Job) => job.every((d) => d.state === 'synced');
const safe = (job: Job) => job.every((d) => d.state === 'synced' || d.onDevice);
function jobsOf(state: DraftsState): Job[] {
  const jobs = new Map<string, Job>();
  for (const kind of KINDS) {
    for (const record of listOf(state.drafts, kind)) {
      const job = `${kind}|${scopeOf(kind, record)}`;
      jobs.set(job, [...(jobs.get(job) ?? []), draftSyncInfo(state, kind, record.id) ?? { state: 'sessionOnly' }]);
    }
  }
  return [...jobs.values()];
}
/** Số công việc chưa lên đủ máy chủ nhưng đang giữ trên máy này. */
export const draftsOnDevice = (state: DraftsState) => jobsOf(state).filter((j) => safe(j) && !synced(j)).length;
export function draftSummary(state: DraftsState): DraftSummary {
  const jobs = jobsOf(state);
  const count = (match: (job: Job) => boolean) => jobs.filter(match).length;
  return {
    atRiskCount: count((j) => !safe(j)),
    savingCount: count((j) => j.some((d) => d.state === 'saving')),
    syncedCount: count(synced),
  };
}

/**
 * known: các mã lần lưu của máy này mà máy chủ có thể đang giữ (lần đã xác nhận, và các lần gửi mất phản hồi).
 * shelved: mã lần lưu đang được giữ trên máy này.
 * gone: đã bỏ hoặc đã hoàn tất, kết quả về muộn không tính nữa.
 */
interface Entry {
  kind: DraftKind;
  id: string;
  revision: string;
  acked: boolean;
  known: string[];
  overwrite: boolean;
  gone: boolean;
  touched: number;
  shelved?: string;
  running?: Promise<void>;
  before?: Promise<unknown>;
  timer?: ReturnType<typeof setTimeout>;
}

export interface DraftSyncDeps {
  request: (path: string, method?: string, body?: unknown) => Promise<any>;
  /** Tệp theo đường dẫn API, dạng data URL. null khi máy chủ không có. */
  file?: (path: string) => Promise<string | null>;
  files: DraftFiles;
  /** Nơi giữ nháp chưa gửi xong trên máy, của đúng tài khoản đang đăng nhập. Không có thì nháp chỉ ở bộ nhớ. */
  shelf?: { at: DraftShelf; owner: string };
  newId: () => string;
  /** Trạng thái đang hiện. null khi phiên đã đóng. */
  get: () => DraftsState | null;
  set: (change: Partial<DraftsState>) => void;
  retryMs?: number;
}

export function createDraftSync({ request, file, files, shelf, newId, get, set, retryMs = 20_000 }: DraftSyncDeps) {
  const entries = new Map<string, Entry>();
  /** Đã bỏ trong phiên này: danh sách tải về muộn không được đưa nháp trở lại. */
  const dropped = new Set<string>();
  let supported = true;
  /** Đã đọc nháp giữ trên máy từ lần mở trước. */
  let restored = !shelf;
  let stopped = false;
  let clock = 0;

  const path = (e: Pick<Entry, 'kind' | 'id'>) => `/drafts/${e.kind}/${encodeURIComponent(e.id)}`;
  const recordOf = (e: Pick<Entry, 'kind' | 'id'>) => {
    const now = get();
    return now ? listOf(now.drafts, e.kind).find((r) => r.id === e.id) : undefined;
  };
  const alive = (e: Entry) => !stopped && !e.gone && entries.get(keyOf(e.kind, e.id)) === e && !!recordOf(e);
  const mark = (
    e: Entry,
    state: DraftSyncState,
    extra: { savedAt?: string; error?: string; closed?: boolean } = {},
  ) => {
    const now = get();
    if (!now || stopped) return;
    const key = keyOf(e.kind, e.id);
    const savedAt = extra.savedAt ?? now.draftSync[key]?.savedAt;
    set({
      draftSync: {
        ...now.draftSync,
        [key]: {
          kind: e.kind,
          id: e.id,
          state,
          ...(savedAt ? { savedAt } : {}),
          ...(extra.error ? { error: extra.error } : {}),
          ...(extra.closed ? { closed: true } : {}),
          ...(e.shelved === e.revision ? { onDevice: true } : {}),
        },
      },
    });
  };
  /** Giữ bản mới nhất trên máy. Không ghi được (hết dung lượng) thì nháp vẫn ở bộ nhớ và vẫn gửi, màn hình báo đừng đóng ứng dụng. */
  const keepOnDevice = (e: Entry) => {
    const record = recordOf(e);
    if (!shelf || !record) return;
    const { revision } = e;
    void shelf.at
      .save(
        shelf.owner,
        {
          kind: e.kind,
          id: e.id,
          revision,
          known: e.known,
          content: toContent(record),
          shots: shotsOf(record).map((s) => ({ key: s.key, ext: s.ext, uri: s.uri === NO_IMAGE ? null : s.uri })),
        },
        () => !e.gone && e.revision === revision,
      )
      .then(
        (saved) => {
          const key = keyOf(e.kind, e.id);
          const info = get()?.draftSync[key];
          if (!saved || e.revision !== revision || !info || info.state === 'synced' || !alive(e)) return;
          e.shelved = revision;
          set({ draftSync: { ...get()!.draftSync, [key]: { ...info, onDevice: true } } });
        },
        () => undefined,
      );
  };
  const clearDevice = (kind: DraftKind, id: string) => {
    void shelf?.at.remove(shelf.owner, kind, id).catch(() => undefined);
  };
  const photoOnDevice = async (id: string, key: string) =>
    shelf ? shelf.at.photo(shelf.owner, 'capture', id, key).catch(() => null) : null;
  const putRecord = (kind: DraftKind, record: DraftRecord) => {
    const now = get();
    if (!now) return;
    const list = listOf(now.drafts, kind);
    set({
      drafts: {
        ...now.drafts,
        [FIELD[kind]]: list.some((r) => r.id === record.id)
          ? list.map((r) => (r.id === record.id ? record : r))
          : [...list, record],
      },
    });
  };
  const forget = (kind: DraftKind, id: string) => {
    const e = entries.get(keyOf(kind, id));
    if (e) {
      e.gone = true;
      clearTimeout(e.timer);
      entries.delete(keyOf(kind, id));
    }
    clearDevice(kind, id);
    const now = get();
    if (!now) return;
    const { [keyOf(kind, id)]: _gone, ...draftSync } = now.draftSync;
    const list = listOf(now.drafts, kind);
    files.remove(
      list
        .filter((r) => r.id === id)
        .flatMap(shotsOf)
        .map((s) => s.uri),
    );
    set({ draftSync, drafts: { ...now.drafts, [FIELD[kind]]: list.filter((r) => r.id !== id) } });
  };
  const isConflict = (error: unknown) =>
    error instanceof ServerError && (error.code === 'draft_conflict' || error.code === 'draft_closed');
  const message = (error: unknown) => (error instanceof Error ? error.message : 'Lỗi không xác định.');

  function fail(e: Entry, error: unknown) {
    if (isConflict(error))
      return mark(e, 'conflict', { error: message(error), closed: (error as ServerError).code === 'draft_closed' });
    mark(e, 'failed', { error: message(error) });
    // Mất mạng hoặc máy chủ bận: tự gửi lại. Lỗi khác chờ bác sĩ hoặc lần sửa sau.
    if (error instanceof ServerError && (!error.status || error.status >= 500 || error.status === 429)) {
      clearTimeout(e.timer);
      e.timer = setTimeout(() => {
        if (alive(e) && !e.running) void start(e);
      }, retryMs);
      (e.timer as { unref?: () => void }).unref?.();
    }
  }

  async function uploadShot(e: Entry, key: string): Promise<string[]> {
    const shots = shotsOf(recordOf(e)!);
    const i = shots.findIndex((s) => s.key === key);
    const shot = shots[i] as CaptureShot | undefined;
    if (!shot) return [];
    const uri = shot.uri === NO_IMAGE ? await photoOnDevice(e.id, key) : shot.uri;
    if (!uri) throw new Error(`Ảnh ${i + 1} của nháp chưa có trên máy chủ. Mở lại nháp để chụp lại ảnh này.`);
    let blob: Blob;
    try {
      blob = await files.read(uri);
    } catch {
      throw new Error(`Không đọc được ảnh ${i + 1} của nháp trên điện thoại này. Chụp lại ảnh.`);
    }
    const form = new FormData();
    form.append('file', blob, `${key}.${shot.ext}`);
    const { missing = [] } = await request(`${path(e)}/files/${encodeURIComponent(key)}`, 'POST', form);
    if (missing.includes(key)) throw new Error(`Máy chủ chưa nhận được ảnh ${i + 1} của nháp.`);
    return missing;
  }

  async function run(e: Entry) {
    await e.before;
    while (alive(e)) {
      const { revision, overwrite } = e;
      const record = recordOf(e)!;
      const edited = () => e.revision !== revision;
      try {
        // Giữ lần đã xác nhận ở đầu; máy chủ nhận tối đa 50 mã.
        if (!e.known.includes(revision)) e.known = [...e.known.slice(0, 1), ...e.known.slice(1).slice(-40), revision];
        const saved = await request(path(e), 'PUT', {
          revision,
          base: e.known,
          scope: scopeOf(e.kind, record),
          content: toContent(record),
          ...(record.patientId ? { patientId: record.patientId } : {}),
          ...(record.woundId ? { woundId: record.woundId } : {}),
          ...(overwrite ? { overwrite } : {}),
        });
        e.acked = true;
        e.known = [revision, ...e.known.slice(e.known.indexOf(revision) + 1)];
        e.overwrite = false;
        e.touched = ++clock;
        let missing: string[] = saved?.missing ?? [];
        while (missing.length && alive(e) && !edited()) missing = await uploadShot(e, missing[0]);
        if (!alive(e)) return;
        if (edited()) continue;
        e.shelved = undefined;
        mark(e, 'synced', { savedAt: saved?.savedAt });
        return clearDevice(e.kind, e.id);
      } catch (error) {
        if (!alive(e)) return;
        if (!isConflict(error) && edited()) continue;
        return fail(e, error);
      }
    }
  }
  function start(e: Entry): Promise<void> {
    clearTimeout(e.timer);
    if (!supported) {
      mark(e, 'sessionOnly');
      return Promise.resolve();
    }
    mark(e, 'saving');
    e.running ??= run(e).finally(() => {
      e.running = undefined;
    });
    return e.running;
  }

  /** Nháp vừa đổi trong bộ nhớ. Đang chờ chọn bản giữ lại thì không gửi. */
  function changed(kind: DraftKind, id: string, before?: Promise<unknown>) {
    const key = keyOf(kind, id);
    let e = entries.get(key);
    if (!e) {
      dropped.delete(key);
      e = { kind, id, revision: '', acked: false, known: [], overwrite: false, gone: false, touched: 0 };
      entries.set(key, e);
    }
    e.revision = newId();
    e.touched = ++clock;
    if (before) e.before = before;
    keepOnDevice(e);
    if (get()?.draftSync[key]?.state !== 'conflict') void start(e);
  }

  /** Đóng ở máy chủ, không xét ai sửa sau cùng. Đợi lần gửi đầu còn dở, nếu không nó tạo lại nháp sau khi đã đóng. */
  async function closeAnyway(e: Entry) {
    await e.running?.catch(() => undefined);
    if (supported && e.known.length) await request(`${path(e)}/close`, 'POST', {}).catch(() => undefined);
  }

  function adopt(row: Row) {
    const key = keyOf(row.kind, row.id);
    entries.set(key, {
      kind: row.kind,
      id: row.id,
      revision: row.revision,
      acked: true,
      known: [row.revision],
      overwrite: false,
      gone: false,
      touched: ++clock,
    });
    const record = fromContent(row.content);
    putRecord(row.kind, record);
    const absent = shotsOf(record).flatMap((s, i) => (row.files.includes(s.key) ? [] : [i + 1]));
    const e = entries.get(key)!;
    if (absent.length)
      mark(e, 'failed', {
        savedAt: row.savedAt,
        error: `Máy chủ chưa có ảnh ${absent.join(', ')} của nháp. Hãy chụp lại ảnh này nếu điện thoại đã chụp không gửi được nữa.`,
      });
    else mark(e, 'synced', { savedAt: row.savedAt });
  }

  /** Nháp chưa gửi xong từ lần mở trước: đưa lại vào bộ nhớ rồi gửi tiếp. Ảnh lấy từ máy khi cần. */
  function takeBack({ kind, id, revision, known, content }: ShelvedDraft) {
    const key = keyOf(kind, id);
    if (entries.has(key)) return;
    entries.set(key, {
      kind,
      id,
      revision,
      shelved: revision,
      acked: false,
      known: [...new Set([...known, revision])],
      overwrite: false,
      gone: false,
      touched: 0,
    });
    putRecord(kind, fromContent(content as DraftRecord));
    mark(entries.get(key)!, 'failed');
  }

  async function pull(): Promise<Row[]> {
    try {
      const rows = await request('/drafts');
      supported = true;
      return rows ?? [];
    } catch (error) {
      // Máy chủ bản cũ chưa có đường dẫn này: nháp chỉ ở bộ nhớ như trước.
      if (!(error instanceof ServerError) || error.status !== 404) throw error;
      supported = false;
      return [];
    }
  }

  return {
    /** Tải danh sách nháp. Trả hàm ghép vào trạng thái, để bên gọi ghép cùng lúc với hồ sơ. */
    async load(): Promise<() => void> {
      const from = clock;
      const kept = restored ? [] : await shelf!.at.list(shelf!.owner).catch(() => null);
      const rows = await pull();
      return () => {
        const now = get();
        if (!now || stopped) return;
        kept?.forEach(takeBack);
        if (kept) restored = true;
        const mine = [...entries];
        const seen = new Set(rows.map((r) => keyOf(r.kind, r.id)));
        for (const row of rows) {
          const e = entries.get(keyOf(row.kind, row.id));
          if (!e) {
            const twin = listOf(get()!.drafts, row.kind).some(
              (r) => scopeOf(row.kind, r) === scopeOf(row.kind, row.content),
            );
            if (!twin && !dropped.has(keyOf(row.kind, row.id))) adopt(row);
          } else if (e.touched <= from && !e.running && !e.known.includes(row.revision)) {
            // Màn đang mở có thể còn giữ bản cũ: không thay ngầm, để bác sĩ chọn.
            mark(e, 'conflict', { error: 'Nháp đã được sửa trên điện thoại khác. Chọn bản muốn giữ.' });
          }
        }
        for (const [key, e] of mine) {
          const state = get()!.draftSync[key]?.state;
          if (supported && state === 'synced' && !seen.has(key) && e.touched <= from) forget(e.kind, e.id);
          else if ((state === 'failed' || state === 'sessionOnly') && !e.running) void start(e);
        }
      };
    },

    /** Đổi nháp trong bộ nhớ rồi gửi phần đổi. Nháp không còn trong danh sách là đã được thay hoặc đã hoàn tất. */
    apply(change: LocalDrafts) {
      const now = get();
      if (!now) return;
      const next = { ...now.drafts, ...change };
      const removed = KINDS.flatMap((kind) =>
        listOf(now.drafts, kind)
          .filter((r) => !listOf(next, kind).some((x) => x.id === r.id))
          .map((r) => ({ kind, id: r.id })),
      );
      const updated = KINDS.flatMap((kind) =>
        listOf(next, kind)
          .filter((r) => !listOf(now.drafts, kind).includes(r))
          .map((r) => ({ kind, id: r.id })),
      );
      const stale = KINDS.flatMap((kind) => listOf(now.drafts, kind))
        .flatMap(shotsOf)
        .map((s) => s.uri);
      const closing = removed.map(({ kind, id }) => {
        const e = entries.get(keyOf(kind, id));
        dropped.add(keyOf(kind, id));
        forget(kind, id);
        return e ? closeAnyway(e) : undefined;
      });
      const inUse = new Set(
        KINDS.flatMap((kind) => listOf(next, kind))
          .flatMap(shotsOf)
          .map((s) => s.uri),
      );
      set({ drafts: next });
      files.remove(stale.filter((uri) => !inUse.has(uri)));
      for (const { kind, id } of updated) changed(kind, id, closing.length ? Promise.all(closing) : undefined);
    },

    /** Bác sĩ bỏ nháp. Máy chủ chưa đóng được thì ném lỗi và giữ nháp, để nháp không hiện lại sau khi đã báo bỏ. */
    async drop(kind: DraftKind, id: string) {
      const e = entries.get(keyOf(kind, id));
      if (e && supported) {
        if (!e.acked) {
          e.gone = true;
          await e.running?.catch(() => undefined);
        }
        if (e.known.length) {
          e.gone = true;
          try {
            await request(`${path(e)}/close`, 'POST', { base: e.known });
          } catch (error) {
            e.gone = false;
            fail(e, error);
            throw error;
          }
        }
      }
      dropped.add(keyOf(kind, id));
      forget(kind, id);
    },

    async retry(kind: DraftKind, id: string) {
      const e = entries.get(keyOf(kind, id));
      if (!e) return;
      if (!supported) await pull();
      await start(e);
      const info = get()?.draftSync[keyOf(kind, id)];
      if (info && info.state !== 'synced') throw new Error(info.error ?? 'Máy chủ chưa giữ được nháp này.');
    },

    async resolve(kind: DraftKind, id: string, keep: 'mine' | 'server') {
      const e = entries.get(keyOf(kind, id));
      if (!e) return;
      if (keep === 'mine') {
        e.overwrite = true;
        e.revision = newId();
        keepOnDevice(e);
        return this.retry(kind, id);
      }
      const mine = recordOf(e);
      const rows = await pull();
      if (!alive(e) || !mine) return;
      const row =
        rows.find((r) => r.kind === kind && r.id === id) ??
        rows.find((r) => r.kind === kind && scopeOf(kind, r.content) === scopeOf(kind, mine));
      forget(kind, id);
      if (row) adopt(row);
    },

    /** Chép ảnh vừa chụp sang nơi giữ của phiên, để rời màn chụp vẫn gửi và xem lại được. */
    async keepShots(draft: CaptureSetDraft): Promise<CaptureSetDraft> {
      const held = new Set(
        listOf(get()?.drafts ?? {}, 'capture')
          .flatMap(shotsOf)
          .map((s) => s.uri),
      );
      const shots = await Promise.all(
        draft.shots.map(async (s) =>
          s.uri === NO_IMAGE || held.has(s.uri)
            ? s
            : { ...s, uri: await files.keep(`${draft.id}-${s.key}.${s.ext}`, s.uri) },
        ),
      );
      return { ...draft, shots };
    },

    /** Mở lại bộ ảnh: tải ảnh chưa có. Mất mạng thì ném lỗi, không coi là mất ảnh. missing: thứ tự ảnh máy chủ không có. */
    async restore(id: string, now: string) {
      const e = { kind: 'capture', id } as const;
      const stored = recordOf(e) as CaptureSetDraft | undefined;
      if (!stored) throw new Error('Không còn bản nháp này.');
      const got = new Map(
        await Promise.all(
          stored.shots.map(async (s) => {
            if (s.uri !== NO_IMAGE) return [s.key, s.uri] as const;
            const name = `${id}-${s.key}.${s.ext}`;
            const own = await photoOnDevice(id, s.key);
            if (own) return [s.key, await files.keep(name, own)] as const;
            const url = file ? await file(`${path(e)}/files/${encodeURIComponent(s.key)}`) : null;
            return [s.key, url && (await files.put(name, url))] as const;
          }),
        ),
      );
      const latest = recordOf(e) as CaptureSetDraft | undefined;
      if (!latest || stopped) throw new Error('Không còn bản nháp này.');
      const filled = {
        ...latest,
        shots: latest.shots.map((s) => ({ ...s, uri: s.uri === NO_IMAGE ? (got.get(s.key) ?? NO_IMAGE) : s.uri })),
      };
      putRecord('capture', filled);
      const { draft, missing } = await restoreDraft(
        {
          get: async (key) => filled.shots.find((s) => s.key === key && s.uri !== NO_IMAGE)?.uri ?? null,
          put: async () => '',
          remove: async () => {},
        },
        { ...filled, shots: filled.shots.map((s) => ({ ...s, storedUri: s.key })) },
        now,
      );
      return { draft: { ...draft, shots: draft.shots.map(({ storedUri: _key, ...s }) => s) }, missing };
    },

    /** Gửi kèm lần lưu hồ sơ để máy chủ đóng nháp trong cùng giao dịch. Máy chủ bản cũ không nhận trường này. */
    ref: (kind: DraftKind, id: string | undefined) => (supported && id ? { draft: { kind, id } } : {}),
    stop() {
      stopped = true;
      for (const e of entries.values()) clearTimeout(e.timer);
      if (shelf) void shelf.at.after(() => files.clear());
      else void files.clear();
    },
  };
}
