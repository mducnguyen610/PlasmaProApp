/**
 * Thông tin đi kèm gói xuất nghiên cứu: cách đo, thiết bị chụp, người gán nhãn, ảnh không vào gói, mã kiểm tra tệp.
 * Hàm thuần, không đọc tệp và không gọi thư viện máy. Phép băm do export.ts truyền vào.
 * Không đưa ra: mã tài khoản, mã thiết bị, thời điểm tuyệt đối, chữ tự do, dữ liệu từng ảnh của người chưa đồng ý.
 */
import type JSZip from 'jszip';
import type { AppData, WoundImage } from './types';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { isStampMethod } from './areaLabel.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { activeCriteria, referenceArea, selectedName, type DatasetMode } from './datasetNames.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { exportBlockers, researchSourceValid, type ExportBlocker } from './imageLabel.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { MEASURE_METHODS } from './measureMethod.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { measurementSource } from './measurementSource.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { tissueState } from './tissueRegions.ts';

/** Tăng khi đổi nghĩa hoặc bỏ một trường. Thêm trường mới thì giữ nguyên. */
export const PACKAGE_SCHEMA_VERSION = 1;
export const INFO_FILE = 'dataset-info.json';
export const CHECKSUM_FILE = 'SHA256SUMS.txt';

export type AreaMethodCode = 'ruler_on_wound' | 'photo_software' | 'ar_estimate' | 'stamp_estimate' | 'other' | 'not_recorded';
export const AREA_METHOD_LABEL: Record<AreaMethodCode, string> = {
  ruler_on_wound: MEASURE_METHODS[0],
  photo_software: MEASURE_METHODS[1],
  ar_estimate: 'Ước lượng AR được bác sĩ nhận',
  stamp_estimate: 'Ước tính theo tem',
  other: 'Cách khác, bác sĩ ghi bằng chữ (không xuất nguyên văn)',
  not_recorded: 'Có số đo nhưng không ghi cách đo',
};

/** Cách đo của area_reference_cm2, dạng mã cố định. null khi ảnh không có diện tích tham chiếu. */
export function areaMethodCode(im: WoundImage): AreaMethodCode | null {
  if (referenceArea(im) === null) return null;
  // Cùng thứ tự nguồn với confirmedArea (assessmentMeasurement.ts).
  const method = (im.frameFit === 'beyond' ? im.independentArea?.method
    : im.verification ? im.verification.referenceMethod : im.measureMethod)?.trim();
  if (!method) return 'not_recorded';
  if (method === MEASURE_METHODS[0]) return 'ruler_on_wound';
  if (method === MEASURE_METHODS[1]) return 'photo_software';
  if (method.startsWith('Ước lượng AR')) return 'ar_estimate';
  return isStampMethod(method) ? 'stamp_estimate' : 'other';
}

/** Dòng máy và hệ điều hành, không có mã máy. Ảnh từ thư viện: null, vì máy đang dùng có thể không phải máy đã chụp. */
export function captureDevice(im: WoundImage) {
  const c = im.capture?.capabilities;
  if (!c || im.capture?.imageSource !== 'live_camera') return null;
  return { platform: c.platform ?? null, model: c.model ?? null, os_version: c.osVersion ?? null };
}

export type Sha256 = (bytes: Uint8Array) => Promise<string>;

/** Mã ẩn danh theo từng ảnh. Cùng tài khoản cho cùng mã ở mọi lần xuất; không xuất mã tài khoản. */
export async function raterCodes(data: AppData, images: WoundImage[], sha256: Sha256) {
  const codes = new Map<string, string>();
  const code = async (id: string | null | undefined) => {
    if (!id) return null;
    if (!codes.has(id)) codes.set(id, 'NG-' + (await sha256(new TextEncoder().encode('plasmapro-rater-v1:' + id))).slice(0, 12));
    return codes.get(id)!;
  };
  const out = new Map<string, { label: string | null; area: string | null; tissue: string | null; assessment: string | null }>();
  for (const im of images) {
    const measuredBy = referenceArea(im) === null ? null
      : im.frameFit === 'beyond' ? im.independentArea?.confirmedBy
      : im.verification ? im.verification.by : measurementSource({ ...im, history: im.history ?? [] })?.by;
    out.set(im.id, {
      label: await code(im.label?.confirmedBy),
      area: await code(measuredBy),
      tissue: await code(tissueState(im.tissue) === 'confirmed' ? im.tissue?.confirmedBy : null),
      assessment: await code(activeCriteria(data, im)?.confirmedBy),
    });
  }
  return out;
}

export type ExclusionReason = Exclude<ExportBlocker, 'no_consent'> | 'no_data_for_mode' | 'not_selected';

/**
 * Ảnh có trên máy nhưng không vào gói, kèm mã lý do. Người chưa đồng ý chỉ được đếm tổng, không liệt kê ảnh hay mã.
 * Không xuất lý do bác sĩ gõ bằng chữ.
 */
export function excludedImages(data: AppData, exported: WoundImage[], mode: DatasetMode) {
  const taken = new Set(exported.map(im => im.id));
  const images: { image_id: string; subject_code: string | null; capture_set_id: string | null; image_role: string | null; reasons: ExclusionReason[] }[] = [];
  let noConsent = 0;
  for (const im of data.images) {
    if (taken.has(im.id)) continue;
    const patient = data.patients.find(p => p.id === im.patientId);
    const blockers = exportBlockers(im, patient);
    if (blockers.includes('no_consent')) { noConsent++; continue; }
    const reasons = blockers as ExclusionReason[];
    // Ảnh hỗ trợ luôn không phải nguồn của nhãn, không ghi thêm là lỗi nguồn.
    if (!reasons.includes('supporting') && !researchSourceValid(data, im)) reasons.push('invalid_source');
    if (!reasons.length) reasons.push(hasName(data, im, mode) ? 'not_selected' : 'no_data_for_mode');
    images.push({ image_id: im.id, subject_code: patient?.researchCode ?? null, capture_set_id: im.captureSetId ?? null, image_role: im.setRole ?? null, reasons });
  }
  const by_reason: Partial<Record<ExclusionReason, number>> = {};
  for (const r of images.flatMap(im => im.reasons)) by_reason[r] = (by_reason[r] ?? 0) + 1;
  return { no_consent_image_count: noConsent, by_reason, images };
}

function hasName(data: AppData, im: WoundImage, mode: DatasetMode) {
  try { return !!selectedName(data, im, mode); } catch { return false; }
}

export interface PackageInfo {
  kind: DatasetMode | 'color' | 'server';
  image_count: number;
  app: { version: string | null; variant: string };
  /** null: kiểu xuất này không lập danh sách ảnh bị loại. */
  excluded: ReturnType<typeof excludedImages> | null;
}

/** Ghi dataset-info.json rồi SHA256SUMS.txt (định dạng của lệnh sha256sum). Gọi sau khi đã thêm mọi tệp khác. */
export async function sealPackage(zip: JSZip, info: PackageInfo, sha256: Sha256) {
  zip.file(INFO_FILE, JSON.stringify({
    schema_version: PACKAGE_SCHEMA_VERSION, ...info, area_method_codes: AREA_METHOD_LABEL,
  }, null, 2));
  const lines: string[] = [];
  for (const file of Object.values(zip.files).filter(f => !f.dir && f.name !== CHECKSUM_FILE).sort((a, b) => (a.name < b.name ? -1 : 1)))
    lines.push(`${await sha256(await file.async('uint8array'))}  ${file.name}`);
  zip.file(CHECKSUM_FILE, lines.join('\n') + '\n');
}
