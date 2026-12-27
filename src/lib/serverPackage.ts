/** Gói nghiên cứu xuất từ máy chủ: thay mọi mã thật bằng mã của bộ dữ liệu rồi dùng chung các hàm xuất của ứng dụng. */
import type JSZip from 'jszip';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { raterCodes, sealPackage, type Sha256 } from './datasetPackage.ts';
import type { ImageLabel } from './imageLabel';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { splitForPatient } from './naming.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { packageFiles } from './packageFiles.ts';
import type { AppData, WoundImage } from './types';

export interface DatasetItem {
  imageId: string; seq: number; subject: string; bytes: Uint8Array; ext: string; width: number; height: number;
  /** Đúng phiên bản nhãn đã đóng băng, không phải nhãn đang hiện. */
  label: ImageLabel;
}
export const itemCode = (seq: number) => String(seq).padStart(5, '0');

/** Thay chuỗi trùng khớp ở mọi độ sâu, gồm cả khóa liên kết giữa ảnh, bộ ảnh và phiếu. */
function replaceIds<T>(value: T, codes: ReadonlyMap<string, string>): T {
  if (typeof value === 'string') return (codes.get(value) ?? value) as T;
  if (Array.isArray(value)) return value.map((v) => replaceIds(v, codes)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replaceIds(v, codes)])) as T;
  return value;
}

/** Ghi mọi tệp của gói vào zip. data chỉ gồm hồ sơ của những người được phép xuất. */
export async function writeServerPackage(zip: JSZip, data: AppData, items: DatasetItem[], { sha256, created }: { sha256: Sha256; created: string }) {
  const codes = new Map(items.map((i) => [i.imageId, itemCode(i.seq)]));
  const byId = new Map(data.images.map((im) => [im.id, im]));
  for (const { imageId } of items) {
    const set = byId.get(imageId)!.captureSetId;
    if (set && !codes.has(set)) codes.set(set, `B${codes.get(imageId)}`);
  }
  // Tập dữ liệu tính từ mã nghiên cứu gốc nên một người luôn thuộc một tập ở mọi bộ và ở gói xuất từ ứng dụng.
  const splits = new Map(data.patients.map((p) => [p.id, splitForPatient(p.researchCode!)]));
  const subjects = new Map(items.map((i) => [byId.get(i.imageId)!.patientId, i.subject]));
  const labels = new Map(items.map((i) => [itemCode(i.seq), i.label]));
  const coded = replaceIds(data, codes);
  const safe: AppData = {
    ...coded,
    patients: coded.patients.map((p) => ({ ...p, researchCode: subjects.get(p.id) })),
    images: coded.images.map((im) => (labels.has(im.id) ? { ...im, label: labels.get(im.id) } : im)),
  };
  const images = items.map((i) => safe.images.find((im) => im.id === itemCode(i.seq))!) as WoundImage[];
  const file = (i: DatasetItem) => `${itemCode(i.seq)}.${i.ext}`;
  const per = <T>(value: (i: DatasetItem) => T) => new Map(items.map((i) => [itemCode(i.seq), value(i)]));

  for (const i of items) zip.file(`images/${file(i)}`, i.bytes);
  const files = packageFiles(safe, images, {
    names: per((i) => ({ filename: file(i), split: splits.get(byId.get(i.imageId)!.patientId)! })),
    sizes: per(({ width, height }) => ({ width, height })), extra: per(({ seq }) => ({ seq })),
    raters: await raterCodes(safe, images, sha256), created,
  });
  for (const [name, content] of Object.entries(files)) zip.file(name, content);
  await sealPackage(zip, { kind: 'server', image_count: items.length, app: { version: null, variant: 'server' }, excluded: null }, sha256);
}
