/**
 * Nơi lưu bền ảnh nháp của bộ ảnh (draftImages.ts).
 * - Web: IndexedDB (cơ sở "plasma-anh-nhap"), lưu Blob; không đưa ảnh vào localStorage. Hiển thị bằng object URL tạo khi mở lại.
 * - Android, iOS: tệp wound-images/nhap-<mã>.<đuôi> trong thư mục tài liệu của ứng dụng (không phụ thuộc bộ nhớ đệm của camera).
 * Dữ liệu trình duyệt bị xóa thì ảnh nháp mất: màn chụp báo và yêu cầu chụp lại ảnh đó.
 */
import { Platform } from 'react-native';

import type { DraftImageBackend } from './draftImages';

const DB = 'plasma-anh-nhap';
const STORE = 'anh';
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
      return;
    }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Không mở được IndexedDB.'));
  });
  dbp.catch(() => {
    dbp = null;
  });
  return dbp;
}
async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    t.oncomplete = () => resolve(req.result);
    t.onerror = () => reject(t.error ?? req.error ?? new Error('Lỗi ghi IndexedDB.'));
    t.onabort = () => reject(t.error ?? new Error('Ghi IndexedDB bị hủy.'));
  });
}
const shown = new Map<string, string>();

const web: DraftImageBackend = {
  async put(key, src) {
    const res = await fetch(src);
    if (!res.ok) throw new Error('Không đọc được ảnh vừa chụp.');
    const blob = await res.blob();
    const id = `idb:nhap-${key}`;
    await tx('readwrite', (s) => s.put(blob, id));
    return id;
  },
  async get(stored) {
    if (stored.startsWith('data:')) return stored;
    if (!stored.startsWith('idb:')) return null;
    const cached = shown.get(stored);
    if (cached) return cached;
    const blob = await tx<Blob | undefined>('readonly', (s) => s.get(stored) as IDBRequest<Blob | undefined>);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    shown.set(stored, url);
    return url;
  },
  async remove(stored) {
    if (!stored.startsWith('idb:')) return;
    await tx('readwrite', (s) => s.delete(stored));
    const u = shown.get(stored);
    if (u) {
      URL.revokeObjectURL(u);
      shown.delete(stored);
    }
  },
};

/** iOS đổi đường dẫn thư mục ứng dụng sau khi cập nhật: tìm lại theo tên tệp trong thư mục hiện tại. */
async function here(stored: string) {
  const { File, Paths } = await import('expo-file-system');
  const name = /\/wound-images\/(nhap-[^/]+)$/.exec(stored)?.[1];
  const file = new File(stored);
  return file.exists || !name ? file : new File(Paths.document, 'wound-images', name);
}
const native: DraftImageBackend = {
  async put(key, src, ext) {
    const { Directory, File, Paths } = await import('expo-file-system');
    const dir = new Directory(Paths.document, 'wound-images');
    if (!dir.exists) dir.create();
    const dest = new File(dir, `nhap-${key}.${ext}`);
    if (dest.exists) dest.delete();
    await new File(src).copy(dest);
    if (!dest.exists) throw new Error('Chép ảnh nháp chưa thành công.');
    return dest.uri;
  },
  async get(stored) {
    if (stored.startsWith('data:')) return stored;
    try {
      const file = await here(stored);
      return file.exists ? file.uri : null;
    } catch {
      return null;
    }
  },
  async remove(stored) {
    if (!/\/wound-images\/nhap-[^/]+$/.test(stored)) return;
    const f = await here(stored);
    if (f.exists) f.delete();
  },
};

export const draftImageBackend: DraftImageBackend = Platform.OS === 'web' ? web : native;

// Ảnh chính thức dùng khóa idb:bo-anh- riêng, độc lập với vòng đời ảnh nháp idb:nhap-.
export const webSetImages = {
  async getItem(key: string) {
    const uri = await tx<string | undefined>('readonly', (s) => s.get(key));
    return uri ?? null;
  },
  async setItem(key: string, uri: string) {
    await tx('readwrite', (s) => s.add(uri, key));
  },
  async removeItem(key: string) {
    await tx('readwrite', (s) => s.delete(key));
  },
};
