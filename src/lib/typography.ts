const endings = new Set([
  'bệnh nhân', 'vết thương', 'điều trị', 'đánh giá', 'xử lý', 'tái khám',
  'thiết bị', 'hồ sơ', 'hình ảnh', 'dữ liệu', 'đăng nhập', 'đăng ký',
  'lưu nháp', 'tài khoản', 'đồng bộ', 'lần khám', 'gán nhãn', 'bộ lọc',
  'cài đặt', 'xác nhận', 'thông tin', 'kết nối', 'tải xuống', 'điều kiện',
  'trợ giúp', 'xuất ảnh', 'sử dụng', 'báo cáo', 'khảo sát', 'hướng dẫn',
  'lịch sử', 'kiểm tra', 'thay đổi', 'bổ sung', 'tham khảo', 'tiếp tục',
  'theo dõi', 'tiến triển', 'bác sĩ', 'phiếu nháp', 'lưu trữ', 'thử lại',
  'đại diện', 'hỗ trợ', 'hợp lệ', 'cần thiết', 'chụp lại', 'quay lại',
  'kết quả', 'phù hợp', 'phác đồ', 'thủ công', 'cập nhật', 'thành công', 'mô phỏng', 'đối chiếu',
  'khả dụng', 'trả lời', 'phản hồi', 'tra cứu', 'nghiên cứu', 'nhận dạng',
]);

// Chỉ dùng khi hiển thị. Giữ nguyên dấu thập phân, đơn vị và nội dung đã lưu.
/** `narrow`: máy hẹp kèm chữ phóng to. Cụm "Hồ sơ tạo" cùng ngày dài hơn cả dòng nên chỉ giữ "tạo" với ngày, không để ngắt giữa số. */
export function displayText(text: string, narrow = false): string {
  const measured = text.replace(/(\d) (?=(?:mm²|cm²|mm|cm|mL|ml|kg|Hz|kHz|MHz|°C|%|phút|giây|giờ|ngày|ảnh|lần|buổi|tuần)(?![\p{L}\p{M}\d_]))/gu, '$1\u00a0');
  // Chỉ kết dính tham chiếu ngắn. Bỏ qua mã, số dài và chuỗi phiên bản kỹ thuật.
  const references = measured.replace(
    /(^|[\s(“])([Pp]hiên bản|[Đđ]iều|[Bb]ước|[Mm]ục|[Pp]hần|[Cc]âu|[Tt]rang) (\d{1,3}(?:\/\d{1,3})?)(?=$|[\s,;:!?)”]|\.(?!\d))/gu,
    (_, prefix: string, label: string, n: string) => prefix + label.replace(' ', '\u00a0') + '\u00a0' + n,
  );
  // 27/12/2026 (DESIGN_SYSTEM.md 3.1): bên của cơ thể, mặt của chi, ngày kèm thứ và nhận diện hồ sơ đọc như một từ.
  const bound = references
    .replace(/(?<![\p{L}\p{M}])(chân|tay|đùi|gối|mông|hông|vai|gót|khuỷu|bên|mặt|phía|gan|mu) (trái|phải|trước|sau|trong|ngoài|trên|dưới)(?![\p{L}\p{M}])/giu, '$1\u00a0$2')
    .replace(/(?<![\p{L}\p{M}])(hồ sơ tạo|hôm nay,|(?:thứ (?:hai|ba|tư|năm|sáu|bảy)|chủ nhật),?) (?=\d{1,2}\/\d{1,2})/giu,
      (_, words: string) => (narrow && words.length > 8 && /tạo$/i.test(words) ? words.slice(0, -4) + ' tạo' : words.replaceAll(' ', '\u00a0')) + '\u00a0');
  // Giữ cụm cuối ngắn trên cùng dòng, không nối cả câu hoặc mã định danh.
  return bound.replace(/ (\p{L}+) (\p{L}+)([.!?…]?)$/u,
    (match, left: string, right: string, end: string) =>
      endings.has((left + ' ' + right).toLowerCase()) ? ' ' + left + '\u00a0' + right + end : match);
}

// Không ép chiều cao cho đồng hồ, số liệu lớn và chữ có khung riêng.
export function readingLine(size: number): number | undefined {
  if (size < 13 || size > 28) return undefined;
  return Math.round(size * 1.35);
}

// Ước lượng để chọn bố cục ban đầu. Nhãn vẫn được phép xuống dòng.
export function choiceColumns(labels: string[], available: number, scale: number, requested?: number): number {
  const n = labels.length;
  if (requested === 1 || n < 2 || n > 4) return 1;
  const longest = Math.max(...labels.map(label => label.length));
  const fits = (cols: number) => (available - 8 * (cols - 1)) / cols >= 16 + longest * 10.3 * scale;
  if (requested === 4 && fits(4)) return 4;
  if (n === 3) return fits(3) ? 3 : 1;
  return fits(2) ? 2 : 1;
}

/** Lưới đều cột cho phiếu: số cột lớn nhất mà mọi nhãn còn vừa một dòng. Mục cuối kéo hết hàng để không có hàng lồi thụt. */
export function gridRows(labels: string[], available: number, scale: number, requested?: number): { columns: number; rows: { index: number; span: number }[][] } {
  const n = labels.length;
  const longest = Math.max(0, ...labels.map(label => label.length));
  const fits = (cols: number) => (available - 6 * (cols - 1)) / cols >= 12 + longest * 9.8 * scale;
  // Bốn mục xếp 4 hoặc 2 cột (không 3 + 1). Từ năm mục trở lên tối đa 3 cột.
  const order = n === 4 ? [4, 2] : n < 4 ? [n, 2] : [3, 2];
  const columns = Math.max(1, Math.min(n || 1, requested ?? order.find(cols => cols <= n && fits(cols)) ?? 1));
  const rows: { index: number; span: number }[][] = [];
  for (let i = 0; i < n; i += columns) {
    const count = Math.min(columns, n - i);
    rows.push(Array.from({ length: count }, (_, k) => ({ index: i + k, span: k === count - 1 ? columns - count + 1 : 1 })));
  }
  return { columns, rows };
}
