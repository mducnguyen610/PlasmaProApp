import { Asset } from 'expo-asset';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { colorArchive } from './colorDataset';
import { discardTempPhoto } from '../capture/tempPhoto';
import JSZip from 'jszip';
import { Platform } from 'react-native';

import { datasetNames, selectedName, type DatasetMode } from './datasetNames';
import { excludedImages, raterCodes, sealPackage } from './datasetPackage';
import { trainingImages } from '../images/imageLabel';
import { packageFiles } from './packageFiles';
import { imageSize, researchCsv, researchFilename } from './research';
import { DEMO_ASSETS } from '../seed';
import { shareFile } from '../shareFile';
import type { AppData, WoundImage } from '../types';
import { features, VARIANT } from '../variant';

export function exportableImages(data: AppData, actorId: string): WoundImage[] {
  return trainingImages(
    data,
    data.accounts.find((a) => a.id === actorId),
  );
}
export const buildCsv = researchCsv;

export async function readImageBytes(im: WoundImage): Promise<Uint8Array> {
  if (Platform.OS === 'web') {
    const url = im.uri ?? Asset.fromModule(DEMO_ASSETS[im.demoAsset ?? 1]).uri;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Không đọc được tệp ảnh ' + im.id);
    return new Uint8Array(await res.arrayBuffer());
  }
  const { File } = await import('expo-file-system');
  if (im.uri) return new File(im.uri).bytes();
  const asset = await Asset.fromModule(DEMO_ASSETS[im.demoAsset ?? 1]).downloadAsync();
  return new File(asset.localUri ?? asset.uri).bytes();
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
const appInfo = () => ({ version: Constants.expoConfig?.version ?? null, variant: VARIANT });

/**
 * Giai đoạn B (CN2): bản PNG vẽ lại từ điểm ảnh để bỏ metadata (EXIF, vị trí, thiết bị). Ảnh gốc không bị sửa.
 * Không thay ảnh thiếu bằng ảnh demo. Bản nghiên cứu cũ (researchUri) đã bỏ metadata.
 */
async function strippedBytes(im: WoundImage): Promise<Uint8Array> {
  if (im.researchUri === 'demo' || im.demoAsset != null)
    throw new Error('Thiếu tệp ảnh nghiên cứu hợp lệ cho ' + im.id);
  if (im.researchUri) return readImageBytes({ ...im, uri: im.researchUri });
  if (!im.uri) throw new Error('Thiếu tệp ảnh gốc ' + im.id);
  const context = ImageManipulator.manipulate(im.uri);
  try {
    const rendered = await context.renderAsync();
    try {
      const saved = await rendered.saveAsync({ format: SaveFormat.PNG, compress: 1 });
      try {
        return await readImageBytes({ ...im, uri: saved.uri });
      } finally {
        if (saved.uri !== im.uri) await discardTempPhoto([saved.uri]);
      }
    } finally {
      rendered.release();
    }
  } finally {
    context.release();
  }
}

export interface ExportResult {
  count: number;
  zipName: string;
  shared: boolean;
  location: string;
}

/** Tạo ZIP chứa ảnh mang tên đã sửa + labels.csv, rồi mở bảng chia sẻ của iOS để lưu/gửi. */
export async function exportDataset(
  data: AppData,
  images: WoundImage[],
  actorId: string,
  mode: DatasetMode = 'original',
): Promise<ExportResult> {
  const allowed = new Map(exportableImages(data, actorId).map((im) => [im.id, im]));
  if (!images.length || images.some((im) => !allowed.has(im.id)))
    throw new Error('Ảnh hoặc tài khoản không đủ quyền xuất dữ liệu.');
  images = images.map((im) => allowed.get(im.id)!).filter((im) => selectedName(data, im, mode));
  if (!images.length) throw new Error('Không có ảnh phù hợp với kiểu xuất đã chọn.');
  const paths = new Set<string>();
  for (const im of images) {
    const names = datasetNames(data, im).filenames;
    for (const [folder, name] of mode === 'all' ? Object.entries(names) : [[mode, names[mode]]]) {
      if (!name) continue;
      const path = (folder + '/' + name).toLowerCase();
      if (paths.has(path)) throw new Error('Trùng tên tệp nghiên cứu. Đã dừng xuất để tránh ghi đè.');
      paths.add(path);
    }
  }
  const zip = new JSZip();
  const folder = zip.folder(mode === 'all' ? 'original' : 'images')!;
  const sizes = new Map<string, { width: number; height: number }>();
  for (const im of images) {
    // Tệp trong ZIP mang tên đã sửa, không chỉ đổi tiêu đề hiển thị (đặc tả 4.4, 12).
    const bytes = await strippedBytes(im);
    const size = imageSize(bytes);
    if (!size || !size.width || !size.height) throw new Error('Tệp ảnh không hợp lệ: ' + im.id);
    sizes.set(im.id, size);
    folder.file(researchFilename(data, im, mode), bytes);
    if (mode === 'all') {
      const { filenames } = datasetNames(data, im);
      if (filenames.area) zip.file('area/' + filenames.area, bytes);
      if (filenames.assessment) zip.file('assessment/' + filenames.assessment, bytes);
    }
  }
  const raters = await raterCodes(data, images, sha256);
  for (const [name, content] of Object.entries(
    packageFiles(data, images, { mode, sizes, raters, created: new Date().toISOString() }),
  ))
    zip.file(name, content);
  await sealPackage(
    zip,
    { kind: mode, image_count: images.length, app: appInfo(), excluded: excludedImages(data, images, mode) },
    sha256,
  );
  return saveArchive(zip, mode, images.length, actorId);
}

export async function exportColorSets(data: AppData, ids: string[], actorId: string) {
  const zip = await colorArchive(data, actorId, ids, (im) => strippedBytes({ ...im, researchUri: undefined }));
  await sealPackage(zip, { kind: 'color', image_count: ids.length * 5, app: appInfo(), excluded: null }, sha256);
  return saveArchive(zip, 'color', ids.length * 5, actorId);
}

async function saveArchive(
  zip: JSZip,
  mode: DatasetMode | 'color',
  count: number,
  actorId: string,
): Promise<ExportResult> {
  const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '').replace('T', '_');
  // Bản thu thập có nhiều máy gửi về: thêm 6 ký tự của mã tài khoản ngẫu nhiên để phân biệt nguồn, không dùng tên bác sĩ.
  const zipName = `${features.doctorExport ? `thuthap_${actorId.slice(-6)}` : 'plasmapro'}_dataset_${mode}_${stamp}.zip`;

  if (Platform.OS === 'web') {
    const blob = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = zipName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return { count, zipName, shared: true, location: 'Thư mục Tải xuống của trình duyệt' };
  }

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const { Directory, File, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, 'exports');
  if (!dir.exists) dir.create();
  const out = new File(dir, zipName);
  out.create();
  out.write(bytes);
  const Sharing = await import('expo-sharing');
  let shared = false;
  if (await Sharing.isAvailableAsync()) {
    await shareFile(out.uri, { UTI: 'public.zip-archive', mimeType: 'application/zip', dialogTitle: zipName });
    shared = true;
  }
  return { count, zipName, shared, location: out.uri };
}

/**
 * Xuất một tệp văn bản (CSV khảo sát). Web: tải xuống; máy thật: ghi vào thư mục exports rồi mở bảng chia sẻ.
 * Không tự tải lên dịch vụ nào.
 */
export async function exportTextFile(
  name: string,
  text: string,
  mime = 'text/csv',
): Promise<{ location: string; shared: boolean }> {
  if (Platform.OS === 'web') {
    const blob = new Blob([text], { type: `${mime};charset=utf-8` });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return { location: 'Thư mục Tải xuống của trình duyệt', shared: true };
  }
  const { Directory, File, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, 'exports');
  if (!dir.exists) dir.create();
  const out = new File(dir, name);
  if (out.exists) out.delete();
  out.create();
  out.write(text);
  const Sharing = await import('expo-sharing');
  let shared = false;
  if (await Sharing.isAvailableAsync()) {
    await shareFile(out.uri, { mimeType: mime, dialogTitle: name });
    shared = true;
  }
  return { location: out.uri, shared };
}
