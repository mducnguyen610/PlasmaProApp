/**
 * Hàng đợi thay đổi chờ gửi lên máy chủ (POST /sync/push). Ghi xuống máy trước khi gửi, nên mất mạng hoặc đóng ứng dụng
 * không làm mất. Gửi lại giữ nguyên changeId để máy chủ không tạo bản ghi thứ hai. Chạy được bằng node để kiểm thử.
 */
export type ChangeType = 'session.create' | 'report.create' | 'plan.ack' | 'link.create' | 'event.create';
export interface QueuedChange { changeId: string; type: ChangeType; data: Record<string, unknown> }
export interface PushResult { changeId: string; status: 'applied' | 'duplicate' | 'rejected'; message?: string }
export interface QueueStorage { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> }
export interface FlushResult { sent: number; rejected: string[]; pending: number }

export function createSyncQueue(storage: QueueStorage, key: string, push: (changes: QueuedChange[]) => Promise<PushResult[]>) {
  // Đọc rồi ghi lần lượt: hai thao tác cùng lúc không ghi đè nhau.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const next = chain.then(work, work);
    chain = next.catch(() => undefined);
    return next;
  };
  const read = async (): Promise<QueuedChange[]> => JSON.parse((await storage.getItem(key)) ?? '[]');
  const write = (items: QueuedChange[]) => storage.setItem(key, JSON.stringify(items));

  return {
    pending: () => serial(async () => (await read()).length),
    add: (change: QueuedChange) => serial(async () => write([...(await read()), change])),
    /** Gửi hết hàng đợi. Lỗi mạng thì ném lỗi và giữ nguyên hàng đợi. */
    flush: () => serial(async (): Promise<FlushResult> => {
      const items = await read();
      if (!items.length) return { sent: 0, rejected: [], pending: 0 };
      const results = await push(items.slice(0, 200));
      const answered = new Set(results.map((r) => r.changeId));
      const left = items.filter((c) => !answered.has(c.changeId));
      await write(left);
      return {
        sent: results.filter((r) => r.status !== 'rejected').length,
        rejected: results.filter((r) => r.status === 'rejected').map((r) => r.message ?? 'Máy chủ từ chối.'),
        pending: left.length,
      };
    }),
  };
}
