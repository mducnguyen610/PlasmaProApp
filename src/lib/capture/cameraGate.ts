/**
 * Một chỗ duy nhất biết camera có đang chụp dở không, dùng chung cho mọi màn.
 * iPhone có thể treo cả phiên camera nếu bị đóng giữa lúc chụp, và camera mở sau đó cũng không lên hình.
 * Vì vậy: chụp xong mới đóng, đóng xong mới mở.
 */
export function createCameraGate(clock: () => number = Date.now) {
  const shots = new Set<Promise<unknown>>();
  let closedAt = -Infinity;
  let framedAt: number | null = null;
  let holdUntil = -Infinity;
  const count = { opened: 0, cutOff: 0, hung: 0, refused: 0 };
  return {
    get busy() {
      return shots.size > 0;
    },
    /** Đang chuẩn bị đóng: vòng lấy khung không chụp thêm. */
    get holding() {
      return clock() < holdUntil;
    },
    track<T>(task: Promise<T>): Promise<T> {
      shots.add(task);
      const done = () => void shots.delete(task);
      task.then(done, done);
      return task;
    },
    /** Chờ ảnh dở xong. Quá hạn thì trả false và bỏ theo dõi, để một ảnh treo không chặn camera mãi. */
    async idle(ms: number): Promise<boolean> {
      const waiting = [...shots];
      if (!waiting.length) return true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const ok = await Promise.race([
        Promise.allSettled(waiting).then(() => true),
        new Promise<false>((resolve) => {
          timer = setTimeout(() => resolve(false), ms);
        }),
      ]);
      clearTimeout(timer);
      if (!ok) waiting.forEach((task) => shots.delete(task));
      return ok;
    },
    /** Tự hết hạn, để màn không bị kẹt nếu cuối cùng không rời đi. */
    hold() {
      holdUntil = clock() + HOLD_MS;
    },
    opened() {
      holdUntil = -Infinity;
      count.opened++;
    },
    closed() {
      closedAt = clock();
      if (shots.size) count.cutOff++;
    },
    /** Còn phải nghỉ bao lâu sau lần đóng gần nhất. */
    restLeft(ms: number) {
      return Math.max(0, closedAt + ms - clock());
    },
    framed() {
      framedAt = clock();
    },
    hung() {
      count.hung++;
    },
    refused() {
      count.refused++;
    },
    /** Dòng ngắn để người dùng chụp màn hình gửi lại khi camera không phản hồi. */
    report() {
      const last = framedAt === null ? 'chưa có' : `${Math.round((clock() - framedAt) / 1000)} giây trước`;
      return `Mở ${count.opened} lần, đóng khi đang chụp ${count.cutOff}, khung treo ${count.hung}, khung bị từ chối ${count.refused}, hình cuối ${last}`;
    },
  };
}

const HOLD_MS = 3000;

export const cameraGate = createCameraGate();

let leavingUntil = -Infinity;

/**
 * Rời màn có camera: chờ ảnh dở và chờ giao diện vẽ xong rồi mới đi. Bấm thêm trong lúc chờ không lùi thêm một màn.
 * Trên Android, bố cục vừa đổi mà màn bị gỡ ngay thì hai việc gộp vào một lượt vẽ và ứng dụng có thể bị tắt
 * (react-native-screens #4677, react-native #59776).
 */
export function afterShot(go: () => void) {
  if (Date.now() < leavingUntil) return;
  leavingUntil = Date.now() + HOLD_MS;
  cameraGate.hold();
  void cameraGate
    .idle(CLOSE_WAIT_MS)
    .then(() => new Promise((resolve) => setTimeout(resolve, SETTLE_MS)))
    .then(() => {
      leavingUntil = -Infinity;
      go();
    });
}

/** Đủ vài khung hình để lần vẽ trước lên màn, người dùng chưa thấy chậm. */
export const SETTLE_MS = 100;

/** Người dùng đang chờ rời màn nên chỉ chờ ngắn. */
export const CLOSE_WAIT_MS = 1500;
/** Camera cũ còn chụp dở thì camera mới chờ lâu hơn. */
export const OPEN_WAIT_MS = 3000;
