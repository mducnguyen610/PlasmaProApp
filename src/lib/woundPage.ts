/**
 * 26/12/2026 (màn vết thương một trang): cặp ảnh đầu và ảnh gần nhất, dòng thay đổi diện tích, trạng thái từng lần khám.
 * Hàm thuần, chạy được bằng node. Bác sĩ và bệnh nhân, bản đầy đủ và bản thu thập dùng chung.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { dayDiff } from './course.ts';
// @ts-ignore TS5097
import { compareVisits, photoVisits, type CompareLine, type Visit } from './visits.ts';

export type PairSide<I> = { visit: Visit; primary: I };

/** Ảnh lần đầu và ảnh gần nhất. Mới có một lần chụp thì chỉ có `latest`. Không bỏ qua lần chưa đo để tìm số đẹp hơn. */
export function firstAndLatest<I extends Parameters<typeof photoVisits>[1][number]>(visits: Visit[], images: I[]) {
  const choices = photoVisits(visits, images);
  return { choices, latest: choices[0] as PairSide<I> | undefined, first: (choices.length > 1 ? choices[choices.length - 1] : undefined) as PairSide<I> | undefined };
}

/** Ngày trên nhãn ảnh: bỏ năm khi cùng năm với hôm nay, để nhãn không che vết. */
export const pairDay = (day: string, today: string) => day.replace(`/${today.slice(0, 4)}`, '');

export type ChangeLine = {
  /** Chữ lớn: "60%", hoặc một câu ngắn khi không có phần trăm. */
  main: string;
  arrow: 'down' | 'up' | null;
  /** false: main là câu chữ, không phải số. */
  number: boolean;
  sub: string;
};

const pctText = (c: Extract<CompareLine, { kind: 'down' | 'up' }>) => (c.under1 ? '< 1%' : `${c.pct}%`);
const gapText = (from: string, to: string) => {
  const days = dayDiff(from, to);
  return days > 0 ? `sau ${days} ngày` : 'trong cùng ngày';
};

/**
 * Thay đổi từ `base` đến `current`. Thiếu số đo hoặc khác cách đo thì nói rõ, không hiện phần trăm.
 * Mũi tên chỉ chiều tăng giảm của diện tích, không phải kết luận lành hay nặng.
 */
export function changeLine(current: Visit, base: Visit | undefined): ChangeLine {
  const text = (main: string, sub: string): ChangeLine => ({ main, sub, arrow: null, number: false });
  if (current.areaCm2 == null) return text('Chưa đo lần này', base ? 'Đo diện tích để so với lần trước' : 'Đo diện tích để theo dõi thay đổi');
  if (!base) return text('Lần đầu', 'Chưa có lần khác để so');
  if (base.areaCm2 == null) return text('Chưa so được', 'Lần đầu chưa có số đo');
  const c = compareVisits(current, base);
  const gap = gapText(base.date, current.date);
  if (c.kind === 'down' || c.kind === 'up') return { main: pctText(c), arrow: c.kind, number: true, sub: gap };
  if (c.kind === 'same') return { main: 'Không đổi', arrow: null, number: true, sub: gap };
  return text('Chưa so được', c.kind === 'insufficient' && c.methodMismatch ? 'Hai lần đo bằng cách khác nhau hoặc chưa rõ cách đo' : 'Không so được với số đo lần đầu');
}

/** Thay đổi ngắn cạnh số đo trong danh sách: chỉ khi so được với lần khám liền trước. */
export function shortChange(current: Visit, previous: Visit | undefined): { text: string; arrow: 'down' | 'up' } | null {
  if (!previous) return null;
  const c = compareVisits(current, previous);
  return c.kind === 'down' || c.kind === 'up' ? { text: pctText(c), arrow: c.kind } : null;
}

export type VisitState = 'reconfirm' | 'draft' | 'done' | 'todo';
export const VISIT_STATE: Record<VisitState, { label: string; tone: 'amber' | 'gray' | 'green' }> = {
  reconfirm: { label: 'Cần xác nhận lại', tone: 'amber' },
  draft: { label: 'Chưa hoàn tất', tone: 'amber' },
  todo: { label: 'Chưa đánh giá', tone: 'amber' },
  done: { label: 'Đã đánh giá', tone: 'gray' },
};
export function visitState(x: { needsReconfirm?: boolean; draft: boolean; evaluated: boolean }): VisitState {
  return x.needsReconfirm ? 'reconfirm' : x.draft ? 'draft' : x.evaluated ? 'done' : 'todo';
}
