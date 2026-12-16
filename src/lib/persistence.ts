/**
 * Stage 9C (gói B, D): tầng hạ tầng lưu trữ. Chỉ tệp này và store.tsx biết khóa lưu và kho khóa-giá trị cụ thể (AsyncStorage).
 *
 * - Mọi lần ghi dữ liệu đi qua một hàng duy nhất, theo đúng thứ tự gọi. Ghi nền (hiệu ứng React) và ghi của commit
 *   không còn chạy chồng nhau, nên bản ghi cũ không thể ghi đè bản mới hơn.
 * - Đọc lúc khởi động: dữ liệu không đọc được (JSON hỏng) thì giữ nguyên bản gốc ở một khóa sao lưu trước khi ứng dụng
 *   dùng dữ liệu mẫu, để lần ghi sau không xóa mất dữ liệu cũ. Không đổi cấu trúc dữ liệu.
 */
export const STORAGE_KEY = 'plasmapro.demo.v2';
export const SESSION_KEY = 'plasmapro.session.v1';
export const UNREADABLE_PREFIX = 'plasmapro.demo.v2.khong-doc-duoc.';
/** Giai đoạn B: bản sao dữ liệu đã lưu ngay trước lần chuyển đổi cấu trúc đầu tiên (giữ nguyên, không tự xóa). */
export const MIGRATION_BACKUP_PREFIX = 'plasmapro.demo.v2.truoc-chuyen-doi.';
/**
 * Ảnh chờ gắn hồ sơ của luồng "Chụp cho bệnh nhân mới". Khóa riêng, ngoài dữ liệu chính (STORAGE_KEY): cấu trúc dữ liệu chính không đổi,
 * và ảnh chờ không bao giờ xuất hiện như một bản ghi lâm sàng. Chỉ giữ một bản chờ.
 */
export const PENDING_CAPTURE_KEY = 'plasmapro.anh-cho-ho-so.v1';

/** Phần nhỏ nhất của AsyncStorage mà ứng dụng dùng; kiểm thử thay bằng kho giả. */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export type LoadResult<T> =
  | { kind: 'empty'; session: string | null }
  | { kind: 'loaded'; data: T; session: string | null }
  /** Có dữ liệu nhưng không đọc được; bản gốc đã chép sang `backupKey` (null nếu chép cũng lỗi). */
  | { kind: 'unreadable'; backupKey: string | null; session: string | null }
  /** Kho không đọc được (lỗi đọc). */
  | { kind: 'failed'; error: unknown };

