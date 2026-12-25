/**
 * Đọc thông báo thay đổi cho VoiceOver. React Native chỉ hỗ trợ accessibilityLiveRegion trên Android,
 * nên trên iOS phải gọi lệnh đọc riêng. Phần này là hàm thuần, chạy được bằng node; hook ở useAnnounce.ts.
 */
export const ANNOUNCE_DELAY_MS = 400;

type Timers = { set: (run: () => void, ms: number) => unknown; clear: (timer: unknown) => void };
const systemTimers: Timers = { set: (run, ms) => setTimeout(run, ms), clear: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>) };

/**
 * update() nhận nội dung đang hiện sau mỗi lần vẽ, null khi không có nội dung.
 * Nội dung có sẵn lúc mở màn không được đọc lại, giống live region trên Android.
 * Nội dung đổi liên tiếp thì chỉ đọc câu cuối.
 */
export function createAnnouncer(speak: (text: string) => void, delay = ANNOUNCE_DELAY_MS, timers: Timers = systemTimers) {
  let shown: string | null | undefined;
  let spoken: string | null = null;
  let timer: unknown;
  const cancel = () => { if (timer !== undefined) timers.clear(timer); timer = undefined; };
  return {
    update(value: string | null | undefined) {
      const text = value?.trim() || null;
      if (shown === undefined) { shown = spoken = text; return; }
      if (text === shown) return;
      shown = text;
      cancel();
      // Nội dung biến mất: lần hiện lại sau đó được đọc dù trùng câu cũ.
      if (!text) { spoken = null; return; }
      if (text === spoken) return;
      timer = timers.set(() => { timer = undefined; spoken = text; speak(text); }, delay);
    },
    cancel,
  };
}
