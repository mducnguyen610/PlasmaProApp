import type { ShotWarning } from './shotWarnings';

/**
 * Cảnh báo bác sĩ đã xem và chọn đi tiếp, để lúc lưu không hỏi lại. Mỗi mã gắn với ảnh, loại cảnh báo và ảnh đối chiếu:
 * chụp lại ảnh hoặc có cảnh báo mới (ví dụ góc gần giống ảnh chính diện vừa chụp) thì mã khác đi và vẫn được hỏi.
 */
export const warningKeys = (keys: readonly string[], warnings: readonly ShotWarning[][], index: number): string[] =>
  (warnings[index] ?? []).map((w) =>
    [keys[index], w.kind, w.against === undefined ? '' : (keys[w.against] ?? '')].join('|'),
  );

/** Vị trí các ảnh còn cảnh báo chưa xem. */
export const unseenWarnings = (
  keys: readonly string[],
  warnings: readonly ShotWarning[][],
  seen: ReadonlySet<string>,
): number[] => warnings.flatMap((_, i) => (warningKeys(keys, warnings, i).some((k) => !seen.has(k)) ? [i] : []));

/**
 * Hộp minh họa thao tác: các bước của cùng một việc chỉ tự hiện một lần. Khoanh viền là một việc, gán vùng mô là một việc.
 * Thao tác khác (hiệu chỉnh tem, thêm hoặc loại vùng) vẫn hiện riêng khi bác sĩ dùng lần đầu.
 */
const GUIDE_GROUP: Record<string, readonly string[]> = {
  outline: ['outline', 'free', 'points', 'drag'],
  tissue: ['pick', 'tissue'],
};
export const guideSeen = (seen: ReadonlySet<string>, kind: string): boolean =>
  (Object.values(GUIDE_GROUP).find((g) => g.includes(kind)) ?? [kind]).some((k) => seen.has(k));
