import type { IssueEntry } from '../errorCatalog';
import type { ICON_PATHS } from '../../theme.icons';

/** Khuôn chung của sách hướng dẫn. Ba vai trò dùng cùng cách trình bày (HelpGuide), nội dung tách theo quyền của từng vai trò. */
export type Lesson = {
  title: string;
  /** Ba bước ngắn của hướng dẫn theo màn. */
  quick: readonly [string, string, string];
  purpose: string;
  steps: readonly string[];
  result: string;
  note: string;
};

/** Tên nhóm, biểu tượng, các bài trong nhóm. */
export type HelpGroup = readonly [string, keyof typeof ICON_PATHS | 'plasma-device', readonly string[]];

export type HelpBook = {
  lessons: Readonly<Record<string, Lesson>>;
  groups: readonly HelpGroup[];
  issues: readonly IssueEntry[];
  related: Readonly<Record<string, readonly string[]>>;
};

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd');

/** Tìm không phân biệt dấu trong tên nhóm, tên bài và nội dung bài. Bài "errors" tìm cả trong bảng sự cố. */
export function searchBook(book: HelpBook, query: string): string[] {
  const q = fold(query.trim());
  return book.groups.flatMap(([title, , ids]) =>
    ids.filter((id) => {
      const { title: name, quick, purpose, steps, result, note } = book.lessons[id];
      const issues = id === 'errors' ? book.issues.flatMap((x) => [x.problem, x.meaning, x.fix]) : [];
      return fold([title, name, ...quick, purpose, ...steps, result, note, ...issues].join(' ')).includes(q);
    }),
  );
}
