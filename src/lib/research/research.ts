import { catalogAt } from '../assessment/criteriaCatalog.ts';
import { activeCriteria, datasetNames, referenceArea, selectedName, type DatasetMode } from './datasetNames.ts';
import { areaMethodCode, captureDevice } from './datasetPackage.ts';
import { IMAGE_TYPE_LABEL, labelState, TRAITS } from '../images/imageLabel.ts';
import { PWAT_FIELDS, type PwatAssessment } from '../assessment/pwat.ts';
import { formatAreaForName, splitForPatient } from '../naming.ts';
import { headReference } from '../images/bodyDirection.ts';
import { angleName } from '../images/photoShape.ts';
import { tissueExport, TISSUE_LABEL } from '../measure/tissueRegions.ts';
import type { AppData, WoundImage } from '../types';
import type { Framing } from '../capture/types';
import { STAMP_SRGB } from '../capture/stampColor.ts';

// Bản xuất vẫn là ảnh gốc. Chỉ chuyển các tham số số học để tái lập màu, không xuất ghi chú.
export function colorMetadata(frame?: Framing) {
  const color = frame?.color;
  if (!color) return null;
  const base = {
    version: color.version,
    status: color.status,
    validated: false,
    reference_srgb_hex: [...STAMP_SRGB],
    order: 'A1..A3,B1..B3,C1..C3',
    stamp_size_mm: 15,
    coordinates: 'saved_image_normalized',
    sampling: frame?.readings ? 'median_5x5_srgb8_max800_v1' : null,
    readings:
      frame?.readings?.map((r) => ({
        detector: r.detector,
        method: r.method,
        corners: r.corners,
        centers: r.centers,
        samples_rgb8: r.samples,
        quality_flag: r.bad,
        raster_size: r.rasterSize,
        crop_px: [r.crop.originX, r.crop.originY, r.crop.width, r.crop.height],
      })) ?? null,
  };
  if (color.status === 'unavailable') return { ...base, reason: color.reason };
  return {
    ...base,
    input: 'sRGB [R,G,B,1] normalized 0..1',
    output: 'sRGB clip 0..1',
    matrix_3x4: color.matrix.map((row) => [...row]),
    patch_rmse_8bit: color.rmse,
    stamp_count: color.samples.length,
  };
}

/**
 * Giai đoạn B (CN2 N9, C1, C2): xuất tập huấn luyện từ ảnh đã xác nhận nhãn.
 * Chỉ dùng mã nghiên cứu; không có họ tên, số điện thoại, năm sinh, mã hồ sơ lâm sàng, ngày chụp tuyệt đối,
 * mã tài khoản bác sĩ hay mã thiết bị (chỉ có dòng máy, hệ điều hành). Mốc thời gian quy về số ngày kể từ ngày bắt đầu theo dõi vết.
 * Tuổi chỉ ghi theo nhóm 10 năm lúc chụp, không ghi năm sinh (người dùng chốt 24/11/2026).
 */
export function researchFilename(data: AppData, im: WoundImage, mode?: DatasetMode) {
  if (!mode) {
    const { filenames } = datasetNames(data, im);
    return filenames.area ?? filenames.original;
  }
  const name = selectedName(data, im, mode);
  if (!name) throw new Error('Ảnh thiếu dữ liệu cho kiểu xuất đã chọn.');
  return name;
}

/**
 * Nhóm tuổi 10 năm lúc chụp ảnh ("40-49"); từ 90 tuổi gộp "90+" để nhóm cao tuổi ít người không lộ danh tính.
 * Có ngày sinh đầy đủ thì tính đúng tuổi, chỉ có năm sinh thì lấy năm chụp trừ năm sinh. Thiếu hoặc sai thì null.
 */
