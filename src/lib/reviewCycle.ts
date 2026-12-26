/**
 * Chu kỳ tái khám chụp ảnh của một phác đồ. Phác đồ lưu dạng chữ (reviewSchedule) nên giữ nguyên cách lưu này:
 * phác đồ cũ, máy chủ và phần nhắc lịch đọc cùng một câu.
 */

/** Lấy chu kỳ ngày từ lịch tái khám, ví dụ "Tái đánh giá mỗi 7 ngày". */
export function parseEveryDays(text: string): number | null {
  const m = text.match(/mỗi\s+(\d+)\s*ngày/i);
  const n = m ? Number(m[1]) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Số ngày bác sĩ nhập: null là bỏ trống, NaN là nhập sai. */
export function reviewDaysInput(input: string): number | null {
  const t = input.trim();
  if (!t) return null;
  return /^\d+$/.test(t) && Number(t) > 0 ? Number(t) : NaN;
}

/**
 * Câu lưu vào phác đồ. Không đổi số ngày thì giữ nguyên câu cũ. Câu cũ không có số ngày (bác sĩ ghi tự do) mà ô để trống
 * thì vẫn giữ, không tự xóa lời bác sĩ.
 */
export function reviewScheduleText(previous: string, input: string): string {
  const days = reviewDaysInput(input);
  if (days === parseEveryDays(previous)) return previous.trim();
  return days === null || Number.isNaN(days) ? '' : `Tái đánh giá mỗi ${days} ngày`;
}
