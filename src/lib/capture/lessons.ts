import type { Framing } from './types';

/**
 * Bài học buồng chụp. Số bài giữ như khóa trước để đọc được tiến độ cũ:
 * 0 dán tem, 1 cầm điện thoại, 2 toàn vết, 3 từng phần, 4 xử lý cảnh báo (an toàn khi chụp), 5 hai mặt.
 */
export const ALL_LESSONS = [0, 1, 2, 3, 5, 4] as const;
export type Lesson = (typeof ALL_LESSONS)[number];

/** Bài chung, bài của chế độ đã chọn, rồi bài cảnh báo. Vết lớn chụp cùng các góc như toàn vết nên học chung một bài. */
export const lessonsFor = (mode?: Framing['mode']): Lesson[] =>
  mode ? [0, 1, mode === 'sections' ? 3 : mode === 'planes' ? 5 : 2, 4] : [...ALL_LESSONS];

export const missingLessons = (done: readonly number[], mode: Framing['mode']) =>
  lessonsFor(mode).filter((x) => !done.includes(x));

/** Đọc tiến độ đã lưu. Bác sĩ đã xong khóa cũ (v5) được tính là đã học đủ. Dữ liệu hỏng thì coi như chưa học. */
export function readLessons(previous: string | null, saved: string | null): Lesson[] {
  if (previous === 'done') return [...ALL_LESSONS];
  try {
    const value: unknown = JSON.parse(saved ?? '[]');
    return Array.isArray(value) ? ALL_LESSONS.filter((x) => value.includes(x)) : [];
  } catch {
    return [];
  }
}
