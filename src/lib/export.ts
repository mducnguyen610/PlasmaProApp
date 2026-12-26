import { Asset } from 'expo-asset';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { colorArchive } from './colorDataset';
import { discardTempPhoto } from './capture/tempPhoto';
import JSZip from 'jszip';
import { Platform } from 'react-native';

import { DATASET_CODES, datasetNames, selectedName, type DatasetMode } from './datasetNames';
import { excludedImages, raterCodes, sealPackage } from './datasetPackage';
import { trainingImages } from './imageLabel';
import { imageSize, researchCaptureMetadata, researchCsv, researchFilename, researchLabels, TISSUE_CODES } from './research';
import { researchTables } from './researchTables';
import { DEMO_ASSETS } from './seed';
import type { AppData, WoundImage } from './types';
import { features, VARIANT } from './variant';

export function exportableImages(data: AppData, actorId: string): WoundImage[] {
  return trainingImages(data, data.accounts.find(a => a.id === actorId));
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
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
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
      try { return await readImageBytes({ ...im, uri: saved.uri }); }
      finally { if (saved.uri !== im.uri) await discardTempPhoto([saved.uri]); }
    } finally { rendered.release(); }
  } finally { context.release(); }
}

export interface ExportResult {
  count: number;
  zipName: string;
  shared: boolean;
  location: string;
}

