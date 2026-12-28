/**
 * Lưu bền ảnh của bộ ảnh nháp. Hàm thuần theo một nơi lưu (backend) truyền vào, chạy được bằng node
 * (src/lib/capture/draftImages.test.ts); nơi lưu thật ở draftImageBackend.ts (web: IndexedDB; Android, iOS: tệp trong bộ nhớ ứng dụng).
 *
 * - Ảnh nháp được chép vào nơi lưu bền trước khi ghi nháp; dữ liệu nháp chỉ giữ đường dẫn bền (storedUri), không giữ uri tạm của camera
 *   hay blob URL, không giữ ảnh dung lượng lớn trong bộ nhớ khóa-giá trị.
 * - Chép lỗi (hết dung lượng, lỗi ghi): bỏ các tệp vừa chép trong lần đó, báo lỗi; không báo đã lưu.
 * - Tệp nháp cũ (ảnh bị thay, bị xóa) chỉ bỏ SAU khi nháp mới đã ghi thành công. Bỏ nháp (có xác nhận) hoặc lưu bộ ảnh xong thì bỏ hết tệp nháp.
 *   Chỉ đụng tệp nháp (idb:nhap-, wound-images/nhap-), không bao giờ đụng ảnh chính thức.
 * - Mở lại: kiểm tra từng tệp; tệp mất thì bỏ ảnh đó khỏi bộ (ghi lịch sử), báo bác sĩ chụp lại; giữ thứ tự, ảnh đại diện nếu còn.
 */
import type { CaptureSetDraft, CaptureShot } from '../types.ts';

export interface DraftImageBackend {
  /** Chép ảnh (uri tạm, blob URL, data URL hoặc tệp) vào nơi lưu bền; trả về đường dẫn bền. */
  put(key: string, src: string, ext: string): Promise<string>;
  /** Đường dẫn hiển thị được của ảnh đã lưu, hoặc null khi tệp không còn. */
  get(stored: string): Promise<string | null>;
  remove(stored: string): Promise<void>;
}
export class DraftImageError extends Error {}

/** Đường dẫn là ảnh nháp do ứng dụng quản lý (được phép xóa). */
export const isDraftFile = (u: string | undefined | null): u is string =>
  !!u && (u.startsWith('idb:nhap-') || /\/wound-images\/nhap-[^/]+$/.test(u));
/** Đường dẫn dùng khi ghi nháp: đường dẫn bền nếu có. */
const storedOf = (sh: CaptureShot) => sh.storedUri ?? sh.uri;

const quota = (e: unknown) =>
  /quota|space|ENOSPC|dung lượng/i.test(e instanceof Error ? `${e.name} ${e.message}` : String(e));

/**
 * Chép ảnh mới của nháp vào nơi lưu bền. Trả về bản để ghi (uri là đường dẫn bền) và bản để hiển thị (uri hiển thị, kèm storedUri).
 * Lỗi: bỏ tệp vừa chép trong lần này rồi ném DraftImageError.
 */
export async function persistDraftShots(
  b: DraftImageBackend,
  dr: CaptureSetDraft,
): Promise<{ persisted: CaptureSetDraft; display: CaptureSetDraft }> {
  const added: string[] = [];
  const shots: CaptureShot[] = [];
  try {
    for (const sh of dr.shots) {
      if (sh.storedUri || isDraftFile(sh.uri)) {
        shots.push({ ...sh, storedUri: storedOf(sh) });
        continue;
      }
      const stored = await b.put(sh.key, sh.uri, sh.ext);
      added.push(stored);
      shots.push({ ...sh, storedUri: stored });
    }
  } catch (e) {
    for (const u of added) await b.remove(u).catch(() => undefined);
    throw new DraftImageError(
      quota(e)
        ? 'Điện thoại không đủ dung lượng để lưu ảnh nháp. Hãy xóa bớt dữ liệu rồi thử lại. Ảnh vẫn còn trên màn hình này.'
        : 'Chưa lưu được ảnh nháp. Ảnh vẫn còn trên màn hình này. Hãy thử lại.',
    );
  }
  return {
    persisted: { ...dr, shots: shots.map((sh) => ({ ...sh, uri: sh.storedUri! })) },
    display: { ...dr, shots },
  };
}

/** Tệp nháp còn trong bản trước nhưng không còn trong bản mới (ảnh bị thay, bị xóa), trừ đường dẫn cần giữ (ảnh chính thức). */
export function staleDraftFiles(
  prev: CaptureSetDraft | undefined | null,
  next: CaptureSetDraft | undefined | null,
  keep: ReadonlySet<string> = new Set(),
): string[] {
  const now = new Set((next?.shots ?? []).map(storedOf));
  return [...new Set((prev?.shots ?? []).map(storedOf))].filter((u) => isDraftFile(u) && !now.has(u) && !keep.has(u));
}

/** Mọi tệp nháp của một nháp (để dọn khi bỏ nháp hoặc đã lưu bộ ảnh). */
export const draftFiles = (dr: CaptureSetDraft | undefined | null, keep: ReadonlySet<string> = new Set()) =>
  staleDraftFiles(dr, null, keep);

/**
 * Mở lại nháp: đổi đường dẫn bền thành đường dẫn hiển thị. Tệp không còn: bỏ ảnh khỏi bộ (ghi 'missing'), trả về thứ tự (1..5) các ảnh mất.
 */
export async function restoreDraft(
  b: DraftImageBackend,
  dr: CaptureSetDraft,
  now: string,
): Promise<{ draft: CaptureSetDraft; missing: number[] }> {
  const shots: CaptureShot[] = [];
  const missing: number[] = [];
  const history = [...dr.history];
  for (const [i, sh] of dr.shots.entries()) {
    const stored = storedOf(sh);
    const shown = await b.get(stored).catch(() => null);
    if (shown) shots.push({ ...sh, uri: shown, storedUri: stored });
    else {
      missing.push(i + 1);
      history.push({ at: now, action: 'missing', key: sh.key, oldUri: stored });
    }
  }
  if (!missing.length) return { draft: { ...dr, shots }, missing };
  const rep = dr.representativeKey && shots.some((s) => s.key === dr.representativeKey) ? dr.representativeKey : null;
  return { draft: { ...dr, shots, representativeKey: rep, history, updatedAt: now }, missing };
}
export const missingText = (missing: number[]) =>
  missing.length
    ? `Không tìm thấy ${missing.length > 1 ? 'các ' : ''}ảnh ${missing.join(', ')} của bộ nháp trên điện thoại. Hãy chụp lại ${missing.length > 1 ? 'các ảnh này' : 'ảnh này'}.`
    : '';