export function ageGroup(
  p: { birthYear?: number; birthDate?: string; demographics?: import('../types').Patient['demographics'] },
  captureDate: string,
): string | null {
  const record = p.demographics
    ?.slice()
    .reverse()
    .find((r) => r.date <= captureDate.slice(0, 10));
  if (record) {
    const lo = Math.floor(record.age / 10) * 10;
    return lo >= 90 ? '90+' : `${lo}-${lo + 9}`;
  }
  const birth = p.birthDate && /^\d{4}-\d{2}-\d{2}/.test(p.birthDate) ? p.birthDate.slice(0, 10) : null;
  const year = birth ? Number(birth.slice(0, 4)) : p.birthYear;
  if (!year || !Number.isInteger(year) || !/^\d{4}-\d{2}-\d{2}/.test(captureDate)) return null;
  let age = Number(captureDate.slice(0, 4)) - year;
  if (birth && captureDate.slice(5, 10) < birth.slice(5, 10)) age -= 1;
  if (age < 0 || age > 130) return null;
  if (age >= 90) return '90+';
  const lo = Math.floor(age / 10) * 10;
  return `${lo}-${lo + 9}`;
}

export const dayIndex = (iso: string) => Math.floor(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / 86400000);

/** Số ngày từ ngày bắt đầu theo dõi vết đến ngày chụp, và thứ tự chụp trong vết (1 là ảnh đầu). */
export function researchTimeline(data: AppData, im: WoundImage) {
  const w = data.wounds.find((w) => w.id === im.woundId);
  const same = data.images
    .filter((i) => i.woundId === im.woundId)
    .sort((a, b) => a.captureDate.localeCompare(b.captureDate) || a.id.localeCompare(b.id));
  const day = w ? dayIndex(im.captureDate) - dayIndex(w.startDate) : NaN;
  return { daysSinceStart: Number.isFinite(day) ? day : null, captureOrder: same.findIndex((i) => i.id === im.id) + 1 };
}

function sessionLink(data: AppData, im: WoundImage) {
  const s = im.sessionId ? data.sessions.find((s) => s.sessionId === im.sessionId) : undefined;
  return { linked: !!s, planVersion: s?.planVersion ?? null };
}

/**
 * revPWAT: điểm PWAT do bác sĩ chấm của lần đánh giá mới nhất gắn với ảnh. Bản ghi danh mục cũ ghi scale 'legacy_catalog',
 * không có điểm (không chuyển đổi). Không xuất chữ tự do, không xuất mã bác sĩ.
 */
function pwatOfImage(data: AppData, im: WoundImage): { scale: string | null; pwat: PwatAssessment | null } {
  const ev = data.evaluations
    .filter(
      (e) =>
        e.imageId === im.id &&
        e.labels &&
        e.woundId === im.woundId &&
        (!e.patientId || e.patientId === im.patientId) &&
        (!e.visitId || e.visitId === im.visitId),
    )
    .sort((a, b) => (a.evaluatedAt ?? a.date).localeCompare(b.evaluatedAt ?? b.date))
    .at(-1);
  if (!ev?.labels) return { scale: null, pwat: null };
  return ev.labels.pwat
    ? { scale: ev.labels.pwat.version, pwat: ev.labels.pwat }
    : { scale: 'legacy_catalog', pwat: null };
}

export const csvCell = (v: string | number | null | undefined) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** Tên tệp và tập dữ liệu do nơi xuất đặt, theo mã ảnh. Máy chủ dùng để thay tên có mã nghiên cứu bằng số thứ tự trong bộ. */
export type FileNames = ReadonlyMap<string, { filename: string; split: string }>;

export const LABEL_COLUMNS = [
  'image_id',
  'filename',
  'subject_code',
  'wound_code',
  'split',
  'age_group',
  'image_type',
  'label_state',
  'confidence',
  'quality',
  ...TRAITS.map((t) => t.key),
  'area_cm2',
  'days_since_start',
  'capture_order',
  'after_session',
  'plan_version',
  'assessment_scale',
  'pwat_status',
  'pwat_total',
  ...PWAT_FIELDS.map((f) => `pwat_${f}`),
  'pwat_skin_factors',
  // Liên kết bộ ảnh (cột thêm cuối, không đổi thứ tự cột cũ). Trống: ảnh lưu đơn lẻ.
  'capture_set_id',
  'set_seq',
  'image_role',
  'criteria_version',
  'capture_mode',
  'stamp_count',
  'stamp_estimate_cm2',
  'stamp_confirmed',
  'stamp_comparison_cm2',
  'check_distance_cm',
  // Cách đo của area_cm2 (mã cố định), dòng máy và hệ điều hành lúc chụp trực tiếp.
  'area_method',
  'device_platform',
  'device_model',
  'device_os_version',
  'shot_view',
  // Hướng cơ thể trên ảnh: góc, mốc mũi tên chỉ về và cách có được.
  'head_angle_deg',
  'head_reference',
  'head_source',
];