export function createPersistence<T>(kv: KeyValueStore, now: () => number = Date.now) {
  let tail: Promise<unknown> = Promise.resolve();
  /** Xếp một thao tác ghi sau mọi thao tác trước; lỗi của thao tác trước không chặn thao tác sau. */
  const enqueue = <R>(op: () => Promise<R>): Promise<R> => {
    const run = tail.then(op, op);
    tail = run.catch(() => undefined);
    return run;
  };

  return {
    async load(): Promise<LoadResult<T>> {
      let raw: string | null;
      let session: string | null;
      try {
        [raw, session] = await Promise.all([kv.getItem(STORAGE_KEY), kv.getItem(SESSION_KEY)]);
      } catch (error) {
        return { kind: 'failed', error };
      }
      if (!raw) return { kind: 'empty', session };
      try {
        return { kind: 'loaded', data: JSON.parse(raw) as T, session };
      } catch {
        const backupKey = UNREADABLE_PREFIX + now();
        try {
          await enqueue(() => kv.setItem(backupKey, raw!));
          return { kind: 'unreadable', backupKey, session };
        } catch {
          return { kind: 'unreadable', backupKey: null, session };
        }
      }
    },
    /** Giai đoạn B: chép bản dữ liệu cũ sang khóa sao lưu trước khi ghi bản đã chuyển đổi. Trả khóa đã ghi; lỗi thì ném. */
    async backupBeforeMigration(data: T): Promise<string> {
      const key = MIGRATION_BACKUP_PREFIX + now();
      const text = JSON.stringify(data);
      await enqueue(() => kv.setItem(key, text));
      return key;
    },
    /** Ghi bền toàn bộ dữ liệu; lỗi thì ném (nơi gọi quyết định báo lỗi). */
    saveData(data: T): Promise<void> {
      const text = JSON.stringify(data);
      return enqueue(() => kv.setItem(STORAGE_KEY, text));
    },
    saveSession(id: string): Promise<void> {
      return enqueue(() => kv.setItem(SESSION_KEY, id));
    },
    clearSession(): Promise<void> {
      return enqueue(() => kv.removeItem(SESSION_KEY));
    },
    /** Đọc ảnh chờ (JSON thô; nơi gọi kiểm cấu trúc). Lỗi đọc hoặc JSON hỏng trả null, không chặn mở ứng dụng. */
    async loadPending(): Promise<unknown> {
      try {
        const raw = await kv.getItem(PENDING_CAPTURE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    },
    /** Ghi ảnh chờ; lỗi thì ném (nơi gọi báo "chỉ giữ trong phiên này"). */
    savePending(value: unknown): Promise<void> {
      const text = JSON.stringify(value);
      return enqueue(() => kv.setItem(PENDING_CAPTURE_KEY, text));
    },
    clearPending(): Promise<void> {
      return enqueue(() => kv.removeItem(PENDING_CAPTURE_KEY));
    },
  };
}

export type Persistence<T> = ReturnType<typeof createPersistence<T>>;

/**
 * Web: tách nội dung ảnh chính thức khỏi JSON hồ sơ để bộ 3–5 ảnh không làm đầy localStorage.
 * Chạy bên trong hàng ghi của createPersistence. Lưu ảnh trước, đổi tham chiếu sau khi ghi thành công.
 * Ảnh cũ dạng data URL vẫn đọc được. Không thay đổi dữ liệu hiển thị hoặc dữ liệu xuất.
 */
export function withSetImages(kv: KeyValueStore, files: KeyValueStore, uuid: () => string): KeyValueStore {
  type Photo = { id: string; captureSetId?: string; uri?: string };
  type Entry = { ref: string; uri: string };
  let saved = new Map<string, Entry>();
  const prefix = 'idb:bo-anh-';
  const clean = async (refs: string[]) => {
    for (const ref of refs) await files.removeItem(ref).catch(() => undefined);
  };
  return {
    async getItem(key) {
      const raw = await kv.getItem(key);
      if (key !== STORAGE_KEY || !raw?.includes(prefix)) return raw;
      let data: { images?: Photo[] };
      try { data = JSON.parse(raw); } catch { return raw; } // Để createPersistence sao lưu JSON hỏng.
      const loaded = new Map<string, Entry>();
      for (const im of data.images ?? []) {
        const ref = im.uri;
        if (!ref?.startsWith(prefix)) continue;
        const uri = await files.getItem(ref);
        if (!uri) throw new Error('Không đọc được ảnh đã lưu của bộ ảnh.');
        loaded.set(im.id, { ref, uri });
        im.uri = uri;
      }
      saved = loaded;
      return JSON.stringify(data);
    },
    async setItem(key, value) {
      if (key !== STORAGE_KEY || (!saved.size && !value.includes('data:image/'))) return kv.setItem(key, value);
      const data: { images?: Photo[] } = JSON.parse(value);
      const next = new Map<string, Entry>();
      const added: string[] = [];
      try {
        for (const im of data.images ?? []) {
          const uri = im.uri;
          if (!im.captureSetId || !uri?.startsWith('data:image/')) continue;
          let entry = saved.get(im.id);
          if (entry?.uri !== uri) {
            const ref = prefix + uuid();
            await files.setItem(ref, uri);
            added.push(ref);
            entry = { ref, uri };
          }
          next.set(im.id, entry);
          im.uri = entry.ref;
        }
        await kv.setItem(key, JSON.stringify(data));
      } catch (err) {
        await clean(added);
        throw err;
      }
      const stale = [...saved].filter(([id, e]) => next.get(id)?.ref !== e.ref).map(([, e]) => e.ref);
      saved = next;
      await clean(stale);
    },
    removeItem: key => kv.removeItem(key),
  };
}
