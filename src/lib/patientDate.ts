/**
 * Cách viết ngày cho bệnh nhân (26/12/2026): ngày gần kèm chữ "Hôm nay", "Ngày mai" và thứ; ngày đã qua kèm số ngày trước;
 * chỉ ghi năm khi khác năm hiện tại. Bác sĩ và quản trị giữ dd/mm/yyyy (fmtDate).
 */
const WEEKDAY = ['chủ nhật', 'thứ hai', 'thứ ba', 'thứ tư', 'thứ năm', 'thứ sáu', 'thứ bảy'];
const time = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const upper = (text: string) => text.charAt(0).toLocaleUpperCase('vi') + text.slice(1);

/** "6/12", khác năm thì "4/1/2027". */
export function dayShort(date: string, today: string): string {
  const [y, m, d] = date.slice(0, 10).split('-');
  return `${Number(d)}/${Number(m)}${y === today.slice(0, 4) ? '' : `/${y}`}`;
}

/** "Hôm nay, thứ ba 22/12", "Ngày mai, thứ tư 23/12", "Chủ nhật, 27/12". */
export function dayLong(date: string, today: string): string {
  const diff = Math.round((time(date) - time(today)) / 86400000);
  const weekday = WEEKDAY[new Date(time(date)).getUTCDay()];
  if (diff === 0) return `Hôm nay, ${weekday} ${dayShort(date, today)}`;
  if (diff === 1) return `Ngày mai, ${weekday} ${dayShort(date, today)}`;
  return `${upper(weekday)}, ${dayShort(date, today)}`;
}

/** Ngày sắp tới, đặt cạnh ô ngày: "Ngày mai", "Còn 3 ngày"; sang tháng khác thì kèm ngày "1/1/2027, còn 10 ngày". */
export function dayAhead(date: string, today: string): string {
  const diff = Math.round((time(date) - time(today)) / 86400000);
  const text = diff === 0 ? 'Hôm nay' : diff === 1 ? 'Ngày mai' : `Còn ${diff} ngày`;
  return date.slice(0, 7) === today.slice(0, 7) ? text : `${dayShort(date, today)}, ${text.toLocaleLowerCase('vi')}`;
}

/** Ngày đã qua, đặt sau tên của ngày: "6/12, 16 ngày trước", "21/12, hôm qua", "hôm nay". */
export function dayPast(date: string, today: string): string {
  const ago = Math.round((time(today) - time(date)) / 86400000);
  if (ago === 0) return 'hôm nay';
  if (ago < 0) return dayShort(date, today);
  return `${dayShort(date, today)}, ${ago === 1 ? 'hôm qua' : `${ago} ngày trước`}`;
}
