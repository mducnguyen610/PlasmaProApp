/**
 * Gỡ siêu dữ liệu (vị trí, máy chụp, thời gian, ghi chú) trước khi lưu ảnh. Không giải nén nên điểm ảnh giữ nguyên.
 * Chỉ giữ hướng xoay của JPEG để ảnh không bị hiện ngang. Trả null khi tệp sai cấu trúc.
 */
export function stripMetadata(data: Buffer, mime: string): Buffer | null {
  if (mime === 'image/jpeg') return jpeg(data);
  if (mime === 'image/png') return png(data);
  if (mime === 'image/webp') return webp(data);
  return null;
}

function jpeg(data: Buffer): Buffer | null {
  const out: Buffer[] = [];
  let orientation = 0;
  let scanned = false;
  let i = 2;
  while (i + 1 < data.length) {
    if (data[i] !== 0xff) return null;
    const marker = data[i + 1];
    if (marker === 0xff) { i += 1; continue; }
    // Hết ảnh: bỏ mọi thứ phía sau (ảnh phụ, video đính kèm mang siêu dữ liệu riêng).
    if (marker === 0xd9) {
      if (!scanned) return null;
      const exif = orientation > 1 ? [orientationSegment(orientation)] : [];
      return Buffer.concat([data.subarray(0, 2), ...exif, ...out, data.subarray(i, i + 2)]);
    }
    if (i + 4 > data.length) return null;
    const length = data.readUInt16BE(i + 2);
    let end = i + 2 + length;
    if (length < 2 || end > data.length) return null;
    const body = data.subarray(i + 4, end);
    if (marker === 0xe1) orientation ||= readOrientation(body);
    if (marker === 0xda) {
      scanned = true;
      // Dữ liệu nén kéo dài tới dấu kế tiếp (bỏ qua FF00 và các dấu khởi động lại).
      while (end + 1 < data.length && !(data[end] === 0xff && data[end + 1] !== 0 && !(data[end + 1] >= 0xd0 && data[end + 1] <= 0xd7))) end += 1;
    }
    const metadata = marker === 0xfe || (marker > 0xe0 && marker <= 0xef && marker !== 0xee && !(marker === 0xe2 && body.toString('latin1', 0, 11) === 'ICC_PROFILE'));
    if (!metadata) out.push(data.subarray(i, end));
    i = end;
  }
  return null;
}

/** Hướng xoay ghi trong JPEG đã qua stripMetadata, 0 khi không có. Từ 5 trở lên là xoay 90 độ: rộng và cao đổi chỗ khi hiện. */
export const orientationOf = (data: Buffer) => (data[2] === 0xff && data[3] === 0xe1 ? readOrientation(data.subarray(6)) : 0);

function readOrientation(body: Buffer): number {
  if (body.toString('latin1', 0, 6) !== 'Exif\0\0') return 0;
  const tiff = body.subarray(6);
  const little = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (at: number) => (at + 2 > tiff.length ? 0 : little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const u32 = (at: number) => (at + 4 > tiff.length ? 0 : little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));
  const ifd = u32(4);
  for (let k = 0; k < u16(ifd); k++) {
    const entry = ifd + 2 + k * 12;
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : 0;
    }
  }
  return 0;
}

/** Đoạn EXIF tối thiểu chỉ có thẻ hướng xoay. */
function orientationSegment(value: number): Buffer {
  return Buffer.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0]);
}

function png(data: Buffer): Buffer | null {
  const out = [data.subarray(0, 8)];
  for (let i = 8; i + 12 <= data.length;) {
    const end = i + 12 + data.readUInt32BE(i);
    if (end > data.length) return null;
    const type = data.toString('latin1', i + 4, i + 8);
    if (!['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(type)) out.push(data.subarray(i, end));
    if (type === 'IEND') return Buffer.concat(out);
    i = end;
  }
  return null;
}

function webp(data: Buffer): Buffer | null {
  const out: Buffer[] = [];
  const total = 8 + data.readUInt32LE(4);
  if (total > data.length) return null;
  for (let i = 12; i + 8 <= total;) {
    const size = data.readUInt32LE(i + 4);
    const end = i + 8 + size + (size & 1);
    if (end > total) return null;
    const type = data.toString('latin1', i, i + 4);
    if (type !== 'EXIF' && type !== 'XMP ') {
      const chunk = Buffer.from(data.subarray(i, end));
      // VP8X khai báo có EXIF, XMP hay không.
      if (type === 'VP8X') chunk[8] &= ~0x0c;
      out.push(chunk);
    }
    i = end;
  }
  const body = Buffer.concat([Buffer.from('WEBP'), ...out]);
  const header = Buffer.alloc(8, 'RIFF');
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}
