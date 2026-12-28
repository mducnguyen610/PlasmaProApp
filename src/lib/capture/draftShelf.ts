/**
 * Bản nháp hồ sơ máy chủ chưa gửi xong, giữ trên điện thoại để tắt ứng dụng hoặc đăng xuất không mất (mđ chọn 27/12/2026).
 * - Chỉ giữ tới khi máy chủ có đủ nội dung và ảnh, hoặc nháp đã được lưu thành hồ sơ hay đã bỏ (draftSync.ts gọi remove).
 * - Tách theo máy chủ và tài khoản: chỉ tài khoản đã nhập nháp mới đọc lại được.
 * - Ghi ảnh trước, ghi nội dung sau. Mọi thao tác đi lần lượt. Nơi lưu thật do store.tsx truyền vào; chạy được bằng node để kiểm thử.
 */
import type { DraftImageBackend } from './draftImages';
import type { DraftKind } from './draftSync';
import type { KeyValueStore } from '../persistence';

export const SHELF_KEY = 'plasmapro.nhap-chua-gui.v1';

/** content: như bản gửi máy chủ, không có đường dẫn ảnh. photos: mã ảnh → nơi lưu. known: các mã lần lưu máy chủ có thể đang giữ. */
export interface ShelvedDraft {
  kind: DraftKind;
  id: string;
  revision: string;
  known: string[];
  content: object;
  photos: Record<string, string>;
}
type Shelf = Record<string, Record<string, ShelvedDraft>>;
export interface ShelfPhoto {
  key: string;
  ext: string;
  /** null: chưa có trên máy này. */ uri: string | null;
}
export type DraftShelf = ReturnType<typeof createDraftShelf>;

const keyOf = (kind: DraftKind, id: string) => `${kind}:${id}`;

export function createDraftShelf(kv: KeyValueStore, photos: DraftImageBackend) {
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const job = tail.then(work);
    tail = job.catch(() => undefined);
    return job;
  };
  const read = async (): Promise<Shelf> => {
    const raw = await kv.getItem(SHELF_KEY);
    return raw ? JSON.parse(raw) : {};
  };
  const write = async (shelf: Shelf) => {
    const left = Object.fromEntries(Object.entries(shelf).filter(([, mine]) => Object.keys(mine).length));
    await (Object.keys(left).length ? kv.setItem(SHELF_KEY, JSON.stringify(left)) : kv.removeItem(SHELF_KEY));
  };
  const discard = async (stored: string[]) => {
    for (const s of stored) await photos.remove(s).catch(() => undefined);
  };

  return {
    list: (owner: string) => serial(async () => Object.values((await read())[owner] ?? {})),

    /** Ghi bản mới nhất. current trả false khi nháp đã đổi tiếp hoặc đã xong trong lúc chờ: bỏ qua. Trả true khi đã ghi. Lỗi thì ném, bản cũ còn nguyên. */
    save: (
      owner: string,
      { shots, ...draft }: Omit<ShelvedDraft, 'photos'> & { shots: ShelfPhoto[] },
      current: () => boolean,
    ) =>
      serial(async () => {
        if (!current()) return false;
        const shelf = await read();
        const key = keyOf(draft.kind, draft.id);
        const before = shelf[owner]?.[key]?.photos ?? {};
        const kept: Record<string, string> = {};
        const added: string[] = [];
        try {
          for (const s of shots) {
            if (before[s.key]) kept[s.key] = before[s.key];
            else if (s.uri) added.push((kept[s.key] = await photos.put(`may-chu-${draft.id}-${s.key}`, s.uri, s.ext)));
          }
          await write({ ...shelf, [owner]: { ...shelf[owner], [key]: { ...draft, photos: kept } } });
        } catch (e) {
          await discard(added);
          throw e;
        }
        await discard(
          Object.keys(before)
            .filter((k) => !kept[k])
            .map((k) => before[k]),
        );
        return true;
      }),

    remove: (owner: string, kind: DraftKind, id: string) =>
      serial(async () => {
        const shelf = await read();
        const { [keyOf(kind, id)]: gone, ...rest } = shelf[owner] ?? {};
        if (!gone) return;
        await discard(Object.values(gone.photos));
        await write({ ...shelf, [owner]: rest });
      }),

    /** Đường dẫn đọc được của một ảnh đang giữ. */
    photo: (owner: string, kind: DraftKind, id: string, key: string) =>
      serial(async () => {
        const stored = (await read())[owner]?.[keyOf(kind, id)]?.photos[key];
        return stored ? photos.get(stored) : null;
      }),

    /** Chạy sau mọi lần ghi đang chờ, để ảnh nguồn không bị dọn trước khi chép xong. */
    after: (work: () => unknown) =>
      serial(async () => {
        await work();
      }),
  };
}
