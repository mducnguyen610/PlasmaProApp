import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { config } from '../config.js';

export const storagePath = (key: string) => join(resolve(config.storageDir), key);

/** Ghi tệp của một dòng vừa chèn được. Tệp cùng tên còn sót từ lần gửi hỏng thì ghi đè. */
export async function saveFile(key: string, data: Buffer) {
  const path = storagePath(key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

export const removeFiles = (keys: string[]) => Promise.all(keys.map((k) => rm(storagePath(k), { force: true })));

/** Nhận dạng theo nội dung tệp, không tin tên tệp hay kiểu do người gửi khai. */
export function imageType(data: Buffer): { mime: string; ext: string } | null {
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (data.toString('latin1', 4, 8) === 'ftyp' && /^(heic|heix|mif1|msf1)$/.test(data.toString('latin1', 8, 12))) return { mime: 'image/heic', ext: 'heic' };
  return null;
}