export function researchCsv(data: AppData, images: WoundImage[], mode?: DatasetMode, names?: FileNames) {
  const rows = images.map((im) => {
    const p = data.patients.find((p) => p.id === im.patientId)!;
    const w = data.wounds.find((w) => w.id === im.woundId)!;
    const t = researchTimeline(data, im);
    const s = sessionLink(data, im);
    const pw = pwatOfImage(data, im);
    const device = captureDevice(im);
    const named = names?.get(im.id);
    return [
      im.id,
      named?.filename ?? researchFilename(data, im, mode),
      p.researchCode!,
      w.code,
      named?.split ?? splitForPatient(p.researchCode!),
      ageGroup(p, im.captureDate) ?? '',
      im.label?.imageType ?? '',
      labelState(im),
      im.label?.confidence ?? '',
      im.label?.quality ?? '',
      ...TRAITS.map((tr) => im.label?.traits?.[tr.key]?.level ?? ''),
      referenceArea(im) !== null ? formatAreaForName(referenceArea(im)!) : '',
      t.daysSinceStart,
      t.captureOrder,
      s.linked ? 1 : 0,
      s.planVersion,
      // Ô trống là chưa chấm hoặc không có; không bao giờ thành 0.
      pw.scale ?? '',
      pw.pwat?.status ?? '',
      pw.pwat?.totalScore ?? '',
      ...PWAT_FIELDS.map((f) => pw.pwat?.scores[f] ?? ''),
      pw.pwat?.selectedSkinFactors.join('|') ?? '',
      im.captureSetId ?? '',
      im.setSeq ?? '',
      im.setRole ?? '',
      criteriaVersionOf(data, im),
      im.capture?.framing?.mode,
      im.capture?.framing?.stamps.length,
      im.stampEstimate?.areaCm2,
      im.capture?.framing ? (im.stampReview?.accepted ? 1 : 0) : '',
      im.stampReview?.secondaryCm2.join('|'),
      im.stampReview?.distanceCm,
      areaMethodCode(im),
      device?.platform,
      device?.model,
      device?.os_version,
      angleName(im),
      im.head?.deg,
      im.head ? headReference(im.head) : '',
      im.head?.source,
    ];
  });
  return [LABEL_COLUMNS, ...rows].map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
}

function criteriaVersionOf(data: AppData, im: WoundImage): string {
  const version = activeCriteria(data, im)?.catalogVersion;
  if (version == null) return '';
  return catalogAt(data, version)?.label ?? String(version);
}

/** Ảnh hiển thị ở kho kỹ thuật: bản nghiên cứu đã bỏ metadata nếu có, nếu không thì ảnh demo. */
export function researchPhoto(im: WoundImage): WoundImage {
  return {
    ...im,
    uri: im.researchUri === 'demo' ? null : (im.researchUri ?? (im.uri && im.source !== 'demo' ? im.uri : null)),
  };
}

/**
 * labels.json: viền bác sĩ chốt, mức 5 tính chất, ghi chú lâm sàng không xuất (là văn bản tự do, có thể chứa định danh).
 * Dự đoán AI gốc giữ nguyên để so sánh: viền, khung, bộ dò, diện tích ước lượng.
 */