/** Tạo ZIP chứa ảnh mang tên đã sửa + labels.csv, rồi mở bảng chia sẻ của iOS để lưu/gửi. */
export async function exportDataset(data: AppData, images: WoundImage[], actorId: string, mode: DatasetMode = 'original'): Promise<ExportResult> {
  const allowed = new Map(exportableImages(data, actorId).map(im => [im.id, im]));
  if (!images.length || images.some(im => !allowed.has(im.id))) throw new Error('Ảnh hoặc tài khoản không đủ quyền xuất dữ liệu.');
  images = images.map(im => allowed.get(im.id)!).filter(im => selectedName(data, im, mode));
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
  const sizes = new Map<string, { width: number; height: number } | null>();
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
  zip.file('labels.csv', buildCsv(data, images, mode));
  const raters = await raterCodes(data, images, sha256);
  // 09/12/2026: kích thước lấy từ chính tệp ảnh trong ZIP (ảnh giữ kích thước gốc), để dựng lại lớp vùng mô khớp điểm ảnh.
  const labels = researchLabels(data, images, mode).map((l) => { const s = sizes.get(l.image_id); return { ...l, ...(s ? { image_width: s.width, image_height: s.height } : {}), raters: raters.get(l.image_id) ?? null }; });
  zip.file('labels.json', JSON.stringify(labels, null, 2));
  zip.file('assessment-codes.json', JSON.stringify({ version: 2, rules: DATASET_CODES }, null, 2));
  for (const [name, content] of Object.entries(researchTables(data, images))) zip.file(name, content);
  zip.file('tissue-codes.json', JSON.stringify(TISSUE_CODES, null, 2));
  zip.file('capture-quality.json', JSON.stringify(researchCaptureMetadata(images), null, 2));
  zip.file(
    'README.txt',
    [
      'Bo du lieu anh vet thuong da duoc bac si gan nhan va xac nhan (loai anh, vien vet, 5 tinh chat, muc tin cay, chat luong Dat).',
      mode === 'all' ? 'filename trỏ tới original/. Các bản trong area/ và assessment/ dùng cùng điểm ảnh, không tính thành mẫu mới.' : 'filename trỏ tới images/.',
      'labels.json có ba tên logic trong filenames. null khi thiếu dữ liệu. Tên quá dài dùng hậu tố _assessment.',
      'assessment-codes.json V2 (mã V1 giữ nguyên, mục và lựa chọn mới thêm vào cuối): mã là chỉ số mảng từ 0, bỏ chuỗi rỗng. Boolean 0 = không, 1 = có. Nhiều lựa chọn nối bằng dấu -.',
      'assessment_codes.results chỉ gồm tiêu chí có trong assessment-codes.json. Xem status và source để phân biệt chưa nhập, không áp dụng, ước lượng và số đo. Mã phân loại không phải điểm lâm sàng.',
      'Chi gom anh da xac nhan nhan, chat luong Dat, khong danh dau Khong su dung, va benh nhan dong y dung du lieu.',
      'Anh PNG la ban ve lai da bo metadata; anh goc va du doan AI ban dau duoc giu rieng trong ung dung.',
      'CSV va labels.json khong co ho ten, dien thoai, nam sinh, ngay chup, ma ho so lam sang hay ghi chu tu do.',
      'labels.json: vien bac si chot (toa do 0..1), muc 5 tinh chat, du doan AI goc, so ngay tu ngay bat dau theo doi vet, thu tu chup, phien ban phac do neu anh chup sau phien.',
      'Cot split: chia train/val/test theo benh nhan.',
      'Vung mo (09/12/2026): labels.json co image_width, image_height (diem anh cua tep PNG), tissue_state (none, draft, confirmed), tissue_label_version,',
      'tissue_regions = [{region_id, tissue_code, polygon}] chi khi phien ban hien tai da duoc bac si xac nhan (null neu nhap hoac chua gan).',
      'Moi vung con co holes (cac lo ben trong, tru khoi polygon), source (draw, tap, rest, mixed), edited, mixed_tissue. tissue_unknown: bac si da xem nhung khong xep duoc loai mo.',
      'polygon la toa do 0..1 theo anh goc: x_px = x * image_width, y_px = y * image_height. Ve cac da giac theo thu tu de dung lai mat na (vung sau de vung truoc).',
      'tissue-codes.json: bang ma mo. Dich tiet, dau hieu nhiem trung o phieu danh gia, khong phai vung.',
      'color_calibration.readings lưu từng tem 15 mm. method là automatic hoặc assisted. corners và centers là tọa độ 0..1 trên ảnh lưu. crop_px là [x,y,rộng,cao] theo pixel.',
      'samples_rgb8 và reference_srgb_hex theo thứ tự A1 đến C3. quality_flag=true khi mẫu có vấn đề. Khi status=unavailable, chỉ dùng dữ liệu để kiểm tra lại. Ma trận ước tính chưa được kiểm chứng.',
      'capture-quality.json: nguon anh, ROI, chat luong thu nghiem va so do tham chieu; khong co ma may, ma tai khoan bac si, thoi gian hay ghi chu tu do.',
      'automatic_area_cm2: uoc luong AR (vung khoanh theo mau + khoang cach + noi tham so camera), CHUA KIEM CHUNG; null neu khong co AR. Nhan chuan la area_reference_cm2 do bac si xac nhan. Nhan synthetic_demo chi la du lieu mo phong.',
      'area_reference_method (area_method trong CSV): cách đo của diện tích tham chiếu, giải nghĩa ở dataset-info.json. ar_estimate không độc lập với AR. Không dùng làm đáp án khi đánh giá AI nếu chưa đối chiếu.',
      'patients.csv, wounds.csv, plans.csv, sessions.csv: nối với labels.csv bằng subject_code và wound_code. Mã giải nghĩa ở clinical-codes.json. Ô trống = chưa ghi, unable = bác sĩ không đánh giá được, nhiều lựa chọn nối bằng dấu |.',
      'Cột _day là số ngày so với ngày bắt đầu theo dõi vết. plans.csv: câu trả lời trước khi kê và liều bác sĩ kê; phases = ngày đầu:ngày cuối:kiểu lịch:n. sessions.csv: liều theo phác đồ đã nạp và thời gian máy báo.',
      'seconds_per_cm2 tính từ diện tích xác nhận gần nhất trước ngày đó, có thể là ước tính theo tem. energy_level không cùng thang liều giữa ba chế độ. source = simulated là phiên của máy giả lập, không dùng để huấn luyện.',
      'Liều trong plans.csv là quyết định của bác sĩ, không phải liều tối ưu.',
      'device: dòng máy và hệ điều hành lúc chụp trực tiếp. null với ảnh từ thư viện hoặc ảnh cũ thiếu thông tin.',
      'raters: mã ẩn danh của người xác nhận nhãn, diện tích, vùng mô và phiếu. Cùng tài khoản có cùng mã ở mọi lần xuất. null khi không có.',
      'dataset-info.json: phiên bản cấu trúc gói, phiên bản ứng dụng, ảnh không vào gói và lý do. Người chưa đồng ý chỉ được đếm số ảnh.',
      'SHA256SUMS.txt: mã kiểm tra từng tệp. Giải nén rồi chạy sha256sum -c SHA256SUMS.txt.',
      `Xuat luc: ${new Date().toISOString()}`,
    ].join('\n'),
  );
  await sealPackage(zip, { kind: mode, image_count: images.length, app: appInfo(), excluded: excludedImages(data, images, mode) }, sha256);
  return saveArchive(zip,mode,images.length,actorId);
}

export async function exportColorSets(data: AppData, ids: string[], actorId: string) {
  const zip = await colorArchive(data, actorId, ids, im => strippedBytes({...im,researchUri:undefined}));
  await sealPackage(zip, { kind: 'color', image_count: ids.length*5, app: appInfo(), excluded: null }, sha256);
  return saveArchive(zip,'color',ids.length*5,actorId);
}

async function saveArchive(zip: JSZip, mode: DatasetMode | 'color', count: number, actorId: string): Promise<ExportResult> {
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
    await Sharing.shareAsync(out.uri, { UTI: 'public.zip-archive', mimeType: 'application/zip', dialogTitle: zipName });
    shared = true;
  }
  return { count, zipName, shared, location: out.uri };
}

/**
 * 16/12/2026: xuất một tệp văn bản (CSV khảo sát). Web: tải xuống; máy thật: ghi vào thư mục exports rồi mở bảng chia sẻ.
 * Không tự tải lên dịch vụ nào.
 */
export async function exportTextFile(name: string, text: string, mime = 'text/csv'): Promise<{ location: string; shared: boolean }> {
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
  if (await Sharing.isAvailableAsync()) { await Sharing.shareAsync(out.uri, { mimeType: mime, dialogTitle: name }); shared = true; }
  return { location: out.uri, shared };
}
