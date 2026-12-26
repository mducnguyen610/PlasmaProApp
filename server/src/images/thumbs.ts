import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import sharp from 'sharp';
import { storagePath } from './storage.js';

/** Cạnh dài của ảnh thu nhỏ: đủ nét cho ô ảnh lớn nhất trong danh sách, khoảng 20 đến 40 KB. */
const EDGE = 480;
export const thumbKey = (key: string) => `thumbs/${key}.jpg`;

/** Ảnh thu nhỏ để xem danh sách, tạo ở lần gọi đầu rồi giữ lại. Trả null khi không đọc được ảnh gốc. */
export async function thumbnail(key: string): Promise<Buffer | null> {
  const path = storagePath(thumbKey(key));
  const saved = await readFile(path).catch(() => null);
  if (saved) return saved;
  // rotate(): xoay theo hướng ghi trong tệp, vì ảnh thu nhỏ không giữ thẻ hướng xoay.
  const data = await sharp(storagePath(key)).rotate().resize(EDGE, EDGE, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer().catch(() => null);
  if (!data) return null;
  await mkdir(dirname(path), { recursive: true });
  // Ghi tệp tạm rồi đổi tên: yêu cầu khác không đọc phải tệp dở dang.
  const temp = `${path}.${randomUUID()}`;
  await writeFile(temp, data);
  await rename(temp, path);
  return data;
}
