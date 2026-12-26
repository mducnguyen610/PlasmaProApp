import type { LabelStatus, PlanStatus, Trend, WoundStatus } from './types';

export function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  // Giờ Việt Nam (UTC+7), cùng mốc với localDay và đồng hồ máy; không theo múi giờ điện thoại.
  const vn = new Date(new Date(iso).getTime() + 420 * 60000).toISOString();
  // Ngày trước, giờ sau, cùng thứ tự với ngày của lần khám.
  return `${fmtDate(vn.slice(0, 10))} ${vn.slice(11, 16)}`;
}

// "08/12 lúc 15:20" (giờ Việt Nam), cùng cách viết với "Khám gần nhất" ở hồ sơ.
export function fmtShortAt(iso?: string | null): string {
  if (!iso) return '—';
  const vn = new Date(new Date(iso).getTime() + 420 * 60000).toISOString();
  return `${fmtDate(vn.slice(0, 10)).slice(0, 5)} lúc ${vn.slice(11, 16)}`;
}

// Tông của các bảng dưới đây theo src/theme.status.ts (DESIGN_SYSTEM.md mục 6): đang diễn ra = teal (info), hoàn thành = green.
export const WOUND_STATUS: Record<WoundStatus, { label: string; tone: 'green' | 'amber' | 'gray' | 'teal' }> = {
  active: { label: 'Đang điều trị', tone: 'teal' },
  paused: { label: 'Tạm dừng', tone: 'amber' },
  awaiting_closure: { label: 'Chờ xác nhận liền', tone: 'teal' },
  follow_up: { label: 'Đã liền, đang theo dõi', tone: 'green' },
  closed: { label: 'Kết thúc', tone: 'gray' },
};

export const LABEL_STATUS: Record<LabelStatus, { label: string; tone: 'green' | 'amber' | 'gray' }> = {
  labeled: { label: 'Đã có diện tích', tone: 'green' },
  unlabeled: { label: 'Chưa có nhãn diện tích', tone: 'amber' },
  excluded: { label: 'Không sử dụng', tone: 'gray' },
};

export const PLAN_STATUS: Record<PlanStatus, { label: string; tone: 'gray' | 'teal' | 'amber' }> = {
  draft: { label: 'Nháp', tone: 'gray' },
  scheduled: { label: 'Chờ áp dụng', tone: 'gray' },
  active: { label: 'Đang áp dụng', tone: 'teal' },
  paused: { label: 'Tạm dừng', tone: 'amber' },
  expired: { label: 'Hết hạn', tone: 'amber' },
  ended: { label: 'Kết thúc', tone: 'gray' },
};

export const TREND: Record<Trend, { label: string; tone: 'green' | 'red' | 'gray' }> = {
  improving: { label: 'Cải thiện', tone: 'green' },
  stable: { label: 'Ít thay đổi', tone: 'gray' },
  worsening: { label: 'Diễn biến bất lợi', tone: 'red' },
  insufficient: { label: 'Chưa đủ thông tin', tone: 'gray' },
};

/** Ô nhập ngày dd/mm/yyyy: chỉ giữ chữ số, tự chèn dấu / (V11). Không đổi cách lưu; giá trị vẫn được kiểm khi lưu. */
export function maskDateInput(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

const WEEKDAY = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
/** Tên ngày trong lịch: "Hôm nay", "Ngày mai" hoặc "Thứ năm, 24/12". Kèm năm khi khác năm hiện tại. */
export function longDay(date: string, today: string): string {
  if (date === today) return 'Hôm nay';
  const at = Date.parse(`${date}T00:00:00Z`);
  if (at - Date.parse(`${today}T00:00:00Z`) === 86400000) return 'Ngày mai';
  const [y, m, d] = date.split('-');
  return `${WEEKDAY[new Date(at).getUTCDay()]}, ${d}/${m}${y === today.slice(0, 4) ? '' : `/${y}`}`;
}

/** Mã ảnh để hiện trên màn. Ảnh trên máy chủ có mã UUID dài: hiện 6 ký tự cuối. Mã trên máy (IMG0001) giữ nguyên. */
export const imageCode = (id: string) => (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id) ? `IMG-${id.slice(-6).toUpperCase()}` : id);

/** Giờ và phút theo giờ Việt Nam, cùng mốc với fmtDateTime. */
export function fmtClock(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(new Date(iso).getTime() + 420 * 60000).toISOString().slice(11, 16);
}