export function researchLabels(data: AppData, images: WoundImage[], mode?: DatasetMode, names?: FileNames) {
  return images.map((im) => {
    const p = data.patients.find((p) => p.id === im.patientId)!;
    const w = data.wounds.find((w) => w.id === im.woundId)!;
    const t = researchTimeline(data, im);
    const s = sessionLink(data, im);
    const l = im.label ?? {};
    const pw = pwatOfImage(data, im);
    const named = names?.get(im.id);
    return {
      image_id: im.id,
      ...(named ? { assessment_codes: datasetNames(data, im).assessment_codes } : datasetNames(data, im)),
      filename: named?.filename ?? researchFilename(data, im, mode),
      subject_code: p.researchCode,
      wound_code: w.code,
      split: named?.split ?? splitForPatient(p.researchCode!),
      age_group: ageGroup(p, im.captureDate),
      image_type: l.imageType ?? null,
      image_type_label: l.imageType ? IMAGE_TYPE_LABEL[l.imageType] : null,
      // Kích thước ảnh gốc (điểm ảnh); mọi tọa độ là 0..1 theo ảnh này. exportDataset ghi lại theo tệp ảnh thật trong ZIP.
      // Bộ ảnh. Nhãn chỉ thuộc ảnh được gán (ảnh đại diện); ảnh hỗ trợ không vào tập có nhãn.
      capture_set_id: im.captureSetId ?? null,
      set_seq: im.setSeq ?? null,
      // Ảnh chính diện là ảnh 1, riêng bộ từ 26/12/2026 đến 02/01/2027 là ảnh 3: đọc góc ở đây, không suy từ set_seq.
      shot_view: angleName(im) ?? null,
      image_role: im.setRole ?? null,
      criteria_version: criteriaVersionOf(data, im) || null,
      image_width: im.capture?.width ?? null,
      image_height: im.capture?.height ?? null,
      outline: (l.outline ?? []).map((pt) => [...pt]),
      outline_source: l.outlineSource ?? null,
      // Vùng mô theo ảnh. tissue_regions chỉ có khi phiên bản hiện tại đã xác nhận (tập phân đoạn); nháp, chưa gán: null.
      ...tissueExport(im.tissue),
      traits: Object.fromEntries(TRAITS.map((tr) => [tr.key, l.traits?.[tr.key]?.level ?? null])),
      confidence: l.confidence ?? null,
      quality: l.quality ?? null,
      area_reference_cm2: referenceArea(im),
      area_reference_method: areaMethodCode(im),
      device: captureDevice(im),
      ...(im.capture?.framing
        ? {
            capture_mode: im.capture.framing.mode,
            set_view: im.capture.framing.view ?? null,
            face_area_cm2: im.capture.faceArea?.areaCm2 ?? null,
            stamp_count: im.capture.framing.stamps.length,
            stamp_size_mm: 15,
            stamp_corners: im.capture.framing.stamps,
            color_calibration: colorMetadata(im.capture.framing),
            stamp_algorithm: im.stampReview?.version ?? null,
            check_segment: im.stampReview?.segment ?? null,
            stamp_estimate_cm2: im.stampEstimate?.areaCm2 ?? null,
            stamp_confirmed: im.stampReview?.accepted ?? false,
            stamp_comparison_cm2: im.stampReview?.secondaryCm2 ?? [],
            check_distance_cm: im.stampReview?.distanceCm ?? null,
          }
        : {}),
      // Phân loại viền, hướng đầu (độ, theo ảnh gốc), hai đường đo (tọa độ 0..1 theo ảnh gốc), số đo tay (cm).
      frame_fit: im.frameFit ?? null,
      head_angle_deg: im.head?.deg ?? null,
      head_reference: im.head ? headReference(im.head) : null,
      head_source: im.head?.source ?? null,
      measure_lines: im.lines
        ? {
            length: im.lines.length ? [[...im.lines.length.a], [...im.lines.length.b]] : null,
            width: im.lines.width ? [[...im.lines.width.a], [...im.lines.width.b]] : null,
          }
        : null,
      manual_dims_cm: im.dims ? { length: im.dims.lengthCm, width: im.dims.widthCm } : null,
      ai: im.capture?.wound
        ? {
            detector: im.capture.wound.detector,
            box: { ...im.capture.wound.box },
            hull: im.capture.wound.hull.map((pt) => [...pt]),
            area_fraction: im.capture.wound.areaFraction,
            automatic_area_cm2: im.capture.automaticMeasurement?.areaCm2 ?? null,
          }
        : null,
      // Điểm bác sĩ và dự đoán AI tách riêng; dự đoán AI giữ số thực, không làm tròn.
      assessment_scale: pw.scale,
      pwat: pw.pwat
        ? {
            version: pw.pwat.version,
            source: pw.pwat.source,
            status: pw.pwat.status,
            total_score: pw.pwat.totalScore,
            scores: { ...pw.pwat.scores },
            skin_factors: [...pw.pwat.selectedSkinFactors],
          }
        : null,
      pwat_ai: (im.pwatAi ?? []).map((a) => ({
        version: a.version,
        model: a.model,
        scores: { ...a.scores },
        total_score: a.totalScore,
      })),
      timeline: { days_since_start: t.daysSinceStart, capture_order: t.captureOrder },
      session: { after_session: s.linked, plan_version: s.planVersion },
    };
  });
}

