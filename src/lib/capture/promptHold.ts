/** Thời gian tối thiểu một lời nhắc chỉnh máy đứng yên trên màn, đủ để đọc và đưa tay theo. */
export const PROMPT_MS = 2000;

export interface ShownPrompt {
  text: string;
  /** Hướng cần đưa máy, null khi lời nhắc không chỉ hướng. */
  move: string | null;
  /** Lời nhắc chỉnh máy. Trạng thái khác (xanh, đỏ, đang chờ, đếm ngược) luôn hiện ngay. */
  steady: boolean;
  /** Câu chờ, chưa chỉ việc gì: nhường chỗ ngay khi có lời nhắc thật. */
  passing?: boolean;
  /** Lời nhắc có việc cần chỉnh. */
  attention: boolean;
  /** Ảnh đang chụp. Sang ảnh khác thì lời nhắc cũ không còn đúng. */
  slot: number | undefined;
}
const OPPOSITE: Record<string, string> = { trái: 'phải', phải: 'trái', lên: 'xuống', xuống: 'lên' };

export const samePrompt = (a: ShownPrompt, b: ShownPrompt) =>
  a.text === b.text && a.move === b.move && a.steady === b.steady && a.attention === b.attention && a.slot === b.slot;

/** Lời nhắc đang hiện có được giữ thêm thay vì đổi ngay sang lời mới không. */
export const holdsPrompt = (shown: ShownPrompt, next: ShownPrompt) =>
  shown.steady &&
  next.steady &&
  !shown.passing &&
  shown.slot === next.slot &&
  // Đã đưa máy quá đà: giữ lời cũ sẽ khiến đi sai hướng thêm.
  !(shown.move && next.move && OPPOSITE[shown.move] === next.move);
