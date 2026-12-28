/**
 * Hàng đợi thay đổi chờ gửi lên máy chủ (POST /sync/push). Ghi xuống máy trước khi gửi, nên mất mạng hoặc đóng ứng dụng
 * không làm mất. Gửi lại giữ nguyên changeId để máy chủ không tạo bản ghi thứ hai. Chạy được bằng node để kiểm thử.
 *
 * Bản ghi bị từ chối chuyển sang ngăn riêng (`<key>.rejected`) và chỉ bị xóa khi máy chủ báo đã giữ bản gốc (held).
 * Ngăn này gửi lại sau các bản ghi mới, nên không chặn chúng.
 */
export type ChangeType = 'session.create' | 'report.create' | 'plan.ack' | 'link.create' | 'event.create';
export interface QueuedChange {
  changeId: string;
  type: ChangeType;
  data: Record<string, unknown>;
}
/** held: máy chủ đã giữ bản gốc chờ bác sĩ. Máy chủ bản cũ không gửi trường này. */
export interface PushResult {
  changeId: string;
  status: 'applied' | 'duplicate' | 'rejected';
  message?: string;
  held?: boolean;
}
export interface QueueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}
export interface SyncProblem {
  changeId: string;
  message: string;
  held: boolean;
}
/** problems: bản ghi lần đầu bị từ chối. pending: số bản ghi còn trên máy, kể cả ngăn bị từ chối. */
export interface FlushResult {
  sent: number;
  problems: SyncProblem[];
  pending: number;
}

/** Số thay đổi máy chủ nhận trong một lượt. */
const BATCH = 200;

export function createSyncQueue(
  storage: QueueStorage,
  key: string,
  push: (changes: QueuedChange[]) => Promise<PushResult[]>,
) {
  const box = `${key}.rejected`;
  // Đọc rồi ghi lần lượt: hai thao tác cùng lúc không ghi đè nhau.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const next = chain.then(work, work);
    chain = next.catch(() => undefined);
    return next;
  };
  const read = async (at: string): Promise<QueuedChange[]> => JSON.parse((await storage.getItem(at)) ?? '[]');
  const write = (at: string, items: QueuedChange[]) => storage.setItem(at, JSON.stringify(items));

  return {
    pending: () => serial(async () => (await read(key)).length + (await read(box)).length),
    add: (change: QueuedChange) => serial(async () => write(key, [...(await read(key)), change])),
    /** Gửi hết hàng đợi. Lỗi mạng thì ném lỗi và giữ nguyên hàng đợi. */
    flush: () =>
      serial(async (): Promise<FlushResult> => {
        const waiting = await read(key);
        // Ứng dụng đóng giữa hai lần ghi bên dưới thì một bản ghi có ở cả hai ngăn.
        const refused = (await read(box)).filter((c) => !waiting.some((w) => w.changeId === c.changeId));
        const batch = [...waiting, ...refused].slice(0, BATCH);
        if (!batch.length) return { sent: 0, problems: [], pending: 0 };
        const results = new Map((await push(batch)).map((r) => [r.changeId, r]));
        // Xác nhận đọc một phiên bản đã thay thì không còn ý nghĩa, không cần giữ.
        const keep = (c: QueuedChange) => {
          const r = results.get(c.changeId);
          return !r || (r.status === 'rejected' && !r.held && c.type !== 'plan.ack');
        };
        const left = waiting.filter((c) => !results.has(c.changeId));
        const boxed = [...refused, ...waiting.filter((c) => results.has(c.changeId))].filter(keep);
        // Ghi ngăn riêng trước: đóng ứng dụng ở giữa thì thừa một bản, không thiếu.
        await write(box, boxed);
        await write(key, left);
        return {
          sent: [...results.values()].filter((r) => r.status !== 'rejected').length,
          problems: waiting.flatMap((c): SyncProblem[] => {
            const r = results.get(c.changeId);
            return r?.status === 'rejected'
              ? [{ changeId: c.changeId, message: r.message ?? 'Máy chủ từ chối.', held: !!r.held }]
              : [];
          }),
          pending: left.length + boxed.length,
        };
      }),
  };
}

/** Câu cho bệnh nhân: vì sao chưa vào hồ sơ và bản ghi đang nằm ở đâu. */
export const problemText = ({ message, held }: SyncProblem) =>
  `${message} ${
    held
      ? 'Máy chủ đã giữ bản ghi này để bác sĩ xem lại. Bản ghi chưa được tính vào hồ sơ.'
      : 'Bản ghi vẫn còn trên điện thoại này. Ứng dụng sẽ tự gửi lại.'
  }`;