/** Explicit allowlist: device model and OS version only. Never export device IDs, timestamps, clinician IDs or free-text fields. */
export function researchCaptureMetadata(images: WoundImage[]) {
  return images.map((im) => ({
    image_id: im.id,
    area_reference_cm2: referenceArea(im),
    area_reference_method: areaMethodCode(im),
    device: captureDevice(im),
    area_reference_source: im.source === 'demo' ? 'synthetic_demo' : 'clinician_manual',
    automatic_area_cm2: im.capture?.automaticMeasurement?.areaCm2 ?? null,
    automatic_area_status: im.capture?.automaticMeasurement?.status ?? 'unavailable',
    capture: im.capture
      ? {
          source: im.capture.imageSource,
          width: im.capture.width,
          height: im.capture.height,
          roi: { ...im.capture.roi },
          roi_coordinates: im.capture.roiCoordinates,
          color_calibration: colorMetadata(im.capture.framing),
          quality_profile: im.capture.quality.profileId,
          quality_profile_validated: im.capture.quality.profileValidated,
          lighting: im.capture.quality.lighting,
          sharpness: im.capture.quality.sharpness,
          metrics: im.capture.quality.metrics ? { ...im.capture.quality.metrics } : null,
          reviewed_framing: im.capture.visualReview.framing,
          reviewed_lighting: im.capture.visualReview.lighting,
          reviewed_sharpness: im.capture.visualReview.sharpness,
          wound_detection: im.capture.wound
            ? {
                detector: im.capture.wound.detector,
                box: { ...im.capture.wound.box },
                hull: im.capture.wound.hull.map((pt) => [...pt]),
                area_fraction: im.capture.wound.areaFraction,
              }
            : null,
          // Hình học AR của đúng frame đã chụp; không có ID phiên, thời điểm hay mã thiết bị.
          ar: im.capture.ar
            ? {
                framework: im.capture.ar.framework,
                intrinsics: { ...im.capture.ar.intrinsics },
                image_rotation_deg: im.capture.ar.imageRotationDeg,
                center_distance_m: im.capture.distance.valueM,
                center_distance_source: im.capture.distance.source,
                camera_forward: im.capture.ar.cameraForward ?? null,
                plane_normal: im.capture.ar.centerHit?.planeNormal ?? null,
                depth_available: !!im.capture.ar.depth,
              }
            : null,
        }
      : null,
  }));
}

/** Bảng mã mô của tissue_regions (tissue_code → tên), ghi vào labels.json của tệp xuất. */
export const TISSUE_CODES = TISSUE_LABEL;

/** Kích thước ảnh từ phần đầu tệp PNG, JPEG hoặc WebP; null nếu không đọc được. */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const v = (i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
    return { width: v(16), height: v(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i++;
        continue;
      }
      const m = b[i + 1];
      const len = (b[i + 2] << 8) + b[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
        return { height: (b[i + 5] << 8) + b[i + 6], width: (b[i + 7] << 8) + b[i + 8] };
      i += 2 + len;
    }
  }
  const tag = (i: number) => String.fromCharCode(...b.subarray(i, i + 4));
  if (b.length > 29 && tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    // Ba dạng khung đầu tiên theo RFC 9649: VP8X, VP8L, VP8.
    const kind = tag(12);
    if (kind === 'VP8X')
      return { width: 1 + b[24] + (b[25] << 8) + (b[26] << 16), height: 1 + b[27] + (b[28] << 8) + (b[29] << 16) };
    if (kind === 'VP8L')
      return {
        width: 1 + b[21] + ((b[22] & 0x3f) << 8),
        height: 1 + (b[22] >> 6) + (b[23] << 2) + ((b[24] & 0x0f) << 10),
      };
    if (kind === 'VP8 ') return { width: b[26] + ((b[27] & 0x3f) << 8), height: b[28] + ((b[29] & 0x3f) << 8) };
  }
  return null;
}
