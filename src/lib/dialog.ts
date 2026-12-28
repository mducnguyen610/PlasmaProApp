// Một hàng đợi cho toàn bộ ứng dụng. Phản hồi vẫn hiện khi màn gọi vừa đóng.
type DialogKind = 'success' | 'error' | 'info' | 'confirm' | 'danger';
export interface DialogRequest {
  kind: DialogKind;
  title: string;
  msg?: string;
  onOk?: () => void;
  okLabel: string;
  cancelLabel?: string;
}

const pending: DialogRequest[] = [];
const subscribers = new Set<() => void>();
const publish = () => subscribers.forEach((fn) => fn());

export function subscribeDialog(fn: () => void) {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}
export const currentDialog = (): DialogRequest | undefined => pending[0];

function enqueue(request: DialogRequest) {
  pending.push(request);
  if (pending.length === 1) publish();
}

// Chạm hai lần hoặc sự kiện đóng muộn không được tác động tới hộp tiếp theo.
export function settleDialog(request: DialogRequest, accepted: boolean) {
  if (currentDialog() !== request) return;
  pending.shift();
  publish();
  if (accepted && request.onOk) {
    try {
      Promise.resolve(request.onOk()).catch(reportFailure);
    } catch (error) {
      reportFailure(error);
    }
  }
}

function reportFailure(error: unknown) {
  notify('Chưa thực hiện được', error instanceof Error ? error.message : 'Hãy thử lại.');
}

export function confirm(title: string, msg: string, onOk: () => void, okLabel = 'Xác nhận', cancelLabel = 'Hủy') {
  enqueue({ kind: 'confirm', title, msg, onOk, okLabel, cancelLabel });
}
export function confirmDanger(title: string, msg: string, onOk: () => void, okLabel = 'Xác nhận', cancelLabel = 'Hủy') {
  enqueue({ kind: 'danger', title, msg, onOk, okLabel, cancelLabel });
}
export function success(title: string, msg?: string) {
  enqueue({ kind: 'success', title, msg, okLabel: 'Xong' });
}
export function inform(title: string, msg?: string) {
  enqueue({ kind: 'info', title, msg, okLabel: 'Đóng' });
}
export function notify(title: string, msg?: string, retry?: () => void) {
  enqueue({
    kind: 'error',
    title,
    msg,
    okLabel: retry ? 'Thử lại' : 'Đóng',
    cancelLabel: retry ? 'Đóng' : undefined,
    onOk: retry,
  });
}
